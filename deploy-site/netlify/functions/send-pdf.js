/* send-pdf.js — a Job Hunt Pass holder gets their resume PDF by email or on WhatsApp.
 *
 * POST { idToken, channel: 'email'|'whatsapp', html, filename }
 *   html/filename are exactly what the builder's Download PDF sends to PDFShift.
 *
 *   1. The Google sign-in is verified (the email address comes from it, never from
 *      the request, so nobody can mail a PDF to someone else).
 *   2. The account must have a Job Hunt Pass (same records as everywhere else).
 *   3. The PDF is made with PDFShift.
 *   4. email    → sent with Resend as an attachment to the signed-in address.
 *                 On UAT / previews only the owner's test addresses get mail (mail.js).
 *      whatsapp → uploaded to WhatsApp as media; we hand back a short code and a
 *                 wa.me link with "Send my resume PDF · code XXXXXX" typed in. The
 *                 person presses Send and the bot replies with the PDF (whatsapp.js).
 *                 They message first, so no template / 24-hour-window issue.
 *
 * Answers: {status:'ok', to} (email) · {status:'ok', code, waUrl} (whatsapp)
 *          401 {status:'sign_in'} · 402 {status:'no_pass'} · 429 {status:'limit'}
 *          {status:'not_here'} (UAT and the address is not a test address)
 *          503 {status:'unavailable'} (a service key is missing) · 500 {status:'error'}
 */
const ENT = require('../lib/entitle.js');
const MAIL = require('../lib/mail.js');

const GRAPH = 'https://graph.facebook.com/v21.0';
const BOT = process.env.WA_BOT_NUMBER || '919309014196';
const H = { 'content-type': 'application/json', 'cache-control': 'no-store' };
const out = (code, obj) => ({ statusCode: code, headers: H, body: JSON.stringify(obj) });
const DAY_LIMIT = 20;                 // sends per account per day
const CODE_TTL = 24 * 60 * 60;        // a WhatsApp code works for a day
const MAX_HTML = 6 * 1024 * 1024;

const redis = MAIL.redis;
const istDay = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function safeName(f) { return (String(f || 'resume').replace(/[^\w\s\-]/g, '').replace(/\s+/g, ' ').trim() || 'resume').slice(0, 80); }
function newCode() {
  const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', b = require('crypto').randomBytes(6);
  let s = ''; for (let i = 0; i < 6; i++) s += A[b[i] % A.length]; return s;
}
function maskEmail(e) { const m = String(e).match(/^(.)(.*)(@.*)$/); return m ? m[1] + '•'.repeat(Math.min(6, Math.max(2, m[2].length))) + m[3] : e; }

async function makePdf(html) {
  const key = process.env.PDFSHIFT_API_KEY;
  if (!key) return { why: 'unavailable' };
  const r = await fetch('https://api.pdfshift.io/v3/convert/pdf', {
    method: 'POST',
    headers: { Authorization: 'Basic ' + Buffer.from('api:' + key).toString('base64'), 'content-type': 'application/json' },
    // same settings as the Download PDF button (generate.js), so the file is identical
    body: JSON.stringify({ source: html, format: 'A4', margin: { top: '0mm', right: '0mm', bottom: '0mm', left: '0mm' }, use_print: false, sandbox: false, delay: 2000 }),
  });
  if (!r.ok) { console.error('[send-pdf] pdfshift', r.status, (await r.text().catch(() => '')).slice(0, 200)); return { why: 'error' }; }
  return { buf: Buffer.from(await r.arrayBuffer()) };
}

async function sendEmail(to, buf, name, host) {
  if (!MAIL.mayEmail(to, host)) return { status: 'not_here' };
  const key = process.env.RESEND_API_KEY;
  if (!key) return { status: 'unavailable' };
  const from = process.env.MAIL_FROM || 'Resume4U <hello@resume4u.help>';
  const html = '<div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#1c1917">'
    + '<p style="font-size:18px;font-weight:bold;margin:0 0 12px">Your resume PDF is attached</p>'
    + '<p style="margin:0 0 12px;line-height:1.5">Here’s <b>' + esc(name) + '.pdf</b>, made with your Job Hunt Pass. It’s the same file as Download PDF on resume4u.help — ready to send to recruiters or upload to job sites.</p>'
    + '<p style="margin:0 0 12px;line-height:1.5">Need changes? Edit your resume at <a href="https://resume4u.help/" style="color:#c2410c">resume4u.help</a> and send it again.</p>'
    + '<p style="margin:16px 0 0;color:#78716c;font-size:12px">You asked for this email on resume4u.help.</p></div>';
  const text = 'Your resume PDF is attached (' + name + '.pdf). Edit it any time at https://resume4u.help/';
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + key, 'content-type': 'application/json' },
      body: JSON.stringify({ from, to: [to], subject: 'Your resume PDF — ' + name, html, text,
        attachments: [{ filename: name + '.pdf', content: buf.toString('base64') }], tags: [{ name: 'type', value: 'resume_pdf' }] }),
    });
    if (!r.ok) { console.error('[send-pdf] resend', r.status, (await r.text().catch(() => '')).slice(0, 200)); return { status: 'error' }; }
    return { status: 'ok', to: maskEmail(to) };
  } catch (e) { console.error('[send-pdf] resend', e && e.message); return { status: 'error' }; }
}

async function stageWhatsApp(uid, buf, name) {
  const token = process.env.WHATSAPP_TOKEN, phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!token || !phoneId) return { status: 'unavailable' };
  try {
    const fd = new FormData();
    fd.append('messaging_product', 'whatsapp');
    fd.append('type', 'application/pdf');
    fd.append('file', new Blob([buf], { type: 'application/pdf' }), name + '.pdf');
    const r = await fetch(GRAPH + '/' + phoneId + '/media', { method: 'POST', headers: { Authorization: 'Bearer ' + token }, body: fd });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.id) { console.error('[send-pdf] wa media', r.status, JSON.stringify(j).slice(0, 200)); return { status: 'error' }; }
    const code = newCode();
    await redis(['SET', 'wapdf:' + code, JSON.stringify({ uid, m: j.id, f: name }), 'EX', String(CODE_TTL)]);
    return { status: 'ok', code, waUrl: 'https://wa.me/' + BOT + '?text=' + encodeURIComponent('Send my resume PDF · code ' + code) };
  } catch (e) { console.error('[send-pdf] wa', e && e.message); return { status: 'error' }; }
}

exports.handler = async function (event) {
  if (event.httpMethod !== 'POST') return out(405, { status: 'error' });
  let b = {}; try { b = JSON.parse(event.body || '{}'); } catch (e) { return out(400, { status: 'error' }); }
  const channel = b.channel === 'whatsapp' ? 'whatsapp' : b.channel === 'email' ? 'email' : '';
  if (!channel || typeof b.html !== 'string' || !b.html || b.html.length > MAX_HTML) return out(400, { status: 'error' });

  const who = await ENT.verifyIdToken(b.idToken);
  if (!who) return out(401, { status: 'sign_in' });
  if (channel === 'email' && !who.email) return out(400, { status: 'no_email' });
  if (!(await ENT.passUntil(who))) return out(402, { status: 'no_pass' });

  const dk = 'r4u:pdfsend:' + who.uid + ':' + istDay();
  const n = +(await redis(['INCR', dk])) || 0;
  if (n === 1) await redis(['EXPIRE', dk, String(2 * 86400)]);
  if (n > DAY_LIMIT) return out(429, { status: 'limit' });

  const name = safeName(b.filename);
  if (channel === 'email' && !MAIL.mayEmail(who.email, MAIL.hostOf(event))) return out(200, { status: 'not_here' });
  const pdf = await makePdf(b.html);
  const DL = require('../lib/dlog.js'), host = MAIL.hostOf(event);
  if (!pdf.buf) { await DL.log(host, 'pdf', who.uid, 'failed', channel + ' · PDF could not be made (' + pdf.why + ')'); return out(pdf.why === 'unavailable' ? 503 : 500, { status: pdf.why }); }

  const res = channel === 'email' ? await sendEmail(who.email, pdf.buf, name, MAIL.hostOf(event)) : await stageWhatsApp(who.uid, pdf.buf, name);
  const code = res.status === 'ok' || res.status === 'not_here' ? 200 : res.status === 'unavailable' ? 503 : 500;
  await DL.log(host, 'pdf', who.uid, res.status === 'ok' ? 'sent' : res.status === 'not_here' ? 'skipped' : 'failed', (channel === 'email' ? 'by email' : 'by WhatsApp (code given)') + (res.status === 'ok' ? '' : ' · ' + res.status));
  return out(code, res);
};
