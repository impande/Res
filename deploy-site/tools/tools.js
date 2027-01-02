/* Shared client for the free career tools.
 *   R4UTools.mountResumeInput(el, opts) -> { get() }  the resume saved by the
 *                                                builder on this device, a PDF upload
 *                                                (read in the browser with pdf.js) or pasted text
 *   R4UTools.run(tool, input, onStatus)          background job + polling, with a
 *                                                fast synchronous fallback
 *   R4UTools.esc / copy / ringColor helpers
 */
(function () {
  var RT = (window.R4UTools = {});
  var PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';

  RT.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  RT.ringColor = function (s) { return s >= 85 ? '#16a34a' : s >= 75 ? '#0d9488' : s >= 56 ? '#d97706' : '#dc2626'; };

  function loadScript(src) {
    return new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = src; s.onload = res;
      s.onerror = function () { rej(new Error('Could not load the PDF reader. Paste your resume text instead.')); };
      document.head.appendChild(s);
    });
  }
  var pdfReady = null;
  RT.pdfjs = function () {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    if (!pdfReady) pdfReady = loadScript(PDFJS + 'pdf.min.js').then(function () {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.js';
      return window.pdfjsLib;
    });
    return pdfReady;
  };

  // Rebuild reading-order lines from pdf.js text items (adds spaces between runs
  // only where there's a real horizontal gap, so words aren't split).
  RT.extractPdf = async function (file) {
    var lib = await RT.pdfjs();
    var pdf = await lib.getDocument({ data: await file.arrayBuffer() }).promise;
    var pages = [];
    for (var p = 1; p <= Math.min(pdf.numPages, 10); p++) {
      var page = await pdf.getPage(p);
      var tc = await page.getTextContent();
      var lines = [], line = '', lastY = null, lastEnd = null;
      tc.items.forEach(function (it) {
        var x = it.transform[4], y = Math.round(it.transform[5]);
        if (lastY !== null && Math.abs(y - lastY) > 2) { lines.push(line); line = ''; lastEnd = null; }
        var gap = lastEnd === null ? 0 : x - lastEnd;
        if (line && gap > (it.height || 8) * 0.18 && !/\s$/.test(line) && !/^\s/.test(it.str)) line += ' ';
        line += it.str;
        lastY = y; lastEnd = x + (it.width || 0);
        if (it.hasEOL) { lines.push(line); line = ''; lastY = null; lastEnd = null; }
      });
      if (line) lines.push(line);
      pages.push(lines.map(function (l) { return l.replace(/\s+/g, ' ').trim(); }).filter(Boolean).join('\n'));
    }
    return { text: pages.join('\n\n'), pageCount: pdf.numPages };
  };

  /* ---------- the resume saved by the builder on this device ---------- */
  // The builder (same origin) keeps the rendered resume in localStorage. Turn its
  // HTML into plain reading-order text; fall back to the saved data object.
  var BLOCK = /^(P|DIV|SECTION|ARTICLE|HEADER|FOOTER|UL|OL|LI|H1|H2|H3|H4|H5|H6|TR|TABLE|BR|HR)$/;
  function htmlToText(html) {
    var doc = new DOMParser().parseFromString('<body>' + html + '</body>', 'text/html');
    doc.querySelectorAll('script,style,img,svg,button,[hidden],.no-print').forEach(function (n) { n.remove(); });
    var out = [];
    (function walk(n) {
      if (n.nodeType === 3) { out.push(n.nodeValue.replace(/\s+/g, ' ')); return; }
      if (n.nodeType !== 1) return;
      var b = BLOCK.test(n.tagName);
      if (b) out.push('\n');
      if (n.tagName === 'LI') out.push('• ');
      for (var c = n.firstChild; c; c = c.nextSibling) walk(c);
      if (b) out.push('\n');
    })(doc.body);
    return out.join('').split('\n').map(function (l) { return l.replace(/\s+/g, ' ').trim(); })
      .filter(function (l) { return l && l !== '•'; }).join('\n');
  }
  function dataToText(d) {
    var lines = [];
    (function walk(v, key) {
      if (v == null || v === '' || /^(template|photo|image|color|font|id|_)/i.test(key || '')) return;
      if (typeof v === 'string' || typeof v === 'number') { if (!/^data:/.test(String(v))) lines.push(String(v)); return; }
      if (Array.isArray(v)) { v.forEach(function (x) { walk(x, key); }); return; }
      if (typeof v === 'object') Object.keys(v).forEach(function (k) { walk(v[k], k); });
    })(d, '');
    return lines.join('\n');
  }
  RT.savedResume = function () {
    var ls; try { ls = window.localStorage; if (!ls) return null; } catch (e) { return null; }
    var text = '', name = '', when = 0;
    try { var html = ls.getItem('_lastResumeOutput'); if (html) text = htmlToText(html); } catch (e) {}
    var data = null;
    try { data = JSON.parse(ls.getItem('_r4uResumeData') || 'null'); } catch (e) {}
    if (text.length < 200 && data) text = dataToText(data);
    if (text.length < 200) return null;
    if (data) name = data.name || data.fullName || (data.personal && data.personal.name) || '';
    if (!name) name = text.split('\n')[0];
    try { when = Number(ls.getItem('_r4uSnapTime')) || 0; } catch (e) {}
    var role = data ? String(data.jobTitle || '').trim().slice(0, 120) : '';
    return { text: text.slice(0, 24000), name: String(name).slice(0, 60), when: when, role: role };
  };
  function ago(t) {
    if (!t) return '';
    var m = Math.round((Date.now() - t) / 60000);
    if (m < 2) return 'updated just now';
    if (m < 60) return 'updated ' + m + ' min ago';
    var h = Math.round(m / 60); if (h < 24) return 'updated ' + h + ' h ago';
    var d = Math.round(h / 24); return 'updated ' + d + ' day' + (d > 1 ? 's' : '') + ' ago';
  }

  /* ---------- resume input widget ----------
   * opts.uploadLabel  drop-zone title (default "Upload your resume (PDF)")
   * opts.help         optional HTML shown in a "How?" disclosure under the drop zone
   * If the builder saved a resume on this device it is offered first and selected. */
  var DROP_MSG = 'PDF, read privately in your browser';
  RT.mountResumeInput = function (el, opts) {
    opts = opts || {};
    var state = { text: '', pageCount: 0, name: '' };
    var saved = RT.savedResume(), useSaved = !!saved;
    el.innerHTML =
      (saved ? '<label class="saved on"><input type="checkbox" checked>' +
        '<span class="sv-ic" aria-hidden="true">✓</span><span class="sv-tx"><b>Use my Resume For You resume</b>' +
        '<span>' + RT.esc(saved.name) + (saved.when ? ' · ' + ago(saved.when) : '') + '</span></span></label>' +
        '<div class="or"><span>or use a different one</span></div>' : '') +
      '<div class="drop" tabindex="0" role="button">' +
        '<span class="drop-ic" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V4"/><path d="m7 8 5-5 5 5"/><path d="M5 15v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3"/></svg></span>' +
        '<span class="drop-tx"><b>' + RT.esc(opts.uploadLabel || 'Upload your resume (PDF)') + '</b><span class="dmsg">' + DROP_MSG + '</span></span>' +
        '<span class="drop-go" aria-hidden="true">Browse</span>' +
        '<input type="file" accept="application/pdf,.pdf,.txt,text/plain" hidden>' +
      '</div>' +
      (opts.help ? '<details class="howto"><summary>' + RT.esc(opts.helpTitle || 'How?') + '</summary><div>' + opts.help + '</div></details>' : '') +
      '<button type="button" class="linkbtn tg">or paste your resume text instead</button>' +
      '<textarea class="paste" placeholder="Paste your full resume text here…" hidden></textarea>';
    var drop = el.querySelector('.drop'), file = el.querySelector('input[type=file]'), msg = el.querySelector('.dmsg');
    var ta = el.querySelector('.paste'), tg = el.querySelector('.tg');
    var sv = el.querySelector('.saved'), svBox = sv && sv.querySelector('input');
    function setSaved(on) { useSaved = !!(saved && on); if (sv) { sv.classList.toggle('on', useSaved); svBox.checked = useSaved; } }
    if (svBox) svBox.addEventListener('change', function () { setSaved(svBox.checked); if (svBox.checked) { state = { text: '', pageCount: 0, name: '' }; msg.textContent = DROP_MSG; showPaste(false); } });
    function showPaste(open) { ta.hidden = !open; tg.textContent = open ? 'or upload a PDF instead' : 'or paste your resume text instead'; if (open) { setSaved(false); ta.focus(); } }
    tg.addEventListener('click', function () { showPaste(ta.hidden); });
    drop.addEventListener('click', function () { file.click(); });
    drop.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); file.click(); } });
    ['dragover', 'dragenter'].forEach(function (t) { drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.add('over'); }); });
    ['dragleave', 'drop'].forEach(function (t) { drop.addEventListener(t, function () { drop.classList.remove('over'); }); });
    drop.addEventListener('drop', function (e) { e.preventDefault(); if (e.dataTransfer.files[0]) handle(e.dataTransfer.files[0]); });
    file.addEventListener('change', function () { if (file.files[0]) handle(file.files[0]); });

    async function handle(f) {
      setSaved(false);
      state = { text: '', pageCount: 0, name: f.name };
      if (f.size > 8 * 1024 * 1024) { msg.innerHTML = '<span class="err">That file is over 8 MB. Please upload a smaller PDF.</span>'; return; }
      msg.textContent = 'Reading ' + f.name + '…';
      try {
        if (/\.txt$/i.test(f.name) || f.type === 'text/plain') {
          state.text = (await f.text()).trim(); state.pageCount = 0;
        } else {
          var r = await RT.extractPdf(f); state.text = r.text; state.pageCount = r.pageCount;
        }
        if (state.text.length < 200) {
          msg.innerHTML = '<span class="err">This PDF looks scanned (it has no selectable text). Please paste your resume text below.</span>';
          state.text = ''; showPaste(true); return;
        }
        msg.innerHTML = '<span class="ok">✓ ' + RT.esc(f.name) + '</span> · ' + (state.pageCount ? state.pageCount + ' page' + (state.pageCount > 1 ? 's' : '') + ' · ' : '') + state.text.length.toLocaleString() + ' characters read';
        if (!ta.hidden) showPaste(false);
      } catch (e) {
        msg.innerHTML = '<span class="err">' + RT.esc(e.message || 'Could not read that file.') + '</span>';
        showPaste(true);
      }
    }
    return {
      get: function () {
        var pasted = ta.value.trim();
        if (!ta.hidden && pasted.length >= 120) return { resumeText: pasted, pageCount: 0 };
        if (state.text) return { resumeText: state.text, pageCount: state.pageCount };
        if (useSaved && saved) return { resumeText: saved.text, pageCount: 0 };
        if (pasted.length >= 120) return { resumeText: pasted, pageCount: 0 };
        throw new Error('Please upload your resume PDF or paste your resume text first.');
      }
    };
  };

  /* ---------- Google sign-in (the same login as the builder) + Job Hunt Pass ----------
   * Signed-in people send a Firebase ID token with each run; the server checks it and
   * their Job Hunt Pass (interview prep answers, LinkedIn rewrites). The SDK only loads
   * for people who have signed in on this device before, or when they choose to sign in. */
  var FB = 'https://www.gstatic.com/firebasejs/10.12.2/';
  var FB_CFG = { apiKey: 'AIzaSyDUgpJQ8PbQgwqj1EUAe9Va4iG8BnNQm10', authDomain: 'resume-ai-2eda1.firebaseapp.com', projectId: 'resume-ai-2eda1' };
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }
  function load(src) {
    return new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = src; s.onload = res;
      s.onerror = function () { rej(new Error('Could not reach Google sign-in. Check your connection and try again.')); };
      document.head.appendChild(s);
    });
  }
  var authP = null, AUTH = null;
  RT.auth = function () {
    if (!authP) authP = load(FB + 'firebase-app-compat.js').then(function () { return load(FB + 'firebase-auth-compat.js'); }).then(function () {
      var fb = window.firebase; if (!fb.apps.length) fb.initializeApp(FB_CFG);
      var a = fb.auth();
      return new Promise(function (res) {
        var off = a.onAuthStateChanged(function (u) { off(); lsSet('_r4uHadAccount', u ? '1' : null); AUTH = a; res(a); });
      });
    });
    return authP;
  };
  RT.user = function () { return AUTH && AUTH.currentUser; };
  RT.token = function () {
    if (!AUTH && lsGet('_r4uHadAccount') !== '1') return Promise.resolve(null);   // never signed in here: skip the SDK
    return RT.auth().then(function (a) { return a.currentUser ? a.currentUser.getIdToken() : null; }).catch(function () { return null; });
  };
  window.R4UIdToken = RT.token;   // the WhatsApp job-alert form sends it too

  /* Job Hunt Pass holders: lines marked data-pass-line ("1 free … a month with Google sign-in")
   * become "Included in your Job Hunt Pass · until <date>". Known from the device record the
   * builder keeps (r4u_paid "paidAt:until:pass"), then from the account on the server once
   * the sign-in has loaded (shares the builder's 10-minute status cache). */
  var DAY = 864e5, PASS = { until: 0 };
  function devUntil() {
    var v = lsGet('r4u_paid'); if (!v) return 0;
    var p = String(v).split(':'), at = parseInt(p[0], 10) || 0, u = parseInt(p[1], 10) || 0;
    return u || (at ? at + DAY : 0);
  }
  RT.passUntil = function () { var u = Math.max(devUntil(), PASS.until); return u > Date.now() ? u : 0; };
  function fmtDate(ms) { try { return new Date(ms).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) { return ''; } }
  /* calendar days to the pass's last day (0 = today); the last 3 days count as ending soon */
  function passDays(u) { var a = new Date(), b = new Date(u); a.setHours(0, 0, 0, 0); b.setHours(0, 0, 0, 0); return Math.round((b - a) / DAY); }
  function passRel(u) { var d = passDays(u); return d <= 0 ? 'ends today' : d === 1 ? 'ends tomorrow' : 'ends in ' + d + ' days'; }
  function passLeft(u) { var d = passDays(u); return d <= 0 ? 'Last day today' : d === 1 ? '1 day left' : d + ' days left'; }
  RT.passSoon = function () { var u = RT.passUntil(); return !!u && passDays(u) <= 3; };
  // Pass holders: the page's own "1 free … a month" line goes away; the pass shows under the
  // account button in the header instead (one place, not on every page).
  RT.paintPass = function () {
    var u = RT.passUntil(); if (!u) return;
    Array.prototype.forEach.call(document.querySelectorAll('[data-pass-line]'), function (el) { el.hidden = true; el.style.display = 'none'; });
    acctChip();
  };
  var ACSS = '.tb-acct{position:relative;flex:0 0 auto;width:36px;height:36px;margin-left:2px;border-radius:50%;border:2px solid #fde68a;background:linear-gradient(135deg,#f59e0b,#b45309);color:#fff;font:800 .8rem/1 inherit;display:grid;place-items:center;cursor:pointer;padding:0;overflow:visible}'
    + '.tb-acct img{width:100%;height:100%;border-radius:50%;object-fit:cover}'
    + '.tb-acct::after{position:absolute;top:-8px;right:-10px;padding:2px 5px;border-radius:99px;font-size:.52rem;font-weight:800;letter-spacing:.04em;color:#fff;white-space:nowrap;line-height:1.2}'
    + '.tb-acct.pass::after,.tb-acct.soon::after{content:"";top:auto;bottom:-3px;right:-3px;width:15px;height:15px;padding:0;border-radius:50%;box-shadow:0 0 0 2px #fff,0 1px 4px rgba(0,0,0,.25)}.tb-acct.pass::after{background:#16a34a url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27 fill=%27none%27 stroke=%27white%27 stroke-width=%273.4%27 stroke-linecap=%27round%27 stroke-linejoin=%27round%27%3E%3Cpath d=%27M5 12.5l4.5 4.5L19 7.5%27/%3E%3C/svg%3E") center/9px no-repeat}.tb-acct.soon::after{background:#d97706 url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27 fill=%27none%27 stroke=%27white%27 stroke-width=%273.4%27 stroke-linecap=%27round%27 stroke-linejoin=%27round%27%3E%3Ccircle cx=%2712%27 cy=%2712%27 r=%278%27/%3E%3Cpath d=%27M12 8v4.5l3 2%27/%3E%3C/svg%3E") center/10px no-repeat}'
    + '.tb-acct:focus-visible{outline:2px solid #b45309;outline-offset:2px}'
    + '#r4uAcct{position:fixed;z-index:60;width:min(300px,calc(100vw - 24px));background:#fff;border:1px solid #eadfcd;border-radius:16px;box-shadow:0 18px 40px -18px rgba(68,40,10,.45);padding:14px 14px 12px;font-size:.84rem;line-height:1.45;color:#44403c}'
    + '#r4uAcct .ah{font-weight:800;font-size:.95rem;color:#15803d;padding-right:24px}#r4uAcct.soon .ah{color:#b45309}#r4uAcct .al{display:block;font-size:.76rem;font-weight:600;color:#78716c;margin-top:1px}'
    + '#r4uAcct p{margin:8px 0 0}#r4uAcct ul{margin:8px 0 0;padding:0;list-style:none}#r4uAcct li{margin:3px 0}#r4uAcct li::before{content:"\u2713 ";color:#16a34a;font-weight:800}'
    + '#r4uAcct .ax{position:absolute;top:6px;right:6px;width:30px;height:30px;border:0;background:none;color:#a8a29e;font-size:15px;cursor:pointer;border-radius:8px}'
    + '#r4uAcct .ab{display:flex;justify-content:center;margin-top:10px;padding:10px;border-radius:11px;background:linear-gradient(135deg,#f59e0b,#ea580c);color:#fff;font-weight:800;text-decoration:none}'
    + '#r4uAcct .aw{display:block;margin-top:8px;font-weight:700;color:#b45309}#r4uAcct .aw.ok{color:#15803d}'
    + '#r4uAcct .tg-h{margin:12px 0 6px;font-size:.66rem;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#8a8178}'
    + '#r4uAcct .tg{display:grid;grid-template-columns:1fr 1fr;gap:6px}'
    + '#r4uAcct .tg a{display:flex;flex-direction:column;gap:1px;min-height:44px;padding:7px 9px;border-radius:10px;border:1px solid #efe8de;text-decoration:none;color:#292524;line-height:1.25}'
    + '#r4uAcct .tg a:hover{background:#fffaf2;border-color:#f1d9b5}#r4uAcct .tg a.cur{border-color:#fbbf24;background:#fffbeb}'
    + '#r4uAcct .tg b{font-size:.76rem;font-weight:700}#r4uAcct .tg i{font-style:normal;font-size:.66rem;font-weight:600;color:#8a8178}'
    + '#r4uAcct .tg a.ok i{color:#15803d}#r4uAcct .tg a.go i{color:#b45309}#r4uAcct .tg a.need i{color:#a8a29e}';
  var SOONK = '_r4uPassSoonDay_';
  function acctChip() {
    var user = RT.user(); if (!user) return;
    var bar = document.querySelector('.topbar-in'); if (!bar) return;
    var u = RT.passUntil(), soon = RT.passSoon();
    var c = document.getElementById('r4uAcctBtn');
    if (!c) {
      if (!document.getElementById('r4uAcctCss')) { var st = document.createElement('style'); st.id = 'r4uAcctCss'; st.textContent = ACSS; document.head.appendChild(st); }
      c = document.createElement('button'); c.type = 'button'; c.id = 'r4uAcctBtn'; c.className = 'tb-acct';
      var nm = String(user.displayName || user.email || '').trim();
      var ini = nm.split(/\s+/).map(function (w) { return w.charAt(0); }).join('').slice(0, 2).toUpperCase() || 'Me';
      if (user.photoURL) { var im = document.createElement('img'); im.alt = ''; im.src = user.photoURL; c.appendChild(im); } else c.textContent = ini;
      c.onclick = function () { if (document.getElementById('r4uAcct')) acctHide(); else acctShow(); };
      bar.appendChild(c);
    }
    c.classList.toggle('pass', !!u && !soon); c.classList.toggle('soon', soon);
    c.setAttribute('aria-label', u ? 'Your Job Hunt Pass ' + (soon ? passRel(u) : 'is active') : 'Your account');
    // the last 3 days: once a day (shared with the builder) the plan opens by itself
    if (soon) { var k = SOONK + user.uid, today = new Date().toDateString(); if (lsGet(k) !== today) { lsSet(k, today); setTimeout(function () { acctShow(); RT.track('pass ending soon shown (' + passRel(u) + ')'); }, 600); } }
  }
  function acctHide() { var e = document.getElementById('r4uAcct'); if (e) e.remove(); document.removeEventListener('pointerdown', acctOff, true); }
  function acctOff(ev) { var e = document.getElementById('r4uAcct'), c = document.getElementById('r4uAcctBtn'); if (e && !e.contains(ev.target) && !(c && c.contains(ev.target))) acctHide(); }
  function acctShow() {
    acctHide();
    var c = document.getElementById('r4uAcctBtn'); if (!c) return;
    var u = RT.passUntil(), soon = RT.passSoon(), st = RT.alertSt, html;
    var back = location.pathname;
    if (u && soon) html = '<div class="ah">\u23f3 Your Job Hunt Pass ' + passRel(u) + '</div>'
      + '<p>It runs until <b>' + fmtDate(u) + '</b>. Renew now to keep unlimited PDFs, job alerts, interview prep and cover letters \u2014 the new days start when this pass ends, so you lose nothing.</p>'
      + '<a class="ab" href="' + RT.passUrl('renew', back) + '">Renew the pass \u00b7 from ' + RT.fromPrice() + '</a>';
    else if (u) html = '<div class="ah">\u2713 Job Hunt Pass \u00b7 until ' + fmtDate(u) + '<span class="al">' + passLeft(u) + '</span></div>'
      + '<ul><li>Unlimited PDF downloads</li><li>Daily job alerts on WhatsApp</li><li>Interview prep &amp; mock interviews</li><li>Cover letters &amp; LinkedIn rewrites</li></ul>'
      + (st && st.on ? '<span class="aw ok">\u2713 Job alerts are on' + (st.masked ? ' for ' + RT.esc(st.masked) : '') + '</span>' : '<a class="aw" href="/whatsapp-job-alerts/">Get daily job alerts on WhatsApp \u2192</a>');
    else html = '<div class="ah" style="color:#44403c">Your free plan</div>'
      + '<ul><li>A cover letter &amp; LinkedIn rewrite every month</li><li>A mock interview every month</li><li>15 days of daily job alerts</li></ul>'
      + '<a class="ab" href="' + RT.passUrl('account', back) + '">Job Hunt Pass \u00b7 from ' + RT.fromPrice() + '</a>';
    var e = document.createElement('div'); e.id = 'r4uAcct'; e.setAttribute('role', 'dialog'); e.setAttribute('aria-label', 'Your plan');
    if (soon) e.className = 'soon';
    e.innerHTML = '<button type="button" class="ax" aria-label="Close">\u2715</button>' + html + '<div class="tg-h">Your tools</div><div class="tg"></div>';
    toolGrid(e.querySelector('.tg'));
    var r = c.getBoundingClientRect(), W = Math.min(300, innerWidth - 24);
    e.style.top = (r.bottom + 10) + 'px'; e.style.left = Math.max(12, Math.min(r.right - W + 6, innerWidth - W - 12)) + 'px';
    document.body.appendChild(e);
    e.querySelector('.ax').onclick = acctHide;
    var ab = e.querySelector('.ab'); if (ab) ab.addEventListener('click', function () { RT.track(soon ? 'account → renew' : 'account → see passes'); });
    setTimeout(function () { document.addEventListener('pointerdown', acctOff, true); }, 50);
  }
  /* every benefit of the sign-in / pass, one tap away, with what this account has left (same as the builder's menu) */
  var PERKS = { t: 0, d: null, u: '' };
  function toolGrid(box) {
    function day(ms) { try { return new Date(ms).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }); } catch (e) { return ''; } }
    function paint(d) {
      var P = !!(d && d.pass > Date.now()), a = (d && d.alerts) || {}, f = (d && d.free) || {};
      function m(n) { return !d ? ['', ''] : P ? ['Unlimited', 'ok'] : (n > 0 ? ['1 free this month', 'go'] : ['Used this month', 'need']); }
      var rows = [
        ['Job alerts', '/whatsapp-job-alerts/', !d ? ['', ''] : a.on ? ['On' + (a.until ? ' \u00b7 till ' + day(a.until) : ''), 'ok'] : P ? ['Included \u00b7 turn on', 'go'] : a.freeLeft ? ['15 days free', 'go'] : ['Needs a pass', 'need']],
        ['Mock interview', '/interview-prep/', m(f.mock)], ['Cover letter', '/?open=cover', m(f.cover_letter)], ['LinkedIn rewrite', '/linkedin-profile-optimizer/', m(f.linkedin)],
        ['ATS score check', '/ats-score-checker/', !d ? ['', ''] : P ? ['Included', 'ok'] : ['With a pass', 'need']], ['Free courses', '/courses/', ['Free', 'ok']]];
      box.innerHTML = rows.map(function (r) { return '<a class="' + r[2][1] + (location.pathname === r[1] ? ' cur' : '') + '" href="' + r[1] + '"><b>' + RT.esc(r[0]) + '</b><i>' + (RT.esc(r[2][0]) || '&nbsp;') + '</i></a>'; }).join('');
    }
    var user = RT.user && RT.user(); paint(user && PERKS.u === user.uid ? PERKS.d : null);
    if (!user || (PERKS.u === user.uid && Date.now() - PERKS.t < 60000)) return;
    user.getIdToken().then(function (t) { return fetch('/.netlify/functions/generate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'perks', idToken: t }) }); })
      .then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (d) { PERKS = { t: Date.now(), d: d, u: user.uid }; if (box.isConnected) paint(d); }).catch(function () {});
  }
  RT.checkPass = function () {
    if (!AUTH && lsGet('_r4uHadAccount') !== '1') return Promise.resolve(null);
    var who = null;
    return RT.auth().then(function (a) {
      who = a.currentUser; if (!who) return null;
      var c = null; try { c = JSON.parse(sessionStorage.getItem('_r4uAlertSt') || 'null'); } catch (e) {}
      if (c && c.u === who.uid && Date.now() - c.at < 6e5 && c.st && 'passUntil' in c.st) return c.st;
      return who.getIdToken().then(function (t) {
        return fetch('/.netlify/functions/wa-optin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'status', idToken: t }) });
      }).then(function (r) { return r.json(); }).then(function (j) {
        if (!j || j.status !== 'ok') return null;
        try { sessionStorage.setItem('_r4uAlertSt', JSON.stringify({ u: who.uid, st: j, at: Date.now() })); } catch (e) {}
        return j;
      });
    }).then(function (st) {
      RT.alertSt = st; if (st && st.passUntil) PASS.until = st.passUntil;
      // a refunded payment ended the pass on the server: the builder's device copy (r4u_paid)
      // mustn't keep showing it here. A pass bought after the refund is left alone.
      if (st && st.refundedAt) {
        var v = lsGet('r4u_paid'), at = v ? parseInt(String(v).split(':')[0], 10) || 0 : 0;
        if (v && at <= st.refundedAt && devUntil() > (st.passUntil || 0)) { try { if (st.passUntil) localStorage.setItem('r4u_paid', at + ':' + st.passUntil + ':' + (String(v).split(':')[2] || '7d')); else localStorage.removeItem('r4u_paid'); } catch (e) {} }
      }
      RT.paintPass(); acctChip(); return st; })
      .catch(function () { return null; });
  };
  function bootPass() { RT.paintPass(); RT.checkPass(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootPass); else setTimeout(bootPass, 0);
  // Call straight from a click (popups must open on the click). Resolves with the user.
  RT.signIn = function () {
    function go(a) {
      var pr = new window.firebase.auth.GoogleAuthProvider();
      return a.signInWithPopup(pr).then(function (r) { lsSet('_r4uHadAccount', '1'); setTimeout(RT.checkPass, 0); return r.user; }, function (e) {
        var c = e && e.code || '';
        if (/popup-blocked|operation-not-supported|web-storage/.test(c)) { lsSet('_r4uAfterSignIn', location.pathname); return a.signInWithRedirect(pr).then(function () { return null; }); }
        if (/popup-closed|cancelled-popup/.test(c)) return null;
        throw e;
      });
    }
    return AUTH ? go(AUTH) : RT.auth().then(go);
  };
  /* Ask first, in the same dialog the home page shows on load: "Continue with Google" signs in
     (straight from that tap, so Google opens as a popup), "Not now" closes. Resolves with the user, or null. */
  var ASK_CSS = '#r4uAsk{position:fixed;inset:0;z-index:100006;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(28,25,23,.5);opacity:0;transition:opacity .2s;overscroll-behavior:contain}'
    + '#r4uAsk.on{opacity:1}'
    + '#r4uAsk .sg-card{width:100%;max-width:400px;max-height:calc(100vh - 32px);max-height:calc(100dvh - 32px);overflow-y:auto;box-sizing:border-box;background:#fff;border-radius:22px;padding:26px 22px 18px;text-align:center;box-shadow:0 30px 70px -20px rgba(0,0,0,.45);transform:translateY(10px);transition:transform .25s;font-family:inherit}'
    + '#r4uAsk.on .sg-card{transform:none}'
    + '#r4uAsk h2{margin:2px 0 8px;font-size:1.3rem;line-height:1.25;color:#1c1917;letter-spacing:-.01em;text-wrap:balance}'
    + '#r4uAsk p{margin:0 0 12px;font-size:.92rem;line-height:1.5;color:#57534e}'
    + '#r4uAsk .sg-go{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;height:50px;border-radius:14px;border:1.5px solid #dadce0;background:#fff;color:#1f1f1f;font:inherit;font-size:1rem;font-weight:700;cursor:pointer}'
    + '#r4uAsk .sg-go svg{width:20px;height:20px}#r4uAsk .sg-go:hover{background:#f8fafc}#r4uAsk .sg-go:disabled{opacity:.7;cursor:default}'
    + '#r4uAsk .sg-skip{margin-top:6px;width:100%;height:44px;border:0;background:none;color:#78716c;font:inherit;font-size:.88rem;font-weight:700;cursor:pointer;text-decoration:underline;text-underline-offset:3px}'
    + '#r4uAsk .sg-err{display:none;margin:8px 0 0;font-size:.82rem;color:#b91c1c}#r4uAsk .sg-err.on{display:block}'
    + '#r4uAsk .sg-more{margin:14px 0 10px;padding-top:14px;border-top:1px solid #f1ede6}'
    + '#r4uAsk .sg-free{margin:0 0 8px;font-size:.72rem;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#15803d}'
    + '#r4uAsk ul{list-style:none;margin:0 auto 10px;padding:0;display:inline-flex;flex-direction:column;gap:5px;text-align:left;font-size:.86rem;color:#44403c}'
    + '#r4uAsk li{padding-left:1.35em;text-indent:-1.35em}#r4uAsk li::before{content:"\\2713";color:#16a34a;font-weight:800;margin-right:8px;display:inline-block;width:calc(1.35em - 8px);text-indent:0}'
    + '#r4uAsk p.sg-pass{margin:0;font-size:.8rem;line-height:1.45;color:#78716c}#r4uAsk .sg-pass b{color:#9a3412}#r4uAsk .sg-pass a{font-weight:700;color:#b45309}'
    + '#r4uAsk .sg-f{font-size:.74rem;color:#a8a29e}'
    + '#r4uAsk button:focus-visible,#r4uAsk a:focus-visible{outline:2px solid #b45309;outline-offset:2px}'
    + '@media (prefers-reduced-motion:reduce){#r4uAsk,#r4uAsk .sg-card{transition:none}}';
  var GSVG = '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';
  RT.ask = function (opts) {
    opts = opts || {};
    if (RT.user()) return Promise.resolve(RT.user());
    var old = document.getElementById('r4uAsk'); if (old) old.remove();
    if (!document.getElementById('r4uAskCss')) { var st = document.createElement('style'); st.id = 'r4uAskCss'; st.textContent = ASK_CSS; document.head.appendChild(st); }
    RT.auth().catch(function () {});   // ready before the tap, so Google opens as a popup
    var g = document.createElement('div'); g.id = 'r4uAsk'; g.setAttribute('role', 'dialog'); g.setAttribute('aria-modal', 'true'); g.setAttribute('aria-labelledby', 'r4uAskT');
    g.innerHTML = '<div class="sg-card"><h2 id="r4uAskT">' + RT.esc(opts.signInTitle || 'Sign in to continue') + '</h2>'
      + '<p>' + RT.esc(opts.signInText || 'It\'s free — your Google account keeps your work on every device.') + '</p>'
      + '<button type="button" class="sg-go">' + GSVG + 'Continue with Google</button>'
      + '<p class="sg-err" role="alert"></p>'
      + '<button type="button" class="sg-skip">Not now</button>'
      + '<div class="sg-more"><div class="sg-free">What you get — free</div>'
      + '<ul><li>15 days of daily job alerts on WhatsApp</li><li>A free cover letter &amp; LinkedIn rewrite every month</li><li>A free mock interview every month</li></ul>'
      + '<p class="sg-pass">Need more later? <b>Job Hunt Pass</b> from ' + RT.fromPrice() + ' · 7 days. <a href="' + RT.passUrl(opts.tool || 'tool', location.pathname) + '">See passes</a></p></div>'
      + '<div class="sg-f">Free · we never post anything</div></div>';
    document.body.appendChild(g);
    var H = document.documentElement, ov = H.style.overflow; H.style.overflow = 'hidden';
    var prevFocus = document.activeElement;
    RT.track((opts.tool || 'tool') + ' → sign-in dialog');
    return new Promise(function (res) {
      var done = false;
      function close(u) {
        if (done) return; done = true; H.style.overflow = ov; g.classList.remove('on');
        setTimeout(function () { if (g.parentNode) g.parentNode.removeChild(g); }, 220);
        try { if (prevFocus && prevFocus.focus) prevFocus.focus(); } catch (e) {}
        res(u || null);
      }
      var go = g.querySelector('.sg-go'), er = g.querySelector('.sg-err');
      go.onclick = function () {
        go.disabled = true; er.classList.remove('on');
        RT.signIn().then(function (u) {
          if (u) { RT.track((opts.tool || 'tool') + ' → signed in'); close(u); } else go.disabled = false;
        }, function (x) { go.disabled = false; er.textContent = (x && x.message) || 'Sign-in failed. Please try again.'; er.classList.add('on'); });
      };
      g.querySelector('.sg-skip').onclick = function () { RT.track((opts.tool || 'tool') + ' → not now'); close(null); };
      g.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(null); });
      requestAnimationFrame(function () { g.classList.add('on'); try { go.focus(); } catch (e) {} });
    });
  };
  RT.region = function () { try { return /Calcutta|Kolkata/.test(Intl.DateTimeFormat().resolvedOptions().timeZone || '') ? 'INR' : 'USD'; } catch (e) { return 'INR'; } };
  RT.fromPrice = function () { return RT.region() === 'INR' ? '₹49' : '$6.99'; };
  RT.passUrl = function (from, back) { return '/?pass=' + from + (back ? '&back=' + encodeURIComponent(back) : ''); };
  RT.track = function (l) { try { if (window.r4t) window.r4t('c', 'Pass: ' + l); } catch (e) {} };

  /* ---------- run a tool: background job + poll, else fast sync ---------- */
  function hexId(n) {
    var a = new Uint8Array(n); (window.crypto || window.msCrypto).getRandomValues(a);
    return Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  async function poll(id, maxMs) {
    var t0 = Date.now(), sawRunning = false;
    while (Date.now() - t0 < maxMs) {
      await sleep(2000);
      try {
        var r = await fetch('/.netlify/functions/career-tools?job=' + id, { cache: 'no-store' });
        var j = await r.json();
        if (j.status === 'done' || j.status === 'error') return j;
        if (j.status === 'running') sawRunning = true;
        if (!sawRunning && Date.now() - t0 > 25000) return null; // background never started
      } catch (e) {}
    }
    return null;
  }
  function fail(j) { var e = new Error((j && j.error) || 'Something went wrong. Please try again.'); if (j && j.code) e.code = j.code; return e; }
  RT.run = async function (tool, input, onStatus) {
    var id = hexId(20), bg = null, tok = await RT.token();
    RT.lastJob = id;
    try {
      bg = await fetch('/.netlify/functions/career-tools-background', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jobId: id, tool: tool, input: input, idToken: tok })
      });
    } catch (e) { bg = null; }
    if (bg && (bg.status === 200 || bg.status === 401 || bg.status === 402)) {   // platform ran it synchronously
      var direct = await bg.json().catch(function () { return null; });
      if (direct && direct.status === 'done') return direct.result;
      if (direct && direct.status === 'error') throw fail(direct);
    }
    if (bg && (bg.status === 202 || bg.status === 429)) {
      var j = await poll(id, bg.status === 429 ? 6000 : 170000);
      if (j && j.status === 'done') return j.result;
      if (j && j.status === 'error') throw fail(j);
      if (bg.status === 429) throw new Error('Too many requests right now. Please try again in a little while.');
    }
    if (onStatus) onStatus('Almost there…');
    var r = await fetch('/.netlify/functions/career-tools', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tool: tool, input: input, jobId: id, idToken: tok })
    });
    var out = await r.json().catch(function () { return {}; });
    if (out.status === 'done') return out.result;
    throw fail(out);
  };
  // Interview prep: the full answers for a result made earlier, once there's a pass.
  RT.unlock = async function (jobId) {
    var tok = await RT.token();
    var r = await fetch('/.netlify/functions/career-tools', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'unlock', jobId: jobId, idToken: tok })
    });
    var out = await r.json().catch(function () { return {}; });
    if (out.status === 'done') return out.result;
    throw fail(out);
  };

  /* ---------- UI helpers ---------- */
  RT.copy = function (text, btn) {
    function done() { if (btn) { var t = btn.textContent; btn.textContent = 'Copied ✓'; setTimeout(function () { btn.textContent = t; }, 1600); } }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fb); else fb();
    function fb() { var ta = document.createElement('textarea'); ta.value = text; ta.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (e) {} document.body.removeChild(ta); done(); }
  };
  // Wire a page's Run button: shows rotating status lines while the tool runs.
  // A small card in the results area: sign in, or get the Job Hunt Pass.
  RT.passCard = function (out, kind, opts) {
    var back = location.pathname;
    var html;
    if (kind === 'sign-in') {
      html = '<div class="card passcard"><h2>' + RT.esc(opts.signInTitle || 'Sign in to continue') + '</h2><p>' + RT.esc(opts.signInText || 'It\'s free — your Google account keeps your work on every device.') + '</p>'
        + '<button type="button" class="btn gbtn" data-r4u-signin="1"><span class="g" aria-hidden="true">G</span> Continue with Google</button></div>';
    } else {
      html = '<div class="card passcard"><span class="eyebrow">Job Hunt Pass</span><h2>' + RT.esc(opts.limitTitle || 'You\'ve used your free go this month') + '</h2>'
        + '<p>' + RT.esc(opts.limitText || 'The Job Hunt Pass gives you unlimited use') + ' — from ' + RT.fromPrice() + ', with unlimited PDF downloads, daily job alerts, interview prep and cover letters included.</p>'
        + '<a class="btn" href="' + RT.passUrl(opts.tool, back) + '">See the Job Hunt Pass →</a></div>';
    }
    out.innerHTML = html; out.classList.add('on');
    if (kind === 'sign-in') RT.auth().catch(function () {});   // loaded before they tap, so Google opens as a popup
    out.scrollIntoView({ behavior: 'smooth', block: 'start' });
    RT.track(opts.tool + ' → ' + (kind === 'sign-in' ? 'sign-in card' : 'limit card'));
  };
  RT.wire = function (opts) {
    var btn = opts.button, status = opts.status, err = opts.error, out = opts.results;
    RT.opts = opts;
    if (opts.note) { var n = document.createElement('p'); n.className = 'pass-hint'; n.setAttribute('data-pass-line', ''); n.innerHTML = opts.note; btn.parentNode.insertBefore(n, btn.nextSibling); RT.paintPass(); }
    if (opts.signIn) {
      if (lsGet('_r4uHadAccount') === '1') RT.auth().catch(function () {});        // ready for a popup on click
      out.addEventListener('click', function (e) {
        if (!e.target.closest('[data-r4u-signin]')) return;
        RT.signIn().then(function (u) { if (u) { RT.track(opts.tool + ' → signed in'); btn.click(); } })
          .catch(function (x) { err.textContent = x.message || 'Sign-in failed. Please try again.'; err.classList.add('on'); });
      });
      if (lsGet('_r4uAfterSignIn') === location.pathname) { lsSet('_r4uAfterSignIn', null); RT.auth().catch(function () {}); }
    }
    btn.addEventListener('click', async function () {
      err.classList.remove('on');
      var input;
      try { input = opts.collect(); } catch (e) { err.textContent = e.message; err.classList.add('on'); return; }
      if (opts.signIn && !RT.user()) {
        if (!AUTH && lsGet('_r4uHadAccount') === '1') { try { await RT.auth(); } catch (e) {} }   // signed in before: let the session load
        if (!RT.user()) { var u = await RT.ask(opts); if (!u) return; }
      }
      btn.disabled = true; out.classList.remove('on');
      var msgs = opts.messages || ['Working on it…'], k = 0, label = status.querySelector('.lbl');
      label.textContent = msgs[0]; status.classList.add('on');
      var iv = setInterval(function () { k = Math.min(k + 1, msgs.length - 1); label.textContent = msgs[k]; }, 5000);
      try {
        var result = await RT.run(opts.tool, input, function (m) { label.textContent = m; });
        out.setAttribute('data-job', RT.lastJob || '');
        opts.render(result);
        out.classList.add('on');
        out.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } catch (e) {
        if (e.code === 'sign-in-required') RT.passCard(out, 'sign-in', opts);
        else if (e.code === 'free-used') RT.passCard(out, 'limit', opts);
        else { err.textContent = e.message || 'Something went wrong. Please try again.'; err.classList.add('on'); }
      } finally {
        clearInterval(iv); status.classList.remove('on'); btn.disabled = false;
      }
    });
  };
})();
