/* Interview Prep — the mock interview chat (server: /.netlify/functions/interview-chat).
 * One chat: the interviewer asks 6 questions for their job; after each answer they get a
 * score, one fix and a stronger answer; "Ask the coach" gets advice instead. Then a score.
 * Google sign-in; 1 free mock a month, unlimited with the Job Hunt Pass (checked by the server).
 * The chat is kept in sessionStorage so a reload (or switching apps on a phone) doesn't lose it. */
(function () {
  var RT = window.R4UTools; if (!RT) return;
  var esc = RT.esc, $ = function (id) { return document.getElementById(id); };
  var API = '/.netlify/functions/interview-chat', KEY = 'r4uIvc', MAXAGE = 7000 * 1000;
  var input = RT.mountResumeInput($('resume'));
  var tool = $('tool'), setup = $('ivSetup'), chat = $('ivChat'), log = $('ivLog'), ta = $('ivText'), send = $('ivSend');
  var err = $('err'), cerr = $('ivErr'), sum = $('ivSum'), sticky = $('ivSticky'), comp = $('ivCompWrap'), sugg = $('ivSugg');
  var S = null, mode = 'answer', busy = false;

  /* ---------- ads: /interview-prep/?role=Staff%20Nurse ---------- */
  var q0 = null; try { q0 = new URLSearchParams(location.search); } catch (e) {}
  var role0 = q0 ? String(q0.get('role') || '').replace(/[<>]/g, '').trim().slice(0, 60) : '';
  if (role0) { $('role').value = role0; $('ivH').innerHTML = 'Practise your <span>' + esc(role0) + '</span> interview'; }

  function save() { try { if (S) sessionStorage.setItem(KEY, JSON.stringify(S)); else sessionStorage.removeItem(KEY); } catch (e) {} }
  function showErr(el, m) { el.textContent = m; el.classList.add('on'); }
  function hideErr() { err.classList.remove('on'); cerr.classList.remove('on'); }
  async function api(b) {
    b.idToken = await RT.token();
    var r, j = {};
    try { r = await fetch(API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }); } catch (e) { var x = new Error('No internet connection. Check it and try again.'); x.code = 'net'; throw x; }
    try { j = await r.json(); } catch (e) {}
    if (!r.ok) { var e2 = new Error(j.error || 'Something went wrong. Please try again.'); e2.code = j.code; e2.status = r.status; e2.body = j; throw e2; }
    return j;
  }

  /* ---------- the chat log ---------- */
  function scoreCls(n) { return n >= 8 ? 'hi' : n >= 5 ? 'md' : 'lo'; }
  function el(item) {
    var d = document.createElement('div');
    if (item.t === 'ai') { d.className = 'iv-m iv-ai'; d.innerHTML = (item.n ? '<span class="iv-lbl">Question ' + item.n + ' of ' + item.of + '</span>' : '') + esc(item.x); }
    else if (item.t === 'say') { d.className = 'iv-say'; d.textContent = item.x; }
    else if (item.t === 'me') { d.className = 'iv-m iv-me'; d.innerHTML = (item.ask ? '<span class="iv-lbl">To the coach</span>' : '') + esc(item.x); }
    else if (item.t === 'coach') { d.className = 'iv-m iv-coach'; d.innerHTML = '<span class="iv-lbl">Coach</span>' + esc(item.x); }
    else if (item.t === 'fb') {
      var f = item.f; d.className = 'iv-fb';
      d.innerHTML = '<div class="iv-fbh">' + (f.score ? '<span class="iv-sc ' + scoreCls(f.score) + '">' + f.score + '/10</span>' : '') + esc(f.good || 'Feedback') + '</div>'
        + (f.improve ? '<p><b>Fix:</b> ' + esc(f.improve) + '</p>' : '')
        + (f.better ? '<details><summary>See a stronger answer</summary><div class="iv-better">' + esc(f.better) + '</div><button type="button" class="copy" data-copy="' + esc(f.better) + '">Copy</button></details>' : '');
    }
    return d;
  }
  function add(item, keep) { if (keep !== false) S.items.push(item); log.appendChild(el(item)); log.scrollTop = log.scrollHeight; }
  var typing = null;
  function showTyping(on) {
    if (on && !typing) { typing = document.createElement('div'); typing.className = 'iv-typing'; typing.setAttribute('aria-label', 'Interviewer is typing'); typing.innerHTML = '<i></i><i></i><i></i>'; log.appendChild(typing); log.scrollTop = log.scrollHeight; }
    if (!on && typing) { typing.remove(); typing = null; }
  }
  function paintHead() {
    var n = S.done ? S.of : Math.min(S.q, S.of);
    $('ivStep').textContent = (S.role ? S.role + ' · ' : '') + (S.done ? 'Finished' : 'Question ' + n + ' of ' + S.of);
    $('ivProg').style.width = Math.round(((S.done ? S.of : S.q - 1) / S.of) * 100) + '%';
    comp.hidden = !!S.done; $('ivEnd').hidden = !!S.done;
  }
  function setMode(m) {
    mode = m;
    chat.querySelectorAll('[data-mode]').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-mode') === m ? 'true' : 'false'); });
    ta.placeholder = m === 'ask' ? 'Ask the coach anything…' : 'Type your answer…';
    ta.setAttribute('aria-label', m === 'ask' ? 'Your question for the coach' : 'Your answer');
    $('ivHint').textContent = m === 'ask' ? 'The coach answers, then you can answer the question.' : 'Answer like you would out loud. Aim for 4–6 sentences.';
  }
  function setBusy(b) { busy = b; send.disabled = b; sugg.style.visibility = b ? 'hidden' : ''; showTyping(b); }
  function openChat() {
    setup.hidden = true; chat.classList.add('on'); if (sticky) sticky.hidden = true;
    log.innerHTML = ''; S.items.forEach(function (it) { add(it, false); });
    if (S.summary) showSummary(S.summary); else sum.innerHTML = '';
    paintHead(); setMode('answer');
  }
  function backToSetup() {
    S = null; save(); chat.classList.remove('on'); setup.hidden = false; sum.innerHTML = ''; hideErr();
    tool.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /* ---------- start ---------- */
  function limitCard() {
    $('ivLimit').innerHTML = '<div class="card passcard" style="margin:14px 0 0"><span class="eyebrow">Job Hunt Pass</span><h2>You\'ve used this month\'s free mock interview</h2>'
      + '<p>Keep practising with unlimited mock interviews — plus unlimited cover letters and LinkedIn rewrites. From ' + RT.fromPrice() + ' for 7 days.</p>'
      + '<a class="btn" href="' + RT.passUrl('interview', '/interview-prep/') + '">Get the Job Hunt Pass</a></div>';
    RT.track('interview chat → free used');
  }
  async function start() {
    hideErr(); $('ivLimit').innerHTML = '';
    var role = $('role').value.trim();
    if (role.length < 2) { showErr(err, 'Type the job you\'re preparing for — for example "Sales Executive".'); $('role').focus(); return; }
    var r = {}; try { r = input.get(); } catch (e) { r = {}; }     // the resume is optional
    try { if (!RT.user() && localStorage.getItem('_r4uHadAccount') === '1') await RT.auth(); } catch (e) {}
    if (!RT.user()) {
      var u = await RT.ask({ tool: 'interview', signInTitle: 'Sign in to start your free mock interview', signInText: 'It\'s free — one full mock interview a month comes with your Google account.' });
      if (!u) return;
    }
    var go = $('go'); go.disabled = true; go.textContent = 'Starting your interview…';
    try {
      var j = await api({ action: 'start', role: role, level: $('level').value, jobPost: $('jd').value.trim(), resumeText: r.resumeText || '' });
      S = { sid: j.sid, role: role, q: j.q || 1, of: j.of || 6, items: [], done: false, at: Date.now() };
      if (j.reply.say) S.items.push({ t: 'say', x: j.reply.say });
      S.items.push({ t: 'ai', x: j.reply.question, n: 1, of: S.of });
      save(); openChat(); RT.track('interview chat → started' + (r.resumeText ? ' (with resume)' : ''));
      chat.scrollIntoView({ behavior: 'smooth', block: 'start' }); setTimeout(function () { try { ta.focus({ preventScroll: true }); } catch (e) {} }, 400);
    } catch (e) {
      if (e.code === 'free-used') limitCard();
      else showErr(err, e.message);
    } finally { go.disabled = false; go.textContent = 'Start my mock interview'; }
  }
  $('go').addEventListener('click', start);
  $('role').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); start(); } });

  /* ---------- a turn ---------- */
  async function turn(text, kind) {
    if (busy || !S || S.done) return;
    text = String(text || '').trim();
    if (!text) { showErr(cerr, kind === 'ask' ? 'Type your question for the coach.' : 'Type your answer first.'); ta.focus(); return; }
    hideErr(); stopMic();
    var mine = { t: 'me', x: text, ask: kind === 'ask' }; add(mine);
    if (ta.value.trim() === text) { ta.value = ''; grow(); }
    setBusy(true);
    try {
      var j = await api({ action: 'turn', sid: S.sid, kind: kind, text: text });
      var rp = j.reply || {};
      if (rp.coach) { add({ t: 'coach', x: rp.coach }); add({ t: 'say', x: 'Back to question ' + S.q + ' — answer when you\'re ready.' }); setMode('answer'); RT.track('interview chat → coach'); }
      if (rp.feedback) { add({ t: 'fb', f: rp.feedback }); RT.track('interview chat → answer ' + S.q); }
      if (rp.question && !rp.coach) { S.q = j.q; add({ t: 'ai', x: rp.question, n: j.q, of: S.of }); }
      if (j.done) finish(rp.summary);
      save(); paintHead();
    } catch (e) {
      showTyping(false); S.items.pop(); if (log.lastChild) log.lastChild.remove();     // take the message back so they can send it again
      if (!ta.value.trim()) { ta.value = text; grow(); }
      if (e.code === 'done' && e.body && e.body.summary) finish(e.body.summary);
      else if (e.code === 'expired') { showErr(cerr, e.message); S.done = true; save(); paintHead(); showRestart(); }
      else if (e.status === 401) showErr(cerr, 'Please sign in again to keep going.');
      else showErr(cerr, e.message);
    } finally { setBusy(false); }
  }
  send.addEventListener('click', function () { turn(ta.value, mode); });
  ta.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey && window.matchMedia && matchMedia('(pointer:fine)').matches) { e.preventDefault(); turn(ta.value, mode); }
  });
  function grow() { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 180) + 'px'; }
  ta.addEventListener('input', grow);
  chat.addEventListener('click', function (e) {
    var m = e.target.closest('[data-mode]'); if (m) { setMode(m.getAttribute('data-mode')); ta.focus(); return; }
    var c = e.target.closest('[data-copy]'); if (c) { RT.copy(c.getAttribute('data-copy'), c); RT.track('interview chat → copy'); return; }
    if (e.target.closest('[data-again]')) { RT.track('interview chat → again'); backToSetup(); }
  });
  sugg.addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) turn(b.textContent, 'ask'); });

  /* ---------- the end ---------- */
  function showSummary(s) {
    var n = s.score || 0, c = n >= 8 ? '#16a34a' : n >= 5 ? '#d97706' : '#dc2626';
    var wa = 'https://wa.me/919309014196?text=' + encodeURIComponent('Hello Resume4U, mock interview ' + (S.role || ''));
    sum.innerHTML = '<div class="card iv-sum"><div class="iv-sum-top">'
      + (n ? '<div class="iv-ring" style="--p:' + n * 10 + ';--c:' + c + '"><b>' + n + '<small>/10</small></b></div>' : '')
      + '<div><h2>Your interview score</h2><p>' + esc(s.verdict || 'Well done for practising.') + '</p></div></div>'
      + '<div class="iv-cols">'
      + ((s.strengths || []).length ? '<div><h3>What you did well</h3><ul>' + s.strengths.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>' : '')
      + ((s.work_on || []).length ? '<div><h3>Work on next</h3><ul>' + s.work_on.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>' : '')
      + '</div><div class="iv-acts"><button type="button" class="btn" data-again>Practise again</button>'
      + '<a class="btn ghost" href="/courses/?role=' + encodeURIComponent(S.role || '') + '">Free courses for this job</a>'
      + '<a class="btn ghost" href="' + wa + '" target="_blank" rel="noopener">Practise on WhatsApp</a></div></div>';
  }
  function showRestart() { sum.innerHTML = '<div class="iv-acts"><button type="button" class="btn" data-again>Start a new interview</button></div>'; }
  function finish(s) {
    S.done = true; S.summary = s || {}; save(); paintHead(); showSummary(S.summary);
    RT.track('interview chat → finished'); setTimeout(function () { sum.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 150);
  }
  $('ivEnd').addEventListener('click', async function () {
    if (busy || !S || S.done) return;
    hideErr(); setBusy(true); var b = this; b.disabled = true;
    try { var j = await api({ action: 'finish', sid: S.sid }); finish(j.reply && j.reply.summary); }
    catch (e) { if (e.code === 'done' && e.body && e.body.summary) finish(e.body.summary); else if (e.code === 'expired') { S.done = true; save(); paintHead(); showRestart(); showErr(cerr, e.message); } else showErr(cerr, e.message); }
    finally { setBusy(false); b.disabled = false; }
  });

  /* ---------- speak instead of typing (where the browser can) ---------- */
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition, rec = null, base = '';
  var mic = $('ivMic');
  function stopMic() { if (rec) { try { rec.stop(); } catch (e) {} } }
  if (SR && mic) {
    mic.hidden = false;
    mic.addEventListener('click', function () {
      if (rec) { stopMic(); return; }
      try {
        rec = new SR(); rec.lang = 'en-IN'; rec.interimResults = true; rec.continuous = true; base = ta.value ? ta.value.replace(/\s*$/, ' ') : '';
        rec.onresult = function (ev) { var t = ''; for (var i = 0; i < ev.results.length; i++) t += ev.results[i][0].transcript; ta.value = base + t; grow(); };
        rec.onend = rec.onerror = function () { rec = null; mic.classList.remove('on'); mic.setAttribute('aria-label', 'Speak your answer'); };
        rec.start(); mic.classList.add('on'); mic.setAttribute('aria-label', 'Stop listening'); RT.track('interview chat → mic');
      } catch (e) { rec = null; }
    });
  }

  /* ---------- hero / sticky buttons ---------- */
  function goTool(e) {
    if (e) e.preventDefault();
    tool.scrollIntoView({ behavior: 'smooth', block: 'start' }); RT.track('interview → hero cta');
    setTimeout(function () { try { (chat.classList.contains('on') ? ta : $('role')).focus({ preventScroll: true }); } catch (x) {} }, 450);
  }
  document.querySelectorAll('[data-iv-go]').forEach(function (a) { a.addEventListener('click', goTool); });
  if ('IntersectionObserver' in window && sticky) {
    var seen = { hero: true, tool: false };
    function paintSticky() { sticky.hidden = seen.hero || seen.tool || chat.classList.contains('on'); }
    new IntersectionObserver(function (es) { es.forEach(function (x) { seen.hero = x.isIntersecting; }); paintSticky(); }, { threshold: 0 }).observe(document.querySelector('.iv-cta'));
    new IntersectionObserver(function (es) { es.forEach(function (x) { seen.tool = x.isIntersecting; }); paintSticky(); }, { threshold: 0, rootMargin: '0px 0px -40% 0px' }).observe(tool);
  }

  /* ---------- back after a reload ---------- */
  try { var old = JSON.parse(sessionStorage.getItem(KEY) || 'null'); if (old && old.sid && Date.now() - (old.at || 0) < MAXAGE) { S = old; openChat(); } else sessionStorage.removeItem(KEY); } catch (e) {}
  try { if (localStorage.getItem('_r4uHadAccount') === '1') RT.auth().catch(function () {}); } catch (e) {}   // ready before they tap Start
})();
