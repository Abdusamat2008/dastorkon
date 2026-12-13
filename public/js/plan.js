// Отрисовка плана зала в SVG: общая для конструктора, клиента и моноблока
import { h, raw, seats } from './core.js';

const LAYER = { room: 0, stairs: 1, wall: 2, window: 3, door: 4, sofa: 5, armchair: 5, chair: 5, bar: 5, plant: 5, wc: 5, table: 6, round: 6, text: 7 };
export const NAMES = { wall: 'Стена', window: 'Окно', door: 'Дверь', table: 'Стол', round: 'Круглый стол', chair: 'Стул', sofa: 'Диван', armchair: 'Кресло', room: 'Комната', bar: 'Барная стойка', stairs: 'Лестница', plant: 'Растение', wc: 'Санузел', text: 'Надпись' };

function shape(e) {
  const { w, h: hh } = e, x = -w / 2, y = -hh / 2;
  const rect = (cls, rx = 0, X = x, Y = y, W = w, H = hh) => `<rect class="${cls}" x="${X}" y="${Y}" width="${W}" height="${H}" rx="${rx}"/>`;
  switch (e.type) {
    case 'wall': return rect('wall', 2);
    case 'window': return rect('window') + `<line class="glass" x1="${x}" y1="0" x2="${-x}" y2="0"/>`;
    case 'door': return `<path class="swing" d="M ${x} ${-y} A ${w} ${Math.min(w, hh * 2.6)} 0 0 1 ${-x} ${y}"/>` + rect('door', 3, x, -y - Math.min(10, hh), w, Math.min(10, hh));
    case 'table': return rect('table', Math.min(14, w / 6, hh / 6));
    case 'round': return `<ellipse class="table" rx="${w / 2}" ry="${hh / 2}"/>`;
    case 'chair': return rect('seat', Math.min(w, hh) / 3) + rect('back', 3, x, y, w, Math.max(5, hh * .22));
    case 'armchair': return rect('back', Math.min(w, hh) / 3) + rect('seat', Math.min(w, hh) / 5, x + w * .17, y + hh * .26, w * .66, hh * .68);
    case 'sofa': {
      // подушки идут вдоль длинной стороны, их число растёт при растягивании
      const flat = w >= hh, len = flat ? w : hh, count = Math.max(1, Math.round((len - 12) / 55));
      const step = (len - 12) / count;
      let out = rect('back', 14);
      for (let i = 0; i < count; i++) out += flat
        ? rect('seat', 8, x + 6 + i * step + 1.5, y + hh * .3, step - 3, hh * .7 - 6)
        : rect('seat', 8, x + w * .3, y + 6 + i * step + 1.5, w * .7 - 6, step - 3);
      return out;
    }
    case 'room': return rect('room', 10);
    case 'bar': return rect('bar', 12);
    case 'stairs': {
      let out = rect('stairs', 4);
      for (let i = x + 14; i < -x; i += 14) out += `<line class="step" x1="${i}" y1="${y}" x2="${i}" y2="${-y}"/>`;
      return out;
    }
    case 'plant': { const r = Math.min(w, hh) / 2; return [0, 72, 144, 216, 288].map(a => `<circle class="leaf" cx="${Math.cos(a * Math.PI / 180) * r * .42}" cy="${Math.sin(a * Math.PI / 180) * r * .42}" r="${r * .55}"/>`).join(''); }
    case 'wc': return rect('wc', 8) + `<text class="tag" y="5">WC</text>`;
    case 'text': return rect('hit');
    default: return '';
  }
}

function labelOf(e, state) {
  if (!e.label) return '';
  // подпись не поворачивается вместе с элементом, чтобы читалась
  const cls = e.type === 'room' ? 'roomname' : e.type === 'text' ? 'free-text' : e.bookable ? 'point' : 'tag';
  const cx = e.x + e.w / 2, cy = e.type === 'room' ? e.y + 24 : e.y + e.h / 2;
  const sub = e.bookable && e.type !== 'room' ? h`<text class="sub" x="${cx}" y="${cy + 17}">${state?.sub || seats(e.seats)}</text>` : state?.sub ? h`<text class="sub" x="${cx}" y="${cy + 17}">${state.sub}</text>` : '';
  return h`<g class="label ${state?.cls || ''}"><text class="${cls}" x="${cx}" y="${cy + (sub ? 0 : 5)}">${e.label}</text>${sub}</g>`;
}

export const ordered = els => [...els].sort((a, b) => LAYER[a.type] - LAYER[b.type]);

// states: id точки -> { cls: 'free'|'busy'|'soon'|'picked'|'mine', sub }
export function planBody(floor, states = {}) {
  const items = ordered(floor.elements);
  return raw(items.map(e => {
    const st = states[e.id];
    const point = e.bookable ? `point-el ${st?.cls || 'free'}` : '';
    const a11y = e.bookable ? h`role="button" tabindex="0" aria-label="${e.label}"` : '';
    return String(h`<g class="el t-${e.type} ${point}" data-id="${e.id}" ${a11y} transform="translate(${e.x + e.w / 2} ${e.y + e.h / 2}) rotate(${e.rot || 0})">${raw(shape(e))}</g>`);
  }).join('') + items.map(e => String(labelOf(e, states[e.id]))).join(''));
}

export function planView(floor, states) {
  return h`<div class="plan-scroll"><svg class="plan" viewBox="0 0 ${floor.w} ${floor.h}" style="min-width:${Math.round(floor.w * .55)}px" aria-label="План: ${floor.name}">${planBody(floor, states)}</svg></div>`;
}

export function onPointClick(container, fn) {
  const pick = e => { const g = e.target.closest?.('.point-el'); if (g) fn(g.dataset.id); };
  container.addEventListener('click', pick);
  container.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(e); } });
}

export const floorTabs = (floors, current) => floors.length > 1
  ? h`<div class="tabs floors">${floors.map(f => h`<button type="button" data-floor="${f.id}" class="${f.id === current ? 'on' : ''}">${f.name}</button>`)}</div>` : '';

export const legend = items => h`<ul class="legend">${items.map(([cls, name]) => h`<li><i class="${cls}"></i>${name}</li>`)}</ul>`;
