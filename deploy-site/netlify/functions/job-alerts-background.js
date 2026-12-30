/* job-alerts-background.js — the daily WhatsApp job alert run, as a Netlify BACKGROUND
 * function (up to 15 minutes, so a growing subscriber list never gets cut off).
 * The scheduled job-alerts function POSTs { bg: <per-day signed key> } here at 09:00 IST
 * and returns at once; anyone else calling this URL is turned away by the key check.
 */
const run = require('./job-alerts.js').handler;
exports.handler = async (event, context) => {
  let body = {}; try { body = JSON.parse((event && event.body) || '{}'); } catch (e) {}
  // only the signed key goes through; never query links, never a body that looks like the scheduler
  const ev = { httpMethod: 'POST', headers: (event && event.headers) || {}, queryStringParameters: {}, body: JSON.stringify({ bg: String(body.bg || '') }), __bg: true };
  const r = await run(ev, context);
  if (r && r.statusCode === 401) console.warn('[job-alerts-background] refused: bad key');
  return r;
};
