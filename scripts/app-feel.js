#!/usr/bin/env node
/* app-feel.js — keeps the shared "feels like an app" layer identical in the <head> of every page.
   Run after adding a page:  node scripts/app-feel.js        (check only: node scripts/app-feel.js --check)
   The layer:
   - a soft cross-fade between pages (View Transitions; browsers without it just navigate as before)
   - the next page is fetched the moment a link is pressed / hovered (Speculation Rules; Chrome & Edge)
   - buttons and links answer a press straight away; no double-tap-zoom delay on taps
   - the install manifest on every page (Add to Home screen works from anywhere) */
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', 'deploy-site');
const START = '<!--r4u-app-->', END = '<!--/r4u-app-->';
const RULES = { prefetch: [{ source: 'document', eagerness: 'moderate', where: { and: [
  { href_matches: '/*' },
  { not: { href_matches: '/.netlify/*' } }, { not: { href_matches: '/__/*' } },
  { not: { href_matches: '/j/*' } }, { not: { href_matches: '/p/*' } }, { not: { href_matches: '/r/*' } },
  { not: { href_matches: '/support.html' } },
  { not: { selector_matches: '[target=_blank], [download], [rel~=nofollow], [data-no-prefetch], [href*="?"], [href^="#"]' } }
] } }] };
const CSS = [
  '@view-transition{navigation:auto}',
  '::view-transition-old(root){animation:.16s cubic-bezier(.4,0,1,1) both r4vtOut}',
  '::view-transition-new(root){animation:.24s cubic-bezier(0,0,.2,1) both r4vtIn}',
  '@keyframes r4vtOut{to{opacity:0}}@keyframes r4vtIn{from{opacity:0}}',
  '@media (prefers-reduced-motion:reduce){::view-transition-old(root),::view-transition-new(root){animation:none}}',
  ':where(a[href],button,[role=button],summary,label,input[type=submit],input[type=button],input[type=checkbox],input[type=radio],select){touch-action:manipulation}',
  ':where(button,[role=button],input[type=submit],input[type=button]):not(:disabled):active{filter:brightness(.93)}'
].join('');
function block(hasManifest) {
  return START + '\n<style id="r4uApp">' + CSS + '</style>\n<script type="speculationrules">' + JSON.stringify(RULES) + '</script>\n'
    + (hasManifest ? '' : '<link rel="manifest" href="/site.webmanifest">\n') + END;
}
function pages(dir, out) {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, f.name);
    if (f.isDirectory()) { if (f.name === 'netlify' || f.name === 'node_modules' || f.name.startsWith('.')) continue; pages(p, out); }
    else if (f.name === 'index.html') out.push(p);
  }
  return out;
}
const check = process.argv.includes('--check'); let changed = 0, bad = [];
for (const f of pages(ROOT, [])) {
  let s = fs.readFileSync(f, 'utf8');
  const i = s.indexOf(START), j = s.indexOf(END);
  const rest = i >= 0 ? s.slice(0, i) + s.slice(j + END.length) : s;
  const want = block(/<link rel="manifest"/.test(rest));
  let next;
  if (i >= 0 && j > i) next = s.slice(0, i) + want + s.slice(j + END.length);
  else { const h = s.search(/<\/head>/i); if (h < 0) { bad.push(f); continue; } next = s.slice(0, h) + want + '\n' + s.slice(h); }
  if (next !== s) { changed++; if (check) bad.push(path.relative(ROOT, f)); else fs.writeFileSync(f, next); }
}
if (check) { if (bad.length) { console.error('app layer missing or out of date on: ' + bad.join(', ')); process.exit(1); } console.log('app layer ok on every page'); }
else console.log('app layer updated on ' + changed + ' page(s)' + (bad.length ? '; no </head> in ' + bad.join(', ') : ''));
