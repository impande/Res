'use strict';
/*
 * Record a pass straight after checkout, without waiting for the Razorpay webhook.
 *
 * The page sends what Razorpay's checkout returned (payment id, order or
 * subscription id, signature) plus the account's Firebase sign-in. We check:
 *   1. the sign-in is real (Firebase), and the signature is Razorpay's (key secret);
 *   2. with Razorpay's API, that the payment is captured and belongs to that order;
 *   3. that the order (or subscription) was made for this same account (notes.uid).
 * Then the pass is saved exactly as the webhook saves it: the length comes from the
 * amount actually captured, a pass bought while another runs starts when it ends,
 * and r4u:passpay:<payment id> stops the webhook and this from counting it twice.
 * Renewals of an auto-renew pass still arrive only through the webhook.
 */
const crypto = require('crypto');
const ENT = require('./entitle.js');
const passes = require('./passes.js');

const ID = /^[A-Za-z0-9_]{6,40}$/;
const out = (code, body) => ({ code, body });

function auth() {
  const id = process.env.RAZORPAY_KEY_ID || 'rzp_live_Sy3fGr4R5rMKtx', s = process.env.RAZORPAY_KEY_SECRET;
  return 'Basic ' + Buffer.from(id + ':' + s).toString('base64');
}
async function rzpGet(path) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), 8000);
  try {
    const r = await fetch('https://api.razorpay.com/v1' + path, { headers: { Authorization: auth() }, signal: ac.signal });
    let j = null; try { j = await r.json(); } catch (e) {}
    return { ok: r.ok, status: r.status, j };
  } catch (e) { return { ok: false, status: 0, j: null }; } finally { clearTimeout(t); }
}
function same(a, b) { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); }
const normEmail = (e) => String(e || '').trim().toLowerCase().slice(0, 200);

async function claim(b, host) {
  b = b || {};
  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!secret) return out(501, { status: 'error', code: 'not-configured' });
  const pid = String(b.razorpay_payment_id || ''), oid = String(b.razorpay_order_id || ''), sid = String(b.razorpay_subscription_id || ''), sig = String(b.razorpay_signature || '');
  if (!ID.test(pid) || !(ID.test(oid) || ID.test(sid)) || !/^[a-f0-9]{64}$/.test(sig)) return out(400, { status: 'error', code: 'bad-request' });
  const who = await ENT.verifyIdToken(b.idToken);
  if (!who) return out(401, { status: 'error', code: 'sign-in-required' });

  // 1. Razorpay's signature: order checkout signs "order|payment", subscription checkout "payment|subscription".
  const msg = oid ? oid + '|' + pid : pid + '|' + sid;
  if (!same(crypto.createHmac('sha256', secret).update(msg).digest('hex'), sig)) return out(400, { status: 'error', code: 'bad-signature' });

  // 2. The payment itself, from Razorpay.
  const p = await rzpGet('/payments/' + encodeURIComponent(pid));
  if (!p.ok || !p.j || p.j.id !== pid) return out(503, { status: 'retry', code: 'razorpay-unreachable' });
  const pay = p.j;
  if (pay.status === 'authorized' || pay.status === 'created') return out(202, { status: 'retry', code: 'not-captured-yet' });
  if (pay.status !== 'captured') return out(409, { status: 'error', code: 'not-captured' });
  if (oid && pay.order_id !== oid) return out(400, { status: 'error', code: 'wrong-order' });

  // 3. Whose it is: the order / subscription notes we set when creating it.
  const src = await rzpGet(oid ? '/orders/' + encodeURIComponent(oid) : '/subscriptions/' + encodeURIComponent(sid));
  if (!src.ok || !src.j) return out(503, { status: 'retry', code: 'razorpay-unreachable' });
  const notes = src.j.notes || {};
  if (!notes.uid || String(notes.uid) !== who.uid) return out(403, { status: 'error', code: 'other-account' });

  // Save it the way the webhook does (same keys, same rules).
  const ids = ['uid:' + String(who.uid).slice(0, 128)];
  const email = normEmail(notes.email || pay.email || who.email);
  if (email) ids.push('email:' + email);
  const { pass, ms } = passes.passForPayment(pay.amount, pay.currency);
  // what this payment added, so a refund can take exactly that back (lib/refund.js)
  const seen = await ENT.redis(['SET', 'r4u:passpay:' + pid, JSON.stringify({ ids, ms, pass }), 'NX', 'EX', String(400 * 86400)]);
  if (seen !== 'OK') {                                   // already saved (by the webhook or an earlier try), or Redis is down
    const until = await ENT.passUntil({ uid: who.uid, email });
    return until ? out(200, { status: 'ok', until, already: true }) : out(503, { status: 'retry', code: 'store-unavailable' });
  }
  const now = Date.now();
  let from = now;
  for (const id of ids) {
    const v = await ENT.redis(['GET', 'r4u:pass:' + id]);
    let o = null; try { o = v ? JSON.parse(v) : null; } catch (e) {}
    const u = o && parseInt(o.u, 10);
    if (u && u > from) from = u;
  }
  const until = from + ms;
  const val = JSON.stringify({ u: until, p: pass, t: now });
  const ttl = String(Math.ceil((until - now) / 1000) + 3600);
  const w = await Promise.all(ids.map(id => ENT.redis(['SET', 'r4u:pass:' + id, val, 'EX', ttl])));
  if (w[0] !== 'OK') { await ENT.redis(['DEL', 'r4u:passpay:' + pid]); return out(503, { status: 'retry', code: 'store-unavailable' }); }
  try { await require('./dlog.js').log(host, 'pay', who.uid, 'paid', (sid ? 'auto-renew started · ' : '') + pass + ' pass · ' + (pay.currency || '') + ' ' + ((+pay.amount || 0) / 100)); } catch (e) {}
  return out(200, { status: 'ok', pass, until });
}

module.exports = { claim };
