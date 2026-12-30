'use strict';
/*
 * mail.js — emails to signed-in users, sent through Resend (https://resend.com).
 *
 *   welcome   once, right after a NEW account's first sign-in
 *   remind1   signed in, left without paying: ~2 hours after they were last active
 *   remind2   still not back: ~3 days after, the last reminder for that visit
 *   payfail   opened checkout, no payment captured 30 minutes later
 *   comeback  any signed-in user (paid or not) who hasn't been back for 15 days — once per absence
 *   news      one-time announcement to every existing account (what's new + one-tap rating), sent by
 *             mail-broadcast in small batches through the scheduler, under the daily cap
 *
 * Only people who signed in with Google get mail; the address comes from the verified
 * sign-in, never from what is typed into the resume. Every email has a one-click
 * unsubscribe (List-Unsubscribe header + link), which stops all of them.
 *
 * Netlify environment variables:
 *   RESEND_API_KEY   required to send. Without it everything runs but nothing is sent (logged as "dry").
 *   MAIL_FROM        optional, default "Resume4U <hello@resume4u.help>" (domain must be verified in Resend)
 *   MAIL_TEST_TO     optional, comma-separated addresses that may get mail from UAT / deploy previews.
 *                    Off resume4u.help nobody else is ever emailed.
 *   MAIL_DAILY_CAP   optional, default 90 (Resend's free plan allows 100 a day)
 *   MAIL_ENABLED     optional, "0" stops all sending
 *   MAIL_SECRET      optional, signs unsubscribe links (falls back to the Redis token)
 *
 * Redis (Upstash, already used by the site):
 *   r4u:m:u:<uid>        JSON record {e,n,seen,step,pct,co,paid,w,r1,r2,pf,cb,rl}  60 days
 *   r4u:m:active         sorted set uid → last seen (ms); the scheduler walks it
 *   r4u:m:unsub:<email>  "1" — never email this address again
 *   r4u:m:day:<date>     emails sent that day (IST), for the daily cap
 */
const crypto = require('crypto');

const SITE = 'https://resume4u.help';
const PROD_HOSTS = ['resume4u.help', 'www.resume4u.help'];
const FB_KEY = process.env.WEB_FIREBASE_API_KEY || 'AIzaSyDUgpJQ8PbQgwqj1EUAe9Va4iG8BnNQm10';
const REC_TTL = 60 * 86400;
const H = 3600e3, D = 24 * H;

const RULES = {
  remind1After: 2 * H,      // idle this long → first reminder
  remind2After: 3 * D,      // idle this long → last reminder
  remind1Gap: 7 * D,        // at most one first-reminder a week, however often they come and go
  payfailAfter: 30 * 60e3,  // checkout opened, nothing captured after this long
  payfailMax: 2 * D,        // too old to mention
  comebackAfter: 15 * D,    // not back for this long → "we haven't seen you" email
  comebackGap: 30 * D,      // at most one of those a month
  activeWindow: 35 * D,     // the scheduler forgets people idle longer than this
};

/* ── Redis (Upstash REST) ── */
async function redis(cmd) {
  const url = process.env.UPSTASH_REDIS_REST_URL, tok = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !tok) return null;
  try {
    const r = await fetch(url, { method: 'POST', headers: { Authorization: 'Bearer ' + tok, 'content-type': 'application/json' }, body: JSON.stringify(cmd) });
    if (!r.ok) return null;
    return (await r.json()).result;
  } catch (e) { console.error('[mail] redis', e && e.message); return null; }
}
const recKey = (uid) => 'r4u:m:u:' + uid;
async function getRec(uid) { const s = await redis(['GET', recKey(uid)]); try { return s ? JSON.parse(s) : null; } catch (e) { return null; } }
async function putRec(uid, rec) { return redis(['SET', recKey(uid), JSON.stringify(rec), 'EX', String(REC_TTL)]); }
const normEmail = (e) => String(e || '').trim().toLowerCase();
async function isUnsub(email) { return !!(await redis(['GET', 'r4u:m:unsub:' + normEmail(email)])); }
async function setUnsub(email) { return redis(['SET', 'r4u:m:unsub:' + normEmail(email), '1']); }

/* ── who is signed in: check the Firebase ID token with Google ── */
async function verifyUser(idToken) {
  if (!idToken || typeof idToken !== 'string' || idToken.length > 4096) return null;
  try {
    const r = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + FB_KEY, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ idToken }),
    });
    const j = await r.json().catch(() => ({}));
    const u = j && j.users && j.users[0];
    if (!u || !u.localId || !u.email) return null;
    return { uid: u.localId, email: normEmail(u.email), verified: !!u.emailVerified, name: String(u.displayName || ''), created: +u.createdAt || 0 };
  } catch (e) { console.error('[mail] verify', e && e.message); return null; }
}

/* ── where mail may go ── */
function hostOf(event) {
  const h = (event && event.headers) || {};
  let host = String(h.host || h.Host || '').toLowerCase().split(':')[0];
  if (!host) { try { host = new URL(process.env.URL || '').hostname; } catch (e) {} }
  return host;
}
const isProdHost = (host) => PROD_HOSTS.indexOf(host) >= 0;
function testList() { return String(process.env.MAIL_TEST_TO || '').split(',').map(normEmail).filter(Boolean); }
function mayEmail(email, host) {
  if (process.env.MAIL_ENABLED === '0') return false;
  if (isProdHost(host)) return true;
  return testList().indexOf(normEmail(email)) >= 0;   // UAT / previews: only the owner's test addresses
}

/* ── unsubscribe links ── */
function secret() { return process.env.MAIL_SECRET || process.env.UPSTASH_REDIS_REST_TOKEN || 'r4u-mail-dev'; }
const b64u = (s) => Buffer.from(s, 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (s) => { try { return Buffer.from(String(s).replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'); } catch (e) { return ''; } };
function unsubSig(email) { return crypto.createHmac('sha256', secret()).update('unsub|' + normEmail(email)).digest('hex').slice(0, 24); }
function unsubUrl(email) { return SITE + '/.netlify/functions/mail-unsub?e=' + b64u(normEmail(email)) + '&t=' + unsubSig(email); }
function checkUnsub(e64, t) {
  const email = normEmail(unb64u(e64));
  if (!email || !/@/.test(email) || typeof t !== 'string') return null;
  const a = Buffer.from(unsubSig(email)), b = Buffer.from(t);
  return a.length === b.length && crypto.timingSafeEqual(a, b) ? email : null;
}

/* ── the emails ── */
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function firstName(rec) {
  const n = String(rec.n || '').trim().split(/\s+/)[0] || '';
  return /^[\p{L}][\p{L}'.-]{0,30}$/u.test(n) ? n.charAt(0).toUpperCase() + n.slice(1) : '';
}
const link = (camp) => SITE + '/?utm_source=email&utm_medium=email&utm_campaign=' + camp;

function layout(o) {
  /* table layout + inline styles: the only thing every inbox (Gmail, Outlook, Apple Mail) renders the same */
  const btn = '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:26px 0 8px"><tr><td style="border-radius:10px;background:#ea580c">'
    + '<a href="' + esc(o.href) + '" style="display:inline-block;padding:13px 26px;font:700 15px/1.2 -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#ffffff;text-decoration:none;border-radius:10px">' + esc(o.cta) + '</a></td></tr></table>';
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><title>' + esc(o.subject) + '</title></head>'
    + '<body style="margin:0;padding:0;background:#f6f2ec">'
    + '<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">' + esc(o.pre) + '&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;</div>'
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f6f2ec"><tr><td align="center" style="padding:28px 14px">'
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px">'
    + '<tr><td style="padding:0 6px 16px"><a href="' + SITE + '" style="text-decoration:none"><img src="' + SITE + '/favicon-192.png" width="32" height="32" alt="" style="vertical-align:middle;border:0;border-radius:8px"> '
    + '<span style="vertical-align:middle;font:800 17px/1 -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1c1917;letter-spacing:-.01em">Resume4U</span></a></td></tr>'
    + '<tr><td style="background:#ffffff;border-radius:16px;border:1px solid #ece4d9;padding:30px 28px 26px;font:400 15px/1.6 -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#44403c">'
    + '<h1 style="margin:0 0 14px;font:800 22px/1.3 -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1c1917;letter-spacing:-.01em">' + esc(o.title) + '</h1>'
    + o.body + btn + (o.after || '')
    + '</td></tr>'
    + '<tr><td style="padding:18px 8px 0;font:400 12px/1.6 -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#8a817a">'
    + 'You got this email because you signed in to <a href="' + SITE + '" style="color:#8a817a">resume4u.help</a> with this Google account. '
    + '<b style="color:#78716c">Please don\u2019t reply to this email \u2014 replies aren\u2019t received.</b> For help, write to <a href="mailto:contact@resume4u.help" style="color:#8a817a">contact@resume4u.help</a> or message us on <a href="https://wa.me/919309014196" style="color:#8a817a">WhatsApp</a>.<br>'
    + '<a href="' + esc(o.unsub) + '" style="color:#8a817a">Unsubscribe</a> from Resume4U emails.'
    + '</td></tr></table></td></tr></table></body></html>';
}
const P = (s) => '<p style="margin:0 0 12px">' + s + '</p>';
function bar(pct) {
  const p = Math.max(4, Math.min(100, Math.round(pct || 0)));
  return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 16px"><tr>'
    + '<td style="font:700 12px/1 -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#9a3412;padding:0 0 7px">' + p + '% done</td></tr><tr><td>'
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f3ece3;border-radius:99px"><tr>'
    + '<td width="' + p + '%" style="background:#f59e0b;border-radius:99px;height:8px;font-size:0;line-height:0">&nbsp;</td>'
    + (p < 100 ? '<td style="font-size:0;line-height:0;height:8px">&nbsp;</td>' : '') + '</tr></table></td></tr></table>';
}

function build(type, rec) {
  const fn = firstName(rec), hi = fn ? 'Hi ' + esc(fn) + ',' : 'Hi,';
  const pct = Math.round(rec.pct || 0), step = esc(rec.step || 'your details');
  const unsub = unsubUrl(rec.e);
  let o;
  if (type === 'welcome') {
    o = {
      subject: fn ? 'Welcome to Resume4U, ' + fn : 'Welcome to Resume4U',
      pre: 'Your resume now saves to your account, on every device.',
      title: 'Your resume is saved to your account',
      body: P(hi) + P('Thanks for signing in. Everything you add now saves to your Google account, so you can pick it up on any phone or laptop.')
        + P('While you build, you can:')
        + '<ul style="margin:0 0 4px;padding-left:20px"><li style="margin:0 0 6px">switch between 100+ ATS-friendly templates without retyping anything</li>'
        + '<li style="margin:0 0 6px">let AI write your summary and bullet points</li>'
        + '<li style="margin:0 0 6px">check your ATS score before you apply</li></ul>',
      cta: 'Continue my resume', href: link('welcome'),
    };
  } else if (type === 'remind1') {
    const ready = pct >= 90;
    o = {
      subject: ready ? (fn ? fn + ', your resume is ready to download' : 'Your resume is ready to download')
        : pct < 10 ? (fn ? fn + ', your resume is waiting for you' : 'Your resume is waiting for you')
        : (fn ? fn + ', your resume is ' + pct + '% done' : 'Your resume is ' + pct + '% done'),
      pre: 'Everything you typed is saved. Pick up where you left off.',
      title: ready ? 'Your resume is ready' : 'Pick up where you left off',
      body: P(hi) + (ready
        ? P('Your resume looks complete. Open it to check it one last time and download it as a PDF.')
        : P('You stopped at <b>' + step + '</b>. Everything you typed is saved, so you can carry on from there.') + (pct >= 10 ? bar(pct) : '')),
      cta: ready ? 'Download my resume' : 'Finish my resume', href: link('remind1'),
    };
  } else if (type === 'remind2') {
    o = {
      subject: fn ? 'Still applying for jobs, ' + fn + '?' : 'Still applying for jobs?',
      pre: 'Your resume is saved exactly where you left it.',
      title: 'Your resume is still waiting for you',
      body: P(hi) + P('Your resume is saved exactly where you left it' + (pct ? ', <b>' + pct + '% done</b>' : '') + '. Finish it today and you can start applying tonight.')
        + (pct >= 10 ? bar(pct) : ''),
      cta: 'Open my resume', href: link('remind2'),
      after: '<p style="margin:14px 0 0;font-size:13px;color:#8a817a">This is the last reminder we\u2019ll send about it.</p>',
    };
  } else if (type === 'payfail') {
    o = {
      subject: 'Your payment didn\u2019t go through',
      pre: 'Your resume is saved. You can try again in a few seconds.',
      title: 'Your payment didn\u2019t go through',
      body: P(hi) + P('Your payment for the resume download didn\u2019t complete. Nothing is lost \u2014 your resume is saved, and you can try again in a few seconds.')
        + '<div style="margin:16px 0 0;padding:12px 14px;background:#fff7ed;border:1px solid #fde3c4;border-radius:10px;font-size:14px;color:#7c2d12"><b>If money was deducted</b>, please don\u2019t pay again. Write to <a href="mailto:contact@resume4u.help" style="color:#7c2d12">contact@resume4u.help</a> or message us on WhatsApp with your payment ID and we\u2019ll unlock your download.</div>',
      cta: 'Try again', href: link('payfail'),
    };
  } else if (type === 'comeback') {
    o = rec.paid ? {
      subject: fn ? 'Time to refresh your resume, ' + fn + '?' : 'Time to refresh your resume?',
      pre: 'A new skill, project or result? Add it in a minute.',
      title: 'Keep your resume up to date',
      body: P(hi) + P('It\u2019s been a couple of weeks since you made your resume. If you\u2019ve picked up a new skill, finished a project or hit a result since then, add it now while it\u2019s fresh.')
        + P('Applying for a specific role? Tailor your resume to the job and check its ATS score before you send it.'),
      cta: 'Update my resume', href: link('comeback'),
    } : {
      subject: fn ? 'It\u2019s been a while, ' + fn : 'It\u2019s been a while',
      pre: 'Your resume is still saved in your account.',
      title: 'Your resume is still saved',
      body: P(hi) + P('We haven\u2019t seen you in a couple of weeks. Everything you added is still in your account' + (pct ? ' \u2014 <b>' + pct + '% done</b>' : '') + ', so you can finish it in a few minutes whenever you\u2019re ready.')
        + (pct >= 10 ? bar(pct) : ''),
      cta: 'Open my resume', href: link('comeback'),
    };
  } else if (type === 'news') {
    const star = (n) => '<td align="center" style="padding:0 3px"><a href="' + SITE + '/rate/?stars=' + n + '&amp;src=email&amp;utm_source=email&amp;utm_medium=email&amp;utm_campaign=news_rate" title="' + n + ' star' + (n > 1 ? 's' : '') + '" style="display:inline-block;font:400 34px/1 Arial,Helvetica,sans-serif;color:#f59e0b;text-decoration:none">&#9733;</a></td>';
    const li = (b, t) => '<li style="margin:0 0 10px"><b style="color:#1c1917">' + b + '</b> \u2014 ' + t + '</li>';
    o = {
      subject: fn ? fn + ', here\u2019s what\u2019s new at Resume4U' : 'What\u2019s new at Resume4U',
      pre: 'A simpler builder, a real ATS score, and help on WhatsApp.',
      title: 'What\u2019s new at Resume4U',
      body: P(hi) + P('Thanks for building your resume with us. Here\u2019s what we\u2019ve added:')
        + '<ul style="margin:0 0 4px;padding-left:20px">'
        + li('A simpler builder', 'four steps: About you, Experience, Details, Download. Your saved resume opens where you left it.')
        + li('A real ATS score', 'see how your resume scores and exactly what to fix.')
        + li('100+ ATS-friendly templates', 'switch any time without retyping.')
        + li('Help on WhatsApp', 'job alerts and mock-interview practice.')
        + '</ul>',
      cta: 'Open my resume', href: link('news'),
      after: '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:26px 0 0;border-top:1px solid #f0e9df"><tr><td align="center" style="padding:22px 0 0">'
        + '<p style="margin:0 0 4px;font:700 16px/1.4 -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1c1917">How are we doing?</p>'
        + '<p style="margin:0 0 10px;font-size:14px;color:#78716c">Tap a star \u2014 it takes two seconds.</p>'
        + '<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>' + [1, 2, 3, 4, 5].map(star).join('') + '</tr></table>'
        + '<p style="margin:6px 0 0;font-size:12px;color:#a8a29e">1 = poor \u00b7 5 = great</p></td></tr></table>',
    };
  } else if (type === 'jobs') {
    /* the morning job alert, by email, when WhatsApp didn't deliver it */
    const role = esc(rec.role || 'your role'), city = rec.city ? ' in ' + esc(rec.city) : '';
    const jobs = (rec.jobs || []).slice(0, 10), WA = 'https://wa.me/919309014196?text=' + encodeURIComponent('Hi');
    const row = (j) => '<tr><td style="padding:10px 0;border-top:1px solid #f0e9df">'
      + '<a href="' + esc(j.url) + '" style="font:700 15px/1.4 -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#9a3412;text-decoration:none">' + esc(j.title) + '</a>'
      + '<div style="font-size:13px;color:#78716c">' + esc([j.company, j.location].filter(Boolean).join(' \u00b7 ')) + '</div>'
      + (j.why ? '<div style="font-size:13px;color:#44403c;margin-top:2px">' + esc(j.why) + '</div>' : '') + '</td></tr>';
    o = {
      subject: (jobs.length ? jobs.length + ' new ' : 'New ') + (rec.role ? rec.role + ' ' : '') + (jobs.length === 1 ? 'job' : 'jobs') + (rec.city ? ' in ' + rec.city : '') + ' for you today',
      pre: 'Your daily job alert \u2014 WhatsApp didn\u2019t deliver it today, so here it is by email.',
      title: 'Today\u2019s ' + role + ' jobs' + city,
      body: P(hi) + P('WhatsApp held back this morning\u2019s job alert, so here it is by email.')
        + (jobs.length ? '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 8px">' + jobs.map(row).join('') + '</table>' : '')
        + '<div style="margin:16px 0 0;padding:12px 14px;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:10px;font-size:14px;color:#14532d">'
        + '<b>Get them on WhatsApp again:</b> send us a quick <a href="' + WA + '" style="color:#15803d">\u201cHi\u201d on WhatsApp</a>. WhatsApp holds back alerts from businesses you haven\u2019t chatted with \u2014 one message fixes it.</div>',
      cta: 'See all of today\u2019s jobs', href: rec.page || link('jobs'),
    };
  } else if (type === 'alertsoff') {
    /* the daily job alerts stopped (free days used, or the pass ended) */
    const role = esc(rec.role || 'job');
    o = {
      subject: 'Your daily ' + (rec.role || 'job') + ' alerts have stopped',
      pre: rec.pass ? 'Your Job Hunt Pass ended. Renew it to get them again.' : 'Your free days are used. A Job Hunt Pass brings them back.',
      title: 'Your daily ' + role + ' alerts have stopped',
      body: P(hi) + P(rec.pass ? 'Your Job Hunt Pass has ended, so the morning WhatsApp job alerts stopped.' : 'Your 15 free days of daily job alerts are used, so the morning WhatsApp messages stopped.')
        + P('Your role and city are saved \u2014 get a Job Hunt Pass (from \u20b949) and they start again the next morning.'),
      cta: 'Restart my job alerts', href: SITE + '/?pass=alerts&utm_source=email&utm_medium=email&utm_campaign=alertsoff',
    };
  } else if (type === 'alertcredit') {
    /* this morning's alert reached them neither on WhatsApp nor by email: a day was added to the pass */
    const WA2 = 'https://wa.me/919309014196?text=' + encodeURIComponent('Hi');
    const till = new Date(rec.until || Date.now()).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' });
    o = {
      subject: 'We added a day to your Job Hunt Pass',
      pre: 'This morning\u2019s job alert didn\u2019t reach you, so your pass now runs till ' + till + '.',
      title: 'We added a day to your Job Hunt Pass',
      body: P(hi) + P('This morning\u2019s ' + esc(rec.role || 'job') + ' alert didn\u2019t reach you \u2014 WhatsApp didn\u2019t deliver it, and we couldn\u2019t email it either.')
        + P('That\u2019s not what you paid for, so we\u2019ve added <b>1 extra day</b> to your Job Hunt Pass. It now runs till <b>' + esc(till) + '</b>.')
        + '<div style="margin:16px 0 0;padding:12px 14px;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:10px;font-size:14px;color:#14532d">'
        + '<b>Help tomorrow\u2019s alert get through:</b> send us a quick <a href="' + WA2 + '" style="color:#15803d">\u201cHi\u201d on WhatsApp</a>. WhatsApp holds back messages from businesses you haven\u2019t chatted with recently.</div>',
      cta: 'Say Hi on WhatsApp', href: WA2,
    };
  } else return null;
  o.unsub = unsub;
  const text = (o.title + '\n\n' + o.body + '\n\n' + o.cta + ': ' + o.href + (o.after ? '\n\n' + o.after : '')
    + '\n\n--\nPlease don\u2019t reply to this email \u2014 replies aren\u2019t received. For help, write to contact@resume4u.help or message us on WhatsApp: https://wa.me/919309014196\nYou got this email because you signed in to resume4u.help with this Google account.\nUnsubscribe: ' + unsub)
    .replace(/<li[^>]*>/g, '\u2022 ').replace(/<\/(p|li|div|ul)>/g, '\n').replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  return { subject: o.subject, html: layout(o), text, unsub };
}

/* ── send one email ── */
const istDay = () => new Date(Date.now() + 5.5 * H).toISOString().slice(0, 10);
async function send(type, rec, host) {
  const r = await sendNow(type, rec, host);
  // delivery log (support desk → Users & deliveries); a UAT/test address is never logged as live
  if (rec && rec.e && r.why !== 'not-allowed-here') {
    try { await require('./dlog.js').log(host, 'email', normEmail(rec.e), r.ok ? 'sent' : (r.why === 'unsubscribed' || r.why === 'daily-cap' || r.why === 'dry' ? 'skipped' : 'failed'), type + (r.ok ? '' : ' · ' + r.why)); } catch (e) {}
  }
  return r;
}
async function sendNow(type, rec, host) {
  if (!rec || !rec.e) return { ok: false, why: 'no-address' };
  if (!mayEmail(rec.e, host)) return { ok: false, why: 'not-allowed-here' };
  if (await isUnsub(rec.e)) return { ok: false, why: 'unsubscribed' };
  const m = build(type, rec);
  if (!m) return { ok: false, why: 'bad-type' };
  const key = process.env.RESEND_API_KEY;
  if (!key) { console.log('[mail] dry (no RESEND_API_KEY):', type); return { ok: false, why: 'dry', dry: true }; }
  const dayKey = 'r4u:m:day:' + istDay(), cap = +process.env.MAIL_DAILY_CAP || 90;
  const n = +(await redis(['INCR', dayKey])) || 0;
  if (n === 1) await redis(['EXPIRE', dayKey, String(3 * 86400)]);
  if (n > cap) { console.warn('[mail] daily cap reached', cap); return { ok: false, why: 'daily-cap' }; }
  const from = process.env.MAIL_FROM || 'Resume4U <hello@resume4u.help>';
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + key, 'content-type': 'application/json', 'Idempotency-Key': type + '-' + crypto.createHash('sha256').update(rec.e + '|' + type + '|' + (rec.seen || '') + '|' + (rec.co || '')).digest('hex').slice(0, 32) },
      body: JSON.stringify({
        from, to: [rec.e], subject: m.subject, html: m.html, text: m.text,
        headers: { 'List-Unsubscribe': '<' + m.unsub + '>', 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
        tags: [{ name: 'type', value: type }],
      }),
    });
    if (!r.ok) { const t = await r.text().catch(() => ''); console.error('[mail] resend', r.status, t.slice(0, 300)); let msg = ''; try { msg = String(JSON.parse(t).message || ''); } catch (e) {} return { ok: false, why: 'resend-' + r.status, detail: msg.slice(0, 200) }; }
    const j = await r.json().catch(() => ({}));
    return { ok: true, id: j.id };
  } catch (e) { console.error('[mail] send', e && e.message); return { ok: false, why: 'network' }; }
}

/* ── the scheduler's decision for one person ── */
function due(rec, now, paidFlag) {
  if (!rec || !rec.e) return { drop: true };
  if (rec.co && rec.co > (rec.paid || 0) && !paidFlag && rec.pf !== rec.co) {
    const age = now - rec.co;
    if (age >= RULES.payfailAfter && age < RULES.payfailMax) return { type: 'payfail' };
  }
  const idle = now - (rec.seen || 0);
  if (idle >= RULES.activeWindow) return { drop: true };
  if ((rec.cb || 0) > (rec.seen || 0)) return { drop: true };      // 15-day email sent for this absence: done until they return
  if (idle >= RULES.comebackAfter && now - (rec.cb || 0) >= RULES.comebackGap && now - (rec.rl || 0) >= 2 * D) return { type: 'comeback' };
  if (rec.paid || paidFlag) return {};                             // paid: no reminders, only the 15-day email
  const r1ThisVisit = (rec.r1 || 0) > (rec.seen || 0);
  if (!r1ThisVisit && idle >= RULES.remind1After && idle < RULES.remind2After && now - (rec.r1 || 0) >= RULES.remind1Gap) return { type: 'remind1' };
  if (r1ThisVisit && idle >= RULES.remind2After && idle < RULES.comebackAfter && !((rec.r2 || 0) > (rec.seen || 0))) return { type: 'remind2' };
  return {};
}

/* one pass over everyone who was active recently. shiftMs lets a manual run pretend time has passed. */
async function runJob(host, opts) {
  opts = opts || {};
  const now = Date.now() + (opts.shiftMs || 0);
  const ids = (await redis(['ZRANGEBYSCORE', 'r4u:m:active', String(now - RULES.activeWindow - D), String(now - RULES.payfailAfter), 'LIMIT', '0', String(opts.limit || 150)])) || [];
  const out = { checked: 0, sent: {}, skipped: {} };
  for (const uid of ids) {
    if (opts.uid && uid !== opts.uid) continue;
    const rec = await getRec(uid);
    if (opts.onlyTest && !(rec && testList().indexOf(rec.e) >= 0)) continue;
    out.checked++;
    if (rec && await isUnsub(rec.e)) { await redis(['ZREM', 'r4u:m:active', uid]); continue; }
    const paidFlag = !!(await redis(['GET', 'r4u:paid:uid:' + uid]));
    if (paidFlag && rec && !rec.paid) { rec.paid = now; await putRec(uid, rec); }   // the webhook's flag only lasts a day: keep it
    const d = due(rec, now, paidFlag);
    if (d.drop) { await redis(['ZREM', 'r4u:m:active', uid]); continue; }
    if (!d.type) continue;
    const res = await send(d.type, rec, host);
    if (res.ok) {
      out.sent[d.type] = (out.sent[d.type] || 0) + 1;
      if (d.type === 'payfail') rec.pf = rec.co; else if (d.type === 'remind1') rec.r1 = now; else if (d.type === 'remind2') rec.r2 = now; else rec.cb = now;
      rec.rl = now;
      await putRec(uid, rec);
      if (d.type === 'comeback') await redis(['ZREM', 'r4u:m:active', uid]);
    } else {
      out.skipped[res.why] = (out.skipped[res.why] || 0) + 1;
      if (res.why === 'daily-cap') break;
      if (res.why === 'unsubscribed') await redis(['ZREM', 'r4u:m:active', uid]);
    }
  }
  return out;
}

/* the support desk's token (SUPPORT_ADMIN_TOKEN, else WHATSAPP_VERIFY_TOKEN) */
function adminVar() { return process.env.SUPPORT_ADMIN_TOKEN ? 'SUPPORT_ADMIN_TOKEN' : process.env.WHATSAPP_VERIFY_TOKEN ? 'WHATSAPP_VERIFY_TOKEN' : ''; }
function adminOk(k) {
  const v = adminVar(), want = v ? String(process.env[v]).trim() : '';
  if (!want || typeof k !== 'string') return false;
  const a = crypto.createHash('sha256').update(k.trim()).digest(), b = crypto.createHash('sha256').update(want).digest();
  return crypto.timingSafeEqual(a, b);
}
/* why a key was refused — names the variable it checks, never shows its value */
function adminWhy(k, event) {
  if (adminOk(k)) return '';
  const v = adminVar(), host = hostOf(event), prod = isProdHost(host);
  const ctx = prod ? 'the Production value' : 'the Branch deploys value — this is ' + (host || 'not production');
  const fix = 'In Netlify → Environment variables, open ' + (v || 'SUPPORT_ADMIN_TOKEN') + ' and copy ' + ctx + '.';
  if (!v) return 'forbidden: no admin key is set for this site. Add SUPPORT_ADMIN_TOKEN (any long random text) in Netlify → Environment variables, then trigger a deploy.';
  if (!k || !String(k).trim()) return 'forbidden: the link has no key. Add &key=<your token> to the end of the link. ' + fix;
  if (/PASTE|TOKEN-HERE|<|>/i.test(k)) return 'forbidden: the link still has the placeholder. Replace PASTE-TOKEN-HERE with your token. ' + fix;
  let msg = 'forbidden: the key in the link does not match ' + v + ' (' + ctx + '). ' + fix;
  if (v === 'WHATSAPP_VERIFY_TOKEN') msg += ' (SUPPORT_ADMIN_TOKEN is not set, so the WhatsApp verify token is the one used.)';
  if (v === 'SUPPORT_ADMIN_TOKEN') msg += ' Note: SUPPORT_ADMIN_TOKEN is set, so the WhatsApp verify token no longer works here.';
  msg += ' If the token has # & % + or spaces, write them in the link as %23 %26 %25 %2B %20.';
  return msg;
}

/* ── one-time announcement: a queue the scheduler works through, a few per run ──
 *   r4u:m:bc:cur          JSON {id, type, total, started, state: running|done|stopped}
 *   r4u:m:bc:<id>:q       list of {e, n} still to send
 *   r4u:m:bc:<id>:sent    set of addresses already sent (never twice)
 *   r4u:m:bc:<id>:st      hash sent / skipped:<why>                                      */
const BC = 'r4u:m:bc:';
async function bcCur() { const s = await redis(['GET', BC + 'cur']); try { return s ? JSON.parse(s) : null; } catch (e) { return null; } }
async function bcSave(c) { return redis(['SET', BC + 'cur', JSON.stringify(c), 'EX', String(120 * 86400)]); }
async function bcStatus() {
  const c = await bcCur(); if (!c) return { state: 'none' };
  const left = +(await redis(['LLEN', BC + c.id + ':q'])) || 0;
  const st = (await redis(['HGETALL', BC + c.id + ':st'])) || [];
  const stats = {}; for (let i = 0; i < st.length; i += 2) stats[st[i]] = +st[i + 1];
  return Object.assign({}, c, { left, stats });
}
async function bcStart(type, people) {
  const id = 'b' + Date.now().toString(36);
  const ttl = String(120 * 86400);
  for (let i = 0; i < people.length; i += 100) {
    await redis(['RPUSH', BC + id + ':q'].concat(people.slice(i, i + 100).map((p) => JSON.stringify({ e: p.email, n: p.name }))));
  }
  await redis(['EXPIRE', BC + id + ':q', ttl]);
  const c = { id, type, total: people.length, started: Date.now(), state: 'running' };
  await bcSave(c);
  return c;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/* send the next few; stops at the daily cap, after `max`, or when time runs short (scheduled runs get 30 s) */
async function bcRun(host, max, deadline) {
  const c = await bcCur();
  if (!c || c.state !== 'running') return { state: c ? c.state : 'none' };
  const out = { sent: 0, skipped: 0 };
  const ttl = String(120 * 86400);
  for (let i = 0; i < (max || 20); i++) {
    if (Date.now() > deadline) break;
    const raw = await redis(['LPOP', BC + c.id + ':q']);
    if (!raw) { c.state = 'done'; c.finished = Date.now(); await bcSave(c); break; }
    let p; try { p = JSON.parse(raw); } catch (e) { continue; }
    if (await redis(['SISMEMBER', BC + c.id + ':sent', p.e])) continue;
    const res = await send(c.type, { e: p.e, n: p.n, seen: c.started }, host);
    if (res.ok) {
      out.sent++;
      await redis(['SADD', BC + c.id + ':sent', p.e]); await redis(['EXPIRE', BC + c.id + ':sent', ttl]);
      await redis(['HINCRBY', BC + c.id + ':st', 'sent', '1']);
    } else if (res.why === 'daily-cap' || res.why === 'dry' || /^resend-(429|5)/.test(res.why) || res.why === 'network') {
      await redis(['LPUSH', BC + c.id + ':q', raw]);          // not their fault: put them back, try next run
      out.stopped = res.why; break;
    } else {
      out.skipped++;
      await redis(['HINCRBY', BC + c.id + ':st', 'skipped:' + res.why, '1']);
    }
    await redis(['EXPIRE', BC + c.id + ':st', ttl]);
    await sleep(process.env.MAIL_PAUSE_MS != null ? +process.env.MAIL_PAUSE_MS : 550);                                          // Resend allows 2 requests a second
  }
  return out;
}

module.exports = { adminOk, adminWhy, bcCur, bcSave, bcStatus, bcStart, bcRun, isUnsub, testList, redis, getRec, putRec, verifyUser, hostOf, isProdHost, mayEmail, send, build, due, runJob, RULES, checkUnsub, setUnsub, unsubUrl, normEmail, H, D };
