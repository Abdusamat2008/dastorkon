import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createStore } from './lib/store.js';
import { HttpError, uid, hashSecret } from './lib/util.js';
import { createRouter } from './lib/router.js';
import { registerRoutes } from './lib/routes.js';
import { seedDemo } from './lib/seed.js';

const root = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3000;
const store = await createStore({ databaseUrl: process.env.DATABASE_URL, dataDir: process.env.DATA_DIR || path.join(root, 'data') });

// Главный администратор берётся из переменных окружения
const adminLogin = (process.env.ADMIN_LOGIN || 'admin').toLowerCase();
let adminPassword = process.env.ADMIN_PASSWORD;
let admin = store.find('users', u => u.role === 'admin');
if (!adminPassword && !admin) {
  adminPassword = uid(9);
  console.log(`\nADMIN_PASSWORD не задан. Временный вход: ${adminLogin} / ${adminPassword}\n`);
}
if (adminPassword) {
  admin = { ...(admin || { id: uid(), role: 'admin', name: 'Администратор' }), login: adminLogin, pass: hashSecret(adminPassword) };
  await store.put('users', admin);
}
if (process.env.SEED_DEMO === 'true' && !store.all('venues').length && adminPassword) await seedDemo(store, adminPassword);
if (!store.persistent) console.warn('ВНИМАНИЕ: DATABASE_URL не задан, данные пишутся в файл. На Render они пропадут после перезапуска.');

const router = createRouter();
const events = new Map(); // venueId -> Set<res>
const publish = venueId => events.get(venueId)?.forEach(res => res.write('data: update\n\n'));
registerRoutes(router, { store, publish, paymentsDemo: process.env.PAYMENTS_DEMO !== 'false' });

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const publicDir = path.join(root, 'public');

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => {
      size += c.length;
      if (size > 3_000_000) { reject(new HttpError(413, 'Слишком большой файл')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString()) || {}); }
      catch { reject(new HttpError(400, 'Неверный запрос')); }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self' https://fonts.googleapis.com https://fonts.gstatic.com");
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/healthz') return res.end('ok');

    if (url.pathname.startsWith('/api/events/')) {
      const id = url.pathname.split('/')[3];
      if (!store.get('venues', id)) { res.statusCode = 404; return res.end(); }
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', 'X-Accel-Buffering': 'no' });
      res.write('retry: 3000\n\n');
      if (!events.has(id)) events.set(id, new Set());
      events.get(id).add(res);
      const ping = setInterval(() => res.write(': ping\n\n'), 25_000);
      req.on('close', () => { clearInterval(ping); events.get(id).delete(res); });
      return;
    }

    if (url.pathname.startsWith('/img/')) {
      const img = await store.getImage(url.pathname.slice(5));
      if (!img) { res.statusCode = 404; return res.end(); }
      res.writeHead(200, { 'Content-Type': img.mime, 'Cache-Control': 'public, max-age=31536000, immutable' });
      return res.end(img.data);
    }

    if (url.pathname.startsWith('/api/')) {
      const match = router.match(req.method, url.pathname.slice(4));
      if (!match) throw new HttpError(404, 'Не найдено');
      const body = req.method === 'GET' ? {} : await readBody(req);
      const result = await match.handler({ req, params: match.params, query: Object.fromEntries(url.searchParams), body });
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify(result ?? { ok: true }));
    }

    let file = path.normalize(path.join(publicDir, decodeURIComponent(url.pathname)));
    if (!file.startsWith(publicDir + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(publicDir, 'index.html');
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    fs.createReadStream(file).pipe(res);
  } catch (e) {
    const status = e.status || 500;
    if (status === 500) console.error(e);
    if (!res.headersSent) res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: status === 500 ? 'Ошибка сервера. Попробуйте ещё раз' : e.message }));
  }
});

server.listen(PORT, () => console.log(`Дасторкон запущен: http://localhost:${PORT}`));
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, async () => { await store.close(); process.exit(0); });
