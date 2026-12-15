// Конструктор зала: 1) чертёж, 2) точки брони, 3) публикация
import { $, $$, h, render, api, toast, attempt, money, seats, tr } from './core.js';
import { planBody, icon } from './plan.js';
import { ELEMENTS, GROUPS, MATERIALS, COLORS, FLOOR_MATERIALS, BOOKABLE } from './materials.js';

const GRID = 5;
const snap = v => Math.round(v / GRID) * GRID;
const newId = () => Math.random().toString(36).slice(2, 10);

// Инструменты: все элементы каталога плюс выбор и готовые наборы
const TOOLS = {
  select: { name: 'Выбор' },
  set4: { name: 'Стол + 4 стула', set: true },
  setSofa: { name: 'Стол + 2 дивана', set: true },
  ...ELEMENTS
};
const PALETTE = Object.entries(GROUPS).map(([g, name]) => [name, [
  ...(g === 'seat' ? ['set4', 'setSofa'] : []), ...Object.keys(ELEMENTS).filter(k => ELEMENTS[k].group === g)]]);

function makeSet(tool, x, y) {
  const el = (type, dx, dy, w, hh, rot = 0) => ({ id: newId(), type, x: snap(x + dx), y: snap(y + dy), w, h: hh, rot, label: '' });
  if (tool === 'set4') return [el('chair', -35, -80, 35, 35), el('chair', 0, -80, 35, 35), el('chair', -35, 45, 35, 35, 180), el('chair', 0, 45, 35, 35, 180), el('table', -45, -45, 90, 90)];
  return [el('sofa', -85, -100, 170, 55), el('sofa', -85, 45, 170, 55, 180), el('table', -65, -35, 130, 70)];
}

export async function builder(el, venueId) {
  const { venue } = await api('/venues/' + venueId);
  const floors = structuredClone(venue.floors);
  let floorId = floors[0].id, stage = 1, tool = 'select', selected = null;
  let view = null, drag = null, dirty = false, published = false;
  const history = [], future = [];

  const list = await api('/admin/venues');
  published = list.venues.find(v => v.id === venueId)?.published;

  const floor = () => floors.find(f => f.id === floorId);
  const sel = () => floor().elements.find(e => e.id === selected);
  const snapshot = () => JSON.stringify(floors);
  const remember = before => { history.push(before); if (history.length > 80) history.shift(); future.length = 0; dirty = true; };
  const change = fn => { const before = snapshot(); fn(); remember(before); draw(); };
  const restore = (from, to) => {
    if (!from.length) return;
    to.push(snapshot());
    floors.splice(0, floors.length, ...JSON.parse(from.pop()));
    if (!floor()) floorId = floors[0].id;
    dirty = true; view = null; draw();
  };

  render(el, h`<div class="builder">
    <header>
      <a href="#/admin" id="back">К заведениям</a>
      <strong>${venue.name}</strong>
      <div class="tabs stages"><button type="button" data-stage="1">1. Чертёж</button><button type="button" data-stage="2">2. Точки брони</button><button type="button" data-stage="3">3. Публикация</button></div>
      <button type="button" class="btn small alt" id="undo" title="Ctrl+Z">Отменить</button>
      <button type="button" class="btn small alt" id="redo" title="Ctrl+Y">Вернуть</button>
      <button type="button" class="btn small" id="save">Сохранить</button>
    </header>
    <div class="floorbar"></div>
    <aside class="tools" aria-label="Инструменты"></aside>
    <div class="stage"><svg class="plan editor"></svg>
      <div class="zoom"><button type="button" data-zoom="1.25" aria-label="Отдалить">−</button><button type="button" data-zoom="0.8" aria-label="Приблизить">+</button><button type="button" data-zoom="0">Весь зал</button></div>
    </div>
    <aside class="props"></aside>
  </div>`);
  const svg = $('svg', el);

  const fit = () => { const f = floor(); view = { x: -40, y: -40, w: f.w + 80, h: f.h + 80 }; };
  const toWorld = e => new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
  const zoom = (k, at) => {
    const w = Math.min(8000, Math.max(200, view.w * k)); k = w / view.w;
    const cx = at?.x ?? view.x + view.w / 2, cy = at?.y ?? view.y + view.h / 2;
    view = { x: cx - (cx - view.x) * k, y: cy - (cy - view.y) * k, w, h: view.h * k };
    drawCanvas();
  };

  function handles(e) {
    const px = view.w / (svg.clientWidth || 800); // размер маркера не зависит от масштаба
    const s = 11 * px, pts = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
    return h`<g class="selection" transform="translate(${e.x + e.w / 2} ${e.y + e.h / 2}) rotate(${e.rot || 0})">
      <rect class="frame" x="${-e.w / 2}" y="${-e.h / 2}" width="${e.w}" height="${e.h}"/>
      ${pts.map(([hx, hy]) => h`<rect class="handle" data-h="${hx},${hy}" style="cursor:${hx && hy ? (hx === hy ? 'nwse' : 'nesw') + '-resize' : hx ? 'ew-resize' : 'ns-resize'}" x="${hx * e.w / 2 - s / 2}" y="${hy * e.h / 2 - s / 2}" width="${s}" height="${s}" rx="${s / 4}"/>`)}
    </g>`;
  }

  function drawCanvas() {
    const f = floor();
    if (!view) fit();
    svg.setAttribute('viewBox', `${view.x} ${view.y} ${view.w} ${view.h}`);
    const states = stage > 1 ? Object.fromEntries(f.elements.filter(e => e.bookable).map(e => [e.id, { cls: e.id === selected ? 'picked' : 'free' }])) : {};
    const e = sel();
    svg.classList.toggle('points', stage === 2);
    svg.classList.toggle('drawing', stage === 1 && tool !== 'select');
    render(svg, h`
      <defs><pattern id="grid" width="50" height="50" patternUnits="userSpaceOnUse"><path d="M50 0H0V50" class="gridline"/></pattern></defs>
      ${planBody(f, states)}
      <rect class="gridfill" fill="url(#grid)" x="0" y="0" width="${f.w}" height="${f.h}"/>
      ${stage === 1 && e ? handles(e) : ''}`);
  }

  function drawProps() {
    const box = $('.props', el), f = floor(), e = sel();
    const field = (label, key, value, type = 'number') => h`<label>${label}<input type="${type}" data-key="${key}" value="${value}" maxlength="30"></label>`;
    const look = (materials, current, color, title) => h`
      ${materials ? h`<div class="look"><b>${title}: <span>${MATERIALS[current]}</span></b><div class="swatches">${materials.map(m => h`<button type="button" data-mat="${m}" class="${m === current ? 'on' : ''}" title="${MATERIALS[m]}" aria-label="${MATERIALS[m]}" style="background-image:url(/textures/${m}.jpg)"></button>`)}</div></div>` : ''}
      <div class="look"><b>Цвет</b><div class="swatches colors">${COLORS.map(c => h`<button type="button" data-color="${c}" class="${(color || '') === c ? 'on' : ''} ${c ? '' : 'none'}" title="${c || 'Без цвета'}" aria-label="${c || 'Без цвета'}" style="background-color:${c || '#fff'}"></button>`)}
        <label class="custom" title="Свой цвет"><input type="color" data-custom value="${color || '#888888'}" aria-label="Свой цвет">+</label></div></div>`;
    if (stage === 3) {
      const points = floors.flatMap(x => x.elements.filter(p => p.bookable));
      render(box, h`<h3>Публикация</h3>
        <p>Столов для брони: <b>${points.filter(p => p.type !== 'room').length}</b></p>
        <p>Комнат для брони: <b>${points.filter(p => p.type === 'room').length}</b></p>
        <p class="mute">${published ? 'Заведение видно гостям.' : 'Заведение пока скрыто от гостей.'}</p>
        <button type="button" class="btn block" id="publish" ${points.length ? '' : 'disabled'}>${published ? 'Сохранить изменения' : 'Сохранить и опубликовать'}</button>
        ${points.length ? '' : h`<p class="mute">Сначала отметьте хотя бы одну точку брони на шаге 2.</p>`}
        <a class="btn block alt" href="#/v/${venueId}">Посмотреть как гость</a>`);
      $('#publish', box).addEventListener('click', ev => attempt(async () => {
        await save();
        await api('/admin/venues/' + venueId, { method: 'PUT', body: { published: true } });
        published = true; toast('Опубликовано'); drawProps();
      }, ev.target));
      return;
    }
    if (stage === 2) {
      const points = floors.flatMap(x => x.elements.filter(p => p.bookable).map(p => ({ ...p, floor: x })));
      render(box, h`<h3>Точки брони</h3>
        <p class="mute">Нажмите на стол или комнату, чтобы гости могли их бронировать.</p>
        ${e?.bookable ? h`<div class="form">
          ${field('Название для гостей', 'label', e.label, 'text')}
          ${e.type === 'room' ? h`<p class="mute">Для комнаты количество гостей не спрашиваем.</p>` : h`${field('Мест', 'seats', e.seats)}<button type="button" class="btn small alt" id="count">Посчитать по стульям рядом</button>`}
          ${field('Взнос, сом (пусто: как в профиле)', 'deposit', e.deposit ?? '')}
          <button type="button" class="btn small danger" id="unmark">Убрать из брони</button></div>` : ''}
        <ul class="points-list">${points.map(p => h`<li><button type="button" data-point="${p.id}" data-on="${p.floor.id}" class="${p.id === selected ? 'on' : ''}">${p.label}<small>${p.type === 'room' ? 'комната' : seats(p.seats)}, ${p.floor.name}${p.deposit != null ? ', ' + money(p.deposit) : ''}</small></button></li>`)}</ul>`);
    } else if (e) {
      render(box, h`<h3>${NAMES[e.type]}</h3><div class="form">
        ${['room', 'text', 'bar', 'stairs', 'table', 'round', 'stage', 'cashier', 'kitchen'].includes(e.type) ? field('Название', 'label', e.label, 'text') : ''}
        ${look(ELEMENTS[e.type].materials, e.material || ELEMENTS[e.type].materials?.[0], e.color, e.type === 'room' ? 'Пол комнаты' : 'Материал')}
        ${ELEMENTS[e.type].materials || ELEMENTS[e.type].color ? h`<button type="button" class="btn small alt" id="same">Применить ко всем таким</button>` : ''}
        <div class="grid2">${field('Ширина', 'w', e.w)}${field('Длина', 'h', e.h)}${field('X', 'x', e.x)}${field('Y', 'y', e.y)}</div>
        ${field('Поворот, градусы', 'rot', e.rot || 0)}
        <div class="actions"><button type="button" class="btn small alt" id="rotate">Повернуть (R)</button><button type="button" class="btn small alt" id="dup">Копия</button><button type="button" class="btn small danger" id="remove">Удалить</button></div></div>`);
    } else {
      render(box, h`<h3>Этаж</h3><div class="form">
        ${field('Название этажа', 'fname', f.name, 'text')}
        <div class="grid2">${field('Ширина', 'fw', f.w)}${field('Длина', 'fh', f.h)}</div>
        ${look(FLOOR_MATERIALS, f.material || 'oak', f.color, 'Пол')}
        ${floors.length > 1 ? h`<button type="button" class="btn small danger" id="delfloor">Удалить этаж</button>` : ''}</div>
        <p class="mute">Выберите инструмент и нажмите на чертёж. Стену, комнату и стойку можно протянуть мышью. Тяните за квадратики, чтобы изменить размер.</p>`);
    }
    const target = () => sel() || floor();
    $$('[data-mat]', box).forEach(b => b.addEventListener('click', () => change(() => { const t = target(); t.material = b.dataset.mat; t.color = ''; })));
    $$('[data-color]', box).forEach(b => b.addEventListener('click', () => change(() => { target().color = b.dataset.color; })));
    $('[data-custom]', box)?.addEventListener('change', ev => change(() => { target().color = ev.target.value; }));
    $('#same', box)?.addEventListener('click', () => change(() => {
      floor().elements.filter(x => x.type === e.type).forEach(x => {
        for (const k of ['material', 'color']) if (e[k] === undefined) delete x[k]; else x[k] = e[k];
      });
    }));
    $$('[data-key]', box).forEach(i => i.addEventListener('change', () => change(() => {
      const k = i.dataset.key, v = i.value, n = Math.round(Number(v));
      const clamp = (min, max) => Math.min(max, Math.max(min, n || min));
      if (k === 'fname') f.name = v.trim() || f.name;
      else if (k === 'fw') { f.w = clamp(400, 4000); view = null; }
      else if (k === 'fh') { f.h = clamp(300, 4000); view = null; }
      else if (k === 'label') e.label = v.trim() || (e.bookable ? e.label : '');
      else if (k === 'deposit') { if (v === '') delete e.deposit; else e.deposit = Math.max(0, n || 0); }
      else if (k === 'seats') e.seats = clamp(1, 100);
      else if (k === 'rot') e.rot = ((n % 360) + 360) % 360;
      else if (k === 'w' || k === 'h') e[k] = clamp(6, 4000);
      else e[k] = n || 0;
    })));
    $('#rotate', box)?.addEventListener('click', () => change(() => { e.rot = ((e.rot || 0) + 45) % 360; }));
    $('#dup', box)?.addEventListener('click', duplicate);
    $('#remove', box)?.addEventListener('click', remove);
    $('#unmark', box)?.addEventListener('click', () => change(() => { delete e.bookable; delete e.seats; delete e.deposit; }));
    $('#count', box)?.addEventListener('click', () => change(() => { e.seats = countSeats(e) || e.seats; }));
    $('#delfloor', box)?.addEventListener('click', () => {
      if (confirm(tr(`Удалить «${f.name}» со всем, что на нём?`))) change(() => { floors.splice(floors.indexOf(f), 1); floorId = floors[0].id; view = null; });
    });
    $$('[data-point]', box).forEach(b => b.addEventListener('click', () => { floorId = b.dataset.on; selected = b.dataset.point; view = null; draw(); }));
  }

  // Места: стулья и кресла рядом со столом, диван даёт место на каждые 55 единиц длины
  function countSeats(t) {
    const near = e => {
      const c = { x: e.x + e.w / 2, y: e.y + e.h / 2 };
      const dx = Math.max(t.x - c.x, 0, c.x - (t.x + t.w)), dy = Math.max(t.y - c.y, 0, c.y - (t.y + t.h));
      return Math.hypot(dx, dy) <= 65;
    };
    return floor().elements.filter(near).reduce((s, e) => s + (e.type === 'chair' || e.type === 'armchair' ? 1 : e.type === 'sofa' ? Math.max(1, Math.round(Math.max(e.w, e.h) / 55)) : 0), 0);
  }

  function draw() {
    $$('[data-stage]', el).forEach(b => b.classList.toggle('on', Number(b.dataset.stage) === stage));
    $('#undo', el).disabled = !history.length;
    $('#redo', el).disabled = !future.length;
    render($('.floorbar', el), h`<div class="tabs">${floors.map(f => h`<button type="button" data-floor="${f.id}" class="${f.id === floorId ? 'on' : ''}">${f.name}</button>`)}${floors.length < 10 ? h`<button type="button" id="addfloor">+ этаж</button>` : ''}</div>`);
    $$('[data-floor]', el).forEach(b => b.addEventListener('click', () => { floorId = b.dataset.floor; selected = null; view = null; draw(); }));
    $('#addfloor', el)?.addEventListener('click', () => change(() => {
      const f = { id: newId(), name: `${floors.length + 1} этаж`, w: floor().w, h: floor().h, elements: [] };
      floors.push(f); floorId = f.id; selected = null; view = null;
    }));
    const tools = $('.tools', el);
    tools.hidden = stage !== 1;
    if (!tools.firstChild) {
      render(tools, h`<button type="button" data-tool="select" class="wide">Выбор и перемещение</button>
        ${PALETTE.map(([name, keys]) => h`<h4>${name}</h4>${keys.map(k => h`<button type="button" data-tool="${k}">${icon(k === 'set4' ? 'table' : k === 'setSofa' ? 'sofa' : k)}<span>${TOOLS[k].name}</span></button>`)}`)}`);
      $$('[data-tool]', tools).forEach(b => b.addEventListener('click', () => { tool = b.dataset.tool; if (tool !== 'select') selected = null; draw(); }));
    }
    $$('[data-tool]', tools).forEach(b => b.classList.toggle('on', b.dataset.tool === tool));
    drawCanvas();
    drawProps();
  }

  const remove = () => { if (sel()) change(() => { floor().elements = floor().elements.filter(e => e.id !== selected); selected = null; }); };
  const duplicate = () => {
    const e = sel(); if (!e) return;
    change(() => { const copy = { ...e, id: newId(), x: e.x + 30, y: e.y + 30, label: e.bookable ? e.label + ' (копия)' : e.label }; floor().elements.push(copy); selected = copy.id; });
  };

  // ---------- мышь и палец ----------
  svg.addEventListener('pointerdown', ev => {
    if (ev.button > 1) return;
    const p = toWorld(ev);
    svg.setPointerCapture(ev.pointerId);
    const handle = ev.target.closest('[data-h]');
    const hit = ev.target.closest('.el');
    const before = snapshot();
    if (stage === 1 && handle) {
      const [hx, hy] = handle.dataset.h.split(',').map(Number);
      drag = { mode: 'resize', hx, hy, start: { ...sel() }, before };
    } else if (stage === 1 && tool !== 'select' && ev.button === 0) {
      const t = TOOLS[tool];
      if (t.set) {
        change(() => { const items = makeSet(tool, p.x, p.y); floor().elements.push(...items); selected = items.at(-1).id; tool = 'select'; });
      } else {
        const e = { id: newId(), type: tool, x: snap(p.x - t.w / 2), y: snap(p.y - t.h / 2), w: t.w, h: t.h, rot: 0, label: tool === 'room' ? 'Комната' : tool === 'text' ? 'Надпись' : '' };
        floor().elements.push(e); selected = e.id;
        drag = { mode: 'create', origin: p, before, draw: t.draw };
        drawCanvas();
      }
    } else if (hit && ev.button === 0) {
      const e = floor().elements.find(x => x.id === hit.dataset.id);
      if (stage === 2) {
        if (!BOOKABLE.includes(e.type)) return toast('Бронировать можно столы и комнаты', 'err');
        selected = e.id;
        if (!e.bookable) change(() => {
          const n = floors.flatMap(f => f.elements).filter(x => x.bookable).length + 1;
          e.bookable = true;
          e.label ||= (e.type === 'room' ? 'Комната ' : 'Стол ') + n;
          if (e.type !== 'room') e.seats = countSeats(e) || 4;
        }); else draw();
        return;
      }
      if (stage === 1) { selected = e.id; drag = { mode: 'move', origin: p, start: { ...e }, before }; drawCanvas(); }
    } else {
      selected = null;
      drag = { mode: 'pan', client: { x: ev.clientX, y: ev.clientY }, start: { ...view } };
      drawCanvas();
    }
  });

  svg.addEventListener('pointermove', ev => {
    if (!drag) return;
    const p = toWorld(ev), e = sel();
    if (drag.mode === 'pan') {
      const k = drag.start.w / svg.clientWidth;
      const scale = Math.max(k, drag.start.h / svg.clientHeight);
      view = { ...drag.start, x: drag.start.x - (ev.clientX - drag.client.x) * scale, y: drag.start.y - (ev.clientY - drag.client.y) * scale };
    } else if (drag.mode === 'move') {
      e.x = snap(drag.start.x + p.x - drag.origin.x); e.y = snap(drag.start.y + p.y - drag.origin.y);
    } else if (drag.mode === 'create') {
      const dx = p.x - drag.origin.x, dy = p.y - drag.origin.y;
      if (drag.draw && Math.hypot(dx, dy) > 15) {
        if (drag.draw === 'line') { // стена идёт строго по горизонтали или вертикали
          const flat = Math.abs(dx) >= Math.abs(dy), t = ELEMENTS[e.type].h, len = Math.max(t, snap(Math.abs(flat ? dx : dy)));
          e.w = flat ? len : t; e.h = flat ? t : len;
          e.x = snap(flat ? Math.min(drag.origin.x, p.x) : drag.origin.x - t / 2); e.y = snap(flat ? drag.origin.y - t / 2 : Math.min(drag.origin.y, p.y));
        } else {
          e.x = snap(Math.min(drag.origin.x, p.x)); e.y = snap(Math.min(drag.origin.y, p.y));
          e.w = Math.max(30, snap(Math.abs(dx))); e.h = Math.max(30, snap(Math.abs(dy)));
        }
      }
    } else if (drag.mode === 'resize') {
      // тянем за край: противоположный край остаётся на месте, даже у повёрнутых элементов
      const { start: s, hx, hy } = drag;
      const a = (s.rot || 0) * Math.PI / 180, cos = Math.cos(a), sin = Math.sin(a);
      const c = { x: s.x + s.w / 2, y: s.y + s.h / 2 };
      const lx = (p.x - c.x) * cos + (p.y - c.y) * sin, ly = -(p.x - c.x) * sin + (p.y - c.y) * cos;
      const w = hx ? Math.max(10, snap(hx * lx + s.w / 2)) : s.w;
      const hh = hy ? Math.max(10, snap(hy * ly + s.h / 2)) : s.h;
      const ox = hx * (w - s.w) / 2, oy = hy * (hh - s.h) / 2;
      e.w = w; e.h = hh;
      e.x = Math.round(c.x + ox * cos - oy * sin - w / 2); e.y = Math.round(c.y + ox * sin + oy * cos - hh / 2);
    }
    drawCanvas();
  });

  const finish = () => {
    if (!drag) return;
    const d = drag; drag = null;
    if (d.mode !== 'pan' && snapshot() !== d.before) remember(d.before);
    if (d.mode === 'create' && !['wall', 'partition', 'chair', 'tree'].includes(tool)) tool = 'select';
    draw();
  };
  svg.addEventListener('pointerup', finish);
  svg.addEventListener('pointercancel', finish);
  svg.addEventListener('wheel', ev => { ev.preventDefault(); zoom(ev.deltaY > 0 ? 1.12 : 0.89, toWorld(ev)); }, { passive: false });
  $$('[data-zoom]', el).forEach(b => b.addEventListener('click', () => { const k = Number(b.dataset.zoom); if (k) zoom(k); else { fit(); drawCanvas(); } }));

  async function save() {
    const sent = snapshot();
    await api(`/admin/venues/${venueId}/plan`, { method: 'PUT', body: { floors } });
    if (snapshot() === sent) dirty = false;
  }
  $('#save', el).addEventListener('click', ev => attempt(async () => { await save(); toast('План сохранён'); }, ev.target));
  $('#undo', el).addEventListener('click', () => restore(history, future));
  $('#redo', el).addEventListener('click', () => restore(future, history));
  $('#back', el).addEventListener('click', ev => { if (dirty && !confirm(tr('Есть несохранённые изменения. Выйти?'))) ev.preventDefault(); });
  $$('[data-stage]', el).forEach(b => b.addEventListener('click', () => { stage = Number(b.dataset.stage); tool = 'select'; selected = null; draw(); }));

  const keys = ev => {
    if (ev.target.matches('input, select, textarea')) return;
    const mod = ev.ctrlKey || ev.metaKey, k = ev.code;
    if (mod && k === 'KeyZ') { ev.preventDefault(); ev.shiftKey ? restore(future, history) : restore(history, future); }
    else if (mod && k === 'KeyY') { ev.preventDefault(); restore(future, history); }
    else if (mod && k === 'KeyS') { ev.preventDefault(); $('#save', el).click(); }
    else if (k === 'Escape') { tool = 'select'; selected = null; draw(); }
    else if (stage !== 1) return;
    else if (mod && k === 'KeyD') { ev.preventDefault(); duplicate(); }
    else if (k === 'Delete' || k === 'Backspace') { ev.preventDefault(); remove(); }
    else if (k === 'KeyR' && sel()) change(() => { const e = sel(); e.rot = ((e.rot || 0) + 45) % 360; });
    else if (k.startsWith('Arrow') && sel()) {
      ev.preventDefault();
      const step = ev.shiftKey ? 25 : GRID;
      change(() => { const e = sel(); if (k === 'ArrowLeft') e.x -= step; if (k === 'ArrowRight') e.x += step; if (k === 'ArrowUp') e.y -= step; if (k === 'ArrowDown') e.y += step; });
    }
  };
  const unload = ev => { if (dirty) ev.preventDefault(); };
  addEventListener('keydown', keys);
  addEventListener('beforeunload', unload);
  draw();
  return () => { removeEventListener('keydown', keys); removeEventListener('beforeunload', unload); };
}
