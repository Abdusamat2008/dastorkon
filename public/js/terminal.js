// Моноблок: общий экран зала, вход официанта по PIN
import { $, $$, h, render, api, modal, toast, attempt, money, time, live, logout, tr } from './core.js';
import { planView, floorTabs, legend, onPointClick } from './plan.js';
import { dishDetails } from './client.js';

const IDLE = 90_000; // без касаний экран снова просит PIN

export async function terminal(el) {
  let state = await api('/terminal/state');
  let waiter = null, token = null, floorId = state.venue.floors[0]?.id, view = 'hall', orderId = null, pin = '';
  let lastTouch = Date.now(), alive = true;
  const w = (path, body) => api(path, { method: 'POST', body, headers: { 'X-Waiter': token || '' } });
  const points = () => state.venue.floors.flatMap(f => f.elements.filter(e => e.bookable).map(e => ({ ...e, floorId: f.id, floorName: f.name })));

  const lock = () => { waiter = null; token = null; orderId = null; view = 'hall'; pin = ''; document.querySelectorAll('dialog').forEach(d => d.close()); draw(); };
  const act = (fn, button) => attempt(async () => {
    try { await fn(); } catch (e) { if (e.status === 428) lock(); throw e; }
    await refresh();
  }, button);
  async function refresh() { state = await api('/terminal/state'); draw(); }

  function draw() {
    if (!alive) return;
    render(el, h`<div class="terminal">
      <header>
        <strong>${state.venue.name}</strong>
        <div class="tabs"><button type="button" data-view="hall" class="${view !== 'menu' ? 'on' : ''}">Зал</button><button type="button" data-view="menu" class="${view === 'menu' ? 'on' : ''}">Меню и стоп-лист</button></div>
        ${waiter ? h`<span>${waiter.name}</span><button type="button" class="btn small alt" id="lock">Заблокировать</button><button type="button" class="btn small danger" id="end">Закончить смену</button>`
          : h`<button type="button" class="btn small" id="signin">Ввести PIN</button><button type="button" class="link" id="exit">Выйти с моноблока</button>`}
      </header>
      <div id="screen"></div></div>`);
    $$('[data-view]', el).forEach(b => b.addEventListener('click', () => { view = b.dataset.view; orderId = null; draw(); }));
    $('#lock', el)?.addEventListener('click', lock);
    $('#signin', el)?.addEventListener('click', pinPad);
    $('#exit', el)?.addEventListener('click', () => { if (confirm(tr('Выйти из аккаунта моноблока? Понадобится пароль заведения'))) logout(); });
    $('#end', el)?.addEventListener('click', e => { if (confirm(tr('Закончить смену?'))) act(async () => { await w('/terminal/end-shift'); toast('Смена закончена'); lock(); }, e.target); });
    const box = $('#screen', el);
    if (view === 'menu') drawMenu(box); else if (orderId) drawOrder(box); else drawHall(box);
  }

  function drawHall(box) {
    const floor = state.venue.floors.find(f => f.id === floorId) || state.venue.floors[0];
    const soon = Date.now() + 2 * 3600e3;
    const states = Object.fromEntries(points().map(p => {
      const order = state.orders.find(o => o.pointId === p.id);
      if (order) return [p.id, { cls: order.waiterId === waiter?.id ? 'mine' : 'busy', sub: order.waiterName }];
      const b = state.bookings.find(b => b.pointId === p.id && b.status !== 'seated' && b.start < soon);
      if (b) return [p.id, { cls: 'soon', sub: 'бронь ' + time(b.start) }];
      return [p.id, { cls: 'free', sub: 'свободно' }];
    }));
    render(box, h`<div class="hall">
      <div>
        ${floorTabs(state.venue.floors, floor.id)}
        ${planView(floor, states)}
        ${legend([['free', 'Свободно'], ['soon', 'Скоро бронь'], ['mine', 'Мои столы'], ['busy', 'Обслуживает другой']])}
      </div>
      <aside>
        <h3>Сейчас обслуживаются</h3>
        ${state.orders.length ? state.orders.map(o => h`<button type="button" class="ticket ${o.waiterId === waiter?.id ? 'mine' : ''}" data-order="${o.id}"><b>${o.pointLabel}</b><span>${points().find(p => p.id === o.pointId)?.floorName}, ${o.waiterName}</span><em>${money(o.total)}</em></button>`) : h`<p class="mute">Все столы свободны.</p>`}
        <h3>Ближайшие брони</h3>
        ${state.bookings.filter(b => b.status !== 'seated').map(b => h`<div class="ticket"><b>${time(b.start)}, ${b.pointLabel}</b><span>${b.name}${b.guests ? `, гостей: ${b.guests}` : ''}</span><em>${b.status === 'review' ? 'взнос не проверен' : ''}</em></div>`)}
        <h3>На смене</h3><p>${state.onShift.map(s => s.name).join(', ') || 'никого'}</p>
      </aside></div>`);
    $$('[data-floor]', box).forEach(b => b.addEventListener('click', () => { floorId = b.dataset.floor; draw(); }));
    $$('[data-order]', box).forEach(b => b.addEventListener('click', () => { orderId = b.dataset.order; draw(); }));
    onPointClick($('svg', box), tap);
  }

  function tap(pointId) {
    const order = state.orders.find(o => o.pointId === pointId);
    if (order) { orderId = order.id; return draw(); }
    if (!waiter) return pinPad();
    const p = points().find(x => x.id === pointId);
    const list = state.bookings.filter(b => b.pointId === pointId && b.status === 'confirmed');
    const d = modal(`${p.label}, ${p.floorName}`, h`
      ${list.map(b => h`<div class="card"><p><b>Бронь на ${time(b.start)}</b>: ${b.name}, код ${b.code}</p><p class="mute">${b.items.map(i => `${i.name} × ${i.qty}`).join(', ')}</p><button type="button" class="btn small" data-b="${b.id}">Гости по брони пришли</button></div>`)}
      <button type="button" class="btn block ${list.length ? 'alt' : ''}" id="open">Посадить гостей без брони</button>`);
    const open = (bookingId, button) => act(async () => { const { order } = await w('/terminal/orders', { pointId, bookingId }); orderId = order.id; d.close(); }, button);
    $('#open', d).addEventListener('click', e => open(undefined, e.target));
    $$('[data-b]', d).forEach(b => b.addEventListener('click', () => open(b.dataset.b, b)));
  }

  function drawOrder(box) {
    const o = state.orders.find(x => x.id === orderId);
    if (!o) { orderId = null; return drawHall(box); }
    const mine = waiter?.id === o.waiterId;
    render(box, h`<div class="order">
      <div>
        <button type="button" class="link" id="back">Назад к залу</button>
        <h2>${o.pointLabel}</h2><p>Обслуживает ${o.waiterName}, открыт в ${time(o.openedAt)}</p>
        ${mine ? state.categories.map(c => {
          const list = state.dishes.filter(d => d.categoryId === c.id);
          return list.length ? h`<h3>${c.name}</h3><div class="tiles">${list.map(d => h`<button type="button" data-add="${d.id}" class="${d.stopped ? 'stopped' : ''}" ${d.stopped ? 'disabled' : ''}><span>${d.name}</span><b>${d.stopped ? 'стоп' : money(d.price)}</b></button>`)}</div>` : '';
        }) : h`<p class="availability">Изменять счёт может только ${o.waiterName}. Если это вы, введите свой PIN.</p>`}
      </div>
      <aside class="card">
        <h3>Счёт</h3>
        ${o.items.map(i => h`<div class="line"><span>${i.name}</span>${mine ? h`<div class="qty"><button type="button" data-less="${i.dishId}" aria-label="Убрать">−</button><b>${i.qty}</b></div>` : h`<b>× ${i.qty}</b>`}<em>${money(i.price * i.qty)}</em></div>`)}
        ${o.items.length ? '' : h`<p class="mute">Пока пусто.</p>`}
        <p class="total"><span>Итого</span><b>${money(o.total)}</b></p>
        ${mine ? h`<p class="mute">Закрыть счёт и принять оплату:</p><div class="actions">${[['cash', 'Наличными'], ['card', 'Картой'], ['qr', 'По QR']].map(([k, n]) => h`<button type="button" class="btn small" data-close-pay="${k}">${n}</button>`)}</div>` : ''}
      </aside></div>`);
    $('#back', box).addEventListener('click', () => { orderId = null; draw(); });
    const item = (dishId, delta, b) => act(() => w(`/terminal/orders/${o.id}/items`, { dishId, delta }), b);
    $$('[data-add]', box).forEach(b => b.addEventListener('click', () => item(b.dataset.add, 1, b)));
    $$('[data-less]', box).forEach(b => b.addEventListener('click', () => item(b.dataset.less, -1, b)));
    $$('[data-close-pay]', box).forEach(b => b.addEventListener('click', () => {
      if (confirm(tr(`Закрыть счёт на ${money(o.total)}?`))) act(async () => { await w(`/terminal/orders/${o.id}/close`, { payMethod: b.dataset.closePay }); orderId = null; toast('Счёт закрыт'); }, b);
    }));
  }

  function drawMenu(box) {
    render(box, h`<div class="page">${state.categories.map(c => h`<h2>${c.name}</h2><div class="rows">${state.dishes.filter(d => d.categoryId === c.id).map(d => h`<button type="button" class="row ${d.stopped ? 'stopped' : ''}" data-dish="${d.id}"><span class="grow"><b>${d.name}</b><small>${d.composition}</small></span><span class="badge ${d.stopped ? 'bad' : 'ok'}">${d.stopped ? 'Стоп-лист' : 'Есть'}</span><b>${money(d.price)}</b></button>`)}</div>`)}</div>`);
    $$('[data-dish]', box).forEach(b => b.addEventListener('click', () => dishDetails(state.dishes.find(d => d.id === b.dataset.dish))));
  }

  function pinPad() {
    pin = '';
    const d = modal('Введите свой PIN', h`<div class="pin"><output aria-live="polite">○ ○ ○ ○</output><div class="keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => h`<button type="button" data-n="${n}">${n}</button>`)}<span></span><button type="button" data-n="0">0</button><button type="button" data-n="del" aria-label="Стереть">⌫</button></div></div>`);
    let busy = false;
    const press = async n => {
      if (busy) return;
      pin = n === 'del' ? pin.slice(0, -1) : (pin + n).slice(0, 4);
      $('output', d).textContent = [0, 1, 2, 3].map(i => i < pin.length ? '●' : '○').join(' ');
      if (pin.length < 4) return;
      busy = true;
      const ok = await attempt(async () => {
        const res = await api('/terminal/pin', { method: 'POST', body: { pin } });
        token = res.token; waiter = res.waiter; lastTouch = Date.now();
        toast(res.started ? `${waiter.name}, смена началась` : `${waiter.name}, вы вошли`);
        d.close(); await refresh();
      });
      busy = false; pin = '';
      if (!ok) $('output', d).textContent = '○ ○ ○ ○';
    };
    $$('[data-n]', d).forEach(b => b.addEventListener('click', () => press(b.dataset.n)));
    d.addEventListener('keydown', e => { if (/^\d$/.test(e.key)) press(e.key); if (e.key === 'Backspace') press('del'); });
  }

  const touched = () => { lastTouch = Date.now(); };
  addEventListener('pointerdown', touched);
  const timer = setInterval(() => {
    if (waiter && Date.now() - lastTouch > IDLE) lock();
  }, 5000);
  const clock = setInterval(() => attempt(refresh), 60_000);
  const stop = live(state.venue.id, () => attempt(refresh));
  draw();
  return () => { alive = false; stop(); clearInterval(timer); clearInterval(clock); removeEventListener('pointerdown', touched); };
}
