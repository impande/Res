'use strict';
/*
 * Download passes — the single source of truth for prices and lengths.
 *
 * Both passes unlock the same thing (unlimited PDF downloads); they differ only
 * in how long they last. The SERVER sets the order amount from the pass, so the
 * page can never choose its own price, and the webhook maps the CAPTURED amount
 * back to a pass length, so access always matches what was actually paid.
 *
 * Amounts are in the smallest unit (paise / cents), as Razorpay expects.
 */
const DAY_MS = 86400000;

const PASSES = {
  '7d':  { days: 7,  label: '7-day pass',  prices: { INR: 4900,  USD: 699 } },
  '30d': { days: 30, label: '30-day pass', prices: { INR: 14900, USD: 1199 } },
};
const DEFAULT_PASS = '7d';

function normCurrency(c) { return String(c || '').toUpperCase() === 'INR' ? 'INR' : 'USD'; }
function normPass(p) { return Object.prototype.hasOwnProperty.call(PASSES, p) ? p : DEFAULT_PASS; }

/* Price of a pass in a currency (falls back to the default pass / USD). */
function priceFor(pass, currency) {
  const id = normPass(pass), cur = normCurrency(currency);
  return { pass: id, currency: cur, amount: PASSES[id].prices[cur], days: PASSES[id].days };
}

/*
 * Which pass a captured payment bought, from its amount and currency.
 * The longest pass whose price was paid in full wins. Anything below the
 * cheapest pass (e.g. an old ₹9 order still open in a tab) gets the old 24 hours.
 */
function passForPayment(amount, currency) {
  const cur = normCurrency(currency), amt = parseInt(amount, 10) || 0;
  let best = null;
  for (const id of Object.keys(PASSES)) {
    const p = PASSES[id];
    if (amt >= p.prices[cur] && (!best || p.days > PASSES[best].days)) best = id;
  }
  if (best) return { pass: best, ms: PASSES[best].days * DAY_MS };
  return { pass: 'legacy-24h', ms: DAY_MS };
}

module.exports = { PASSES, DEFAULT_PASS, DAY_MS, priceFor, passForPayment, normCurrency, normPass };
