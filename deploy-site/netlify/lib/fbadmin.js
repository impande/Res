'use strict';
/*
 * fbadmin.js — read the list of signed-in accounts from Firebase Authentication with a service account,
 * without the firebase-admin package (one signed JWT → Google access token → Identity Toolkit REST).
 *
 * Netlify environment variables (secret), either:
 *   FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY   (smaller: functions get only 4 KB of variables in total)
 * or
 *   FIREBASE_SERVICE_ACCOUNT                        the whole JSON key file
 * FIREBASE_PROJECT_ID is optional (default resume-ai-2eda1).
 */
const crypto = require('crypto');

/* Rebuild a clean PEM from whatever was pasted: real or escaped (\\n) line breaks, spaces instead of
 * breaks, surrounding quotes, the whole JSON file, or dashes turned into — / – by a phone's
 * "smart punctuation". Returns {pem, info}; info describes the paste without showing the key. */
function cleanKey(raw) {
  let s = String(raw || '').trim(), email = '';
  if (s[0] === '{') { try { const j = JSON.parse(s); s = String(j.private_key || ''); email = j.client_email || ''; } catch (e) {} }
  const info = { length: s.length, begin: /BEGIN\s+(RSA\s+)?PRIVATE\s+KEY/i.test(s), end: /END\s+(RSA\s+)?PRIVATE\s+KEY/i.test(s), smartDashes: /[\u2012-\u2015\u2212]/.test(s) };
  const rsa = /BEGIN\s+RSA/i.test(s);
  let body = s;
  const m = s.match(/BEGIN\s+(?:RSA\s+)?PRIVATE\s+KEY([\s\S]*?)(?:END\s+(?:RSA\s+)?PRIVATE\s+KEY|$)/i);
  if (m) body = m[1]; else body = s.replace(/END\s+(?:RSA\s+)?PRIVATE\s+KEY[\s\S]*$/i, '');
  body = body.replace(/\\+[nr]/g, '').replace(/[^A-Za-z0-9+/=]/g, '');
  info.bodyLength = body.length;                 // a Firebase key is about 1,620 characters here
  const label = rsa ? 'RSA PRIVATE KEY' : 'PRIVATE KEY';
  const pem = '-----BEGIN ' + label + '-----\n' + (body.match(/.{1,64}/g) || []).join('\n') + '\n-----END ' + label + '-----\n';
  return { pem, info, email };
}
function keyProblem(info) {
  const bits = [];
  if (!info.begin) bits.push('the BEGIN PRIVATE KEY line is missing');
  if (!info.end) bits.push('the END PRIVATE KEY line is missing — the paste looks cut off');
  if (info.bodyLength < 1500) bits.push('the key part is only ' + info.bodyLength + ' characters, a full one is about 1,620 — part of it was not copied');
  if (!bits.length) bits.push('the characters look complete but do not form a valid key — copy it again from the downloaded .json file, ideally on a computer');
  return 'FIREBASE_PRIVATE_KEY could not be read: ' + bits.join('; ') + '. In Netlify, edit FIREBASE_PRIVATE_KEY (Production value) and paste the private_key value again, then trigger a deploy.';
}

function creds() {
  let email = process.env.FIREBASE_CLIENT_EMAIL, key = process.env.FIREBASE_PRIVATE_KEY, pid = process.env.FIREBASE_PROJECT_ID;
  if ((!email || !key) && process.env.FIREBASE_SERVICE_ACCOUNT) {
    try { const j = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT); email = email || j.client_email; key = key || j.private_key; pid = pid || j.project_id; } catch (e) {}
  }
  if (!key) return null;
  const k = cleanKey(key);
  email = String(email || k.email || '').trim().replace(/^"|"$/g, '');
  if (!email) return null;
  return { email, key: k.pem, info: k.info, pid: pid || 'resume-ai-2eda1' };
}
const b64u = (b) => Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

let cached = null;
async function accessToken() {
  if (cached && cached.exp > Date.now() + 60e3) return cached.tok;
  const c = creds();
  if (!c) throw new Error('Firebase service account not set (FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY)');
  const now = Math.floor(Date.now() / 1000);
  const head = b64u(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const body = b64u(JSON.stringify({ iss: c.email, scope: 'https://www.googleapis.com/auth/identitytoolkit https://www.googleapis.com/auth/cloud-platform', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }));
  let sig;
  try { sig = b64u(crypto.createSign('RSA-SHA256').update(head + '.' + body).sign(c.key)); }
  catch (e) { throw new Error(keyProblem(c.info)); }
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=' + encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer') + '&assertion=' + head + '.' + body + '.' + sig,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new Error('Google refused the service account: ' + (j.error_description || j.error || r.status));
  cached = { tok: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000 };
  return cached.tok;
}

/* every account: [{uid, email, verified, name, disabled, created}] */
async function listUsers() {
  const c = creds(); const tok = await accessToken();
  const out = []; let page = '';
  for (let i = 0; i < 200; i++) {                     // up to 200,000 accounts
    const u = 'https://identitytoolkit.googleapis.com/v1/projects/' + encodeURIComponent(c.pid) + '/accounts:batchGet?maxResults=1000' + (page ? '&nextPageToken=' + encodeURIComponent(page) : '');
    const r = await fetch(u, { headers: { Authorization: 'Bearer ' + tok } });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error('Could not list accounts: ' + ((j.error && j.error.message) || r.status));
    (j.users || []).forEach((x) => out.push({ uid: x.localId, email: String(x.email || '').toLowerCase(), verified: !!x.emailVerified, name: String(x.displayName || ''), disabled: !!x.disabled, created: +x.createdAt || 0, lastLogin: +x.lastLoginAt || 0 }));
    page = j.nextPageToken || '';
    if (!page || !(j.users || []).length) break;
  }
  return out;
}

module.exports = { creds, listUsers, cleanKey };
