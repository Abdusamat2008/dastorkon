const CACHE = 'dasturkon-v2';
const SHELL = ['/', '/css/app.css', '/js/app.js', '/js/core.js', '/js/plan.js', '/js/client.js', '/js/admin.js', '/js/builder.js', '/js/manager.js', '/js/terminal.js', '/js/i18n.js', '/js/ky.js', '/js/materials.js', '/fonts/manrope-cyrillic-wght-normal.woff2', '/icons/icon-192.png'];

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  const save = res => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return res; };
  // фото не меняются: сначала кэш. Остальное: сначала сеть, чтобы обновления приходили сразу
  if (/^\/(img|textures|demo|fonts)\//.test(url.pathname)) e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(save)));
  else e.respondWith(fetch(e.request).then(save).catch(() => caches.match(e.request).then(hit => hit || caches.match('/'))));
});
