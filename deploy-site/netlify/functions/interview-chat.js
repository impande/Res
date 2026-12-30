/* interview-chat.js — the interview prep chat on /interview-prep/.
 *
 * One chat that is both a mock interviewer and a coach:
 *   POST { action:'start', idToken, role, jobPost?, resumeText?, level? }
 *        → { sid, of, reply }            first question
 *   POST { action:'turn', idToken, sid, kind:'answer'|'ask', text }
 *        → { reply, q, of, done }        feedback + next question, or a coach answer
 *   POST { action:'finish', idToken, sid }
 *        → { reply, done:true }          score and summary now
 *
 * Who: a Google sign-in is required. One mock interview a month is free per account
 * (entitle FREE.mock_web); the Job Hunt Pass makes it unlimited. Starting a chat is what
 * counts; if the first AI call fails the free mock is given back.
 * State lives in Redis (ivc:<sid>, 2 hours), tied to the account that started it.
 * Each session is capped (questions, coach questions, total turns) so one chat can't run up the AI bill.
 */
const crypto = require('crypto');
const ENT = require('../lib/entitle.js');
const core = require('../lib/career-core.js');
const { wrap, aiFetch } = require('../lib/usage.js');

const H = { 'content-type': 'application/json', 'cache-control': 'no-store' };
const QUESTIONS = 6;          // questions in one mock interview
const MAX_ASKS = 8;           // coach questions per session
const MAX_TURNS = 24;         // everything the candidate sends, per session
const TTL = 7200;             // seconds a session stays open
const MODEL = ['claude-sonnet-5-5', 'low'], FALLBACK = 'claude-sonnet-4-6';

const out = (code, o) => ({ statusCode: code, headers: H, body: JSON.stringify(o) });
const clip = (v, n) => String(v == null ? '' : v).replace(/\u0000/g, '').trim().slice(0, n);

async function load(sid) {
  if (!/^[a-f0-9]{32}$/.test(sid || '')) return null;
  const v = await ENT.redis(['GET', 'ivc:' + sid]);
  if (!v) return null;
  try { return JSON.parse(v); } catch (e) { return null; }
}
async function save(sid, s) { await ENT.redis(['SET', 'ivc:' + sid, JSON.stringify(s), 'EX', String(TTL)]); }

/* ------------------------------------------------------------------ the AI */
const STR = { type: 'string' }, INT = { type: 'integer' };
const OBJ = (p) => ({ type: 'object', properties: p, required: Object.keys(p), additionalProperties: false });
const SCHEMA = OBJ({
  coach: STR,                                                     // a coach answer ('' when not asked)
  feedback: OBJ({ score: INT, good: STR, improve: STR, better_answer: STR }),
  next_question: STR,                                             // '' when there isn't one
  summary: OBJ({ score: INT, verdict: STR, strengths: { type: 'array', items: STR }, work_on: { type: 'array', items: STR } })
});

const SYSTEM = 'You are a friendly, senior hiring manager running a realistic mock interview for an Indian job seeker, and also their interview coach.\n'
  + 'As the interviewer: ask ONE question at a time, the kind a real interviewer for this exact role would ask this candidate — mix role skills, their own experience (from the resume, if given), behaviour (STAR) and one situational question. Keep each question to one or two sentences. Never number them.\n'
  + 'As the coach: give honest, specific feedback on each answer. score is 1-10 (10 = would hire on this answer). good = one short sentence on what worked. improve = one or two short sentences on the single most useful fix. better_answer = a stronger version of THEIR answer in first person, 60-110 words, using only facts they gave or the resume has; where a number would help and none is known, write [X].\n'
  + 'When they ask you something instead of answering, answer it as a coach in under 120 words, practical and specific to the role, then say you will repeat the question.\n'
  + 'Use simple, warm English that a fresher or a non-native speaker understands. No markdown, no emojis, no lists inside strings.\n'
  + 'Fill every field of the JSON; use "" or 0 or [] for parts the current step does not need.';

function context(s) {
  return 'ROLE: ' + s.role + (s.level ? '\nLEVEL: ' + s.level : '')
    + (s.jobPost ? '\n\nJOB POST:\n' + s.jobPost : '')
    + (s.resume ? '\n\nCANDIDATE RESUME:\n' + s.resume : '\n\n(No resume given — ask general questions for the role.)');
}
function transcript(s) {
  return s.log.map((m) => (m.r === 'ai' ? 'INTERVIEWER: ' : 'CANDIDATE: ') + m.t).join('\n');
}
async function ask(s, mode) {
  const msg = context(s) + '\n\nCONVERSATION SO FAR:\n' + (s.log.length ? transcript(s) : '(none yet)') + '\n\nNOW: ' + mode;
  const body = {
    model: MODEL[0], max_tokens: 1600, system: SYSTEM,
    messages: [{ role: 'user', content: msg }],
    output_config: { format: { type: 'json_schema', schema: SCHEMA }, effort: MODEL[1] }
  };
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return null;
  async function call(b) {
    try {
      const r = await aiFetch(b, { apiKey: key, feature: 'tools:interview-chat' });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { console.error('[iv-chat] AI', r.status, j && j.error && j.error.message); return null; }
      if (j.stop_reason === 'refusal') return null;
      const t = ((j.content || []).find((x) => x && x.type === 'text') || {}).text || '';
      try { return JSON.parse(t); } catch (e) { const m = t.match(/\{[\s\S]*\}/); try { return m ? JSON.parse(m[0]) : null; } catch (e2) { return null; } }
    } catch (e) { console.error('[iv-chat] AI failed', e && e.message); return null; }
  }
  return (await call(body)) || (await call(Object.assign({}, body, { model: FALLBACK, output_config: { format: body.output_config.format } })));
}
const score = (n) => Math.max(1, Math.min(10, Math.round(Number(n) || 0))) || null;
function cleanSummary(sm) {
  sm = sm || {};
  return { score: score(sm.score), verdict: clip(sm.verdict, 400), strengths: (sm.strengths || []).slice(0, 4).map((x) => clip(x, 200)), work_on: (sm.work_on || []).slice(0, 4).map((x) => clip(x, 200)) };
}

/* ------------------------------------------------------------------ handler */
exports.handler = wrap('interview-chat', async (event) => {
  if (event.httpMethod !== 'POST') return out(405, { error: 'Method not allowed' });
  let b = {}; try { b = JSON.parse(event.body || '{}'); } catch (e) {}
  const who = await ENT.verifyIdToken(b.idToken);
  if (!who) return out(401, { code: 'sign-in-required', error: 'Sign in with Google to start your free mock interview.' });

  if (b.action === 'start') {
    const role = clip(b.role, 120);
    if (role.length < 2) return out(400, { error: 'Tell us the job you are preparing for.' });
    const rl = await core.rateLimit(event, {});
    if (!rl.ok) return out(429, { error: rl.message });
    const pass = await ENT.passUntil(who);
    let free = false;
    if (!pass) {
      const t = await ENT.takeFree('mock_web', who.uid);
      if (!t.ok) return out(402, { code: 'free-used', error: "You've used this month's free mock interview. The Job Hunt Pass gives you unlimited practice." });
      free = true;
    }
    const s = { uid: who.uid, role, level: clip(b.level, 40), jobPost: clip(b.jobPost, 5000), resume: clip(b.resumeText, 9000),
      q: 1, asks: 0, turns: 0, done: false, log: [], scores: [], t: Date.now() };
    const j = await ask(s, 'START. Greet them in one short sentence by the role (no name), say there will be ' + QUESTIONS + ' questions and they can ask you anything at any time, then ask question 1. Put the greeting in coach and the question in next_question.');
    if (!j || !clip(j.next_question, 600)) { if (free) await ENT.refundFree('mock_web', who.uid); await require('../lib/dlog.js').log(require('../lib/mail.js').hostOf(event), 'tool', who.uid, 'failed', 'mock interview (site) · interviewer did not answer'); return out(502, { error: 'The interviewer is busy right now. Please try again in a moment.' }); }
    const q = clip(j.next_question, 600);
    s.log.push({ r: 'ai', t: q }); s.cur = q;
    const sid = crypto.randomBytes(16).toString('hex');
    await save(sid, s);
    await require('../lib/dlog.js').log(require('../lib/mail.js').hostOf(event), 'tool', who.uid, 'started', 'mock interview (site) · ' + role.slice(0, 60) + (pass ? ' · pass' : ' · free one'));
    return out(200, { sid, of: QUESTIONS, q: 1, pass: !!pass, reply: { say: clip(j.coach, 400), question: q } });
  }

  const s = await load(b.sid);
  if (!s || s.uid !== who.uid) return out(410, { code: 'expired', error: 'This practice session has ended. Start a new one.' });
  if (s.done) return out(409, { code: 'done', error: 'This interview is finished.', summary: s.summary });

  if (b.action === 'finish') {
    const j = await ask(s, 'FINISH NOW. They are ending early. Fill summary from the answers so far (score 1-10 overall, a one-sentence verdict, up to 3 strengths and 3 things to work on). If they answered nothing, say so kindly in verdict and give 3 tips in work_on. Leave the other fields empty.');
    if (!j) return out(502, { error: 'Please try again in a moment.' });
    s.done = true; s.summary = cleanSummary(j.summary); await save(b.sid, s);
    return out(200, { done: true, reply: { summary: s.summary } });
  }

  if (b.action !== 'turn') return out(400, { error: 'Unknown action.' });
  const text = clip(b.text, 3000);
  if (!text) return out(400, { error: 'Type your answer first.' });
  if (s.turns >= MAX_TURNS) return out(429, { code: 'turns', error: 'This session has reached its limit. Tap "End & get my score".' });
  const coachAsk = b.kind === 'ask';
  if (coachAsk && s.asks >= MAX_ASKS) return out(429, { code: 'asks', error: 'You have asked the coach a lot this session — try answering the question now.' });
  s.turns++;
  s.log.push({ r: 'me', t: (coachAsk ? '(asks the coach) ' : '') + text });

  if (coachAsk) {
    const j = await ask(s, 'COACH. They asked you the last CANDIDATE line instead of answering. Answer it in coach (under 120 words). Put the current question again in next_question, word for word: "' + s.cur.replace(/"/g, "'") + '". Leave feedback and summary empty.');
    if (!j || !clip(j.coach, 2000)) { s.turns--; s.log.pop(); return out(502, { error: 'Please try again in a moment.' }); }
    s.asks++; s.log.push({ r: 'ai', t: '(coach) ' + clip(j.coach, 1200) }); await save(b.sid, s);
    return out(200, { q: s.q, of: QUESTIONS, reply: { coach: clip(j.coach, 2000), question: s.cur } });
  }

  const last = s.q >= QUESTIONS;
  const j = await ask(s, last
    ? 'LAST ANSWER. Give feedback on their answer to the final question. Then fill summary for the whole interview (score 1-10 overall, a one-sentence verdict, up to 3 strengths, up to 3 things to work on). next_question must be "".'
    : 'ANSWER. Give feedback on their answer to the current question, then ask question ' + (s.q + 1) + ' of ' + QUESTIONS + ' in next_question (different from earlier ones). Leave coach and summary empty.');
  if (!j || (!last && !clip(j.next_question, 600))) { s.turns--; s.log.pop(); return out(502, { error: 'Please try again in a moment.' }); }
  const fb = j.feedback || {};
  const feedback = { score: score(fb.score), good: clip(fb.good, 400), improve: clip(fb.improve, 500), better: clip(fb.better_answer, 1200) };
  if (feedback.score) s.scores.push(feedback.score);
  s.log.push({ r: 'ai', t: '(feedback ' + (feedback.score || '-') + '/10) ' + feedback.improve });
  const res = { q: s.q, of: QUESTIONS, reply: { feedback } };
  if (last) {
    s.done = true; s.summary = cleanSummary(j.summary);
    if (!s.summary.score && s.scores.length) s.summary.score = Math.round(s.scores.reduce((a, c) => a + c, 0) / s.scores.length);
    res.done = true; res.reply.summary = s.summary;
  } else {
    s.q++; s.cur = clip(j.next_question, 600); s.log.push({ r: 'ai', t: s.cur });
    res.q = s.q; res.reply.question = s.cur;
  }
  await save(b.sid, s);
  return out(200, res);
});
