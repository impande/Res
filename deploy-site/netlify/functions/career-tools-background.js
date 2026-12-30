/* career-tools-background.js — runs a free career tool (ATS check, LinkedIn,
 * interview prep, regional resume, biodata) as a Netlify BACKGROUND function,
 * so the best models can take as long as they need (no 26s cap). The page
 * POSTs { jobId, tool, input } here, gets 202 immediately, then polls
 * GET /.netlify/functions/career-tools?job=<jobId> for the result in Redis.
 */
const core = require('../lib/career-core.js');
const { wrap } = require('../lib/usage.js');

exports.handler = wrap('career-tools-background', async (event) => {
  let body = {};
  try { body = JSON.parse(event.body || '{}'); } catch (e) {}
  const jobId = String(body.jobId || '');
  if (!core.JOB_RE.test(jobId)) return { statusCode: 400, body: JSON.stringify({ error: 'bad job id' }) };

  // Same resume already scored → same score, instantly (and not counted against limits).
  if (body.tool === 'ats_check') {   // pass check first, then the cache
    const g0 = await core.gate('ats_check', body);
    if (!g0.ok) { const err = { status: 'error', code: g0.code, error: g0.error }; await core.setJob(jobId, err); return { statusCode: g0.status, headers: { 'content-type': 'application/json' }, body: JSON.stringify(err) }; }
    const hit = await core.cachedAts(body.input || {});
    if (hit) { await core.setJob(jobId, { status: 'done', result: hit }); return { statusCode: 200, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ status: 'done', result: hit }) }; }
  }
  const rl = await core.rateLimit(event, { mult: body.input && body.input.source === 'builder' ? 3 : 1 });
  if (!rl.ok) { await core.setJob(jobId, { status: 'error', error: rl.message }); return { statusCode: 429, body: '' }; }

  const tool = String(body.tool || '');
  const g = await core.gate(tool, body);
  if (!g.ok) {
    const err = { status: 'error', code: g.code, error: g.error };
    await core.setJob(jobId, err);
    return { statusCode: g.status, headers: { 'content-type': 'application/json' }, body: JSON.stringify(err) };
  }
  await core.setJob(jobId, { status: 'running', at: Date.now() });
  try {
    const out = await core.runTool(tool, body.input || {}, 'full');
    if (!out.ok) await core.ungate(g);
    if (g.who) await require('../lib/dlog.js').log(require('../lib/mail.js').hostOf(event), 'tool', g.who.uid, out.ok ? 'done' : 'failed', ({ ats_check: 'ATS score check', linkedin: 'LinkedIn rewrite', interview: 'interview answers' }[tool] || tool) + (g.free ? ' · free one' : g.pass ? ' · pass' : '') + (out.ok ? '' : ' · ' + String(out.error || '').slice(0, 80)));
    const result = out.ok ? await core.shape(tool, jobId, out.result, g) : null;
    await core.setJob(jobId, out.ok ? { status: 'done', result } : { status: 'error', error: out.error });
    // If this platform ran us synchronously (no background support), the page can
    // use this response directly.
    return { statusCode: 200, headers: { 'content-type': 'application/json' }, body: JSON.stringify(out.ok ? { status: 'done', result } : { status: 'error', error: out.error }) };
  } catch (e) {
    await core.ungate(g);
    if (g.who) await require('../lib/dlog.js').log(require('../lib/mail.js').hostOf(event), 'tool', g.who.uid, 'failed', (tool) + ' · ' + String(e && e.message || 'error').slice(0, 80));
    console.error('[career-bg] failed', e && e.message);
    await core.setJob(jobId, { status: 'error', error: 'Something went wrong. Please try again.' });
    return { statusCode: 500, body: '' };
  }
});
