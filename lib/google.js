// Проверка ID-токена Google без сторонних библиотек
import crypto from 'node:crypto';
import { fail } from './util.js';

const CERTS = process.env.GOOGLE_CERTS_URL || 'https://www.googleapis.com/oauth2/v3/certs';
let cache = { keys: [], until: 0 };

async function keys(force) {
  if (!force && cache.until > Date.now()) return cache.keys;
  const res = await fetch(CERTS, { signal: AbortSignal.timeout(8000) }).catch(() => null);
  if (!res?.ok) fail(502, 'Google сейчас не отвечает. Попробуйте ещё раз');
  cache = { keys: (await res.json()).keys, until: Date.now() + 3600e3 };
  return cache.keys;
}

export async function verifyGoogle(token, clientId) {
  const bad = () => fail(401, 'Не удалось войти через Google');
  const [head, body, sig] = String(token || '').split('.');
  if (!sig) bad();
  let header, claims;
  try { header = JSON.parse(Buffer.from(head, 'base64url')); claims = JSON.parse(Buffer.from(body, 'base64url')); } catch { bad(); }
  if (header.alg !== 'RS256') bad();
  const jwk = (await keys()).find(k => k.kid === header.kid) || (await keys(true)).find(k => k.kid === header.kid) || bad();
  const ok = crypto.verify('RSA-SHA256', Buffer.from(`${head}.${body}`), crypto.createPublicKey({ key: jwk, format: 'jwk' }), Buffer.from(sig, 'base64url'));
  if (!ok || claims.aud !== clientId || !['accounts.google.com', 'https://accounts.google.com'].includes(claims.iss) || !(claims.exp * 1000 > Date.now()) || !claims.sub) bad();
  return claims;
}
