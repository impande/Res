/* support-admin.js — owner's in-house support desk for the WhatsApp bot number.
 *
 * One number serves both the bot and human support. When a user asks for support,
 * whatsapp.js puts them in "support" mode and logs the chat to ticket:<from> (open
 * ones tracked in the set tickets:open). This function lets the owner list those
 * tickets, read a conversation, reply (sent back through the WhatsApp Cloud API),
 * and resolve (hand the chat back to the bot).
 *
 * Guarded by SUPPORT_ADMIN_TOKEN (falls back to WHATSAPP_VERIFY_TOKEN).
 */
const GRAPH = 'https://graph.facebook.com/v21.0';

async function redis(cmd) {
  const url = process.env.UPSTASH_REDIS_REST_URL, tok = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !tok) return null;
  try {
    const r = await fetch(url.replace(/\/$/, '') + '/' + cmd.map(encodeURIComponent).join('/'), {
      headers: { Authorization: 'Bearer ' + tok }
    });
    const j = await r.json().catch(() => ({}));
    return j && j.result;
  } catch (e) { console.error('[support-admin] redis failed', e && e.message); return null; }
}
async function getTicket(from) {
  const v = await redis(['GET', 'ticket:' + from]);
  if (v) { try { return JSON.parse(v); } catch (e) {} }
  return null;
}
async function saveTicket(from, t) {
  await redis(['SET', 'ticket:' + from, JSON.stringify(t), 'EX', '2592000']);
}
async function send(to, text) {
  const token = process.env.WHATSAPP_TOKEN, phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!token || !phoneId) { console.log('[support-admin] NOT SENT — missing token/phoneId. Would send to', to, ':', text); return false; }
  try {
    const r = await fetch(`${GRAPH}/${phoneId}/messages`, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'content-type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', to: to, type: 'text', text: { body: text } })
    });
    return r.ok;
  } catch (e) { console.error('[support-admin] send failed', e && e.message); return false; }
}

exports.handler = async (event) => {
  const H = { 'content-type': 'application/json', 'cache-control': 'no-store', 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'GET,POST,OPTIONS' };
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: H, body: '' };

  const q = event.queryStringParameters || {};
  let body = {};
  if (event.httpMethod === 'POST') { try { body = JSON.parse(event.body || '{}'); } catch (e) {} }
  const token = body.token || q.token || '';
  const ADMIN = process.env.SUPPORT_ADMIN_TOKEN || process.env.WHATSAPP_VERIFY_TOKEN || '';
  if (!ADMIN || token !== ADMIN) return { statusCode: 401, headers: H, body: JSON.stringify({ error: 'unauthorized' }) };

  const action = body.action || q.action || 'list';

  // LIST open tickets (summaries)
  if (action === 'list') {
    const froms = (await redis(['SMEMBERS', 'tickets:open'])) || [];
    const list = [];
    for (const f of froms) {
      const t = await getTicket(f);
      if (!t) { await redis(['SREM', 'tickets:open', f]); continue; }
      const last = t.messages[t.messages.length - 1] || {};
      list.push({ from: f, name: t.name || '', status: t.status || 'open', count: t.messages.length, lastWho: last.who || '', lastText: (last.text || '').slice(0, 120), updatedAt: t.updatedAt || t.createdAt || 0 });
    }
    list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    return { statusCode: 200, headers: H, body: JSON.stringify({ ok: true, tickets: list }) };
  }

  // GET one conversation
  if (action === 'get') {
    const from = (body.from || q.from || '').trim();
    const t = await getTicket(from);
    if (!t) return { statusCode: 404, headers: H, body: JSON.stringify({ error: 'not_found' }) };
    return { statusCode: 200, headers: H, body: JSON.stringify({ ok: true, ticket: t }) };
  }

  // REPLY to the user (send via Cloud API + log)
  if (action === 'reply') {
    const from = (body.from || '').trim();
    const text = (body.text || '').trim();
    if (!from || !text) return { statusCode: 400, headers: H, body: JSON.stringify({ error: 'missing from/text' }) };
    const ok = await send(from, text);
    let t = await getTicket(from) || { from: from, name: '', status: 'open', messages: [], createdAt: Date.now() };
    t.messages.push({ who: 'agent', text: text, ts: Date.now() });
    t.status = 'open'; t.updatedAt = Date.now();
    await saveTicket(from, t);
    await redis(['SADD', 'tickets:open', from]);
    return { statusCode: 200, headers: H, body: JSON.stringify({ ok: ok, sent: ok }) };
  }

  // RESOLVE — close the ticket and hand the chat back to the bot
  if (action === 'resolve') {
    const from = (body.from || '').trim();
    if (!from) return { statusCode: 400, headers: H, body: JSON.stringify({ error: 'missing from' }) };
    const t = await getTicket(from);
    if (t) { t.status = 'resolved'; t.updatedAt = Date.now(); await saveTicket(from, t); }
    await redis(['SREM', 'tickets:open', from]);
    // return the user to the normal bot
    await redis(['SET', 'wa:' + from, JSON.stringify({ step: 0, mode: 'idle', data: { experiences: [] } }), 'EX', '86400']);
    if (body.notify !== false) await send(from, "✅ Your support chat has been closed by our team. Message anytime to build or edit your resume — or say \"support\" to reach us again.");
    return { statusCode: 200, headers: H, body: JSON.stringify({ ok: true }) };
  }

  // ── API usage: requests into the site's functions and calls out to other services (lib/usage.js) ──
  if (action === 'api') {
    const host = String((event.headers || {}).host || (event.headers || {}).Host || '').toLowerCase().split(':')[0];
    const P = (host === 'resume4u.help' || host === 'www.resume4u.help') ? 'tr' : 'tru';
    const env = P === 'tr' ? 'production' : 'test (UAT/preview)';
    const nDays = Math.max(1, Math.min(90, parseInt(body.days || q.days || '7', 10) || 7));
    const days = [];
    for (let i = nDays - 1; i >= 0; i--) days.push(new Date(Date.now() + 5.5 * 3600e3 - i * 86400e3).toISOString().slice(0, 10));
    const cmds = [];
    for (const d of days) cmds.push(['HGETALL', `${P}:d:${d}:api`], ['HGETALL', `${P}:d:${d}:apie`]);
    cmds.push(['LRANGE', `${P}:api:log`, 0, 99]);
    const res = (await pipe(cmds)) || [];
    let i = 0; const val = () => (res[i++] || {}).result;
    const blank = () => ({ n: 0, err: 0, c4: 0, ms: 0, u: 0 });
    const inc = {}, out = {}, ops = {}, errs = {}, series = [];
    const tin = blank(), tout = blank();
    for (const d of days) {
      const a = val() || [], e = val() || [];
      const day = { day: d, in: 0, out: 0, inErr: 0, outErr: 0, redis: 0 };
      for (let k = 0; k < a.length; k += 2) {
        const f = a[k], n = +a[k + 1] || 0, parts = f.split('|');
        const metric = parts[0], kind = parts[1];
        if (kind === 'in' && parts.length >= 3) {
          const ep = parts[2], r = inc[ep] || (inc[ep] = blank());
          if (metric in r) { r[metric] += n; tin[metric] += n; }
          if (metric === 'n') day.in += n; if (metric === 'err') day.inErr += n;
        } else if (kind === 'out' && parts.length >= 4) {
          const sv = parts[2], op = parts[3], r = out[sv] || (out[sv] = blank()), o = (ops[sv] || (ops[sv] = {}))[op] || (ops[sv][op] = blank());
          if (metric in r) { r[metric] += n; o[metric] += n; tout[metric] += n; }
          if (metric === 'n') day.out += n; if (metric === 'err') day.outErr += n;
          if (metric === 'u' && sv === 'Upstash Redis') day.redis += n;
        }
      }
      for (let k = 0; k < e.length; k += 2) errs[e[k]] = (errs[e[k]] || 0) + (+e[k + 1] || 0);
      series.push(day);
    }
    const recent = (val() || []).map(x => { try { return JSON.parse(x); } catch (e) { return null; } }).filter(Boolean);
    const arr = o => Object.entries(o).map(([k, v]) => Object.assign({ key: k }, v)).sort((a, b) => b.n - a.n);
    const services = arr(out).map(s => Object.assign(s, { ops: arr(ops[s.key] || {}).slice(0, 12) }));
    // group site endpoints by function (generate · create-order, generate · customize … under generate)
    const fnMap = {};
    for (const [ep, v] of Object.entries(inc)) { const fn = ep.split(' · ')[0]; const g = fnMap[fn] || (fnMap[fn] = Object.assign(blank(), { parts: [] })); ['n', 'err', 'c4', 'ms'].forEach(m => g[m] += v[m]); g.parts.push(Object.assign({ key: ep }, v)); }
    const endpoints = arr(fnMap).map(g => { g.parts.sort((a, b) => b.n - a.n); if (g.parts.length === 1 && g.parts[0].key === g.key) g.parts = []; return g; });
    return { statusCode: 200, headers: H, body: JSON.stringify({ ok: true, env, days: nDays, incoming: tin, outgoing: tout,
      redisCommands: (out['Upstash Redis'] || {}).u || 0, series, endpoints, services,
      errors: Object.entries(errs).sort((a, b) => b[1] - a[1]).slice(0, 25), recent }) };
  }

  // ── AI usage (every Claude call, recorded by lib/usage.js) ──
  if (action === 'ai') {
    const host = String((event.headers || {}).host || (event.headers || {}).Host || '').toLowerCase().split(':')[0];
    const P = (host === 'resume4u.help' || host === 'www.resume4u.help') ? 'tr' : 'tru';
    const env = P === 'tr' ? 'production' : 'test (UAT/preview)';
    const nDays = Math.max(1, Math.min(90, parseInt(body.days || q.days || '7', 10) || 7));
    const days = [];
    for (let i = nDays - 1; i >= 0; i--) days.push(new Date(Date.now() + 5.5 * 3600e3 - i * 86400e3).toISOString().slice(0, 10));
    const cmds = [];
    for (const d of days) cmds.push(['HGETALL', `${P}:d:${d}:ai`], ['HGETALL', `${P}:d:${d}:aie`], ['HGETALL', `${P}:d:${d}:aiu`], ['HGETALL', `${P}:d:${d}:aiuk`], ['PFCOUNT', `${P}:d:${d}:aiw`]);
    cmds.push(['PFCOUNT', ...days.map(d => `${P}:d:${d}:aiw`)], ['LRANGE', `${P}:ai:log`, 0, 79]);
    const res = (await pipe(cmds)) || [];
    let i = 0; const val = () => (res[i++] || {}).result;
    const hobj = a => { const o = {}; (a || []).forEach((x, k) => { if (k % 2 === 0) o[x] = +a[k + 1] || 0; }); return o; };
    const price = aiPrice();
    const rows = {}, errs = {}, people = {}, peopleTok = {}, series = [];
    const blank = () => ({ n: 0, ok: 0, err: 0, in: 0, out: 0, cr: 0, cw: 0, ms: 0, usd: 0 });
    const tot = blank();
    for (const d of days) {
      const h = hobj(val()), e = hobj(val()), u = hobj(val()), uk = hobj(val()), ppl = +val() || 0;
      const day = blank(); day.day = d; day.people = ppl;
      for (const [f, n] of Object.entries(h)) {
        const a = f.indexOf('|'), b = f.lastIndexOf('|'); if (a < 0 || b <= a) continue;
        const metric = f.slice(0, a), feature = f.slice(a + 1, b), model = f.slice(b + 1), key = feature + '|' + model;
        const r = rows[key] || (rows[key] = Object.assign(blank(), { feature, model }));
        if (metric in r) { r[metric] += n; day[metric] += n; tot[metric] += n; }
        const pr = price(model), ix = { in: 0, out: 1, cr: 2, cw: 3 }[metric];
        if (pr && ix != null) day.usd += n * pr[ix] / 1e6;
      }
      for (const [k, n] of Object.entries(e)) errs[k] = (errs[k] || 0) + n;
      for (const [k, n] of Object.entries(u)) people[k] = (people[k] || 0) + n;
      for (const [k, n] of Object.entries(uk)) peopleTok[k] = (peopleTok[k] || 0) + n;
      series.push(day);
    }
    const peopleAll = +val() || 0;
    const recent = ((val() || []).map(x => { try { return JSON.parse(x); } catch (e) { return null; } }).filter(Boolean));
    const usd = (m, r) => { const p = price(m); if (!p) return null; return (r.in * p[0] + r.out * p[1] + r.cr * p[2] + r.cw * p[3]) / 1e6; };
    const list = Object.values(rows);
    let unpriced = 0;
    list.forEach(r => { const c = usd(r.model, r); if (c == null) { unpriced += r.n; r.usd = null; } else { r.usd = c; tot.usd += c; } });
    const featTotals = {}, modelTotals = {};
    for (const r of list) {
      for (const [bucket, k] of [[featTotals, r.feature.replace(/ \(retry\)$/, '')], [modelTotals, r.model]]) {
        const t = bucket[k] || (bucket[k] = blank()); ['n', 'ok', 'err', 'in', 'out', 'cr', 'cw', 'ms'].forEach(m => t[m] += r[m]); t.usd += r.usd || 0;
      }
    }
    const asArr = o => Object.entries(o).map(([k, v]) => Object.assign({ key: k }, v)).sort((a, b) => b.n - a.n);
    const topPeople = Object.entries(people).sort((a, b) => b[1] - a[1]).slice(0, 15).map(([w, n]) => ({ who: w, calls: n, tokens: peopleTok[w] || 0 }));
    recent.forEach(r => { const p = price(r.m); r.usd = p ? (r.i * p[0] + r.o * p[1] + (r.c || 0) * p[2]) / 1e6 : null; });
    return { statusCode: 200, headers: H, body: JSON.stringify({ ok: true, env, days: nDays, totals: tot, people: peopleAll, unpriced,
      series, features: asArr(featTotals), models: asArr(modelTotals), rows: list.sort((a, b) => b.n - a.n),
      errors: Object.entries(errs).sort((a, b) => b[1] - a[1]).slice(0, 15), topPeople, recent,
      usdInr: +process.env.USD_INR || 0, prices: price.table }) };
  }

  // ── Tracking (anonymous usage from /r4t.js via track.js) ──
  if (action === 'stats' || action === 'sessions' || action === 'session') {
    const host = String((event.headers || {}).host || (event.headers || {}).Host || '').toLowerCase().split(':')[0];
    const P = (host === 'resume4u.help' || host === 'www.resume4u.help') ? 'tr' : 'tru';
    const env = P === 'tr' ? 'production' : 'test (UAT/preview)';

    if (action === 'stats') {
      const nDays = Math.max(1, Math.min(90, parseInt(body.days || q.days || '7', 10) || 7));
      const days = [];
      for (let i = nDays - 1; i >= 0; i--) days.push(new Date(Date.now() + 5.5 * 3600e3 - i * 86400e3).toISOString().slice(0, 10));
      const HASH = ['pv', 'ck', 'src', 'dev', 'os', 'cc', 'pf', 'uf', 'ev', 'sr', 'rl'];
      const hide = String(body.hide || q.hide || '') === '1';
      const STAGES = ['up_pick', 'up_ok', 'up_fail', 'step1', 'step2', 'step6', 'step8', 'gen', 'ai_open', 'ai_apply', 'pay_open', 'pay_tap', 'paid', 'pdf'];
      const cmds = [];
      for (const d of days) { for (const h of HASH) cmds.push(['HGETALL', `${P}:d:${d}:${h}`]); cmds.push(['PFCOUNT', `${P}:d:${d}:uv`], ['PFCOUNT', `${P}:d:${d}:us`], ['PFCOUNT', `${P}:d:${d}:x:us`]); }
      cmds.push(['PFCOUNT', ...days.map(d => `${P}:d:${d}:uv`)], ['PFCOUNT', ...days.map(d => `${P}:d:${d}:us`)]);
      for (const s of STAGES) cmds.push(['PFCOUNT', ...days.map(d => `${P}:d:${d}:f:${s}`)]);
      const res = (await pipe(cmds)) || [];
      let i = 0; const val = () => (res[i++] || {}).result;
      const agg = {}; HASH.forEach(h => agg[h] = {});
      const series = [], evDay = {};
      for (const d of days) {
        let pv = 0;
        evDay[d] = {};
        for (const h of HASH) {
          const arr = val() || [];
          for (let k = 0; k < arr.length; k += 2) { const n = +arr[k + 1] || 0; agg[h][arr[k]] = (agg[h][arr[k]] || 0) + n; if (h === 'pv') pv += n; if (h === 'ev') evDay[d][arr[k]] = n; }
        }
        const visitors = +val() || 0, visits = +val() || 0, susVisits = +val() || 0;
        series.push({ day: d, visitors, visits, views: pv, susVisits });
      }
      const visitors = +val() || 0, visits = +val() || 0;
      const funnel = {}; for (const s of STAGES) funnel[s] = +val() || 0;
      /* Repeat totals ('ev') began after the unique counts. Work them out day by day: days before they
         existed, and the changeover day, use the larger of that day's total and its unique count. */
      const hasEv = d => Object.keys(evDay[d]).some(k => k !== 'entry');
      const firstEv = days.find(hasEv);
      const fb = series.filter(x => x.visits > 0 && (!hasEv(x.day) || x.day === firstEv)).map(x => x.day);
      const uDay = {};
      if (fb.length) {
        const r2 = (await pipe(fb.flatMap(d => STAGES.map(st => ['PFCOUNT', `${P}:d:${d}:f:${st}`])))) || [];
        let j = 0; fb.forEach(d => { uDay[d] = {}; STAGES.forEach(st => { uDay[d][st] = +((r2[j++] || {}).result) || 0; }); });
      }
      const totals = {};
      STAGES.forEach(st => { totals[st] = days.reduce((a, d) => a + (uDay[d] ? Math.max(evDay[d][st] || 0, uDay[d][st]) : (evDay[d][st] || 0)), 0); });
      /* suspicious visits keep a separate copy of their counts ('x:'); hiding them subtracts that copy */
      const xDays = series.filter(x => x.susVisits > 0).map(x => x.day);
      const XH = ['pv', 'ck', 'src', 'dev', 'os', 'cc', 'ev'];
      let susTotalVisits = 0, xv = { visitors: 0, visits: 0 };
      const xagg = {}; XH.forEach(h => xagg[h] = {}); const xfun = {}; const xday = {};
      if (xDays.length) {
        const c3 = [];
        for (const d of xDays) { for (const h of XH) c3.push(['HGETALL', `${P}:d:${d}:x:${h}`]); c3.push(['PFCOUNT', `${P}:d:${d}:x:uv`]); }
        c3.push(['PFCOUNT', ...xDays.map(d => `${P}:d:${d}:x:uv`)], ['PFCOUNT', ...xDays.map(d => `${P}:d:${d}:x:us`)]);
        for (const st of STAGES) c3.push(['PFCOUNT', ...xDays.map(d => `${P}:d:${d}:x:f:${st}`)]);
        const r3 = (await pipe(c3)) || []; let m = 0; const v3 = () => (r3[m++] || {}).result;
        for (const d of xDays) { xday[d] = { pv: 0 }; for (const h of XH) { const arr = v3() || []; for (let k = 0; k < arr.length; k += 2) { const n = +arr[k + 1] || 0; xagg[h][arr[k]] = (xagg[h][arr[k]] || 0) + n; if (h === 'pv') xday[d].pv += n; } } xday[d].uv = +v3() || 0; }
        xv.visitors = +v3() || 0; xv.visits = +v3() || 0; susTotalVisits = xv.visits;
        for (const st of STAGES) xfun[st] = +v3() || 0;
      }
      let outVisitors = visitors, outVisits = visits;
      if (hide && xDays.length) {
        const sub = (a, b) => Math.max(0, (a || 0) - (b || 0));
        outVisitors = sub(visitors, xv.visitors); outVisits = sub(visits, xv.visits);
        series.forEach(x => { const xd = xday[x.day]; if (xd) { x.visitors = sub(x.visitors, xd.uv); x.visits = sub(x.visits, x.susVisits); x.views = sub(x.views, xd.pv); } });
        ['pv', 'ck', 'src', 'dev', 'os', 'cc'].forEach(h => { for (const k of Object.keys(xagg[h])) { agg[h][k] = sub(agg[h][k], xagg[h][k]); if (!agg[h][k]) delete agg[h][k]; } });
        STAGES.forEach(st => { funnel[st] = sub(funnel[st], xfun[st]); totals[st] = sub(totals[st], xagg.ev[st]); });
      }
      const top = (o, n) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n);
      const visitors_ = outVisitors, visits_ = outVisits;
      return { statusCode: 200, headers: H, body: JSON.stringify({ ok: true, env, days: nDays, visitors: visitors_, visits: visits_,
        suspicious: { visits: susTotalVisits, hidden: hide && xDays.length > 0, reasons: top(agg.sr, 10), blocked: top(agg.rl, 10) },
        views: series.reduce((a, s) => a + s.views, 0), series, funnel, totals,
        pages: top(agg.pv, 40), clicks: top(agg.ck, 60).map(([k, n]) => { const j = k.indexOf('|'); return [k.slice(0, j), k.slice(j + 1), n]; }),
        sources: top(agg.src, 20), devices: top(agg.dev, 5), os: top(agg.os, 8), countries: top(agg.cc, 15), payFails: top(agg.pf, 15), uploadFails: top(agg.uf, 10) }) };
    }
    if (action === 'sessions') {
      const lim = Math.max(1, Math.min(200, parseInt(body.limit || q.limit || '60', 10) || 60));
      const ids = (await pipe([['ZREVRANGE', `${P}:recent`, 0, lim - 1]]) || [{}])[0].result || [];
      if (!ids.length) return { statusCode: 200, headers: H, body: JSON.stringify({ ok: true, env, sessions: [] }) };
      const metas = await pipe(ids.map(s => ['HGETALL', `${P}:sm:${s}`])) || [];
      const vids = [];
      const sessions = ids.map((s, k) => { const a = (metas[k] || {}).result || []; const m = { sid: s }; for (let j = 0; j < a.length; j += 2) m[a[j]] = a[j + 1]; if (m.v) vids.push(m.v); return m; }).filter(m => m.v);
      const vn = vids.length ? await pipe(sessions.map(m => ['HGET', `${P}:vn`, m.v])) || [] : [];
      sessions.forEach((m, k) => { m.visitNo = +((vn[k] || {}).result) || 1; });
      return { statusCode: 200, headers: H, body: JSON.stringify({ ok: true, env, sessions }) };
    }
    if (action === 'session') {
      const sid = String(body.sid || q.sid || '').slice(0, 24);
      if (!/^s[a-z0-9]{6,22}$/.test(sid)) return { statusCode: 400, headers: H, body: JSON.stringify({ error: 'bad sid' }) };
      const r = await pipe([['LRANGE', `${P}:s:${sid}`, 0, -1], ['HGETALL', `${P}:sm:${sid}`]]) || [];
      const evs = (((r[0] || {}).result) || []).map(x => { try { return JSON.parse(x); } catch (e) { return null; } }).filter(Boolean);
      const a = ((r[1] || {}).result) || []; const meta = {}; for (let j = 0; j < a.length; j += 2) meta[a[j]] = a[j + 1];
      return { statusCode: 200, headers: H, body: JSON.stringify({ ok: true, env, meta, events: evs }) };
    }
  }

  return { statusCode: 400, headers: H, body: JSON.stringify({ error: 'bad_action' }) };
};

async function pipe(cmds) {
  const url = process.env.UPSTASH_REDIS_REST_URL, tok = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !tok) return null;
  try {
    const r = await fetch(url.replace(/\/$/, '') + '/pipeline', { method: 'POST', headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: JSON.stringify(cmds.map(c => c.map(String))) });
    return await r.json().catch(() => null);
  } catch (e) { console.error('[support-admin] pipeline failed', e && e.message); return null; }
}

/* Estimated price per million tokens, USD: [input, output, cache read, cache write].
   Anthropic list prices (Nov 2026). Override any model with env AI_PRICES, e.g.
   {"claude-sonnet-5-5":[2,10,0.1,2.5]}. Haiku 5.5 costs more on prompts over 100K tokens (not modelled). */
function aiPrice() {
  const T = {
    'claude-opus-5-5':   [4, 20, 0.20, 5],
    'claude-sonnet-5-5': [2, 10, 0.10, 2.5],
    'claude-haiku-5-5':  [0.10, 0.50, 0.01, 0.125],
    'claude-sonnet-4-6': [3, 15, 0.30, 3.75],
    'claude-haiku-4-5':  [1, 5, 0.10, 1.25]
  };
  try { const o = JSON.parse(process.env.AI_PRICES || '{}'); for (const [k, v] of Object.entries(o)) if (Array.isArray(v) && v.length >= 2) T[k] = [+v[0], +v[1], +(v[2] ?? v[0] * 0.1), +(v[3] ?? v[0] * 1.25)]; } catch (e) {}
  const f = m => { m = String(m || ''); if (T[m]) return T[m]; const base = m.replace(/-\d{8}$/, ''); return T[base] || null; };
  f.table = T; return f;
}

// API usage report: count this function's requests and its calls to outside services
exports.handler = require('../lib/usage.js').wrap('support-admin', exports.handler);
