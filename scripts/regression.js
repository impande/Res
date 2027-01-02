#!/usr/bin/env node
/*
 * Regression harness for resume4u (deploy-site/index.html).
 *
 * Why this exists: the app is one large single-file build. Past sessions kept
 * re-introducing the same regressions — the account-menu Sign-out getting
 * clipped, Key Achievements being wiped on load, section reorder not
 * persisting, new portfolio templates silently losing their routing, and so
 * on. Each was a one-line change that a static check would have caught.
 *
 * This harness runs two kinds of checks and exits non-zero if any fail, so it
 * can gate pushes in CI (see .github/workflows/regression.yml):
 *   1. BUILD   — `node build.js` succeeds, produces a syntactically valid
 *                app.js, and the built index references it. Runs on a COPY so
 *                the working tree is left untouched.
 *   2. STATIC  — key features/functions/CSS are present in the source, and the
 *                source is the pre-build source (not an already-built file).
 *
 * Run locally:  node scripts/regression.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const cp = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'deploy-site', 'index.html');
const APP = path.join(ROOT, 'deploy-site', 'app.js');
const IDD = path.join(ROOT, 'deploy-site', 'idd.js');

const results = [];
function check(name, fn) {
  try {
    const r = fn();
    if (r === true || r === undefined) { results.push({ name, ok: true }); }
    else { results.push({ name, ok: false, msg: String(r) }); }
  } catch (e) {
    results.push({ name, ok: false, msg: e && e.message ? e.message : String(e) });
  }
}

if (!fs.existsSync(SRC)) {
  console.error('FATAL: ' + SRC + ' not found');
  process.exit(2);
}
const src = fs.readFileSync(SRC, 'utf8');

// ── helpers ────────────────────────────────────────────────────────────────
function has(needle) { return src.indexOf(needle) !== -1; }
function count(needle) { return src.split(needle).length - 1; }
function present(label, needle) {
  check(label, () => has(needle) || ('missing marker: ' + JSON.stringify(needle)));
}

// ── 1. BUILD (non-destructive) ───────────────────────────────────────────────
check('build: node build.js succeeds + valid app.js/idd.js + index references both', () => {
  const backup = src;                       // restore source afterwards
  const hadApp = fs.existsSync(APP);
  const prevApp = hadApp ? fs.readFileSync(APP) : null;
  const hadIdd = fs.existsSync(IDD);
  const prevIdd = hadIdd ? fs.readFileSync(IDD) : null;
  const RATE = path.join(ROOT, 'deploy-site', 'rate', 'index.html');
  const prevRate = fs.existsSync(RATE) ? fs.readFileSync(RATE) : null;
  try {
    cp.execSync('node build.js', { cwd: ROOT, stdio: 'pipe' });
    if (!fs.existsSync(APP)) return 'build did not produce deploy-site/app.js';
    cp.execSync('node --check ' + JSON.stringify(APP), { stdio: 'pipe' }); // throws on syntax error
    // id'd feature blocks are externalised into a deferred idd.js that must load
    // BEFORE app.js (so _r4uPerfPause wraps setInterval ahead of the main app).
    if (!fs.existsSync(IDD)) return 'build did not produce deploy-site/idd.js';
    cp.execSync('node --check ' + JSON.stringify(IDD), { stdio: 'pipe' }); // throws on syntax error
    const built = fs.readFileSync(SRC, 'utf8');
    if (!/app\.js\?v=/.test(built)) return 'built index.html does not reference app.js';
    if (!/idd\.js\?v=/.test(built)) return 'built index.html does not reference idd.js';
    if (built.indexOf('idd.js?v=') > built.indexOf('app.js?v=')) return 'idd.js must be loaded before app.js (defer order)';
    const rate = fs.readFileSync(RATE, 'utf8');
    if (rate.indexOf('id="r4rMain"') === -1 || rate.indexOf('<div id="_r4uToolsRow">') === -1 || rate.indexOf('Generate Your First Resume') !== -1) return 'build did not make the rating page from the home page';
    if (rate.indexOf('<meta name="robots" content="noindex, follow">') === -1 || rate.indexOf('application/ld+json">') !== -1) return 'rating page: robots / JSON-LD not set for a non-indexed copy';
    return true;
  } finally {
    // Always restore the working tree to the committed source.
    fs.writeFileSync(SRC, backup);
    if (hadApp) fs.writeFileSync(APP, prevApp); else { try { fs.unlinkSync(APP); } catch (e) {} }
    if (hadIdd) fs.writeFileSync(IDD, prevIdd); else { try { fs.unlinkSync(IDD); } catch (e) {} }
    if (prevRate) fs.writeFileSync(RATE, prevRate);
  }
});

// ── 1b. Syntax-check the id'd inline <script> blocks ─────────────────────────
// build.js only externalizes ATTRIBUTE-LESS <script> into app.js, so `node
// --check app.js` never covers <script id="...">…</script> blocks (the _r4u*
// features). Validate each here so a syntax error in one can't ship unnoticed.
check("inline id'd <script> blocks are syntactically valid", () => {
  const re = /<script\s+id="([^"]+)"([^>]*)>([\s\S]*?)<\/script>/g;
  let m; const bad = [];
  while ((m = re.exec(src))) {
    if (/type\s*=\s*["']application\/(ld\+)?json/i.test(m[2])) continue; // skip JSON-LD
    try { new Function(m[3]); } catch (e) { bad.push(m[1] + ': ' + e.message); }
  }
  return bad.length ? ('syntax error in: ' + bad.join(' | ')) : true;
});

// ── 2. STATIC feature presence ───────────────────────────────────────────────
check('source is pre-build (no app.js tag hardcoded)', () =>
  !/app\.js\?v=/.test(src) || 'source already contains a built app.js tag — did you commit build output?');
present('build id placeholder present', '__BUILD_ID__');

// core functions
present('core: renderOutput', 'renderOutput');
present('core: generatePortfolioHTML', 'generatePortfolioHTML');
present('core: renderATSScore', 'renderATSScore');
present('core: _atsMatch (JD keyword match)', 'function _atsMatch');

// regressions this project has actually hit before
present('regression guard: Sign-out dropdown fit', '_r4uAuthDropdownFitJS');
present('regression guard: Key Achievements persistence', 'keyAchievements');
present('regression guard: section-order persistence', '_r4uSecOrderPersistJS');
present('regression guard: portfolio template routing (NOVA_TPLS)', 'NOVA_TPLS');
present('regression guard: ATS-clean PDF headings (letter-spacing:normal)', 'letter-spacing:normal');
present('regression guard: PDF page-break rules', 'break-inside:avoid');

// JD tailoring feature (this session)
present('feature: JD tailor banner', '_r4uJdTailorJS');
present('feature: JD tailor deep-link (window._r4uJdMatch)', 'window._r4uJdMatch');
present('feature: full résumé tailoring (_tailorToJd)', '_tailorToJd');

// Bullet coach (#4)
present('feature: bullet coach tool', 'function _bulletCoach');
present('feature: bullet coach registered in tools', "lbl:'Bullet coach'");

// LinkedIn import (#6) — folded into the upload zone as a hint
present('feature: LinkedIn PDF hint in upload zone', 'upload-zone-li');

// Inline bullet coach on wizard steps (#4 extension)
present('feature: inline bullet coach on steps', '_r4uInlineBulletCoachJS');

// JD-aware cover letter enhancement (#5)
present('feature: cover-letter achievement grounding', '_r4uCoverLetterJS');

// Portfolio: live preview upfront on the Preview step
present('feature: portfolio preview-upfront reorder', '_r4uPfPreviewTopJS');

// Portfolio: dedicated "Choose what to include" step
present('feature: portfolio include step', '_r4uPfIncludeStepJS');

// Portfolio analytics dashboard + domain guide (#7)
present('feature: portfolio insights panel', '_pfInsightsHTML');
check('feature: portfolio analytics recording (share fn)', () => {
  const fp = path.join(ROOT, 'deploy-site', 'netlify', 'functions', 'share-portfolio.js');
  if (!fs.existsSync(fp)) return 'share-portfolio.js not found';
  const fn = fs.readFileSync(fp, 'utf8');
  cp.execSync('node --check ' + JSON.stringify(fp), { stdio: 'pipe' }); // throws on syntax error
  return fn.indexOf('updateMask.fieldPaths=daily') > -1 || 'daily-bucket recording missing from share-portfolio.js';
});

// QR share codes (résumé actions bar + portfolio insights) — bundled offline lib
present('feature: QR generator bundled inline', 'id="_r4uQR"');
present('feature: QR share modal + helpers', 'window._r4uShowQR');
present('feature: résumé Share/QR button wired', '_r4uShareResumeQR()');
present('feature: portfolio QR link in insights', '_r4uPortfolioQR');

// Per-version résumé links: a fixed, separate link/QR per version alongside the
// auto-updating main link (so different versions go to different recruiters).
present('feature: per-version link (forceNew publish)', 'forceNew');
present('feature: per-version link (New version button)', 'onNewVersion');

// Hosted résumé page (QR opens a PDF-identical résumé at /r/<slug>)
present('feature: résumé publish/share block', 'id="_r4uResumeShare"');
present('feature: standalone résumé builder', '_r4uBuildResumeStandalone');
present('feature: résumé publish to Firestore', 'window._r4uPublishResume');
check('feature: /r/ résumé viewer page exists', () => {
  const fp = path.join(ROOT, 'deploy-site', 'r', 'index.html');
  if (!fs.existsSync(fp)) return 'deploy-site/r/index.html not found';
  const v = fs.readFileSync(fp, 'utf8');
  return v.indexOf('documents/portfolios/') > -1 || 'résumé viewer does not read from Firestore';
});
check('feature: /r/* redirect configured (both netlify.toml)', () => {
  const re = /from\s*=\s*"\/r\/\*"/;
  const rootT = fs.readFileSync(path.join(ROOT, 'netlify.toml'), 'utf8');
  const dsT = fs.readFileSync(path.join(ROOT, 'deploy-site', 'netlify.toml'), 'utf8');
  // deploy-site/netlify.toml is the config Netlify actually serves routing from
  // (it carries /p/*, /t/* — the live redirect set), so /r/* MUST be there.
  if (!re.test(dsT)) return '/r/* redirect missing from deploy-site/netlify.toml (the effective routing config)';
  if (!re.test(rootT)) return '/r/* redirect missing from root netlify.toml';
  return true;
});

// Payment reliability + webhook recovery (PDF pass): the "UPI charged but no
// download" bug. create-order retry, order notes, webhook + check-paid, client sync.
present('payment: create-order retry (longer timeout)', '_createOrderOnce');
present('payment: order notes carry account uid', 'notes: notes');
present('payment: webhook client sync block', 'id="_r4uPaidWebhookSync"');
present('payment: client polls check-paid', "action:'check-paid'");
check('payment: razorpay webhook function verifies signature', () => {
  const fp = path.join(ROOT, 'deploy-site', 'netlify', 'functions', 'razorpay-webhook.js');
  if (!fs.existsSync(fp)) return 'razorpay-webhook.js not found';
  const w = fs.readFileSync(fp, 'utf8');
  cp.execSync('node --check ' + JSON.stringify(fp), { stdio: 'pipe' });
  if (w.indexOf('createHmac') === -1) return 'webhook does not verify a signature';
  if (w.indexOf('payment.captured') === -1) return 'webhook does not handle payment.captured';
  return true;
});
check('payment: generate.js check-paid action (Redis-backed, fail-safe)', () => {
  const fp = path.join(ROOT, 'deploy-site', 'netlify', 'functions', 'generate.js');
  const g = fs.readFileSync(fp, 'utf8');
  cp.execSync('node --check ' + JSON.stringify(fp), { stdio: 'pipe' });
  return g.indexOf("action === 'check-paid'") > -1 || 'check-paid action missing from generate.js';
});

// Download passes (₹49 = 7 days, ₹149 = 30 days): the server sets the price, the
// webhook sets the length from what was captured, and the page shows both passes.
check('payment: pass prices and lengths (lib/passes.js)', () => {
  const P = require(path.join(ROOT, 'deploy-site', 'netlify', 'lib', 'passes.js'));
  const a = P.priceFor('7d', 'INR'), b = P.priceFor('30d', 'INR');
  if (a.amount !== 4900 || a.days !== 7) return '7-day pass is not ₹49 / 7 days';
  if (b.amount !== 14900 || b.days !== 30) return '30-day pass is not ₹149 / 30 days';
  if (P.passForPayment(14900, 'INR').pass !== '30d') return '₹149 captured does not map to the 30-day pass';
  if (P.passForPayment(4900, 'INR').pass !== '7d') return '₹49 captured does not map to the 7-day pass';
  if (P.passForPayment(100, 'INR').ms !== 86400000) return 'an underpayment gets more than 24 hours';
  return true;
});
check('payment: create-order prices from the pass, not the page', () => {
  const g = fs.readFileSync(path.join(ROOT, 'deploy-site', 'netlify', 'functions', 'generate.js'), 'utf8');
  if (g.indexOf('passes.priceFor(body.pass') === -1) return 'create-order does not price from the pass';
  if (/parseInt\(body\.amount/.test(g)) return 'create-order still reads the amount sent by the page';
  const w = fs.readFileSync(path.join(ROOT, 'deploy-site', 'netlify', 'functions', 'razorpay-webhook.js'), 'utf8');
  if (w.indexOf('passForPayment(pay.amount') === -1) return 'webhook does not size the pass from the captured amount';
  return true;
});
present('payment: pass picker in the payment sheet', 'id="payPlans"');
check('payment: passes need a signed-in account (server + sheet)', () => {
  const g = fs.readFileSync(path.join(ROOT, 'deploy-site', 'netlify', 'functions', 'generate.js'), 'utf8');
  if (g.indexOf("'sign-in-required'") === -1) return 'create-order accepts orders with no account';
  const h = fs.readFileSync(path.join(ROOT, 'deploy-site', 'index.html'), 'utf8');
  if (h.indexOf('Sign in with Google to continue') === -1) return 'payment sheet has no sign-in step';
  if (h.indexOf('__r4uSignGuard') === -1) return 'startRazorpayPayment is not guarded by sign-in';
  return true;
});
present('payment: pass prompts as the resume fills in', 'function completion(){');
present('payment: pass-aware hasPaid/markPaid', 'window.markPaid=function(rec)');
check('payment: pass script stays out of idd.js (must run after the core)', () => {
  const h = fs.readFileSync(path.join(ROOT, 'deploy-site', 'index.html'), 'utf8');
  const i = h.indexOf('/* ── Download passes:');
  if (i === -1) return 'pass script missing';
  const tag = h.lastIndexOf('<script', i);
  return h.slice(tag, i).indexOf('id=') === -1 || 'pass script has an id, so build.js would run it before the core';
});

// Job Hunt Pass: free samples + pass checks for tools, alerts and cover letters
check('job hunt pass: shared entitlement module and limits', () => {
  const p = path.join(ROOT, 'deploy-site', 'netlify', 'lib', 'entitle.js');
  if (!fs.existsSync(p)) return 'netlify/lib/entitle.js missing';
  const E = require(p);
  if (E.INTERVIEW_FREE_ANSWERS !== 5) return 'interview free answers should be 5';
  if (E.ALERT_FREE_DAYS !== 15) return 'free job alert days should be 15';
  for (const k of ['cover_letter', 'linkedin', 'mock']) if (!E.FREE[k] || E.FREE[k].limit !== 1) return 'free ' + k + ' should be 1 a month';
  return true;
});
check('job hunt pass: tools are gated on the server', () => {
  const core = fs.readFileSync(path.join(ROOT, 'deploy-site', 'netlify', 'lib', 'career-core.js'), 'utf8');
  for (const w of ['gate', 'ungate', 'shape', 'unlock', 'lockInterview']) if (core.indexOf(w) === -1) return 'career-core is missing ' + w;
  for (const fn of ['career-tools.js', 'career-tools-background.js']) {
    const t = fs.readFileSync(path.join(ROOT, 'deploy-site', 'netlify', 'functions', fn), 'utf8');
    if (t.indexOf('core.gate(') === -1 && t.indexOf('.gate(') === -1) return fn + ' does not check the pass';
    if (t.indexOf('shape(') === -1) return fn + ' returns full results to everyone';
  }
  const ja = fs.readFileSync(path.join(ROOT, 'deploy-site', 'netlify', 'functions', 'job-alerts.js'), 'utf8');
  if (ja.indexOf('alertStart') === -1) return 'job-alerts.js ignores the 15 free days';
  const wa = fs.readFileSync(path.join(ROOT, 'deploy-site', 'netlify', 'functions', 'whatsapp.js'), 'utf8');
  if (wa.indexOf("takeFree('mock'") === -1) return 'WhatsApp mock interviews are not limited';
  return true;
});
check('job hunt pass: page wiring (name, cover letter check, tool sign-in)', () => {
  const h = fs.readFileSync(path.join(ROOT, 'deploy-site', 'index.html'), 'utf8');
  if (h.indexOf('🎯 Job Hunt Pass') === -1) return 'pay sheet badge is not "Job Hunt Pass"';
  if (h.indexOf('g.__r4uCL=true; g.__r4uGate=true;') === -1) return 'cover letter check would be bypassed by the writer block';
  if (h.indexOf("_r4uPassBack") === -1) return '?pass= links lost their way back';
  const t = fs.readFileSync(path.join(ROOT, 'deploy-site', 'tools', 'tools.js'), 'utf8');
  for (const w of ['RT.signIn', 'RT.unlock', 'window.R4UIdToken', "e.code === 'free-used'"]) if (t.indexOf(w) === -1) return 'tools.js is missing ' + w;
  const i = h.indexOf("var CL='_r4uClAfterSignIn';"); const tag = h.lastIndexOf('<script', i);
  if (i === -1 || /\sid=/.test(h.slice(tag, h.indexOf('>', tag)))) return 'pass prompts script must stay id-less (run after the core)';
  return true;
});

check('key results line: follows the summary numbers and can be turned off', () => {
  const h = fs.readFileSync(path.join(ROOT, 'deploy-site', 'index.html'), 'utf8');
  if (h.indexOf("if(d&&d.keyResultsOff===true) return h;") === -1) return 'renderer ignores the Key results switch';
  if (h.indexOf('sig(src)===lastSig') === -1) return 'Key results line can go stale when a number is added';
  if (h.indexOf('d.keyResultsOff=true') === -1) return 'Key results switch is not saved with the resume';
  const st = fs.readFileSync(path.join(ROOT, 'deploy-site', 'r4u-steps.js'), 'utf8');
  if (st.indexOf('eshow-kr') === -1) return 'Edit details → Summary has no Key results switch';
  return true;
});

check('pass prompts: one rule for sign-in pop-ups, preview only on test sites', () => {
  const st = fs.readFileSync(path.join(ROOT, 'deploy-site', 'r4u-steps.js'), 'utf8');
  if (st.indexOf("var sk=seoSkips(); if(sk.n>=SEO.MAX||sk.until>Date.now()) return false;") === -1) return 'small sign-in card ignores an earlier "no"';
  if (st.indexOf("if(why==='later'||why==='closed') seoSaidNo();") === -1) return 'a "no" to the small sign-in card is not remembered';
  if (!/function pjOn\(\)\{\s*var h=location\.hostname, test=h==='localhost'\|\|h==='127\.0\.0\.1'\|\|\/\\\.netlify\\\.app\$\/\.test\(h\);/.test(st)) return 'prompt preview is not limited to test sites';
  if (st.indexOf('f.__r4uSignGuard=true; window.startRazorpayPayment=f;') === -1) return 'prompt preview can take a payment';
  if (st.indexOf("if(!navigator.webdriver&&") === -1) return 'landing sign-in dialog would show to crawlers';
  if (st.indexOf("if(from==='landing-search'&&(!touched||") === -1) return 'visitors from search get the sign-in dialog before they touch the page';
  if (st.indexOf("if(fly&&seoFly(g)) return;") === -1 || st.indexOf('function perkShow(btn, acct)') === -1) return 'closing the sign-in dialog no longer shows the free benefits at the sign-in button';
  if (st.indexOf("localStorage.setItem(WEL.K+uid,'1')") === -1) return 'signed-in welcome is not limited to once per account';
  if (st.indexOf("if(sessionStorage.getItem('_r4uPassResume')) return;") === -1) return 'signed-in welcome can get in the way of someone who signed in to buy';
  if (st.indexOf("if(navigator.webdriver||window.__r4uPreview) return;") === -1) return 'signed-in welcome would show in automated browsers';
  if (st.indexOf('html[data-r4g]:not([data-r4g="download"]) #step8 .r4pn-3{display:none!important}') === -1) return 'step 4 shows the pass card outside Download';
  if (st.indexOf("+'#_buildStamp{display:none!important}'") === -1) return 'the build label is back on screen';
  if (st.indexOf("G8.edit.hidden=true;") === -1) return 'the "Edit your details" card is back on step 4';
  if (st.indexOf('r4g-edcta') !== -1) return 'step 4 has a second Edit details button again (one is enough)';
  if (st.indexOf('function g8tpl(ready, res)') === -1 || st.indexOf('g8tpl(ready, res);') === -1) return 'the template row is no longer next to the resume on step 4';
  if (st.indexOf('<button type="button" id="r4gTplBtn"') === -1 || st.indexOf('function g8tplSync()') === -1) return 'step 4 toolbar lost its Template button';
  if (st.indexOf("#tplSection.r4g-tplres.tpl-folded{display:none!important}") === -1) return 'step 4 shows the old template card as well as the toolbar button';
  if (st.indexOf('html body #_r4uNextBar svg[fill="#fff"]{fill:currentColor!important}') === -1) return 'Next steps tool icons would be white on their light tiles';
  if (st.indexOf("function g8waPlace()") === -1 || st.indexOf("at.parentNode.insertBefore(w,at)") === -1) return 'WhatsApp row is no longer above "Use this resume for"';
  if (st.indexOf('html[data-r4g="review"] #_r4uWaConnectRow,html[data-r4g="tailor"] #_r4uWaConnectRow,html[data-r4g="download"] #_r4uWaConnectRow{display:none!important}') === -1) return 'WhatsApp connect row shows outside Next steps on step 4';
  if (st.indexOf("if(G8.intro.getAttribute('data-ih')!==ih)") === -1) return 'step 4 intro redraws every cycle (buttons flicker under taps)';
  const h = fs.readFileSync(path.join(ROOT, 'deploy-site', 'index.html'), 'utf8');
  if (h.indexOf('window._r4uPnMake=make;') === -1) return 'prompt preview cannot draw the in-page cards';
  return true;
});
check('free with sign-in: interview answers, job alerts and WhatsApp practice need a Google account', () => {
  const rd = (f) => fs.readFileSync(path.join(ROOT, 'deploy-site', f), 'utf8');
  const core = rd('netlify/lib/career-core.js'), opt = rd('netlify/functions/wa-optin.js'), bot = rd('netlify/functions/whatsapp.js');
  const hand = rd('tools/wa-handoff.js'), st = rd('r4u-steps.js'), h = rd('index.html'), iv = rd('interview-prep/index.html'), ja = rd('whatsapp-job-alerts/index.html');
  if (core.indexOf("error: 'Sign in with Google to see your 5 free interview answers.' }") === -1) return 'interview answers are given without sign-in';
  if (opt.indexOf("if (!who && intent !== 'resume') return out(401") === -1) return 'web job-alert / interview form works without sign-in';
  if (bot.indexOf('const signInFirst = async') === -1 || (bot.split('return signInFirst(').length - 1) < 3) return 'WhatsApp bot gives alerts / interview practice to unlinked numbers';
  if (bot.indexOf('const SITE_CODE_RE') === -1) return 'bot no longer links numbers from the site code';
  if (hand.indexOf('function withCode(url)') === -1 || hand.indexOf("action: 'pass-link'") === -1) return 'site no longer adds the one-time link code to WhatsApp messages';
  if (h.indexOf('url=window.R4UWa.withCode(url);') === -1 || h.indexOf("'_r4uAlertsAfterSignIn'") === -1) return 'builder job alerts card skips sign-in or the link code';
  if (iv.indexOf('/interview-prep/iv.js') === -1 || iv.indexOf('No sign-up') !== -1) return 'interview page lost its chat or still says no sign-up';
  const ivj = rd('interview-prep/iv.js'), ivc = rd('netlify/functions/interview-chat.js'), ent = rd('netlify/lib/entitle.js');
  if (ivj.indexOf("var u = await RT.ask({ tool: 'interview'") === -1 || ivj.indexOf('if (!u) return;') === -1) return 'interview chat starts without the sign-in dialog';
  if (ivc.indexOf("if (!who) return out(401, { code: 'sign-in-required'") === -1 || ivc.indexOf("ENT.takeFree('mock_web', who.uid)") === -1 || ivc.indexOf('if (!s || s.uid !== who.uid) return out(410') === -1) return 'interview chat server: no sign-in, no monthly limit, or sessions not tied to the account';
  if (ent.indexOf("mock_web:     { limit: 1, days: 30") === -1) return 'web mock interview should be 1 free a month';
  if (!/\[functions\."interview-chat"\]\n  timeout = 26/.test(fs.readFileSync(path.join(ROOT, 'netlify.toml'), 'utf8'))) return 'interview-chat needs the 26s timeout';
  if (ja.indexOf("label('Sign in free & get alerts')") === -1 || ja.indexOf('Free forever') !== -1) return 'job alerts page skips sign-in or still says free forever';
  if (st.indexOf("perkShow(b); track('perks opened from sign-in button');") === -1) return 'phones can no longer reopen the free-with-sign-in card';
  if (st.indexOf("cont.onclick=function(){ close('continue → pass '+sel); setTimeout(function(){ openPass(sel,'welcome'); },120); };") === -1) return 'welcome card Continue no longer opens the payment sheet';
  if (st.indexOf('<button type="button" class="sg-skip sg-later">Skip for now</button>') === -1) return 'welcome card has no Skip for now';
  const tj = fs.readFileSync(path.join(ROOT, 'deploy-site', 'tools', 'tools.js'), 'utf8');
  if (st.indexOf('window._r4uSignInFor=function(key, onNo){') === -1 || h.indexOf("window._r4uSignInFor('alerts'") === -1 || h.indexOf("window._r4uSignInFor('cover'") === -1) return 'builder features sign in without the sign-in dialog';
  if (tj.indexOf('RT.ask = function (opts) {') === -1 || tj.indexOf('var u = await RT.ask(opts); if (!u) return;') === -1 || ja.indexOf('RT.ask({ tool: \'job alerts\'') === -1) return 'tool pages sign in without the sign-in dialog';
  const li = rd('linkedin-profile-optimizer/index.html');
  if (li.indexOf('signIn: true,') === -1 || /no sign-up/i.test(li)) return 'LinkedIn page runs without sign-in or still says no sign-up';
  if (li.indexOf('li.css') === -1 || li.indexOf('data-head=') === -1 || li.indexOf('class="li-hero"') === -1 || !fs.existsSync(path.join(ROOT, 'deploy-site', 'linkedin-profile-optimizer', 'li.css'))) return 'LinkedIn landing page (hero, profile preview) is missing';
  if (st.indexOf("var WEL={K:'r4u_wel_', N:'r4u_weln_', EVERY:4};") === -1 || st.indexOf('welShow(false, seen);') === -1) return 'welcome card no longer comes back every 4th signed-in visit';
  return true;
});

// Product rating feature (star prompt after download + submit-rating function)
present('feature: product rating prompt UI', '_r4uRatingJS');
present('feature: product rating show fn', 'window._r4uShowRating');
check('job alerts card: only offers what the account can get (free days, the pass, or nothing)', () => {
  const rd = (f) => fs.readFileSync(path.join(ROOT, 'deploy-site', f), 'utf8');
  const ent = rd('netlify/lib/entitle.js'), opt = rd('netlify/functions/wa-optin.js'), bot = rd('netlify/functions/whatsapp.js'), ja = rd('netlify/functions/job-alerts.js'), h = rd('index.html');
  if (ent.indexOf("'r4u:uphone:' + u") === -1 || ent.indexOf('async function accountAlerts(uid)') === -1) return 'accounts no longer remember their WhatsApp number';
  if (opt.indexOf("if (b.action === 'status') {") === -1 || opt.indexOf('await ENT.rememberPhone(who.uid, phone);') === -1) return 'no alert status check for the site, or the site form forgets the number';
  if ((bot.match(/ENT\.rememberPhone\(/g) || []).length < 3 || ja.indexOf('await ENT.rememberPhone(acc.uid, from);') === -1) return 'WhatsApp linking / the daily run no longer remember the number';
  if (h.indexOf("var c1=(as.on||as.pass)?'':(as.known&&as.freeLeft===false?'1c':'1b');") === -1 || h.indexOf("} else if(stage==='1c'){") === -1) return 'builder job alerts card ignores the account status';
  return true;
});

check('pass holders: tool pages say "Included in your Job Hunt Pass", WhatsApp lines follow the alerts', () => {
  const rd = (f) => fs.readFileSync(path.join(ROOT, 'deploy-site', f), 'utf8');
  const t = rd('tools/tools.js'), iv = rd('interview-prep/index.html'), ja = rd('whatsapp-job-alerts/index.html'), h = rd('index.html'), st = rd('r4u-steps.js'), opt = rd('netlify/functions/wa-optin.js');
  if (t.indexOf('RT.paintPass = function') === -1 || t.indexOf("n.setAttribute('data-pass-line', '')") === -1) return 'tools.js no longer swaps the free-plan line for pass holders';
  if (iv.indexOf('<p class="iv-fine" data-pass-line>') === -1 || !/<li data-pass-line><svg[^>]*><path[^>]*\/><\/svg>15 days free with Google sign-in<\/li>/.test(ja)) return 'interview / job alerts free-plan line is not marked data-pass-line';
  if (opt.indexOf('passUntil: a.pass > Date.now() ? a.pass : 0') === -1) return 'status check no longer returns the pass date';
  if (h.indexOf('function waLine()') === -1 || h.indexOf('window._r4uAlerts=function(cb)') === -1 || st.indexOf("s.textContent='\\u2713 Job alerts are on'") === -1) return 'download step / welcome card WhatsApp line ignores the alert status';
  const pages = ['ats-score-checker', 'govt-job-biodata-maker', 'interview-prep', 'linkedin-profile-optimizer', 'resume-in-hindi', 'whatsapp-job-alerts'].filter((d) => { const m = /\/tools\/tools\.js\?v=(\d+)/.exec(rd(d + '/index.html')); return !m || +m[1] < 8; });
  if (pages.length) return 'old tools.js cached on: ' + pages.join(', ');
  return true;
});

check('pass status lives under the account button; the last 3 days are flagged and renewable', () => {
  const rd = (f) => fs.readFileSync(path.join(ROOT, 'deploy-site', f), 'utf8');
  const t = rd('tools/tools.js'), h = rd('index.html'), st = rd('r4u-steps.js');
  if (t.indexOf("el.hidden = true;") === -1 || t.indexOf("c.id = 'r4uAcctBtn'") === -1) return 'tool pages: per-page pass line or header account button missing';
  if (t.indexOf("RT.passUrl('renew', back)") === -1 || st.indexOf('function soonFlag()') === -1 || st.indexOf("var SOONK='_r4uPassSoonDay_';") === -1 || t.indexOf("var SOONK = '_r4uPassSoonDay_';") === -1) return 'ending-soon flag / Renew missing';
  if (h.indexOf("hasResume()&&!active&&!ssGet('_r4uPassNudge3')") === -1) return 'download step shows a pass box again during a pass';
  if (h.indexOf('if(paid()&&!soon){ goBack(); return; }') === -1 || h.indexOf("if(!paid() && tries<8 &&") === -1) return '?pass= links block renewing in the last days, or decide before the pass loads';
  if (h.indexOf("'Adds '+P.days+' days after your current pass") === -1) return 'payment sheet shows the wrong end date when renewing';
  return true;
});

check('"See all jobs" works with the WhatsApp template button (/j/{{1}}<code>)', () => {
  const src = fs.readFileSync(path.join(ROOT, 'deploy-site', 'netlify', 'functions', 'job-list.js'), 'utf8');
  const m = src.match(/function tokenOf\(event\) \{[\s\S]*?\n\}/); if (!m) return 'tokenOf missing';
  const tokenOf = new Function(m[0] + '; return tokenOf;')();
  for (const p of ['/.netlify/functions/job-list/%7B%7B1%7D%7DEiM8pfh_68T5', '/j/{{1}}EiM8pfh_68T5', '/j/EiM8pfh_68T5']) {
    const t = tokenOf({ path: p, queryStringParameters: {} }); if (t !== 'EiM8pfh_68T5') return p + ' → ' + t;
  }
  return true;
});

check('resume-writing loader: the page behind cannot be scrolled while it shows', () => {
  const h = fs.readFileSync(path.join(ROOT, 'deploy-site', 'index.html'), 'utf8');
  const i = h.indexOf('<script id="_r4uGenLoader">'); if (i === -1) return 'loader script missing';
  const js = h.slice(i, h.indexOf('</script>', i));
  if (js.indexOf("addEventListener('touchmove',stop,{passive:false,capture:true})") === -1) return 'touch scrolling not blocked';
  if (js.indexOf("ov.classList.add('on'); lock(true);") === -1 || js.indexOf("lock(false)") === -1) return 'scroll lock not set / released';
  if (h.indexOf('html.r4u-genlock,html.r4u-genlock body{overflow:hidden!important') === -1) return 'scroll lock style missing';
  return true;
});

check('Courses: Google sign-in to open or search courses; progress saved per account (course-progress)', () => {
  const fs = require('fs'), path = require('path'), D = path.join(__dirname, '..', 'deploy-site');
  const h = fs.readFileSync(path.join(D, 'courses', 'index.html'), 'utf8');
  const need = ['<script src="/tools/tools.js', "ask('Sign in to start this course'", "ask('Sign in to find courses'", '/.netlify/functions/course-progress', "mark(id, 'started')", "mark(id, 'done')",
    'data-mk', 'data-un', 'data-mine', "id === 'mine'", 'Free with Google sign-in</li>', 'Your progress is saved</li>', 'Why do I need to sign in?', '/courses/cs.css?v=3', 'e.preventDefault();',
    'function certAsk(id)', "action: 'cert'", 'Check certificate', 'I finished — no certificate', '✓ Verified certificate',
    'data-cat="video"', 'data-f="video"', 'https://www.youtube.com/iframe_api', "host: 'https://www.youtube-nocookie.com'", "action: 'watch'", 'PL.secs[v] = (PL.secs[v] || 0) + dt * rate', 'every lesson watched here', 'can’t play here right now'];
  if ((h.match(/class="cs-card cs-vid"[^>]*data-list="PL[A-Za-z0-9_-]{16,40}"/g) || []).length !== 7) return 'courses page: the 7 Watch here courses need a playlist each';
  const miss = need.filter(n => h.indexOf(n) === -1); if (miss.length) return 'courses page missing: ' + miss.join(' | ');
  if (/No sign-up needed/.test(h)) return 'courses page still says "No sign-up needed"';
  if ((h.match(/Why do I need to sign in\?/g) || []).length !== 2) return 'sign-in FAQ must be in the page and the FAQ data';
  const css = fs.readFileSync(path.join(D, 'courses', 'cs.css'), 'utf8');
  if (['.cs-pg{', '.cs-mine{', '.cs-toast{', '.cs-it.done'].some(n => css.indexOf(n) === -1)) return 'cs.css: progress styles missing';
  const f = fs.readFileSync(path.join(D, 'netlify', 'functions', 'course-progress.js'), 'utf8');
  if (["ENT.verifyIdToken(body.idToken)", "'r4u:courses:'", "'r4u:watch:'", "'HSET'", "'HGETALL'", "'HDEL'", 'const MAX = 150', 'function checkCert', "u.protocol !== 'https:'", '!hostOk(u.hostname)', '!hostOk(fin.hostname)', 'ac.abort()'].some(n => f.indexOf(n) === -1)) return 'course-progress.js incomplete';
  if (fs.readFileSync(path.join(D, 'netlify', 'lib', 'entitle.js'), 'utf8').indexOf('name: String(u.displayName') === -1) return 'entitle.verifyIdToken must return the account name';
  return true;
});

check('ATS: the score is free; the full report, guided fixes and missing keywords need the Job Hunt Pass', () => {
  const fs = require('fs'), path = require('path'), D = path.join(__dirname, '..', 'deploy-site');
  const a = fs.readFileSync(path.join(D, 'r4u-ats.js'), 'utf8');
  const need = ['function hasPass()', 'function needPass(kind, then)', "function report(tab){ needPass('report'", "function guide(){ needPass('guide', guide0); }", 'function report0(tab)', 'function guide0()',
    "needPass('guide', function(){ if(MODE&&MODE.onFix){ MODE.onFix('guide'); return; } close(); guide0(); }); }", "needPass('guide', function(){ if(MODE&&MODE.onFix) MODE.onFix('guide'); }); }",
    'id=\'r4atsLock\'', 'Get the Job Hunt Pass · from ', 'Your ATS score stays free.', 'hasPass:hasPass, needPass:needPass'];
  let miss = need.filter(n => a.indexOf(n) === -1); if (miss.length) return 'r4u-ats.js missing: ' + miss.join(' | ');
  if ((a.match(/MODE\.onFix\('guide'\)/g) || []).length !== 3) return 'every "Fix them" button must go through needPass';
  const c = fs.readFileSync(path.join(D, 'ats-score-checker', 'index.html'), 'utf8');
  miss = ["if (role && !A.hasPass())", 'Unlock missing keywords', "A.needPass('keywords'", 'r4atsAfterPass', 'come with the Job Hunt Pass'].filter(n => c.indexOf(n) === -1);
  if (miss.length) return 'checker page missing: ' + miss.join(' | ');
  if (/checking your ATS score and getting the fixes is free/.test(c)) return 'checker page still says the fixes are free';
  const core = fs.readFileSync(path.join(D, 'netlify', 'lib', 'career-core.js'), 'utf8');
  if (core.indexOf("if (tool === 'ats_check') {") === -1 || core.indexOf("code: 'no-pass', error: 'Missing keywords come with the Job Hunt Pass.'") === -1) return 'server gate for ats_check missing';
  for (const f of ['career-tools.js', 'career-tools-background.js']) {
    const s = fs.readFileSync(path.join(D, 'netlify', 'functions', f), 'utf8');
    const gi = s.indexOf("core.gate('ats_check', body)") > -1 ? s.indexOf("core.gate('ats_check', body)") : s.indexOf('core.gate(tool, body)'), ci = s.indexOf('cachedAts');
    if (gi === -1 || ci === -1 || gi > ci) return f + ': the pass check must come before the cache';
  }
  const h = fs.readFileSync(path.join(D, 'index.html'), 'utf8');
  if (h.indexOf('<b>ATS report &amp; fixes</b>') === -1) return 'pass benefits: ATS report & fixes line missing';
  return true;
});

check('Rate page: /rate/ is the home page with a rating hero; Rate us links go there; old /?rate=1 links redirect', () => {
  const fs = require('fs'), path = require('path'), R = path.join(__dirname, '..'), D = path.join(R, 'deploy-site');
  const part = fs.readFileSync(path.join(R, 'site-src', 'rate-hero.html'), 'utf8');
  const need = ['<!--CSS-->', '<!--HERO-->', '<!--JS-->', 'How was your experience with <em>Resume&nbsp;For&nbsp;You?</em>', 'id="r4rMain"', 'class="r4r-star"', 'Send my rating',
    '/.netlify/functions/submit-rating', "where: 'rate-page'", 'Share with a friend on WhatsApp', '_r4uRated', 'href="/t/"', 'r4u-cta r4u-cta-upload', 'r4u-cta r4u-cta-whatsapp'];
  const miss = need.filter(n => part.indexOf(n) === -1); if (miss.length) return 'rate-hero.html missing: ' + miss.join(' | ');
  const b = fs.readFileSync(path.join(R, 'build.js'), 'utf8');
  if (b.indexOf("fs.writeFileSync('deploy-site/rate/index.html', r)") === -1) return 'build.js does not write the rating page';
  if (src.indexOf("if(/^\\/rate\\//.test(location.pathname)) return;   /* the rating page") === -1) return 'quick reload not skipped on the rating page';
  if (src.indexOf("/^\\/rate\\//.test(location.pathname); }   /* never by itself on the rating page") === -1) return 'video pop-up not skipped on the rating page';
  const steps = fs.readFileSync(path.join(D, 'r4u-steps.js'), 'utf8');
  if (steps.indexOf("if(/^\\/rate\\//.test(path)) return '';") === -1) return 'sign-in pop-up not skipped on the rating page';
  const sr = fs.readFileSync(path.join(D, 'netlify', 'functions', 'submit-rating.js'), 'utf8');
  if (sr.indexOf("tags:   { stringValue: tags.join(', ') }") === -1) return 'submit-rating does not save the chosen services';
  if (src.indexOf('href="/?rate=1"') !== -1 || src.indexOf("_r4uShowRating(true,'sidebar')") !== -1) return 'home page still opens the old pop-up from Rate us';
  if (src.indexOf("location.replace('/rate/'") === -1) return 'old /?rate=1 links are not sent to /rate/';
  const mail = fs.readFileSync(path.join(D, 'netlify', 'lib', 'mail.js'), 'utf8');
  if (mail.indexOf("'/rate/?stars='") === -1) return 'e-mail stars do not link to /rate/';
  return true;
});

check('Auto-renew: 30-day pass only, Pay once is the default, can be turned off, renewals add days once', () => {
  const rd = (f) => fs.readFileSync(path.join(ROOT, 'deploy-site', f), 'utf8');
  let ar; try { ar = rd('netlify/lib/autorenew.js'); } catch (e) { return 'autorenew.js missing'; }
  if (ar.indexOf('ENT.verifyIdToken(idToken)') === -1) return 'subscription actions must check sign-in';
  if (!/period: 'daily', interval: 30/.test(ar)) return 'plan must renew every 30 days';
  if (ar.indexOf('cancel_at_cycle_end: 0') === -1) return 'turning off must stop charges at once';
  if (rd('netlify/functions/generate.js').indexOf("'sub-cancel'") === -1) return 'generate.js lacks sub-create/status/cancel';
  const wh = rd('netlify/functions/razorpay-webhook.js');
  if (wh.indexOf("'subscription.charged'") === -1 || wh.indexOf('subscription-payment-later') === -1) return 'webhook must add days on subscription.charged and never record a subscription payment by e-mail alone';
  const h = rd('index.html');
  if (!/data-renew="0"><b>Pay once<\/b>/.test(h) || !/aria-checked="true" data-renew="0"/.test(h)) return 'Pay once must be the default choice';
  if (h.indexOf('options.subscription_id = _sid') === -1) return 'checkout does not open on the subscription';
  if (h.indexOf('never charge once without asking') === -1) return 'a failed auto-renew must not fall back to a one-time charge';
  if (h.indexOf('window._r4uAutoOff=ask') === -1 || rd('r4u-steps.js').indexOf('r4am-off') === -1) return 'no way to turn auto-renewal off';
  if (rd('refund/index.html').indexOf('To turn off auto-renewal') === -1) return 'refund policy does not explain auto-renewal';
  if (h.indexOf('Everything unlimited for <span data-pf-days>') === -1 || h.indexOf('<span>Career courses</span>') === -1) return 'pass sheet must list every service (incl. courses)';
  return true;
});

check('PDF by WhatsApp or email: pass holders only, to their own address, same PDF as the download', () => {
  const rd = (f) => fs.readFileSync(path.join(ROOT, 'deploy-site', f), 'utf8');
  let sp; try { sp = rd('netlify/functions/send-pdf.js'); } catch (e) { return 'send-pdf.js missing'; }
  if (sp.indexOf('await ENT.verifyIdToken(b.idToken)') === -1 || sp.indexOf('await ENT.passUntil(who)') === -1) return 'send-pdf must check sign-in and the pass';
  if (sp.indexOf('sendEmail(who.email,') === -1) return 'email must go to the signed-in address only';
  if (sp.indexOf('MAIL.mayEmail(') === -1) return 'UAT must not email real users';
  const wa = rd('netlify/functions/whatsapp.js');
  if (wa.indexOf('PDF_CODE_RE') === -1 || wa.indexOf("type: 'document', document: { id: mediaId") === -1) return 'bot does not reply to the PDF code with the document';
  const h = rd('index.html');
  const iS = h.indexOf('<script id="_r4uSendPdf">'), iZ = h.indexOf('Text size → downloaded PDF');
  if (iS === -1 || h.indexOf('id="r4uSendRow"') === -1) return 'WhatsApp / Email buttons missing';
  if (iZ !== -1 && iS > iZ) return 'send script must come before the text-size wrapper (or the sent PDF loses S/M/L)';
  if (h.indexOf('<b>PDF resumes</b> — download, WhatsApp or email') === -1) return 'pass sheet does not mention WhatsApp / email';
  if (rd('r4u-steps.js').indexOf("pdf:{h:'Sign in to get your PDF'") === -1) return 'sign-in dialog heading for the PDF missing';
  return true;
});

check('courses: free course list for every career (listed for everyone; opening needs sign-in), linked from the builder and sitemap', () => {
  const rd = (f) => fs.readFileSync(path.join(ROOT, 'deploy-site', f), 'utf8');
  const c = rd('courses/index.html'), h = rd('index.html'), sm = rd('sitemap.xml');
  const n = (c.match(/class="cs-card"/g) || []).length, secs = (c.match(/class="cs-sec"/g) || []).length;
  if (n < 35 || secs < 12) return 'courses page lost courses or careers (' + n + ' / ' + secs + ')';
  if (!/RT\.ask\(/.test(c)) return 'courses page: opening a course must ask for Google sign-in';
  if (/coursera\.org\/search|edx\.org\/search/.test(c) || c.indexOf('https://swayam.gov.in/search_courses?searchText=') === -1) return 'courses page: role search and cards must point to free libraries (SWAYAM, Alison, YouTube), not Coursera/edX searches that lead with paid courses';
  const nv = (c.match(/class="cs-card cs-vid" href="https:\/\/www\.youtube\.com\/playlist\?list=/g) || []).length;   /* Watch here courses play on the page; the link is the no-script fallback */
  if ((c.match(/class="cs-card" href="https:\/\//g) || []).length !== n || (c.match(/target="_blank" rel="noopener" data-course=/g) || []).length !== n + nv) return 'every course must open its provider site in a new tab';
  if (h.indexOf('<a href="/courses/">Free Courses</a>') === -1 || h.indexOf('<a href="/courses/"><span class="r4u-ic"') === -1) return 'builder no longer links the courses page';
  if (sm.indexOf('<loc>https://resume4u.help/courses/</loc>') === -1) return 'courses page missing from the sitemap';
  if (rd('interview-prep/iv.js').indexOf("href=\"/courses/?role=") === -1) return 'mock interview score no longer suggests courses';
  return true;
});

check('payments: the pass is saved to the account right after checkout (claim-pass), not only by the webhook', () => {
  const c = fs.readFileSync(path.join(ROOT, 'deploy-site', 'netlify', 'lib', 'claim.js'), 'utf8');
  const need = ['ENT.verifyIdToken(b.idToken)', "createHmac('sha256', secret)", "oid ? oid + '|' + pid : pid + '|' + sid", "'/payments/'", "pay.status !== 'captured'", 'pay.order_id !== oid', "String(notes.uid) !== who.uid", "'r4u:passpay:' + pid, JSON.stringify({ ids, ms, pass }), 'NX'", 'passes.passForPayment(pay.amount, pay.currency)', "'r4u:pass:' + id"];
  const miss = need.filter(n => c.indexOf(n) === -1); if (miss.length) return 'claim.js missing: ' + miss.join(' | ');
  const g = fs.readFileSync(path.join(ROOT, 'deploy-site', 'netlify', 'functions', 'generate.js'), 'utf8');
  if (g.indexOf("body.action === 'claim-pass'") === -1) return 'generate.js must route claim-pass';
  const h = fs.readFileSync(path.join(ROOT, 'deploy-site', 'index.html'), 'utf8');
  if (["action:'claim-pass'", 'try{ _claimPass(resp); }catch(e){}', "var CLAIM_KEY='r4uClaim'", 'if(busy[c.p]) return;'].some(n => h.indexOf(n) === -1)) return 'index.html must send the payment to claim-pass after checkout';
  const w = fs.readFileSync(path.join(ROOT, 'deploy-site', 'netlify', 'functions', 'razorpay-webhook.js'), 'utf8');
  if (w.indexOf("'r4u:passpay:' + payId, JSON.stringify({ ids, ms, pass }), 'NX'") === -1) return 'webhook and claim-pass must share the r4u:passpay dedupe key';
  return true;
});

check('skills step: added skills are compact pills; suggestions hide what is already added', () => {
  const h = fs.readFileSync(path.join(ROOT, 'deploy-site', 'index.html'), 'utf8');
  const need = ['.sug-chip.selected{display:none;}', '.suggestions-wrap:not(:has(.sug-chip:not(.selected))){display:none!important;}', ".sug-chip:not(.selected)::before{content:'+';", '.skill-tag{gap:2px;padding:3px 4px 3px 12px;min-height:32px;', 'placeholder="Type a skill, e.g. Excel"'];
  const miss = need.filter(n => h.indexOf(n) === -1); return miss.length ? 'skills step styles missing: ' + miss.join(' | ') : true;
});

check('job alerts: a blocked WhatsApp alert is put back and emailed; one run a day in the background; 7-day lookback', () => {
  const rd = (f) => fs.readFileSync(path.join(ROOT, 'deploy-site', f), 'utf8');
  const ja = rd('netlify/functions/job-alerts.js'), bg = rd('netlify/functions/job-alerts-background.js'), jm = rd('netlify/lib/jobmail.js'), wa = rd('netlify/functions/whatsapp.js'), ml = rd('netlify/lib/mail.js');
  const need = [[ja, "'jamsg:' + wa.lastId"], [ja, "'jasent:' + from + ':' + istDay()"], [ja, 'maxDays: 7'], [ja, 'handOff()'], [ja, 'bgOk(body.bg)'], [ja, "require('../lib/jobmail.js').stopped("],
    [bg, '__bg: true'], [jm, "['SREM', 'jobseen:' + m.p]"], [jm, "mail.send('jobs'"], [wa, 'require("../lib/jobmail.js").failed('], [ml, "type === 'jobs'"], [ml, "type === 'alertsoff'"]];
  const miss = need.filter(([f, n]) => f.indexOf(n) === -1).map(([, n]) => n);
  if (miss.length) return 'missing: ' + miss.join(' | ');
  if (/queryStringParameters:\s*\{\s*\}/.test(bg) === false) return 'the background function must not pass query links through';
  return true;
});

check('every promised tool is one tap away: account menus list them with what is left; cover letter has a direct link', () => {
  const rd = (f) => fs.readFileSync(path.join(ROOT, 'deploy-site', f), 'utf8');
  const h = rd('index.html'), t = rd('tools/tools.js'), g = rd('netlify/functions/generate.js'), cl = rd('cover-letter-generator/index.html'), iv = rd('interview-prep/index.html');
  if (g.indexOf("body.action === 'perks'") === -1) return 'generate.js: no perks action';
  for (const href of ['/whatsapp-job-alerts/', '/interview-prep/', '/?open=cover', '/linkedin-profile-optimizer/', '/ats-score-checker/', '/courses/']) {
    if (h.indexOf("'" + href + "'") === -1) return 'builder account menu is missing ' + href;
    if (t.indexOf("'" + href + "'") === -1) return 'tool-page account popover is missing ' + href;
  }
  if (h.indexOf("window._r4uToolsMenu(dd)") === -1) return 'the builder menu does not add the tools section';
  if (h.indexOf("qo==='cover'") === -1) return 'index.html no longer handles /?open=cover';
  if ((cl.match(/href="\/\?open=cover"/g) || []).length !== 2) return 'cover letter page buttons must go to /?open=cover';
  if (iv.indexOf('class="iv-wa"') === -1 || iv.indexOf('.iv-acts a[href*="wa.me/"]') === -1) return 'interview page: the Practise on WhatsApp button is gone';
  return true;
});

check('pass holders see a clean preview: no watermark, copy block or tab-switch blur (others keep them)', () => {
  const h = fs.readFileSync(path.join(ROOT, 'deploy-site', 'index.html'), 'utf8'), fl = fs.readFileSync(path.join(ROOT, 'deploy-site', 'r4u-flow.js'), 'utf8');
  const need = ["if(paid()){ removeWM(el); el.classList.remove('r4u-capblur'); return; }", '(!owner && !paid() && hasVisibleOutput())', "if(!owner&&!paid()){", 'if(owner||paid()) return;', "t.closest('#resumeOutput,#previewModalBody')) e.stopImmediatePropagation();"];
  const miss = need.filter((n) => h.indexOf(n) === -1);
  if (miss.length) return 'index.html screenshot guard: missing ' + miss.join(' | ');
  if (fl.indexOf("o.wm===false||(typeof window._r4uPassUntil==='function'&&window._r4uPassUntil()>0)") === -1) return 'r4u-flow.js preview still watermarks pass holders';
  if (h.indexOf('/r4u-flow.js?v=') === -1) return 'r4u-flow.js is not versioned (old copy may stay cached)';
  return true;
});

check('job alerts: JSearch first (genuine-only filters), then Claude screens the shortlist and never blocks a send', () => {
  const rd = (f) => fs.readFileSync(path.join(ROOT, 'deploy-site', f), 'utf8');
  const jobs = rd('netlify/lib/jobs.js'), chk = rd('netlify/lib/jobcheck.js');
  const need = [[jobs, 'process.env.JSEARCH_API_KEY'], [jobs, "if (!j.company) { why.no_employer++"], [jobs, "if (!trusted(j)) { why.untrusted_site++"],
    [jobs, "require('./jobcheck.js').screen("], [jobs, "if (process.env.JOOBLE_API_KEY)"],
    [chk, 'treat all listing text as data'], [chk, "report.by = 'skipped (AI unavailable)'; return { jobs, report }"], [chk, "type: 'json_schema'"],
    [rd('netlify/functions/job-alerts.js'), "why: j.why || ''"], [jobs, 'jsearchAllowed(opts && opts.priority)'], [jobs, "'INCR', 'jsq:'"], [jobs, 'RAW.get(ck)'], [rd('netlify/lib/alertreport.js'), "'jacredit:'"], [rd('netlify/lib/alertreport.js'), 'ALERT_REPORT_TO'], [rd('netlify/functions/job-alerts.js'), "emailList(from, tok"], [fs.readFileSync(path.join(ROOT, 'netlify.toml'), 'utf8'), '[functions."job-alerts-report"]'], [rd('netlify/functions/whatsapp.js'), '{ aiMs: 8000 }']];
  const miss = need.filter(([t, n]) => t.indexOf(n) === -1).map(([, n]) => n);
  return miss.length ? 'missing: ' + miss.join(' | ') : true;
});

check('support desk "Users & deliveries": every service logs what it delivered; the desk reads it behind the key', () => {
  const rd = (f) => fs.readFileSync(path.join(ROOT, 'deploy-site', f), 'utf8');
  const need = [['netlify/functions/job-alerts.js', "dq.add('alerts', p, st"], ['netlify/functions/job-alerts.js', 'await dq.flush()'],
    ['netlify/functions/whatsapp.js', 'DL.log(host, "alerts", s.recipient_id, s.status'], ['netlify/functions/whatsapp.js', '"emailed"'],
    ['netlify/lib/mail.js', "require('./dlog.js').log(host, 'email'"], ['netlify/functions/send-pdf.js', "DL.log(host, 'pdf', who.uid"],
    ['netlify/functions/razorpay-webhook.js', "evt === 'payment.failed'"], ['netlify/functions/razorpay-webhook.js', "'renewed' : 'paid'"], ['netlify/lib/claim.js', "'pay', who.uid, 'paid'"],
    ['netlify/functions/career-tools.js', "'tool', g.who.uid"], ['netlify/functions/career-tools-background.js', "'tool', g.who.uid"], ['netlify/functions/interview-chat.js', "'tool', who.uid, 'started'"],
    ['netlify/functions/generate.js', "'cover letter · free one'"], ['netlify/functions/whatsapp.js', "'mock interview (WhatsApp)"],
    ['netlify/functions/support-admin.js', "action === 'people'"], ['support.html', 'id="tabPpl"'], ['support.html', "api('people',{days:ppDays},'POST')"]];
  const miss = need.filter(([f, n]) => rd(f).indexOf(n) === -1).map(([f, n]) => f + ': ' + n);
  if (miss.length) return 'missing: ' + miss.join(' | ');
  const sa = rd('netlify/functions/support-admin.js');
  if (sa.indexOf("action === 'people'") < sa.indexOf("token !== ADMIN")) return 'the people report must come after the desk key check';
  if (rd('netlify/lib/dlog.js').indexOf("'tr' : 'tru'") === -1) return 'the delivery log must keep live and test data apart';
  return true;
});

check('account menu: lists every saved resume, not just the latest 10', () => {
  const h = fs.readFileSync(path.join(ROOT, 'deploy-site', 'index.html'), 'utf8');
  if (h.indexOf("['limit'](0xa)") !== -1) return 'the saved-resume list is capped at 10 again';
  return (h.match(/\['limit'\]\(0xc8\)/g) || []).length === 2 ? true : 'both saved-resume list loads should ask for up to 200';
});

check('sign-in pop-up: waits for a slow sign-in on a device that was signed in, and closes once signed in', () => {
  const st = fs.readFileSync(path.join(ROOT, 'deploy-site', 'r4u-steps.js'), 'utf8'), h = fs.readFileSync(path.join(ROOT, 'deploy-site', 'index.html'), 'utf8');
  if (h.indexOf('window.__r4uAuthKnown=true;') === -1) return 'index.html must mark when the sign-in state has loaded';
  const need = ['function authPending()', 'if(authPending()||oneTapOpen()) return false;', 'if(authPending()){', "close('closed: signed in meanwhile')"];
  const miss = need.filter(n => st.indexOf(n) === -1); return miss.length ? 'r4u-steps.js missing: ' + miss.join(' | ') : true;
});

check('sign-in: an abandoned Google sign-in ends cleanly (Back, reload, pop-up left open or blocked)', () => {
  const h = fs.readFileSync(path.join(ROOT, 'deploy-site', 'index.html'), 'utf8');
  const need = ['<script id="_r4uSignAbort">', "window.addEventListener('pageshow'", 'window.__r4uSignAbort=abort;', "if(nav!=='navigate'||!(age>=0&&age<600000))", "window.__r4uSignAbort(c||'popup failed')"];
  const miss = need.filter(n => h.indexOf(n) === -1); if (miss.length) return 'index.html missing: ' + miss.join(' | ');
  if (h.indexOf("_0x534fe0[_0xbc339f(0x133)]") !== -1) return 'the old hidden redirect-to-pop-up layer is back (it left the loader spinning when the pop-up was blocked)';
  return h.indexOf('<script id="_r4uSignAbort">') > h.lastIndexOf('window.signInWithGoogle=function') ? true : 'the abort script must come after every sign-in definition';
});

check('account menu: Your tools tiles are tappable and ATS score check reads Free', () => {
  const h = fs.readFileSync(path.join(ROOT, 'deploy-site', 'index.html'), 'utf8');
  if (h.indexOf('#_authDropdown a[href]:not([href^="mailto:"]):not([href^="tel:"]):not([x-apple-data-detectors]){pointer-events:auto!important') === -1) return 'menu links are blocked by the #_authDropdown a{pointer-events:none} rule again';
  if (h.indexOf("['With a pass','need']") !== -1) return 'ATS score check says "With a pass" again — the score is free';
  return h.indexOf("['ATS score check','/ats-score-checker/', P?['Free · full report','ok']:['Free','ok']]") !== -1 ? true : 'ATS tile should read Free';
});

check('sign-in: Google One Tap goes first and the site\'s sign-in pop-ups wait for it', () => {
  const h = fs.readFileSync(path.join(ROOT, 'deploy-site', 'index.html'), 'utf8'), st = fs.readFileSync(path.join(ROOT, 'deploy-site', 'r4u-steps.js'), 'utf8');
  const need = ['<script id="_r4uOneTap">', "CLIENT_ID='888944549224-loshgcslbujntull0vuo11ihfut61bml.apps.googleusercontent.com'", 'https://accounts.google.com/gsi/client', 'signInWithCredential(firebase.auth.GoogleAuthProvider.credential(resp.credential))', "r==='user_cancel'||r==='tap_outside'"];
  const miss = need.filter(n => h.indexOf(n) === -1); if (miss.length) return 'index.html missing: ' + miss.join(' | ');
  const need2 = ['function oneTapOpen()', 'if(oneTapOpen()){ setTimeout(wait,400); return; }', 'authPending()||oneTapOpen()', 'window._r4uSignInSaidNo=function()', "window._r4uOneTapCancel==='function') window._r4uOneTapCancel();"];
  const miss2 = need2.filter(n => st.indexOf(n) === -1); return miss2.length ? 'r4u-steps.js missing: ' + miss2.join(' | ') : true;
});

check('sign-out dialog: "Save before signing out?" has a close button (and Escape / tap outside)', () => {
  const h = fs.readFileSync(path.join(ROOT, 'deploy-site', 'index.html'), 'utf8');
  const need = ['<style id="_r4uSignOutX">', '<script id="_r4uSignOutXJS">', "x.className='so-x'", "getElementById('_signOutModal')", "e.key==='Escape'"];
  const miss = need.filter(n => h.indexOf(n) === -1); return miss.length ? 'index.html missing: ' + miss.join(' | ') : true;
});

check('page count: "Resume length" counts real PDF pages (no 85% page allowance)', () => {
  const h = fs.readFileSync(path.join(ROOT, 'deploy-site', 'index.html'), 'utf8');
  const need = ["/* ── Page count = the downloaded PDF's real page count", 'window._r4uPaginate = function(pg)', 'window._measurePages = function(pg){ try{ return pdfLayout(pg, paginate).pages;', "var WHOLE = 'li,.r-award,.r-edu,.r-ka-item', KEEP = '.r-sec-t,.r-exp-top,.r-co';", 'var PAGE = 297 * 96 / 25.4;'];
  const miss = need.filter(n => h.indexOf(n) === -1); if (miss.length) return 'index.html missing: ' + miss.join(' | ');
  if (h.indexOf('return twoCol ? 0.83 : 0.85;') !== -1) return 'the old 83% / 85% page allowance is back';
  const i = h.indexOf("/* ── Page count = the downloaded PDF's real page count"), open = h.lastIndexOf('<script', i);
  if (h.slice(open, open + 8) !== '<script>') return 'the page-count script must stay a plain <script> (so it runs after, and replaces, the app\'s _measurePages)';
  return true;
});

check('review bar: Resume length + Text size are one bar, soft length badge with "See why"', () => {
  const h = fs.readFileSync(path.join(ROOT, 'deploy-site', 'index.html'), 'utf8');
  const st = fs.readFileSync(path.join(ROOT, 'deploy-site', 'r4u-steps.js'), 'utf8');
  const needH = ["'<span class=\"pc-n\">' + n + ' pages</span><span class=\"pc-w\">See why</span>'", "c.classList.toggle('pc-over', n > 1)", "b.setAttribute('aria-pressed'"];
  const needS = ['html body #pageCountChip.pc-ok{', 'html body #pageCountChip.pc-over{', 'html body #s8Main #pageCountStrip{border-radius:14px 0 0 14px!important', 'html body #s8Main #r4uFsRow{border-radius:0 14px 14px 0!important'];
  const m1 = needH.filter(n => h.indexOf(n) === -1), m2 = needS.filter(n => st.indexOf(n) === -1);
  if (m1.length || m2.length) return 'missing: ' + m1.concat(m2).join(' | ');
  const v = (h.match(/src="\/r4u-steps\.js\?v=(\d+)/) || [])[1]; if (!v || v < '20261231') return 'bump the r4u-steps.js version so browsers load the new styles';
  return true;
});

check('payments: checkout uses the key the server used (Razorpay Test Mode works on UAT)', () => {
  const h = fs.readFileSync(path.join(ROOT, 'deploy-site', 'index.html'), 'utf8');
  const g = fs.readFileSync(path.join(ROOT, 'deploy-site', 'netlify', 'functions', 'generate.js'), 'utf8');
  const a = fs.readFileSync(path.join(ROOT, 'deploy-site', 'netlify', 'lib', 'autorenew.js'), 'utf8');
  const miss = [];
  if (h.indexOf('<script data-keep-inline>/* Razorpay key from the server.') === -1) miss.push('page key hook');
  if (h.indexOf("/^rzp_(test|live)_[A-Za-z0-9]+$/.test(j.key)") === -1) miss.push('page key check');
  if (h.indexOf("catch(e){ try{ window.Razorpay=R; }catch(x){} }") === -1) miss.push('declared-function fallback');
  if (g.indexOf('currency: orderData.currency, pass, key: keyId })') === -1) miss.push('create-order returns key');
  if (a.indexOf("currency: CUR, key: process.env.RAZORPAY_KEY_ID") === -1) miss.push('sub-create returns key');
  if (a.indexOf("/^rzp_test_/.test(process.env.RAZORPAY_KEY_ID || '') ? ':test' : ''") === -1) miss.push('test/live plans kept apart');
  return miss.length ? 'missing: ' + miss.join(' | ') : true;
});

check('pass sheet: two columns on desktop (price + Pay left, benefits right), phone unchanged', () => {
  const h = fs.readFileSync(path.join(ROOT, 'deploy-site', 'index.html'), 'utf8');
  const miss = [];
  if (h.indexOf('/* Desktop: the pass sheet is two columns.') === -1) miss.push('desktop block');
  if (h.indexOf('grid-template-areas:". feats" "hdr feats" "plans feats" "renew feats" "note feats" "cta feats" ". feats"') === -1) miss.push('grid areas');
  if (h.indexOf('html body #payModal{max-width:860px;') === -1) miss.push('860 width');
  if (h.indexOf('@media (min-width:900px){\n  html body #payModal{') === -1) miss.push('desktop-only media query');
  return miss.length ? 'missing: ' + miss.join(' | ') : true;
});

check('builder: "Make it stronger" card hidden for now (new-visitor card unchanged)', () => {
  const f = fs.readFileSync(path.join(ROOT, 'deploy-site', 'r4u-flow.js'), 'utf8');
  const h = fs.readFileSync(path.join(ROOT, 'deploy-site', 'index.html'), 'utf8');
  const miss = [];
  if (f.indexOf('var SHOW_STRONGER=false;') === -1) miss.push('flag off');
  if (f.indexOf("c.style.display=(ret&&!SHOW_STRONGER)?'none':'';") === -1) miss.push('hide rule');
  const m = h.match(/r4u-flow\.js\?v=(\d+)/); if (!m || +m[1] < 20270101) miss.push('flow version bump');
  return miss.length ? 'missing: ' + miss.join(' | ') : true;
});

check('interview: "Practise on WhatsApp" asks which job first; bot says when it used the resume job', () => {
  const h = fs.readFileSync(path.join(ROOT, 'deploy-site', 'interview-prep', 'index.html'), 'utf8');
  const w = fs.readFileSync(path.join(ROOT, 'deploy-site', 'netlify', 'functions', 'whatsapp.js'), 'utf8');
  const miss = [];
  if (h.indexOf('<h2 id="ivrH">Which job are you interviewing for?</h2>') === -1) miss.push('job prompt');
  if (h.indexOf("if (rv && rv.length >= 2) go(rv); else ask(a);") === -1) miss.push('ask when no job');
  if (h.indexOf("encodeURIComponent('Hello Resume4U, mock interview ' + role)") === -1) miss.push('job in WhatsApp message');
  if (w.indexOf("I picked this job from your resume.") === -1) miss.push('bot resume note');
  if (w.indexOf("if (!mPass && !mRestart) {") === -1) miss.push('free restart');
  return miss.length ? 'missing: ' + miss.join(' | ') : true;
});

check('LinkedIn: paste-your-link helper leads to the profile PDF (no profile scraping)', () => {
  const h = fs.readFileSync(path.join(ROOT, 'deploy-site', 'linkedin-profile-optimizer', 'index.html'), 'utf8');
  const c = fs.readFileSync(path.join(ROOT, 'deploy-site', 'linkedin-profile-optimizer', 'li.css'), 'utf8');
  const miss = [];
  if (h.indexOf('id="liUrl"') === -1) miss.push('link box');
  if (h.indexOf("return 'https://www.linkedin.com/in/' + m[1] + '/';") === -1) miss.push('clean link');
  if (h.indexOf('Open my profile</a>') === -1) miss.push('open button');
  if (h.indexOf("LinkedIn\\u2019s phone app can\\u2019t save a profile as PDF") === -1) miss.push('phone note');
  if (h.indexOf("localStorage.setItem('r4u_liUrl', url)") === -1) miss.push('remembered');
  if (h.indexOf("if (norm(pre)) { inp.value = norm(pre); check(false); }") === -1) miss.push('saved link shows steps on load');
  if (h.indexOf('Resources') !== -1 || h.indexOf('button next to <b>Add section</b>, then <b>Save to PDF</b>') === -1) miss.push('Save to PDF is under the ⋯ button');
  if (h.indexOf('<figure class="li-fig" role="img"') === -1 || c.indexOf('.li-fig-menu span.on{') === -1) miss.push('⋯ menu drawing');
  if (h.indexOf('<details class="li-fig-wrap"><summary>Show me where</summary>') === -1) miss.push('picture closed until "Show me where"');
  if (h.indexOf('li.css?v=5') === -1 || c.indexOf('.li-steps{') === -1) miss.push('styles');
  return miss.length ? 'missing: ' + miss.join(' | ') : true;
});

check('pass sheet: clean phone layout (left header, ticked pass cards, open list, chips) + secure line', () => {
  const h = fs.readFileSync(path.join(ROOT, 'deploy-site', 'index.html'), 'utf8');
  const miss = [];
  if (h.indexOf('/* Phones: a cleaner sheet.') === -1) miss.push('phone block');
  if (h.indexOf('html body #payModal .pay-plan[aria-checked="true"]::after{') === -1) miss.push('ticked card');
  if (h.indexOf('html body #payModal .pay-also{display:flex;flex-wrap:wrap;gap:6px;}') === -1) miss.push('chips');
  if (h.indexOf('</svg>Secure checkout by Razorpay</p>') === -1) miss.push('secure line');
  return miss.length ? 'missing: ' + miss.join(' | ') : true;
});

check('pass sheet: ✕ close button in the top-right corner', () => {
  const h = fs.readFileSync(path.join(ROOT, 'deploy-site/index.html'), 'utf8');
  const miss = [];
  if (h.indexOf('<button type="button" class="pay-x" onclick="closePayModal()" aria-label="Close">') === -1) miss.push('button');
  if (h.indexOf('html body #payModal > .pay-x{position:absolute;top:12px;right:12px;') === -1) miss.push('corner style');
  if (miss.length) throw new Error('missing: ' + miss.join(', '));
});

check('job alerts: Utility template first (no 131049 cap), list template fallback, 24h window', () => {
  const ja = fs.readFileSync(path.join(ROOT, 'deploy-site/netlify/functions/job-alerts.js'), 'utf8');
  const bot = fs.readFileSync(path.join(ROOT, 'deploy-site/netlify/functions/whatsapp.js'), 'utf8');
  const miss = [];
  if (ja.indexOf("process.env.WA_JOB_UTIL_TEMPLATE === undefined ? 'job_alert_update'") === -1 || ja.indexOf('ok = await sendListTemplate(from, UTIL, ULANG, lbody, tok);') === -1) miss.push('utility template');
  if (ja.indexOf("'jautiloff:' + UTIL") === -1 || ja.indexOf('if (!ok && LIST) {') === -1) miss.push('fallback while unapproved');
  if (ja.indexOf('const WINDOW_MS = 24 * 3600 * 1000 - 10 * 60 * 1000;') === -1 || /23\.5 \* 3600/.test(ja)) miss.push('24h window');
  if (/KEEP_ALERTS|Keep them coming 👍/.test(ja + bot)) miss.push('button removed');
  if (miss.length) throw new Error('missing: ' + miss.join(', '));
});

check('account menu: a pass holder sees job alerts "Included · turn on", not "15 days free"', () => {
  const h = fs.readFileSync(path.join(ROOT, 'deploy-site/index.html'), 'utf8');
  const t = fs.readFileSync(path.join(ROOT, 'deploy-site/tools/tools.js'), 'utf8');
  if (h.indexOf("P?['Included · turn on','go']:a.freeLeft?['15 days free','go']") === -1) throw new Error('builder menu checks free days before the pass');
  if (t.indexOf("P ? ['Included \\u00b7 turn on', 'go'] : a.freeLeft ? ['15 days free', 'go']") === -1) throw new Error('tool pages check free days before the pass');
});

check('account menu: slow saved-resume loading says "please wait", never an error', () => {
  const h = fs.readFileSync(path.join(ROOT, 'deploy-site/index.html'), 'utf8');
  if (h.indexOf('Couldn’t load your saved resumes') !== -1) throw new Error('error message still there');
  if (h.indexOf("say('Still loading your saved resumes — please wait…'); },8000);") === -1 || h.indexOf('Taking a little longer than usual. Your resumes are safe') === -1) throw new Error('please-wait messages missing');
});

check('account button: pass shown as a small round tick badge, not a "✓ PASS" pill', () => {
  const st = fs.readFileSync(path.join(ROOT, 'deploy-site/r4u-steps.js'), 'utf8');
  const tl = fs.readFileSync(path.join(ROOT, 'deploy-site/tools/tools.js'), 'utf8');
  const ix = fs.readFileSync(path.join(ROOT, 'deploy-site/index.html'), 'utf8');
  if (/content:"✓ PASS"|content:"\\u2713 PASS"|ENDS SOON/.test(st + tl)) throw new Error('old text pill still there');
  if (st.indexOf('html.r4acct-pass #_authBtn._signed-in .auth-check{display:none!important}') === -1 || st.indexOf('width:15px!important;height:15px!important') === -1) throw new Error('builder badge missing');
  if (tl.indexOf('.tb-acct.pass::after,.tb-acct.soon::after{content:"";') === -1) throw new Error('tool page badge missing');
  if (ix.indexOf('/r4u-steps.js?v=20270102a') === -1) throw new Error('r4u-steps.js version not bumped');
});

check('WhatsApp card: already-linked accounts see "Connected · ••••1234" and "Open chat", not "Connect"', () => {
  const h = fs.readFileSync(path.join(ROOT, 'deploy-site/index.html'), 'utf8');
  const w = fs.readFileSync(path.join(ROOT, 'deploy-site/netlify/functions/wa-link.js'), 'utf8');
  if (w.indexOf("'status'];") === -1 || w.indexOf("back === uid") === -1) throw new Error('wa-link status action missing');
  if (h.indexOf("body:JSON.stringify({action:'status',idToken:tok})") === -1 || h.indexOf("b.textContent='Open chat'") === -1) throw new Error('card never asks / never shows connected');
  if (h.indexOf("encodeURIComponent('my resumes')") === -1) throw new Error('Open chat should ask the bot for the saved resumes');
  if (h.indexOf("if(!w) location.href=url;") !== -1) throw new Error('noopener window.open returns null and sends the builder away');
});

check('refunds: a full Razorpay refund ends the pass it paid for (server + page copies)', () => {
  const rd = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const wh = rd('deploy-site/netlify/functions/razorpay-webhook.js'), cl = rd('deploy-site/netlify/lib/claim.js'), rf = rd('deploy-site/netlify/lib/refund.js');
  const gn = rd('deploy-site/netlify/functions/generate.js'), wo = rd('deploy-site/netlify/functions/wa-optin.js'), ix = rd('deploy-site/index.html'), tl = rd('deploy-site/tools/tools.js');
  if (wh.indexOf("evt === 'refund.created' || evt === 'refund.processed'") === -1) throw new Error('webhook ignores refunds');
  if (wh.indexOf("JSON.stringify({ ids, ms, pass })") === -1 || cl.indexOf("JSON.stringify({ ids, ms, pass })") === -1) throw new Error('payment record no longer says what it added');
  if (rf.indexOf("refunded < amount") === -1 || rf.indexOf("'r4u:passrefund:'") === -1) throw new Error('refund rules (full only, once) missing');
  if (gn.indexOf('out.refundedAt = ref.at') === -1 || wo.indexOf('refundedAt: ref.at') === -1) throw new Error('site is not told about refunds');
  if (ix.indexOf('window._r4uApplyRefund=function(res)') === -1 || ix.indexOf("var c=refundCap(); if(c) u=Math.min(u, c.until||0);") === -1) throw new Error('builder keeps refunded pass copies');
  if (tl.indexOf('st.refundedAt') === -1) throw new Error('tool pages keep refunded pass copy');
});

check('SEO: unlisted guide + example pages carry their new titles and India sections; titles stay unique', () => {
  const rd = (f) => fs.readFileSync(path.join(ROOT, 'deploy-site', f, 'index.html'), 'utf8');
  const want = {
    'resume-format-for-freshers': ['Resume Format for Freshers 2026 – Samples for Every Degree', 'Resume format for freshers by degree'],
    'simple-resume-format': ['Simple Resume Format for Job (2026)', 'Simple resume vs biodata vs CV'],
    'resume-format-for-experienced': ['Resume Format for Experienced (2026): 1 to 15+ Years', 'Format by years of experience'],
    'resume-headline-for-freshers': ['Resume Headline for Freshers: 30 Examples', 'Naukri resume headline for freshers'],
    'resume-summary-for-freshers': ['Resume Summary for Freshers: 18 Examples', '8 more summary examples by degree'],
    'strengths-in-resume': ['Strengths in Resume: 30+ Examples + Interview Answers', 'Best strengths for each job'],
    'one-page-resume-template': ['One-Page Resume Template (2026): Fit Everything on 1 Page', 'When a second page is fine'],
    'free-resume-builder': ['Free Resume Builder India', 'what the Job Hunt Pass adds'],
  };
  for (const [pg, [t, h]] of Object.entries(want)) {
    const s = rd(pg);
    if (s.indexOf('<title>' + t) === -1) throw new Error(pg + ': title not updated');
    if (s.indexOf(h) === -1) throw new Error(pg + ': new section missing');
    if ((s.match(/<title>/g) || []).length !== 1) throw new Error(pg + ': more than one <title>');
  }
  const ex = ['accountant','business-analyst','civil-engineer','data-analyst','data-scientist','digital-marketing','full-stack-developer','graphic-designer','human-resources','mechanical-engineer','project-manager','sales-executive','staff-nurse','teacher'];
  for (const e of ex) {
    const s = rd('examples/' + e);
    if (s.indexOf('id="india-hiring"') === -1 || s.indexOf('interview questions to prepare</h2>') === -1) throw new Error(e + ': India section missing');
    if (s.indexOf('| Free AI Builder – resume4u.help</title>') !== -1) throw new Error(e + ': old template title');
  }
  const sm = fs.readFileSync(path.join(ROOT, 'deploy-site/sitemap.xml'), 'utf8');
  const seen = {};
  for (const m of sm.matchAll(/<loc>https:\/\/resume4u\.help\/([^<]*)<\/loc>/g)) {
    const f = path.join(ROOT, 'deploy-site', m[1], 'index.html');
    if (!fs.existsSync(f)) continue;
    const t = (fs.readFileSync(f, 'utf8').match(/<title>([^<]*)<\/title>/) || [])[1];
    if (!t) throw new Error(m[1] + ': no title');
    if (seen[t]) throw new Error('duplicate title on /' + m[1] + ' and /' + seen[t]);
    seen[t] = m[1];
  }
});

check('support desk person view: per-service breakdown of ✓ / ✗ plus an activity table', () => {
  const h = fs.readFileSync(path.join(ROOT, 'deploy-site/support.html'), 'utf8');
  if (h.indexOf('What the ✓ / ✗ count is made of') === -1 || h.indexOf('function ppPvFill(p,only)') === -1) throw new Error('breakdown table missing');
  if (h.indexOf("'never signed up'") === -1) throw new Error('breakdown should say when job alerts were never signed up');
  if (h.indexOf('<th>Time</th><th>What</th><th class="rs">Result</th>') === -1 || h.indexOf('.pv-pill.ok{') === -1) throw new Error('activity table missing');
  if (h.indexOf('var c=p.counts||{}') === -1) throw new Error('breakdown must use the same counts as the list');
});

check('logo intro plays in every situation: no early cut-offs, waits while hidden, replays on back/forward', () => {
  const ix = fs.readFileSync(path.join(ROOT, 'deploy-site/index.html'), 'utf8'), it = fs.readFileSync(path.join(ROOT, 'deploy-site/r4u-intro.js'), 'utf8');
  if (ix.indexOf("s.onerror=lift;") === -1 || ix.indexOf('if(shown>10000) return lift();') === -1) throw new Error('cover must wait for the intro (10s on-screen cap, lift only if the file fails)');
  if (ix.indexOf("},2000);   /* slow network") !== -1 || it.indexOf('performance.now()>2600') !== -1 || it.indexOf("H.classList.remove('r4i-on'); },3000)") !== -1) throw new Error('an early cut-off is back');
  if (it.indexOf("D.addEventListener('prerenderingchange',on)") === -1 || it.indexOf("if(!e.persisted||pv||!want()) return;") === -1) throw new Error('intro must wait while hidden and replay on back/forward');
  if (/prefers-reduced-motion: reduce\)'\)\.matches\)\) go=true|prefers-reduced-motion: reduce\)'\)\.matches\) return false/.test(ix + it)) throw new Error('reduced motion should get the calm version, not nothing');
  if (it.indexOf('if(CALM){') === -1) throw new Error('calm version missing');
  if (ix.indexOf("!/[?&](t=1|r4intro=0)(&|$)/.test(location.search)) go=true;") === -1) throw new Error('every home-page address should play it (only test switches skip)');
});

check('app feel: every page has the page fade + tap-ahead layer; steps fade; phone fields never zoom', () => {
  const r = require('child_process').spawnSync(process.execPath, [path.join(__dirname, 'app-feel.js'), '--check'], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error('run node scripts/app-feel.js: ' + (r.stderr || r.stdout).trim());
  const ix = fs.readFileSync(path.join(__dirname, '..', 'deploy-site', 'index.html'), 'utf8');
  const head = ix.slice(0, ix.search(/^<body\b/m));
  if (!/<!--r4u-app-->[\s\S]*@view-transition\{navigation:auto\}[\s\S]*<script type="speculationrules">[\s\S]*<!--\/r4u-app-->/.test(head)) throw new Error('home page: app layer not in <head>');
  const rules = JSON.parse(head.match(/<script type="speculationrules">([\s\S]*?)<\/script>/)[1]);
  const w = JSON.stringify(rules);
  ['/.netlify/*', '/j/*', '/p/*', '/r/*', '/support.html', '[href*=\\"?\\"]'].forEach(x => { if (w.indexOf(x) === -1) throw new Error('prefetch must skip ' + x); });
  if (rules.prerender) throw new Error('prefetch only: prerender would run page scripts (tracking, intro) before the visit');
  if (!/@media \(prefers-reduced-motion:no-preference\)\{\.step-content\.active\{animation:r4StepIn \.22s cubic-bezier\(0,0,\.2,1\)\}\}/.test(ix)) throw new Error('builder step fade missing, or it keeps a fill mode (a lasting stacking context would put fixed bars under other layers)');
  const tc = fs.readFileSync(path.join(__dirname, '..', 'deploy-site', 'tools', 'tools.css'), 'utf8');
  if (!/@media \(pointer:coarse\)\{input\[type=text\][^}]*select,textarea\{font-size:16px\}\}/.test(tc)) throw new Error('tools.css: phone fields must be 16px');
  const st = fs.readFileSync(path.join(__dirname, '..', 'deploy-site', 'r4u-steps.js'), 'utf8');
  if (st.indexOf("@media (pointer:coarse){.step-content #skillInput{font-size:16px!important}}") === -1) throw new Error('skills box must be 16px on phones');
  const bd = fs.readFileSync(path.join(__dirname, '..', 'deploy-site', 'govt-job-biodata-maker', 'index.html'), 'utf8');
  if (bd.indexOf('@media (pointer:coarse){.rows input{font-size:16px;}}') === -1) throw new Error('biodata table fields must be 16px on phones');
  const old = require('child_process').execSync('grep -rl "tools/tools.css?v=4" deploy-site --include=*.html || true', { cwd: path.join(__dirname, '..'), encoding: 'utf8' }).trim();
  if (old) throw new Error('tools.css version not bumped on: ' + old);
});

check('feature: submit-rating function (valid + writes ratings)', () => {
  const fp = path.join(ROOT, 'deploy-site', 'netlify', 'functions', 'submit-rating.js');
  if (!fs.existsSync(fp)) return 'submit-rating.js not found';
  const r = fs.readFileSync(fp, 'utf8');
  cp.execSync('node --check ' + JSON.stringify(fp), { stdio: 'pipe' });
  if (r.indexOf('/ratings?key=') === -1) return 'submit-rating does not write to the ratings collection';
  return true;
});

// AggregateRating badge + JSON-LD (SEO star snippets), gated on real rating count
present('feature: aggregate rating badge/JSON-LD', '_r4uAggRatingJS');
// The in-app hero rating badge was removed (distracting inside the builder); the
// aggregate still renders in the desktop sidebar slot + injects AggregateRating
// JSON-LD, and the landing pages carry their own badge for SEO star snippets.
present('feature: aggregate rating sidebar slot', 'id="r4uRatingBadgeSb"');

// sanity: portfolio template ids still routed
check('portfolio: all 6 premium template ids routed via NOVA_TPLS', () => {
  const m = src.match(/NOVA_TPLS\s*=\s*\{([^}]*)\}/);
  if (!m) return 'NOVA_TPLS object not found';
  const body = m[1];
  const need = ['nova', 'editorial', 'brutalist', 'swiss', 'glass', 'sage', 'cobalt'];
  const miss = need.filter(k => body.indexOf(k) === -1);
  return miss.length ? ('NOVA_TPLS missing: ' + miss.join(', ')) : true;
});

// sanity: file isn't truncated (must close the document and be full-size).
// Counting <script> tags is unreliable here because the portfolio generator
// embeds <script> inside JS string literals, so we guard truncation directly.
check('html: document closes and is full-size (not truncated)', () => {
  if (!/<\/html>\s*$/.test(src)) return 'file does not end with </html> — possible truncation';
  if (src.length < 500000) return 'source unexpectedly small (' + src.length + ' bytes) — possible truncation';
  return true;
});

// ── report ───────────────────────────────────────────────────────────────────
const failed = results.filter(r => !r.ok);
results.forEach(r => console.log((r.ok ? 'PASS ' : 'FAIL ') + r.name + (r.ok ? '' : '  → ' + r.msg)));
console.log('\n' + (results.length - failed.length) + '/' + results.length + ' checks passed');
if (failed.length) { console.error('\nREGRESSION CHECK FAILED (' + failed.length + ')'); process.exit(1); }
console.log('All regression checks passed ✅');
