/* Office Career — the reason to come back, shared by every game and the games hub.
   One career across all games (saved on this device):
   - XP from every round → a job title from Intern to CEO, then endless Legend tiers
   - a daily streak (play any game each day), with "chai break" passes that save one missed day
   - 3 daily missions (new every day) + a bonus when all 3 are done
   - a game of the day with 2× XP
   - badges
   Games feed it through kit.js (results, daily challenge, shares); the hub draws "Your desk" from it.
   Load before kit.js:  <script src="/games/career.js?v=…"></script> */
(function () {
  'use strict';
  if (window.OAC) return;
  var KEY = 'oa:career';
  var mem = {};
  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return k in mem ? mem[k] : d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { mem[k] = v; } }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(n) { return Math.round(n).toLocaleString('en-IN'); }
  function day(off) { var d = new Date(); if (off) d.setDate(d.getDate() + off); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function hash(s) { var h = 1779033703 ^ s.length; for (var i = 0; i < s.length; i++) { h = Math.imul(h ^ s.charCodeAt(i), 3432918353); h = h << 13 | h >>> 19; } return h >>> 0; }
  function rng(seed) { var a = hash(seed) || 1; return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function track(e, l) { try { if (window.r4t) window.r4t(e, l); } catch (x) {} }
  function resetsIn() { var n = new Date(), m = new Date(n); m.setHours(24, 0, 0, 0); var s = (m - n) / 1000; var h = Math.floor(s / 3600), mi = Math.floor(s % 3600 / 60); return h ? h + 'h ' + mi + 'm' : mi + 'm'; }

  /* the games, in hub order */
  var GAMES = [
    { slug: 'corporate-ladder', name: 'Corporate Ladder', e: '🏢' },
    { slug: 'commute-dash', name: 'Commute Dash', e: '🛵' },
    { slug: 'who-stole-my-tiffin', name: 'Who Stole My Tiffin?', e: '🕵️' },
    { slug: 'chai-tapri-tycoon', name: 'Chai Tapri Tycoon', e: '☕' },
    { slug: 'ask-for-a-hike', name: 'Ask for a Hike', e: '💸' },
    { slug: 'sneak-out-at-6', name: 'Sneak Out at 6', e: '🕕' },
    { slug: 'it-helpdesk-hero', name: 'IT Helpdesk Hero', e: '🛠️' },
    { slug: 'office-cricket', name: 'Office Cricket', e: '🏏' },
    { slug: 'typing-race', name: 'Typing Race', e: '⌨️' },
    { slug: 'inbox-zero', name: 'Inbox Zero', e: '📧' },
    { slug: 'naukri-life', name: 'Naukri Life', e: '🎲' }
  ];
  function game(slug) { for (var i = 0; i < GAMES.length; i++) if (GAMES[i].slug === slug) return GAMES[i]; return null; }
  function url(slug) { return '/games/' + slug + '/'; }

  /* job titles: XP needed to reach each; past CEO, a Legend tier every 1,500 XP */
  var RANKS = [
    ['Intern', '🎒', 0], ['Trainee', '📎', 100], ['Associate', '💼', 250], ['Senior Associate', '📊', 450],
    ['Team Lead', '🧭', 700], ['Assistant Manager', '📋', 1000], ['Manager', '👔', 1400], ['Senior Manager', '🗂️', 1900],
    ['Director', '🏢', 2500], ['Vice President', '🚀', 3200], ['CXO', '⭐', 4000], ['CEO', '👑', 5000]
  ];
  var ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
  function rankAt(i) {
    if (i < RANKS.length) return { idx: i, name: RANKS[i][0], e: RANKS[i][1], from: RANKS[i][2] };
    var k = i - RANKS.length + 1; return { idx: i, name: 'Office Legend ' + (k <= 10 ? ROMAN[k - 1] : k), e: '🦁', from: 5000 + k * 1500 };
  }
  function rank(xp) {
    var i = 0; while (rankAt(i + 1).from <= xp) i++;
    var r = rankAt(i), n = rankAt(i + 1);
    r.next = n; r.xp = xp; r.need = n.from - xp; r.pct = Math.max(0, Math.min(100, (xp - r.from) / (n.from - r.from) * 100));
    return r;
  }

  /* ---------- state ---------- */
  function blank() { return { v: 1, xp: 0, t: { rounds: 0, wins: 0, stars: 0, missions: 0, perfect: 0, gotd: 0, shares: 0, rivals: 0 }, g: {}, s: { n: 0, last: '', best: 0, freeze: 0 }, b: {}, day: null, last: null }; }
  var S = lsGet(KEY, null); if (!S || S.v !== 1) S = blank();
  function save() { lsSet(KEY, S); }
  /* someone else (another tab) may have saved: read before changing */
  function fresh() { var x = lsGet(KEY, null); if (x && x.v === 1) S = x; }

  /* ---------- game of the day + missions ---------- */
  function gotd(d) {
    d = d || day(); var r = rng('gotd:' + d), i = Math.floor(r() * GAMES.length);
    var prev = Math.floor(rng('gotd:' + yesterdayOf(d))() * GAMES.length); if (i === prev) i = (i + 1) % GAMES.length;
    return GAMES[i];
  }
  function yesterdayOf(d) { var p = d.split('-'), x = new Date(+p[0], +p[1] - 1, +p[2]); x.setDate(x.getDate() - 1); return x.getFullYear() + '-' + ('0' + (x.getMonth() + 1)).slice(-2) + '-' + ('0' + x.getDate()).slice(-2); }
  var MDEF = {
    gotd: function (D) { var g = game(D.gs) || gotd(); return { t: 'Play today’s game: ' + g.name, n: 1, of: 'gotd', go: g.slug, e: g.e }; },
    rounds3: function () { return { t: 'Play 3 rounds of any game', n: 3, of: 'rounds', e: '🎮' }; },
    wins2: function () { return { t: 'Win 2 rounds', n: 2, of: 'wins', e: '🥇' }; },
    stars5: function () { return { t: 'Collect 5 stars', n: 5, of: 'stars', e: '⭐' }; },
    variety2: function () { return { t: 'Play 2 different games', n: 2, of: 'games', e: '🔀' }; },
    variety3: function () { return { t: 'Play 3 different games', n: 3, of: 'games', e: '🔀' }; },
    daily1: function () { return { t: 'Play a Daily Challenge in any game', n: 1, of: 'daily', e: '📅' }; },
    best1: function () { return { t: 'Beat your best score in any game', n: 1, of: 'best', e: '📈' }; },
    share1: function () { return { t: 'Challenge a friend on WhatsApp', n: 1, of: 'share', e: '💬' }; },
    newg1: function (D) { var g = game(D.ng); return { t: 'Try a new game: ' + (g ? g.name : 'any game'), n: 1, of: 'newg', go: g && g.slug, e: g ? g.e : '🆕' }; }
  };
  /* today's record: created on first look each day, so missions stay fixed for the day */
  function today() {
    var d = day();
    if (!S.day || S.day.d !== d) {
      var r = rng('missions:' + d), g = gotd(d);
      var unplayed = GAMES.filter(function (x) { return !S.g[x.slug] && x.slug !== g.slug; });
      var B = ['rounds3', 'wins2', 'stars5', 'variety2', 'variety3'], C = ['daily1', 'best1', 'share1'];
      if (unplayed.length && S.t.rounds) C.push('newg1', 'newg1');
      var c = C[Math.floor(r() * C.length)];
      S.day = { d: d, gs: g.slug, ms: ['gotd', B[Math.floor(r() * B.length)], c], ng: c === 'newg1' ? unplayed[Math.floor(r() * unplayed.length)].slug : null,
        rounds: 0, wins: 0, stars: 0, games: [], daily: 0, best: 0, share: 0, gotd: 0, newg: 0, done: [], bonus: false, xp: 0 };
    }
    return S.day;
  }
  function count(D, of) { return of === 'games' ? D.games.length : (D[of] || 0); }
  function missions() {
    var D = today();
    return D.ms.map(function (id) { var m = MDEF[id](D); m.id = id; m.have = Math.min(m.n, count(D, m.of)); m.done = D.done.indexOf(id) >= 0; return m; });
  }

  /* ---------- streak ---------- */
  function streakNow() {
    var s = S.s, t = day();
    if (s.last === t || s.last === day(-1)) return { n: s.n, alive: true, at: s.last !== t, freeze: s.freeze, best: s.best };
    if (s.last === day(-2) && s.freeze > 0) return { n: s.n, alive: true, at: true, saving: true, freeze: s.freeze, best: s.best };
    return { n: 0, alive: false, freeze: s.freeze, best: s.best, lost: s.n };
  }
  /* first round of the day moves the streak; returns what happened */
  function bumpStreak() {
    var s = S.s, t = day(), ev = {};
    if (s.last === t) return ev;
    if (s.last === day(-1)) s.n++;
    else if (s.last === day(-2) && s.freeze > 0) { s.freeze--; s.n++; ev.saved = true; }
    else s.n = 1;
    s.last = t; s.best = Math.max(s.best, s.n);
    if (s.n % 7 === 0 && s.freeze < 2) { s.freeze++; ev.freeze = true; }
    ev.first = true; ev.n = s.n; return ev;
  }

  /* ---------- badges ---------- */
  var BADGES = [
    ['first', '🎉', 'Joining day', 'Play your first round', function () { return S.t.rounds >= 1; }],
    ['explorer', '🧭', 'Explorer', 'Play 5 different games', function () { return Object.keys(S.g).length >= 5; }],
    ['tour', '🗺️', 'Office tour', 'Play all 11 games', function () { return GAMES.every(function (g) { return S.g[g.slug]; }); }],
    ['streak3', '🔥', 'On a roll', 'Reach a 3-day streak', function () { return S.s.best >= 3; }],
    ['streak7', '📅', 'Full week', 'Reach a 7-day streak', function () { return S.s.best >= 7; }],
    ['streak30', '🏆', 'Employee of the month', 'Reach a 30-day streak', function () { return S.s.best >= 30; }],
    ['perfect', '✅', 'Perfect day', 'Finish all 3 missions in a day', function () { return S.t.perfect >= 1; }],
    ['missions25', '📋', 'Task master', 'Finish 25 missions', function () { return S.t.missions >= 25; }],
    ['stars50', '⭐', 'Star performer', 'Collect 50 stars', function () { return S.t.stars >= 50; }],
    ['wins25', '🥇', 'Closer', 'Win 25 rounds', function () { return S.t.wins >= 25; }],
    ['rounds100', '⏰', 'Overtime', 'Play 100 rounds', function () { return S.t.rounds >= 100; }],
    ['share', '💬', 'Team player', 'Challenge a friend on WhatsApp', function () { return S.t.shares >= 1; }],
    ['rival', '⚔️', 'Office rivalry', 'Beat a friend’s challenge', function () { return S.t.rivals >= 1; }],
    ['gotd7', '📰', 'Trendsetter', 'Play the game of the day on 7 days', function () { return S.t.gotd >= 7; }],
    ['manager', '👔', 'Cabin with a door', 'Reach Manager', function () { return S.xp >= 1400; }],
    ['ceo', '👑', 'Corner office', 'Reach CEO', function () { return S.xp >= 5000; }]
  ];
  function newBadges() {
    var got = [];
    BADGES.forEach(function (b) { if (!S.b[b[0]] && b[4]()) { S.b[b[0]] = day(); got.push({ id: b[0], e: b[1], name: b[2], desc: b[3] }); } });
    return got;
  }
  function badges() { return BADGES.map(function (b) { return { id: b[0], e: b[1], name: b[2], desc: b[3], at: S.b[b[0]] || null }; }); }

  /* ---------- progress that is not a round ---------- */
  function finishMissions(D, out) {
    missions().forEach(function (m) {
      if (!m.done && m.have >= m.n) { D.done.push(m.id); S.t.missions++; S.xp += 40; D.xp += 40; out.missions.push(m); out.xp += 40; out.parts.push(['Mission', 40]); track('gm_mission', m.id); }
    });
    if (!D.bonus && D.done.length >= D.ms.length) { D.bonus = true; S.t.perfect++; S.xp += 60; D.xp += 60; out.xp += 60; out.parts.push(['All missions', 60]); out.perfect = true; track('gm_mission', 'all 3'); }
  }
  function emptyOut() { return { xp: 0, parts: [], missions: [], badges: [], perfect: false }; }
  function wrapUp(out, before) {
    out.badges = newBadges();
    var r0 = rank(before), r1 = rank(S.xp);
    if (r1.idx > r0.idx) { out.promoted = r1; track('gm_rank', r1.name); }
    out.rank = r1; out.streak = streakNow(); out.missionList = missions(); out.day = today();
    save(); return out;
  }
  /* mark('share'|'daily'|'rival') — counts toward missions/badges, returns news (missions done, badges) */
  function mark(kind, slug) {
    fresh(); var D = today(), before = S.xp, out = emptyOut();
    if (kind === 'share') { D.share++; S.t.shares++; }
    else if (kind === 'daily') { D.daily++; }
    else if (kind === 'rival') { S.t.rivals++; }
    finishMissions(D, out);
    return wrapUp(out, before);
  }
  /* a finished round. o: {slug, win, stars, best (new best?), daily (was the daily challenge?)} */
  function round(o) {
    fresh(); var D = today(), before = S.xp, out = emptyOut(), slug = o.slug;
    var isG = slug === D.gs, isNew = !S.g[slug];
    var st = bumpStreak(); out.streakEv = st;
    var base = 10, xp = base; out.parts.push(['Round played', base]);
    if (o.win) { xp += 10; out.parts.push(['Win', 10]); }
    var stars = Math.max(0, Math.min(3, +o.stars || 0)); if (stars) { xp += stars * 5; out.parts.push(['★'.repeat(stars), stars * 5]); }
    if (o.best) { xp += 15; out.parts.push(['New best', 15]); }
    if (o.daily) { xp += 10; out.parts.push(['Daily challenge', 10]); }
    if (isG) { out.parts.push(['Game of the day 2×', xp]); xp *= 2; }
    if (st.first && st.n > 1) { var sb = 5 * Math.min(st.n, 10); xp += sb; out.parts.push(['🔥 ' + st.n + '-day streak', sb]); }
    if (st.first) track('gm_day', 'streak ' + st.n);
    S.xp += xp; D.xp += xp; out.xp += xp;
    S.t.rounds++; if (o.win) S.t.wins++; S.t.stars += stars; S.g[slug] = (S.g[slug] || 0) + 1; S.last = slug;
    D.rounds++; if (o.win) D.wins++; D.stars += stars; if (D.games.indexOf(slug) < 0) D.games.push(slug);
    if (o.best) D.best++; if (o.daily) D.daily++;
    if (isG) { if (!D.gotd) S.t.gotd++; D.gotd++; }
    if (isNew && D.ng === slug) D.newg++;
    finishMissions(D, out);
    return wrapUp(out, before);
  }

  /* what to play next: the first unfinished mission that points somewhere, else the game of the day */
  function nextUp(cur) {
    var ms = missions(), D = today();
    for (var i = 0; i < ms.length; i++) {
      var m = ms[i]; if (m.done) continue;
      var to = m.go || (m.of === 'daily' ? dailyLeft(cur) : null) || (cur || D.gs);
      if (m.go === cur || (!m.go && to === cur)) return { m: m, here: true };
      return { m: m, slug: to, g: game(to) };
    }
    return null;
  }
  function dailyLeft(cur) {
    var t = day(), c = cur && !playedDaily(cur, t) ? cur : null; if (c) return c;
    for (var i = 0; i < GAMES.length; i++) if (!playedDaily(GAMES[i].slug, t)) return GAMES[i].slug;
    return null;
  }
  function playedDaily(slug, t) { var d = lsGet('oa:' + slug + ':daily', {}); return d && d.date === (t || day()); }
  /* per-game snapshot for hub cards */
  function peek(slug) {
    var lv = lsGet('oa:' + slug + ':levels', {}), hi = 0, stars = 0;
    for (var k in lv) { if (lv[k] && lv[k].stars > 0) hi = Math.max(hi, +k); stars += (lv[k] && lv[k].stars) || 0; }
    var D = S.day && S.day.d === day() ? S.day : null;
    return { rounds: S.g[slug] || 0, level: hi, stars: stars, today: !!(D && D.games.indexOf(slug) >= 0), daily: playedDaily(slug) };
  }

  /* ---------- the results-screen strip (games) ---------- */
  function strip(res, cur) {
    var r = res.rank, st = res.streak, ms = res.missionList, D = res.day;
    var h = '<div class="oa-car" aria-label="Your office career">';
    h += '<div class="oa-car-top"><b class="oa-car-xp">+' + fmt(res.xp) + ' XP</b>' +
      '<span class="oa-car-rank">' + r.e + ' ' + esc(r.name) + '</span>' +
      (st.n ? '<span class="oa-car-st" title="Daily streak">🔥 ' + st.n + (st.n === 1 ? ' day' : ' days') + '</span>' : '') + '</div>';
    h += '<div class="oa-car-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + Math.round(r.pct) + '" aria-label="Progress to ' + esc(r.next.name) + '"><i style="width:' + r.pct.toFixed(1) + '%"></i></div>';
    h += '<div class="oa-car-to">' + fmt(r.need) + ' XP to ' + r.next.e + ' ' + esc(r.next.name) + '</div>';
    if (res.parts.length) h += '<div class="oa-car-parts">' + res.parts.map(function (p) { return esc(p[0]) + ' +' + p[1]; }).join(' · ') + '</div>';
    var nd = ms.filter(function (m) { return m.done; }).length;
    h += '<div class="oa-car-mh"><b>Today’s missions</b><span>' + nd + '/' + ms.length + '</span></div><ul class="oa-car-ms">';
    ms.forEach(function (m) { h += '<li class="' + (m.done ? 'done' : '') + '"><i aria-hidden="true">' + (m.done ? '✓' : m.e) + '</i><span>' + esc(m.t) + '</span><em>' + (m.done ? 'Done' : m.have + '/' + m.n) + '</em></li>'; });
    h += '</ul>';
    if (D.bonus) h += '<div class="oa-car-done">🎉 All missions done! New ones in ' + resetsIn() + '. Come back tomorrow to keep your 🔥 streak.</div>';
    else {
      var nx = nextUp(cur);
      if (nx && !nx.here && nx.g) h += '<a class="oa-car-next" href="' + url(nx.slug) + '">Next: ' + nx.g.e + ' ' + esc(nx.g.name) + ' →</a>';
      else if (nx && nx.here) h += '<div class="oa-car-tip">Play again here to finish: ' + esc(nx.m.t.toLowerCase()) + '</div>';
    }
    h += '<a class="oa-car-desk" href="/games/">Your desk, streak & badges →</a></div>';
    return h;
  }

  /* ---------- "Your desk" on the games hub ---------- */
  function desk(box) {
    fresh(); var D = today(), r = rank(S.xp), st = streakNow(), ms = missions(), g = game(D.gs), bs = badges();
    var got = bs.filter(function (b) { return b.at; }).length, newbie = !S.t.rounds;
    var h = '<div class="dk-head"><h2 id="dk-h">' + (newbie ? 'Start your office career' : 'Your desk') + '</h2><span class="dk-save">Saved on this device</span></div>';
    if (newbie) h += '<p class="dk-intro">Every round you play earns XP and a promotion from Intern to CEO. Play daily to build a streak, and finish 3 new missions every day.</p>';
    h += '<div class="dk-grid">';
    /* rank */
    h += '<div class="dk-card dk-rank"><div class="dk-l">Job title</div><div class="dk-big"><span aria-hidden="true">' + r.e + '</span> ' + esc(r.name) + '</div>' +
      '<div class="dk-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + Math.round(r.pct) + '" aria-label="Progress to ' + esc(r.next.name) + '"><i style="width:' + r.pct.toFixed(1) + '%"></i></div>' +
      '<div class="dk-s">' + fmt(S.xp) + ' XP · ' + fmt(r.need) + ' to ' + esc(r.next.name) + '</div></div>';
    /* streak */
    var sTxt = !st.alive ? (st.lost > 1 ? 'Your ' + st.lost + '-day streak ended. Play today to start again.' : 'Play any game today to start a streak.')
      : st.saving ? 'You missed yesterday: play today and a chai break saves your streak.'
      : st.at ? 'Play today to keep it going.' : 'Done for today. Come back tomorrow!';
    h += '<div class="dk-card dk-streak' + (st.alive && !st.at ? ' ok' : '') + '"><div class="dk-l">Daily streak</div><div class="dk-big"><span aria-hidden="true">🔥</span> ' + st.n + (st.n === 1 ? ' day' : ' days') + '</div>' +
      '<div class="dk-s">' + sTxt + '</div><div class="dk-s dk-fz">' + (st.freeze ? '☕ ' + st.freeze + ' chai break' + (st.freeze === 1 ? '' : 's') + ' ready: saves a missed day' : '☕ Every 7 days in a row earns a chai break') + (st.best > 1 ? ' · best ' + st.best + ' days' : '') + '</div></div>';
    /* game of the day */
    h += '<a class="dk-card dk-gotd" href="' + url(g.slug) + '"><div class="dk-l">Game of the day · 2× XP</div><div class="dk-big"><span aria-hidden="true">' + g.e + '</span> ' + esc(g.name) + '</div><div class="dk-s">' + (D.gotd ? '✓ Played today. Play again for more 2× XP.' : 'Double XP on every round today.') + '</div><span class="dk-go">Play →</span></a>';
    h += '</div>';
    /* missions */
    var nd = ms.filter(function (m) { return m.done; }).length;
    h += '<div class="dk-card dk-ms"><div class="dk-mh"><b>Today’s missions</b><span>' + nd + '/' + ms.length + ' · new in ' + resetsIn() + '</span></div><ul>';
    ms.forEach(function (m) {
      var to = m.go || (m.of === 'daily' ? dailyLeft() : null) || S.last || D.gs;
      h += '<li class="' + (m.done ? 'done' : '') + '"><i aria-hidden="true">' + (m.done ? '✓' : m.e) + '</i><div><span>' + esc(m.t) + '</span><div class="dk-mb"><i style="width:' + (m.have / m.n * 100) + '%"></i></div></div>' +
        (m.done ? '<em>+40 XP</em>' : '<a href="' + url(to) + '">Play →</a>') + '</li>';
    });
    h += '</ul><div class="dk-bonus' + (D.bonus ? ' ok' : '') + '">' + (D.bonus ? '🎉 All 3 done today: +60 XP bonus earned. New missions tomorrow.' : 'Finish all 3 for a +60 XP bonus.') + '</div></div>';
    /* badges */
    h += '<details class="dk-card dk-bd"><summary><b>Badges</b><span>' + got + '/' + bs.length + '</span></summary><ul>';
    bs.forEach(function (b) { h += '<li class="' + (b.at ? 'on' : '') + '" title="' + esc(b.desc) + '"><i aria-hidden="true">' + (b.at ? b.e : '🔒') + '</i><b>' + esc(b.name) + '</b><span>' + esc(b.desc) + '</span></li>'; });
    h += '</ul></details>';
    box.innerHTML = h;
    /* small status on each game card */
    GAMES.forEach(function (x) {
      var a = document.querySelector('a.gc[href="' + url(x.slug) + '"]'); if (!a) return;
      var p = peek(x.slug), tag = a.querySelector('.dk-tag'); if (tag) tag.remove();
      var t = x.slug === D.gs ? '2× XP today' : p.today ? '✓ Today' : p.level ? 'Level ' + p.level : '';
      if (!t) return; tag = document.createElement('span'); tag.className = 'dk-tag' + (x.slug === D.gs ? ' hot' : p.today ? ' ok' : ''); tag.textContent = t; a.appendChild(tag);
    });
  }

  window.OAC = {
    GAMES: GAMES, game: game, rank: rank, missions: missions, streak: streakNow, gotd: function () { return game(today().gs); },
    round: round, mark: mark, strip: strip, desk: desk, peek: peek, nextUp: nextUp, badges: badges, resetsIn: resetsIn,
    xp: function () { return S.xp; }, state: function () { fresh(); today(); return S; }
  };
})();
