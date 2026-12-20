'use strict';
/*
 * mail-scheduler — every 30 minutes (netlify.toml): drop-off reminders and "payment didn't go through".
 * Scheduled functions only run on the published production deploy. To try it on UAT, use
 * mail-run (same job, limited to MAIL_TEST_TO addresses).
 */
const mail = require('../lib/mail.js');

exports.handler = async function () {
  const out = await mail.runJob('resume4u.help', {});
  console.log('[mail-scheduler]', JSON.stringify(out));
  return { statusCode: 200, body: JSON.stringify(out) };
};

exports.handler = require('../lib/usage.js').wrap('mail-scheduler', exports.handler);
