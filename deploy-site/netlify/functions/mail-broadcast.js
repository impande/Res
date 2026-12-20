'use strict';
/*
 * mail-broadcast — the one-time "what's new + rate us" email to every existing signed-in account.
 *   /.netlify/functions/mail-broadcast?key=<support desk token>&action=…
 *
 *   count     how many accounts would get it (nothing is sent)
 *   preview   the email, in the browser
 *   test      send it now to the MAIL_TEST_TO addresses only
 *   start     queue it for everyone — resume4u.help only, and only with &confirm=<the number count gave>.
 *             The scheduler then sends a batch every 30 minutes, under the daily cap, until done.
 *   status    progress: sent, skipped, left
 *   stop      pause the queue      resume   carry on
 *   run       send the next batch now instead of waiting for the scheduler
 * Never sends twice to an address, skips unsubscribed, unverified and disabled accounts.
 */
const mail = require('../lib/mail.js');
const fb = require('../lib/fbadmin.js');

const TYPE = 'news';
const J = (code, o) => ({ statusCode: code, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }, body: JSON.stringify(o, null, 1) });

async function eligible() {
  const all = await fb.listUsers();
  const seen = new Set(), ok = [];
  for (const u of all) {
    if (!u.email || !u.verified || u.disabled || seen.has(u.email)) continue;
    seen.add(u.email); ok.push(u);
  }
  let unsub = 0;
  const keep = [];
  for (let i = 0; i < ok.length; i += 200) {
    const part = ok.slice(i, i + 200);
    const flags = (await mail.redis(['MGET'].concat(part.map((u) => 'r4u:m:unsub:' + u.email)))) || [];
    part.forEach((u, k) => { if (flags[k]) unsub++; else keep.push(u); });
  }
  return { accounts: all.length, people: keep, unsubscribed: unsub, notVerifiedOrDisabled: all.length - ok.length };
}

exports.handler = async function (event) {
  const q = event.queryStringParameters || {};
  if (!mail.adminOk(q.key || q.token)) return { statusCode: 403, headers: { 'content-type': 'text/plain; charset=utf-8' }, body: 'forbidden: wrong or missing key. Use the same token you use for the support desk.' };
  const action = String(q.action || 'status');
  const host = mail.hostOf(event);
  try {
    if (action === 'preview') {
      const m = mail.build(TYPE, { e: 'you@example.com', n: 'Asha Kulkarni' });
      return { statusCode: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }, body: m.html };
    }
    if (action === 'test') {
      const to = mail.testList();
      if (!to.length) return J(400, { error: 'Set MAIL_TEST_TO in Netlify to your own address first.' });
      const res = {};
      for (const e of to) res[e] = await mail.send(TYPE, { e, n: 'Test', seen: Date.now() }, host);
      return J(200, res);
    }
    if (action === 'count') {
      const r = await eligible();
      return J(200, { willGetIt: r.people.length, signedInAccounts: r.accounts, unsubscribed: r.unsubscribed, skippedNotVerifiedOrDisabled: r.notVerifiedOrDisabled,
        perDay: +process.env.MAIL_DAILY_CAP || 90, next: 'To send: action=start&confirm=' + r.people.length + ' on resume4u.help' });
    }
    if (action === 'start') {
      if (!mail.isProdHost(host)) return J(400, { error: 'Start it on https://resume4u.help — on UAT use action=test.' });
      const cur = await mail.bcCur();
      if (cur && (cur.state === 'running' || cur.state === 'stopped')) return J(409, { error: 'An announcement is already ' + cur.state + '. Use action=status.' });
      if (cur && cur.state === 'done' && cur.type === TYPE && q.again !== '1') return J(409, { error: 'This announcement was already sent (' + new Date(cur.finished || cur.started).toISOString().slice(0, 10) + ').' });
      const r = await eligible();
      if (String(r.people.length) !== String(q.confirm)) return J(400, { error: 'Run action=count first, then add &confirm=<willGetIt>.', willGetIt: r.people.length });
      const c = await mail.bcStart(TYPE, r.people);
      const first = await mail.bcRun(host, 15, Date.now() + 15e3);
      return J(200, { started: c, firstBatch: first });
    }
    if (action === 'stop' || action === 'resume') {
      const c = await mail.bcCur();
      if (!c || c.state === 'done') return J(400, { error: 'Nothing to ' + action + '.' });
      c.state = action === 'stop' ? 'stopped' : 'running'; await mail.bcSave(c);
      return J(200, await mail.bcStatus());
    }
    if (action === 'run') {
      const r = await mail.bcRun(host, 25, Date.now() + 20e3);
      return J(200, { batch: r, status: await mail.bcStatus() });
    }
    const st = await mail.bcStatus();
    if (st.state !== 'none') st.daysLeftAtCurrentCap = Math.ceil((st.left || 0) / Math.max(1, (+process.env.MAIL_DAILY_CAP || 90) - 10));
    return J(200, st);
  } catch (e) {
    return J(500, { error: String(e && e.message || e).slice(0, 300) });
  }
};

exports.handler = require('../lib/usage.js').wrap('mail-broadcast', exports.handler);
