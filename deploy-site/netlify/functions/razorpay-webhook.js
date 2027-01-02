'use strict';
/*
 * Razorpay webhook — the robust recovery layer for the "UPI charged but no
 * download" bug.
 *
 * When a payment is captured, Razorpay POSTs here (server-to-server), which is
 * reliable even if the browser's checkout success handler never ran (the exact
 * failure that charged users without delivering a PDF). We verify the webhook
 * signature, then record the account's download pass (7 or 30 days, worked
 * out from the amount actually captured) keyed by the uid/email that was
 * attached to the order as notes. The client polls `check-paid` and, when it
 * sees the flag, unlocks the download for free — so a captured payment can never
 * lead to a second charge.
 *
 * Setup required (one-time, by the site owner):
 *   1. Razorpay Dashboard → Settings → Webhooks → Add:
 *        URL:    https://resume4u.help/.netlify/functions/razorpay-webhook
 *        Events: payment.captured   (order.paid optional)
 *                Refunds end the pass: refund.created (and refund.processed)
 *                For auto-renewal also: subscription.charged, subscription.activated,
 *                subscription.pending, subscription.halted, subscription.cancelled,
 *                subscription.completed
 *        Secret: <choose a strong secret>
 *   2. Netlify env var RAZORPAY_WEBHOOK_SECRET = <same secret>.
 *
 * Storage: Upstash Redis (already configured for this site). No Firebase Admin
 * credentials are needed.
 */
const crypto = require('crypto');
const passes = require('../lib/passes.js');

const REDIS_URL = process.env.UPSTASH_REDIS_REST_URL;
const REDIS_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN;

// Run one Upstash REST command, e.g. redisCmd(['SET', key, val, 'EX', '90000']).
async function redisCmd(args) {
  if (!REDIS_URL || !REDIS_TOKEN) return null;
  const res = await fetch(REDIS_URL, {
    method: 'POST',
    headers: {
      'Authorization': 'Bearer ' + REDIS_TOKEN,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(args),
  });
  if (!res.ok) return null;
  return res.json();
}

function normEmail(e) { return String(e || '').trim().toLowerCase(); }

exports.handler = async function (event) {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method Not Allowed' };
  }

  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  const raw = event.body || '';

  // Without a configured secret we cannot verify authenticity — do nothing
  // (never trust an unverified payment) but ack so Razorpay stops retrying.
  if (!secret) {
    console.warn('[razorpay-webhook] RAZORPAY_WEBHOOK_SECRET not set — ignoring event');
    return { statusCode: 200, body: JSON.stringify({ ok: false, reason: 'secret-not-configured' }) };
  }

  // Verify the signature over the RAW body.
  try {
    const sig = event.headers['x-razorpay-signature'] || event.headers['X-Razorpay-Signature'] || '';
    const expected = crypto.createHmac('sha256', secret).update(raw).digest('hex');
    // timingSafeEqual needs equal-length buffers.
    const a = Buffer.from(sig || '', 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return { statusCode: 401, body: JSON.stringify({ ok: false, reason: 'bad-signature' }) };
    }
  } catch (e) {
    return { statusCode: 401, body: JSON.stringify({ ok: false, reason: 'verify-error' }) };
  }

  let body;
  try { body = JSON.parse(raw); } catch (e) { return { statusCode: 400, body: 'Bad JSON' }; }

  const evt = body && body.event;
  const AR = require('../lib/autorenew.js');
  // Auto-renewal: keep the account's subscription record in step (activated, charged,
  // pending, halted, cancelled, completed). A charge also adds the pass days below.
  const sub = body.payload && body.payload.subscription && body.payload.subscription.entity;
  const DL = require('../lib/dlog.js'), dlHost = require('../lib/mail.js').hostOf(event);
  if (evt && evt.indexOf('subscription.') === 0) {
    try { if (sub) await AR.recordEvent(sub); } catch (e) { console.error('[razorpay-webhook] sub record', e && e.message); }
    const subUid = sub && sub.notes && sub.notes.uid ? String(sub.notes.uid).slice(0, 128) : '';
    const SUBST = { 'subscription.activated': ['started', 'auto-renew turned on'], 'subscription.pending': ['renew_failed', 'renewal payment failed — Razorpay will retry'],
      'subscription.halted': ['renew_failed', 'renewal stopped after failed retries'], 'subscription.cancelled': ['cancelled', 'auto-renew turned off'], 'subscription.completed': ['ended', 'auto-renew finished'] };
    if (subUid && SUBST[evt]) await DL.log(dlHost, 'pay', subUid, SUBST[evt][0], SUBST[evt][1]);
    if (evt !== 'subscription.charged') return { statusCode: 200, body: JSON.stringify({ ok: true, sub: evt }) };
  } else if (evt === 'refund.created' || evt === 'refund.processed' || evt === 'payment.refunded') {
    // A full refund ends the pass days that payment added (lib/refund.js has the rules).
    const pe = body.payload && body.payload.payment && body.payload.payment.entity;
    const re = body.payload && body.payload.refund && body.payload.refund.entity;
    try {
      let notes = (pe && pe.notes) || {};
      if (!notes.uid && pe && pe.invoice_id) { const n = await AR.notesForInvoice(pe.invoice_id).catch(() => null); if (n && n.uid) notes = n; }
      const r = await require('../lib/refund.js').revoke(require('../lib/entitle.js').redis, pe || { id: re && re.payment_id }, re, { notes });
      const ruid = notes.uid ? String(notes.uid).slice(0, 128) : '';
      if (ruid && r.done) await DL.log(dlHost, 'pay', ruid, 'refunded', 'refund · pass ' + (r.until ? 'now ends ' + new Date(r.until).toISOString().slice(0, 10) : 'ended'));
      else if (ruid && r.reason === 'partial') await DL.log(dlHost, 'pay', ruid, 'refund_partial', 'part refund ' + ((r.refunded || 0) / 100) + ' of ' + ((r.amount || 0) / 100) + ' · pass kept');
      return { statusCode: 200, body: JSON.stringify({ ok: true, refund: r.done ? 'pass-updated' : r.reason }) };
    } catch (e) {
      console.error('[razorpay-webhook] refund', e && e.message);
      return { statusCode: 500, body: JSON.stringify({ ok: false, reason: 'refund-error' }) };   // Razorpay retries
    }
  } else if (evt !== 'payment.captured' && evt !== 'order.paid') {
    // Only act on a real capture. (order.paid carries the same payment entity.)
    if (evt === 'payment.failed') {
      const pe = body.payload && body.payload.payment && body.payload.payment.entity, pn = (pe && pe.notes) || {};
      if (pn.uid) await DL.log(dlHost, 'pay', String(pn.uid).slice(0, 128), 'failed', [pe.error_description, pe.error_reason, pe.method].filter(Boolean).join(' · ') || 'payment failed');
    }
    return { statusCode: 200, body: JSON.stringify({ ok: true, ignored: evt || 'unknown' }) };
  }

  try {
    const pay = body.payload && body.payload.payment && body.payload.payment.entity;
    if (!pay) return { statusCode: 200, body: JSON.stringify({ ok: true, note: 'no-payment-entity' }) };

    let notes = pay.notes || {};
    // A subscription payment (first charge or renewal) carries the account on the
    // subscription, not on the payment: take it from there.
    if (!notes.uid && sub && sub.notes && sub.notes.uid) notes = sub.notes;
    if (!notes.uid && pay.invoice_id) {
      const n = await AR.notesForInvoice(pay.invoice_id).catch(() => null);
      if (n && n.uid) notes = n;
      // Never record a subscription payment by e-mail alone: the same payment arrives again as
      // subscription.charged with the account, and the first record wins (payment id below).
      else return { statusCode: 200, body: JSON.stringify({ ok: true, note: 'subscription-payment-later' }) };
    }
    const uid = notes.uid ? String(notes.uid).slice(0, 128) : '';
    const email = normEmail(notes.email || pay.email);
    const nowMs = Date.now();
    const ids = [];
    if (uid) ids.push('uid:' + uid);
    if (email) ids.push('email:' + email);

    if (!ids.length) {
      // Payment captured but no account identifier on the order — nothing to key
      // access to. Ack anyway; the browser handler path still covers this case.
      return { statusCode: 200, body: JSON.stringify({ ok: true, note: 'no-account-key' }) };
    }

    // The pass length comes from what was actually captured, not from the notes.
    // Razorpay retries webhooks and sends both payment.captured and order.paid, so
    // the same payment must not stack: a payment id already recorded is skipped.
    const { pass, ms } = passes.passForPayment(pay.amount, pay.currency);
    const payId = String(pay.id || '');
    if (payId) {
      // remember what this payment added, so a refund can take exactly that back (lib/refund.js)
      const seen = await redisCmd(['SET', 'r4u:passpay:' + payId, JSON.stringify({ ids, ms, pass }), 'NX', 'EX', String(400 * 86400)]);
      if (seen && seen.result === null) {
        return { statusCode: 200, body: JSON.stringify({ ok: true, note: 'already-recorded' }) };
      }
    }

    // A pass bought while another is still running starts when that one ends.
    let from = nowMs;
    for (const id of ids) {
      try {
        const cur = await redisCmd(['GET', 'r4u:pass:' + id]);
        const o = cur && cur.result ? JSON.parse(cur.result) : null;
        const u = o && parseInt(o.u, 10);
        if (u && u > from) from = u;
      } catch (e) {}
    }
    const until = from + ms;
    const ttl = String(Math.ceil((until - nowMs) / 1000) + 3600);
    const val = JSON.stringify({ u: until, p: pass, t: nowMs });
    await Promise.all(ids.map(id => redisCmd(['SET', 'r4u:pass:' + id, val, 'EX', ttl])));
    if (uid) await DL.log(dlHost, 'pay', uid, evt === 'subscription.charged' ? 'renewed' : 'paid', pass + ' pass · ' + (pay.currency || '') + ' ' + ((+pay.amount || 0) / 100));
    return { statusCode: 200, body: JSON.stringify({ ok: true, pass, recorded: { uid: !!uid, email: !!email } }) };
  } catch (e) {
    console.error('[razorpay-webhook]', e && e.message);
    // Ack so Razorpay doesn't hammer retries; the client poll is a backstop.
    return { statusCode: 200, body: JSON.stringify({ ok: false, reason: 'handler-error' }) };
  }
};

// API usage report: count this function's requests and its calls to outside services
exports.handler = require('../lib/usage.js').wrap('razorpay-webhook', exports.handler);
