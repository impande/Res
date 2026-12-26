// Accepts a product rating (1–5 stars + optional text) and stores it in Firestore
// (`ratings` collection). Also best-effort increments a running aggregate doc
// (`aggregates/productRating` → {sum, count}) so landing pages can later show a
// genuine "★ 4.8 (N reviews)" badge + AggregateRating schema without scanning the
// whole collection. Ratings are first-party and genuine; nothing is fabricated.
const FS_BASE = 'https://firestore.googleapis.com/v1/projects/resume-ai-2eda1/databases/(default)/documents';
const FS_KEY  = 'AIzaSyDUgpJQ8PbQgwqj1EUAe9Va4iG8BnNQm10';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function clean(s, max) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, max); }

exports.handler = async function (event) {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: CORS, body: '' };
  if (event.httpMethod !== 'POST') return { statusCode: 405, headers: CORS, body: JSON.stringify({ error: 'Method not allowed' }) };
  try {
    const body = JSON.parse(event.body || '{}');
    const stars = parseInt(body.stars, 10);
    if (!(stars >= 1 && stars <= 5)) {
      return { statusCode: 400, headers: CORS, body: JSON.stringify({ error: 'stars must be 1–5' }) };
    }
    const text  = clean(body.text, 700);
    const uid   = clean(body.uid, 128).replace(/[^a-zA-Z0-9_-]/g, '');
    const email = clean(body.email, 160).toLowerCase();
    const where = clean(body.where, 40);
    // where the rating came from, for the owner's dashboard: the page (path only) and how the sheet opened
    const page  = clean(body.page, 90).replace(/[?#].*$/, '') || '/';
    // what they used (the rate page's chips): only known names, at most 10
    const TAGS  = ['Resume builder', 'AI writing', 'Templates', 'ATS score', 'PDF download', 'Job alerts', 'Mock interview', 'Cover letter', 'LinkedIn', 'Courses'];
    const tags  = (Array.isArray(body.tags) ? body.tags : []).map(t => clean(t, 30)).filter(t => TAGS.includes(t)).slice(0, 10);
    const via   = ['auto', 'footer', 'sidebar', 'link', 'whatsapp', 'email'].includes(body.via) ? body.via : 'other';

    // Store the rating. status 'public' for 4–5★ (eligible to display as a review);
    // 1–3★ kept 'private' (internal feedback only, routed to the owner).
    const doc = {
      fields: {
        stars:  { integerValue: String(stars) },
        text:   { stringValue: text },
        uid:    { stringValue: uid },
        email:  { stringValue: email },
        where:  { stringValue: where },
        page:   { stringValue: page },
        via:    { stringValue: via },
        tags:   { stringValue: tags.join(', ') },
        status: { stringValue: stars >= 4 ? 'public' : 'private' },
        ts:     { timestampValue: new Date().toISOString() },
      },
    };
    const res = await fetch(`${FS_BASE}/ratings?key=${FS_KEY}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(doc),
    });
    if (!res.ok) {
      const e = await res.text();
      throw new Error('Firestore write ' + res.status + ': ' + e);
    }

    // Bump the running aggregate with a read-modify-write PATCH. PATCH creates the
    // document if it doesn't exist (so the very first rating initialises it),
    // which a transform-only commit can't reliably do. The race at low volume is
    // negligible; if this fails the rating itself is still saved above.
    try {
      const aggUrl = `${FS_BASE}/aggregates/productRating?key=${FS_KEY}`;
      let sum = 0, count = 0;
      const cur = await fetch(aggUrl + '&mask.fieldPaths=sum&mask.fieldPaths=count');
      if (cur.ok) {
        const j = await cur.json();
        if (j && j.fields) {
          sum   = parseInt((j.fields.sum   && j.fields.sum.integerValue)   || '0', 10) || 0;
          count = parseInt((j.fields.count && j.fields.count.integerValue) || '0', 10) || 0;
        }
      }
      sum += stars; count += 1;
      await fetch(`${FS_BASE}/aggregates/productRating?key=${FS_KEY}&updateMask.fieldPaths=sum&updateMask.fieldPaths=count`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fields: { sum: { integerValue: String(sum) }, count: { integerValue: String(count) } } }),
      });
    } catch (e) { /* aggregate is a convenience; ignore failures */ }

    // Copy for the owner's Tracking dashboard (support desk): counts by day, page and source, and the
    // latest ratings with their comment. No email or account id is copied — only "signed in or not".
    await toDashboard(event, { s: stars, p: page, v: via, si: uid ? 1 : 0, txt: (tags.length ? '[' + tags.join(', ') + '] ' : '') + text });

    return { statusCode: 200, headers: { ...CORS, 'Content-Type': 'application/json' }, body: JSON.stringify({ ok: true }) };
  } catch (err) {
    return { statusCode: 500, headers: CORS, body: JSON.stringify({ error: err.message }) };
  }
};

/* Dashboard copy in Upstash Redis, beside the anonymous tracking data. <P> is "tr" on the live
   domain and "tru" elsewhere (UAT, previews), like track.js, so test ratings never mix with real ones.
     <P>:d:<day>:rt   hash  "s|<stars>", "p|<page>|<stars>", "v|<via>|<stars>" -> count   (kept 400 days)
     <P>:rt:recent    list  latest 300 ratings as JSON {t, s, p, v, si, txt}                          */
async function toDashboard(event, r) {
  const url = process.env.UPSTASH_REDIS_REST_URL, tok = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !tok) return;
  const h = event.headers || {};
  const host = String(h.host || h.Host || '').toLowerCase().split(':')[0];
  const P = (host === 'resume4u.help' || host === 'www.resume4u.help') ? 'tr' : 'tru';
  const day = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
  const k = `${P}:d:${day}:rt`;
  const cmds = [
    ['HINCRBY', k, `s|${r.s}`, 1], ['HINCRBY', k, `p|${r.p}|${r.s}`, 1], ['HINCRBY', k, `v|${r.v}|${r.s}`, 1],
    ['EXPIRE', k, 400 * 86400],
    ['LPUSH', `${P}:rt:recent`, JSON.stringify({ t: Date.now(), ...r })], ['LTRIM', `${P}:rt:recent`, 0, 299]
  ];
  try {
    await fetch(url.replace(/\/$/, '') + '/pipeline', { method: 'POST', headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: JSON.stringify(cmds.map(c => c.map(String))) });
  } catch (e) { console.error('[submit-rating] dashboard copy failed', e && e.message); }
}

// API usage report: count this function's requests and its calls to outside services
exports.handler = require('../lib/usage.js').wrap('submit-rating', exports.handler);
