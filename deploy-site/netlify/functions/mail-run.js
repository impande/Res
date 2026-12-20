'use strict';
/*
 * mail-run — run the reminder job by hand (scheduled functions can't be called by URL).
 *   /.netlify/functions/mail-run?key=<support desk token: SUPPORT_ADMIN_TOKEN, else WHATSAPP_VERIFY_TOKEN>[&shift=<hours>][&preview=<type>]
 * Only touches people whose address is in MAIL_TEST_TO, on any site, so it is safe on UAT.
 *   shift=3     pretend 3 hours have passed (shift=73 → the 3-day reminder, shift=361 → the 15-day email)
 *   preview=x   show email x (welcome, remind1, remind2, payfail, comeback) in the browser; sends nothing
 *   paid=1      with preview/send: the version for someone who already paid (comeback)
 *   send=x      send email x now to every MAIL_TEST_TO address; shows {"ok":true} or why it failed
 */
const crypto = require('crypto');
const mail = require('../lib/mail.js');

function keyOk(k) {
  const want = process.env.SUPPORT_ADMIN_TOKEN || process.env.WHATSAPP_VERIFY_TOKEN;   /* same token as the support desk */
  if (!want || typeof k !== 'string') return false;
  const a = crypto.createHash('sha256').update(k).digest(), b = crypto.createHash('sha256').update(want).digest();
  return crypto.timingSafeEqual(a, b);
}

exports.handler = async function (event) {
  const q = event.queryStringParameters || {};
  if (!keyOk(q.key || q.token)) return { statusCode: 403, headers: { 'content-type': 'text/plain; charset=utf-8' }, body: 'forbidden: wrong or missing key. Use the same token you use for the support desk, e.g. ?key=<token>&send=welcome' };
  if (q.preview) {
    const m = mail.build(String(q.preview), { e: 'you@example.com', n: 'Asha Kulkarni', pct: 64, step: 'Experience', paid: q.paid ? 1 : 0 });
    if (!m) return { statusCode: 400, body: 'unknown email' };
    return { statusCode: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }, body: m.html };
  }
  if (q.send) {
    /* send one email of this type right now to every MAIL_TEST_TO address — "is mail actually going out?" */
    const to = String(process.env.MAIL_TEST_TO || '').split(',').map(mail.normEmail).filter(Boolean);
    if (!to.length) return { statusCode: 400, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ error: 'Set MAIL_TEST_TO in Netlify to your own email address first, then redeploy.' }) };
    const results = {};
    for (const e of to) results[e] = await mail.send(String(q.send), { e, n: 'Test', pct: 64, step: 'Experience', seen: Date.now(), co: Date.now(), paid: q.paid ? 1 : 0 }, mail.hostOf(event));
    return { statusCode: 200, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }, body: JSON.stringify(results, null, 1) };
  }
  const shift = Math.max(0, Math.min(24 * 40, +q.shift || 0));
  const out = await mail.runJob(mail.hostOf(event), { shiftMs: shift * mail.H, onlyTest: true });
  return { statusCode: 200, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }, body: JSON.stringify(out) };
};

exports.handler = require('../lib/usage.js').wrap('mail-run', exports.handler);
