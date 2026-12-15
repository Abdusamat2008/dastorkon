import { $, h, render, api, session, logout, toast } from './core.js';
import * as client from './client.js';
import * as admin from './admin.js';
import { builder } from './builder.js';
import { manager } from './manager.js';
import { lang, setLang } from './i18n.js';
import { terminal } from './terminal.js';

let cleanup = null, installEvent = null, run = 0;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvent = e; $('#install')?.removeAttribute('hidden'); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});

const HOME = { admin: '#/admin', manager: '#/manager', terminal: '#/terminal' };
const routes = [
  [/^#?\/?$/, client.home],
  [/^#\/(business|places)$/, client.home],
  [/^#\/welcome$/, client.welcome],
  [/^#\/v\/([\w-]+)$/, client.profile],
  [/^#\/v\/([\w-]+)\/menu$/, client.menu],
  [/^#\/v\/([\w-]+)\/book$/, client.book],
  [/^#\/bookings$/, client.bookings, 'client'],
  [/^#\/login(?:\/(register))?$/, client.login],
  [/^#\/admin$/, admin.dashboard, 'admin'],
  [/^#\/admin\/plan\/([\w-]+)$/, builder, 'admin', true],
  [/^#\/manager(?:\/(\w+))?$/, manager, 'manager'],
  [/^#\/terminal$/, terminal, 'terminal', true]
];

function shell(full) {
  const u = session.user;
  const links = !u ? [['#/business', 'Для бизнеса'], ['#/login', 'Войти']]
    : u.role === 'client' ? [[u.complete ? '#/bookings' : '#/welcome', 'Мои брони']]
    : [[HOME[u.role], u.role === 'admin' ? 'Админ-панель' : u.role === 'manager' ? 'Моё заведение' : 'Моноблок']];
  render($('#app'), h`
    ${full ? '' : h`<header class="top">
      <a class="logo" href="#/"><img src="/icons/icon-192.png" alt="" width="34" height="34">Дасторкон</a>
      <nav>
        <div class="langs" role="group" aria-label="Язык / Тил">${[['ru', 'RU'], ['ky', 'KG']].map(([k, n]) => h`<button type="button" data-lang="${k}" class="${k === lang ? 'on' : ''}">${n}</button>`)}</div>
        <button type="button" class="btn small ghost" id="install" ${installEvent ? '' : 'hidden'}>Установить</button>
        ${links.map(([href, name]) => h`<a href="${href}">${name}</a>`)}
        ${u ? h`<button type="button" class="link" id="logout">Выйти</button>` : ''}
      </nav>
    </header>`}
    <main id="view" class="${full ? 'full' : ''}"></main>`);
  document.querySelectorAll('[data-lang]').forEach(b => b.addEventListener('click', () => setLang(b.dataset.lang)));
  $('#logout')?.addEventListener('click', logout);
  $('#install')?.addEventListener('click', async e => { installEvent?.prompt(); installEvent = null; e.target.hidden = true; });
}

async function navigate() {
  const hash = location.hash || '#/';
  const found = routes.find(r => r[0].test(hash)) || routes[0];
  const [re, view, role, full] = found;
  const me = ++run;
  cleanup?.(); cleanup = null;
  document.querySelectorAll('dialog').forEach(d => d.close());
  if (role && session.user?.role !== role) {
    if (session.user) { toast('Для этой страницы нужен другой аккаунт', 'err'); location.hash = HOME[session.user.role] || '#/'; }
    else { session.next = hash; location.hash = '#/login'; }
    return;
  }
  shell(full);
  scrollTo(0, 0);
  const el = $('#view');
  render(el, h`<p class="loading">Загружаем</p>`);
  try {
    const done = await view(el, ...(hash.match(re)?.slice(1) || []));
    if (me !== run) done?.(); else cleanup = done || null;
  } catch (e) {
    if (me === run) render(el, h`<div class="empty"><h2>${e.message}</h2><a class="btn" href="#/">На главную</a></div>`);
  }
}

addEventListener('hashchange', navigate);
(async () => {
  if (session.token) await api('/auth/me').then(r => { session.user = r.user; }).catch(e => { if (e.status === 401) session.token = null; });
  navigate();
})();
