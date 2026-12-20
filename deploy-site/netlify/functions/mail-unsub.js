'use strict';
/*
 * mail-unsub — the unsubscribe link in every email.
 *   GET   shows a page with one button (link scanners open links; they must not unsubscribe people)
 *   POST  unsubscribes — from that button, or from the inbox's own one-click "Unsubscribe" (RFC 8058)
 */
const mail = require('../lib/mail.js');

function page(title, msg, form) {
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>' + title + ' \u00b7 Resume4U</title>'
    + '<style>body{margin:0;background:#f6f2ec;font:16px/1.6 -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#44403c}'
    + '.c{max-width:440px;margin:12vh auto 0;background:#fff;border:1px solid #ece4d9;border-radius:16px;padding:30px 26px}'
    + 'h1{margin:0 0 10px;font-size:22px;color:#1c1917}button{font:700 15px/1 inherit;font-family:inherit;background:#ea580c;color:#fff;border:0;border-radius:10px;padding:13px 22px;cursor:pointer}'
    + 'a{color:#9a3412}</style></head><body><div class="c"><h1>' + title + '</h1><p>' + msg + '</p>' + (form || '')
    + '<p style="margin-top:22px;font-size:14px"><a href="https://resume4u.help/">Back to Resume4U</a></p></div></body></html>';
}

exports.handler = async function (event) {
  const q = event.queryStringParameters || {};
  const html = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' };
  const email = mail.checkUnsub(q.e, q.t);
  if (!email) return { statusCode: 400, headers: html, body: page('Link not valid', 'This unsubscribe link is incomplete. Write to contact@resume4u.help and we\u2019ll remove you by hand.') };
  if (event.httpMethod === 'POST') {
    await mail.setUnsub(email);
    return { statusCode: 200, headers: html, body: page('You\u2019re unsubscribed', 'We won\u2019t send any more emails to this address. Your resume and account are not affected.') };
  }
  const action = '?e=' + encodeURIComponent(q.e) + '&t=' + encodeURIComponent(q.t);
  return { statusCode: 200, headers: html, body: page('Unsubscribe from Resume4U emails?', 'We\u2019ll stop the welcome, reminder and payment emails for this address.', '<form method="post" action="' + action + '"><button type="submit">Unsubscribe</button></form>') };
};

exports.handler = require('../lib/usage.js').wrap('mail-unsub', exports.handler);
