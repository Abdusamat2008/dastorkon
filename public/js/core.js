// Общие инструменты: безопасные шаблоны, запросы, окна, уведомления
import { translate, tr, locale } from './i18n.js';
export { tr };
export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];

class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
export const raw = s => new Raw(s);
const escape = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const show = v => v instanceof Raw ? v.s : Array.isArray(v) ? v.map(show).join('') : v === false || v === null || v === undefined ? '' : escape(v);
export const h = (parts, ...values) => new Raw(parts.reduce((out, p, i) => out + p + (i < values.length ? show(values[i]) : ''), ''));
export const render = (el, tpl) => { el.innerHTML = String(tpl); translate(el); };

export const session = {
  get token() { try { return localStorage.getItem('token'); } catch { return this._t; } },
  set token(v) { this._t = v; try { v ? localStorage.setItem('token', v) : localStorage.removeItem('token'); } catch { /* приватный режим */ } },
  user: null
};

export async function api(path, { method = 'GET', body, headers = {} } = {}) {
  if (session.token) headers.Authorization = 'Bearer ' + session.token;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  let res;
  try { res = await fetch('/api' + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }); }
  catch { throw new Error('Нет связи с сервером. Проверьте интернет'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && session.user) { session.token = null; session.user = null; location.hash = '#/login'; }
    throw Object.assign(new Error(data.error || 'Ошибка сервера'), { status: res.status });
  }
  return data;
}

export function toast(message, kind = 'ok') {
  const el = document.createElement('div');
  el.className = 'toast ' + kind;
  el.textContent = tr(message);
  // поверх открытого окна, иначе уведомление окажется под ним
  const open = $$('dialog[open]').at(-1);
  (open || $('#toasts')).append(el);
  if (open) el.classList.add('in-dialog');
  setTimeout(() => el.remove(), 3800);
}
// Выполнить действие: ошибки показываем пользователю, двойные нажатия не проходят
export async function attempt(fn, button) {
  if (button) button.disabled = true;
  try { await fn(); return true; }
  catch (e) { toast(e.message, 'err'); return false; }
  finally { if (button) button.disabled = false; }
}

export function modal(title, content, { wide } = {}) {
  const d = document.createElement('dialog');
  if (wide) d.className = 'wide';
  render(d, h`<header><h2>${title}</h2><button type="button" class="icon" data-close aria-label="Закрыть">✕</button></header><div class="body">${content}</div>`);
  document.body.append(d);
  d.addEventListener('close', () => d.remove());
  d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-close]')) d.close(); });
  d.showModal();
  return d;
}

export const formData = form => {
  const out = Object.fromEntries(new FormData(form));
  $$('input[type=checkbox]', form).forEach(c => { out[c.name] = c.checked; });
  return out;
};
export function onSubmit(form, fn) {
  form.addEventListener('submit', e => { e.preventDefault(); attempt(() => fn(formData(form)), e.submitter); });
}

// Фото сжимаем в браузере, чтобы не забивать базу
export async function uploadImage(file, max = 1100) {
  const bmp = await createImageBitmap(file).catch(() => { throw new Error('Не получилось открыть фото. Возьмите JPG или PNG'); });
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  return (await api('/images', { method: 'POST', body: { data: c.toDataURL('image/jpeg', 0.82) } })).id;
}

export const plural = (n, one, few, many) => n % 10 === 1 && n % 100 !== 11 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many;
export const seats = n => `${n} ${plural(n, 'место', 'места', 'мест')}`;
const TZ = 'Asia/Bishkek';
export const money = n => new Intl.NumberFormat('ru-RU').format(n || 0) + ' сом';
export const img = id => (!id ? '' : id.startsWith('/') ? id : '/img/' + id);
export const time = t => new Intl.DateTimeFormat('ru-RU', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }).format(t);
const KY_MONTHS = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
export const dateTime = t => {
  if (locale !== 'ky-KG') return new Intl.DateTimeFormat(locale, { timeZone: TZ, day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(t);
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(t).map(x => [x.type, x.value]));
  return `${p.day}-${KY_MONTHS[p.month - 1]}, ${p.hour}:${p.minute}`;
};
export const today = (shift = 0) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(Date.now() + shift * 864e5);

export const STATUS = {
  awaiting_payment: ['Ждёт оплаты', 'warn'], review: ['Проверяется оплата', 'warn'], confirmed: ['Подтверждена', 'ok'], seated: ['Гости за столом', 'ok'],
  done: ['Завершена', 'mute'], cancelled: ['Отменена', 'bad'], no_show: ['Гость не пришёл', 'bad'], expired: ['Не оплачена вовремя', 'mute']
};
export const badge = s => h`<span class="badge ${STATUS[s]?.[1]}">${STATUS[s]?.[0] || s}</span>`;

// Живые обновления: стоп-лист, занятость столов
export function live(venueId, fn) {
  const es = new EventSource('/api/events/' + venueId);
  es.onmessage = fn;
  return () => es.close();
}

export async function logout() {
  await api('/auth/logout', { method: 'POST' }).catch(() => {});
  session.token = null; session.user = null;
  location.hash = '#/';
  dispatchEvent(new HashChangeEvent('hashchange'));
}
