const { runAI } = require('../lib/ai-generate.js');
const { aiFetch, wrap } = require('../lib/usage.js');
const passes = require('../lib/passes.js');

exports.handler = wrap('generate', async function(event) {
  // file:// pages send Origin: null — use * so browsers allow the response
  const reqOrigin = event.headers.origin || event.headers.Origin || '';
  const CORS = {
    'Access-Control-Allow-Origin': (reqOrigin && reqOrigin !== 'null') ? reqOrigin : '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  };

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: CORS, body: '' };
  }
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, headers: CORS, body: JSON.stringify({ error: 'Method not allowed' }) };
  }
  try {
    const body = JSON.parse(event.body || '{}');

    // ── Razorpay order creation ───────────────────────────────────────────────
    // UPI payments (incl. the desktop QR) only confirm — and only fire the checkout
    // success handler — when the checkout is opened with a server-created order_id.
    // Without this, a UPI/QR payment is taken but the handler never runs, so the PDF
    // never downloads. Card payments work either way; this makes UPI/QR work too.
    if (body.action === 'create-order') {
      const keyId = process.env.RAZORPAY_KEY_ID || 'rzp_live_Sy3fGr4R5rMKtx';
      const secret = process.env.RAZORPAY_KEY_SECRET;
      if (!secret) {
        // No secret configured — signal the client to fall back to the keyless flow
        // (card still works) rather than block the payment.
        return { statusCode: 501, headers: CORS, body: JSON.stringify({ error: 'RAZORPAY_KEY_SECRET not set' }) };
      }
      // The price comes from the pass (7 or 30 days), never from the page: an
      // amount sent by the browser is ignored, so nobody can pay less than the
      // pass costs. A page that sends no pass (an old tab) gets the 7-day pass.
      const { pass, amount, currency } = passes.priceFor(body.pass, body.currency);
      // Carry the signed-in account's uid/email as order notes so the Razorpay
      // webhook can grant the pass to the right account when a payment is
      // captured — even if the browser's success handler never runs (the
      // "UPI charged but no download" case). Notes are optional and sanitised.
      const orderBody = { amount, currency, payment_capture: 1, notes: { pass } };
      try {
        const n = body.notes;
        if (n && typeof n === 'object') {
          if (n.uid) orderBody.notes.uid = String(n.uid).slice(0, 128);
          if (n.email) orderBody.notes.email = String(n.email).slice(0, 200);
        }
      } catch (e) {}
      // Passes belong to a signed-in account: the webhook records them by uid/email,
      // and that is how a pass follows the user to other devices. No account → no order.
      if (!orderBody.notes.uid) {
        return { statusCode: 401, headers: CORS, body: JSON.stringify({ error: 'sign-in-required' }) };
      }
      const orderRes = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          'Authorization': 'Basic ' + Buffer.from(keyId + ':' + secret).toString('base64'),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(orderBody),
      });
      const orderData = await orderRes.json();
      if (!orderRes.ok) {
        return { statusCode: orderRes.status, headers: CORS, body: JSON.stringify({ error: (orderData.error && orderData.error.description) || 'Order creation failed' }) };
      }
      return {
        statusCode: 200,
        headers: { ...CORS, 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: orderData.id, amount: orderData.amount, currency: orderData.currency, pass, key: keyId }),   // key: the page opens checkout with the same key (test keys on UAT)
      };
    }

    // ── Paid-status check (webhook recovery) ──────────────────────────────────
    // The Razorpay webhook records the account's pass in Upstash Redis, keyed by
    // the uid/email attached to the order: r4u:pass:* holds {u: access-until ms,
    // p: pass}. Older payments left r4u:paid:* = paid-at ms, worth 24 hours. The
    // client polls this so a captured payment unlocks the download even when the
    // browser's checkout success handler never fired — preventing a second
    // charge. Fail-safe: any error or missing config returns { paid:false }.
    // ── Free samples (cover letter): peek before writing, take after it worked ──
    if (body.action === 'free-peek' || body.action === 'free-take') {
      const ENT = require('../lib/entitle.js');
      const kind = String(body.kind || '');
      if (kind !== 'cover_letter') return { statusCode: 400, headers: CORS, body: JSON.stringify({ error: 'unknown' }) };
      const who = await ENT.verifyIdToken(body.idToken);
      if (!who) return { statusCode: 401, headers: CORS, body: JSON.stringify({ error: 'sign-in-required' }) };
      if (await ENT.passUntil(who)) {
        if (body.action === 'free-take') await require('../lib/dlog.js').log(require('../lib/mail.js').hostOf(event), 'tool', who.uid, 'done', 'cover letter · pass');
        return { statusCode: 200, headers: CORS, body: JSON.stringify({ ok: true, pass: true }) };
      }
      if (body.action === 'free-peek') {
        const p = await ENT.peekFree(kind, who.uid);
        return { statusCode: 200, headers: CORS, body: JSON.stringify({ ok: p.left > 0, left: p.left, limit: p.limit }) };
      }
      const t = await ENT.takeFree(kind, who.uid);
      await require('../lib/dlog.js').log(require('../lib/mail.js').hostOf(event), 'tool', who.uid, t.ok ? 'done' : 'limit', t.ok ? 'cover letter · free one' : 'cover letter · free one already used');
      return { statusCode: 200, headers: CORS, body: JSON.stringify({ ok: t.ok, used: t.used, limit: t.limit }) };
    }

    // ── The account menu's "Your tools": what this account has left (read-only, nothing counted) ──
    if (body.action === 'perks') {
      const ENT = require('../lib/entitle.js');
      const who = await ENT.verifyIdToken(body.idToken);
      if (!who) return { statusCode: 401, headers: CORS, body: JSON.stringify({ error: 'sign-in-required' }) };
      const [pass, al, cl, li, iv] = await Promise.all([ENT.passUntil(who), ENT.accountAlerts(who.uid),
        ENT.peekFree('cover_letter', who.uid), ENT.peekFree('linkedin', who.uid), ENT.peekFree('mock_web', who.uid)]);
      const until = Math.max(pass || 0, 0);
      return { statusCode: 200, headers: { ...CORS, 'Content-Type': 'application/json' }, body: JSON.stringify({
        pass: until > Date.now() ? until : 0,
        alerts: { known: !!al.known, on: !!al.on, freeLeft: !!al.freeLeft, until: al.on ? Math.max(al.freeUntil || 0, al.pass || 0) : 0, masked: al.masked || '' },
        free: { cover_letter: cl.left, linkedin: li.left, mock: iv.left } }) };
    }

    // ── Right after checkout: confirm the payment with Razorpay and save the pass now,
    //    so it never depends on the webhook arriving (lib/claim.js has the checks) ──
    if (body.action === 'claim-pass') {
      const r = await require('../lib/claim.js').claim(body, require('../lib/mail.js').hostOf(event));
      return { statusCode: r.code, headers: { ...CORS, 'Content-Type': 'application/json' }, body: JSON.stringify(r.body) };
    }

    // ── Auto-renewal (30-day pass, Razorpay Subscriptions): start, status, turn off ──
    if (body.action === 'sub-create' || body.action === 'sub-status' || body.action === 'sub-cancel') {
      const r = await require('../lib/autorenew.js').handle(body.action, body.idToken);
      return { statusCode: r.code, headers: { ...CORS, 'Content-Type': 'application/json' }, body: JSON.stringify(r.body) };
    }

    if (body.action === 'check-paid') {
      const RURL = process.env.UPSTASH_REDIS_REST_URL;
      const RTOK = process.env.UPSTASH_REDIS_REST_TOKEN;
      const no = { statusCode: 200, headers: CORS, body: JSON.stringify({ paid: false }) };
      if (!RURL || !RTOK) return no;
      const ids = [];
      if (body.uid) ids.push('uid:' + String(body.uid).slice(0, 128));
      if (body.email) ids.push('email:' + String(body.email).trim().toLowerCase().slice(0, 200));
      if (!ids.length) return no;
      let until = 0, paidAt = 0, pass = '';
      try {
        for (const id of ids) {
          for (const k of ['r4u:pass:' + id, 'r4u:paid:' + id]) {
            const r = await fetch(RURL, {
              method: 'POST',
              headers: { 'Authorization': 'Bearer ' + RTOK, 'Content-Type': 'application/json' },
              body: JSON.stringify(['GET', k]),
            });
            if (!r.ok) continue;
            const j = await r.json();
            const v = j && j.result;
            if (!v) continue;
            if (k.indexOf('r4u:pass:') === 0) {
              let o = null; try { o = JSON.parse(v); } catch (e) {}
              const u = o && parseInt(o.u, 10);
              if (u && u > until) { until = u; paidAt = parseInt(o.t, 10) || 0; pass = String(o.p || ''); }
            } else {
              const t = parseInt(v, 10);
              if (t && t + passes.DAY_MS > until) { until = t + passes.DAY_MS; paidAt = t; pass = 'legacy-24h'; }
            }
          }
        }
      } catch (e) {
        return no;
      }
      const paid = until > Date.now();
      // a refund on record: the page drops the copies of the pass it keeps (device / account)
      let ref = null; try { ref = await require('../lib/refund.js').lastRefund(require('../lib/entitle.js').redis, { uid: body.uid, email: body.email }); } catch (e) {}
      const out = paid ? { paid, paidAt, until, pass } : { paid: false };
      if (ref) out.refundedAt = ref.at;
      return { statusCode: 200, headers: CORS, body: JSON.stringify(out) };
    }

    // ── PDF generation ────────────────────────────────────────────────────────
    if (body.action === 'generate-pdf') {
      const { html, filename } = body;
      if (!html) return { statusCode: 400, headers: CORS, body: JSON.stringify({ error: 'Missing html' }) };

      const apiKey = process.env.PDFSHIFT_API_KEY;
      if (!apiKey) {
        return {
          statusCode: 500,
          headers: CORS,
          body: JSON.stringify({ error: 'Add PDFSHIFT_API_KEY to your Netlify environment variables, then redeploy' }),
        };
      }

      // NOTE: we deliberately do NOT pass PDFShift's viewport `zoom`. It scales the
      // whole page and anchors top-left, which shrinks the resume into the corner and
      // leaves lopsided margins (big right/bottom gap) — visibly different from the
      // preview. Text size is instead carried by the CSS `zoom` on the resume wrapper
      // inside the cloned HTML (exactly what the on-screen preview uses), so the A4
      // page stays full and the side margins stay balanced and identical to the preview.

      const pdfRes = await fetch('https://api.pdfshift.io/v3/convert/pdf', {
        method: 'POST',
        headers: {
          'Authorization': 'Basic ' + btoa('api:' + apiKey),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          source: html,
          format: 'A4',
          margin: { top: '0mm', right: '0mm', bottom: '0mm', left: '0mm' },
          use_print: false,
          sandbox: false,
          // Wait for the bundled @font-face webfonts to fetch + apply before PDFShift
          // captures, so server-side pagination matches the on-screen preview (Bug 2).
          // Without this, font-display:swap can capture the fallback and spill a page.
          delay: 2000,
        }),
      });

      if (!pdfRes.ok) {
        const errText = await pdfRes.text();
        throw new Error('PDFShift ' + pdfRes.status + ': ' + errText);
      }

      const pdfBuffer = await pdfRes.arrayBuffer();
      const safe = (filename || 'resume').replace(/[^\w\s\-]/g, '').trim() || 'resume';

      return {
        statusCode: 200,
        headers: {
          ...CORS,
          'Content-Type': 'application/pdf',
          'Content-Disposition': 'attachment; filename="' + safe + '.pdf"',
        },
        body: Buffer.from(pdfBuffer).toString('base64'),
        isBase64Encoded: true,
      };
    }

    // ── Portfolio customization (chat-driven) ─────────────────────────────────
    // Uses Sonnet (better reasoning + correct CSS) and returns a strict JSON config
    // the client applies to the live portfolio. The system prompt encodes the exact
    // DOM/variables + CSS recipes so even structural asks (two-column, recolour a
    // section) produce CSS that actually takes effect.
    if (body.action === 'customize') {
      const apiKey = process.env.ANTHROPIC_API_KEY;
      if (!apiKey) return { statusCode: 500, headers: CORS, body: JSON.stringify({ text: '', error: 'ANTHROPIC_API_KEY not set' }) };
      const current = body.current || {};
      const message = String(body.message || '').slice(0, 1000);
      const sys = [
        'You are a portfolio-website customization engine. You receive the current customization JSON and a plain-language request, and you return ONLY a JSON object that fully implements the request.',
        '',
        'The portfolio is ONE self-contained HTML page. It exposes these CSS variables you can override:',
        '--bg (page background), --card (card background), --ink (main text), --mut (muted text), --mut2 (faint text), --line (borders), --acc (accent/links/buttons), --acc-h (accent hover).',
        'Section container ids: #about, #links, #experience, #education, #projects, #certs, #skills, #awards, #contact.',
        'Key selectors: .col (the centered column; default max-width:720px; it is a vertical flex of cards), .pcard (profile header card), .banner (cover strip), .avatar, .pmain h1 (the name), .headline (job title), .card (every section card), .card-h h2 (a section heading), .sk (skill pill), .ent (an entry row), .btn-p (primary button), .link-row.',
        '',
        'Return a JSON object with keys:',
        '- accent: hex string (or null to clear) — sets the main accent colour.',
        '- dark: true/false — dark or light base.',
        '- template: "onepage" | "atelier" | "studio" | "nova" | "sidebar" | "minimal" | "bold" — the base page design. onepage = a real one-page WEBSITE (not a resume): a hero, a Selected Work section with projects as big visual cards, a What-I-do/services grid, an About, a slim experience timeline and a big contact call-to-action. atelier = premium editorial: an elegant serif display face, huge type, very airy whitespace, refined borderless sections and smooth motion (the most upscale/designer look). studio = flagship: a huge statement hero, very large display type, generous whitespace, full-width cover image and smooth scroll animations (most premium/agency); nova = clean cards with a profile banner; sidebar = a sticky left profile rail with content on the right; minimal = a big centered name with borderless, editorial sections; bold = a full-width dark hero with very large type. Only set this if the user asks to change the overall template/layout style.',
        '- fonts: object {heading, body} — Google Font family names for headings and body text, chosen as a tasteful PAIRING that matches the requested vibe. Use ONLY these families (all load reliably): Sans — "Inter","DM Sans","Manrope","Work Sans","Poppins","Montserrat","Sora","Space Grotesk","Plus Jakarta Sans","Outfit","Figtree","Rubik","Karla","IBM Plex Sans","Albert Sans"; Serif/Display — "Playfair Display","Fraunces","Lora","Cormorant Garamond","Spectral","Source Serif 4","Bricolage Grotesque". A strong default is a characterful serif/display heading over a clean sans body (e.g. {"heading":"Fraunces","body":"Inter"}). Prefer this field over any @import in css. Omit or null to keep current fonts.',
        '- density: "compact" | "cozy" | "spacious" — overall spacing/whitespace.',
        '- width: "narrow" | "default" | "wide" — width of the centered content column.',
        '- radius: "sharp" | "soft" | "round" — corner roundness of cards/pills/images.',
        '- order: an array that reorders the page sections, using these keys: "about","links","experience","education","projects","certs","skills","awards","custom" (custom = all added blocks like hero/case studies). Include each key once; omit to keep the current order.',
        '- headings: object mapping a section id (without #) to a new title, e.g. {"experience":"Where I worked"}.',
        '- hide: array of section ids to hide, e.g. ["awards"].',
        '- css: a string of raw CSS that implements everything not covered by the fields above.',
        '- cta: object {text, target, position, bg, color} — adds ONE clickable call-to-action button that scrolls to a section. text = button label; target = a section id WITHOUT the # (e.g. "projects"); position = "top" (a full-width fixed bar at the top), "float" (a rounded button fixed at the bottom-right), or "hero" (a button just under the profile header); bg/color = optional CSS colours. The button is rendered by the app with a guaranteed-correct in-page link, so use THIS for any scroll CTA. Set cta to null to remove it. Honour the user\'s wishes for placement (top/float/hero) and colour.',
        '- injectHTML: a string of real HTML added at the top of the content column — only for custom NON-CTA markup. Do NOT include <script> or on* handlers (stripped). Any <a> must use href="#sectionId" or a full https:// URL — never "#", "/", "" or a relative path.',
        '- addBlocks: an array of NEW content blocks to append to the page. Each item is ONE of:',
        '    {"type":"hero","title":"Big headline","subtitle":"One punchy positioning line","align":"center","ctaText":"See my work","ctaLink":"projects"}   (a full-width hero banner; ctaLink is a URL or a section key like "projects"; the user adds a background image afterwards)',
        '    {"type":"project","title":"Project name","subtitle":"Role · Company · Year","body":"The problem, what you did, the result (use - for bullets)","tags":["Product","UX"],"link":"https://…","embed":"optional YouTube/Vimeo URL","layout":"split or stacked"}   (an image-led case study — the signature portfolio block; the user adds the images afterwards, never invent images or fake results)',
        '    {"type":"stats","title":"By the numbers","items":[{"value":"9+","label":"Years"}]}',
        '    {"type":"testimonials","title":"Testimonials","items":[{"quote":"…","author":"…","role":"…"}]}',
        '    {"type":"text","title":"…","body":"a paragraph, or lines starting with - for bullets"}',
        '    {"type":"gallery","title":"…"}   (the user uploads the images afterwards — never invent images)',
        '    {"type":"contact","title":"Get in touch","body":"optional intro line"}',
        '  Only add blocks the user asked for; omit addBlocks entirely otherwise.',
        '  NEVER invent fake testimonials, stats, names, or facts. Only include content the user actually provided in their message. If they ask for a testimonials or stats block but give no real content, add the block with an EMPTY items array (items: []) so they can fill it in themselves.',
        '- reply: ONE short, past-tense sentence describing what you changed.',
        '',
        'IMPORTANT — interactive elements:',
        '- CSS cannot create clickable elements or scrolling; never use a ::before/::after pseudo-element for a CTA (not clickable).',
        '- For ANY call-to-action / button / banner that scrolls to a section, ALWAYS use the cta field (never css or injectHTML). It is the only reliable, safe way.',
        '',
        'CRITICAL rules for the css field so changes actually take effect:',
        '1. Add !important to EVERY property (the base stylesheet is specific).',
        '2. To recolour a whole section use: #ID, #ID *{color:VALUE!important} (target descendants too).',
        '3. To change a section background use: #ID{background:VALUE!important}.',
        '4. To recolour only a heading: #ID .card-h h2{color:VALUE!important}.',
        '5. Two-column / side-by-side layout: @media(min-width:760px){.col{max-width:1060px!important;display:grid!important;grid-template-columns:1fr 1fr!important;gap:14px!important;align-items:start!important}.pcard{grid-column:1/-1!important}} then, to place specific sections, add #about{grid-column:1!important} #projects{grid-column:2!important} etc.',
        '6. Fonts: prefer the structured "fonts" field above; only fall back to css @import url(...) for a font not in the curated list.',
        '7. Bigger name: .pmain h1{font-size:2.4rem!important}.',
        '',
        'ALWAYS merge with the current customization: keep prior changes unless this request overrides them, and return the FULL cumulative css every time (re-emit previous css plus the new rules). Output valid JSON only — no markdown, no prose outside the JSON.'
      ].join('\n');
      const reqBody = {
        model: 'claude-sonnet-4-6',
        max_tokens: 4096,
        system: sys,
        messages: [{ role: 'user', content: 'Current customization JSON:\n' + JSON.stringify(current) + '\n\nRequest: ' + message }]
      };
      const cr = await aiFetch(reqBody, { apiKey, feature: 'portfolio' });
      const cd = await cr.json();
      if (!cr.ok) return { statusCode: cr.status, headers: CORS, body: JSON.stringify({ text: '', error: cd.error?.message || 'API error' }) };
      return { statusCode: 200, headers: { ...CORS, 'Content-Type': 'application/json' }, body: JSON.stringify({ text: cd.content?.[0]?.text || '' }) };
    }

    // ── Claude AI (resume generation / parsing) — shared with generate-background.js
    const out = await runAI(body, { mode: 'sync' });
    return { statusCode: out.status, headers: out.status === 200 ? { ...CORS, 'Content-Type': 'application/json' } : CORS, body: JSON.stringify(out.payload) };
  } catch (err) {
    return { statusCode: 500, headers: CORS, body: JSON.stringify({ text: '', error: err.message }) };
  }
});
