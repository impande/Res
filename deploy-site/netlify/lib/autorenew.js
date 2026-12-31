'use strict';
/*
 * Auto-renewal for the 30-day Job Hunt Pass (Razorpay Subscriptions).
 *
 * The customer chooses in the pass sheet: "Pay once" (the default, a normal order)
 * or "Auto-renew" (a subscription: ₹149 now, then ₹149 every 30 days until they turn
 * it off). India / INR only — UPI AutoPay and Indian card mandates.
 *
 * - The plan (every 30 days, the 30-day pass price) is created on first use and its
 *   id kept in Redis, so nothing has to be set up by hand. RAZORPAY_PLAN_30D_INR
 *   overrides it if set.
 * - Each charge (the first and every renewal) adds 30 days through the webhook,
 *   exactly like a one-time 30-day pass (razorpay-webhook.js).
 * - Turning it off cancels the subscription at once: no further charges, and the days
 *   already paid for stay.
 *
 * Records: r4u:subs:<uid> = [{id, s: status, t: created ms, n: next charge ms}], newest first.
 */
const ENT = require('./entitle.js');
const passes = require('./passes.js');

const AUTO_PASS = '30d';
const CUR = 'INR';
const ON = ['authenticated', 'active', 'pending'];          // will charge again
const DONE = ['cancelled', 'completed', 'expired'];          // never charges again

function creds() {
  const id = process.env.RAZORPAY_KEY_ID || 'rzp_live_Sy3fGr4R5rMKtx';
  const secret = process.env.RAZORPAY_KEY_SECRET;
  return secret ? 'Basic ' + Buffer.from(id + ':' + secret).toString('base64') : null;
}

async function rzp(method, path, body) {
  const auth = creds();
  if (!auth) return { ok: false, status: 501, j: { error: { description: 'RAZORPAY_KEY_SECRET not set' } } };
  try {
    const r = await fetch('https://api.razorpay.com/v1' + path, {
      method,
      headers: { Authorization: auth, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    const j = await r.json().catch(() => ({}));
    return { ok: r.ok, status: r.status, j };
  } catch (e) {
    return { ok: false, status: 502, j: { error: { description: String(e && e.message || e) } } };
  }
}

function key(uid) { return 'r4u:subs:' + String(uid).slice(0, 128); }

async function list(uid) {
  const v = await ENT.redis(['GET', key(uid)]);
  let a = []; try { a = JSON.parse(v || '[]'); } catch (e) {}
  return Array.isArray(a) ? a : [];
}

async function save(uid, rec) {
  const a = await list(uid);
  const i = a.findIndex(x => x && x.id === rec.id);
  if (i === -1) a.unshift(rec); else a[i] = Object.assign({}, a[i], rec);      // newest first; updates stay in place
  await ENT.redis(['SET', key(uid), JSON.stringify(a.slice(0, 6)), 'EX', String(6 * 365 * 86400)]);
}

/* The plan: every 30 days at the 30-day pass price. Created once, then reused. */
async function planId() {
  if (process.env.RAZORPAY_PLAN_30D_INR) return process.env.RAZORPAY_PLAN_30D_INR;
  const price = passes.priceFor(AUTO_PASS, CUR);
  /* test-mode and live keys have separate plans: remember them apart */
  const mode = /^rzp_test_/.test(process.env.RAZORPAY_KEY_ID || '') ? ':test' : '';
  const k = 'r4u:rzplan:' + AUTO_PASS + ':' + CUR + ':' + price.amount + mode;
  const have = await ENT.redis(['GET', k]);
  if (have) return have;
  const r = await rzp('POST', '/plans', {
    period: 'daily', interval: 30,
    item: { name: 'Job Hunt Pass · 30 days', amount: price.amount, currency: CUR, description: 'Renews every 30 days until turned off' },
    notes: { pass: AUTO_PASS },
  });
  if (!r.ok || !r.j || !r.j.id) { console.error('[autorenew] plan', r.status, JSON.stringify(r.j).slice(0, 300)); return null; }
  await ENT.redis(['SET', k, r.j.id]);
  return r.j.id;
}

/* What Razorpay says now about one subscription (status, next charge). */
function fromEntity(e) {
  const rec = { id: e.id, s: String(e.status || '') };
  if (e.charge_at) rec.n = e.charge_at * 1000;
  if (e.current_end) rec.ce = e.current_end * 1000;
  return rec;
}

async function refresh(uid, recs) {
  const now = Date.now();
  for (const x of recs.slice(0, 3)) {
    if (!x || !x.id || DONE.indexOf(x.s) !== -1) continue;
    if (x.s === 'created' && now - (x.t || 0) > 6 * 3600 * 1000) continue;     // never paid for
    const r = await rzp('GET', '/subscriptions/' + encodeURIComponent(x.id));
    if (r.ok && r.j && r.j.id) { const u = fromEntity(r.j); Object.assign(x, u); await save(uid, x); }
  }
  return recs;
}

function summary(recs) {
  const on = recs.find(x => x && ON.indexOf(x.s) !== -1);
  if (on) return { on: true, status: on.s, next: on.n || 0 };
  const halted = recs.find(x => x && x.s === 'halted');
  return { on: false, status: halted ? 'halted' : (recs[0] ? recs[0].s : 'none') };
}

/* sub-create: a new subscription for this account (checkout opens with its id) */
async function create(who) {
  const recs = await refresh(who.uid, await list(who.uid));
  const cur = summary(recs);
  if (cur.on) return { code: 409, body: { error: 'already', next: cur.next } };
  const plan = await planId();
  if (!plan) return { code: 503, body: { error: 'unavailable' } };
  const r = await rzp('POST', '/subscriptions', {
    plan_id: plan, total_count: 60, quantity: 1, customer_notify: 1,
    notes: { uid: String(who.uid).slice(0, 128), email: String(who.email || '').slice(0, 200), pass: AUTO_PASS, auto: '1' },
  });
  if (!r.ok || !r.j || !r.j.id) {
    console.error('[autorenew] create', r.status, JSON.stringify(r.j).slice(0, 300));
    return { code: 503, body: { error: 'unavailable' } };
  }
  await save(who.uid, { id: r.j.id, s: String(r.j.status || 'created'), t: Date.now() });
  const price = passes.priceFor(AUTO_PASS, CUR);
  return { code: 200, body: { id: r.j.id, pass: AUTO_PASS, amount: price.amount, currency: CUR, key: process.env.RAZORPAY_KEY_ID || 'rzp_live_Sy3fGr4R5rMKtx' } };
}

/* sub-status: is auto-renewal on for this account, and when is the next charge */
async function status(who) {
  const recs = await refresh(who.uid, await list(who.uid));
  return { code: 200, body: summary(recs) };
}

/* sub-cancel: stop every subscription of this account now; paid days stay */
async function cancel(who) {
  const recs = await list(who.uid);
  let stopped = 0, failed = 0;
  for (const x of recs) {
    if (!x || !x.id || DONE.indexOf(x.s) !== -1) continue;
    const r = await rzp('POST', '/subscriptions/' + encodeURIComponent(x.id) + '/cancel', { cancel_at_cycle_end: 0 });
    if (r.ok) { x.s = String((r.j && r.j.status) || 'cancelled'); stopped++; await save(who.uid, x); }
    else if (x.s === 'created') { x.s = 'cancelled'; await save(who.uid, x); }        // never started: nothing to stop
    else {
      // already ended at Razorpay? then it's off
      const g = await rzp('GET', '/subscriptions/' + encodeURIComponent(x.id));
      if (g.ok && g.j && DONE.indexOf(g.j.status) !== -1) { Object.assign(x, fromEntity(g.j)); await save(who.uid, x); }
      else { failed++; console.error('[autorenew] cancel', x.id, r.status, JSON.stringify(r.j).slice(0, 200)); }
    }
  }
  if (failed) return { code: 502, body: { error: 'cancel_failed' } };
  const until = await ENT.passUntil(who);
  return { code: 200, body: { ok: true, stopped, until } };
}

/* webhook: keep the record in step with Razorpay (activated, charged, halted, cancelled…) */
async function recordEvent(sub) {
  const n = (sub && sub.notes) || {};
  if (!n.uid || !sub.id) return;
  await save(String(n.uid), fromEntity(sub));
}

/* webhook: the account behind a subscription payment (payment events carry no notes) */
async function notesForInvoice(invoiceId) {
  if (!invoiceId) return null;
  const inv = await rzp('GET', '/invoices/' + encodeURIComponent(invoiceId));
  const sid = inv.ok && inv.j && inv.j.subscription_id;
  if (!sid) return null;
  const s = await rzp('GET', '/subscriptions/' + encodeURIComponent(sid));
  return s.ok && s.j && s.j.notes ? s.j.notes : null;
}

/* one entry point for generate.js: action sub-create / sub-status / sub-cancel */
async function handle(action, idToken) {
  const who = await ENT.verifyIdToken(idToken);
  if (!who) return { code: 401, body: { error: 'sign-in-required' } };
  if (action === 'sub-create') return create(who);
  if (action === 'sub-status') return status(who);
  if (action === 'sub-cancel') return cancel(who);
  return { code: 400, body: { error: 'unknown' } };
}

module.exports = { handle, recordEvent, notesForInvoice, AUTO_PASS, CUR, ON, DONE };
