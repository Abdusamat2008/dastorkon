import { $, $$, h, render, api, session, money, img, today, dateTime, badge, modal, toast, attempt, onSubmit, live, plural, tr } from './core.js';
import { planView, floorTabs, legend, onPointClick } from './plan.js';

const avatar = (v, cls = '') => v.avatar
  ? h`<img class="avatar ${cls}" src="${img(v.avatar)}" alt="">`
  : h`<span class="avatar ${cls}" aria-hidden="true">${v.name.slice(0, 1)}</span>`;
const cover = v => v.cover ? h`<div class="cover" style="background-image:url('${img(v.cover)}')"></div>` : h`<div class="cover plain"></div>`;

const STEPS_BUSINESS = [
  ['Оставьте заявку или позвоните', 'Напишите название заведения и номер. Мы перезвоним и договоримся о встрече.'],
  ['Оператор приезжает к вам', 'Осматривает зал, считает столы и комнаты, фиксирует, где что стоит.'],
  ['Рисуем ваш зал в платформе', 'Стены, окна, мебель, материалы и цвета: гости увидят зал таким, какой он есть.'],
  ['Заполняете меню и команду', 'Получаете доступ: фото и цены блюд, стоп-лист, официанты с PIN-кодами, учёт денег.'],
  ['Принимаете брони', 'Публикуем заведение. Гости выбирают столик, вносят взнос, а вы видите всё в панели.']
];

export async function home(el, section) {
  const [{ venues }, config] = await Promise.all([api('/venues'), api('/config')]);
  const first = [...venues].reverse().find(v => v.demo && v.tables) && (venues.find(v => v.name === 'Ала-Тоо') || venues.find(v => v.tables));
  const sample = first || venues.find(v => v.tables) ? (await api('/venues/' + (first || venues.find(v => v.tables)).id)).venue : null;
  const kinds = [...new Set(venues.map(v => v.kind))];
  render(el, h`
    <section class="hero">
      <div class="hero-text">
        <h1>Ваш любимый столик ждёт именно вас</h1>
        <p>Дасторкон — это онлайн-бронь столиков и отдельных комнат в кафе и ресторанах. Вы видите настоящий план зала, выбираете место, заранее смотрите меню и стоп-лист.</p>
        <div class="hero-actions">
          <button type="button" class="btn big" data-go="places">Выбрать заведение</button>
          <button type="button" class="btn big alt" data-go="business">Подключить свой бизнес</button>
        </div>
      </div>
      ${sample ? h`<div class="stage3d">
        <a class="tilt" href="#/v/${sample.id}/book" aria-label="Открыть план зала">${planView(sample.floors[0])}</a>
        <div class="float one"><i></i><div><b>Бронь подтверждена</b><small>Сегодня, 19:00</small></div></div>
        <div class="float two"><i class="warm"></i><div><b>Меню открыто</b><small>Стоп-лист виден сразу</small></div></div>
      </div>` : ''}
    </section>

    <section class="how reveal">
      <h2>Как это работает</h2>
      <ol>
        <li><span>1</span><h3>Откройте план зала</h3><p>Свободные столы и комнаты видны прямо на схеме: у окна, у камина или на террасе.</p></li>
        <li><span>2</span><h3>Выберите блюда и время</h3><p>Меню с фото, составом и ценами. Того, что закончилось, заказать не получится.</p></li>
        <li><span>3</span><h3>Внесите взнос и приходите</h3><p>Онлайн платите только взнос за бронь. За блюда рассчитываетесь в заведении.</p></li>
      </ol>
    </section>

    <section class="places" id="places">
      <div class="section-head"><h2>Заведения</h2><input type="search" id="q" placeholder="Название, кухня или улица" aria-label="Поиск заведения"></div>
      <div class="chips" role="group" aria-label="Тип заведения"><button type="button" data-kind="" class="on">Все</button>${kinds.map(k => h`<button type="button" data-kind="${k}">${k}</button>`)}</div>
      <div id="list" class="venues"></div>
    </section>

    <section class="business" id="business">
      <div class="biz-intro reveal">
        <h2>Владельцам кафе и ресторанов: больше гостей без лишних звонков</h2>
        <p>Гости сами выбирают место и заранее видят меню. У вас меньше путаницы с бронями, взнос снижает число неявок, а выручка и смены собраны в одной панели.</p>
      </div>
      <ol class="timeline">${STEPS_BUSINESS.map(([t, d], i) => h`<li class="reveal"><span>${i + 1}</span><div><h3>${t}</h3><p>${d}</p></div></li>`)}</ol>
      <div class="lead reveal">
        <h3>Заявка на подключение</h3>
        <form class="form" id="lead">
          <div class="grid2"><label>Ваше имя<input name="name" required maxlength="60" autocomplete="name"></label>
          <label>Название заведения<input name="business" required maxlength="80"></label></div>
          <label>Телефон<input name="phone" type="tel" required placeholder="+996 700 123 456" autocomplete="tel"></label>
          <label>Комментарий<textarea name="comment" rows="2" maxlength="300" placeholder="Район, сколько столов, удобное время для звонка"></textarea></label>
          <button class="btn big">Отправить заявку</button>
        </form>
        ${config.contactPhone || config.whatsapp ? h`<div class="actions contact">
          ${config.contactPhone ? h`<a class="btn alt" href="tel:${config.contactPhone.replace(/[^\d+]/g, '')}">Позвонить: ${config.contactPhone}</a>` : ''}
          ${config.whatsapp ? h`<a class="btn alt" href="https://wa.me/${config.whatsapp}" target="_blank" rel="noopener">Написать в WhatsApp</a>` : ''}</div>` : ''}
      </div>
    </section>
    <footer class="foot"><b>Дасторкон</b><p>Бронь столиков и комнат в заведениях Кыргызстана.</p><p class="made">Разработано: muradil.ovv studio — Абдусамат Мурадил</p></footer>`);

  let kind = '', q = '';
  const list = () => {
    const found = venues.filter(v => (!kind || v.kind === kind) && `${v.name} ${v.kind} ${v.address} ${v.about}`.toLowerCase().includes(q));
    render($('#list', el), found.length ? h`${found.map(v => h`<a class="venue" href="#/v/${v.id}">
      <div class="shot">${cover(v)}${v.demo ? h`<span class="demo">Демо</span>` : ''}</div>
      <div class="venue-info"><h3>${v.name}</h3><p>${v.kind}</p><p class="mute">${v.address}</p>
      <p class="venue-meta"><span><b>${v.tables}</b> ${plural(v.tables, 'стол', 'стола', 'столов')}</span><span><b>${v.rooms}</b> ${plural(v.rooms, 'комната', 'комнаты', 'комнат')}</span><span class="hours">${v.open} – ${v.close}</span></p></div>
    </a>`)}` : h`<div class="empty"><h3>${venues.length ? 'Ничего не нашлось' : 'Заведения скоро появятся'}</h3></div>`);
  };
  list();
  $('#q', el).addEventListener('input', e => { q = e.target.value.toLowerCase(); list(); });
  $$('[data-kind]', el).forEach(b => b.addEventListener('click', () => { kind = b.dataset.kind; $$('[data-kind]', el).forEach(x => x.classList.toggle('on', x === b)); list(); }));
  const go = id => $('#' + id, el)?.scrollIntoView({ behavior: 'smooth' });
  $$('[data-go]', el).forEach(b => b.addEventListener('click', () => go(b.dataset.go)));
  onSubmit($('#lead', el), async body => { await api('/leads', { method: 'POST', body }); $('#lead', el).reset(); toast('Заявка отправлена. Мы вам перезвоним'); });

  const seen = new IntersectionObserver(items => items.forEach(i => { if (i.isIntersecting) { i.target.classList.add('in'); seen.unobserve(i.target); } }), { threshold: .15 });
  $$('.reveal', el).forEach(x => seen.observe(x));
  // на обложке столы по очереди «выбираются», как это делает гость
  let timer;
  const spots = $$('.tilt .point-el', el);
  if (spots.length && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    let i = 0;
    timer = setInterval(() => { spots.forEach(x => x.classList.replace('picked', 'free')); spots[i++ % spots.length].classList.replace('free', 'picked'); }, 1500);
  }
  if (section) setTimeout(() => go(section), 60);
  return () => { clearInterval(timer); seen.disconnect(); };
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
      if (!session.user.complete) { session.next = location.hash; location.hash = '#/welcome'; return; }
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
      if (confirm(tr('Отменить бронь? Возврат взноса уточняйте в заведении.'))) attempt(async () => { await api(`/bookings/${x.dataset.cancel}/cancel`, { method: 'POST' }); toast('Бронь отменена'); await load(); }, x);
    }));
  };
  await load();
}

let googleScript;
const loadGoogle = () => googleScript ||= new Promise((ok, no) => {
  const tag = Object.assign(document.createElement('script'), { src: 'https://accounts.google.com/gsi/client', async: true, onload: ok });
  tag.onerror = () => { googleScript = null; no(new Error('Не удалось загрузить вход через Google')); };
  document.head.append(tag);
});

function enter(res) {
  session.token = res.token; session.user = res.user;
  const staff = { admin: '#/admin', manager: '#/manager', terminal: '#/terminal' }[res.user.role];
  if (staff) { session.next = null; location.hash = staff; }
  else if (!res.user.complete) location.hash = '#/welcome';
  else { const next = session.next; session.next = null; location.hash = next || '#/'; }
}

export async function login(el, mode) {
  if (session.user) { location.hash = session.user.complete ? '#/' : '#/welcome'; return; }
  const reg = mode === 'register';
  const { googleClientId } = await api('/config');
  render(el, h`<div class="auth">
    <h1>${reg ? 'Создать аккаунт' : 'Войти'}</h1>
    <p class="mute">${reg ? 'Чтобы бронировать столики и видеть свои брони.' : 'Гости, заведения и администратор входят здесь.'}</p>
    <div id="google">${googleClientId ? '' : h`<button type="button" class="btn alt block" disabled>Вход через Google скоро появится</button>`}</div>
    <p class="or"><span>или</span></p>
    <form class="form">
      <label>${reg ? 'Телефон или email' : 'Телефон, email или логин'}<input name="login" required autocomplete="username"></label>
      <label>Пароль<input name="password" type="password" required minlength="6" autocomplete="${reg ? 'new-password' : 'current-password'}"></label>
      <button class="btn big block">${reg ? 'Зарегистрироваться' : 'Войти'}</button>
    </form>
    <p class="switch-mode">${reg ? h`Уже есть аккаунт? <a href="#/login">Войти</a>` : h`Впервые здесь? <a href="#/login/register">Создать аккаунт</a>`}</p>
  </div>`);
  onSubmit($('form', el), async body => enter(await api(reg ? '/auth/register' : '/auth/login', { method: 'POST', body })));
  if (googleClientId) attempt(async () => {
    await loadGoogle();
    window.google.accounts.id.initialize({ client_id: googleClientId, callback: r => attempt(async () => enter(await api('/auth/google', { method: 'POST', body: { credential: r.credential } }))) });
    const box = $('#google', el);
    window.google.accounts.id.renderButton(box, { theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with', width: Math.min(360, box.clientWidth), locale: document.documentElement.lang });
  });
}

// анкета после регистрации: имя, фамилия и телефон для связи
export async function welcome(el) {
  if (!session.user) { location.hash = '#/login'; return; }
  const { user, suggest } = await api('/auth/me');
  render(el, h`<div class="auth">
    <h1>Расскажите о себе</h1>
    <p class="mute">Заведению нужно знать, кто придёт и по какому номеру позвонить.</p>
    <form class="form">
      <label>Имя<input name="firstName" required maxlength="40" value="${user.firstName || suggest?.firstName}" autocomplete="given-name"></label>
      <label>Фамилия<input name="lastName" required maxlength="40" value="${user.lastName || suggest?.lastName}" autocomplete="family-name"></label>
      <label>Номер телефона для связи<input name="phone" type="tel" required placeholder="+996 700 123 456" value="${user.phone}" autocomplete="tel"></label>
      <button class="btn big block">Сохранить и продолжить</button>
    </form>
  </div>`);
  onSubmit($('form', el), async body => {
    session.user = (await api('/auth/profile', { method: 'PUT', body })).user;
    const next = session.next; session.next = null;
    location.hash = next || '#/';
  });
}
