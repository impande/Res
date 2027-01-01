/* entitle.js — who may use what: the Job Hunt Pass and the free samples.
 *
 *   passUntil({uid, email})  → ms timestamp the account's pass runs until (0 = none)
 *   verifyIdToken(idToken)   → { uid, email } for a real signed-in Google user, else null
 *   takeFree(kind, uid)      → { ok, used, limit } — counts one free use (only when allowed)
 *   peekFree(kind, uid)      → { left, used, limit } — no counting
 *   phoneUid(phone)          → uid connected to a WhatsApp number (alerts / mock interview)
 *   FREE                     → the free sample of each tool
 *
 * Pass records are written by razorpay-webhook.js: r4u:pass:<uid:..|email:..> = {u,p,t}.
 * Old ₹9 records (r4u:paid:<id> = paidAt) are worth 24 hours.
 */
const passes = require('./passes.js');

const FB_KEY = process.env.WEB_FIREBASE_API_KEY || 'AIzaSyDUgpJQ8PbQgwqj1EUAe9Va4iG8BnNQm10';
const DAY = passes.DAY_MS;

// Free samples, per signed-in account. `days` = how often the sample comes back.
const FREE = {
  cover_letter: { limit: 1, days: 30, label: 'cover letter' },
  linkedin:     { limit: 1, days: 30, label: 'LinkedIn rewrite' },
  mock:         { limit: 1, days: 30, label: 'mock interview' },     // per WhatsApp number
  mock_web:     { limit: 1, days: 30, label: 'mock interview' },     // interview chat on the site, per account
};
const INTERVIEW_FREE_ANSWERS = 5;       // interview prep: answer outlines shown free
const ALERT_FREE_DAYS = 15;             // WhatsApp job alerts, free, once per number per 120 days

async function redis(cmd) {
  const url = process.env.UPSTASH_REDIS_REST_URL, tok = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !tok) return null;
  try {
    const r = await fetch(url.replace(/\/$/, ''), {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + tok, 'content-type': 'application/json' },
      body: JSON.stringify(cmd)
    });
    const j = await r.json().catch(() => ({}));
    return j ? j.result : null;
  } catch (e) {
    console.error('[entitle] redis failed', e && e.message);
    return null;
  }
}

async function passUntil(who) {
  const ids = [];
  if (who && who.uid) ids.push('uid:' + String(who.uid).slice(0, 128));
  if (who && who.email) ids.push('email:' + String(who.email).trim().toLowerCase().slice(0, 200));
  let until = 0;
  for (const id of ids) {
    const v = await redis(['GET', 'r4u:pass:' + id]);
    if (v) { let o = null; try { o = JSON.parse(v); } catch (e) {} const u = o && parseInt(o.u, 10); if (u > until) until = u; }
    const old = parseInt(await redis(['GET', 'r4u:paid:' + id]), 10);
    if (old && old + DAY > until) until = old + DAY;
  }
  return until > Date.now() ? until : 0;
}

async function verifyIdToken(idToken) {
  if (!idToken || typeof idToken !== 'string' || idToken.length > 4096) return null;
  try {
    const r = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + FB_KEY, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ idToken })
    });
    const j = await r.json().catch(() => ({}));
    const u = j && j.users && j.users[0];
    return u && u.localId ? { uid: u.localId, email: (u.email || '').toLowerCase(), name: String(u.displayName || '').slice(0, 120) } : null;
  } catch (e) { console.error('[entitle] verify failed', e && e.message); return null; }
}

function freeKey(kind, id) { return 'r4u:free:' + kind + ':' + String(id).slice(0, 128); }

async function peekFree(kind, id) {
  const f = FREE[kind]; if (!f || !id) return { left: 0, used: 0, limit: 0 };
  const used = parseInt(await redis(['GET', freeKey(kind, id)]), 10) || 0;
  return { left: Math.max(0, f.limit - used), used, limit: f.limit };
}

// Count one free use. INCR first so two tabs can't both get the last one.
async function takeFree(kind, id) {
  const f = FREE[kind]; if (!f || !id) return { ok: false, used: 0, limit: 0 };
  const k = freeKey(kind, id);
  const n = parseInt(await redis(['INCR', k]), 10);
  if (!n) return { ok: true, used: 0, limit: f.limit, unchecked: true };   // Redis down: don't block people
  if (n === 1) await redis(['EXPIRE', k, String(f.days * 86400)]);
  if (n > f.limit) { await redis(['DECR', k]); return { ok: false, used: f.limit, limit: f.limit }; }
  return { ok: true, used: n, limit: f.limit };
}
// Give a free use back (the tool failed, so it shouldn't count).
async function refundFree(kind, id) {
  if (!FREE[kind] || !id) return;
  const n = parseInt(await redis(['DECR', freeKey(kind, id)]), 10);
  if (n < 0) await redis(['SET', freeKey(kind, id), '0', 'KEEPTTL']);
}

// A WhatsApp number's account: connected with a code from the site (wamap, proves the
// phone), or given with the web job-alert form while signed in (japass, alerts only).
async function phoneUid(phone) {
  const p = String(phone || '').replace(/\D/g, '');
  if (!p) return '';
  return (await redis(['GET', 'wamap:' + p])) || (await redis(['GET', 'japass:' + p])) || '';
}

/* WhatsApp job alerts: 15 free days per number (counted from the first day they're
 * on, again after 120 days), then for as long as a connected account's pass runs.
 * jafree:<phone> = the day the free days started. */
async function alertAccess(phone) {
  const p = String(phone || '').replace(/\D/g, '');
  const start = parseInt(await redis(['GET', 'jafree:' + p]), 10) || 0;
  const uid = await phoneUid(p);
  const pass = uid ? await passUntil({ uid }) : 0;
  const freeUntil = start ? start + ALERT_FREE_DAYS * DAY : 0;
  return { start, freeUntil, pass, uid, until: Math.max(freeUntil, pass), fresh: !start && !pass };
}
// Start the free days if they haven't been used (and there's no pass). Returns alertAccess().
async function alertStart(phone) {
  const p = String(phone || '').replace(/\D/g, '');
  let a = await alertAccess(p);
  if (a.fresh) {
    await redis(['SET', 'jafree:' + p, String(Date.now()), 'NX', 'EX', String(120 * 86400)]);
    a = await alertAccess(p);
    if (!a.start && !process.env.UPSTASH_REDIS_REST_URL) a = Object.assign(a, { start: Date.now(), freeUntil: Date.now() + ALERT_FREE_DAYS * DAY, until: Date.now() + ALERT_FREE_DAYS * DAY });
  }
  return a;
}
/* An account's WhatsApp number (the other way round from phoneUid), so the site can tell
 * whether that account's job alerts are on and whether its free days are used.
 * Saved whenever a number is connected to an account; the daily alert run fills it in
 * for people who connected before this existed. r4u:uphone:<uid> = phone, 120 days. */
async function rememberPhone(uid, phone) {
  const p = String(phone || '').replace(/\D/g, ''), u = String(uid || '').slice(0, 128);
  if (!p || !u) return;
  await redis(['SET', 'r4u:uphone:' + u, p, 'EX', String(120 * 86400)]);
}
// { known, on, freeLeft, freeUntil, pass, masked } for a signed-in account.
//   known:false  → no number connected yet (the free days can't have been used by this account)
//   on           → alerts are running today (free days or pass)
//   freeLeft     → the number's 15 free days haven't started yet
async function accountAlerts(uid) {
  const pass = await passUntil({ uid });
  const p = uid ? await redis(['GET', 'r4u:uphone:' + String(uid).slice(0, 128)]) : null;
  if (!p) return { known: false, on: false, freeLeft: true, freeUntil: 0, pass };
  const a = await alertAccess(p);
  const sub = !!(await redis(['GET', 'jobalert:' + p]));
  const now = Date.now();
  return { known: true, on: sub && a.until > now, freeLeft: !a.start, freeUntil: a.freeUntil, pass: Math.max(pass, a.pass || 0), masked: '••••' + String(p).slice(-4) };
}
function fmtDate(ms) { return new Date(ms).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' }); }

module.exports = { rememberPhone, accountAlerts, alertAccess, alertStart, fmtDate, FREE, INTERVIEW_FREE_ANSWERS, ALERT_FREE_DAYS, passUntil, verifyIdToken, peekFree, takeFree, refundFree, phoneUid, redis };
