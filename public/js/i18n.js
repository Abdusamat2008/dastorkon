// Два языка. Исходные строки интерфейса на русском; при выборе кыргызского они заменяются после отрисовки.
import { KY, PATTERNS } from './ky.js';

export const lang = (() => { try { return localStorage.getItem('lang') === 'ky' ? 'ky' : 'ru'; } catch { return 'ru'; } })();
export const locale = lang === 'ky' ? 'ky-KG' : 'ru-RU';
document.documentElement.lang = lang;

export function setLang(value) {
  try { localStorage.setItem('lang', value); } catch { /* приватный режим */ }
  location.reload();
}

export function tr(source) {
  if (lang !== 'ky') return source;
  const s = String(source), key = s.replace(/\s+/g, ' ').trim();
  if (!key) return s;
  let out = KY[key];
  if (out === undefined) {
    for (const [re, to] of PATTERNS) {
      const m = key.match(re);
      if (m) { out = to.replace(/\$(\d)/g, (_, i) => KY[m[i]] ?? m[i] ?? ''); break; }
    }
  }
  return out === undefined ? s : s.match(/^\s*/)[0] + out + s.match(/\s*$/)[0];
}

const ATTRS = ['placeholder', 'title', 'aria-label'];
export function translate(root) {
  if (lang !== 'ky') return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (n.parentElement?.closest('textarea, [data-notr]')) continue;
    const next = tr(n.nodeValue);
    if (next !== n.nodeValue) n.nodeValue = next;
  }
  for (const el of root.querySelectorAll?.('[placeholder], [title], [aria-label]') || [])
    for (const a of ATTRS) if (el.hasAttribute(a)) el.setAttribute(a, tr(el.getAttribute(a)));
}
