'use strict';
/*
 * mail-scheduler — every 30 minutes (netlify.toml): reminders, "payment didn't go through", the 15-day email,
 * then the next batch of a one-time announcement (mail-broadcast) if one is going.
 * Scheduled functions only run on the published production deploy. To try it on UAT, use
 * mail-run (same job, limited to MAIL_TEST_TO addresses).
 */
const mail = require('../lib/mail.js');

exports.handler = async function () {
  const t0 = Date.now();
  const out = await mail.runJob('resume4u.help', {});
  out.announcement = await mail.bcRun('resume4u.help', 20, t0 + 22e3);   // one-time announcement, if one is going
  console.log('[mail-scheduler]', JSON.stringify(out));
  return { statusCode: 200, body: JSON.stringify(out) };
};

exports.handler = require('../lib/usage.js').wrap('mail-scheduler', exports.handler);
