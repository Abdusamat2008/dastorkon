// Отрисовка плана зала в SVG: общая для конструктора, гостя и моноблока
import { h, raw, seats } from './core.js';
import { ELEMENTS } from './materials.js';

const LAYER = { room: 0, rug: 1, stairs: 2, stage: 2, kitchen: 3, wall: 4, window: 5, door: 6, partition: 6, curtain: 7, chair: 8, sofa: 8, armchair: 8, pouf: 8, table: 9, round: 9, umbrella: 11, text: 12 };
export const ordered = els => [...els].sort((a, b) => (LAYER[a.type] ?? 8) - (LAYER[b.type] ?? 8));

let serial = 0;

// painter собирает только нужные этому плану узоры материалов
function painter() {
  const id = 'p' + (++serial);
  const used = new Set();
  const url = m => (used.add(m), `url(#${id}-${m})`);
  return {
    id, url,
    // фигура с материалом; цвет накладывается сверху умножением, поэтому фактура видна
    paint(shape, material, color, extra = '') {
      let out = shape(material ? url(material) : color || '#ccc', extra);
      if (material && color) out += shape(color, 'style="mix-blend-mode:multiply" pointer-events="none"');
      return out;
    },
    defs() {
      const patterns = [...used].map(m => `<pattern id="${id}-${m}" patternUnits="userSpaceOnUse" width="192" height="192"><image href="/textures/${m}.jpg" width="192" height="192" preserveAspectRatio="none"/></pattern>`).join('');
      return `<defs>${patterns}
        <linearGradient id="${id}-light" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".38"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".22"/></linearGradient>
        <radialGradient id="${id}-ball" cx=".36" cy=".32" r=".75"><stop offset="0" stop-color="#fff" stop-opacity=".4"/><stop offset=".6" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".35"/></radialGradient>
        <filter id="${id}-sh" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="2" dy="5" stdDeviation="4" flood-color="#14100c" flood-opacity=".32"/></filter></defs>`;
    }
  };
}

const R = (x, y, w, h, rx = 0) => (fill, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" ${extra}/>`;
const E = (cx, cy, rx, ry = rx) => (fill, extra = '') => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}" ${extra}/>`;
const P = d => (fill, extra = '') => `<path d="${d}" fill="${fill}" ${extra}/>`;

function shape(el, pt) {
  const def = ELEMENTS[el.type];
  const { w, h: H } = el, x = -w / 2, y = -H / 2, m = Math.min(w, H);
  const mat = def.materials ? (el.material || def.materials[0]) : '';
  const color = el.color ?? def.color;
  const tint = el.color ?? (el.material ? '' : def.color); // свой материал показываем без цвета по умолчанию
  const main = (s, extra) => pt.paint(s, mat, tint, extra);
  const light = s => s(`url(#${pt.id}-light)`, 'pointer-events="none"');
  const ball = s => s(`url(#${pt.id}-ball)`, 'pointer-events="none"');
  const shadow = inner => `<g filter="url(#${pt.id}-sh)">${inner}</g>`;
  const line = (x1, y1, x2, y2, stroke, width = 2, extra = '') => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" stroke-width="${width}" ${extra}/>`;
  // пятна листвы располагаем по кругу, чтобы крона выглядела объёмной
  const crown = (count, r, spread, c) => Array.from({ length: count }, (_, i) => {
    const a = i * 2.399, d = Math.sqrt((i + .5) / count) * spread;
    const s = E(Math.cos(a) * d, Math.sin(a) * d, r);
    return s(c) + ball(s);
  }).join('');

  switch (el.type) {
    case 'wall': return shadow(main(R(x, y, w, H, 2))) + light(R(x, y, w, H, 2));
    case 'column': return shadow(main(E(0, 0, w / 2, H / 2))) + ball(E(0, 0, w / 2, H / 2));
    case 'window': return main(R(x, y, w, H, 2)) + R(x + 6, y + 4, w - 12, Math.max(3, H - 8))('#a9d8ea') + line(x + 6, 0, -x - 6, 0, '#fff', 1.5) + line(0, y + 3, 0, -y - 3, '#fff', 3);
    case 'door': {
      const t = Math.min(10, H);
      return `<path d="M ${x} ${-y} A ${w} ${Math.min(w, H * 2.6)} 0 0 1 ${-x} ${y}" fill="none" stroke="#6b5a48" stroke-opacity=".55" stroke-width="1.5" stroke-dasharray="5 4"/>`
        + shadow(main(R(x, -y - t, w, t, 2))) + E(-x - 10, -y - t / 2, 2.5)('#e8c36a') + R(x, y, w, H)('transparent');
    }
    case 'table': { const s = R(x, y, w, H, Math.min(12, m / 6)); return shadow(main(s)) + light(s) + R(x + 3, y + 3, w - 6, H - 6, Math.min(9, m / 7))('none', 'stroke="#fff" stroke-opacity=".35"'); }
    case 'round': { const s = E(0, 0, w / 2, H / 2); return shadow(main(s)) + ball(s) + E(0, 0, Math.max(2, w / 2 - 4), Math.max(2, H / 2 - 4))('none', 'stroke="#fff" stroke-opacity=".35"'); }
    case 'chair': {
      const seat = R(x + 1, y + H * .14, w - 2, H * .86, m / 4), back = R(x, y, w, Math.max(7, H * .26), 4);
      return shadow(main(seat)) + light(seat) + shadow(main(back)) + light(back);
    }
    case 'armchair': {
      const base = R(x, y, w, H, m / 4), seat = R(x + w * .2, y + H * .3, w * .6, H * .62, m / 7);
      return shadow(main(base)) + light(base) + main(seat) + ball(seat) + R(x + w * .2, y + H * .3, w * .6, H * .62, m / 7)('none', 'stroke="#000" stroke-opacity=".25"');
    }
    case 'sofa': {
      // подушки идут вдоль длинной стороны, их число растёт при растягивании
      const flat = w >= H, len = flat ? w : H, short = flat ? H : w;
      const count = Math.max(1, Math.round((len - 16) / 55)), step = (len - 16) / count;
      const base = R(x, y, w, H, Math.min(16, short / 3));
      let out = shadow(main(base)) + light(base);
      for (let i = 0; i < count; i++) {
        const c = flat ? R(x + 8 + i * step + 1, y + H * .32, step - 2, H * .68 - 5, 9) : R(x + w * .32, y + 8 + i * step + 1, w * .68 - 5, step - 2, 9);
        out += main(c) + ball(c) + c('none', 'stroke="#000" stroke-opacity=".22"');
      }
      return out;
    }
    case 'pouf': { const s = E(0, 0, w / 2, H / 2); return shadow(main(s)) + ball(s) + E(0, 0, w * .08)('#00000040'); }
    case 'room': return main(R(x, y, w, H, 6)) + R(x, y, w, H, 6)('none', 'stroke="#5c4a39" stroke-width="3" stroke-opacity=".6"');
    case 'rug': { const s = R(x, y, w, H, 8); return main(s) + R(x + 9, y + 9, w - 18, H - 18, 4)('none', 'stroke="#f3e3c3" stroke-width="3" stroke-dasharray="10 5"') + R(x + 18, y + 18, w - 36, H - 36, 3)('none', 'stroke="#f3e3c3" stroke-opacity=".7" stroke-width="1.5"'); }
    case 'partition': { const s = R(x, y, w, H, 3); let out = shadow(main(s)) + light(s); for (let i = x + 20; i < -x - 5; i += 24) out += line(i, y, i, -y, '#00000055', 2); return out; }
    case 'curtain': { let out = shadow(main(R(x, y, w, H, H / 2))); const n = Math.max(3, Math.round(w / 18)); for (let i = 0; i < n; i++) { const s = E(x + (i + .5) * w / n, 0, w / n / 2, H / 2); out += main(s) + ball(s); } return out; }
    case 'bar': { const s = R(x, y, w, H, 14); let out = shadow(main(s)) + light(s) + R(x + 8, y + 8, w - 16, H * .36, 6)('#00000030'); for (let i = x + 26; i < -x - 14; i += 34) out += E(i, y + 8 + H * .18, 5)('#dff1f4', 'stroke="#56707a"'); return out; }
    case 'cashier': return shadow(main(R(x, y, w, H, 8))) + light(R(x, y, w, H, 8)) + R(-18, -12, 36, 22, 3)('#1d2326') + R(-14, -9, 28, 14, 1)('#7fd3c0');
    case 'kitchen': {
      let out = shadow(main(R(x, y, w, H, 6))) + light(R(x, y, w, H, 6));
      for (let i = 0; i < 4; i++) out += E(x + 24 + (i % 2) * 30, y + 22 + Math.floor(i / 2) * 30, 11)('#24282b', 'stroke="#8a9095" stroke-width="2"');
      if (w > 150) out += R(-x - 70, y + 14, 54, Math.max(10, H - 28), 8)('#9aa3a8', 'stroke="#565d61" stroke-width="3"');
      return out;
    }
    case 'stage': return shadow(main(R(x, y, w, H, 10))) + light(R(x, y, w, H, 10)) + R(x + 6, y + 6, w - 12, H - 12, 6)('none', 'stroke="#f6c25b" stroke-width="2" stroke-dasharray="2 10" stroke-linecap="round"');
    case 'stairs': { let out = shadow(main(R(x, y, w, H, 3))); for (let i = x, k = 0; i < -x - 2; i += 16, k++) out += R(i, y, Math.min(16, -x - i), H)(`rgba(0,0,0,${Math.min(.4, k * .05)})`) + line(i, y, i, -y, '#00000070', 1.5); return out; }
    case 'wc': return main(R(x, y, w, H, 6)) + R(x, y, w, H, 6)('none', 'stroke="#55504a" stroke-width="3"') + `<text class="wc-t" y="5">WC</text>`;
    case 'tree': return shadow(E(0, 0, w * .2, H * .2)('#5b4331')) + shadow(`<g transform="scale(${w / 100} ${H / 100})">${crown(14, 19, 33, color)}${crown(5, 13, 16, '#ffffff22')}</g>`);
    case 'pine': {
      const star = r => Array.from({ length: 18 }, (_, i) => { const a = i * Math.PI / 9, k = i % 2 ? r * .66 : r; return `${i ? 'L' : 'M'}${Math.cos(a) * k * w / 2} ${Math.sin(a) * k * H / 2}`; }).join('') + 'Z';
      return shadow([1, .72, .46].map((r, i) => P(star(r))(color) + P(star(r))(`rgba(255,255,255,${i * .09})`)).join('')) + E(0, 0, 3)('#d9e6c8');
    }
    case 'bush': return shadow(`<g transform="scale(${w / 70} ${H / 45})">${[-20, 0, 20].map((cx, i) => E(cx, i === 1 ? -3 : 4, 15)(color) + ball(E(cx, i === 1 ? -3 : 4, 15))).join('')}</g>`);
    case 'plant': {
      const leaves = [0, 51, 103, 154, 206, 257, 309].map(a => `<ellipse cx="0" cy="${-H * .3}" rx="${w * .13}" ry="${H * .24}" transform="rotate(${a})" fill="${color}" stroke="#ffffff40"/>`).join('');
      return shadow(E(0, 0, w * .28, H * .28)('#b5653f')) + leaves + E(0, 0, m * .1)('#24563b');
    }
    case 'flowers': { let out = shadow(R(x, y, w, H, 8)('#8b5a3c')) + R(x + 4, y + 4, w - 8, H - 8, 6)('#3f6b35'); for (let i = 0; i < 14; i++) { const cx = x + 10 + ((i * 37) % Math.max(1, w - 20)), cy = y + 10 + ((i * 17) % Math.max(1, H - 20)); out += E(cx, cy, 5)(i % 3 ? color : '#ffe08a') + E(cx, cy, 1.6)('#7a3b00'); } return out; }
    case 'lamp': return E(0, 0, w * 1.15, H * 1.15)(color, 'opacity=".22" pointer-events="none"') + shadow(E(0, 0, w / 2, H / 2)(color)) + ball(E(0, 0, w / 2, H / 2)) + E(0, 0, w * .13)('#fff8e0');
    case 'fireplace': return shadow(main(R(x, y, w, H, 5))) + light(R(x, y, w, H, 5)) + R(x + w * .2, y + H * .28, w * .6, H * .72, 4)('#1b1410') + P(`M ${-w * .2} ${-y - 4} Q ${-w * .16} 0 ${-w * .07} ${H * .14} Q ${-w * .03} ${-H * .2} ${w * .05} ${H * .05} Q ${w * .14} ${-H * .1} ${w * .2} ${-y - 4} Z`)('#ff8a2a') + P(`M ${-w * .1} ${-y - 4} Q 0 ${-H * .02} ${w * .1} ${-y - 4} Z`)('#ffd45c');
    case 'aquarium': { let out = shadow(R(x, y, w, H, 8)('#2b3438')) + R(x + 4, y + 4, w - 8, H - 8, 6)(color) + light(R(x + 4, y + 4, w - 8, H - 8, 6)); for (let i = 0; i < 5; i++) { const cx = x + 18 + i * (w - 36) / 4, cy = (i % 2 ? -1 : 1) * H * .14; out += E(cx, cy, 8, 4)(i % 2 ? '#ffb13b' : '#ff6b57') + P(`M ${cx - 7} ${cy} l -7 -5 v 10 Z`)(i % 2 ? '#ffb13b' : '#ff6b57'); } return out; }
    case 'fountain': return shadow(main(E(0, 0, w / 2, H / 2))) + light(E(0, 0, w / 2, H / 2)) + E(0, 0, w * .39, H * .39)('#63bcd8') + ball(E(0, 0, w * .39, H * .39)) + [.28, .18].map(k => E(0, 0, w * k, H * k)('none', 'stroke="#fff" stroke-opacity=".7"')).join('') + shadow(main(E(0, 0, w * .09, H * .09))) + E(0, 0, w * .04)('#e8fbff');
    case 'piano': { const d = `M ${x} ${-y} V ${y + 10} q 0 -10 10 -10 H ${-w * .05} C ${w * .2} ${y} ${w * .1} ${H * .05} ${-x - 8} ${H * .1} q 8 2 8 10 V ${-y} Z`; let out = shadow(main(P(d))) + light(P(d)) + R(x + 6, -y - 16, w - 12, 13, 1)('#f7f4ee'); for (let i = x + 12; i < -x - 8; i += 9) out += R(i, -y - 16, 4, 8)('#15171a'); return out; }
    case 'tv': return shadow(R(x, y, w, H, 3)('#15181b')) + R(x + 4, -y - 4, w - 8, 2)('#4aa8ff');
    case 'umbrella': {
      const n = 8, r = i => { const a = i * 2 * Math.PI / n; return `${Math.cos(a) * w / 2} ${Math.sin(a) * H / 2}`; };
      return shadow(Array.from({ length: n }, (_, i) => main(P(`M 0 0 L ${r(i)} L ${r(i + 1)} Z`)) + P(`M 0 0 L ${r(i)} L ${r(i + 1)} Z`)(i % 2 ? '#ffffff55' : '#00000012')).join('')) + E(0, 0, 4)('#4a3b2a');
    }
    case 'text': return R(x, y, w, H)('transparent');
    default: return '';
  }
}

function labelOf(el, state) {
  if (!el.label) return '';
  const cx = el.x + el.w / 2;
  if (el.type === 'text') return h`<text class="free-text" x="${cx}" y="${el.y + el.h / 2 + 6}" style="fill:${el.color || '#1c2420'}">${el.label}</text>`;
  const sub = el.bookable && el.type !== 'room' ? state?.sub || seats(el.seats) : state?.sub || '';
  const wide = Math.max(el.label.length * 8.6, String(sub).length * 6.6) + (el.bookable ? 34 : 18);
  const tall = sub ? 38 : 24;
  const cy = el.type === 'room' ? el.y + 12 + tall / 2 : el.y + el.h / 2;
  return h`<g class="tag ${el.bookable ? 'bk ' + (state?.cls || 'free') : ''}">
    <rect x="${cx - wide / 2}" y="${cy - tall / 2}" width="${wide}" height="${tall}" rx="${tall / 2}"/>
    ${el.bookable ? h`<circle cx="${cx - wide / 2 + 13}" cy="${cy - (sub ? 7 : 0)}" r="4.5"/>` : ''}
    <text class="name" x="${cx + (el.bookable ? 6 : 0)}" y="${cy + (sub ? -2 : 5)}">${el.label}</text>
    ${sub ? h`<text class="sub" x="${cx}" y="${cy + 13}">${sub}</text>` : ''}</g>`;
}

// states: id точки -> { cls: 'free'|'busy'|'soon'|'picked'|'mine', sub }
export function planBody(floor, states = {}) {
  const pt = painter();
  const items = ordered(floor.elements);
  const bg = pt.paint(R(0, 0, floor.w, floor.h, 16), floor.material || 'oak', floor.color || '', 'class="sheet"');
  const body = items.map(el => {
    if (!ELEMENTS[el.type]) return '';
    const st = states[el.id];
    const cls = el.bookable ? `point-el ${st?.cls || 'free'}` : '';
    const a11y = el.bookable ? h`role="button" tabindex="0" aria-label="${el.label}"` : '';
    const ring = el.bookable ? (el.type === 'round'
      ? `<ellipse class="ring" rx="${el.w / 2 + 6}" ry="${el.h / 2 + 6}"/>`
      : `<rect class="ring" x="${-el.w / 2 - 6}" y="${-el.h / 2 - 6}" width="${el.w + 12}" height="${el.h + 12}" rx="${el.type === 'room' ? 12 : 18}"/>`) : '';
    return String(h`<g class="el t-${el.type} ${cls}" data-id="${el.id}" ${a11y} transform="translate(${el.x + el.w / 2} ${el.y + el.h / 2}) rotate(${el.rot || 0})">${raw(shape(el, pt) + ring)}</g>`);
  }).join('');
  return raw(pt.defs() + bg + body + items.map(el => String(labelOf(el, states[el.id]))).join(''));
}

export function planView(floor, states) {
  return h`<div class="plan-scroll"><svg class="plan" viewBox="0 0 ${floor.w} ${floor.h}" style="min-width:${Math.round(floor.w * .55)}px" aria-label="План: ${floor.name}">${planBody(floor, states)}</svg></div>`;
}

// маленькая картинка элемента для палитры конструктора
export function icon(type) {
  const d = ELEMENTS[type], pt = painter();
  const w = d.w, hh = d.h, box = Math.max(w, hh) * 1.15;
  const body = type === 'text' ? '<text class="free-text" y="14">Aa</text>' : shape({ type, w, h: hh }, pt);
  return raw(`<svg viewBox="${-box / 2} ${-box / 2} ${box} ${box}" aria-hidden="true">${pt.defs()}${body}</svg>`);
}

export function onPointClick(container, fn) {
  const pick = e => { const g = e.target.closest?.('.point-el'); if (g) fn(g.dataset.id); };
  container.addEventListener('click', pick);
  container.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(e); } });
}

export const floorTabs = (floors, current) => floors.length > 1
  ? h`<div class="tabs floors">${floors.map(f => h`<button type="button" data-floor="${f.id}" class="${f.id === current ? 'on' : ''}">${f.name}</button>`)}</div>` : '';

export const legend = items => h`<ul class="legend">${items.map(([cls, name]) => h`<li><i class="${cls}"></i>${name}</li>`)}</ul>`;
