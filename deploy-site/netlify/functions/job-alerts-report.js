/* job-alerts-report.js — scheduled 10:30 IST (netlify.toml): the morning report on today's
 * job alerts, plus a pass day for every pass holder who got neither the alert nor the email.
 * See lib/alertreport.js. Scheduled functions can't be opened by URL; the token-guarded
 * twin is /.netlify/functions/job-alerts-check?key=<token>&report=1[&send=1].
 */
exports.handler = async (event) => {
  let body = {}; try { body = JSON.parse((event && event.body) || '{}'); } catch (e) {}
  if (!body.next_run) return { statusCode: 403, body: 'scheduled only — use job-alerts-check?key=<token>&report=1' };
  const out = await require('../lib/alertreport.js').run('resume4u.help', { apply: true });
  console.log('[job-alerts-report]', JSON.stringify({ subject: out.subject, extra_days: out.extra_days_added_now, email: out.report_email }));
  return { statusCode: 200, body: JSON.stringify(out) };
};

// API usage report: count this function's requests and its calls to outside services
exports.handler = require('../lib/usage.js').wrap('job-alerts-report', exports.handler);
