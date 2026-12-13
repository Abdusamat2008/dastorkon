import crypto from 'node:crypto';

export const uid = (n = 9) => crypto.randomBytes(n).toString('base64url');

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
export const fail = (status, message) => { throw new HttpError(status, message); };

export function hashSecret(secret) {
  const salt = crypto.randomBytes(16);
  return salt.toString('hex') + ':' + crypto.scryptSync(String(secret), salt, 32).toString('hex');
}
export function checkSecret(secret, stored) {
  const [salt, hash] = String(stored).split(':');
  if (!hash) return false;
  const got = crypto.scryptSync(String(secret), Buffer.from(salt, 'hex'), 32);
  return crypto.timingSafeEqual(got, Buffer.from(hash, 'hex'));
}

export const text = (v, max = 200) => String(v ?? '').trim().slice(0, max);
export const required = (v, name, max) => text(v, max) || fail(400, `Заполните поле «${name}»`);
export function num(v, { min = 0, max = 1e9, def = 0 } = {}) {
  if (v === '' || v === null || v === undefined) return def;
  const n = Number(v);
  if (!Number.isFinite(n)) fail(400, 'Неверное число');
  return Math.min(max, Math.max(min, Math.round(n)));
}

// Простое ограничение частоты: защита паролей и PIN от перебора
const hits = new Map();
export function limit(key, max = 8, windowMs = 60_000) {
  const now = Date.now();
  const list = (hits.get(key) || []).filter(t => now - t < windowMs);
  if (list.length >= max) fail(429, 'Слишком много попыток. Подождите минуту');
  list.push(now);
  hits.set(key, list);
}
