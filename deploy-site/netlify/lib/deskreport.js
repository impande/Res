'use strict';
/*
 * deskreport.js — the support desk's "Users & deliveries" tab: every account and WhatsApp
 * subscriber, the services they have, and what was delivered (or not) on each day.
 *
 * report(host, days) reads (never writes):
 *   accounts          Firebase Authentication (lib/fbadmin.js)
 *   passes            r4u:pass:uid:<uid> / r4u:pass:email:<email>, auto-renew r4u:subs:<uid>
 *   free uses         r4u:free:<kind>:<uid>  (cover letter, LinkedIn, site mock) · r4u:free:mock:<phone>
 *   job alerts        jobalerts:subs, jobalert:<p>, jafree:<p>, jaend:<p>, jafail:<p>, lastseen:<p>,
 *                     wamap:/japass:<p> (number → account), r4u:uphone:<uid> (account → number)
 *   delivery log      <P>:dl:* (lib/dlog.js), plus the last 7 days of WhatsApp receipts (wastatus:<p>)
 *                     for days before the log existed
 */
const DL = require('./dlog.js');
const DAY = DL.DAY_MS;
const ALERT_FREE_DAYS = 15;

function j(s) { try { return s ? JSON.parse(s) : null; } catch (e) { return null; } }
function hgetall(arr) { const o = {}; if (Array.isArray(arr)) for (let i = 0; i + 1 < arr.length; i += 2) o[arr[i]] = arr[i + 1]; return o; }

/* the outcome of one day for a service, from that day's events */
function dayOutcome(svc, evs) {
  const has = (s) => evs.some((e) => e.s === s);
  if (svc === 'alerts') {
    if (has('read')) return 'read';
    if (has('delivered')) return 'delivered';
    if (has('failed') || has('not_emailed')) return has('emailed') ? 'emailed' : 'failed';
    if (has('sent')) return 'sent';
    if (has('no_new') || has('no_listings')) return 'nothing';
    if (has('paused') || has('ended')) return 'paused';
    return 'other';
  }
  const ok = evs.filter((e) => DL.KIND[e.s] === 'ok').length, bad = evs.filter((e) => DL.KIND[e.s] === 'fail').length;
  return bad && !ok ? 'failed' : bad ? 'mixed' : ok ? 'ok' : 'other';
}

async function report(host, daysWanted) {
  const days = Math.max(1, Math.min(DL.KEEP, parseInt(daysWanted, 10) || 30));
  const P = DL.prefix(host), now = Date.now(), today = DL.istDay(now);
  const dayList = []; for (let i = days - 1; i >= 0; i--) dayList.push(DL.istDay(now - i * DAY));
  const first = dayList[0];
  const notes = [];

  /* 1. accounts */
  let accounts = [];
  try { accounts = await require('./fbadmin.js').listUsers(); }
  catch (e) { notes.push('Accounts could not be read from Firebase (' + String(e && e.message || e).slice(0, 120) + '). People are listed from job alerts and the delivery log only.'); }

  /* 2. who has a log, WhatsApp subscribers, day counters */
  const [whoRaw, subs] = await DL.pipeline([['ZRANGE', P + ':dl:who', '0', '-1'], ['SMEMBERS', 'jobalerts:subs']]);
  const logKeys = (whoRaw || []).map((x) => String(x));
  const phones = new Set((subs || []).map(String));
  logKeys.forEach((k) => { const [svc, id] = [k.slice(0, k.indexOf('|')), k.slice(k.indexOf('|') + 1)]; if (svc === 'alerts' || svc === 'wa') phones.add(id); });

  /* 3. per account: pass, number, free uses, auto-renew */
  const AK = ['pu', 'pe', 'ph', 'cl', 'li', 'mw', 'ar'];
  const ac = [];
  accounts.forEach((a) => ac.push(['GET', 'r4u:pass:uid:' + a.uid], ['GET', 'r4u:pass:email:' + (a.email || '-')], ['GET', 'r4u:uphone:' + a.uid],
    ['GET', 'r4u:free:cover_letter:' + a.uid], ['GET', 'r4u:free:linkedin:' + a.uid], ['GET', 'r4u:free:mock_web:' + a.uid], ['GET', 'r4u:subs:' + a.uid]));
  const ar = await DL.pipeline(ac);
  const acc = {};
  accounts.forEach((a, i) => { const o = {}; AK.forEach((k, n) => { o[k] = ar[i * AK.length + n]; }); acc[a.uid] = o; if (o.ph) phones.add(String(o.ph)); });

  /* 4. per WhatsApp number */
  const PK = ['sub', 'free', 'wm', 'jp', 'end', 'fail', 'seen', 'rc', 'mk'];
  const plist = [...phones];
  const pc = [];
  plist.forEach((p) => pc.push(['GET', 'jobalert:' + p], ['GET', 'jafree:' + p], ['GET', 'wamap:' + p], ['GET', 'japass:' + p], ['GET', 'jaend:' + p],
    ['GET', 'jafail:' + p], ['GET', 'lastseen:' + p], ['LRANGE', 'wastatus:' + p, '0', '14'], ['GET', 'r4u:free:mock:' + p]));
  const pr = await DL.pipeline(pc);
  const ph = {};
  plist.forEach((p, i) => { const o = {}; PK.forEach((k, n) => { o[k] = pr[i * PK.length + n]; }); ph[p] = o; });

  /* 5. the log itself, and the per-day counters */
  const lr = await DL.pipeline(logKeys.map((k) => ['HGETALL', P + ':dl:' + k.slice(0, k.indexOf('|')) + ':' + k.slice(k.indexOf('|') + 1)])
    .concat(dayList.map((d) => ['HGETALL', P + ':dl:day:' + d])));
  const logs = {};   // "svc|id" → [{day,t,s,d}]
  logKeys.forEach((k, i) => {
    const h = hgetall(lr[i]); const evs = [];
    Object.keys(h).forEach((f) => { const [day, t, s] = f.split('|'); if (day >= first) evs.push({ day, t: +t, s, d: h[f] }); });
    evs.sort((a, b) => a.t - b.t);
    if (evs.length) logs[k] = evs;
  });
  const counters = {}; dayList.forEach((d, i) => { counters[d] = hgetall(lr[logKeys.length + i]); });

  /* 6. people: accounts first, then numbers and addresses with no account */
  const people = [], byUid = {}, byEmail = {}, byPhone = {};
  function person(o) { const p = Object.assign({ name: '', email: '', uid: '', phones: [], created: 0, lastLogin: 0, pass: null, free: {}, alerts: null, log: {} }, o); people.push(p); if (p.uid) byUid[p.uid] = p; if (p.email) byEmail[p.email] = p; return p; }
  accounts.forEach((a) => {
    const o = acc[a.uid] || {}, pu = j(o.pu), pe = j(o.pe), best = [pu, pe].filter(Boolean).sort((x, y) => (+y.u || 0) - (+x.u || 0))[0];
    const subsRec = j(o.ar), lastSub = Array.isArray(subsRec) ? subsRec[0] : null;
    const p = person({ uid: a.uid, name: a.name, email: a.email, created: a.created, lastLogin: a.lastLogin || 0, disabled: a.disabled,
      pass: best ? { until: +best.u || 0, type: best.p || '', bought: +best.t || 0, active: (+best.u || 0) > now } : null,
      autorenew: lastSub ? { status: lastSub.s || '', next: lastSub.n || 0 } : null,
      free: { cover_letter: +o.cl || 0, linkedin: +o.li || 0, mock_web: +o.mw || 0 } });
    if (o.ph) { p.phones.push(String(o.ph)); byPhone[String(o.ph)] = p; }
  });
  plist.forEach((pn) => {
    const o = ph[pn] || {}, uid = o.wm || o.jp || '';
    let p = byPhone[pn] || (uid && byUid[uid]) || null;
    if (!p) p = person({ name: '', phones: [] });
    if (p.phones.indexOf(pn) === -1) p.phones.push(pn);
    byPhone[pn] = p;
    const sub = j(o.sub), start = +o.free || 0, end = +o.end || 0, fail = j(o.fail);
    const passOn = !!(p.pass && p.pass.active);
    if (sub || start || end) {
      const freeUntil = start ? start + ALERT_FREE_DAYS * DAY : 0;
      p.alerts = p.alerts || {};
      Object.assign(p.alerts, { phone: pn, subscribed: !!sub, role: sub && sub.role || '', city: sub && sub.city || '', via: sub && sub.via || (sub ? 'whatsapp' : ''), since: sub && sub.since || 0,
        freeStart: start, freeUntil, onFree: !!(sub && freeUntil > now), onPass: !!(sub && passOn),
        on: !!(sub && (freeUntil > now || passOn)), linked: !!uid, lastMessage: +o.seen || 0, inWindow: !!(+o.seen && now - +o.seen < DAY),
        lastBlocked: fail ? { t: fail.t, code: fail.code } : null, stoppedTold: end || 0 });
      if (!p.name && sub && sub.name) p.name = sub.name;
    }
    if (+o.mk) p.free.mock_wa = +o.mk;
    // receipts from the 7 days before the log existed: morning ones (03:20–05:30 UTC) are the 9 AM alert
    const rc = (o.rc || []).map(j).filter(Boolean);
    p._rc = (p._rc || []).concat(rc.map((r) => Object.assign({ phone: pn }, r)));
  });
  Object.keys(logs).forEach((k) => {
    const svc = k.slice(0, k.indexOf('|')), id = k.slice(k.indexOf('|') + 1);
    let p = null;
    if (svc === 'alerts' || svc === 'wa') p = byPhone[id];
    else if (svc === 'email') p = byEmail[id] || person({ email: id });
    else p = byUid[id] || person({ uid: id, name: '(account not found)' });
    if (!p) { p = person({ phones: [id] }); byPhone[id] = p; }
    p.log[svc] = (p.log[svc] || []).concat(logs[k]).sort((a, b) => a.t - b.t);
  });

  /* 7. per person, per service, per day; plus the backfill from receipts */
  const RANK = { read: 6, delivered: 5, emailed: 4, sent: 3, failed: 2, nothing: 1, paused: 1, other: 0 };
  people.forEach((p) => {
    p.days = {};
    Object.keys(p.log).forEach((svc) => {
      const by = {}; p.log[svc].forEach((e) => { (by[e.day] = by[e.day] || []).push(e); });
      p.days[svc] = {}; Object.keys(by).forEach((d) => { p.days[svc][d] = dayOutcome(svc, by[d]); });
    });
    (p._rc || []).forEach((r) => {
      const t = +r.t || 0, utc = new Date(t), mins = utc.getUTCHours() * 60 + utc.getUTCMinutes(), d = DL.istDay(t);
      if (d < first || mins < 200 || mins > 330) return;
      const st = r.status === 'read' ? 'read' : r.status === 'delivered' ? 'delivered' : r.status === 'failed' ? 'failed' : r.status === 'sent' ? 'sent' : '';
      if (!st) return;
      p.days.alerts = p.days.alerts || {};
      if (p.log.alerts && p.log.alerts.some((e) => e.day === d)) return;          // the log has this day
      const cur = p.days.alerts[d];
      if (!cur || RANK[st] > RANK[cur]) p.days.alerts[d] = st;
      p.log.alerts = (p.log.alerts || []);
      p.log.alerts.push({ day: d, t, s: st, d: (r.err ? [r.err.code, r.err.title].filter(Boolean).join(' · ') + ' · ' : '') + 'from WhatsApp receipt (before the log started)', receipt: true });
    });
    if (p.log.alerts) p.log.alerts.sort((a, b) => a.t - b.t);
    delete p._rc;
    p.counts = {};
    Object.keys(p.log).forEach((svc) => {
      const c = { ok: 0, fail: 0, info: 0 };
      if (svc === 'alerts') Object.values(p.days.alerts || {}).forEach((o) => { if (o === 'read' || o === 'delivered') c.ok++; else if (o === 'failed' || o === 'emailed') c.fail++; else c.info++; });
      else p.log[svc].forEach((e) => { c[DL.KIND[e.s] || 'info']++; });
      p.counts[svc] = c;
    });
    p.services = [];
    if (p.pass && p.pass.active) p.services.push('pass');
    if (p.alerts && p.alerts.on) p.services.push('alerts');
    ['pdf', 'tool', 'email', 'pay'].forEach((s) => { if (p.log[s]) p.services.push(s); });
    p.lastActivity = Math.max(p.lastLogin || 0, p.alerts && p.alerts.lastMessage || 0, ...Object.values(p.log).map((l) => l.length ? l[l.length - 1].t : 0));
  });
  people.sort((a, b) => (b.lastActivity || 0) - (a.lastActivity || 0));

  /* 8. the summary */
  const alertDays = dayList.map((d) => {
    const c = { day: d, read: 0, delivered: 0, emailed: 0, failed: 0, sent: 0, nothing: 0, paused: 0 };
    people.forEach((p) => { const o = p.days.alerts && p.days.alerts[d]; if (o && c[o] !== undefined) c[o]++; });
    return c;
  });
  const services = {};
  DL.SVCS.forEach((svc) => { services[svc] = { ok: 0, fail: 0, info: 0, byStatus: {} }; });
  dayList.forEach((d) => {
    Object.keys(counters[d]).forEach((f) => {
      const [svc, st] = f.split('|'), n = +counters[d][f] || 0; const s = services[svc]; if (!s) return;
      s.byStatus[st] = (s.byStatus[st] || 0) + n; s[DL.KIND[st] || 'info'] += n;
    });
  });
  // job alerts are counted by person-days (a "sent" then "delivered" is one delivered day)
  const ad = { ok: 0, fail: 0, info: 0, byStatus: {} };
  alertDays.forEach((c) => { ad.ok += c.read + c.delivered; ad.fail += c.failed + c.emailed; ad.info += c.nothing + c.paused + c.sent;
    ['read', 'delivered', 'emailed', 'failed', 'sent', 'nothing', 'paused'].forEach((k) => { ad.byStatus[k] = (ad.byStatus[k] || 0) + c[k]; }); });
  services.alerts = ad;
  const reasons = {};
  people.forEach((p) => Object.keys(p.log).forEach((svc) => p.log[svc].forEach((e) => {
    if (DL.KIND[e.s] !== 'fail') return;
    const why = String(e.d || e.s).replace(/ · from WhatsApp receipt.*$/, '').replace(/^manual run · /, '').slice(0, 90);
    const k = svc + '|' + why; reasons[k] = reasons[k] || { svc, why, n: 0, people: new Set() }; reasons[k].n++; reasons[k].people.add(p.uid || p.email || p.phones[0] || '?');
  })));
  const accN = accounts.length;
  const summary = {
    accounts: accN, newAccounts: accounts.filter((a) => a.created >= now - days * DAY).length,
    activeInRange: people.filter((p) => p.lastActivity >= now - days * DAY).length,
    passes: { active: people.filter((p) => p.pass && p.pass.active).length, d7: people.filter((p) => p.pass && p.pass.active && p.pass.type === '7d').length,
      d30: people.filter((p) => p.pass && p.pass.active && p.pass.type === '30d').length, autorenew: people.filter((p) => p.autorenew && p.autorenew.status === 'active').length,
      endingSoon: people.filter((p) => p.pass && p.pass.active && p.pass.until - now < 3 * DAY).length },
    alerts: { subscribers: people.filter((p) => p.alerts && p.alerts.subscribed).length, on: people.filter((p) => p.alerts && p.alerts.on).length,
      onFree: people.filter((p) => p.alerts && p.alerts.on && p.alerts.onFree && !p.alerts.onPass).length, onPass: people.filter((p) => p.alerts && p.alerts.onPass).length,
      paused: people.filter((p) => p.alerts && p.alerts.subscribed && !p.alerts.on).length, noAccount: people.filter((p) => p.alerts && p.alerts.subscribed && !p.alerts.linked).length,
      neverMessaged: people.filter((p) => p.alerts && p.alerts.subscribed && !p.alerts.lastMessage).length,
      blocked7d: people.filter((p) => p.alerts && p.alerts.lastBlocked && now - p.alerts.lastBlocked.t < 7 * DAY).length },
    services, alertDays,
    reasons: Object.values(reasons).map((r) => ({ svc: r.svc, why: r.why, n: r.n, people: r.people.size })).sort((a, b) => b.n - a.n).slice(0, 25),
    logSince: null
  };
  const allT = people.flatMap((p) => Object.values(p.log).flat().filter((e) => !e.receipt).map((e) => e.t));
  summary.logSince = allT.reduce((m, t) => (t && (!m || t < m) ? t : m), 0);
  return { env: P === 'tr' ? 'production' : 'test', generated: now, today, days, dayList, summary, people, notes };
}

module.exports = { report, dayOutcome };
