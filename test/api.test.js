// Сквозная проверка всех ролей: npm test
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dst-'));
const PORT = 3900, base = `http://localhost:${PORT}`;
const env = { ...process.env, PORT, DATA_DIR: dir, DATABASE_URL: process.env.TEST_DATABASE_URL || '', ADMIN_LOGIN: 'boss', ADMIN_PASSWORD: 'secret123', DEMO_PASSWORD: 'demo123', SEED_DEMO: 'true' };
const srv = spawn('node', ['server.js'], { env, stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise(r => srv.stdout.on('data', d => String(d).includes('запущен') && r()));

let passed = 0;
const ok = (cond, name) => { assert.ok(cond, name); passed++; console.log('  ✓', name); };
async function call(method, url, { token, body, waiter } = {}) {
  const res = await fetch(base + '/api' + url, { method, headers: { ...(token && { Authorization: 'Bearer ' + token }), ...(waiter && { 'X-Waiter': waiter }), 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
  return { status: res.status, ...(await res.json()) };
}
const login = async (l, p = 'demo123') => (await call('POST', '/auth/login', { body: { login: l, password: p } })).token;

try {
  const admin = await login('boss', 'secret123'), editor = await login('demo-editor'), kassa = await login('demo-kassa');
  ok(admin && editor && kassa, 'вход администратора, редактора и моноблока');
  const guest = (await call('POST', '/auth/register', { body: { login: '0700111222', password: 'guest123' } })).token;
  ok(guest && await login('0700111222', 'guest123'), 'регистрация гостя, вход по номеру в формате 0700');
  ok((await call('POST', '/venues/x/bookings', { token: guest, body: {} })).status !== 200, 'без профиля бронь невозможна');
  ok((await call('PUT', '/auth/profile', { token: guest, body: { firstName: 'Гость', lastName: 'Тестов', phone: '+996 700 111 222' } })).user.complete, 'анкета имя, фамилия, телефон сохраняется');
  ok(!(await call('POST', '/auth/google', { body: { credential: 'bad.token.here' } })).token, 'поддельный токен Google отклоняется');
  ok((await call('POST', '/leads', { body: { name: 'Бизнесмен', business: 'Кафе', phone: '+996 555 000 111' } })).ok, 'заявка на подключение принимается');
  ok((await call('GET', '/admin/venues', { token: admin })).leads.length === 1, 'админ видит заявку');

  const { venues } = await call('GET', '/venues');
  ok(venues.length === 6, 'демо-заведения созданы');
  const id = venues.find(v => v.name === 'Ала-Тоо').id;
  const { venue } = await call('GET', '/venues/' + id);
  const { dishes } = await call('GET', `/venues/${id}/menu`);
  const points = venue.floors.flatMap(f => f.elements.filter(e => e.bookable));
  const table = points.find(p => p.label === 'Стол 1'), room = points.find(p => p.type === 'room');
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bishkek' }).format(Date.now() + 40 * 864e5);
  const plov = dishes.find(d => d.name === 'Плов узгенский'), lagman = dishes.find(d => d.stopped);
  const book = (body, token = guest) => call('POST', `/venues/${id}/bookings`, { token, body: { date, time: '18:00', items: [], ...body } });

  ok((await book({ pointId: table.id, guests: 9 })).status === 400, 'нельзя больше гостей, чем мест');
  ok((await book({ pointId: table.id, guests: 2, items: [{ dishId: lagman.id, qty: 1 }] })).status === 409, 'блюдо из стоп-листа не заказать');
  const first = await book({ pointId: table.id, guests: 2, items: [{ dishId: plov.id, qty: 2, price: 1 }] });
  ok(first.booking.total === plov.price * 2 && first.booking.deposit === 300, 'цены считает сервер');
  ok((await book({ pointId: table.id, guests: 2, time: '19:00' })).status === 409, 'двойной брони на пересекающееся время нет');
  ok((await call('GET', `/venues/${id}/availability?date=${date}&time=19:00`)).busy.includes(table.id), 'занятость видна на плане');
  const r = await book({ pointId: room.id });
  ok(r.booking.guests === null && r.booking.deposit === 1000 && r.booking.guests === null, 'комната бронируется без числа гостей');
  const paid = await call('POST', `/bookings/${first.booking.id}/pay`, { token: guest });
  ok(paid.booking.status === 'confirmed', 'тестовая оплата подтверждает бронь');
  const base0 = (await call('GET', '/manager/finance?days=7', { token: editor })).totals;
  const paid2 = await call('POST', `/bookings/${r.booking.id}/pay`, { token: guest });
  const base1 = (await call('GET', '/manager/finance?days=7', { token: editor })).totals;
  ok(base1.in - base0.in === 1000, 'взнос попал в приход');
  ok((await call('GET', '/manager/finance', { token: guest })).status === 403, 'гость не видит деньги');
  ok((await call('GET', '/admin/venues', { token: editor })).status === 403, 'редактор не попадает в админку');

  ok((await call('POST', '/terminal/pin', { token: kassa, body: { pin: '0000' } })).status === 403, 'неверный PIN отклоняется');
  const a = await call('POST', '/terminal/pin', { token: kassa, body: { pin: '1111' } });
  const b = await call('POST', '/terminal/pin', { token: kassa, body: { pin: '2222' } });
  ok(a.started && b.started, 'первый ввод PIN начинает смену');
  const t2 = points.find(p => p.label === 'Стол 2');
  const { order } = await call('POST', '/terminal/orders', { token: kassa, waiter: a.token, body: { pointId: t2.id } });
  ok(order.waiterName === 'Айбек', 'официант открыл стол');
  ok((await call('POST', `/terminal/orders/${order.id}/items`, { token: kassa, waiter: b.token, body: { dishId: plov.id, delta: 1 } })).status === 403, 'чужой официант не может пробить блюдо');
  ok((await call('POST', `/terminal/orders/${order.id}/items`, { token: kassa, body: { dishId: plov.id, delta: 1 } })).status === 428, 'без PIN пробить нельзя');
  ok((await call('POST', `/terminal/orders/${order.id}/items`, { token: kassa, waiter: a.token, body: { dishId: lagman.id, delta: 1 } })).status === 409, 'официант не пробьёт стоп-лист');
  await call('POST', `/terminal/orders/${order.id}/items`, { token: kassa, waiter: a.token, body: { dishId: plov.id, delta: 2 } });
  ok((await call('POST', '/terminal/end-shift', { token: kassa, waiter: a.token })).status === 409, 'смену нельзя закрыть с открытым счётом');
  await call('POST', `/terminal/orders/${order.id}/close`, { token: kassa, waiter: a.token, body: { payMethod: 'card' } });
  const fin = await call('GET', '/manager/finance?days=7', { token: editor });
  ok(fin.totals.in - base1.in === plov.price * 2 && fin.totals.bills - base1.bills === 1, 'закрытый счёт попал в финансы');
  ok((await call('POST', '/terminal/end-shift', { token: kassa, waiter: a.token })).ok, 'смена завершается');
  ok((await call('POST', `/manager/dishes/${plov.id}/stop`, { token: kassa, body: { stopped: true } })).status === 403, 'моноблок не меняет стоп-лист');

  const made = await call('POST', '/admin/venues', { token: admin, body: { name: 'Новое', managerLogin: 'm1', managerPassword: 'qwerty1', terminalLogin: 't1', terminalPassword: 'qwerty1' } });
  ok(made.id && (await call('GET', '/venues/' + made.id)).status === 404, 'новое заведение скрыто до публикации');
  const plan = await call('PUT', `/admin/venues/${made.id}/plan`, { token: admin, body: { floors: [{ id: 'f', name: '1 этаж', w: 900, h: 600, elements: [{ id: 'x', type: 'table', x: 10, y: 10, w: 90, h: 90, bookable: true, seats: 4, label: 'Стол' }] }] } });
  ok(plan.floors[0].elements.length === 1, 'план сохраняется');
  const m1 = await login('m1', 'qwerty1');
  ok((await call('POST', `/manager/dishes/${plov.id}/stop`, { token: m1, body: { stopped: true } })).status === 404, 'чужое заведение редактировать нельзя');
  ok((await call('DELETE', '/admin/venues/' + made.id, { token: admin })).ok && !(await login('m1', 'qwerty1')), 'удаление заведения убирает его аккаунты');

  // данные переживают перезапуск
  srv.kill('SIGTERM');
  await new Promise(res => srv.on('exit', res));
  if (!env.DATABASE_URL) {
    const saved = JSON.parse(fs.readFileSync(path.join(dir, 'db.json'), 'utf8'));
    ok(saved.bookings.some(b => b.userId !== 'demo') && saved.orders.some(o => o.waiterName === 'Айбек'), 'данные сохранены');
  }
  console.log(`\nВсе проверки пройдены: ${passed}`);
} finally {
  srv.kill();
  fs.rmSync(dir, { recursive: true, force: true });
}
