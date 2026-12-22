'use strict';

/* Prices come from the shared pass list (7-day / 30-day). India pays in INR,
   everyone else in USD. The page itself uses generate.js (action create-order);
   this endpoint follows the same prices so the two can never disagree. */
const passes = require('../lib/passes.js');

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Content-Type': 'application/json',
};

exports.handler = async function(event) {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: CORS, body: '' };
  if (event.httpMethod !== 'POST') return { statusCode: 405, headers: CORS, body: JSON.stringify({ error: 'Method Not Allowed' }) };

  try {
    const body = JSON.parse(event.body || '{}');
    const country = (body.country || '').toUpperCase().trim();
    const pricing = passes.priceFor(body.pass, country === 'IN' ? 'INR' : 'USD');

    const keyId = process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    if (!keyId || !keySecret) throw new Error('Razorpay credentials not configured');

    const orderRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        'Authorization': 'Basic ' + Buffer.from(keyId + ':' + keySecret).toString('base64'),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: pricing.amount,
        currency: pricing.currency,
        receipt: 'r4u_' + Date.now(),
        notes: { country, pass: pricing.pass },
      }),
    });

    const order = await orderRes.json();
    if (!orderRes.ok) throw new Error('Razorpay: ' + JSON.stringify(order));

    return {
      statusCode: 200,
      headers: CORS,
      body: JSON.stringify({
        orderId: order.id,
        amount: pricing.amount,
        currency: pricing.currency,
        displayPrice: formatPrice(pricing.currency, pricing.amount),
        pass: pricing.pass,
        keyId,
      }),
    };
  } catch (err) {
    console.error('[create-order]', err.message);
    return { statusCode: 500, headers: CORS, body: JSON.stringify({ error: err.message }) };
  }
};

function formatPrice(currency, amountInSmallest) {
  const sym = { INR: '₹', USD: '$', GBP: '£', EUR: '€', AUD: 'A$' }[currency] || '';
  const n = amountInSmallest / 100;
  return sym + (Number.isInteger(n) ? n : n.toFixed(2));
}

// API usage report: count this function's requests and its calls to outside services
exports.handler = require('../lib/usage.js').wrap('create-order', exports.handler);
