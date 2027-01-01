/* course-progress.js — which free courses a signed-in person has started and finished
 * (the /courses/ page). Google sign-in is required; progress is kept per account.
 *
 *   POST { action:'get', idToken }
 *   POST { action:'set', idToken, course, s:'started'|'done'|'none' }
 *   POST { action:'cert', idToken, course, url }      -> checks a certificate link, marks the course done
 *   POST { action:'watch', idToken, course, v, p, n } -> video lessons watched on our page (p = % of lesson v; n = lessons)
 *   all answer { status:'ok', courses:{ <id>:{ s, t, cert?:{u, ok}, watched? } }, watch:{ <id>:{ n, v:{ <video>:% } } } }
 *
 * Redis: hash r4u:courses:<uid> field <course> = "<s|d>:<ms>[|<v|a|w>|<url>]"
 *          (v = certificate checked with their name on it, a = certificate link added, w = every lesson watched here)
 *        hash r4u:watch:<uid> field <course> = {"n":12,"v":{"<videoId>":95}}
 */
const ENT = require('../lib/entitle.js');
const { wrap } = require('../lib/usage.js');

const H = { 'content-type': 'application/json', 'cache-control': 'no-store' };
const ID = /^[a-z0-9][a-z0-9-]{1,79}$/, VID = /^[A-Za-z0-9_-]{11}$/;
const MAX = 150;                       // courses per account (the page lists ~50)
const S = { started: 's', done: 'd' }, BACK = { s: 'started', d: 'done' };
const out = (code, o) => ({ statusCode: code, headers: H, body: JSON.stringify(o) });

/* certificate sites we check (the host or any sub-domain) */
const CERT_HOSTS = ['freecodecamp.org', 'credly.com', 'coursera.org', 'edx.org', 'learn.microsoft.com', 'hubspot.com', 'nptel.ac.in', 'swayam.gov.in',
  'kaggle.com', 'credential.net', 'accredible.com', 'exceedlms.com', 'grow.google', 'alison.com', 'linkedin.com', 'futurelearn.com', 'simplilearn.com',
  'mygreatlearning.com', 'skillindiadigital.gov.in', 'openwho.org', 'diksha.gov.in', 'netacad.com', 'udemy.com', 'cognitiveclass.ai', 'aws.amazon.com', 'skillsbuild.org'];
const hostOk = (h) => { h = String(h || '').toLowerCase(); return CERT_HOSTS.some((d) => h === d || h.endsWith('.' + d)); };

function parse(flat) {
  const o = {};
  if (!Array.isArray(flat)) return o;
  for (let i = 0; i + 1 < flat.length; i += 2) {
    const m = /^([sd]):(\d{1,15})(?:\|([vaw])\|(.{0,400}))?$/.exec(String(flat[i + 1] || ''));
    if (!m || !ID.test(String(flat[i]))) continue;
    const c = { s: BACK[m[1]], t: parseInt(m[2], 10) };
    if (m[3] === 'w') c.watched = true; else if (m[3]) c.cert = { u: m[4], ok: m[3] === 'v' };
    o[flat[i]] = c;
  }
  return o;
}
function parseWatch(flat) {
  const o = {};
  if (!Array.isArray(flat)) return o;
  for (let i = 0; i + 1 < flat.length; i += 2) { try { const w = JSON.parse(flat[i + 1]); if (ID.test(String(flat[i])) && w && w.v) o[flat[i]] = w; } catch (e) {} }
  return o;
}
async function room(key, id) {
  if (await ENT.redis(['HEXISTS', key, id])) return true;
  return (parseInt(await ENT.redis(['HLEN', key]), 10) || 0) < MAX;
}

/* is this a real certificate page, and does it carry their name? */
const words = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9\u0900-\u097f]+/g, ' ').trim();
async function checkCert(raw, name) {
  let u; try { u = new URL(String(raw || '').trim()); } catch (e) { return { ok: false, code: 'bad-link', error: 'That doesn’t look like a link. Copy the full certificate link (it starts with https://).' }; }
  if (u.protocol !== 'https:' || u.port || u.username || !hostOk(u.hostname)) return { ok: false, code: 'unknown-site', error: 'We can only check certificate links from course sites such as Coursera, NPTEL, freeCodeCamp, Credly, HubSpot, Microsoft Learn or Google.' };
  let r = null, html = '';
  const ac = new AbortController(), tm = setTimeout(() => ac.abort(), 8000);
  try {
    r = await fetch(u.href, { redirect: 'follow', signal: ac.signal, headers: { 'user-agent': 'Mozilla/5.0 (certificate check)', accept: 'text/html,application/json' } });
    let fin = null; try { fin = new URL(r.url || u.href); } catch (e) {}
    if (!fin || !hostOk(fin.hostname)) return { ok: false, code: 'unreachable', error: 'That link goes somewhere we can’t check.' };
    if (r.status === 200) html = (await r.text()).slice(0, 600000);
  } catch (e) { r = null; } finally { clearTimeout(tm); }
  if (!r || r.status !== 200) return { ok: false, code: 'unreachable', error: 'We couldn’t open that certificate. Check the link is public and try again.' };
  const page = ' ' + words(html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, (m) => /application\/(ld\+)?json/.test(m) ? m : ' ').replace(/<[^>]+>/g, ' ')) + ' ';
  const toks = words(name).split(' ').filter((t) => t.length >= 2);
  const named = toks.length > 0 && toks.every((t) => page.indexOf(' ' + t + ' ') !== -1);
  return { ok: true, verified: named, url: u.href.slice(0, 400) };
}

exports.handler = wrap('course-progress', async (event) => {
  if (event.httpMethod !== 'POST') return out(405, { error: 'Method not allowed' });
  let body = {};
  try { body = JSON.parse(event.body || '{}'); } catch (e) {}
  const who = await ENT.verifyIdToken(body.idToken);
  if (!who) return out(401, { status: 'error', code: 'sign-in-required', error: 'Sign in with Google to save your course progress.' });
  const uid = String(who.uid).slice(0, 128), key = 'r4u:courses:' + uid, wkey = 'r4u:watch:' + uid;
  const id = String(body.course || '');
  let extra = {};

  if (body.action === 'set') {
    const s = String(body.s || '');
    if (!ID.test(id)) return out(400, { status: 'error', error: 'bad course' });
    if (s === 'none') await ENT.redis(['HDEL', key, id]);
    else if (S[s]) {
      if (!(await room(key, id))) return out(400, { status: 'error', error: 'too many courses' });
      await ENT.redis(['HSET', key, id, S[s] + ':' + Date.now()]);
    } else return out(400, { status: 'error', error: 'bad status' });
  } else if (body.action === 'cert') {
    if (!ID.test(id)) return out(400, { status: 'error', error: 'bad course' });
    if (!(await room(key, id))) return out(400, { status: 'error', error: 'too many courses' });
    const c = await checkCert(body.url, who.name || '');
    if (!c.ok) return out(422, { status: 'error', code: c.code, error: c.error });
    await ENT.redis(['HSET', key, id, 'd:' + Date.now() + '|' + (c.verified ? 'v' : 'a') + '|' + c.url.replace(/\|/g, '%7C')]);
    extra = { cert: { ok: c.verified } };
  } else if (body.action === 'watch') {
    const v = String(body.v || ''), p = Math.max(0, Math.min(100, parseInt(body.p, 10) || 0)), n = Math.max(1, Math.min(300, parseInt(body.n, 10) || 1));
    if (!ID.test(id) || !VID.test(v)) return out(400, { status: 'error', error: 'bad lesson' });
    if (!(await room(key, id))) return out(400, { status: 'error', error: 'too many courses' });
    let w = null; try { w = JSON.parse(await ENT.redis(['HGET', wkey, id]) || 'null'); } catch (e) {}
    if (!w || typeof w.v !== 'object') w = { n, v: {} };
    w.n = n;
    if (!(v in w.v) && Object.keys(w.v).length >= 300) return out(400, { status: 'error', error: 'too many lessons' });
    w.v[v] = Math.max(w.v[v] || 0, p);
    await ENT.redis(['HSET', wkey, id, JSON.stringify(w)]);
    const watched = Object.keys(w.v).filter((k) => w.v[k] >= 90).length;
    const cur = parse([id, await ENT.redis(['HGET', key, id])])[id];
    if (watched >= n && (!cur || cur.s !== 'done')) await ENT.redis(['HSET', key, id, 'd:' + Date.now() + '|w|']);   // every lesson watched here: done
    else if (!cur) await ENT.redis(['HSET', key, id, 's:' + Date.now()]);
  } else if (body.action !== 'get') return out(400, { status: 'error', error: 'bad action' });

  const [all, wall] = await Promise.all([ENT.redis(['HGETALL', key]), ENT.redis(['HGETALL', wkey])]);
  return out(200, Object.assign({ status: 'ok', courses: parse(all), watch: parseWatch(wall) }, extra));
});
module.exports.CERT_HOSTS = CERT_HOSTS;
