const fs = require('fs');

let html = fs.readFileSync('deploy-site/index.html', 'utf8');

// Stamp the build id (git commit + UTC build time) so the deployed page can show
// which build is live — invaluable for telling "latest" from "browser-cached".
// Netlify exposes the commit SHA via COMMIT_REF.
const buildId = ((process.env.COMMIT_REF || '').slice(0, 7) || 'local') +
                ' · ' + new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
html = html.replace(/__BUILD_ID__/g, buildId);
console.log('✅ Build id: ' + buildId);

try {
  const JavaScriptObfuscator = require('javascript-obfuscator');
  let count = 0;
  html = html.replace(/<script>([\s\S]*?)<\/script>/g, (match, js) => {
    if (js.trim().length < 200) return match;
    // Skip blocks that are already obfuscated — any block whose first 100 chars
    // contain a hex-style _0x identifier (all obfuscator output has this).
    if (/_0x[0-9a-f]{3,}/i.test(js.trim().slice(0, 100))) return match;
    try {
      const result = JavaScriptObfuscator.obfuscate(js, {
        compact: true,
        controlFlowFlattening: false,
        deadCodeInjection: false,
        debugProtection: false,
        disableConsoleOutput: false,
        identifierNamesGenerator: 'hexadecimal',
        // Each <script> block is obfuscated INDEPENDENTLY, so each one generates its
        // own hex-named string-array + decoder helpers (e.g. _0x39d2). All blocks are
        // then concatenated into app.js sharing one global scope — so if two blocks
        // happen to generate the SAME helper name, the second's declaration clobbers
        // the first's string array and its lookups return undefined → a runtime
        // "reading 'charAt'" crash that kills every block after it. Because the
        // generator is unseeded this collided only on some builds, randomly breaking
        // features (text size, reorder, undo, restore-to-step-7, the CTA count…) on
        // whichever deploy lost the dice roll. A per-block prefix makes every block's
        // generated identifiers unique, so cross-block collisions are impossible.
        identifiersPrefix: 'b' + count + '_',
        renameGlobals: false,
        selfDefending: false,
        stringArray: true,
        stringArrayEncoding: ['base64'],
        stringArrayThreshold: 0.5,
        transformObjectKeys: false,
        unicodeEscapeSequence: false
      }).getObfuscatedCode();
      count++;
      // Escape </script> so the HTML parser doesn't close the tag early.
      // In JS strings <\/script> == </script> at runtime; only the HTML parser cares.
      const safe = result.replace(/<\/script>/gi, '<\\/script>');
      return `<script>${safe}</script>`;
    } catch(e) {
      return match;
    }
  });
  console.log(`✅ Obfuscated ${count} script block(s)`);
} catch(e) {
  console.log('⚠️  javascript-obfuscator not available, deploying as-is:', e.message);
}

// ── Externalise the id'd feature <script> blocks into a deferred idd.js ─────────
// The _r4u* feature blocks carry an `id` attribute used only as a human label
// (none are referenced by getElementById, querySelector or CSS), which exempts
// them from the attribute-less externalisation below — so they otherwise ship
// inline and parser-block: the HTML parser stops to compile+run each one (~330KB
// in all, most near end-of-body) during the initial parse. Moving them into one
// deferred file that loads BEFORE app.js removes them from the document (smaller,
// cacheable HTML; the parser runs straight through) while preserving execution
// order exactly: deferred scripts run in document order, so idd.js (emitted here,
// before the app.js tag) runs first — matching today's "id'd blocks run, then the
// main app" ordering. Safe to defer: none use document.write, and the single
// order-sensitive block (_r4uPerfPause, which must wrap setInterval before the app
// schedules timers) is first in the document and so stays first in idd.js, ahead
// of app.js. JSON-LD (type=application/ld+json) and src'd scripts stay inline.
try {
  const crypto = require('crypto');
  const idScripts = [];
  html = html.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi, (m, attrs, body) => {
    if (!/\bid\s*=/.test(attrs)) return m;                                 // not an id'd block
    if (/\bsrc\s*=/.test(attrs)) return m;                                 // external ref (e.g. firebase)
    if (/type\s*=\s*["']application\/(ld\+)?json/i.test(attrs)) return m;  // JSON-LD stays inline
    idScripts.push(body);
    return '';
  });
  if (idScripts.length) {
    const iddJs = idScripts.join('\n;\n');
    fs.writeFileSync('deploy-site/idd.js', iddJs);
    const hash = crypto.createHash('sha1').update(iddJs).digest('hex').slice(0, 10);
    const tag = `<script defer src="/idd.js?v=${hash}"></script>\n`;
    const bi = html.lastIndexOf('</body>');
    html = (bi >= 0) ? html.slice(0, bi) + tag + html.slice(bi) : html + tag;
    console.log(`✅ Externalised ${idScripts.length} id'd feature block(s) → idd.js (${(iddJs.length / 1024).toFixed(0)}KB, v=${hash})`);
  }
} catch (e) {
  console.log('⚠️  id-script externalisation skipped (deploying inline):', e.message);
}

// ── Externalise all inline JS into one deferred, cacheable app.js ──────────────
// The page ships a large amount of inline JS the browser must parse before first
// paint. Moving it (after obfuscation) into a single deferred external file shrinks
// the HTML (faster FCP), moves JS download/compile off the critical path, and lets
// it be cached across visits. Only attribute-less <script> blocks are moved — the
// JSON-LD (<script type="application/ld+json">) and any typed scripts stay inline.
// Order is preserved and the blocks still share global scope, so behaviour is
// unchanged; only timing shifts to after HTML parse (safe: no document.write, no
// "use strict", DOMContentLoaded handlers still fire after defer).
try {
  const crypto = require('crypto');
  const scripts = [];
  html = html.replace(/<script>([\s\S]*?)<\/script>/g, (m, js) => { scripts.push(js); return ''; });
  if (scripts.length) {
    const appJs = scripts.join('\n;\n');
    fs.writeFileSync('deploy-site/app.js', appJs);
    const hash = crypto.createHash('sha1').update(appJs).digest('hex').slice(0, 10);
    const tag = `<script defer src="/app.js?v=${hash}"></script>\n`;
    const bi = html.lastIndexOf('</body>');
    html = (bi >= 0) ? html.slice(0, bi) + tag + html.slice(bi) : html + tag;
    console.log(`✅ Externalised ${scripts.length} script block(s) → app.js (${(appJs.length / 1024).toFixed(0)}KB, v=${hash})`);
  }
} catch (e) {
  console.log('⚠️  JS externalisation skipped (deploying inline):', e.message);
}

fs.writeFileSync('deploy-site/index.html', html);

// ── Rating page: /rate/ is the home page with the rating hero swapped in ─────────────
// (same header, sign-in, tools, sections and footer). The parts live in site-src/rate-hero.html.
// No try/catch: if the swap points are gone the build fails, instead of shipping a broken page.
{
  const part = fs.readFileSync('site-src/rate-hero.html', 'utf8');
  const cut = (a, b) => { const i = part.indexOf(a), j = b ? part.indexOf(b) : part.length; if (i < 0 || j < 0) throw new Error('rate-hero.html: missing ' + a); return part.slice(i + a.length, j).trim(); };
  const css = cut('<!--CSS-->', '<!--HERO-->'), hero = cut('<!--HERO-->', '<!--JS-->'), js = cut('<!--JS-->');
  let r = html;
  const h0 = r.indexOf('<div id="r4uHero">'), h1 = r.indexOf('<div id="_r4uToolsRow">');
  if (h0 < 0 || h1 < h0) throw new Error('rate page: home hero / tools row not found');
  r = r.slice(0, h0) + hero + r.slice(h1);
  const n0 = r.indexOf('<p class="hero-note">', r.indexOf('<div id="_r4uToolsRow">'));
  if (n0 < 0) throw new Error('rate page: hero note not found');
  r = r.slice(0, n0) + js + '\n    ' + r.slice(n0);
  const hEnd = r.indexOf('</head>'); let head = r.slice(0, hEnd); const rest = r.slice(hEnd);   // head tags only
  const set = (re, to, what) => { if (!re.test(head)) throw new Error('rate page: ' + what + ' not found'); head = head.replace(re, to); };
  set(/<title>[^<]*<\/title>/, '<title>Rate Resume For You · How was your experience?</title>', 'title');
  set(/<meta name="description" content="[^"]*">/, '<meta name="description" content="How was Resume For You? Rate the free AI resume builder in 10 seconds — your rating helps us improve it for every job seeker.">', 'description');
  set(/<link rel="canonical" href="[^"]*">/, '<link rel="canonical" href="https://resume4u.help/rate/">', 'canonical');
  set(/<meta name="robots" content="[^"]*">/, '<meta name="robots" content="noindex, follow">', 'robots');
  head = head.replace(/<meta property="og:url" content="[^"]*">/, '<meta property="og:url" content="https://resume4u.help/rate/">');
  head = head.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>\s*/g, '');
  r = head + css + '\n' + rest;
  fs.mkdirSync('deploy-site/rate', { recursive: true });
  fs.writeFileSync('deploy-site/rate/index.html', r);
  console.log('✅ Rating page → rate/index.html (' + (r.length / 1024).toFixed(0) + 'KB)');
}
console.log('✅ Build complete');
