// Вход через Google: проверяем подпись токена на локальном ключе (без интернета): node test/google.test.js
import { spawn } from 'node:child_process';
import http from 'node:http';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256', use: 'sig' };
const certs = http.createServer((q, s) => { s.setHeader('content-type', 'application/json'); s.end(JSON.stringify({ keys: [jwk] })); }).listen(3911);
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const token = (claims, key = privateKey) => { const head = b64({ alg: 'RS256', kid: 'k1', typ: 'JWT' }), body = b64({ iss: 'https://accounts.google.com', aud: 'cid.apps.googleusercontent.com', sub: '123', email: 'g@example.com', name: 'Гость Гугл', exp: Math.floor(Date.now() / 1e3) + 600, ...claims }); return `${head}.${body}.${crypto.sign('RSA-SHA256', Buffer.from(`${head}.${body}`), key).toString('base64url')}`; };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dg-'));
const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT: 3901, DATA_DIR: dir, DATABASE_URL: '', GOOGLE_CLIENT_ID: 'cid.apps.googleusercontent.com', GOOGLE_CERTS_URL: 'http://localhost:3911', SEED_DEMO: 'false' }, stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise(r => srv.stdout.on('data', d => String(d).includes('запущен') && r()));
const post = async (u, body, token) => { const r = await fetch('http://localhost:3901/api' + u, { method: u.includes('profile') ? 'PUT' : 'POST', headers: { 'content-type': 'application/json', ...(token && { authorization: 'Bearer ' + token }) }, body: JSON.stringify(body) }); return { status: r.status, ...(await r.json()) }; };
try {
  const cfg = await (await fetch('http://localhost:3901/api/config')).json();
  assert.equal(cfg.googleClientId, 'cid.apps.googleusercontent.com'); console.log('  ✓ клиентский id отдаётся странице');
  const a = await post('/auth/google', { credential: token({}) });
  assert.ok(a.token && a.user.email === 'g@example.com' && !a.user.complete); console.log('  ✓ верный токен: вход, анкета ещё не заполнена');
  const f = await post('/auth/profile', { firstName: 'Гость', lastName: 'Гугл', phone: '+996 555 123 456' }, a.token);
  assert.ok(f.user.complete); console.log('  ✓ после входа заполняется анкета');
  const b = await post('/auth/google', { credential: token({}) });
  assert.ok(b.token && b.user.complete && b.user.id === a.user.id); console.log('  ✓ повторный вход — тот же аккаунт');
  for (const [n, t] of [['чужой aud', token({ aud: 'other' })], ['просрочен', token({ exp: 1 })], ['чужой issuer', token({ iss: 'https://evil.example' })], ['чужая подпись', token({}, crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey)]]) {
    assert.ok(!(await post('/auth/google', { credential: t })).token, n); console.log('  ✓ отклоняется:', n);
  }
} finally { srv.kill(); certs.close(); fs.rmSync(dir, { recursive: true, force: true }); }
