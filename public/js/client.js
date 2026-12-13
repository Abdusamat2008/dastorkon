import { $, $$, h, render, api, session, money, img, today, dateTime, badge, modal, toast, attempt, onSubmit, live, plural } from './core.js';
import { planView, floorTabs, legend, onPointClick } from './plan.js';

const avatar = (v, cls = '') => v.avatar
  ? h`<img class="avatar ${cls}" src="${img(v.avatar)}" alt="">`
  : h`<span class="avatar ${cls}" aria-hidden="true">${v.name.slice(0, 1)}</span>`;
const cover = v => v.cover ? h`<div class="cover" style="background-image:url('${img(v.cover)}')"></div>` : h`<div class="cover ornament"></div>`;

export async function home(el) {
  const { venues } = await api('/venues');
  const first = venues.find(v => v.tables);
  const sample = first ? (await api('/venues/' + first.id)).venue : null;
  render(el, h`
    <section class="hero">
      <div>
        <h1>Выберите не кафе, а свой столик</h1>
        <p>Посмотрите зал на плане, найдите место у окна или отдельную комнату и забронируйте на удобное время. Меню и стоп-лист видны заранее.</p>
        <input type="search" id="q" placeholder="Название, кухня или улица" aria-label="Поиск заведения">
      </div>
      ${sample ? h`<a class="hero-plan" href="#/v/${sample.id}/book">${planView(sample.floors[0])}<span>Зал «${sample.name}». Нажмите, чтобы выбрать место</span></a>` : ''}
    </section>
    <section id="list" class="venues"></section>`);
  const list = q => render($('#list', el), (() => {
    const found = venues.filter(v => `${v.name} ${v.kind} ${v.address} ${v.about}`.toLowerCase().includes(q.toLowerCase()));
    if (!found.length) return h`<div class="empty"><h2>${venues.length ? 'Ничего не нашлось' : 'Заведения скоро появятся'}</h2><p>${venues.length ? 'Попробуйте другое слово.' : 'Администратор подключает первые кафе и рестораны.'}</p></div>`;
    return found.map(v => h`<a class="venue" href="#/v/${v.id}">
      ${cover(v)}
      <div class="venue-info">${avatar(v)}<div><h3>${v.name}</h3><p>${v.kind}</p><p class="mute">${v.address}</p></div></div>
      <p class="venue-meta"><b>${v.tables}</b> ${plural(v.tables, 'стол', 'стола', 'столов')} <b>${v.rooms}</b> ${plural(v.rooms, 'комната', 'комнаты', 'комнат')} <span>${v.open} – ${v.close}</span></p>
    </a>`);
  })());
  list('');
  $('#q', el).addEventListener('input', e => list(e.target.value));
}

export async function profile(el, id) {
  const { venue: v } = await api('/venues/' + id);
  render(el, h`
    <article class="profile">
      ${cover(v)}
      <div class="profile-head">
        ${avatar(v, 'xl')}
        <div class="who"><h1>${v.name}</h1><p>${v.kind}</p></div>
        <ul class="stats"><li><b>${v.dishes}</b>${plural(v.dishes, 'блюдо', 'блюда', 'блюд')}</li><li><b>${v.tables}</b>${plural(v.tables, 'стол', 'стола', 'столов')}</li><li><b>${v.rooms}</b>${plural(v.rooms, 'комната', 'комнаты', 'комнат')}</li></ul>
      </div>
      <div class="bio">
        <p class="pre">${v.about}</p>
        <p>${v.address}</p>
        <p>Открыто с ${v.open} до ${v.close}</p>
        <p>${v.phone ? h`<a href="tel:${v.phone.replace(/[^\d+]/g, '')}">${v.phone}</a>` : ''}
           ${v.instagram ? h` <a href="https://instagram.com/${encodeURIComponent(v.instagram.replace(/^@/, ''))}" target="_blank" rel="noopener">@${v.instagram.replace(/^@/, '')}</a>` : ''}</p>
      </div>
      <div class="actions two">
        <a class="btn alt" href="#/v/${v.id}/menu">Смотреть меню</a>
        <a class="btn" href="#/v/${v.id}/book">Забронировать</a>
      </div>
      <div class="posts">${v.posts.map(p => h`<button type="button" data-post="${p.id}"><img src="${img(p.image)}" alt="${p.caption}" loading="lazy"></button>`)}</div>
      ${v.posts.length ? '' : h`<p class="empty">Фото заведения пока нет.</p>`}
    </article>`);
  $$('[data-post]', el).forEach(b => b.addEventListener('click', () => {
    const p = v.posts.find(x => x.id === b.dataset.post);
    modal(v.name, h`<img class="full-img" src="${img(p.image)}" alt=""><p class="pre">${p.caption}</p>`);
  }));
}

const dishTags = d => h`${d.people > 1 ? h`<span class="tag-chip">на ${d.people} чел.</span>` : ''}${d.special ? h`<span class="tag-chip special">спецзаказ</span>` : ''}${d.stopped ? h`<span class="tag-chip stop">стоп-лист</span>` : ''}`;
const dishPhoto = d => d.image ? h`<img src="${img(d.image)}" alt="" loading="lazy">` : h`<span class="nophoto" aria-hidden="true">${d.name.slice(0, 1)}</span>`;

export function dishDetails(d) {
  modal(d.name, h`
    ${d.image ? h`<img class="full-img" src="${img(d.image)}" alt="">` : ''}
    <p class="price">${money(d.price)}</p>
    <p>${d.stopped ? h`<span class="badge bad">Сейчас нет в наличии</span>` : h`<span class="badge ok">Есть в наличии</span>`} ${d.special ? h`<span class="badge warn">Спецзаказ</span>` : ''}</p>
    <dl>
      ${d.composition ? h`<dt>Состав</dt><dd>${d.composition}</dd>` : ''}
      ${d.portion ? h`<dt>Порция</dt><dd>${d.portion}</dd>` : ''}
      <dt>Рассчитано</dt><dd>на ${d.people} чел.</dd>
      ${d.details ? h`<dt>Подробности</dt><dd>${d.details}</dd>` : ''}
    </dl>`);
}

// Список меню. cart = Map(dishId -> qty), если нужен выбор блюд
export function menuList(el, { categories, dishes }, cart, onChange) {
  const sections = categories.map(c => ({ c, list: dishes.filter(d => d.categoryId === c.id) })).filter(s => s.list.length);
  render(el, sections.length ? h`
    <nav class="tabs cats">${sections.map(s => h`<button type="button" data-cat="${s.c.id}">${s.c.name}</button>`)}</nav>
    ${sections.map(s => h`<section id="cat-${s.c.id}"><h2>${s.c.name}</h2><div class="dishes">
      ${s.list.map(d => h`<div class="dish ${d.stopped ? 'stopped' : ''}">
        <button type="button" class="dish-open" data-dish="${d.id}">${dishPhoto(d)}<span><strong>${d.name}</strong><small>${d.composition}</small><em>${money(d.price)}</em> ${dishTags(d)}</span></button>
        ${cart && !d.stopped ? h`<div class="qty">${cart.get(d.id) ? h`<button type="button" data-minus="${d.id}" aria-label="Убрать">−</button><b>${cart.get(d.id)}</b>` : ''}<button type="button" data-plus="${d.id}" aria-label="Добавить ${d.name}">+</button></div>` : ''}
      </div>`)}
    </div></section>`)}`
    : h`<div class="empty"><h2>Меню ещё не заполнено</h2></div>`);
  el.onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.cat) $('#cat-' + b.dataset.cat, el).scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (b.dataset.dish) dishDetails(dishes.find(d => d.id === b.dataset.dish));
    const plus = b.dataset.plus, minus = b.dataset.minus;
    if (plus || minus) {
      const id = plus || minus, n = (cart.get(id) || 0) + (plus ? 1 : -1);
      n > 0 ? cart.set(id, Math.min(n, 50)) : cart.delete(id);
      onChange();
    }
  };
}

export async function menu(el, id) {
  const [{ venue }, data] = await Promise.all([api('/venues/' + id), api(`/venues/${id}/menu`)]);
  render(el, h`<div class="page"><a class="back" href="#/v/${id}">${venue.name}</a><h1>Меню</h1><div id="menu"></div></div>`);
  menuList($('#menu', el), data);
  return live(id, async () => menuList($('#menu', el), await api(`/venues/${id}/menu`)));
}

// Мастер бронирования: место, блюда, время, оплата. Черновик переживает вход в аккаунт
const drafts = new Map();

export async function book(el, id) {
  const [{ venue, paymentsDemo }, data] = await Promise.all([api('/venues/' + id), api(`/venues/${id}/menu`)]);
  const points = venue.floors.flatMap(f => f.elements.filter(e => e.bookable).map(e => ({ ...e, floorId: f.id, floorName: f.name })));
  if (!points.length) { render(el, h`<div class="empty"><h2>Онлайн-бронь здесь пока не открыта</h2><a class="btn" href="#/v/${id}">Назад к заведению</a></div>`); return; }

  if (!drafts.has(id)) drafts.set(id, { step: 0, floor: venue.floors[0].id, point: null, cart: new Map(), date: today(), time: '', guests: 2, comment: '' });
  const d = drafts.get(id);
  let menuData = data, busy = new Set(), alive = true;
  const STEPS = ['Место', 'Блюда', 'Время', 'Оплата'];
  const point = () => points.find(p => p.id === d.point);
  const depositOf = p => p.deposit ?? venue.deposit ?? 0;
  const items = () => [...d.cart].map(([dishId, qty]) => ({ ...menuData.dishes.find(x => x.id === dishId), dishId, qty })).filter(i => i.name);
  const total = () => items().reduce((s, i) => s + i.price * i.qty, 0);

  const bar = (label, disabled) => h`<div class="bar">
    <div>${point() ? h`<strong>${point().label}</strong><small>взнос ${money(depositOf(point()))}${total() ? h`, блюда ${money(total())}` : ''}</small>` : h`<strong>Место не выбрано</strong><small>нажмите на стол или комнату</small>`}</div>
    ${d.step ? h`<button type="button" class="btn alt" id="prev">Назад</button>` : ''}
    <button type="button" class="btn" id="next" ${disabled ? 'disabled' : ''}>${label}</button></div>`;

  const go = step => { d.step = step; draw(); scrollTo(0, 0); };
  const wire = next => { $('#prev', el)?.addEventListener('click', () => go(d.step - 1)); $('#next', el)?.addEventListener('click', e => next(e.target)); };

  async function loadBusy() {
    if (!d.time) return;
    busy = new Set((await api(`/venues/${id}/availability?date=${d.date}&time=${d.time}`)).busy);
  }

  function draw() {
    if (!alive) return;
    render(el, h`<div class="page book">
      <a class="back" href="#/v/${id}">${venue.name}</a>
      <ol class="steps">${STEPS.map((s, i) => h`<li class="${i === d.step ? 'on' : i < d.step ? 'done' : ''}">${s}</li>`)}</ol>
      <div id="step"></div></div>`);
    const box = $('#step', el);
    [drawPlace, drawDishes, drawTime, drawPay][d.step](box);
  }

  function drawPlace(box) {
    const floor = venue.floors.find(f => f.id === d.floor) || venue.floors[0];
    const states = Object.fromEntries(points.map(p => [p.id, { cls: p.id === d.point ? 'picked' : 'free' }]));
    render(box, h`<h1>Где хотите сидеть?</h1>
      ${floorTabs(venue.floors, floor.id)}
      ${planView(floor, states)}
      ${legend([['free', 'Можно бронировать'], ['picked', 'Ваш выбор']])}
      <p class="mute">Занято ли место на ваше время, проверим на шаге «Время».</p>
      ${bar('К блюдам', !d.point)}`);
    $$('[data-floor]', box).forEach(b => b.addEventListener('click', () => { d.floor = b.dataset.floor; draw(); }));
    onPointClick($('svg', box), pid => { d.point = pid; const p = point(); if (p.seats) d.guests = Math.min(d.guests, p.seats); draw(); });
    wire(() => go(1));
  }

  function drawDishes(box) {
    render(box, h`<h1>Что приготовить?</h1><p class="mute">Можно пропустить. За блюда платите в заведении.</p><div id="menu"></div><div id="bar"></div>`);
    const refresh = () => {
      menuList($('#menu', box), menuData, d.cart, refresh);
      render($('#bar', box), bar(d.cart.size ? 'К выбору времени' : 'Пропустить', false));
      wire(() => go(2));
    };
    refresh();
  }

  function drawTime(box) {
    const p = point(), room = p.type === 'room';
    const toMin = s => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
    const open = toMin(venue.open), end = toMin(venue.close) <= open ? toMin(venue.close) + 1440 : toMin(venue.close);
    const slots = [];
    for (let m = open; m < end; m += 30) slots.push(`${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
    slots.sort();
    const taken = d.time && busy.has(d.point);
    render(box, h`<h1>Когда придёте?</h1>
      <div class="form grid2">
        <label>Дата<input type="date" id="date" min="${today()}" max="${today(59)}" value="${d.date}"></label>
        <label>Время<select id="time"><option value="">Выберите</option>${slots.map(s => h`<option ${s === d.time ? 'selected' : ''}>${s}</option>`)}</select></label>
        ${room ? '' : h`<label>Сколько гостей<input type="number" id="guests" min="1" max="${p.seats}" value="${d.guests}"></label>`}
        <label class="wide">Пожелания<input id="comment" maxlength="300" value="${d.comment}" placeholder="Например, детский стульчик"></label>
      </div>
      <p>Место держим ${venue.slotHours} ч.</p>
      ${d.time ? h`<p class="availability ${taken ? 'bad' : 'ok'}">${taken ? `${p.label} занят на это время. Выберите другое время или место.` : `${p.label} свободен.`}</p>` : ''}
      ${bar('К оплате', !d.time || taken)}`);
    const check = () => attempt(async () => { await loadBusy(); draw(); }).then(ok => { if (!ok) { d.time = ''; draw(); } });
    $('#date', box).addEventListener('change', e => { d.date = e.target.value || today(); check(); });
    $('#time', box).addEventListener('change', e => { d.time = e.target.value; d.time ? check() : draw(); });
    $('#guests', box)?.addEventListener('input', e => { d.guests = e.target.value; });
    $('#comment', box).addEventListener('input', e => { d.comment = e.target.value; });
    wire(() => {
      if (!room && !(d.guests >= 1 && d.guests <= p.seats)) return toast(`Гостей должно быть от 1 до ${p.seats}`, 'err');
      go(3);
    });
  }

  function drawPay(box) {
    const p = point(), deposit = depositOf(p);
    render(box, h`<h1>Проверьте бронь</h1>
      <div class="receipt">
        <p><span>Место</span><b>${p.label}, ${p.floorName}</b></p>
        <p><span>Когда</span><b>${d.date.split('-').reverse().join('.')} в ${d.time}</b></p>
        ${p.type === 'room' ? '' : h`<p><span>Гостей</span><b>${d.guests}</b></p>`}
        ${items().map(i => h`<p class="line"><span>${i.name} × ${i.qty}</span><b>${money(i.price * i.qty)}</b></p>`)}
        <p class="sum"><span>Блюда и напитки, оплата в заведении</span><b>${money(total())}</b></p>
        <p class="due"><span>Взнос за бронь, оплата сейчас</span><b>${money(deposit)}</b></p>
      </div>
      ${session.user && session.user.role !== 'client' ? h`<p class="availability bad">Вы вошли как сотрудник. Для брони нужен аккаунт гостя.</p>` : ''}
      ${bar(!session.user ? 'Войти и забронировать' : deposit ? 'Согласен, к оплате' : 'Забронировать', session.user && session.user.role !== 'client')}`);
    wire(async button => {
      if (!session.user) { session.next = location.hash; location.hash = '#/login/register'; return; }
      await attempt(async () => {
        const { booking } = await api(`/venues/${id}/bookings`, { method: 'POST', body: { pointId: d.point, date: d.date, time: d.time, guests: d.guests, comment: d.comment, items: items().map(i => ({ dishId: i.dishId, qty: i.qty })) } });
        drafts.delete(id);
        if (booking.status === 'awaiting_payment') payDialog({ ...booking, venueName: venue.name, paymentQr: venue.paymentQr, paymentNote: venue.paymentNote }, paymentsDemo, () => { location.hash = '#/bookings'; });
        else { toast('Бронь подтверждена'); location.hash = '#/bookings'; }
      }, button);
    });
  }

  draw();
  const stop = live(id, () => attempt(async () => {
    menuData = await api(`/venues/${id}/menu`);
    for (const dishId of d.cart.keys()) if (menuData.dishes.find(x => x.id === dishId)?.stopped !== false) { d.cart.delete(dishId); toast('Блюдо из заказа попало в стоп-лист, мы его убрали', 'err'); }
    if (d.step >= 2) await loadBusy();
    if (d.step !== 0 && !document.activeElement?.matches('input, select')) draw();
  }));
  return () => { alive = false; stop(); };
}

function payDialog(b, demo, done) {
  const canPay = b.paymentQr || demo;
  const dlg = modal('Взнос за бронь', h`
    <p class="price">${money(b.deposit)}</p>
    ${b.paymentQr ? h`<img class="qr" src="${img(b.paymentQr)}" alt="QR для оплаты"><p>Отсканируйте QR в банковском приложении и переведите взнос. В комментарии укажите код <b>${b.code}</b>.</p><p>${b.paymentNote}</p>`
      : demo ? h`<p class="availability">Тестовый режим: деньги не списываются.</p>` : h`<p>Заведение ещё не настроило приём оплаты. Позвоните им.</p>`}
    <p class="mute">Место держим за вами 15 минут.</p>
    ${canPay ? h`<button type="button" class="btn block" id="paid">${b.paymentQr ? 'Я перевёл взнос' : 'Оплатить в тестовом режиме'}</button>` : ''}`);
  dlg.addEventListener('close', done);
  $('#paid', dlg)?.addEventListener('click', e => attempt(async () => {
    await api(`/bookings/${b.id}/pay`, { method: 'POST' });
    toast(b.paymentQr ? 'Отправили заведению на проверку' : 'Бронь подтверждена');
    dlg.close();
  }, e.target));
}

export async function bookings(el) {
  let data;
  const load = async () => {
    data = await api('/bookings');
    render(el, h`<div class="page"><h1>Мои брони</h1>
      ${data.bookings.length ? data.bookings.map(b => h`<article class="card booking">
        <header><h3><a href="#/v/${b.venueId}">${b.venueName}</a></h3>${badge(b.status)}</header>
        <p><b>${b.pointLabel}</b>, ${dateTime(b.start)}${b.guests ? h`, гостей: ${b.guests}` : ''}</p>
        <p class="mute">Код ${b.code}. Взнос ${money(b.deposit)}. Блюда в заведении: ${money(b.total)}</p>
        ${b.items.length ? h`<p>${b.items.map(i => `${i.name} × ${i.qty}`).join(', ')}</p>` : ''}
        <div class="actions">
          ${b.status === 'awaiting_payment' ? h`<button type="button" class="btn small" data-pay="${b.id}">Оплатить взнос</button>` : ''}
          ${['awaiting_payment', 'review', 'confirmed'].includes(b.status) ? h`<button type="button" class="btn small alt" data-cancel="${b.id}">Отменить бронь</button>` : ''}
        </div></article>`) : h`<div class="empty"><h2>Броней пока нет</h2><a class="btn" href="#/">Выбрать заведение</a></div>`}
    </div>`);
    $$('[data-pay]', el).forEach(x => x.addEventListener('click', () => payDialog(data.bookings.find(b => b.id === x.dataset.pay), data.paymentsDemo, () => attempt(load))));
    $$('[data-cancel]', el).forEach(x => x.addEventListener('click', () => {
      if (confirm('Отменить бронь? Возврат взноса уточняйте в заведении.')) attempt(async () => { await api(`/bookings/${x.dataset.cancel}/cancel`, { method: 'POST' }); toast('Бронь отменена'); await load(); }, x);
    }));
  };
  await load();
}

export async function login(el, mode) {
  const reg = mode === 'register';
  render(el, h`<div class="auth card">
    <h1>${reg ? 'Создать аккаунт' : 'Войти'}</h1>
    <form class="form">
      ${reg ? h`<label>Имя<input name="name" required autocomplete="name"></label>
        <label>Телефон<input name="phone" type="tel" required placeholder="+996 700 123 456" autocomplete="tel"></label>`
        : h`<label>Телефон или логин<input name="login" required autocomplete="username"></label>`}
      <label>Пароль<input name="password" type="password" required minlength="6" autocomplete="${reg ? 'new-password' : 'current-password'}"></label>
      <button class="btn block">${reg ? 'Создать аккаунт' : 'Войти'}</button>
    </form>
    <p>${reg ? h`Уже есть аккаунт? <a href="#/login">Войти</a>` : h`Впервые здесь? <a href="#/login/register">Создать аккаунт</a>`}</p>
  </div>`);
  onSubmit($('form', el), async data => {
    const res = await api(reg ? '/auth/register' : '/auth/login', { method: 'POST', body: data });
    session.token = res.token; session.user = res.user;
    const home = { admin: '#/admin', manager: '#/manager', terminal: '#/terminal' }[res.user.role];
    const next = session.next; session.next = null;
    location.hash = home || next || '#/';
  });
}
