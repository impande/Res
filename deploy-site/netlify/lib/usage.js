/* usage.js — records API usage for the support desk's "API usage" tab. It only counts; nothing is blocked.
 *
 * 1. Requests INTO the site: every function file ends with
 *      exports.handler = wrap('<function name>', exports.handler);
 *    which counts each request (and its "action", e.g. generate · create-order), the status and the time.
 * 2. Calls OUT to other services: while a wrapped function runs, every fetch() to an outside API
 *    (Anthropic, Groq, Razorpay, PDFShift, WhatsApp/Meta, Firestore, Firebase Auth, Adzuna, Jooble,
 *    Upstash Redis, …) is counted by service and operation, with failures, time and tokens/commands.
 * 3. AI detail: aiFetch() adds per-feature/per-model token counts for the cost estimate.
 *
 * Everything from one request is saved in ONE Redis pipeline when the function finishes.
 * Stored (<P> = "tr" on resume4u.help, "tru" elsewhere; daily keys kept 100 days):
 *   <P>:d:<day>:api   hash "<metric>|in|<endpoint>"  or  "<metric>|out|<service>|<operation>" -> number
 *                     metrics: n (calls), err (failed), c4 (refused as bad request, incoming only),
 *                              ms (time), u (tokens for AI services, commands for Redis)
 *   <P>:d:<day>:apie  hash "<where> · <status> <reason>" -> failures
 *   <P>:api:log       list of the last 300 outside calls (Redis excluded) and failed requests
 *   <P>:d:<day>:ai / aiu / aiuk / aie / aiw and <P>:ai:log — AI detail (see recordAI)
 * Paths are reduced to their fixed words (ids, keys and query strings removed); no request or
 * response bodies, prompts, answers, phone numbers or keys are stored.
 */
const crypto = require('crypto');
const { AsyncLocalStorage } = require('async_hooks');

const API = 'https://api.anthropic.com/v1/messages';
const als = new AsyncLocalStorage();
const TTL = 100 * 86400;
const realFetch = global.fetch;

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
  let host = String(h.host || h.Host || '').toLowerCase().split(':')[0];
  if (!host) { try { host = new URL(process.env.URL || '').hostname; } catch (e) {} }   // scheduled runs have no request host
  return (host === 'resume4u.help' || host === 'www.resume4u.help') ? 'tr' : 'tru';
}
const istDay = (t) => new Date((t || Date.now()) + 5.5 * 3600e3).toISOString().slice(0, 10);
const clean = (s, n) => String(s == null ? '' : s).replace(/[|\u0000-\u001f]/g, ' ').trim().slice(0, n);

function redisHost() { try { return new URL(process.env.UPSTASH_REDIS_REST_URL || '').hostname; } catch (e) { return ''; } }
const SERVICES = [
  [/(^|\.)api\.anthropic\.com$/, 'Anthropic (Claude AI)'],
  [/(^|\.)api\.groq\.com$/, 'Groq (voice / AI)'],
  [/(^|\.)api\.razorpay\.com$/, 'Razorpay'],
  [/(^|\.)api\.pdfshift\.io$/, 'PDFShift (PDF)'],
  [/(^|\.)graph\.facebook\.com$/, 'WhatsApp (Meta)'],
  [/(^|\.)lookaside\.fbsbx\.com$/, 'WhatsApp (Meta) media'],
  [/(^|\.)firestore\.googleapis\.com$/, 'Firestore'],
  [/(^|\.)identitytoolkit\.googleapis\.com$/, 'Firebase sign-in'],
  [/(^|\.)api\.adzuna\.com$/, 'Adzuna jobs'],
  [/jooble\.org$/, 'Jooble jobs']
];
function serviceOf(u) {
  const h = u.hostname.toLowerCase();
  if (h === redisHost() || /upstash\.io$/.test(h)) return 'Upstash Redis';
  for (const [re, name] of SERVICES) if (re.test(h)) return name;
  return h.replace(/^www\./, '');
}
/* "POST /v21.0/:id/messages" — only fixed words survive; ids, phone numbers and keys become :id */
function opOf(method, u, service, body) {
  const m = String(method || 'GET').toUpperCase();
  if (service === 'Upstash Redis') {
    if (/\/pipeline$/.test(u.pathname)) return 'pipeline';
    let c = u.pathname.split('/').filter(Boolean)[0];
    if (!c && typeof body === 'string') { try { c = JSON.parse(body)[0]; } catch (e) {} }
    return /^[a-z]{2,20}$/i.test(c || '') ? String(c).toUpperCase() : 'command';
  }
  const segs = u.pathname.split('/').filter(Boolean).slice(0, 5)
    .map(s => /^[a-z_.-]{1,24}$/i.test(s) || /^v\d+(\.\d+)?$/i.test(s) ? s : ':id');
  return clean(m + ' /' + segs.join('/'), 60);
}
function redisCmds(u, body) {
  if (!/\/pipeline$/.test(u.pathname)) return 1;
  try { const a = JSON.parse(body); return Array.isArray(a) ? a.length : 1; } catch (e) { return 1; }
}

/* ── collecting and saving ── */
function newStore(event, name) {
  return { event, name, P: prefixFor(event), t0: Date.now(), agg: new Map(), errs: new Map(), log: [], extra: [] };
}
function add(store, field, n) { if (n) store.agg.set(field, (store.agg.get(field) || 0) + n); }
async function pipe(cmds) {
  const url = process.env.UPSTASH_REDIS_REST_URL, tok = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !tok || !cmds.length) return null;
  const ac = new AbortController(); const t = setTimeout(() => ac.abort(), 2000);
  try {
    const r = await realFetch(url.replace(/\/$/, '') + '/pipeline', { method: 'POST', signal: ac.signal, headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: JSON.stringify(cmds.map(c => c.map(String))) });
    return await r.json().catch(() => null);
  } catch (e) { console.error('[usage] redis failed', e && e.message); return null; }
  finally { clearTimeout(t); }
}
async function flush(store) {
  try {
    const P = store.P, D = P + ':d:' + istDay() + ':', A = D + 'api', E = D + 'apie';
    const cmds = [];
    for (const [f, n] of store.agg) cmds.push(['HINCRBY', A, f, n]);
    for (const [f, n] of store.errs) cmds.push(['HINCRBY', E, f, n]);
    if (store.log.length) cmds.push(['LPUSH', P + ':api:log', ...store.log.map(x => JSON.stringify(x))], ['LTRIM', P + ':api:log', 0, 299]);
    cmds.push(...store.extra);
    if (!cmds.length) return;
    if (store.errs.size) cmds.push(['EXPIRE', E, TTL]);
    // the report's own Redis use is shown honestly as its own line
    const own = cmds.length + 2;
    cmds.push(['HINCRBY', A, 'n|out|Upstash Redis|usage report', 1], ['HINCRBY', A, 'u|out|Upstash Redis|usage report', own], ['EXPIRE', A, TTL]);
    await pipe(cmds);
  } catch (e) { console.error('[usage] flush failed', e && e.message); }
}

/* Wrap a Netlify handler: counts the request and every outside call made while it runs. */
function wrap(name, handler) {
  if (typeof handler !== 'function' || handler.__usage) return handler;
  const w = async (event, context) => {
    const store = newStore(event, name);
    let action = '';
    try {
      const q = (event && event.queryStringParameters) || {};
      let a = q.action;
      if (!a && event && typeof event.body === 'string' && event.body.length < 2e6 && event.body.charAt(0) === '{') { const m = /"action"\s*:\s*"([a-z0-9_-]{1,30})"/i.exec(event.body.slice(0, 4000)); if (m) a = m[1]; }
      if (a && /^[a-z0-9_-]{1,30}$/i.test(a)) action = a;
      if (!action && event && event.httpMethod === 'GET' && name !== 'track') action = 'GET';
    } catch (e) {}
    const ep = clean(name + (action ? ' · ' + action : ''), 60);
    store.ep = ep;
    let res, thrown = null;
    try { res = await als.run(store, () => handler(event, context)); }
    catch (e) { thrown = e; }
    const st = thrown ? 500 : (+(res && res.statusCode) || 200), ms = Date.now() - store.t0;
    add(store, 'n|in|' + ep, 1); add(store, 'ms|in|' + ep, ms);
    if (st >= 500) {
      add(store, 'err|in|' + ep, 1);
      const why = clean(st + ' ' + (thrown ? (thrown.message || 'crashed') : 'server error'), 80);
      store.errs.set(clean('Site: ' + ep, 70) + ' · ' + why, 1);
      store.log.push({ t: Date.now(), k: 'in', s: 'Site', o: ep, st, ms, ok: 0 });
    } else if (st >= 400) add(store, 'c4|in|' + ep, 1);
    await flush(store);
    if (thrown) throw thrown;
    return res;
  };
  w.__usage = 1;
  return w;
}

/* Every fetch() made inside a wrapped function is counted (the report's own saving uses realFetch). */
if (typeof realFetch === 'function' && !realFetch.__usage) {
  const counted = async function (input, init) {
    const store = als.getStore();
    if (!store) return realFetch(input, init);
    let u = null, method = (init && init.method) || (input && input.method) || 'GET';
    try { u = new URL(typeof input === 'string' ? input : (input && input.url) || String(input)); } catch (e) {}
    if (!u) return realFetch(input, init);
    const svc = serviceOf(u), body = init && init.body;
    const op = opOf(method, u, svc, typeof body === 'string' ? body : '');
    const key = svc.replace(/\|/g, ' ') + '|' + op.replace(/\|/g, ' ');
    const t0 = Date.now();
    let res;
    try { res = await realFetch(input, init); }
    catch (e) {
      const ms = Date.now() - t0, why = (e && e.name === 'AbortError') ? 'timed out' : clean((e && e.message) || 'network error', 60);
      add(store, 'n|out|' + key, 1); add(store, 'err|out|' + key, 1); add(store, 'ms|out|' + key, ms);
      const f = clean(svc + ' ' + op, 70) + ' · ' + why; store.errs.set(f, (store.errs.get(f) || 0) + 1);
      if (svc !== 'Upstash Redis') store.log.push({ t: Date.now(), k: 'out', s: svc, o: op, st: 0, ms, ok: 0, e: why, by: store.ep });
      throw e;
    }
    const ms = Date.now() - t0;
    add(store, 'n|out|' + key, 1); add(store, 'ms|out|' + key, ms);
    let units = 0;
    if (svc === 'Upstash Redis') units = redisCmds(u, typeof body === 'string' ? body : '');
    else if (/Anthropic|Groq/.test(svc) && /json/.test(res.headers.get('content-type') || '')) {
      try { const j = await res.clone().json(); const us = (j && j.usage) || {}; units = (+us.input_tokens || +us.prompt_tokens || 0) + (+us.output_tokens || +us.completion_tokens || 0) + (+us.cache_read_input_tokens || 0) + (+us.cache_creation_input_tokens || 0); } catch (e) {}
    }
    add(store, 'u|out|' + key, units);
    if (!res.ok) {
      add(store, 'err|out|' + key, 1);
      let why = 'HTTP ' + res.status;
      try { if (/json/.test(res.headers.get('content-type') || '')) { const j = await res.clone().json(); const m = (j && j.error && (j.error.message || j.error.description || j.error.type)) || (j && j.message); if (m) why = res.status + ' ' + m; } } catch (e) {}
      why = clean(why.replace(/\d{8,}/g, '…'), 80);
      const f = clean(svc + ' ' + op, 70) + ' · ' + why; store.errs.set(f, (store.errs.get(f) || 0) + 1);
      if (svc !== 'Upstash Redis') store.log.push({ t: Date.now(), k: 'out', s: svc, o: op, st: res.status, ms, ok: 0, e: why, by: store.ep });
    } else if (svc !== 'Upstash Redis') store.log.push({ t: Date.now(), k: 'out', s: svc, o: op, st: res.status, ms, ok: 1, u: units || undefined, by: store.ep });
    return res;
  };
  counted.__usage = 1;
  global.fetch = counted;
}

/* ── AI detail (per feature and model, for the cost estimate) ──
 *   <P>:d:<day>:ai    hash "<metric>|<feature>|<model>" -> n, ok, err, in, out, cr, cw, ms
 *   <P>:d:<day>:aiu / aiuk  hash person -> calls / tokens     <P>:d:<day>:aie  failures     aiw  people
 *   <P>:ai:log        the last 500 AI calls
 * "person" is the browser's random tracking id (v…) or a one-way hash of the connection (ip:…). */
async function recordAI(u) {
  try {
    const store = als.getStore();
    const event = u.event || (store && store.event);
    const P = prefixFor(event), now = Date.now(), D = P + ':d:' + istDay(now) + ':';
    const feature = clean(u.feature || (store && store.name) || 'other', 40) || 'other';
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
    if (store) store.extra.push(...cmds);   // saved with the rest of this request
    else await pipe(cmds);
  } catch (e) { console.error('[usage] AI record failed', e && e.message); }
}

/* fetch() for the Anthropic Messages API that also records AI detail. Returns the Response as usual. */
async function aiFetch(body, meta, init) {
  meta = meta || {};
  const t0 = Date.now();
  let res, data = null, err = '';
  try {
    res = await global.fetch(API, Object.assign({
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

/* kept for older call sites: withAI(name, handler) is the same as wrap() */
const withAI = (name, handler) => wrap(name, handler);

module.exports = { wrap, withAI, aiFetch, recordAI, ipHash, visitorId, clientIp, prefixFor, API, _internal: { serviceOf, opOf } };
