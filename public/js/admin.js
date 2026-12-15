import { $, $$, h, render, api, modal, toast, attempt, onSubmit, dateTime, tr } from './core.js';

export async function dashboard(el) {
  let data;
  const load = async () => {
    data = await api('/admin/venues');
    render(el, h`<div class="page">
      <div class="head"><h1>Заведения</h1><button type="button" class="btn" id="add">Подключить заведение</button></div>
      <div class="kpis"><div><b>${data.venues.length}</b>заведений</div><div><b>${data.stats.clients}</b>гостей</div><div><b>${data.stats.bookings}</b>броней</div></div>
      <section class="card"><h3>Заявки на подключение</h3>
        ${data.leads.length ? data.leads.map(l => h`<div class="row lead-row ${l.done ? 'done' : ''}"><div class="grow"><b>${l.business}</b><small>${l.name}, ${dateTime(l.at)}${l.comment ? `. ${l.comment}` : ''}</small></div><a href="tel:${l.phone}">${l.phone}</a>
          <button type="button" class="btn small alt" data-lead="${l.id}">${l.done ? 'Вернуть в новые' : 'Обработана'}</button><button type="button" class="link" data-droplead="${l.id}">Удалить</button></div>`) : h`<p class="mute">Заявок пока нет. Они приходят с главной страницы.</p>`}
      </section>
      <section class="card"><h3>Ваши контакты на главной странице</h3>
        <form class="form" id="contacts"><div class="grid2"><label>Телефон для звонков<input name="phone" value="${data.contacts.phone}" placeholder="+996 700 123 456"></label><label>WhatsApp<input name="whatsapp" value="${data.contacts.whatsapp}" placeholder="996700123456"></label></div><button class="btn small">Сохранить</button></form>
      </section>
      <h2>Подключённые заведения</h2>
      ${data.venues.length ? data.venues.map(v => h`<article class="card" data-id="${v.id}">
        <header><h3>${v.name}</h3><span class="badge ${v.published ? 'ok' : 'mute'}">${v.published ? 'Опубликовано' : 'Скрыто'}</span></header>
        <p class="mute">${v.kind}. Столов для брони: ${v.tables}, комнат: ${v.rooms}</p>
        <p>Редактор: <b>${v.accounts.manager}</b>. Моноблок: <b>${v.accounts.terminal}</b></p>
        <div class="actions">
          <a class="btn small" href="#/admin/plan/${v.id}">Конструктор зала</a>
          <a class="btn small alt" href="#/v/${v.id}">Открыть профиль</a>
          <button type="button" class="btn small alt" data-act="publish">${v.published ? 'Скрыть' : 'Опубликовать'}</button>
          <button type="button" class="btn small alt" data-act="accounts">Логины и пароли</button>
          <button type="button" class="btn small danger" data-act="delete">Удалить</button>
        </div></article>`) : h`<div class="empty"><h2>Подключите первое заведение</h2><p>Создайте его, нарисуйте зал, отметьте точки брони и опубликуйте.</p></div>`}
    </div>`);
    $('#add', el).addEventListener('click', addVenue);
    onSubmit($('#contacts', el), async body => { await api('/admin/settings', { method: 'PUT', body }); toast('Сохранено'); });
    $$('[data-lead]', el).forEach(b => b.addEventListener('click', () => attempt(async () => {
      await api('/admin/leads/' + b.dataset.lead, { method: 'POST', body: { done: !data.leads.find(l => l.id === b.dataset.lead).done } }); await load();
    }, b)));
    $$('[data-droplead]', el).forEach(b => b.addEventListener('click', () => {
      if (confirm(tr('Удалить заявку?'))) attempt(async () => { await api('/admin/leads/' + b.dataset.droplead, { method: 'DELETE' }); await load(); }, b);
    }));
    $$('[data-act]', el).forEach(b => b.addEventListener('click', () => {
      const v = data.venues.find(x => x.id === b.closest('[data-id]').dataset.id);
      if (b.dataset.act === 'publish') attempt(async () => {
        await api('/admin/venues/' + v.id, { method: 'PUT', body: { published: !v.published } });
        toast(v.published ? 'Скрыто от гостей' : 'Опубликовано'); await load();
      }, b);
      if (b.dataset.act === 'accounts') accounts(v);
      if (b.dataset.act === 'delete' && prompt(tr(`Удалить «${v.name}» со всеми данными? Введите название для подтверждения`)) === v.name)
        attempt(async () => { await api('/admin/venues/' + v.id, { method: 'DELETE' }); toast('Удалено'); await load(); }, b);
    }));
  };

  function addVenue() {
    const d = modal('Новое заведение', h`<form class="form">
      <label>Название<input name="name" required></label>
      <label>Тип<input name="kind" placeholder="Кафе, ресторан, чайхана"></label>
      <label>Адрес<input name="address"></label>
      <h3>Аккаунт редактора (владелец)</h3>
      <div class="grid2"><label>Логин<input name="managerLogin" required autocomplete="off"></label><label>Пароль<input name="managerPassword" required minlength="6" autocomplete="new-password"></label></div>
      <h3>Аккаунт моноблока (персонал)</h3>
      <div class="grid2"><label>Логин<input name="terminalLogin" required autocomplete="off"></label><label>Пароль<input name="terminalPassword" required minlength="6" autocomplete="new-password"></label></div>
      <button class="btn block">Создать</button></form>`);
    onSubmit($('form', d), async body => {
      const { id } = await api('/admin/venues', { method: 'POST', body });
      d.close(); toast('Заведение создано. Теперь нарисуйте зал');
      location.hash = '#/admin/plan/' + id;
    });
  }

  function accounts(v) {
    const d = modal(`Доступы: ${v.name}`, h`${[['manager', 'Редактор'], ['terminal', 'Моноблок']].map(([role, name]) => h`
      <form class="form" data-role="${role}"><h3>${name}</h3>
        <div class="grid2"><label>Логин<input name="login" value="${v.accounts[role]}" required></label><label>Новый пароль<input name="password" minlength="6" placeholder="не менять" autocomplete="new-password"></label></div>
        <button class="btn small">Сохранить</button></form>`)}`);
    $$('form', d).forEach(f => onSubmit(f, async body => {
      await api(`/admin/venues/${v.id}/accounts`, { method: 'PUT', body: { ...body, role: f.dataset.role } });
      toast('Доступ обновлён'); await load();
    }));
  }
  await load();
}
