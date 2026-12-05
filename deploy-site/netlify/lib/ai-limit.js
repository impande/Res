/* ai-limit.js — protects the AI budget from scripts and abuse.
 *
 * Counts AI requests per source in Upstash Redis and refuses (HTTP 429) once a source goes far
 * beyond normal use. Limits are generous so real people never meet them, including a college lab
 * where many students share one internet connection:
 *   per person (connection + browser id) : 60 per 10 min, 300 per day
 *   per connection (whole office/college) : 300 per 10 min, 1500 per day
 *   whole site                            : 15000 per day (safety cap)
 * All overridable with env vars (AI_PER_10M, AI_PER_DAY, AI_IP_PER_10M, AI_IP_PER_DAY, AI_DAILY_CAP).
 * The connection address is hashed one-way before it is used in a key, so it is never stored readably.
 * Fails OPEN: if Redis is unreachable, requests go through.
 */
const crypto = require('crypto');

function clientIp(event) {
  const h = (event && event.headers) || {};
  const ip = h['x-nf-client-connection-ip'] || h['client-ip'] || (h['x-forwarded-for'] || '').split(',')[0] || '';
  return String(ip).trim() || 'unknown';
}
function ipHash(event) {
  return crypto.createHash('sha256').update(clientIp(event) + '|' + (process.env.RL_SALT || 'r4u-rl-v1')).digest('hex').slice(0, 16);
}
function visitorId(event) {
  const h = (event && event.headers) || {};
  const v = String(h['x-r4u-v'] || h['X-R4u-V'] || '').slice(0, 24);
  return /^v[a-z0-9]{6,22}$/.test(v) ? v : '';
}
function prefixFor(event) {
  const host = String(((event && event.headers) || {}).host || '').toLowerCase().split(':')[0];
  return (host === 'resume4u.help' || host === 'www.resume4u.help') ? 'tr' : 'tru';
}
async function pipe(cmds) {
  const url = process.env.UPSTASH_REDIS_REST_URL, tok = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !tok) return null;
  try {
    const r = await fetch(url.replace(/\/$/, '') + '/pipeline', { method: 'POST', headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: JSON.stringify(cmds.map(c => c.map(String))) });
    const j = await r.json().catch(() => null);
    return Array.isArray(j) ? j.map(x => x && x.result) : null;
  } catch (e) { console.error('[ai-limit] redis failed', e && e.message); return null; }
}
const n = (k, d) => { const v = parseInt(process.env[k] || '', 10); return v > 0 ? v : d; };

/* Returns { ok:true } or { ok:false, status:429, message } */
async function aiLimit(event, kind) {
  const ip = ipHash(event), vid = visitorId(event);
  const who = ip + ':' + (vid || 'novid');
  const now = Date.now(), slot = Math.floor(now / 600000), day = new Date(now + 5.5 * 3600e3).toISOString().slice(0, 10);
  const K = {
    p10: 'ai:rl:p10:' + slot + ':' + who, pd: 'ai:rl:pd:' + day + ':' + who,
    i10: 'ai:rl:i10:' + slot + ':' + ip, id: 'ai:rl:id:' + day + ':' + ip, g: 'ai:rl:g:' + day
  };
  const res = await pipe([
    ['INCR', K.p10], ['EXPIRE', K.p10, 700], ['INCR', K.pd], ['EXPIRE', K.pd, 90000],
    ['INCR', K.i10], ['EXPIRE', K.i10, 700], ['INCR', K.id], ['EXPIRE', K.id, 90000],
    ['INCR', K.g], ['EXPIRE', K.g, 90000]
  ]);
  if (!res) return { ok: true };
  const p10 = +res[0] || 0, pd = +res[2] || 0, i10 = +res[4] || 0, id = +res[6] || 0, g = +res[8] || 0;
  let why = '';
  if (g > n('AI_DAILY_CAP', 15000)) why = 'site daily cap';
  else if (p10 > n('AI_PER_10M', 60) || i10 > n('AI_IP_PER_10M', 300)) why = 'too fast';
  else if (pd > n('AI_PER_DAY', 300) || id > n('AI_IP_PER_DAY', 1500)) why = 'daily limit';
  if (!why) return { ok: true };
  /* visible in the support desk's Tracking tab under Problems */
  const P = prefixFor(event), dk = P + ':d:' + day + ':rl';
  await pipe([['HINCRBY', dk, 'AI blocked: ' + why + (kind ? ' (' + kind + ')' : ''), 1], ['EXPIRE', dk, 100 * 86400]]);
  const message = why === 'site daily cap'
    ? 'Our AI is very busy right now. Please try again in a little while.'
    : why === 'too fast'
      ? 'You’re going a bit fast. Please wait a minute and try again.'
      : 'You’ve reached today’s AI limit. Please come back tomorrow.';
  return { ok: false, status: 429, message, why };
}

module.exports = { aiLimit, ipHash, visitorId, clientIp };
