/* jobs.js — job matching for WhatsApp ("jobs", "job alerts") and the daily
 * job-alerts function.
 *
 * Sources, first one configured that finds jobs wins:
 *   1. JSearch    JSEARCH_API_KEY (OpenWeb Ninja; Google's job search: LinkedIn, Naukri,
 *                 Indeed, company careers pages…). Set JSEARCH_VIA=rapidapi for a RapidAPI key.
 *                 Paid per search, so: at most JSEARCH_DAILY_LIMIT searches a day (default 60;
 *                 the last 30% kept for pass holders), and the same search is never paid twice
 *                 within 30 minutes. Past the limit, that day's searches use Jooble instead.
 *                 Only "genuine-looking" listings are kept: a named employer, posted within
 *                 the window, and an apply link on the employer's own site or a known job board.
 *   2. Jooble     JOOBLE_API_KEY (free, no card: jooble.org/api/about).
 *                 Optional JOOBLE_HOST (default in.jooble.org, India listings).
 *   3. Adzuna     ADZUNA_APP_ID + ADZUNA_APP_KEY.
 * Then lib/jobcheck.js has Claude read the shortlist: drops likely scams / unrelated roles and
 * adds a one-line "why it fits" (skipped, never blocking, if the AI is unavailable).
 * Results are ranked by how well they match the user's resume (skills found in
 * the listing + title similarity). With no keys it falls back to fresh,
 * pre-filtered search links on Naukri, LinkedIn, Indeed and foundit for the
 * user's role + city — still useful, never fake listings.
 */

const STOP = new Set(['and', 'the', 'of', 'for', 'in', 'at', 'a', 'an', 'to', 'with', 'senior', 'junior', 'sr', 'jr', 'lead', 'ii', 'iii', 'i']);
const words = (s) => String(s || '').toLowerCase().split(/[^a-z0-9+#.]+/).filter((w) => w && !STOP.has(w));

/* Role / city / skills for a WhatsApp profile (bot-built or web-linked shape). */
function deriveSearch(p, override) {
  p = p || {};
  const o = override || {};
  const exp = (p.experience && p.experience[0]) || (p.experiences && p.experiences[0]) || {};
  let role = o.role || p.jobTitle || p.role || exp.title || String(exp.role || '').split(/\s+at\s+/i)[0] || '';
  let city = o.city || p.location || p.city || '';
  city = String(city).split(',')[0].trim();
  const skills = (Array.isArray(p.skills) ? p.skills : String(p.skills || '').split(','))
    .map((s) => String(s).trim()).filter(Boolean).slice(0, 25);
  return { role: String(role).trim().slice(0, 80), city: city.slice(0, 60), skills };
}

function slug(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
function searchLinks(role, city) {
  const q = encodeURIComponent(role || 'jobs'), l = encodeURIComponent(city || 'India');
  return [
    ['Naukri', 'https://www.naukri.com/' + slug(role || 'jobs') + '-jobs' + (city ? '-in-' + slug(city) : '') + '?jobAge=1'],
    ['LinkedIn', 'https://www.linkedin.com/jobs/search/?keywords=' + q + '&location=' + l + '&f_TPR=r86400'],
    ['Indeed', 'https://in.indeed.com/jobs?q=' + q + (city ? '&l=' + l : '') + '&fromage=1'],
    ['foundit', 'https://www.foundit.in/srp/results?query=' + q + (city ? '&locations=' + l : '')]
  ];
}

/* The role's "head" word (Owner in "Product Owner", Analyst in "Data Analyst") must
 * be in the job title for it to count as a real match; a shared modifier alone
 * ("Product Designer" for a Product Owner) does not. */
const HEAD_SYN = { developer: ['engineer', 'programmer'], engineer: ['developer'], manager: ['lead', 'head'], executive: ['associate', 'officer'] };
function scoreJob(job, s) {
  const text = (job.title + ' ' + job.description).toLowerCase();
  const matched = s.skills.filter((k) => k.length > 1 && text.includes(k.toLowerCase()));
  const rw = words(s.role), tw = new Set(words(job.title));
  const titleHit = rw.length ? rw.filter((w) => tw.has(w)).length / rw.length : 0;
  const head = rw[rw.length - 1];
  const headHit = !head || tw.has(head) || (HEAD_SYN[head] || []).some((w) => tw.has(w));
  return { score: Math.round(titleHit * 60 + Math.min(matched.length, 8) * 5) + (headHit ? 40 : 0), matched: matched.slice(0, 4), head: headHit };
}

function rank(jobs, s) {
  jobs = jobs.filter((x) => x.title && x.url);
  jobs.forEach((job) => { const m = scoreJob(job, s); job.match = m.score; job.matched = m.matched; job.head = m.head; });
  const seen = new Set();
  jobs = jobs.filter((x) => { const k = (x.title + '|' + x.company).toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; });
  // Freshness matters as much as fit: listings Jooble saw in the last 24-48h are far
  // less likely to be closed on the source site (e.g. "job expired" on Naukri).
  jobs.forEach((x) => { const d = Date.parse(x.created); x.ageH = d ? Math.max(0, (Date.now() - d) / 36e5) : null; x.rank = x.match + (x.ageH == null ? 0 : x.ageH < 24 ? 25 : x.ageH < 48 ? 12 : 0); });
  jobs.sort((a, b) => (b.rank - a.rank) || String(b.created).localeCompare(String(a.created)));
  // Real matches first; only pad with near matches when there are fewer than 3.
  const good = jobs.filter((x) => x.head);
  return good.length >= 3 ? good : good.concat(jobs.filter((x) => !x.head && x.match > 0));
}
const strip = (h) => String(h || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

/* Jooble keys are issued per site, so try the India site first, then the global
 * one (with ", India" in the location). JOOBLE_HOST pins a single host. */
async function joobleCall(host, key, s, location, extra) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 7000);
  try {
    const r = await fetch('https://' + host + '/api/' + encodeURIComponent(key), {
      method: 'POST', headers: { 'content-type': 'application/json' }, signal: ctl.signal,
      body: JSON.stringify(Object.assign({ keywords: s.role, location: location, page: '1' }, extra || {}))
    });
    if (!r.ok) { console.error('[jobs] jooble', host, r.status); return null; }
    const j = await r.json();
    return Array.isArray(j.jobs) ? j.jobs : [];
  } catch (e) { console.error('[jobs] jooble failed', host, e && e.message); return null; }
  finally { clearTimeout(t); }
}
/* Best-effort liveness check on the listing pages we are about to send (Jooble's own
 * pages; we never scrape the source boards). Drops listings Jooble has removed (404/410)
 * or marks as closed. Unknown / slow / redirecting pages are kept — we can't confirm
 * them either way. Checks the top N in parallel with a short timeout. */
const CLOSED_RE = /no longer (available|active|accepting)|job (has )?expired|this (job|vacancy|position) (is|has been) (closed|filled|removed)|vacancy (is )?closed|position (has been )?filled/i;
async function alive(url) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 2500);
  try {
    const r = await fetch(url, { method: 'GET', redirect: 'manual', signal: ctl.signal, headers: { 'user-agent': 'Mozilla/5.0 (compatible; Resume4uJobAlerts/1.0)' } });
    if (r.status === 404 || r.status === 410) return false;
    if (r.status === 200) { const html = (await r.text()).slice(0, 60000); return !CLOSED_RE.test(html); }
    return true;                                   // redirects to the source / other: can't tell → keep
  } catch (e) { return true; }                     // timeout / network: keep
  finally { clearTimeout(t); }
}
async function verifyLinks(jobs, n, only) {
  if (!jobs.length) return jobs;
  const head = jobs.slice(0, n), rest = jobs.slice(n);
  const ok = await Promise.all(head.map((j) => (only && !only(j)) ? true : alive(j.url)));
  const dropped = ok.filter((x) => !x).length;
  if (dropped) console.log('[jobs] dropped', dropped, 'closed listing(s)');
  return head.filter((j, i) => ok[i]).concat(rest);
}

/* Jooble often gives only a date ("2026-12-19T00:00:00.0000000"): count such a listing
 * from the end of that day (IST), not from midnight, so yesterday's jobs aren't dropped as 40h old. */
function ageMs(created) {
  const d = Date.parse(created); if (!d) return null;
  const dateOnly = /^\d{4}-\d{2}-\d{2}(T00:00:00(\.0+)?Z?)?$/.test(String(created).trim());
  const at = dateOnly ? Date.parse(String(created).slice(0, 10) + 'T23:59:59+05:30') : d;
  return Math.max(0, Date.now() - at);
}
async function fetchJooble(s, opts) {
  const key = process.env.JOOBLE_API_KEY;
  const pinned = (process.env.JOOBLE_HOST || '').replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  const tries = pinned ? [[pinned, s.city || 'India']]
    : [['in.jooble.org', s.city || 'India'], ['jooble.org', s.city ? s.city + ', India' : 'India']];
  const maxMs = ((opts && opts.maxDays) || 3) * 864e5;
  // Jooble sorts by relevance, so page 1 of a broad search is mostly older listings.
  // Ask for recent ones only (and more of them); fall back to the plain search if refused.
  const since = new Date(Date.now() - maxMs - 864e5).toISOString().slice(0, 10);
  for (const [host, loc] of tries) {
    let raw = await joobleCall(host, key, s, loc, { datecreatedfrom: since, ResultOnPage: '50' });
    if (!raw || !raw.length) raw = await joobleCall(host, key, s, loc);
    if (!raw) continue;                            // this host refused the key: try the next one
    if (!raw.length) return null;                  // host answered: nothing for this search
    const jobs = raw.map((x) => ({
      id: 'jb:' + String(x.id || x.link || ''),
      title: strip(x.title), company: strip(x.company), location: strip(x.location),
      url: x.link || '', description: strip(x.snippet), created: x.updated || ''
    })).filter((x) => { const a = ageMs(x.created); return a == null || a < maxMs; });
    const ranked = await verifyLinks(rank(jobs, s), (opts && opts.verify) || 8);
    return ranked.length ? { jobs: ranked, host: host } : null;  // the key works here; another host won't add fresher jobs
  }
  return null;
}

/* ---------------------------------------------------------------- JSearch */
/* Job boards whose listings we trust (Indian and global). An apply link anywhere else is
 * only kept when it is on the employer's own website (or JSearch marks it "direct"). */
const BOARDS = /(^|\.)(linkedin\.com|naukri\.com|indeed\.com|indeed\.co\.in|foundit\.in|monsterindia\.com|shine\.com|glassdoor\.(com|co\.in)|instahyre\.com|cutshort\.io|wellfound\.com|internshala\.com|hirist\.(com|tech)|iimjobs\.com|timesjobs\.com|apna\.co|workindia\.in|freshersworld\.com|updazz\.com|ncs\.gov\.in)$/i;
const BOARD_NAMES = /^(linkedin|naukri|indeed|foundit|monster|shine|glassdoor|instahyre|cutshort|wellfound|internshala|hirist|iimjobs|timesjobs|apna|workindia|freshersworld|ncs)/i;
const hostOf = (u) => { try { return new URL(u).hostname.toLowerCase().replace(/^www\./, ''); } catch (e) { return ''; } };
const root = (h) => String(h || '').split('.').slice(-2).join('.');
function onEmployerSite(url, site) { const a = hostOf(url), b = hostOf(site); return !!(a && b && root(a) === root(b)); }
/* the best apply link: the employer's own, then a trusted board, then whatever JSearch gave */
function bestLink(x) {
  const opts = (Array.isArray(x.apply_options) ? x.apply_options : []).filter((o) => o && o.apply_link);
  const direct = opts.find((o) => o.is_direct || onEmployerSite(o.apply_link, x.employer_website));
  if (direct) return { url: direct.apply_link, via: direct.publisher || x.employer_name || '', direct: true };
  const board = opts.find((o) => BOARDS.test(hostOf(o.apply_link)));
  if (board) return { url: board.apply_link, via: board.publisher || '', direct: false };
  const url = x.job_apply_link || '';
  return { url, via: x.job_publisher || '', direct: !!x.job_apply_is_direct || onEmployerSite(url, x.employer_website) };
}
function trusted(j) { return j.direct || BOARDS.test(hostOf(j.url)) || BOARD_NAMES.test(String(j.via || '')); }

/* daily spend guard (Redis counter jsq:<IST day>) and a 30-minute cache of identical searches */
const IST = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
async function rpipe(cmds) {
  const url = process.env.UPSTASH_REDIS_REST_URL, tok = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !tok) return null;
  try {
    const r = await fetch(url.replace(/\/$/, '') + '/pipeline', { method: 'POST', headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: JSON.stringify(cmds.map((c) => c.map(String))) });
    const j = await r.json(); return Array.isArray(j) ? j.map((x) => x && x.result) : null;
  } catch (e) { return null; }
}
const dailyLimit = () => { const n = parseInt(process.env.JSEARCH_DAILY_LIMIT, 10); return n >= 0 ? n : 60; };
async function jsearchUsed() { const r = await rpipe([['GET', 'jsq:' + IST()]]); return (r && Number(r[0])) || 0; }
async function jsearchAllowed(priority) {
  const lim = dailyLimit(), used = await jsearchUsed();
  return used < (priority ? lim : Math.floor(lim * 0.7));
}
const RAW = new Map();   // query → { at, rows }

async function jsearchCall(params) {
  const key = process.env.JSEARCH_API_KEY;
  const rapid = /rapid/i.test(process.env.JSEARCH_VIA || '');
  const urls = rapid ? ['https://jsearch.p.rapidapi.com/search']
    : (process.env.JSEARCH_URL ? [process.env.JSEARCH_URL] : ['https://api.openwebninja.com/jsearch/search-v2', 'https://api.openwebninja.com/jsearch/search']);
  const headers = rapid ? { 'X-RapidAPI-Key': key, 'X-RapidAPI-Host': 'jsearch.p.rapidapi.com' } : { 'x-api-key': key };
  for (const base of urls) {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 9000);
    try {
      const r = await fetch(base + '?' + new URLSearchParams(params).toString(), { headers, signal: ctl.signal });
      await rpipe([['INCR', 'jsq:' + IST()], ['EXPIRE', 'jsq:' + IST(), String(3 * 86400)]]);   // every answered call is billed
      // the other path, if this one doesn't exist or doesn't take these settings (country, date_posted…)
      if ((r.status === 404 || r.status === 400 || r.status === 422) && base !== urls[urls.length - 1]) { console.error('[jobs] jsearch', r.status, 'on', base.split('/').pop()); continue; }
      if (!r.ok) { console.error('[jobs] jsearch', r.status); jsearchCall.last = 'HTTP ' + r.status; return null; }
      const j = await r.json();
      const d = j && j.data;
      jsearchCall.last = 'ok';
      return Array.isArray(d) ? d : (d && Array.isArray(d.jobs)) ? d.jobs : Array.isArray(j && j.jobs) ? j.jobs : [];
    } catch (e) { console.error('[jobs] jsearch failed', e && e.message); jsearchCall.last = e && e.name === 'AbortError' ? 'timed out' : 'network error'; return null; }
    finally { clearTimeout(t); }
  }
  return null;
}
async function fetchJSearch(s, opts) {
  // Google's job listings stay open longer than Jooble's (whose older ones were often already
  // closed), so a JSearch job up to 3 days old still counts as fresh for the daily alert.
  const maxDays = Math.max((opts && opts.maxDays) || 3, 3), maxMs = maxDays * 864e5;
  const params = {
    query: s.role + ' jobs in ' + (s.city ? s.city + ', India' : 'India'),
    page: '1', num_pages: '1', country: 'in',
    date_posted: maxDays <= 3 ? '3days' : maxDays <= 7 ? 'week' : 'month'
  };
  const ck = (params.query + '|' + params.date_posted).toLowerCase();
  const hit = RAW.get(ck);
  let raw = hit && Date.now() - hit.at < 30 * 60e3 ? hit.rows : null;
  if (!raw) {
    if (!(await jsearchAllowed(opts && opts.priority))) { jsearchCall.last = 'daily limit reached (' + dailyLimit() + ')'; return null; }
    raw = await jsearchCall(params);
    if (!raw) return null;
    RAW.set(ck, { at: Date.now(), rows: raw });
    if (RAW.size > 300) RAW.delete(RAW.keys().next().value);
  }
  const why = { total: raw.length, no_employer: 0, too_old: 0, untrusted_site: 0, untrusted_sites_seen: [] };
  const jobs = [];
  raw.forEach((x) => {
    const link = bestLink(x);
    const ts = x.job_posted_at_timestamp ? x.job_posted_at_timestamp * 1000 : Date.parse(x.job_posted_at_datetime_utc || '');
    const j = {
      id: 'js:' + String(x.job_id || link.url),
      title: strip(x.job_title), company: strip(x.employer_name),
      location: [x.job_city, x.job_state].filter(Boolean).join(', ') || strip(x.job_location) || '',
      url: link.url, via: link.via, direct: link.direct,
      description: strip(x.job_description).slice(0, 1500),
      created: ts ? new Date(ts).toISOString() : ''
    };
    if (!j.company) { why.no_employer++; return; }
    if (ts && Date.now() - ts > maxMs) { why.too_old++; return; }
    if (!trusted(j)) { why.untrusted_site++; const n = (j.via || hostOf(j.url) || '?').slice(0, 40); if (why.untrusted_sites_seen.indexOf(n) < 0 && why.untrusted_sites_seen.length < 8) why.untrusted_sites_seen.push(n); return; }
    jobs.push(j);
  });
  // check the links that go to employer sites still open (never the big boards' pages)
  const ranked = await verifyLinks(rank(jobs, s), (opts && opts.verify) || 8, (j) => !BOARDS.test(hostOf(j.url)));
  return { jobs: ranked, filtered: why };
}

async function fetchJobs(search, opts) {
  const res = await fetchRaw(search, opts);
  if (res.jobs.length && !(opts && opts.check === false)) {
    const out = await require('./jobcheck.js').screen(search, res.jobs, { ms: opts && opts.aiMs });
    res.jobs = out.jobs; res.checked = out.report;
  }
  return res;
}
async function fetchRaw(search, opts) {
  const s = search || {};
  const links = searchLinks(s.role, s.city);
  if (!s.role) return { source: 'links', jobs: [], links };
  if (process.env.JSEARCH_API_KEY) {
    const js = await fetchJSearch(s, opts);
    if (js && js.jobs.length) return { source: 'jsearch', jobs: js.jobs, links, filtered: js.filtered };
  }
  if (process.env.JOOBLE_API_KEY) {
    const jb = await fetchJooble(s, opts);
    if (jb) return { source: 'jooble', host: jb.host, jobs: jb.jobs, links };
  }
  const id = process.env.ADZUNA_APP_ID, key = process.env.ADZUNA_APP_KEY;
  if (!id || !key) return { source: 'links', jobs: [], links };
  const params = new URLSearchParams({
    app_id: id, app_key: key, results_per_page: '30', what: s.role, max_days_old: String((opts && opts.maxDays) || 3),
    sort_by: 'date', 'content-type': 'application/json'
  });
  if (s.city) params.set('where', s.city);
  try {
    const r = await fetch('https://api.adzuna.com/v1/api/jobs/in/search/1?' + params.toString());
    if (!r.ok) { console.error('[jobs] adzuna', r.status); return { source: 'links', jobs: [], links }; }
    const j = await r.json();
    const jobs = (j.results || []).map((x) => ({
      id: String(x.id || x.redirect_url || ''),
      title: strip(x.title), company: (x.company && x.company.display_name) || '',
      location: (x.location && x.location.display_name) || '', url: x.redirect_url || '',
      description: strip(x.description), created: x.created || ''
    }));
    return { source: 'adzuna', jobs: rank(jobs, s), links };
  } catch (e) {
    console.error('[jobs] adzuna failed', e && e.message);
    return { source: 'links', jobs: [], links };
  }
}

/* WhatsApp-formatted message (plain text, WhatsApp *bold*). */
function formatJobs(search, res, opts) {
  const o = opts || {};
  const where = search.city ? ' in ' + search.city : '';
  const lines = [];
  const list = (res.jobs || []).slice(0, o.limit || 5);
  if (list.length) {
    lines.push('💼 *' + list.length + ' fresh job' + (list.length === 1 ? '' : 's') + ' for ' + search.role + where + '* — matched to your ' + ((search.skills || []).length ? 'resume' : 'role') + '\n');
    list.forEach((j, i) => {
      lines.push((i + 1) + '. *' + j.title + '*' + (j.company ? ' — ' + j.company : '') + (j.location ? ' · ' + j.location : ''));
      if (j.why) lines.push('   💡 ' + j.why);
      else if (j.matched && j.matched.length) lines.push('   ✅ Matches: ' + j.matched.join(', '));
      if (j.direct) lines.push('   🏢 Apply on the company’s own site');
      else if (j.via) lines.push('   📌 Via ' + j.via);
      if (j.ageH != null) lines.push('   🕒 ' + (j.ageH < 24 ? 'Posted today' : j.ageH < 48 ? 'Posted yesterday' : 'Posted ' + Math.round(j.ageH / 24) + ' days ago'));
      lines.push('   🔗 ' + j.url);
    });
    lines.push('\nMore (posted in the last 24h): ' + res.links.slice(0, 2).map((l) => l[0] + ' ' + l[1]).join('\n'));
  } else {
    lines.push('💼 *Fresh jobs for ' + (search.role || 'you') + where + '* (posted in the last 24h):\n');
    res.links.forEach((l) => lines.push('• ' + l[0] + ': ' + l[1]));
    if (search.skills && search.skills.length) lines.push('\nTip: add these from your resume to the search to narrow it: ' + search.skills.slice(0, 4).join(', '));
  }
  if (o.footer !== false) lines.push('\nReply *job alerts* for a daily list · *stop alerts* to stop · *jobs <role> in <city>* to search something else.');
  return lines.join('\n');
}

/* "product manager" -> "Product Manager" (leaves "UX lead at SaaS" etc. alone if the user typed capitals) */
function titleCase(t) { t = String(t || '').trim(); return /[A-Z]/.test(t) ? t : t.replace(/(^|[\s\-\/])([a-z])/g, (m, a, b) => a + b.toUpperCase()); }

/* "jobs data analyst in pune" -> { role, city } */
function parseJobQuery(text) {
  const t = String(text || '').trim().replace(/^(job alerts?|find jobs?|search jobs?|daily jobs|jobs?)\b\s*(for|of)?\b\s*/i, '');
  if (!t) return {};
  const onlyCity = t.match(/^in\s+(.+)$/i);           // "jobs in pune" -> keep the resume's role
  if (onlyCity) return { city: titleCase(onlyCity[1]) };
  const m = t.match(/^(.+?)\s+in\s+(.+)$/i);
  return m ? { role: titleCase(m[1]), city: titleCase(m[2]) } : { role: titleCase(t) };
}

module.exports = { deriveSearch, fetchJobs, fetchRaw, formatJobs, searchLinks, parseJobQuery, scoreJob, titleCase, jsearchStatus: () => jsearchCall.last || 'not called', jsearchUsed, jsearchDailyLimit: dailyLimit, _internal: { bestLink, trusted, BOARDS, RAW } };
