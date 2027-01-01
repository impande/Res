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
 * Preferred outside the window: the LIST template, which carries the jobs themselves so
 * nobody has to reply (tried first; on any failure we fall back to the one above):
 *   WA_JOB_LIST_TEMPLATE       default "job_alert_list"   WA_JOB_LIST_TEMPLATE_LANG default "en"
 *   body  {{1}} first name, {{2}} how many jobs, {{3}} {{4}} {{5}} the top three ("Title – Company")
 *   button 0 (URL, dynamic): https://resume4u.help/j/{{1}}  ← the subscriber's page token
 * Every run saves the subscriber's list at jl:<token> for the job-list page (/j/<token>).
 * Manual test: job-alerts-check?key=<token>&to=<phone>[&template=1 to force the template].
 *
 * Scheduled functions only fire on the PUBLISHED deploy, and Netlify blocks calling a
 * scheduled function by URL (403). Manual / preview links therefore go through
 * functions/job-alerts-check.js, e.g.
 *   GET /.netlify/functions/job-alerts-check?key=<WHATSAPP_VERIFY_TOKEN>&to=<phone>
 */
const JOBS = require('../lib/jobs.js');
const ENT = require('../lib/entitle.js');
const GRAPH = 'https://graph.facebook.com/v21.0';

async function redis(cmd) {
  const url = process.env.UPSTASH_REDIS_REST_URL, tok = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !tok) return null;
  try {
    const r = await fetch(url.replace(/\/$/, ''), { method: 'POST', headers: { Authorization: 'Bearer ' + tok, 'content-type': 'application/json' }, body: JSON.stringify(cmd.map(String)) });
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
  wa.lastErr = ''; wa.lastId = '';
  if (!r.ok) { wa.lastErr = r.status + ' ' + (await r.text().catch(() => '')).slice(0, 300); console.error('[job-alerts] send failed', wa.lastErr); }
  else { const j = await r.json().catch(() => ({})); wa.lastId = (j && j.messages && j.messages[0] && j.messages[0].id) || ''; }
  return r.ok;
}
const sendText = (to, body) => wa({ to, type: 'text', text: { body } });
const SITE = 'https://resume4u.help';
/* WhatsApp's customer-service window is 24h from the person's last message; keep 10 minutes
 * spare for the run itself. (Was 23.5h: a "Keep them coming" tap at 9:05-9:30 then missed the next 9 AM.) */
const WINDOW_MS = 24 * 3600 * 1000 - 10 * 60 * 1000;
const oneLine = (t, n) => { t = String(t || '').replace(/[\r\n\t]+/g, ' ').replace(/ {2,}/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t; };
/* the subscriber's stable, random page token (jltok:<phone>, 120 days) */
async function pageToken(from) {
  let t = await redis(['GET', 'jltok:' + from]);
  if (!t) { t = require('crypto').randomBytes(9).toString('base64url'); }
  await redis(['SET', 'jltok:' + from, t, 'EX', String(60 * 60 * 24 * 120)]);
  return t;
}
/* three "Title – Company" lines for the list template; topped up with search links when fewer jobs */
function topThree(search, jobs, links) {
  const out = jobs.slice(0, 3).map((j) => oneLine(j.title + (j.company ? ' – ' + j.company : ''), 58));
  (links || []).forEach((l) => { if (out.length < 3) out.push(oneLine('More ' + search.role + ' jobs on ' + l[0], 58)); });
  while (out.length < 3) out.push('More on your list below');
  return out;
}
const sendListTemplate = (to, name, lang, body, tok) => wa({
  to, type: 'template',
  template: { name, language: { code: lang }, components: [
    { type: 'body', parameters: body.map((t) => ({ type: 'text', text: oneLine(t, 60) || '-' })) },
    { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: tok }] },
  ] }
});
/* The "keep" template: the list template's body + See all jobs (URL, button 0) + a quick reply
 * "Keep them coming 👍" (button 1, payload KEEP_ALERTS). A tap is a message from the person, so it
 * opens WhatsApp's free 24h window and the next morning's alert goes out as a normal message. */
const sendKeepTemplate = (to, name, lang, body, tok) => wa({
  to, type: 'template',
  template: { name, language: { code: lang }, components: [
    { type: 'body', parameters: body.map((t) => ({ type: 'text', text: oneLine(t, 60) || '-' })) },
    { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: tok }] },
    { type: 'button', sub_type: 'quick_reply', index: '1', parameters: [{ type: 'payload', payload: 'KEEP_ALERTS' }] },
  ] }
});
/* inside the window: a tappable "Keep them coming 👍" under the morning list, so the window rolls on */
const sendKeepButton = (to) => wa({
  to, type: 'interactive',
  interactive: { type: 'button', body: { text: 'Want tomorrow’s jobs too? Tap below — it keeps your daily alerts arriving.' },
    action: { buttons: [{ type: 'reply', reply: { id: 'KEEP_ALERTS', title: 'Keep them coming 👍' } }] } }
});
const sendTemplate = (to, name, lang, params) => wa({
  to, type: 'template',
  template: { name, language: { code: lang }, components: [{ type: 'body', parameters: params.map((t) => ({ type: 'text', text: String(t).slice(0, 60) })) }] }
});

/* the scheduled run hands the work to job-alerts-background (Netlify gives scheduled functions
   ~30 s, background ones 15 min), signed with a per-day key so nobody else can start it */
const crypto = require('crypto');
const istDay = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
const bgKey = (day) => crypto.createHmac('sha256', process.env.UPSTASH_REDIS_REST_TOKEN || process.env.WHATSAPP_TOKEN || 'r4u-dev').update('job-alerts-bg|' + day).digest('hex').slice(0, 32);
const bgOk = (k) => typeof k === 'string' && k.length === 32 && crypto.timingSafeEqual(Buffer.from(k), Buffer.from(bgKey(istDay())));
async function handOff() {
  const base = (process.env.URL || SITE).replace(/\/$/, '');
  try {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 8000);
    const r = await fetch(base + '/.netlify/functions/job-alerts-background', { method: 'POST', signal: ctl.signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ bg: bgKey(istDay()) }) });
    clearTimeout(t);
    return r.status === 202 || r.ok;
  } catch (e) { console.error('[job-alerts] hand-off failed', e && e.message); return false; }
}

exports.handler = async (event) => {
  const q = (event && event.queryStringParameters) || {};
  let body = {}; try { body = JSON.parse((event && event.body) || '{}'); } catch (e) {}
  const bg = !!(event && event.__bg) && bgOk(body.bg);
  if (body.next_run && !bg && process.env.JOB_ALERTS_INLINE !== '1') {
    if (await handOff()) { console.log('[job-alerts] handed to job-alerts-background'); return { statusCode: 200, body: JSON.stringify({ handed_off: true }) }; }
    // the background function didn't answer: run here, within the short limit
  }
  const scheduled = !!body.next_run || bg;
  const BUDGET = bg ? 13 * 60e3 : 24000;
  if (!scheduled) {
    // same key and messages as the email admin links (support desk token; stray spaces ignored)
    const why = require('../lib/mail.js').adminWhy(q.key || q.token, event);
    if (why) return { statusCode: 401, headers: { 'content-type': 'text/plain; charset=utf-8' }, body: why.replace(/^forbidden/, 'unauthorized') };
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
  // The 10:30 morning report: ?key=<token>&report=1 shows today's (changes nothing);
  // &send=1 also adds the missed-alert pass days and emails it to ALERT_REPORT_TO; &day=YYYY-MM-DD for another day
  if (!scheduled && q.report) {
    const out = await require('../lib/alertreport.js').run(require('../lib/mail.js').hostOf(event),
      { apply: q.send === '1', manual: true, day: /^\d{4}-\d{2}-\d{2}$/.test(q.day || '') ? q.day : '' });
    return { statusCode: 200, headers: { 'content-type': 'application/json; charset=utf-8' }, body: JSON.stringify(out, null, 2) };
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
        alert_ends: await (async () => { const t = Number(await redis(['TTL', 'jobalert:' + p])); return t > 0 ? new Date(Date.now() + t * 1000).toISOString().slice(0, 10) : null; })(),
        last_message_from_user: lastSeen ? new Date(lastSeen).toISOString() : null,
        inside_24h_window: Date.now() - lastSeen < WINDOW_MS,
        whatsapp_last_blocked: await (async () => { try { const f = JSON.parse((await redis(['GET', 'jafail:' + p])) || 'null'); return f ? new Date(f.t).toISOString() + (f.code ? ' (error ' + f.code + ')' : '') : null; } catch (e) { return null; } })(),
        delivery_receipts: rec
      };
    }
    const failedToday = Number(await redis(['GET', 'jobalerts:failed:' + istDay()])) || 0;
    return { statusCode: 200, headers: { 'content-type': 'text/plain; charset=utf-8' }, body: JSON.stringify({ last_run: last ? JSON.parse(last) : null, not_delivered_today: failedToday + ' (accepted by WhatsApp, then not delivered — jobs put back and emailed where an account is linked)', template: process.env.WA_JOB_ALERT_TEMPLATE || null, subscribers: subs }, null, 2) };
  }
  // Which WhatsApp account holds the bot's number, and which templates each account has
  // (read-only): ?key=<token>&templates=1[&waba=<id>]
  if (!scheduled && q.templates) {
    const tok = process.env.WHATSAPP_TOKEN, pn = process.env.WHATSAPP_PHONE_NUMBER_ID || '';
    const ids = [...new Set([q.waba, process.env.WHATSAPP_WABA_ID, '1655351576268549', '1137844662513139', '2356692575145331'].filter(Boolean).map(String))];
    const get = async (path) => {
      try {
        const r = await fetch(GRAPH + '/' + path, { headers: { Authorization: 'Bearer ' + tok } });
        const j = await r.json().catch(() => ({}));
        return r.ok ? j : { error: (j.error && j.error.message) || ('HTTP ' + r.status) };
      } catch (e) { return { error: e && e.message }; }
    };
    const accounts = {};
    for (const id of ids) {
      const nums = await get(id + '/phone_numbers?fields=id,display_phone_number,verified_name');
      const tpls = await get(id + '/message_templates?fields=name,language,status,category&limit=100');
      accounts[id] = {
        holds_bot_number: !!(nums.data || []).find((n) => String(n.id) === String(pn)),
        numbers: nums.error ? nums.error : (nums.data || []).map((n) => n.display_phone_number + ' (' + (n.verified_name || '') + ')'),
        templates: tpls.error ? tpls.error : (tpls.data || []).map((t) => t.name + ' · ' + t.language + ' · ' + t.status + ' · ' + t.category),
      };
    }
    return { statusCode: 200, headers: { 'content-type': 'application/json; charset=utf-8' }, body: JSON.stringify({ set_in_netlify: { WHATSAPP_WABA_ID: process.env.WHATSAPP_WABA_ID || null, list_template: process.env.WA_JOB_LIST_TEMPLATE || 'job_alert_list', old_template: process.env.WA_JOB_ALERT_TEMPLATE || null }, accounts }, null, 2) };
  }
  // Is Jooble answering? Raw reply per host, without showing the key (read-only):
  // ?key=<token>&jooble=1[&role=..&city=..]
  if (!scheduled && q.jooble) {
    const jk = process.env.JOOBLE_API_KEY || '';
    const role = JOBS.titleCase(q.role || 'Product Manager'), city = JOBS.titleCase(q.city || 'Pune');
    const out = {
      key: { set: !!jk, length: jk.length, has_spaces_or_newlines: /\s/.test(jk), pinned_host: process.env.JOOBLE_HOST || null },
      search: { role, city }, hosts: {}, what_the_alert_gets: {}
    };
    const hide = (t) => String(t || '').split(jk || '\u0000').join('[key]').slice(0, 300);
    const tries = [['in.jooble.org', city], ['jooble.org', city + ', India']];
    for (const [h, loc] of tries) {
      const t1 = Date.now(), ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 8000);
      try {
        const r = await fetch('https://' + h + '/api/' + encodeURIComponent(jk), { method: 'POST', headers: { 'content-type': 'application/json' }, signal: ctl.signal, body: JSON.stringify({ keywords: role, location: loc, page: '1' }) });
        const txt = await r.text();
        let j = null; try { j = JSON.parse(txt); } catch (e) {}
        const jobs = (j && Array.isArray(j.jobs)) ? j.jobs : [];
        const age = (x) => { const d = Date.parse(x.updated); return d ? (Date.now() - d) / 36e5 : null; };
        out.hosts[h] = {
          location_sent: loc, http: r.status, ms: Date.now() - t1,
          total_count: j ? j.totalCount : null, returned: jobs.length,
          within_36h: jobs.filter((x) => { const a = age(x); return a == null || a < 36; }).length,
          within_3_days: jobs.filter((x) => { const a = age(x); return a == null || a < 72; }).length,
          newest: jobs.slice().sort((a, b) => String(b.updated).localeCompare(String(a.updated))).slice(0, 3)
            .map((x) => String(x.title || '').replace(/<[^>]+>/g, '') + ' – ' + (x.company || '') + ' · ' + (x.updated || 'no date')),
          reply_if_not_json: j ? undefined : hide(txt)
        };
      } catch (e) { out.hosts[h] = { location_sent: loc, error: e && e.name === 'AbortError' ? 'timed out after 8s' : (e && e.message) }; }
      finally { clearTimeout(timer); }
    }
    for (const d of [1.5, 3]) {
      const res = await JOBS.fetchJobs({ role, city, skills: [] }, { maxDays: d });
      out.what_the_alert_gets[d === 1.5 ? 'last_36h' : 'last_3_days'] = { source: res.source, host: res.host || null, listings: res.jobs.length };
    }
    return { statusCode: 200, headers: { 'content-type': 'application/json; charset=utf-8' }, body: JSON.stringify(out, null, 2) };
  }
  if (!scheduled && q.preview) {
    const search = JOBS.deriveSearch({}, { role: JOBS.titleCase(q.role || 'Data Analyst'), city: JOBS.titleCase(q.city || '') });
    const res = await JOBS.fetchJobs(search, { maxDays: 1.5 });   // same window as the 9 AM alert
    return {
      statusCode: 200, headers: { 'content-type': 'text/plain; charset=utf-8' },
      body: JSON.stringify({
        source: res.source,
        host: res.host || null,
        jsearch_key_set: !!process.env.JSEARCH_API_KEY,
        jsearch_last_call: JOBS.jsearchStatus(),
        jsearch_searches_today: (await JOBS.jsearchUsed()) + ' of ' + JOBS.jsearchDailyLimit() + ' (pass holders can use the last 30%)',
        jooble_key_set: !!process.env.JOOBLE_API_KEY,
        filtered_out_by_source_checks: res.filtered || null,
        claude_check: res.checked || null,
        template_set: process.env.WA_JOB_ALERT_TEMPLATE || null,
        listings: res.jobs.length,
        message: '☀️ Good morning! ' + JOBS.formatJobs(search, res)
      }, null, 2)
    };
  }
  const t0 = Date.now();
  const only = q.to ? String(q.to).replace(/\D/g, '') : '';
  // a manual link must name one number (&to=) or explicitly ask for everyone (&all=1) — never message all by accident
  if (!scheduled && !only && q.all !== '1') {
    return { statusCode: 400, headers: { 'content-type': 'text/plain; charset=utf-8' }, body: 'Nothing sent. Add &to=<number with country code, e.g. 91…> to send to one subscriber, or &all=1 to send today\'s alert to every subscriber now. (&status=1 shows the last run, &templates=1 checks templates — neither sends anything.)' };
  }
  const subs = only ? [only] : ((await redis(['SMEMBERS', 'jobalerts:subs'])) || []);
  const TEMPLATE = process.env.WA_JOB_ALERT_TEMPLATE || '', TLANG = process.env.WA_JOB_ALERT_TEMPLATE_LANG || 'en';
  // the template with the "Keep them coming 👍" button (Utility). Until Meta approves it the send fails
  // (not billed) and we fall back to the list template; that failure is remembered for 6 hours.
  const KEEP = process.env.WA_JOB_KEEP_TEMPLATE === undefined ? 'job_alert_update' : process.env.WA_JOB_KEEP_TEMPLATE, KLANG = process.env.WA_JOB_KEEP_TEMPLATE_LANG || 'en';
  let keepOff = !KEEP || !!(await redis(['GET', 'jakeepoff:' + KEEP]));
  const LIST = process.env.WA_JOB_LIST_TEMPLATE === undefined ? 'job_alert_list' : process.env.WA_JOB_LIST_TEMPLATE, LLANG = process.env.WA_JOB_LIST_TEMPLATE_LANG || 'en';
  const report = { at: new Date().toISOString(), manual: !scheduled, background: bg, subscribers: subs.length, sent: 0, list_template: 0, template: 0, skipped_window: 0, no_new: 0, no_listings: 0, errors: 0, stopped_early: false, each: {} };
  // every subscriber's result also goes into the delivery log (support desk → Users & deliveries)
  const DL = require('../lib/dlog.js');
  const dq = DL.batch(scheduled ? 'resume4u.help' : require('../lib/mail.js').hostOf(event));
  const mark = (p, what) => {
    report.each['…' + String(p).slice(-4)] = what;
    const st = DL.alertStatus(what); if (st) dq.add('alerts', p, st, (scheduled ? '' : 'manual run · ') + what);
  };

  const memo = {};
  let at = -1;
  for (const from of subs) {
    at++;
    if (Date.now() - t0 > BUDGET) {   // scheduled fns have a short time limit (background: 15 min)
      report.stopped_early = true;
      // logged as not reached, so the 10:30 report shows them (and pass holders get their day back)
      if (scheduled && !only) subs.slice(at).forEach((p) => mark(p, 'error: not reached — the run ran out of time'));
      break;
    }
    try {
      const raw = await redis(['GET', 'jobalert:' + from]);
      if (!raw) { await redis(['SREM', 'jobalerts:subs', from]); mark(from, only ? 'not subscribed — send "job alerts" to the bot on WhatsApp first (number must start with the country code, e.g. 91)' : 'removed: alert expired'); continue; }
      const pref = JSON.parse(raw);
      // Job Hunt Pass: 15 free days per number (people already subscribed get theirs from
      // today), then only while a connected account has a pass.
      const acc = await ENT.alertStart(from);
      if (acc.uid) await ENT.rememberPhone(acc.uid, from);   // so the site knows this account's alerts
      if (acc.until <= Date.now()) {
        // stays on the list (alert settings kept for 120 days) so a pass bought later restarts it
        const lastSeen = Number(await redis(['GET', 'lastseen:' + from])) || 0;
        if (!(await redis(['GET', 'jaend:' + from])) && !(Date.now() - lastSeen < WINDOW_MS) && scheduled) {
          // outside WhatsApp's 24h window a free-form "your alerts ended" can't be sent: email the linked account
          await redis(['SET', 'jaend:' + from, '1', 'EX', String(30 * 86400)]);
          const r = await require('../lib/jobmail.js').stopped(from, pref.role, acc.pass, 'resume4u.help').catch(() => ({ ok: false }));
          mark(from, 'paused: ' + (acc.pass ? 'pass ended' : 'free days used') + (r.ok ? ' — emailed' : ' — not told (' + (r.why || 'email failed') + ')'));
          continue;
        }
        if (Date.now() - lastSeen < WINDOW_MS && !(await redis(['GET', 'jaend:' + from]))) {
          await redis(['SET', 'jaend:' + from, '1', 'EX', String(30 * 86400)]);
          await sendText(from, '🔕 Your ' + (acc.pass ? 'Job Hunt Pass has' : 'free daily job alerts have') + ' ended, so the morning ' + pref.role + ' jobs stop here.\n\nKeep them coming with a Job Hunt Pass (from ₹49): ' + SITE + '/?pass=alerts\n\nAlready have a pass? On resume4u.help open the pass card and tap *Connect WhatsApp*, then send the code here.');
        }
        mark(from, 'paused: ' + (acc.pass ? 'pass ended' : 'free days used'));
        continue;
      }
      const search = { role: pref.role, city: pref.city, skills: pref.skills || [] };
      // Daily alerts: only listings seen in the last ~36h (fresher = far fewer "job expired").
      // Subscribers with the same role + city share one search per run.
      // pass holders may use the last part of the day's paid JSearch searches
      const pri = !!(acc.pass && acc.pass > Date.now());
      const mk = (search.role + '|' + (search.city || '')).toLowerCase() + (pri ? '|pass' : '');
      if (!memo[mk]) {
        let r = await JOBS.fetchJobs(search, { maxDays: 1.5, priority: pri });
        // nothing posted in the last ~36h → look back 3 days before giving up (same paid search, reused)
        if (!r.jobs.length) { const wider = await JOBS.fetchJobs(search, { maxDays: 3, priority: pri }); if (wider.jobs.length) r = wider; }
        memo[mk] = r;
      }
      const res = memo[mk];
      let fresh = res.jobs;
      if (res.source !== 'links') {
        const seen = new Set((await redis(['SMEMBERS', 'jobseen:' + from])) || []);
        fresh = fresh.filter((j) => !seen.has(j.id));
        if (!fresh.length) {
          const wk = mk + '|7d';
          if (!memo[wk]) memo[wk] = await JOBS.fetchJobs(search, { maxDays: 7, priority: pri });
          if (memo[wk].source !== 'links') fresh = memo[wk].jobs.filter((j) => !seen.has(j.id));
        }
        if (!fresh.length) { report.no_new++; mark(from, 'no new jobs (all already sent, looked back 7 days)'); continue; }
      }
      const last = Number(await redis(['GET', 'lastseen:' + from])) || 0;
      // &template=1 on a manual run: send the paid template even inside the 24h window, to see it
      const inWindow = !(!scheduled && q.template === '1') && Date.now() - last < WINDOW_MS;
      // no real listings today: don't pay for a template that promises "fresh jobs" and only has search links
      // (manual &template=1 still sends it, to test)
      if (!inWindow && !fresh.length && !(!scheduled && q.template === '1')) { report.no_listings++; mark(from, 'no listings found today — paid template not sent'); continue; }
      if (scheduled) {
        const once = await redis(['SET', 'jasent:' + from + ':' + istDay(), '1', 'NX', 'EX', String(2 * 86400)]);
        if (once !== 'OK' && process.env.UPSTASH_REDIS_REST_URL) { mark(from, 'already sent today'); continue; }
      }
      const first = String(pref.name || '').trim().split(/\s+/)[0] || 'there';
      // when this alert ends: the free days or the connected pass (the reminder starts 2 days before)
      const until = acc.until;
      const onPass = acc.pass && acc.pass >= acc.freeUntil;
      const endsSoon = until - Date.now() < 2.5 * 86400 * 1000;
      const endDate = new Date(until).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' });
      // the full list behind the "See all jobs" button (and linked from the morning message)
      const tok = await pageToken(from);
      const keep = (j) => ({ title: j.title, company: j.company || '', location: j.location || '', url: j.url, ageH: j.ageH == null ? null : j.ageH, matched: (j.matched || []).slice(0, 6), why: j.why || '', via: j.via || '', direct: !!j.direct });
      await redis(['SET', 'jl:' + tok, JSON.stringify({ name: first === 'there' ? '' : first, role: search.role, city: search.city || '', at: Date.now(), p: from, until, jobs: fresh.slice(0, 10).map(keep), links: (res.links || []).slice(0, 4) }), 'EX', String(60 * 60 * 24 * 8)]);
      const pageUrl = SITE + '/j/' + tok;
      let ok = false;
      if (inWindow) {
        ok = await sendText(from, '☀️ Good morning! ' + JOBS.formatJobs(search, { source: res.source, jobs: fresh, links: res.links }) + '\n\n📋 All of today’s jobs: ' + pageUrl
          + (endsSoon ? (onPass
            ? '\n\n⏳ Your Job Hunt Pass ends on ' + endDate + '. Renew it to keep your daily alerts: ' + SITE + '/?pass=alerts'
            : '\n\n⏳ Your free job alerts end on ' + endDate + '. Keep them coming with a Job Hunt Pass (from ₹49): ' + SITE + '/?pass=alerts') : ''));
        if (ok) { report.sent++; const mid = wa.lastId; await sendKeepButton(from); wa.lastId = mid; }
        mark(from, ok ? 'sent job list (' + fresh.length + ' jobs)' : 'job list send FAILED: ' + wa.lastErr);
      } else {
        // outside 24h: the list template first (jobs inside, no reply needed), then the old "reply JOBS" one
        let why = '';
        const lbody = [first, fresh.length ? String(Math.min(fresh.length, 10)) : 'some'].concat(endsSoon
          ? topThree(search, fresh, res.links).slice(0, 2).concat(oneLine('⏳ ' + (onPass ? 'Pass' : 'Free alerts') + ' end ' + endDate + ' – tap See all jobs', 58))
          : topThree(search, fresh, res.links));
        if (!keepOff) {
          ok = await sendKeepTemplate(from, KEEP, KLANG, lbody, tok);
          if (ok) { report.keep_template = (report.keep_template || 0) + 1; mark(from, 'sent keep template (' + fresh.length + ' jobs, outside 24h window)'); }
          else {
            why = 'keep template FAILED: ' + wa.lastErr;
            // not approved / not found / wrong parameters: stop trying it for 6 hours (a per-person refusal doesn't count)
            if (/\b13200[0-9]\b|\b132012\b|does not exist|not found|parameter/i.test(wa.lastErr)) { keepOff = true; await redis(['SET', 'jakeepoff:' + KEEP, '1', 'EX', String(6 * 3600)]); }
          }
        }
        if (!ok && LIST) {
          ok = await sendListTemplate(from, LIST, LLANG, lbody, tok);
          if (ok) { report.list_template++; mark(from, (why ? why + ' → ' : '') + 'sent list template (' + fresh.length + ' jobs, outside 24h window)'); }
          else why = (why ? why + ' → ' : '') + 'list template FAILED: ' + wa.lastErr;
        }
        if (!ok && TEMPLATE) {
          ok = await sendTemplate(from, TEMPLATE, TLANG, [first, fresh.length ? String(Math.min(fresh.length, 5)) : 'New', search.role]);
          if (ok) report.template++;
          mark(from, (why ? why + ' → ' : '') + (ok ? 'sent template (outside 24h window)' : 'template send FAILED: ' + wa.lastErr));
        }
        if (!ok && !LIST && !TEMPLATE) { report.skipped_window++; mark(from, 'skipped: outside 24h window and no template'); continue; }
        if (!ok && !TEMPLATE) mark(from, why);
      }
      if (ok && fresh.length) {
        const ids = fresh.slice(0, 5).map((j) => j.id);
        await redis(['SADD', 'jobseen:' + from].concat(ids));
        await redis(['EXPIRE', 'jobseen:' + from, '1209600']);
        if (wa.lastId) await redis(['SET', 'jamsg:' + wa.lastId, JSON.stringify({ p: from, tok, ids }), 'EX', String(2 * 86400)]);
      }
      if (!ok) {
        report.errors++;
        // WhatsApp refused it outright: email today's list now (receipt failures are emailed by whatsapp.js)
        if (fresh.length) {
          const r = await require('../lib/jobmail.js').emailList(from, tok, scheduled ? 'resume4u.help' : require('../lib/mail.js').hostOf(event)).catch(() => ({ ok: false, why: 'error' }));
          if (r.ok) dq.add('alerts', from, 'emailed', "today's jobs emailed to the linked account instead");
          else if (r.why !== 'already-emailed-today') dq.add('alerts', from, 'not_emailed', 'could not email instead: ' + (r.why || '?'));
        }
      }
    } catch (e) { report.errors++; mark(from, 'error: ' + (e && e.message)); console.error('[job-alerts] subscriber failed', e && e.message); }
  }
  console.log('[job-alerts] run', JSON.stringify(report));
  try { await dq.flush(); } catch (e) { console.error('[job-alerts] delivery log', e && e.message); }
  await redis(['SET', 'jobalerts:lastrun', JSON.stringify(report), 'EX', '604800']);
  return { statusCode: 200, headers: { 'content-type': 'application/json; charset=utf-8' }, body: JSON.stringify(report) };
};

// API usage report: count this function's requests and its calls to outside services
exports.handler = require('../lib/usage.js').wrap('job-alerts', exports.handler);
