'use strict';
/*
 * job-list.js — the "See all jobs" page linked from the daily WhatsApp job alert.
 *   https://resume4u.help/j/<token>   (rewritten here by netlify.toml)
 * job-alerts.js saves each subscriber's list of the day at jl:<token> (8 days). The token is
 * random and per subscriber, so the link shows nothing about the phone number behind it.
 */
const BOT = process.env.WA_BOT_NUMBER || '919309014196';
const SITE = 'https://resume4u.help';

async function redisGet(key) {
  const url = process.env.UPSTASH_REDIS_REST_URL, tok = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !tok) return null;
  try {
    const r = await fetch(url.replace(/\/$/, '') + '/get/' + encodeURIComponent(key), { headers: { Authorization: 'Bearer ' + tok } });
    return (await r.json().catch(() => ({}))).result;
  } catch (e) { console.error('[job-list] redis failed', e && e.message); return null; }
}
async function redisExpire(key, secs) {
  const url = process.env.UPSTASH_REDIS_REST_URL, tok = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !tok) return 0;
  try {
    const r = await fetch(url.replace(/\/$/, '') + '/expire/' + encodeURIComponent(key) + '/' + secs, { headers: { Authorization: 'Bearer ' + tok } });
    return Number((await r.json().catch(() => ({}))).result) || 0;
  } catch (e) { console.error('[job-list] redis failed', e && e.message); return 0; }
}
const RENEW = 60 * 60 * 24 * 120;
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeUrl = (u) => (/^https?:\/\//i.test(String(u || '')) ? String(u) : '#');
const age = (h) => (h == null ? '' : h < 24 ? 'Posted today' : h < 48 ? 'Posted yesterday' : 'Posted ' + Math.round(h / 24) + ' days ago');
const wa = (text) => 'https://wa.me/' + BOT + '?text=' + encodeURIComponent(text);

function tokenOf(event) {
  const q = (event && event.queryStringParameters) || {};
  if (q.t) return String(q.t);
  const p = String((event && (event.path || event.rawUrl)) || '').split('?')[0];
  return p.split('/').filter(Boolean).pop() || '';
}

function page(title, inner) {
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<meta name="robots" content="noindex,nofollow"><title>' + esc(title) + '</title>'
    + '<link rel="icon" href="/favicon-192.png"><style>'
    + ':root{--bg:#f7f4ef;--card:#fff;--ink:#1c1917;--mute:#6b625a;--line:#ebe5dc;--acc:#ea580c;--accInk:#fff;--chip:#fff3ea;--chipInk:#9a3412}'
    + '@media (prefers-color-scheme:dark){:root{--bg:#141210;--card:#1f1c19;--ink:#f3efe9;--mute:#a59c92;--line:#332e29;--acc:#f97316;--accInk:#1a0d04;--chip:#3a2414;--chipInk:#fdba74}}'
    + '*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}'
    + '.w{max-width:640px;margin:0 auto;padding:20px 16px 48px}.top{display:flex;align-items:center;gap:10px;margin-bottom:18px;text-decoration:none;color:var(--ink);font-weight:800}'
    + '.top img{width:32px;height:32px;border-radius:8px}h1{font-size:24px;line-height:1.25;margin:0 0 4px;text-wrap:balance}.sub{color:var(--mute);margin:0 0 18px;font-size:14px}'
    + '.job{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:16px;margin-bottom:12px}.job h2{font-size:17px;margin:0 0 2px}'
    + '.meta{color:var(--mute);font-size:14px}.chips{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0 0}.chip{background:var(--chip);color:var(--chipInk);border-radius:999px;padding:2px 10px;font-size:13px}'
    + '.row{display:flex;gap:10px;align-items:center;justify-content:space-between;margin-top:12px;flex-wrap:wrap}'
    + '.btn{display:inline-block;background:var(--acc);color:var(--accInk);text-decoration:none;font-weight:700;padding:10px 18px;border-radius:10px}.btn:focus-visible,a:focus-visible{outline:3px solid var(--acc);outline-offset:2px}'
    + '.ghost{background:transparent;color:var(--acc);border:1px solid var(--acc)}.more a{color:var(--acc)}.box{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:16px;margin-top:20px}'
    + '.foot{color:var(--mute);font-size:13px;margin-top:22px}.foot a{color:var(--mute)}'
    + '</style></head><body><main class="w"><a class="top" href="' + SITE + '/"><img src="/favicon-192.png" alt="">Resume4U</a>' + inner + '</main></body></html>';
}

function render(d) {
  const where = d.city ? ' in ' + d.city : '';
  const when = d.at ? new Date(d.at).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' }) : '';
  const jobs = Array.isArray(d.jobs) ? d.jobs : [];
  let h = '<h1>' + (jobs.length ? jobs.length + ' fresh ' + esc(d.role || '') + ' job' + (jobs.length === 1 ? '' : 's') + esc(where) : 'Fresh ' + esc(d.role || '') + ' jobs' + esc(where)) + '</h1>'
    + '<p class="sub">' + (d.name ? 'For ' + esc(d.name) + ' · ' : '') + (when ? 'Your job alert for ' + esc(when) : 'Your daily job alert') + '</p>';
  jobs.forEach((j) => {
    h += '<article class="job"><h2>' + esc(j.title) + '</h2><div class="meta">' + esc([j.company, j.location].filter(Boolean).join(' · ')) + (j.ageH != null ? ' · ' + esc(age(j.ageH)) : '') + '</div>'
      + (j.matched && j.matched.length ? '<div class="chips">' + j.matched.slice(0, 6).map((m) => '<span class="chip">✓ ' + esc(m) + '</span>').join('') + '</div>' : '')
      + (safeUrl(j.url) !== '#' ? '<div class="row"><a class="btn" href="' + esc(safeUrl(j.url)) + '" target="_blank" rel="noopener nofollow">Apply</a></div>' : '') + '</article>';
  });
  const links = Array.isArray(d.links) ? d.links : [];
  if (links.length) h += '<div class="box more"><strong>' + (jobs.length ? 'More jobs posted in the last 24 hours' : 'Jobs posted in the last 24 hours') + '</strong><ul>'
    + links.slice(0, 4).map((l) => '<li><a href="' + esc(safeUrl(l[1])) + '" target="_blank" rel="noopener nofollow">' + esc(l[0]) + '</a></li>').join('') + '</ul></div>';
  h += '<div class="box"><strong>Make your resume fit these jobs</strong><p class="sub" style="margin:4px 0 12px">Check your ATS score and fix what recruiters’ software looks for.</p>'
    + '<a class="btn" href="' + SITE + '/?utm_source=whatsapp&amp;utm_medium=job_alert&amp;utm_campaign=job_list">Open my resume</a></div>'
    + '<p class="foot">' + (d.until ? 'Your daily alerts are on until ' + esc(new Date(d.until).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' })) + ' — opening this page or messaging us keeps them going. ' : 'New jobs arrive every morning on WhatsApp. ')
      + '<a href="' + esc(wa('jobs')) + '">Search another role</a> · <a href="' + esc(wa('stop alerts')) + '">Stop alerts</a></p>';
  return page((jobs.length ? jobs.length + ' fresh jobs' : 'Fresh jobs') + ' · Resume4U', h);
}

exports.handler = async function (event) {
  const t = tokenOf(event);
  const H = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' };
  let d = null;
  if (/^[A-Za-z0-9_-]{8,40}$/.test(t)) { try { d = JSON.parse((await redisGet('jl:' + t)) || 'null'); } catch (e) {} }
  if (!d) {
    return { statusCode: 404, headers: H, body: page('Job list expired · Resume4U',
      '<h1>This job list has expired</h1><p class="sub">Lists stay up for a week. Send <b>jobs</b> to us on WhatsApp for today’s list.</p>'
      + '<a class="btn" href="' + esc(wa('jobs')) + '">Get today’s jobs on WhatsApp</a>') };
  }
  // they opened their list: keep the alert on for another 120 days (no-op if they've stopped it)
  if (d.p && /^\d{8,15}$/.test(String(d.p))) {
    const renewed = await redisExpire('jobalert:' + d.p, RENEW);
    d.until = renewed ? Date.now() + RENEW * 1000 : 0;
  } else d.until = 0;
  return { statusCode: 200, headers: H, body: render(d) };
};

exports.handler = require('../lib/usage.js').wrap('job-list', exports.handler);
