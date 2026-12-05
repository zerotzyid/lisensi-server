const crypto = require('crypto');

const SECRET = process.env.LICENSE_SECRET || '';
const REQUIRE_DOMAIN = String(process.env.REQUIRE_DOMAIN || 'true') === 'true';

function b64url(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function b64urlDecode(str) {
  const pad = str.length % 4 === 0 ? '' : '='.repeat(4 - (str.length % 4));
  return Buffer.from(str.replace(/-/g, '+').replace(/_/g, '/') + pad, 'base64').toString('utf8');
}

function sign(payload) {
  return b64url(crypto.createHmac('sha256', SECRET).update(payload).digest());
}

function createToken({ sub, exp, note }) {
  if (!SECRET) throw new Error('LICENSE_SECRET not set');
  const now = Math.floor(Date.now() / 1000);
  const payloadObj = { iat: now, exp: exp || 0 };
  if (sub) payloadObj.sub = String(sub).toLowerCase();
  if (note) payloadObj.note = String(note);
  const payload = b64url(JSON.stringify(payloadObj));
  return `${payload}.${sign(payload)}`;
}

function verifyToken(token) {
  if (!SECRET) return { valid: false, reason: 'unconfigured' };
  if (!token || typeof token !== 'string') return { valid: false, reason: 'missing' };

  const clean = token.replace(/\s+/g, '');
  const parts = clean.split('.');
  if (parts.length !== 2) return { valid: false, reason: 'format' };

  const [payload, signature] = parts;
  const expected = sign(payload);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { valid: false, reason: 'signature' };
  }

  let data;
  try {
    data = JSON.parse(b64urlDecode(payload));
  } catch (e) {
    return { valid: false, reason: 'payload' };
  }

  const exp = Number(data.exp || 0);
  if (exp > 0 && exp < Math.floor(Date.now() / 1000)) {
    return { valid: false, reason: 'expired', data };
  }

  return { valid: true, reason: 'ok', data };
}

function matchesDomain(tokenData, domain) {
  if (!REQUIRE_DOMAIN) return true;
  // Tokens generated without a subject are unbound (not locked to a domain).
  if (!tokenData || !tokenData.sub) return true;
  if (!domain) return false;
  return String(tokenData.sub).toLowerCase() === String(domain).toLowerCase();
}

module.exports = { createToken, verifyToken, matchesDomain, b64url, b64urlDecode, sign };