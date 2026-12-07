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
 *   <P>:d:<day>:x:*  the same counts for suspicious visits only (so the desk can hide them)
 *   <P>:d:<day>:sr / :rl  suspicious visits by reason / requests blocked by fair-use limits
 *   <P>:d:<day>:si:us / si:uv / si:f:<stage>  visits / browsers / funnel stages while signed in
 *     (signed in = the browser's 'has an account' flag; no account details are sent or stored)
 * Daily keys expire after 100 days. <P> is "tr" on the production domain and "tru" anywhere
 * else (UAT, previews), so test traffic never mixes with real numbers.
 */
const EVENTS = new Set(['pv', 'c', 'step', 'gen', 'pay_open', 'pay_tap', 'paid', 'pay_fail', 'pay_cancel', 'pdf', 'ai_open', 'ai_apply', 'up_pick', 'up_ok', 'up_fail', 'signin', 'signout']);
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
const STAGE = { signin: 'signin', gen: 'gen', pay_open: 'pay_open', pay_tap: 'pay_tap', paid: 'paid', pdf: 'pdf', ai_open: 'ai_open', ai_apply: 'ai_apply', up_pick: 'up_pick', up_ok: 'up_ok', up_fail: 'up_fail' };

const { ipHash } = require('../lib/usage.js');
const lim = (k, d) => { const v = parseInt(process.env[k] || '', 10); return v > 0 ? v : d; };

/* how one event adds to the daily counts (used for normal counting and for the 'suspicious' copy) */
function countEvent(e, sid, inc, hll, flags) {
  if (e.e === 'pv') { inc('pv', e.p); flags.pages = 1; }
  else if (e.e === 'c') inc('ck', e.p + '|' + (e.l || e.x || '?'));
  else if (e.e === 'step') { const m = /Step (\d)/.exec(e.l); if (m) { hll('f:step' + m[1], sid); inc('ev', 'step' + m[1]); flags['s' + m[1]] = 1; } }
  else if (e.e === 'pay_fail') { inc('pf', e.l || 'unknown'); flags.payfail = 1; }
  else if (e.e === 'pay_cancel') inc('pf', 'closed checkout');
  else if (e.e === 'up_fail') inc('uf', e.l || 'file');
  if (STAGE[e.e]) { hll('f:' + STAGE[e.e], sid); inc('ev', STAGE[e.e]); flags[e.e] = 1; }
}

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
  const sk = P + ':s:' + sid, mk = P + ':sm:' + sid;

  const evs = [];
  for (const e of b.ev.slice(0, 40)) {
    if (!e || !EVENTS.has(e.e)) continue;
    const t = Number(e.t) > now - 86400000 && Number(e.t) <= now + 60000 ? Number(e.t) : now;
    evs.push({ t, e: e.e, p: str(e.p, 120) || '/', l: str(e.l, 48), x: str(e.x, 60) });
  }
  if (!evs.length && !b.first) return { statusCode: 204, headers: H, body: '' };

  /* ── fair-use limits and spam signals (connection address is hashed one-way, never stored) ── */
  const ipH = ipHash(event), slot = Math.floor(now / 3600000);
  const kB = P + ':rl:b:' + slot + ':' + ipH, kV = P + ':rl:v:' + slot + ':' + ipH, kVV = P + ':rl:vv:' + slot + ':' + vid;
  const genN = evs.filter(e => e.e === 'gen').length;
  const pre = [['INCR', kB], ['EXPIRE', kB, 3700], ['HGET', mk, 'sus'], ['HINCRBY', mk, 'b', 1], ['HINCRBY', mk, 'gen_n', genN]];
  if (b.first) pre.push(['INCR', kV], ['EXPIRE', kV, 3700], ['INCR', kVV], ['EXPIRE', kVV, 3700]);
  const r1 = await pipeline(pre);
  const R = i => (r1 && r1[i] ? r1[i].result : null);
  const RL = D + 'rl';
  if (r1 && (+R(0) || 0) > lim('TRACK_IP_PER_HOUR', 600)) { await pipeline([['HINCRBY', RL, 'Tracking ignored: too much from one connection', 1], ['EXPIRE', RL, TTL]]); return { statusCode: 204, headers: H, body: '' }; }
  if (r1 && (+R(3) || 0) > lim('TRACK_VISIT_MAX', 300)) { await pipeline([['HINCRBY', RL, 'Tracking ignored: one visit sent too much', 1], ['EXPIRE', RL, TTL]]); return { statusCode: 204, headers: H, body: '' }; }
  const prevSus = R(2) || '';
  let reason = '';
  if (r1 && !prevSus) {
    const taps = evs.filter(e => e.e === 'c');
    if (b.first && (+R(5) || 0) > lim('SUS_IP_VISITS_PER_HOUR', 40)) reason = 'many visits from one connection';
    else if (b.first && (+R(7) || 0) > lim('SUS_VID_VISITS_PER_HOUR', 12)) reason = 'same browser opened again and again';
    else if (b.first && !evs.some(e => e.e === 'pv')) reason = 'no page view (looks scripted)';
    else if (taps.length >= 15 && taps[taps.length - 1].t - taps[0].t < 5000) reason = 'very fast tapping';
    else if ((+R(4) || 0) > lim('SUS_GEN_PER_VISIT', 15)) reason = 'generated more than ' + lim('SUS_GEN_PER_VISIT', 15) + ' times in one visit';
  }
  const sus = prevSus || reason;

  /* a visit that just became suspicious: copy what it did earlier into the 'suspicious' counts */
  let earlier = [], meta = {};
  if (reason && !b.first) {
    const r2 = await pipeline([['LRANGE', sk, 0, -1], ['HGETALL', mk]]);
    earlier = ((r2 && r2[0] && r2[0].result) || []).map(x => { try { return JSON.parse(x); } catch (e) { return null; } }).filter(Boolean);
    const a = (r2 && r2[1] && r2[1].result) || []; for (let j = 0; j < a.length; j += 2) meta[a[j]] = a[j + 1];
  }

  const cmds = [], touched = new Set();
  const add = (pre, k, f) => { cmds.push(['HINCRBY', D + pre + k, f, 1]); touched.add(D + pre + k); };
  const addH = (pre, k, m) => { cmds.push(['PFADD', D + pre + k, m]); touched.add(D + pre + k); };
  const inc = (k, f) => { add('', k, f); if (sus) add('x:', k, f); };
  const hll = (k, m) => { addH('', k, m); if (sus) addH('x:', k, m); };
  const xinc = (k, f) => add('x:', k, f), xhll = (k, m) => addH('x:', k, m);

  hll('uv', vid); hll('us', sid);
  if (b.first) {
    const cc = country(hdr);
    inc('src', str(b.src, 40) || 'direct'); inc('dev', dev); inc('os', os); inc('cc', cc); inc('ev', 'entry');
    cmds.push(['HSETNX', mk, 'v', vid], ['HSETNX', mk, 'first', now], ['HSETNX', mk, 'src', str(b.src, 40) || 'direct'],
      ['HSETNX', mk, 'lp', str(b.lp, 120) || '/'], ['HSETNX', mk, 'd', dev], ['HSETNX', mk, 'o', os], ['HSETNX', mk, 'cc', cc], ['HSETNX', mk, 'w', str(b.w, 5)]);
    cmds.push(['HINCRBY', P + ':vn', vid, 1]);
  } else if (reason) {
    xinc('src', meta.src || 'direct'); xinc('dev', meta.d || 'desktop'); xinc('os', meta.o || 'Other'); xinc('cc', meta.cc || '??'); xinc('ev', 'entry');
    const ff = {}; for (const e of earlier) countEvent(e, sid, xinc, xhll, ff);
  }
  if (reason) { cmds.push(['HSET', mk, 'sus', reason]); add('', 'sr', reason); }

  const flags = {};
  for (const e of evs) { countEvent(e, sid, inc, hll, flags); cmds.push(['RPUSH', sk, JSON.stringify(e)]); }
  /* signed-in visits: who was signed in while sending this batch, and the steps they reached */
  if (b.a === 1 || b.a === '1') {
    addH('', 'si:us', sid); addH('', 'si:uv', vid); cmds.push(['HSET', mk, 'si', 1]);
    for (const e of evs) {
      if (STAGE[e.e]) addH('', 'si:f:' + STAGE[e.e], sid);
      else if (e.e === 'step') { const m = /Step (\d)/.exec(e.l); if (m) addH('', 'si:f:step' + m[1], sid); }
    }
  }
  if (evs.length) cmds.push(['LTRIM', sk, -400, -1], ['EXPIRE', sk, STTL]);
  cmds.push(['HSET', mk, 'last', now], ['HINCRBY', mk, 'n', evs.length], ['EXPIRE', mk, STTL]);
  for (const f of Object.keys(flags)) cmds.push(['HSET', mk, 'f_' + f, 1]);
  cmds.push(['ZADD', P + ':recent', now, sid], ['ZREMRANGEBYRANK', P + ':recent', 0, -2001]);
  for (const k of touched) cmds.push(['EXPIRE', k, TTL]);
  await pipeline(cmds);
  return { statusCode: 204, headers: H, body: '' };
};
exports._internal = { prefixFor, istDay };

// API usage report: count this function's requests and its calls to outside services
exports.handler = require('../lib/usage.js').wrap('track', exports.handler);
