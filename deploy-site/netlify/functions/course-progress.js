/* course-progress.js — which free courses a signed-in person has started and finished
 * (the /courses/ page). Google sign-in is required; progress is kept per account.
 *
 *   POST { action:'get', idToken }                          -> { status:'ok', courses:{ <id>:{s:'started'|'done', t:ms} } }
 *   POST { action:'set', idToken, course:<id>, s:'started'|'done'|'none' } -> same, after the change
 *
 * Stored in Redis: hash r4u:courses:<uid>, field <course id>, value "<s>:<ms>". No expiry.
 */
const ENT = require('../lib/entitle.js');
const { wrap } = require('../lib/usage.js');

const H = { 'content-type': 'application/json', 'cache-control': 'no-store' };
const ID = /^[a-z0-9][a-z0-9-]{1,79}$/;
const MAX = 150;                       // courses per account (the page lists ~40)
const S = { started: 's', done: 'd' }, BACK = { s: 'started', d: 'done' };
const out = (code, o) => ({ statusCode: code, headers: H, body: JSON.stringify(o) });

function parse(flat) {
  const o = {};
  if (!Array.isArray(flat)) return o;
  for (let i = 0; i + 1 < flat.length; i += 2) {
    const m = /^([sd]):(\d{1,15})$/.exec(String(flat[i + 1] || ''));
    if (m && ID.test(String(flat[i]))) o[flat[i]] = { s: BACK[m[1]], t: parseInt(m[2], 10) };
  }
  return o;
}

exports.handler = wrap('course-progress', async (event) => {
  if (event.httpMethod !== 'POST') return out(405, { error: 'Method not allowed' });
  let body = {};
  try { body = JSON.parse(event.body || '{}'); } catch (e) {}
  const who = await ENT.verifyIdToken(body.idToken);
  if (!who) return out(401, { status: 'error', code: 'sign-in-required', error: 'Sign in with Google to save your course progress.' });
  const key = 'r4u:courses:' + String(who.uid).slice(0, 128);

  if (body.action === 'set') {
    const id = String(body.course || ''), s = String(body.s || '');
    if (!ID.test(id)) return out(400, { status: 'error', error: 'bad course' });
    if (s === 'none') await ENT.redis(['HDEL', key, id]);
    else if (S[s]) {
      const have = await ENT.redis(['HEXISTS', key, id]);
      if (!have && (parseInt(await ENT.redis(['HLEN', key]), 10) || 0) >= MAX) return out(400, { status: 'error', error: 'too many courses' });
      await ENT.redis(['HSET', key, id, S[s] + ':' + Date.now()]);
    } else return out(400, { status: 'error', error: 'bad status' });
  } else if (body.action !== 'get') return out(400, { status: 'error', error: 'bad action' });

  return out(200, { status: 'ok', courses: parse(await ENT.redis(['HGETALL', key])) });
});
