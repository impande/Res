'use strict';
/*
 * alertreport.js — after the 9 AM job alerts: who got them, who didn't, and a make-good.
 *
 * Runs at 10:30 IST (functions/job-alerts-report.js, scheduled), 90 minutes after the alert
 * run, so WhatsApp's late "not delivered" receipts (e.g. 131049) and the email fallback are in.
 *
 *   1. Reads today's delivery log for every subscriber (lib/dlog.js, the same log as the
 *      support desk's "Users & deliveries" tab) and sorts them: reached on WhatsApp, emailed
 *      instead, got nothing, no new jobs, paused …
 *   2. Pass holders who got NEITHER the WhatsApp alert NOR the email get 1 day added to their
 *      Job Hunt Pass (once per day per number, jacredit:<p>:<day>) and an email saying so.
 *   3. Emails the owner a short report: ALERT_REPORT_TO (one address, or several with commas).
 *      Without it the report is still saved (jobalerts:report) and shown by the check link.
 *
 * Manual (token-guarded): /.netlify/functions/job-alerts-check?key=<token>&report=1
 *   shows the report and changes nothing; add &send=1 to also add the days and email it.
 */
const DL = require('./dlog.js');
const ENT = require('./entitle.js');
const mail = require('./mail.js');
const { dayOutcome } = require('./deskreport.js');
const DAY = 864e5;
const SITE = 'https://resume4u.help';

const r1 = async (cmd) => (await DL.pipeline([cmd]))[0];
const j = (s) => { try { return s ? JSON.parse(s) : null; } catch (e) { return null; } };
const fmt = (ms) => new Date(ms).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const mask = (p) => '…' + String(p).slice(-4);

/* plain words for WhatsApp's failure codes */
function plainWhy(d) {
  const s = String(d || '');
  if (/131049/.test(s)) return 'WhatsApp held it back (131049: they haven’t messaged you recently)';
  if (/131026/.test(s)) return 'not a WhatsApp number, or WhatsApp out of date (131026)';
  if (/131047|24.?h/i.test(s)) return 'outside WhatsApp’s 24-hour window (131047)';
  if (/131050/.test(s)) return 'they turned off business messages (131050)';
  if (/132\d{3}/.test(s)) return 'template problem (' + s.match(/132\d{3}/)[0] + ')';
  if (/ran out of time/.test(s)) return 'the 9 AM run ran out of time before reaching them';
  if (/no-linked-email/.test(s)) return 'no account linked, so no email address';
  if (/daily-cap/.test(s)) return 'the day’s email limit was reached (MAIL_DAILY_CAP)';
  if (/unsubscribed/.test(s)) return 'they unsubscribed from emails';
  return s.slice(0, 90) || 'no reason given';
}

/* today's result for every subscriber (and anyone else the alert run logged today) */
async function collect(host, day) {
  const P = DL.prefix(host);
  const start = Date.parse(day + 'T00:00:00+05:30');
  const [subs, logged, lastRaw] = await DL.pipeline([
    ['SMEMBERS', 'jobalerts:subs'],
    ['ZRANGEBYSCORE', P + ':dl:who', String(start), String(start + DAY)],
    ['GET', 'jobalerts:lastrun']]);
  const subSet = new Set((subs || []).map(String)), phones = new Set(subSet);
  (logged || []).forEach((k) => { k = String(k); if (k.indexOf('alerts|') === 0) phones.add(k.slice(7)); });
  const list = [...phones];
  const last = j(lastRaw);
  const ranToday = !!(last && last.at && DL.istDay(Date.parse(last.at)) === day && !last.manual);
  const reachedAll = ranToday && !last.stopped_early;

  const cmds = [];
  list.forEach((p) => cmds.push(['HGETALL', P + ':dl:alerts:' + p], ['GET', 'jobalert:' + p], ['GET', 'wamap:' + p], ['GET', 'japass:' + p], ['GET', 'jafree:' + p]));
  const res = await DL.pipeline(cmds);
  const people = [];
  for (let i = 0; i < list.length; i++) {
    const p = list[i], h = res[i * 5] || [], pref = j(res[i * 5 + 1]) || {}, uid = res[i * 5 + 2] || res[i * 5 + 3] || '';
    const freeUntil = (parseInt(res[i * 5 + 4], 10) || 0) + ENT.ALERT_FREE_DAYS * DAY;
    const evs = [];
    for (let k = 0; k + 1 < h.length; k += 2) {
      const f = String(h[k]).split('|');
      if (f[0] === day) evs.push({ t: +f[1], s: f[2], d: h[k + 1] });
    }
    evs.sort((a, b) => a.t - b.t);
    let out = evs.length ? dayOutcome('alerts', evs) : 'none';
    if (out === 'other') out = 'none';
    const waBad = evs.filter((e) => e.s === 'failed' || e.s === 'error').pop(), mailBad = evs.filter((e) => e.s === 'not_emailed').pop();
    const why = [waBad ? plainWhy(waBad.d) : '', mailBad ? 'email not sent: ' + plainWhy(String(mailBad.d).replace(/^could not email instead:\s*/, '')) : ''].filter(Boolean).join(' · ');
    const pass = uid ? await ENT.passUntil({ uid }) : 0;
    people.push({ p, name: String(pref.name || '').trim().split(/\s+/)[0] || '', role: pref.role || '', city: pref.city || '',
      uid, pass, out, why, subscribed: subSet.has(p), active: pass > Date.now() || freeUntil > Date.now(),
      credited: evs.some((e) => e.s === 'credited') });
  }
  // "got nothing": the alert failed and the email did too — or the run never reached them
  people.forEach((x) => {
    x.nothing = x.out === 'failed' || (x.out === 'none' && x.subscribed && x.active && !reachedAll);
    if (x.out === 'none' && x.nothing) x.why = ranToday ? plainWhy('ran out of time') : 'the 9 AM run did not happen today';
  });
  return { day, ranToday, stoppedEarly: !!(last && last.stopped_early), lastRun: last, people };
}

/* add one day to an active pass (uid and email keys, whichever exist) */
async function addDay(uid) {
  const rec = await mail.getRec(uid).catch(() => null);
  const ids = ['uid:' + String(uid).slice(0, 128)];
  if (rec && rec.e) ids.push('email:' + mail.normEmail(rec.e));
  const now = Date.now();
  let until = 0;
  for (const id of ids) {
    const o = j(await r1(['GET', 'r4u:pass:' + id]));
    const u = o && parseInt(o.u, 10);
    if (!(u > now)) continue;
    const nu = u + DAY;
    const val = JSON.stringify(Object.assign({}, o, { u: nu, x: (o.x || 0) + 1 }));
    await r1(['SET', 'r4u:pass:' + id, val, 'EX', String(Math.ceil((nu - now) / 1000) + 3600)]);
    if (nu > until) until = nu;
  }
  return { until, rec };
}

/* pass holders who got nothing today: +1 day (once), told by email */
async function makeGood(data, host) {
  const done = [];
  for (const x of data.people) {
    if (!x.nothing || !(x.pass > Date.now()) || !x.uid) continue;
    const once = await r1(['SET', 'jacredit:' + x.p + ':' + data.day, '1', 'NX', 'EX', String(3 * 86400)]);
    if (once !== 'OK') { x.credited = true; continue; }
    const { until, rec } = await addDay(x.uid);
    if (!until) { await r1(['DEL', 'jacredit:' + x.p + ':' + data.day]); continue; }
    x.credited = true; x.pass = until;
    await DL.log(host, 'alerts', x.p, 'credited', '1 day added to the pass (missed alert) · now till ' + fmt(until));
    let told = { ok: false, why: 'no-address' };
    if (rec && rec.e) told = await mail.send('alertcredit', Object.assign({}, rec, { role: x.role, until, seen: 'credit-' + data.day }), host).catch(() => ({ ok: false, why: 'error' }));
    x.told = told.ok;
    done.push(x.p);
  }
  return done;
}

const GROUPS = [
  ['nothing', 'Got nothing', '#b91c1c'],
  ['emailed', 'WhatsApp failed → emailed instead', '#b45309'],
  ['reached', 'Reached on WhatsApp', '#15803d'],
  ['sent', 'Sent, no delivery receipt yet', '#57534e'],
  ['nojobs', 'No new jobs for them today', '#57534e'],
  ['paused', 'Paused (free days used / pass ended)', '#57534e']];
function groupOf(x) {
  if (x.nothing) return 'nothing';
  if (x.out === 'read' || x.out === 'delivered') return 'reached';
  if (x.out === 'emailed') return 'emailed';
  if (x.out === 'sent') return 'sent';
  if (x.out === 'nothing') return 'nojobs';
  if (x.out === 'paused') return 'paused';
  return '';
}

function summarise(data, jsearch) {
  const g = {}; GROUPS.forEach(([k]) => { g[k] = []; });
  data.people.forEach((x) => { const k = groupOf(x); if (k) g[k].push(x); });
  const due = g.nothing.length + g.emailed.length + g.reached.length + g.sent.length;
  const got = g.reached.length + g.emailed.length + g.sent.length;
  const d = fmt(Date.parse(data.day + 'T12:00:00+05:30'));
  let subject;
  if (!data.ranToday) subject = '🚨 Job alerts ' + d + ': the 9 AM run did not happen';
  else if (g.nothing.length) subject = '⚠️ Job alerts ' + d + ': ' + g.nothing.length + (g.nothing.length === 1 ? ' person' : ' people') + ' got nothing';
  else subject = '✅ Job alerts ' + d + ': ' + got + ' of ' + due + ' reached';
  return { subject, groups: g, due, got, jsearch };
}

function html(s, data, host) {
  const desk = (/^(www\.)?resume4u\.help$/.test(host) ? SITE : 'https://' + host) + '/support.html';
  const row = (x) => '<tr><td style="padding:6px 0;border-top:1px solid #f0ebe4;font-size:14px;color:#1c1917">'
    + '<b>' + esc(x.name || 'No name') + '</b> <span style="color:#78716c">' + esc(mask(x.p)) + (x.role ? ' · ' + esc(x.role) + (x.city ? ', ' + esc(x.city) : '') : '') + '</span>'
    + '<div style="font-size:13px;color:#57534e">' + (x.pass > Date.now() ? 'Pass till ' + fmt(x.pass) : 'Free days') + (x.why ? ' · ' + esc(x.why) : '')
    + (x.credited ? ' · <b style="color:#15803d">+1 pass day added' + (x.told ? ', emailed' : '') + '</b>' : '') + '</div></td></tr>';
  const counts = GROUPS.map(([k, label, color]) => '<tr><td style="padding:5px 0;font-size:14px;color:' + color + '">' + label + '</td>'
    + '<td align="right" style="padding:5px 0;font:700 15px/1 -apple-system,Segoe UI,Roboto,Arial,sans-serif;color:' + color + '">' + s.groups[k].length + '</td></tr>').join('');
  const list = (k, title) => s.groups[k].length ? '<h3 style="margin:22px 0 4px;font-size:15px;color:#1c1917">' + title + '</h3><table role="presentation" width="100%" cellpadding="0" cellspacing="0">' + s.groups[k].slice(0, 40).map(row).join('') + '</table>' : '';
  return '<!doctype html><html><body style="margin:0;background:#f6f2ec"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">'
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border:1px solid #ece4d9;border-radius:14px"><tr><td style="padding:24px 24px 20px;font:400 14px/1.55 -apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#44403c">'
    + '<h1 style="margin:0 0 4px;font-size:19px;color:#1c1917">' + esc(s.subject.replace(/^\S+\s/, '')) + '</h1>'
    + '<p style="margin:0 0 14px;color:#78716c">Morning report, checked at 10:30 AM' + (/^(www\.)?resume4u\.help$/.test(host) ? '' : ' · ' + esc(host)) + '</p>'
    + (!data.ranToday ? '<p style="margin:0 0 14px;padding:10px 12px;background:#fef2f2;border:1px solid #fecaca;border-radius:8px;color:#991b1b"><b>The 9 AM alert run did not happen today.</b> Check the job-alerts function in Netlify (Logs → Functions). Pass holders were given an extra day.</p>' : '')
    + (data.stoppedEarly ? '<p style="margin:0 0 14px;padding:10px 12px;background:#fffbeb;border:1px solid #fde68a;border-radius:8px;color:#92400e">The run ran out of time before reaching everyone.</p>' : '')
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0">' + counts + '</table>'
    + (s.jsearch ? '<p style="margin:10px 0 0;font-size:13px;color:#78716c">JSearch searches today: ' + esc(s.jsearch) + '</p>' : '')
    + list('nothing', 'Got nothing') + list('emailed', 'Emailed instead')
    + '<p style="margin:22px 0 0"><a href="' + desk + '" style="display:inline-block;padding:10px 18px;background:#ea580c;color:#fff;border-radius:8px;text-decoration:none;font-weight:700">Open the support desk</a></p>'
    + '<p style="margin:12px 0 0;font-size:12px;color:#a8a29e">Only you get this. Numbers are shortened; the desk’s “Users &amp; deliveries” tab shows everyone in full.</p>'
    + '</td></tr></table></td></tr></table></body></html>';
}

async function emailOwner(s, data, host, manual) {
  const to = String(process.env.ALERT_REPORT_TO || '').split(',').map((x) => x.trim()).filter((x) => /@/.test(x));
  if (!to.length) return { ok: false, why: 'ALERT_REPORT_TO not set' };
  const key = process.env.RESEND_API_KEY;
  if (!key) return { ok: false, why: 'RESEND_API_KEY not set' };
  const prod = /^(www\.)?resume4u\.help$/.test(host);
  const subject = (prod ? '' : '[UAT] ') + s.subject;
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + key, 'content-type': 'application/json', 'Idempotency-Key': 'alertreport-' + (prod ? 'p' : 'u') + '-' + data.day + (manual ? '-' + Date.now() : '') },
      body: JSON.stringify({ from: process.env.MAIL_FROM || 'Resume4U <hello@resume4u.help>', to, subject, html: html(s, data, host), tags: [{ name: 'type', value: 'alertreport' }] })
    });
    return r.ok ? { ok: true } : { ok: false, why: 'resend-' + r.status };
  } catch (e) { return { ok: false, why: 'network' }; }
}

/* the whole thing. opts.apply: add the days and email the report (scheduled run, or &send=1) */
async function run(host, opts) {
  const o = opts || {};
  const day = o.day || DL.istDay();
  const data = await collect(host, day);
  const credited = o.apply ? await makeGood(data, host) : [];
  let jsearch = '';
  try { const J = require('./jobs.js'); jsearch = (await J.jsearchUsed()) + ' of ' + J.jsearchDailyLimit(); } catch (e) {}
  const s = summarise(data, jsearch);
  const emailed = o.apply ? await emailOwner(s, data, host, o.manual) : { ok: false, why: 'preview (add &send=1 to add the days and email it)' };
  const out = {
    day, subject: s.subject, run_happened: data.ranToday, ran_out_of_time: data.stoppedEarly,
    counts: Object.fromEntries(GROUPS.map(([k, label]) => [label, s.groups[k].length])),
    got_nothing: s.groups.nothing.map((x) => ({ who: (x.name || 'No name') + ' ' + mask(x.p), pass: x.pass > Date.now() ? 'till ' + fmt(x.pass) : 'free days', why: x.why, extra_day: x.credited ? 'added' : (x.pass > Date.now() ? (o.apply ? 'not added' : 'would be added with &send=1') : 'no pass') })),
    extra_days_added_now: credited.length,
    report_email: emailed.ok ? 'sent to ALERT_REPORT_TO' : 'not sent: ' + emailed.why,
    jsearch_searches_today: jsearch
  };
  if (o.apply) await r1(['SET', 'jobalerts:report', JSON.stringify(out), 'EX', String(8 * 86400)]);
  return out;
}

module.exports = { run, collect, makeGood, summarise, html, plainWhy, addDay };
