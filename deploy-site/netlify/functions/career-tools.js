/* career-tools.js — companion to career-tools-background.js.
 *   GET  ?job=<id>           -> poll a background job's status / result
 *   POST { tool, input }     -> fast synchronous run (fallback when background
 *                               functions aren't available); uses quicker
 *                               model/effort settings to finish inside 26s.
 */
const core = require('../lib/career-core.js');
const { wrap } = require('../lib/usage.js');

const H = { 'content-type': 'application/json', 'cache-control': 'no-store' };

exports.handler = wrap('career-tools', async (event) => {
  if (event.httpMethod === 'GET') {
    const id = (event.queryStringParameters || {}).job || '';
    if (!core.JOB_RE.test(id)) return { statusCode: 400, headers: H, body: JSON.stringify({ error: 'bad job id' }) };
    const job = await core.getJob(id);
    return { statusCode: 200, headers: H, body: JSON.stringify(job || { status: 'pending' }) };
  }
  if (event.httpMethod !== 'POST') return { statusCode: 405, headers: H, body: JSON.stringify({ error: 'Method not allowed' }) };

  let body = {};
  try { body = JSON.parse(event.body || '{}'); } catch (e) {}
  if (body.action === 'unlock') {
    const u = await core.unlock(String(body.jobId || ''), body.idToken);
    return { statusCode: u.status, headers: H, body: JSON.stringify(u.body) };
  }
  const tool = String(body.tool || '');
  if (tool === 'ats_check') {   // pass check first, then the cache (same resume → same answer, not counted)
    const g0 = await core.gate(tool, body);
    if (!g0.ok) return { statusCode: g0.status, headers: H, body: JSON.stringify({ status: 'error', code: g0.code, error: g0.error }) };
    const hit = await core.cachedAts(body.input || {});
    if (hit) return { statusCode: 200, headers: H, body: JSON.stringify({ status: 'done', result: hit }) };
  }
  const rl = await core.rateLimit(event, { mult: body.input && body.input.source === 'builder' ? 3 : 1 });
  if (!rl.ok) return { statusCode: 429, headers: H, body: JSON.stringify({ status: 'error', error: rl.message }) };
  const g = await core.gate(tool, body);
  if (!g.ok) return { statusCode: g.status, headers: H, body: JSON.stringify({ status: 'error', code: g.code, error: g.error }) };
  const out = await core.runTool(tool, body.input || {}, 'fast');
  if (!out.ok) await core.ungate(g);
  if (g.who) await require('../lib/dlog.js').log(require('../lib/mail.js').hostOf(event), 'tool', g.who.uid, out.ok ? 'done' : 'failed', ({ ats_check: 'ATS score check', linkedin: 'LinkedIn rewrite', interview: 'interview answers' }[tool] || tool) + (g.free ? ' · free one' : g.pass ? ' · pass' : '') + (out.ok ? '' : ' · ' + String(out.error || '').slice(0, 80)));
  const jobId = core.JOB_RE.test(String(body.jobId || '')) ? String(body.jobId) : '';
  const result = out.ok ? await core.shape(tool, jobId, out.result, g) : null;
  return {
    statusCode: out.ok ? 200 : (out.status || 500),
    headers: H,
    body: JSON.stringify(out.ok ? { status: 'done', result, jobId } : { status: 'error', error: out.error })
  };
});
