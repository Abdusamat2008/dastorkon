// Панель общепита (редактор)
import { $, $$, h, render, api, modal, toast, attempt, onSubmit, uploadImage, img, money, time, dateTime, badge, live, tr } from './core.js';

const TABS = [['bookings', 'Брони'], ['menu', 'Меню и стоп-лист'], ['profile', 'Профиль'], ['staff', 'Персонал'], ['finance', 'Деньги']];

export async function manager(el, tab = 'bookings') {
  const { venue, terminalLogin } = await api('/manager/venue');
  render(el, h`<div class="page wide">
    <div class="head"><h1>${venue.name}</h1><a class="btn small alt" href="#/v/${venue.id}">Как видят гости</a></div>
    ${venue.published ? '' : h`<p class="availability">Заведение пока скрыто. Администратор опубликует его после проектирования зала.</p>`}
    <nav class="tabs main">${TABS.map(([k, n]) => h`<a href="#/manager/${k}" class="${k === tab ? 'on' : ''}">${n}</a>`)}</nav>
    <div id="tab"></div></div>`);
  const box = $('#tab', el);
  const views = { bookings, menu, profile, staff, finance };
  return (views[tab] || bookings)(box, venue, terminalLogin);
}

async function bookings(box, venue) {
  const load = async () => {
    const { bookings } = await api('/manager/bookings');
    render(box, bookings.length ? h`${bookings.map(b => h`<article class="card">
      <header><h3>${dateTime(b.start)}, ${b.pointLabel}</h3>${badge(b.status)}</header>
      <p><b>${b.name}</b> <a href="tel:${b.phone}">${b.phone}</a>${b.guests ? h`, гостей: ${b.guests}` : ''}</p>
      <p class="mute">Код ${b.code}. Взнос ${money(b.deposit)}${b.total ? h`. Заказ на ${money(b.total)}` : ''}</p>
      ${b.items.length ? h`<p>${b.items.map(i => `${i.name} × ${i.qty}`).join(', ')}</p>` : ''}
      ${b.comment ? h`<p>Пожелание: ${b.comment}</p>` : ''}
      <div class="actions">
        ${['review', 'awaiting_payment'].includes(b.status) ? h`<button type="button" class="btn small" data-id="${b.id}" data-act="confirm">Взнос получен</button>` : ''}
        ${b.status === 'confirmed' ? h`<button type="button" class="btn small alt" data-id="${b.id}" data-act="noshow">Гость не пришёл</button>` : ''}
        ${['review', 'awaiting_payment', 'confirmed'].includes(b.status) ? h`<button type="button" class="btn small danger" data-id="${b.id}" data-act="cancel">Отменить</button>` : ''}
      </div></article>`)}` : h`<div class="empty"><h2>Броней пока нет</h2><p>Новые брони появятся здесь сами.</p></div>`);
    $$('[data-act]', box).forEach(x => x.addEventListener('click', () => {
      if (x.dataset.act === 'cancel' && !confirm(tr('Отменить бронь гостя?'))) return;
      attempt(async () => { await api('/manager/bookings/' + x.dataset.id, { method: 'POST', body: { action: x.dataset.act } }); await load(); }, x);
    }));
  };
  await load();
  return live(venue.id, () => attempt(load));
}

// поле выбора фото: сразу загружает и запоминает id
const photoField = (name, label, value) => h`<label class="photo">${label}
  <img src="${img(value)}" alt="" ${value ? '' : 'hidden'}>
  <input type="file" accept="image/jpeg,image/png,image/webp" data-photo="${name}">
  <input type="hidden" name="${name}" value="${value || ''}"></label>`;
function wirePhotos(root) {
  $$('[data-photo]', root).forEach(input => input.addEventListener('change', () => attempt(async () => {
    const file = input.files[0]; if (!file) return;
    const id = await uploadImage(file);
    const label = input.closest('label');
    $(`input[name="${input.dataset.photo}"]`, label).value = id;
    const preview = $('img', label); preview.src = img(id); preview.hidden = false;
    toast('Фото загружено. Не забудьте сохранить');
  })));
}

async function menu(box) {
  let data;
  const load = async () => {
    data = await api('/manager/menu');
    render(box, h`
      <div class="actions"><button type="button" class="btn small" id="addcat">Новый каталог</button><button type="button" class="btn small" id="adddish" ${data.categories.length ? '' : 'disabled'}>Новое блюдо или напиток</button></div>
      <p class="mute">Переключатель у блюда ставит его в стоп-лист. Гости и официанты увидят это сразу.</p>
      ${data.categories.length ? data.categories.map(c => h`<section>
        <div class="head"><h2>${c.name} <small>${c.type === 'drink' ? 'напитки' : 'блюда'}</small></h2>
          <div><button type="button" class="link" data-rename="${c.id}">Переименовать</button> <button type="button" class="link" data-delcat="${c.id}">Удалить</button></div></div>
        <div class="rows">${data.dishes.filter(d => d.categoryId === c.id).map(d => h`<div class="row ${d.stopped ? 'stopped' : ''}">
          ${d.image ? h`<img src="${img(d.image)}" alt="">` : h`<span class="nophoto">${d.name.slice(0, 1)}</span>`}
          <div class="grow"><b>${d.name}</b><small>${money(d.price)}${d.portion ? h`, ${d.portion}` : ''}${d.special ? ', спецзаказ' : ''}</small></div>
          <label class="switch"><input type="checkbox" data-stop="${d.id}" ${d.stopped ? 'checked' : ''}><span></span>Стоп</label>
          <button type="button" class="btn small alt" data-edit="${d.id}">Изменить</button></div>`)}</div>
      </section>`) : h`<div class="empty"><h2>Начните с каталога</h2><p>Например: «Горячее», «Салаты», «Напитки». Потом добавьте в него блюда.</p></div>`}`);
    $('#addcat', box).addEventListener('click', () => category());
    $('#adddish', box).addEventListener('click', () => dish());
    $$('[data-rename]', box).forEach(b => b.addEventListener('click', () => category(data.categories.find(c => c.id === b.dataset.rename))));
    $$('[data-delcat]', box).forEach(b => b.addEventListener('click', () => {
      if (confirm(tr('Удалить каталог?'))) attempt(async () => { await api('/manager/categories/' + b.dataset.delcat, { method: 'DELETE' }); await load(); }, b);
    }));
    $$('[data-edit]', box).forEach(b => b.addEventListener('click', () => dish(data.dishes.find(d => d.id === b.dataset.edit))));
    $$('[data-stop]', box).forEach(i => i.addEventListener('change', () => attempt(async () => {
      await api(`/manager/dishes/${i.dataset.stop}/stop`, { method: 'POST', body: { stopped: i.checked } });
      toast(i.checked ? 'Добавлено в стоп-лист' : 'Снова в наличии'); await load();
    })));
  };
  function category(c) {
    const d = modal(c ? 'Каталог' : 'Новый каталог', h`<form class="form">
      <label>Название<input name="name" required value="${c?.name}"></label>
      ${c ? '' : h`<label>Что внутри<select name="type"><option value="food">Блюда</option><option value="drink">Напитки</option></select></label>`}
      <button class="btn block">Сохранить</button></form>`);
    onSubmit($('form', d), async body => { await api('/manager/categories' + (c ? '/' + c.id : ''), { method: c ? 'PUT' : 'POST', body }); d.close(); await load(); });
  }
  function dish(x) {
    const d = modal(x ? x.name : 'Новая позиция', h`<form class="form">
      <label>Каталог<select name="categoryId">${data.categories.map(c => h`<option value="${c.id}" ${x?.categoryId === c.id ? 'selected' : ''}>${c.name}</option>`)}</select></label>
      <label>Название<input name="name" required maxlength="80" value="${x?.name}"></label>
      <label>Состав<textarea name="composition" rows="2">${x?.composition}</textarea></label>
      <div class="grid2"><label>Цена за порцию, сом<input type="number" name="price" min="0" required value="${x?.price}"></label>
        <label>Вес или объём<input name="portion" placeholder="400 г" value="${x?.portion}"></label>
        <label>На сколько человек<input type="number" name="people" min="1" max="50" value="${x?.people || 1}"></label></div>
      <label>Подробности<textarea name="details" rows="2" placeholder="Например, заказывать за 2 часа">${x?.details}</textarea></label>
      <label class="check"><input type="checkbox" name="special" ${x?.special ? 'checked' : ''}> Спецзаказ</label>
      <label class="check"><input type="checkbox" name="stopped" ${x?.stopped ? 'checked' : ''}> В стоп-листе</label>
      ${photoField('image', 'Фото', x?.image)}
      <button class="btn block">Сохранить</button>
      ${x ? h`<button type="button" class="btn block danger" id="del">Удалить позицию</button>` : ''}</form>`);
    wirePhotos(d);
    onSubmit($('form', d), async body => { await api('/manager/dishes' + (x ? '/' + x.id : ''), { method: x ? 'PUT' : 'POST', body }); d.close(); toast('Сохранено'); await load(); });
    $('#del', d)?.addEventListener('click', e => {
      if (confirm(tr(`Удалить «${x.name}»?`))) attempt(async () => { await api('/manager/dishes/' + x.id, { method: 'DELETE' }); d.close(); await load(); }, e.target);
    });
  }
  await load();
}

async function profile(box) {
  const load = async () => {
    const { venue: v, paymentsDemo } = await api('/manager/venue');
    render(box, h`
      <form class="form card" id="info">
        <div class="grid2">${photoField('avatar', 'Аватар', v.avatar)}${photoField('cover', 'Обложка', v.cover)}</div>
        <label>Название<input name="name" required value="${v.name}"></label>
        <label>Тип заведения<input name="kind" value="${v.kind}"></label>
        <label>Описание<textarea name="about" rows="4" maxlength="600">${v.about}</textarea></label>
        <label>Адрес<input name="address" value="${v.address}"></label>
        <div class="grid2"><label>Телефон<input name="phone" value="${v.phone}"></label><label>Instagram<input name="instagram" value="${v.instagram}" placeholder="username"></label>
          <label>Открываемся<input type="time" name="open" value="${v.open}"></label><label>Закрываемся<input type="time" name="close" value="${v.close}"></label>
          <label>Взнос за бронь, сом<input type="number" name="deposit" min="0" value="${v.deposit}"></label><label>Длительность брони, ч<input type="number" name="slotHours" min="1" max="12" value="${v.slotHours}"></label></div>
        <h3>Приём взноса</h3>
        <p class="mute">Загрузите QR вашего банка (MBANK, O!Деньги и другие). Гость переведёт взнос, а вы подтвердите его в разделе «Брони». ${paymentsDemo ? 'Пока QR не загружен, работает тестовая оплата без денег.' : ''}</p>
        ${photoField('paymentQr', 'QR для оплаты', v.paymentQr)}
        ${v.paymentQr ? h`<button type="button" class="link" id="noqr">Убрать QR</button>` : ''}
        <label>Подсказка к оплате<input name="paymentNote" value="${v.paymentNote}" placeholder="Получатель: Айбек А."></label>
        <button class="btn">Сохранить профиль</button>
      </form>
      <h2>Публикации</h2>
      <form class="form card" id="post">${photoField('image', 'Фото для ленты', '')}<label>Подпись<input name="caption" maxlength="300"></label><button class="btn small">Опубликовать фото</button></form>
      <div class="posts">${(v.posts || []).map(p => h`<button type="button" data-del="${p.id}" title="Удалить"><img src="${img(p.image)}" alt="${p.caption}"><span>Удалить</span></button>`)}</div>`);
    wirePhotos(box);
    onSubmit($('#info', box), async body => { await api('/manager/venue', { method: 'PUT', body }); toast('Профиль сохранён'); await load(); });
    onSubmit($('#post', box), async body => { await api('/manager/posts', { method: 'POST', body }); toast('Фото опубликовано'); await load(); });
    $('#noqr', box)?.addEventListener('click', () => attempt(async () => { await api('/manager/venue', { method: 'PUT', body: { paymentQr: '' } }); await load(); }));
    $$('[data-del]', box).forEach(b => b.addEventListener('click', () => {
      if (confirm(tr('Удалить фото из ленты?'))) attempt(async () => { await api('/manager/posts/' + b.dataset.del, { method: 'DELETE' }); await load(); });
    }));
  };
  await load();
}

async function staff(box, venue, terminalLogin) {
  let days = 30, data;
  const hours = s => ((s.end || Date.now()) - s.start) / 3600e3;
  const load = async () => {
    data = await api('/manager/staff?days=' + days);
    render(box, h`
      <p class="availability">Официанты работают на общем моноблоке: войдите на нём с логином <b>${terminalLogin}</b>, дальше каждый вводит свой PIN. Смена начинается с первого ввода.</p>
      <div class="head"><h2>Официанты</h2><button type="button" class="btn small" id="add">Добавить официанта</button></div>
      <div class="rows">${data.waiters.map(w => {
        const mine = data.shifts.filter(s => s.waiterId === w.id), on = mine.find(s => !s.end);
        return h`<div class="row"><span class="nophoto">${w.name.slice(0, 1)}</span><div class="grow"><b>${w.name}</b><small>Смен: ${mine.length}, часов: ${mine.reduce((a, s) => a + hours(s), 0).toFixed(1)}</small></div>
          <span class="badge ${on ? 'ok' : 'mute'}">${on ? 'на смене с ' + time(on.start) : 'не на смене'}</span>
          <button type="button" class="btn small alt" data-edit="${w.id}">Изменить</button></div>`;
      })}</div>
      ${data.waiters.length ? '' : h`<p class="empty">Добавьте первого официанта и придумайте ему PIN.</p>`}
      <div class="head"><h2>Посещаемость</h2><select id="days" aria-label="Период">${[[7, '7 дней'], [30, '30 дней'], [90, '90 дней']].map(([v, n]) => h`<option value="${v}" ${v === days ? 'selected' : ''}>${n}</option>`)}</select></div>
      <div class="table-wrap"><table><thead><tr><th>Официант</th><th>Пришёл</th><th>Ушёл</th><th>Часов</th></tr></thead><tbody>
        ${data.shifts.map(s => h`<tr><td>${s.waiterName}</td><td>${dateTime(s.start)}</td><td>${s.end ? dateTime(s.end) : h`<button type="button" class="link" data-end="${s.id}">Закрыть смену</button>`}</td><td>${hours(s).toFixed(1)}</td></tr>`)}
      </tbody></table></div>`);
    $('#add', box).addEventListener('click', () => waiter());
    $('#days', box).addEventListener('change', e => { days = Number(e.target.value); attempt(load); });
    $$('[data-edit]', box).forEach(b => b.addEventListener('click', () => waiter(data.waiters.find(w => w.id === b.dataset.edit))));
    $$('[data-end]', box).forEach(b => b.addEventListener('click', () => attempt(async () => { await api(`/manager/shifts/${b.dataset.end}/end`, { method: 'POST' }); await load(); }, b)));
  };
  function waiter(w) {
    const d = modal(w ? w.name : 'Новый официант', h`<form class="form">
      <label>Имя<input name="name" required value="${w?.name}"></label>
      <label>${w ? 'Новый PIN (пусто: не менять)' : 'PIN из 4 цифр'}<input name="pin" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" autocomplete="off" ${w ? '' : 'required'}></label>
      <button class="btn block">Сохранить</button>
      ${w ? h`<button type="button" class="btn block danger" id="del">Убрать из персонала</button>` : ''}</form>`);
    onSubmit($('form', d), async body => { await api('/manager/waiters' + (w ? '/' + w.id : ''), { method: w ? 'PUT' : 'POST', body }); d.close(); toast('Сохранено'); await load(); });
    $('#del', d)?.addEventListener('click', e => {
      if (confirm(tr(`Убрать ${w.name}?`))) attempt(async () => { await api('/manager/waiters/' + w.id, { method: 'DELETE' }); d.close(); await load(); }, e.target);
    });
  }
  await load();
}

function chart(daily) {
  const max = Math.max(1, ...daily.map(d => Math.max(d.in, d.out)));
  const W = Math.max(600, daily.length * 18), H = 200, step = W / daily.length, bw = Math.max(2, step * .36);
  return h`<div class="chart"><svg viewBox="0 0 ${W} ${H + 22}" style="min-width:${Math.min(W, 1400)}px" role="img" aria-label="Приход и расход по дням">
    <line class="axis" x1="0" y1="${H}" x2="${W}" y2="${H}"/>
    ${daily.map((d, i) => h`<g><title>${d.date.split('-').reverse().join('.')}: приход ${money(d.in)}, расход ${money(d.out)}</title>
      <rect class="hit" x="${i * step}" y="0" width="${step}" height="${H}"/>
      <rect class="in" x="${i * step + step * .12}" y="${H - d.in / max * (H - 14)}" width="${bw}" height="${d.in / max * (H - 14)}" rx="2"/>
      <rect class="out" x="${i * step + step * .52}" y="${H - d.out / max * (H - 14)}" width="${bw}" height="${d.out / max * (H - 14)}" rx="2"/>
      ${i % Math.ceil(daily.length / 8) === 0 ? h`<text x="${i * step + 2}" y="${H + 16}">${d.date.slice(8)}.${d.date.slice(5, 7)}</text>` : ''}</g>`)}
    <text x="0" y="10">${money(max)}</text></svg></div>`;
}

const ranking = (title, rows, fmt) => h`<section class="card"><h3>${title}</h3>${rows.length ? rows.map(([name, v]) => h`<div class="rank"><span>${name}</span><b>${fmt(v)}</b><i style="width:${Math.round(v / rows[0][1] * 100)}%"></i></div>`) : h`<p class="mute">Данных пока нет.</p>`}</section>`;

async function finance(box, venue) {
  let days = 30, data;
  const load = async () => {
    data = await api('/manager/finance?days=' + days);
    const t = data.totals;
    render(box, h`
      <div class="head"><div class="tabs">${[[1, 'Сегодня'], [7, '7 дней'], [30, '30 дней'], [365, 'Год']].map(([v, n]) => h`<button type="button" data-days="${v}" class="${v === days ? 'on' : ''}">${n}</button>`)}</div>
        <div class="actions"><button type="button" class="btn small" id="add">Записать расход или приход</button><button type="button" class="btn small alt" id="csv">Скачать CSV</button></div></div>
      <div class="kpis"><div><b class="pos">${money(t.in)}</b>приход</div><div><b class="neg">${money(t.out)}</b>расход</div><div><b>${money(t.in - t.out)}</b>остаток</div><div><b>${money(t.average)}</b>средний чек (${t.bills})</div></div>
      ${days > 1 ? h`<section class="card"><h3>По дням</h3>${chart(data.daily)}<ul class="legend"><li><i class="in"></i>Приход</li><li><i class="out"></i>Расход</li></ul></section>` : ''}
      <div class="cols">${ranking('Откуда приходят деньги', data.inBy, money)}${ranking('На что уходят', data.outBy, money)}${ranking('Что заказывают', data.topDishes, v => v + ' шт')}${ranking('Выручка по официантам', data.waiters, money)}</div>
      <h2>Все операции</h2>
      <div class="table-wrap"><table><thead><tr><th>Когда</th><th>Статья</th><th>Комментарий</th><th>Сумма</th><th></th></tr></thead><tbody>
        ${data.txs.map(x => h`<tr><td>${dateTime(x.at)}</td><td>${x.category}</td><td>${x.note}</td><td class="${x.type === 'in' ? 'pos' : 'neg'}">${x.type === 'in' ? '+' : '−'}${money(x.amount)}</td><td>${x.auto ? '' : h`<button type="button" class="link" data-del="${x.id}">Удалить</button>`}</td></tr>`)}
      </tbody></table></div>
      ${data.txs.length ? '' : h`<p class="empty">Операций за период нет. Взносы и закрытые счета попадают сюда сами.</p>`}`);
    $$('[data-days]', box).forEach(b => b.addEventListener('click', () => { days = Number(b.dataset.days); attempt(load); }));
    $$('[data-del]', box).forEach(b => b.addEventListener('click', () => {
      if (confirm(tr('Удалить запись?'))) attempt(async () => { await api('/manager/txs/' + b.dataset.del, { method: 'DELETE' }); await load(); }, b);
    }));
    $('#add', box).addEventListener('click', add);
    $('#csv', box).addEventListener('click', () => {
      // защита от формул в Excel
      const cell = v => `"${String(v).replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`;
      const rows = [['Дата', 'Тип', 'Статья', 'Комментарий', 'Сумма'], ...data.txs.map(x => [dateTime(x.at), x.type === 'in' ? 'приход' : 'расход', x.category, x.note, x.amount])];
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob(['﻿' + rows.map(r => r.map(cell).join(';')).join('\n')], { type: 'text/csv' }));
      a.download = 'finance.csv'; a.click(); URL.revokeObjectURL(a.href);
    });
  };
  function add() {
    const d = modal('Новая операция', h`<form class="form">
      <label>Тип<select name="type"><option value="out">Расход</option><option value="in">Приход</option></select></label>
      <label>Статья<input name="category" required list="cats" placeholder="Продукты"><datalist id="cats">${['Продукты', 'Зарплата', 'Аренда', 'Коммунальные', 'Ремонт', 'Реклама'].map(c => h`<option value="${c}">`)}</datalist></label>
      <label>Сумма, сом<input type="number" name="amount" min="1" required></label>
      <label>Комментарий<input name="note"></label><button class="btn block">Записать</button></form>`);
    onSubmit($('form', d), async body => { await api('/manager/txs', { method: 'POST', body }); d.close(); toast('Записано'); await load(); });
  }
  await load();
  return live(venue.id, () => attempt(load));
}
