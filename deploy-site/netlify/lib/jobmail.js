/* jobmail.js — keeps the daily job alert from going quiet when WhatsApp won't deliver it.
 *
 * job-alerts.js saves each alert it hands to WhatsApp under jamsg:<message id> (the number,
 * its job-list page token and the job ids it marked as sent). When WhatsApp's delivery
 * receipt says that message FAILED (e.g. 131049 "healthy ecosystem engagement", which
 * WhatsApp uses to hold back business messages to people who haven't chatted with it),
 * whatsapp.js calls failed() here, which:
 *   1. puts those jobs back, so tomorrow's alert can still send them, and
 *   2. emails today's list to the Google account the number is linked to (once a day).
 */
const mail = require('./mail.js');
const ENT = require('./entitle.js');
const SITE = 'https://resume4u.help';
const istDay = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);

async function emailFor(phone) {
  const uid = await ENT.phoneUid(phone);
  if (!uid) return null;
  const rec = await mail.getRec(uid);
  return rec && rec.e ? rec : null;
}

/* the list template or text alert with this WhatsApp message id was not delivered */
async function failed(msgId, host, code) {
  const raw = await mail.redis(['GET', 'jamsg:' + msgId]);
  if (!raw) return { ok: false, why: 'not-a-job-alert' };
  let m; try { m = JSON.parse(raw); } catch (e) { return { ok: false, why: 'bad-record' }; }
  await mail.redis(['DEL', 'jamsg:' + msgId]);
  if (m.ids && m.ids.length) await mail.redis(['SREM', 'jobseen:' + m.p].concat(m.ids));
  await mail.redis(['INCR', 'jobalerts:failed:' + istDay()]);
  await mail.redis(['EXPIRE', 'jobalerts:failed:' + istDay(), String(8 * 86400)]);
  await mail.redis(['SET', 'jafail:' + m.p, JSON.stringify({ t: Date.now(), code: code || null }), 'EX', String(30 * 86400)]);
  return Object.assign({ restored: (m.ids || []).length }, await emailList(m.p, m.tok, host));
}

/* email the job list saved under jl:<tok> to the account linked to this number (once a day).
 * Also used straight away when WhatsApp refuses an alert at send time. */
async function emailList(phone, tok, host) {
  const rec = await emailFor(phone);
  if (!rec) return { ok: false, why: 'no-linked-email' };
  const once = await mail.redis(['SET', 'jamail:' + phone + ':' + istDay(), '1', 'NX', 'EX', String(2 * 86400)]);
  if (once !== 'OK' && process.env.UPSTASH_REDIS_REST_URL) return { ok: false, why: 'already-emailed-today' };
  let list = null; try { list = JSON.parse((await mail.redis(['GET', 'jl:' + tok])) || 'null'); } catch (e) {}
  if (!list || !(list.jobs || []).length) return { ok: false, why: 'no-jobs-to-email' };
  return mail.send('jobs', Object.assign({}, rec, { role: list.role, city: list.city, jobs: list.jobs, page: SITE + '/j/' + tok, seen: istDay() }), host);
}

/* the alerts stopped (free days used / pass ended) and WhatsApp can't be used to say so */
async function stopped(phone, role, pass, host) {
  const rec = await emailFor(phone);
  if (!rec) return { ok: false, why: 'no-linked-email' };
  return mail.send('alertsoff', Object.assign({}, rec, { role, pass: pass ? 1 : 0, seen: 'off-' + istDay() }), host);
}

module.exports = { failed, stopped, emailList, istDay };
