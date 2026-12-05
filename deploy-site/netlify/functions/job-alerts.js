/* job-alerts.js — daily WhatsApp job alerts (scheduled 03:30 UTC = 09:00 IST
 * in netlify.toml). For each subscriber (set jobalerts:subs, prefs at
 * jobalert:<phone>), fetch fresh matched jobs, drop ones already sent
 * (jobseen:<phone>), and message them.
 *
 * WhatsApp rule: free-form messages are only allowed within 24h of the user's
 * last message (lastseen:<phone>, written by whatsapp.js). Outside that window
 * we send an approved TEMPLATE instead, if configured:
 *   WA_JOB_ALERT_TEMPLATE       template name approved in WhatsApp Manager
 *   WA_JOB_ALERT_TEMPLATE_LANG  its language code (default "en")
 * The template body must take 3 params: {{1}} first name, {{2}} how many new
 * jobs, {{3}} the role — e.g. "Hi {{1}}, {{2}} new {{3}} jobs matching your
 * resume are ready. Reply JOBS to see them." Without a template, users outside
 * the 24h window are skipped (never an error).
 *
 * Scheduled functions only fire on the PUBLISHED deploy, and Netlify blocks calling a
 * scheduled function by URL (403). Manual / preview links therefore go through
 * functions/job-alerts-check.js, e.g.
 *   GET /.netlify/functions/job-alerts-check?key=<WHATSAPP_VERIFY_TOKEN>&to=<phone>
 */
const JOBS = require('../lib/jobs.js');
const GRAPH = 'https://graph.facebook.com/v21.0';

async function redis(cmd) {
  const url = process.env.UPSTASH_REDIS_REST_URL, tok = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !tok) return null;
  try {
    const r = await fetch(url.replace(/\/$/, '') + '/' + cmd.map(encodeURIComponent).join('/'), { headers: { Authorization: 'Bearer ' + tok } });
    const j = await r.json().catch(() => ({}));
    return j && j.result;
  } catch (e) { console.error('[job-alerts] redis failed', e && e.message); return null; }
}
async function wa(payload) {
  const token = process.env.WHATSAPP_TOKEN, phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!token || !phoneId) { console.log('[job-alerts] NOT SENT (no WhatsApp env):', JSON.stringify(payload).slice(0, 200)); return false; }
  const r = await fetch(`${GRAPH}/${phoneId}/messages`, {
    method: 'POST', headers: { Authorization: 'Bearer ' + token, 'content-type': 'application/json' },
    body: JSON.stringify(Object.assign({ messaging_product: 'whatsapp' }, payload))
  });
  wa.lastErr = '';
  if (!r.ok) { wa.lastErr = r.status + ' ' + (await r.text().catch(() => '')).slice(0, 300); console.error('[job-alerts] send failed', wa.lastErr); }
  return r.ok;
}
const sendText = (to, body) => wa({ to, type: 'text', text: { body } });
const sendTemplate = (to, name, lang, params) => wa({
  to, type: 'template',
  template: { name, language: { code: lang }, components: [{ type: 'body', parameters: params.map((t) => ({ type: 'text', text: String(t).slice(0, 60) })) }] }
});

exports.handler = async (event) => {
  const q = (event && event.queryStringParameters) || {};
  let body = {}; try { body = JSON.parse((event && event.body) || '{}'); } catch (e) {}
  const scheduled = !!body.next_run;
  if (!scheduled) {
    const tok = process.env.WHATSAPP_VERIFY_TOKEN || '';
    if (!tok || q.key !== tok) return { statusCode: 401, body: 'unauthorized' };
  }
  // Preview (token-guarded, sends nothing): check the job source and see the exact
  // message, e.g. ?key=<token>&preview=1&role=Product%20Owner&city=Pune
  // Voice-answer key check (token-guarded): ?key=<token>&stt=1
  if (!scheduled && q.stt) {
    const key = process.env.STT_API_KEY, base = (process.env.STT_BASE_URL || 'https://api.groq.com/openai/v1').replace(/\/$/, '');
    let status = 'no STT_API_KEY set', models = [];
    if (key) {
      try {
        const r = await fetch(base + '/models', { headers: { Authorization: 'Bearer ' + key } });
        const j = await r.json().catch(() => ({}));
        models = (j.data || []).map((m) => m.id).filter((id) => /whisper/i.test(id));
        const want = process.env.STT_MODEL || 'whisper-large-v3-turbo';
        status = !r.ok ? 'key rejected (HTTP ' + r.status + ')' : models.includes(want) ? 'OK — ' + want + ' available' : 'key works, but ' + want + ' not listed';
      } catch (e) { status = 'could not reach ' + base + ': ' + (e && e.message); }
    }
    return { statusCode: 200, headers: { 'content-type': 'text/plain; charset=utf-8' }, body: JSON.stringify({ voice_answers: status, whisper_models: models }, null, 2) };
  }
  // Why did (or didn't) an alert arrive? ?key=<token>&status=1[&to=<phone>]
  // Shows the last run's report and WhatsApp's delivery receipts per subscriber.
  if (!scheduled && q.status) {
    const last = await redis(['GET', 'jobalerts:lastrun']);
    const who = q.to ? [String(q.to).replace(/\D/g, '')] : ((await redis(['SMEMBERS', 'jobalerts:subs'])) || []);
    const subs = {};
    for (const p of who) {
      const pref = await redis(['GET', 'jobalert:' + p]);
      const lastSeen = Number(await redis(['GET', 'lastseen:' + p])) || 0;
      const rec = ((await redis(['LRANGE', 'wastatus:' + p, '0', '14'])) || []).map((x) => { try { const r = JSON.parse(x); r.at = new Date(r.t).toISOString(); return r; } catch (e) { return x; } });
      subs[p.slice(0, -4).replace(/\d/g, '•') + p.slice(-4)] = {
        alert: pref ? JSON.parse(pref) : null,
        last_message_from_user: lastSeen ? new Date(lastSeen).toISOString() : null,
        inside_24h_window: Date.now() - lastSeen < 23.5 * 3600 * 1000,
        delivery_receipts: rec
      };
    }
    return { statusCode: 200, headers: { 'content-type': 'text/plain; charset=utf-8' }, body: JSON.stringify({ last_run: last ? JSON.parse(last) : null, template: process.env.WA_JOB_ALERT_TEMPLATE || null, subscribers: subs }, null, 2) };
  }
  if (!scheduled && q.preview) {
    const search = JOBS.deriveSearch({}, { role: JOBS.titleCase(q.role || 'Data Analyst'), city: JOBS.titleCase(q.city || '') });
    const res = await JOBS.fetchJobs(search, { maxDays: 1.5 });   // same window as the 9 AM alert
    return {
      statusCode: 200, headers: { 'content-type': 'text/plain; charset=utf-8' },
      body: JSON.stringify({
        source: res.source,
        host: res.host || null,
        jooble_key_set: !!process.env.JOOBLE_API_KEY,
        template_set: process.env.WA_JOB_ALERT_TEMPLATE || null,
        listings: res.jobs.length,
        message: '☀️ Good morning! ' + JOBS.formatJobs(search, res)
      }, null, 2)
    };
  }
  const t0 = Date.now();
  const only = q.to ? String(q.to).replace(/\D/g, '') : '';
  const subs = only ? [only] : ((await redis(['SMEMBERS', 'jobalerts:subs'])) || []);
  const TEMPLATE = process.env.WA_JOB_ALERT_TEMPLATE || '', TLANG = process.env.WA_JOB_ALERT_TEMPLATE_LANG || 'en';
  const report = { at: new Date().toISOString(), manual: !scheduled, subscribers: subs.length, sent: 0, template: 0, skipped_window: 0, no_new: 0, errors: 0, stopped_early: false, each: {} };
  const mark = (p, what) => { report.each['…' + String(p).slice(-4)] = what; };

  const memo = {};
  for (const from of subs) {
    if (Date.now() - t0 > 24000) { report.stopped_early = true; break; } // scheduled fns have a short time limit
    try {
      const raw = await redis(['GET', 'jobalert:' + from]);
      if (!raw) { await redis(['SREM', 'jobalerts:subs', from]); continue; }
      const pref = JSON.parse(raw);
      const search = { role: pref.role, city: pref.city, skills: pref.skills || [] };
      // Daily alerts: only listings seen in the last ~36h (fresher = far fewer "job expired").
      // Subscribers with the same role + city share one search per run.
      const mk = (search.role + '|' + (search.city || '')).toLowerCase();
      const res = memo[mk] || (memo[mk] = await JOBS.fetchJobs(search, { maxDays: 1.5 }));
      let fresh = res.jobs;
      if (res.source !== 'links') {
        const seen = new Set((await redis(['SMEMBERS', 'jobseen:' + from])) || []);
        fresh = fresh.filter((j) => !seen.has(j.id));
        if (!fresh.length) { report.no_new++; mark(from, 'no new jobs (all already sent)'); continue; }
      }
      const last = Number(await redis(['GET', 'lastseen:' + from])) || 0;
      const inWindow = Date.now() - last < 23.5 * 3600 * 1000;
      let ok = false;
      if (inWindow) {
        ok = await sendText(from, '☀️ Good morning! ' + JOBS.formatJobs(search, { source: res.source, jobs: fresh, links: res.links }));
        if (ok) report.sent++;
        mark(from, ok ? 'sent job list (' + fresh.length + ' jobs)' : 'job list send FAILED: ' + wa.lastErr);
      } else if (TEMPLATE) {
        const first = String(pref.name || '').trim().split(/\s+/)[0] || 'there';
        ok = await sendTemplate(from, TEMPLATE, TLANG, [first, fresh.length ? String(Math.min(fresh.length, 5)) : 'New', search.role]);
        if (ok) report.template++;
        mark(from, ok ? 'sent template (outside 24h window)' : 'template send FAILED: ' + wa.lastErr);
      } else { report.skipped_window++; mark(from, 'skipped: outside 24h window and no template'); continue; }
      if (ok && fresh.length) {
        await redis(['SADD', 'jobseen:' + from].concat(fresh.slice(0, 5).map((j) => j.id)));
        await redis(['EXPIRE', 'jobseen:' + from, '1209600']);
      }
      if (!ok) report.errors++;
    } catch (e) { report.errors++; mark(from, 'error: ' + (e && e.message)); console.error('[job-alerts] subscriber failed', e && e.message); }
  }
  console.log('[job-alerts] run', JSON.stringify(report));
  await redis(['SET', 'jobalerts:lastrun', JSON.stringify(report), 'EX', '604800']);
  return { statusCode: 200, headers: { 'content-type': 'application/json' }, body: JSON.stringify(report) };
};

// API usage report: count this function's requests and its calls to outside services
exports.handler = require('../lib/usage.js').wrap('job-alerts', exports.handler);
