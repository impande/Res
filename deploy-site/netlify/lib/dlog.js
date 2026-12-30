'use strict';
/*
 * dlog.js — the delivery log behind the support desk's "Users & deliveries" tab:
 * for every person and every service, what we tried to deliver each day and what happened.
 *
 * Stored (<P> = "tr" on resume4u.help, "tru" anywhere else — UAT, previews and tests never
 * mix into the live numbers; everything is kept 120 days):
 *   <P>:dl:<svc>:<id>   hash  "<day>|<ms>|<status>" → detail text      one field per event (no lost updates
 *                                                                        when two receipts land together)
 *   <P>:dl:who          zset  "<svc>|<id>" → last event (ms)           who has a log
 *   <P>:dl:day:<day>    hash  "<svc>|<status>" → count                 the summary, per day
 *
 * Services (svc) and their id:
 *   alerts  WhatsApp number   the 9 AM job alert: sent, delivered, read, failed, emailed, no_new, paused,
 *                             credited (a pass day added because nothing reached them, lib/alertreport.js) …
 *   wa      WhatsApp number   other WhatsApp messages (bot replies): only failures are logged per person
 *   email   email address     emails we send (welcome, reminders, receipts, job lists by email …)
 *   pdf     account uid       "send my PDF" by email / WhatsApp
 *   pay     account uid       payments, auto-renewals, failed payments
 *   tool    account uid       cover letter, LinkedIn rewrite, ATS check, mock interview …
 * No message text, resume content or keys are stored; detail is a short reason ("131049 …", "7 jobs").
 */
const DAY_MS = 86400000, KEEP = 120;
const PROD = new Set(['resume4u.help', 'www.resume4u.help']);

/* how each status counts in the reports: ok = delivered / worked, fail = didn't, info = nothing to send */
const KIND = {
  read: 'ok', delivered: 'ok', sent: 'ok', emailed: 'ok', paid: 'ok', renewed: 'ok', done: 'ok', started: 'ok',
  failed: 'fail', error: 'fail', not_emailed: 'fail', declined: 'fail', renew_failed: 'fail', bounced: 'fail',
  no_new: 'info', no_listings: 'info', credited: 'info', paused: 'info', skipped: 'info', ended: 'info', cancelled: 'info', limit: 'info'
};
const SVCS = ['alerts', 'wa', 'email', 'pdf', 'pay', 'tool'];

function prefix(host) { return PROD.has(String(host || '').toLowerCase().split(':')[0]) ? 'tr' : 'tru'; }
function istDay(ms) { return new Date((ms || Date.now()) + 5.5 * 3600 * 1000).toISOString().slice(0, 10); }
function clean(s, n) { return String(s == null ? '' : s).replace(/[\r\n|]+/g, ' ').slice(0, n || 160); }

async function pipeline(cmds) {
  const url = process.env.UPSTASH_REDIS_REST_URL, tok = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !tok || !cmds.length) return [];
  const out = [];
  for (let i = 0; i < cmds.length; i += 800) {
    const part = cmds.slice(i, i + 800);
    try {
      const r = await fetch(url.replace(/\/$/, '') + '/pipeline', {
        method: 'POST', headers: { Authorization: 'Bearer ' + tok, 'content-type': 'application/json' }, body: JSON.stringify(part)
      });
      const j = await r.json().catch(() => []);
      (Array.isArray(j) ? j : []).forEach((x) => out.push(x && x.result));
      for (let k = (Array.isArray(j) ? j.length : 0); k < part.length; k++) out.push(null);
    } catch (e) { console.error('[dlog] redis failed', e && e.message); part.forEach(() => out.push(null)); }
  }
  return out;
}

/* Collect events, write them in one go: q = dlog.batch(host); q.add(...); await q.flush(). */
function batch(host) {
  const P = prefix(host), cmds = [];
  return {
    add(svc, id, status, detail, at) {
      if (SVCS.indexOf(svc) === -1 || !id || !status) return;
      const t = at || Date.now(), day = istDay(t), k = P + ':dl:' + svc + ':' + clean(id, 200), st = clean(status, 24);
      if (!(svc === 'wa' && KIND[st] !== 'fail')) {
        cmds.push(['HSET', k, day + '|' + t + '|' + st, clean(detail)], ['EXPIRE', k, String(KEEP * 86400)]);
        cmds.push(['ZADD', P + ':dl:who', String(t), svc + '|' + clean(id, 200)]);
      }
      cmds.push(['HINCRBY', P + ':dl:day:' + day, svc + '|' + st, '1'], ['EXPIRE', P + ':dl:day:' + day, String(KEEP * 86400)]);
    },
    async flush() { const c = cmds.splice(0); if (c.length) await pipeline(c); }
  };
}
/* one event, written now (never throws: logging must not break the thing it logs) */
async function log(host, svc, id, status, detail, at) {
  try { const q = batch(host); q.add(svc, id, status, detail, at); await q.flush(); } catch (e) { console.error('[dlog]', e && e.message); }
}

/* the alert run's words for a subscriber → a status */
function alertStatus(text) {
  const s = String(text || '');
  if (/^already sent today|^not subscribed/.test(s)) return '';
  if (/FAILED|^error/.test(s)) return 'failed';
  if (/^sent /.test(s) || /→ sent template/.test(s)) return 'sent';
  if (/^no new jobs/.test(s)) return 'no_new';
  if (/^no listings/.test(s)) return 'no_listings';
  if (/^paused/.test(s)) return 'paused';
  if (/^removed/.test(s)) return 'ended';
  if (/^skipped/.test(s)) return 'skipped';
  return 'skipped';
}

module.exports = { batch, log, pipeline, prefix, istDay, alertStatus, KIND, SVCS, DAY_MS, KEEP };
