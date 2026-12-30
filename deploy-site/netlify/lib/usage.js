/* usage.js — counts calls to outside APIs for the support desk's "API usage" summary.
 * It only counts; nothing is blocked.
 *
 * Every function file ends with  exports.handler = wrap('<name>', exports.handler);
 * While a wrapped function runs, each fetch() to an outside service (Anthropic, Groq, Razorpay,
 * PDFShift, WhatsApp/Meta, Firestore, Firebase sign-in, Adzuna, Jooble, Upstash Redis, …) is counted.
 * For Anthropic the tokens per model are kept too, to estimate the cost. Everything from one request
 * is saved in ONE Redis pipeline when the function finishes.
 *
 * Stored (<P> = "tr" on resume4u.help, "tru" elsewhere; kept 100 days):
 *   <P>:d:<day>:api  hash  "n|<service>"  calls        "err|<service>" failed calls
 *                          "u|<service>"  tokens (AI services) or commands (Redis)
 *                          "tok|<model>|in|out|cr|cw"  Anthropic tokens per model (for the cost)
 * No addresses, request or response bodies, prompts, phone numbers or keys are stored.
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
/* one-way hash of the connection address (used by track.js for spam limits) */
function ipHash(event) {
  return crypto.createHash('sha256').update(clientIp(event) + '|' + (process.env.RL_SALT || 'r4u-rl-v1')).digest('hex').slice(0, 16);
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
  [/(^|\.)api\.resend\.com$/, 'Resend (email)'],
  [/(^|\.)graph\.facebook\.com$/, 'WhatsApp (Meta)'],
  [/(^|\.)lookaside\.fbsbx\.com$/, 'WhatsApp (Meta)'],
  [/(^|\.)firestore\.googleapis\.com$/, 'Firestore'],
  [/(^|\.)identitytoolkit\.googleapis\.com$/, 'Firebase sign-in'],
  [/(^|\.)api\.adzuna\.com$/, 'Adzuna jobs'],
  [/jooble\.org$/, 'Jooble jobs'],
  [/(^|\.)(api\.openwebninja\.com|jsearch\.p\.rapidapi\.com)$/, 'JSearch jobs']
];
function serviceOf(u) {
  const h = u.hostname.toLowerCase();
  if (h === redisHost() || /upstash\.io$/.test(h)) return 'Upstash Redis';
  /* Jooble: the job search API is /api/<key>; anything else is a check that a listing we
     are about to send is still open (lib/jobs.js), counted on its own line */
  if (/jooble\.org$/.test(h) && !/^\/api\//.test(u.pathname)) return 'Jooble link checks';
  for (const [re, name] of SERVICES) if (re.test(h)) return name;
  return clean(h.replace(/^www\./, ''), 60);
}
function redisCmds(u, body) {
  if (!/\/pipeline$/.test(u.pathname)) return 1;
  try { const a = JSON.parse(body); return Array.isArray(a) ? a.length : 1; } catch (e) { return 1; }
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
  if (!store.agg.size) return;
  try {
    const A = store.P + ':d:' + istDay() + ':api';
    // the report's own Redis use is counted too (it is part of the Upstash bill)
    add(store, 'n|Upstash Redis', 1); add(store, 'u|Upstash Redis', store.agg.size + 2);
    const cmds = [...store.agg].map(([f, n]) => ['HINCRBY', A, f, n]);
    cmds.push(['EXPIRE', A, TTL]);
    await pipe(cmds);
  } catch (e) { console.error('[usage] flush failed', e && e.message); }
}

/* Wrap a Netlify handler so outside calls made while it runs are counted. */
function wrap(name, handler) {
  if (typeof handler !== 'function' || handler.__usage) return handler;
  const w = async (event, context) => {
    const store = { name, P: prefixFor(event), agg: new Map() };
    try { return await als.run(store, () => handler(event, context)); }
    finally { await flush(store); }
  };
  w.__usage = 1;
  return w;
}

if (typeof realFetch === 'function' && !realFetch.__usage) {
  const counted = async function (input, init) {
    const store = als.getStore();
    if (!store) return realFetch(input, init);
    let u = null;
    try { u = new URL(typeof input === 'string' ? input : (input && input.url) || String(input)); } catch (e) {}
    if (!u) return realFetch(input, init);
    const svc = serviceOf(u), body = init && init.body;
    add(store, 'n|' + svc, 1);
    let res;
    try { res = await realFetch(input, init); }
    catch (e) { add(store, 'err|' + svc, 1); throw e; }
    /* a failure is an error reply: redirects are normal (link checks don't follow them), and a
       link check finding a closed listing (404/410) is the check doing its job */
    if (res.status >= 400 && !(svc === 'Jooble link checks' && res.status < 500)) add(store, 'err|' + svc, 1);
    if (svc === 'Upstash Redis') add(store, 'u|' + svc, redisCmds(u, typeof body === 'string' ? body : ''));
    else if (/Anthropic|Groq/.test(svc) && /json/.test(res.headers.get('content-type') || '')) {
      try {
        const j = await res.clone().json(), us = (j && j.usage) || {};
        const tin = +us.input_tokens || +us.prompt_tokens || 0, tout = +us.output_tokens || +us.completion_tokens || 0;
        const cr = +us.cache_read_input_tokens || 0, cw = +us.cache_creation_input_tokens || 0;
        add(store, 'u|' + svc, tin + tout + cr + cw);
        if (svc.startsWith('Anthropic') && j && j.model) {
          const m = clean(j.model, 48);
          add(store, 'tok|' + m + '|in', tin); add(store, 'tok|' + m + '|out', tout);
          add(store, 'tok|' + m + '|cr', cr); add(store, 'tok|' + m + '|cw', cw);
        }
      } catch (e) {}
    }
    return res;
  };
  counted.__usage = 1;
  global.fetch = counted;
}

/* fetch() for the Anthropic Messages API (counted like any other call). meta: { apiKey } */
function aiFetch(body, meta, init) {
  return global.fetch(API, Object.assign({
    method: 'POST',
    headers: { 'x-api-key': (meta && meta.apiKey) || process.env.ANTHROPIC_API_KEY || '', 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify(body)
  }, init || {}));
}

module.exports = { wrap, aiFetch, ipHash, clientIp, prefixFor, API, _internal: { serviceOf } };
