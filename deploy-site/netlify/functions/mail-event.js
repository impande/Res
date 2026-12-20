'use strict';
/*
 * mail-event — the builder tells us what a SIGNED-IN user is doing, so the right email goes out later.
 *
 * POST { idToken, ev, step, pct }
 *   ev = "seen"      they are here (sign-in, page load, step change, leaving the page)
 *        "checkout"  they opened the payment sheet
 *        "paid"      the payment succeeded
 * The address is taken from the verified Google sign-in, never from the request.
 * A new account's first "seen" sends the welcome email. See ../lib/mail.js for the rest.
 */
const mail = require('../lib/mail.js');

const STEPS = ['About you', 'Experience', 'Details', 'Download'];

exports.handler = async function (event) {
  const headers = { 'content-type': 'application/json', 'cache-control': 'no-store' };
  if (event.httpMethod !== 'POST') return { statusCode: 405, headers, body: '{"error":"method"}' };
  let b;
  try { b = JSON.parse(event.body || '{}'); } catch (e) { return { statusCode: 400, headers, body: '{"error":"bad_json"}' }; }
  const ev = String(b.ev || '');
  if (['seen', 'checkout', 'paid'].indexOf(ev) < 0) return { statusCode: 400, headers, body: '{"error":"bad_event"}' };

  const u = await mail.verifyUser(b.idToken);
  if (!u) return { statusCode: 401, headers, body: '{"error":"not_signed_in"}' };
  if (!u.verified) return { statusCode: 200, headers, body: '{"ok":true,"note":"unverified"}' };

  const host = mail.hostOf(event), now = Date.now();
  const rec = (await mail.getRec(u.uid)) || { first: now };
  const isNew = !rec.e;
  rec.e = u.email;
  rec.n = u.name;
  rec.seen = now;
  if (STEPS.indexOf(b.step) >= 0) rec.step = b.step;
  const pct = Math.round(+b.pct);
  if (pct >= 0 && pct <= 100) rec.pct = pct;
  if (ev === 'checkout') rec.co = now;
  if (ev === 'paid') rec.paid = now;

  let welcome = null;
  /* only accounts made in the last 2 days get a welcome — people who signed up before
     these emails existed are not "welcomed" months later */
  if (!rec.w && u.created && now - u.created < 2 * mail.D) {
    welcome = await mail.send('welcome', rec, host);
    if (welcome.ok) rec.w = now;
  } else if (isNew && !rec.w) rec.w = -1;     // known account, no welcome

  await mail.putRec(u.uid, rec);
  if (ev === 'paid') await mail.redis(['ZREM', 'r4u:m:active', u.uid]);
  else await mail.redis(['ZADD', 'r4u:m:active', String(now), u.uid]);

  return { statusCode: 200, headers, body: JSON.stringify({ ok: true, welcome: welcome ? (welcome.ok ? 'sent' : welcome.why) : undefined }) };
};

exports.handler = require('../lib/usage.js').wrap('mail-event', exports.handler);
