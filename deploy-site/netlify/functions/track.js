/* track.js — receives anonymous usage events from /r4t.js and keeps them in Upstash Redis.
 *
 * What is stored (no names, contact details, IP addresses or typed text):
 *   <P>:d:<day>:pv  hash  page path -> views          <P>:d:<day>:ck  hash  "path|label" -> taps
 *   <P>:d:<day>:src/dev/os/cc  hashes of first-visit source, device, OS, country
 *   <P>:d:<day>:uv / :us  HyperLogLogs of visitors / visits (unique counts)
 *   <P>:d:<day>:f:<stage>  HyperLogLog of visits that reached a funnel stage
 *   <P>:d:<day>:ev  hash  milestone -> every time it happened (repeats included)
 *   <P>:d:<day>:pf  hash  payment-failure reason -> count
 *   <P>:s:<sid> list of one visit's events (8 days)   <P>:sm:<sid> hash summary of that visit
 *   <P>:recent  zset of the latest visits (2000)       <P>:vn  hash visitor -> number of visits
 * Daily keys expire after 100 days. <P> is "tr" on the production domain and "tru" anywhere
 * else (UAT, previews), so test traffic never mixes with real numbers.
 */
const EVENTS = new Set(['pv', 'c', 'step', 'gen', 'pay_open', 'pay_tap', 'paid', 'pay_fail', 'pay_cancel', 'pdf', 'ai_open', 'ai_apply', 'up_pick', 'up_ok', 'up_fail']);
const PROD = new Set(['resume4u.help', 'www.resume4u.help']);

function prefixFor(host) { return PROD.has(String(host || '').toLowerCase().split(':')[0]) ? 'tr' : 'tru'; }
function istDay(ts) { return new Date((ts || Date.now()) + 5.5 * 3600 * 1000).toISOString().slice(0, 10); }
function str(v, n) { return String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').slice(0, n); }
function country(h) {
  const c = h['x-country'] || h['X-Country'];
  if (c) return str(c, 2).toUpperCase();
  const g = h['x-nf-geo'];
  if (g) { try { const j = JSON.parse(Buffer.from(g, 'base64').toString('utf8')); if (j && j.country && j.country.code) return str(j.country.code, 2).toUpperCase(); } catch (e) {} }
  return '??';
}
async function pipeline(cmds) {
  const url = process.env.UPSTASH_REDIS_REST_URL, tok = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !tok || !cmds.length) return null;
  try {
    const r = await fetch(url.replace(/\/$/, '') + '/pipeline', { method: 'POST', headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: JSON.stringify(cmds.map(c => c.map(String))) });
    return await r.json().catch(() => null);
  } catch (e) { console.error('[track] redis failed', e && e.message); return null; }
}
const STAGE = { gen: 'gen', pay_open: 'pay_open', pay_tap: 'pay_tap', paid: 'paid', pdf: 'pdf', ai_open: 'ai_open', ai_apply: 'ai_apply', up_pick: 'up_pick', up_ok: 'up_ok', up_fail: 'up_fail' };

exports.handler = async (event) => {
  const H = { 'cache-control': 'no-store' };
  if (event.httpMethod !== 'POST') return { statusCode: 405, headers: H, body: '' };
  let b; try { b = JSON.parse(event.body || '{}'); } catch (e) { return { statusCode: 400, headers: H, body: '' }; }
  const vid = str(b.v, 24), sid = str(b.s, 24);
  if (!/^v[a-z0-9]{6,22}$/.test(vid) || !/^s[a-z0-9]{6,22}$/.test(sid) || !Array.isArray(b.ev)) return { statusCode: 400, headers: H, body: '' };

  const hdr = event.headers || {};
  const P = prefixFor(hdr.host || hdr.Host);
  const now = Date.now(), day = istDay(now), D = P + ':d:' + day + ':';
  const TTL = String(100 * 86400), STTL = String(8 * 86400);
  const dev = ['mobile', 'tablet', 'desktop'].includes(b.d) ? b.d : 'desktop';
  const os = str(b.o, 10) || 'Other';
  const cmds = [];
  const touched = new Set();
  const inc = (k, f) => { cmds.push(['HINCRBY', D + k, f, 1]); touched.add(D + k); };
  const hll = (k, m) => { cmds.push(['PFADD', D + k, m]); touched.add(D + k); };

  hll('uv', vid); hll('us', sid);
  const sk = P + ':s:' + sid, mk = P + ':sm:' + sid;
  if (b.first) {
    const cc = country(hdr);
    inc('src', str(b.src, 40) || 'direct'); inc('dev', dev); inc('os', os); inc('cc', cc); inc('ev', 'entry');
    cmds.push(['HSETNX', mk, 'v', vid], ['HSETNX', mk, 'first', now], ['HSETNX', mk, 'src', str(b.src, 40) || 'direct'],
      ['HSETNX', mk, 'lp', str(b.lp, 120) || '/'], ['HSETNX', mk, 'd', dev], ['HSETNX', mk, 'o', os], ['HSETNX', mk, 'cc', cc], ['HSETNX', mk, 'w', str(b.w, 5)]);
    cmds.push(['HINCRBY', P + ':vn', vid, 1]);
  }
  let n = 0;
  const flags = {};
  for (const e of b.ev.slice(0, 40)) {
    if (!e || !EVENTS.has(e.e)) continue;
    const p = str(e.p, 120) || '/', l = str(e.l, 48), x = str(e.x, 60);
    const t = Number(e.t) > now - 86400000 && Number(e.t) <= now + 60000 ? Number(e.t) : now;
    n++;
    if (e.e === 'pv') { inc('pv', p); flags.pages = 1; }
    else if (e.e === 'c') inc('ck', p + '|' + (l || x || '?'));
    else if (e.e === 'step') { const m = /Step (\d)/.exec(l); if (m) { hll('f:step' + m[1], sid); inc('ev', 'step' + m[1]); flags['s' + m[1]] = 1; } }
    else if (e.e === 'pay_fail') { inc('pf', l || 'unknown'); flags.payfail = 1; }
    else if (e.e === 'pay_cancel') inc('pf', 'closed checkout');
    else if (e.e === 'up_fail') inc('uf', l || 'file');
    if (STAGE[e.e]) { hll('f:' + STAGE[e.e], sid); inc('ev', STAGE[e.e]); flags[e.e] = 1; }
    cmds.push(['RPUSH', sk, JSON.stringify({ t, e: e.e, p, l, x })]);
  }
  if (!n && !b.first) return { statusCode: 204, headers: H, body: '' };
  if (n) cmds.push(['LTRIM', sk, -400, -1], ['EXPIRE', sk, STTL]);
  cmds.push(['HSET', mk, 'last', now], ['HINCRBY', mk, 'n', n], ['EXPIRE', mk, STTL]);
  for (const f of Object.keys(flags)) cmds.push(['HSET', mk, 'f_' + f, 1]);
  cmds.push(['ZADD', P + ':recent', now, sid], ['ZREMRANGEBYRANK', P + ':recent', 0, -2001]);
  for (const k of touched) cmds.push(['EXPIRE', k, TTL]);
  await pipeline(cmds);
  return { statusCode: 204, headers: H, body: '' };
};
exports._internal = { prefixFor, istDay };
