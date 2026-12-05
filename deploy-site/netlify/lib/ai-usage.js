/* ai-usage.js — records every Claude call so the support desk can report AI usage and cost.
 * Nothing is blocked or limited here: it only counts.
 *
 * Use:
 *   exports.handler = withAI('sova', async (event) => { ... });   // remembers the request
 *   const r = await aiFetch(body, { feature: 'builder:generate' }); // in place of fetch(API, ...)
 *
 * Stored in Upstash Redis (<P> is "tr" on resume4u.help, "tru" everywhere else; daily keys kept 100 days):
 *   <P>:d:<day>:ai    hash  "<metric>|<feature>|<model>" -> number
 *                     metrics: n (calls), ok, err, in, out, cr (cache read), cw (cache write), ms (time)
 *   <P>:d:<day>:aiu   hash  person -> calls          <P>:d:<day>:aiuk  hash  person -> tokens (in+out)
 *   <P>:d:<day>:aie   hash  "<status> <reason>" -> failed calls
 *   <P>:d:<day>:aiw   HyperLogLog of people who used AI that day
 *   <P>:ai:log        list of the last 500 calls (time, feature, model, tokens, time taken, ok, person)
 * "person" is the browser's random tracking id (v…) or, when there is none, a one-way hash of the
 * connection address (ip:…). No names, contact details, prompts or AI answers are stored.
 */
const crypto = require('crypto');
const { AsyncLocalStorage } = require('async_hooks');

const API = 'https://api.anthropic.com/v1/messages';
const als = new AsyncLocalStorage();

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
  const h = (event && event.headers) || {};
  const host = String(h.host || h.Host || '').toLowerCase().split(':')[0];
  return (host === 'resume4u.help' || host === 'www.resume4u.help') ? 'tr' : 'tru';
}
const istDay = (t) => new Date((t || Date.now()) + 5.5 * 3600e3).toISOString().slice(0, 10);
const clean = (s, n) => String(s == null ? '' : s).replace(/[|\u0000-\u001f]/g, ' ').trim().slice(0, n);

async function pipe(cmds) {
  const url = process.env.UPSTASH_REDIS_REST_URL, tok = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !tok || !cmds.length) return null;
  const ac = new AbortController(); const t = setTimeout(() => ac.abort(), 2500);
  try {
    const r = await fetch(url.replace(/\/$/, '') + '/pipeline', { method: 'POST', signal: ac.signal, headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: JSON.stringify(cmds.map(c => c.map(String))) });
    return await r.json().catch(() => null);
  } catch (e) { console.error('[ai-usage] redis failed', e && e.message); return null; }
  finally { clearTimeout(t); }
}

/* Wrap a Netlify handler so AI calls made while it runs know which request (site, person) they belong to. */
function withAI(feature, handler) {
  return (event, context) => als.run({ event, feature }, () => handler(event, context));
}

/* Save one call. u = { feature, model, ok, status, error, ms, usage } */
async function recordAI(u) {
  try {
    const ctx = als.getStore() || {};
    const event = u.event || ctx.event;
    const P = prefixFor(event), now = Date.now(), D = P + ':d:' + istDay(now) + ':', TTL = 100 * 86400;
    const feature = clean(u.feature || ctx.feature || 'other', 40) || 'other';
    const model = clean(u.model || 'unknown', 48) || 'unknown';
    const us = u.usage || {};
    const tin = Math.max(0, +us.input_tokens || 0), tout = Math.max(0, +us.output_tokens || 0);
    const cr = Math.max(0, +us.cache_read_input_tokens || 0), cw = Math.max(0, +us.cache_creation_input_tokens || 0);
    const ms = Math.max(0, Math.round(+u.ms || 0));
    const who = event ? (visitorId(event) || 'ip:' + ipHash(event)) : 'server';
    const k = '|' + feature + '|' + model, A = D + 'ai';
    const cmds = [['HINCRBY', A, 'n' + k, 1], ['HINCRBY', A, (u.ok ? 'ok' : 'err') + k, 1], ['HINCRBY', A, 'ms' + k, ms]];
    if (tin) cmds.push(['HINCRBY', A, 'in' + k, tin]);
    if (tout) cmds.push(['HINCRBY', A, 'out' + k, tout]);
    if (cr) cmds.push(['HINCRBY', A, 'cr' + k, cr]);
    if (cw) cmds.push(['HINCRBY', A, 'cw' + k, cw]);
    cmds.push(['HINCRBY', D + 'aiu', who, 1], ['HINCRBY', D + 'aiuk', who, tin + tout + cr + cw], ['PFADD', D + 'aiw', who]);
    if (!u.ok) cmds.push(['HINCRBY', D + 'aie', clean((u.status || '?') + ' ' + (u.error || 'error'), 90), 1], ['EXPIRE', D + 'aie', TTL]);
    for (const key of [A, D + 'aiu', D + 'aiuk', D + 'aiw']) cmds.push(['EXPIRE', key, TTL]);
    const row = { t: now, f: feature, m: model, i: tin, o: tout, c: cr + cw, ms, ok: u.ok ? 1 : 0, w: who };
    if (!u.ok) row.e = clean((u.status || '?') + ' ' + (u.error || ''), 60);
    cmds.push(['LPUSH', P + ':ai:log', JSON.stringify(row)], ['LTRIM', P + ':ai:log', 0, 499]);
    await pipe(cmds);
  } catch (e) { console.error('[ai-usage] record failed', e && e.message); }
}

/* fetch() for the Anthropic Messages API that also records the call. Returns the Response as usual
   (its body is still readable). meta: { feature, apiKey?, signal? } */
async function aiFetch(body, meta, init) {
  meta = meta || {};
  const t0 = Date.now();
  let res, data = null, err = '';
  try {
    res = await fetch(API, Object.assign({
      method: 'POST',
      headers: { 'x-api-key': meta.apiKey || process.env.ANTHROPIC_API_KEY || '', 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify(body)
    }, init || {}));
  } catch (e) {
    err = (e && e.name === 'AbortError') ? 'timed out' : ((e && e.message) || 'network error');
    await recordAI({ feature: meta.feature, model: body && body.model, ok: false, status: e && e.name === 'AbortError' ? 504 : 502, error: err, ms: Date.now() - t0 });
    throw e;
  }
  try { data = await res.clone().json(); } catch (e) { data = null; }
  if (!res.ok) err = (data && data.error && data.error.message) || ('HTTP ' + res.status);
  await recordAI({ feature: meta.feature, model: (data && data.model) || (body && body.model), ok: res.ok, status: res.status, error: err, ms: Date.now() - t0, usage: data && data.usage });
  return res;
}

module.exports = { aiFetch, recordAI, withAI, ipHash, visitorId, clientIp, prefixFor, API };
