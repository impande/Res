'use strict';
/*
 * A refunded payment takes back the pass days it added.
 *
 * Called from razorpay-webhook.js on refund.created / refund.processed (and
 * payment.refunded). Rules:
 *   - Only a FULL refund ends that payment's days. A partial refund (a goodwill
 *     part-refund) leaves the pass alone and is only logged.
 *   - Each payment is taken back once (r4u:passrefund:<payment id>), however many
 *     refund events Razorpay sends.
 *   - What the payment added comes from r4u:passpay:<payment id> (written by the
 *     webhook and lib/claim.js as {ids, ms, pass}). Older records hold '1': then the
 *     account comes from the payment's notes and the days from the amount.
 *   - The days come off the END of the pass, so a pass bought on top of another
 *     (which starts when that one ends) leaves the earlier one intact. If nothing is
 *     left, the pass record is removed.
 *   - r4u:passref:<uid:..|email:..> = {at, until} tells the site a refund happened,
 *     so the builder and tool pages drop the copies of the pass they keep on the
 *     device and in the account (they otherwise never hear about it).
 */
const passes = require('./passes.js');

const SKEW_MS = 60 * 1000;   // anything ending within a minute counts as ended

async function revoke(redis, pay, refund, opts) {
  opts = opts || {};
  const now = opts.now || Date.now();
  const payId = String((pay && pay.id) || (refund && refund.payment_id) || '');
  if (!payId) return { done: false, reason: 'no-payment-id' };
  const amount = +(pay && pay.amount) || 0;
  const refunded = Math.max(+(pay && pay.amount_refunded) || 0, +(refund && refund.amount) || 0);
  if (!amount || refunded < amount) return { done: false, reason: 'partial', refunded, amount };

  const rec = await redis(['GET', 'r4u:passpay:' + payId]);
  if (!rec) return { done: false, reason: 'no-pass-for-payment' };
  let info = null; try { info = JSON.parse(rec); } catch (e) {}
  let ids = info && Array.isArray(info.ids) ? info.ids.filter(Boolean) : [];
  let ms = info && +info.ms > 0 ? +info.ms : 0;
  if (!ids.length) {
    const n = (opts.notes) || (pay && pay.notes) || {};
    if (n.uid) ids.push('uid:' + String(n.uid).slice(0, 128));
    const em = String(n.email || (pay && pay.email) || '').trim().toLowerCase().slice(0, 200);
    if (em) ids.push('email:' + em);
  }
  if (!ms) ms = passes.passForPayment(amount, pay && pay.currency).ms;
  if (!ids.length || !ms) return { done: false, reason: 'no-account' };

  const first = await redis(['SET', 'r4u:passrefund:' + payId, String(now), 'NX', 'EX', String(60 * 86400)]);
  if (first !== 'OK') return { done: false, reason: 'already-refunded' };

  const result = {};
  for (const id of ids) {
    let o = null; try { o = JSON.parse((await redis(['GET', 'r4u:pass:' + id])) || 'null'); } catch (e) {}
    const u = o && parseInt(o.u, 10);
    let left = 0;
    if (u) {
      const nu = u - ms;
      if (nu > now + SKEW_MS) {
        left = nu;
        await redis(['SET', 'r4u:pass:' + id, JSON.stringify(Object.assign({}, o, { u: nu })), 'EX', String(Math.ceil((nu - now) / 1000) + 3600)]);
      } else {
        await redis(['DEL', 'r4u:pass:' + id]);
      }
    }
    await redis(['SET', 'r4u:passref:' + id, JSON.stringify({ at: now, until: left }), 'EX', String(60 * 86400)]);
    result[id.split(':')[0]] = left;
  }
  return { done: true, until: result.uid !== undefined ? result.uid : (result.email || 0), ids: ids.length };
}

// The latest refund on record for an account: { at, until } or null.
async function lastRefund(redis, who) {
  const ids = [];
  if (who && who.uid) ids.push('uid:' + String(who.uid).slice(0, 128));
  if (who && who.email) ids.push('email:' + String(who.email).trim().toLowerCase().slice(0, 200));
  let best = null;
  for (const id of ids) {
    let o = null; try { o = JSON.parse((await redis(['GET', 'r4u:passref:' + id])) || 'null'); } catch (e) {}
    if (o && +o.at && (!best || +o.at > best.at)) best = { at: +o.at, until: +o.until || 0 };
  }
  return best;
}

module.exports = { revoke, lastRefund };
