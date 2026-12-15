import { uid, fail, hashSecret, checkSecret, text, required, num, limit } from './util.js';
import { verifyGoogle } from './google.js';
import { ELEMENTS, MATERIALS, BOOKABLE } from '../public/js/materials.js';
import { pointsOf, busyPoints, withinHours, isActive, linkedIds } from './booking.js';

const DAY = 864e5;
const TZ_MIN = Number(process.env.TZ_OFFSET_MINUTES || 360); // Бишкек, UTC+6

export function registerRoutes(router, { store, publish, paymentsDemo, googleClientId }) {
  const route = (m, p, h) => router.add(m, p, h);

  // ---------- авторизация ----------
  const userFrom = req => {
    const token = (req.headers.authorization || '').replace(/^Bearer /, '');
    const s = token && store.get('sessions', token);
    if (!s || s.expires < Date.now()) return null;
    return store.get('users', s.userId) || null;
  };
  const need = (req, ...roles) => {
    const u = userFrom(req) || fail(401, 'Войдите в аккаунт');
    if (!roles.includes(u.role)) fail(403, 'Нет доступа');
    return u;
  };
  const venueById = id => store.get('venues', id) || fail(404, 'Заведение не найдено');
  const manager = req => { const u = need(req, 'manager'); return { u, venue: venueById(u.venueId) }; };
  const owned = (col, id, venueId) => {
    const d = store.get(col, id);
    if (!d || d.venueId !== venueId) fail(404, 'Запись не найдена');
    return d;
  };
  const publicUser = u => ({
    id: u.id, role: u.role, name: u.name, venueId: u.venueId,
    firstName: u.firstName || '', lastName: u.lastName || '', phone: u.phone || '', email: u.email || '',
    complete: u.role !== 'client' || !!(u.firstName && u.lastName && u.phone)
  });
  const startSession = async user => {
    const token = uid(24);
    const days = user.role === 'terminal' ? 180 : 30;
    await store.put('sessions', { id: token, userId: user.id, expires: Date.now() + days * DAY });
    return { token, user: publicUser(user) };
  };
  const dropSessions = userId => Promise.all(store.where('sessions', s => s.userId === userId).map(s => store.del('sessions', s.id)));
  const normLogin = v => {
    const s = String(v || '').trim().toLowerCase();
    if (!/^\+?[\d\s()-]{7,}$/.test(s)) return s;
    const digits = s.replace(/\D/g, '');
    return /^0\d{9}$/.test(digits) ? '+996' + digits.slice(1) : '+' + digits; // 0700… и +996700… это один номер
  };
  const checkPassword = p => { if (String(p || '').length < 6) fail(400, 'Пароль должен быть не короче 6 символов'); return String(p).slice(0, 100); };
  const loginFree = (login, exceptId) => { if (store.find('users', u => u.login === login && u.id !== exceptId)) fail(409, `Логин «${login}» уже занят`); };
  const ip = req => String(req.headers['x-forwarded-for'] || req.socket.remoteAddress).split(',').pop().trim();

  route('POST', '/auth/register', async ({ req, body }) => {
    limit('reg:' + ip(req), 10, 600_000);
    const login = normLogin(body.login);
    const isPhone = /^\+\d{9,15}$/.test(login), isMail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(login);
    if (!isPhone && !isMail) fail(400, 'Введите номер телефона или email');
    loginFree(login);
    const user = { id: uid(), role: 'client', name: 'Гость', login, phone: isPhone ? login : '', email: isMail ? login : '', pass: hashSecret(checkPassword(body.password)) };
    await store.put('users', user);
    return startSession(user);
  });
  route('POST', '/auth/google', async ({ req, body }) => {
    limit('google:' + ip(req), 20);
    if (!googleClientId) fail(503, 'Вход через Google ещё не настроен');
    const claims = await verifyGoogle(body.credential, googleClientId);
    // ищем только по идентификатору Google: чужой аккаунт по совпавшей почте не отдаём
    let user = store.find('users', u => u.googleSub === claims.sub);
    if (!user) {
      user = { id: uid(), role: 'client', name: text(claims.name, 60) || 'Гость', login: 'google:' + claims.sub, googleSub: claims.sub, email: text(claims.email, 100), firstName: '', lastName: '', phone: '', suggest: { firstName: text(claims.given_name, 40), lastName: text(claims.family_name, 40) } };
      await store.put('users', user);
    }
    return startSession(user);
  });
  route('PUT', '/auth/profile', async ({ req, body }) => {
    const u = need(req, 'client');
    const phone = normLogin(body.phone);
    if (!/^\+\d{9,15}$/.test(phone)) fail(400, 'Введите номер телефона, например +996 700 123 456');
    u.firstName = required(body.firstName, 'Имя', 40);
    u.lastName = required(body.lastName, 'Фамилия', 40);
    u.phone = phone;
    u.name = `${u.firstName} ${u.lastName}`;
    await store.put('users', u);
    return { user: publicUser(u) };
  });
  route('POST', '/auth/login', async ({ req, body }) => {
    const login = normLogin(body.login);
    limit('login:' + ip(req) + login);
    const user = store.find('users', u => u.login === login);
    if (!user?.pass || !checkSecret(body.password || '', user.pass)) fail(401, 'Неверный логин или пароль');
    return startSession(user);
  });
  route('POST', '/auth/logout', async ({ req }) => {
    const token = (req.headers.authorization || '').replace(/^Bearer /, '');
    if (token) await store.del('sessions', token);
  });
  route('GET', '/auth/me', ({ req }) => {
    const u = need(req, 'admin', 'manager', 'terminal', 'client');
    return { user: publicUser(u), suggest: u.suggest };
  });

  // ---------- настройки и заявки от бизнеса ----------
  const contacts = () => store.get('settings', 'contacts') || { id: 'contacts', phone: process.env.CONTACT_PHONE || '', whatsapp: '' };
  route('GET', '/config', () => ({ googleClientId, contactPhone: contacts().phone, whatsapp: contacts().whatsapp }));
  route('PUT', '/admin/settings', async ({ req, body }) => {
    need(req, 'admin');
    await store.put('settings', { id: 'contacts', phone: text(body.phone, 30), whatsapp: String(body.whatsapp || '').replace(/\D/g, '').slice(0, 15) });
  });
  route('POST', '/leads', async ({ req, body }) => {
    limit('lead:' + ip(req), 3, 600_000);
    const phone = normLogin(body.phone);
    if (!/^\+\d{9,15}$/.test(phone)) fail(400, 'Введите номер телефона, например +996 700 123 456');
    if (store.all('leads').length >= 2000) fail(429, 'Слишком много заявок. Позвоните нам');
    await store.put('leads', { id: uid(), name: required(body.name, 'Имя', 60), business: required(body.business, 'Название заведения', 80), phone, comment: text(body.comment, 300), done: false, at: Date.now() });
  });
  route('POST', '/admin/leads/:id', async ({ req, params, body }) => {
    need(req, 'admin');
    const l = store.get('leads', params.id) || fail(404, 'Заявка не найдена');
    l.done = !!body.done;
    await store.put('leads', l);
  });
  route('DELETE', '/admin/leads/:id', async ({ req, params }) => {
    need(req, 'admin');
    await store.del('leads', params.id);
  });

  // ---------- картинки ----------
  route('POST', '/images', async ({ req, body }) => {
    const u = need(req, 'manager', 'admin');
    limit('img:' + u.id, 60);
    const m = /^data:(image\/(jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(body.data || '') || fail(400, 'Нужна картинка JPG, PNG или WEBP');
    const buf = Buffer.from(m[3], 'base64');
    if (buf.length > 1_500_000) fail(413, 'Картинка слишком большая');
    const id = uid();
    await store.putImage(id, u.venueId || null, m[1], buf);
    return { id };
  });
  const imageId = v => (/^([\w-]{6,40}|\/demo\/[\w-]+\.jpg)$/.test(v || '') ? v : '');

  // ---------- публичная часть ----------
  const card = v => {
    const points = pointsOf(v);
    return {
      id: v.id, demo: !!v.demo, name: v.name, kind: v.kind, about: v.about, address: v.address, avatar: v.avatar, cover: v.cover, open: v.open, close: v.close,
      tables: points.filter(p => p.type !== 'room').length, rooms: points.filter(p => p.type === 'room').length,
      dishes: store.where('dishes', d => d.venueId === v.id).length
    };
  };
  const visible = (id, req) => {
    const v = venueById(id);
    const u = userFrom(req);
    if (!v.published && !(u && (u.role === 'admin' || u.venueId === v.id))) fail(404, 'Заведение не найдено');
    return v;
  };
  const menuOf = venueId => ({
    categories: store.where('categories', c => c.venueId === venueId).sort((a, b) => a.sort - b.sort),
    dishes: store.where('dishes', d => d.venueId === venueId)
  });
  route('GET', '/venues', () => ({ venues: store.where('venues', v => v.published).map(card) }));
  route('GET', '/venues/:id', ({ req, params }) => {
    const v = visible(params.id, req);
    return { venue: { ...card(v), phone: v.phone, instagram: v.instagram, posts: v.posts || [], floors: v.floors, deposit: v.deposit, slotHours: v.slotHours, paymentQr: v.paymentQr, paymentNote: v.paymentNote }, paymentsDemo };
  });
  route('GET', '/venues/:id/menu', ({ req, params }) => menuOf(visible(params.id, req).id));

  const slot = (venue, date, time) => {
    if (!/^\d{4}-\d\d-\d\d$/.test(date || '') || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time || '')) fail(400, 'Выберите дату и время');
    const start = Date.parse(`${date}T${time}:00Z`) - TZ_MIN * 60_000;
    if (!Number.isFinite(start)) fail(400, 'Неверная дата');
    if (start < Date.now() - 5 * 60_000) fail(400, 'Это время уже прошло');
    if (start > Date.now() + 60 * DAY) fail(400, 'Бронь открыта на 60 дней вперёд');
    if (!withinHours(venue, time)) fail(400, `Заведение работает с ${venue.open} до ${venue.close}`);
    return { start, end: start + (venue.slotHours || 2) * 3600e3 };
  };
  route('GET', '/venues/:id/availability', ({ req, params, query }) => {
    const v = visible(params.id, req);
    const { start, end } = slot(v, query.date, query.time);
    return { busy: [...busyPoints(store, v, start, end)] };
  });

  // ---------- брони клиента ----------
  const priceItems = (venueId, items) => (Array.isArray(items) ? items.slice(0, 60) : []).map(i => {
    const d = owned('dishes', i.dishId, venueId);
    if (d.stopped) fail(409, `«${d.name}» сейчас в стоп-листе. Уберите из заказа`);
    return { dishId: d.id, name: d.name, price: d.price, qty: num(i.qty, { min: 1, max: 50, def: 1 }) };
  });
  const sum = items => items.reduce((s, i) => s + i.price * i.qty, 0);
  const depositTx = b => b.deposit > 0 && store.put('txs', { id: 'dep-' + b.id, venueId: b.venueId, type: 'in', amount: b.deposit, category: 'Взнос за бронь', note: `Бронь ${b.code}${b.payMethod === 'demo' ? ' (тест)' : ''}`, at: Date.now(), auto: true });

  route('POST', '/venues/:id/bookings', async ({ req, params, body }) => {
    const u = need(req, 'client');
    if (!publicUser(u).complete) fail(403, 'Сначала заполните имя, фамилию и телефон');
    const v = visible(params.id, req);
    if (!v.published) fail(403, 'Заведение ещё не принимает брони');
    const point = pointsOf(v).find(p => p.id === body.pointId) || fail(404, 'Выберите стол или комнату');
    const { start, end } = slot(v, body.date, body.time);
    const room = point.type === 'room';
    let guests = null;
    if (!room) {
      guests = num(body.guests, { min: 1, max: 100, def: 1 });
      if (guests > point.seats) fail(400, `За этим столом мест: ${point.seats}`);
    }
    if (store.where('bookings', b => b.userId === u.id && b.status === 'awaiting_payment' && isActive(b)).length >= 2)
      fail(429, 'Сначала оплатите или отмените предыдущие брони');
    const items = priceItems(v.id, body.items);
    // проверка и запись идут без await между ними, поэтому двойной брони не будет
    if (busyPoints(store, v, start, end).has(point.id)) fail(409, 'Это место уже занято на выбранное время');
    const deposit = point.deposit ?? v.deposit ?? 0;
    const booking = {
      id: uid(), code: uid(4).toUpperCase().replace(/[-_]/g, 'X'), venueId: v.id, userId: u.id, name: u.name, phone: u.phone,
      pointId: point.id, pointLabel: point.label, kind: room ? 'room' : 'table', guests, start, end,
      comment: text(body.comment, 300), items, total: sum(items), deposit,
      status: deposit > 0 ? 'awaiting_payment' : 'confirmed', holdUntil: Date.now() + 15 * 60_000, createdAt: Date.now()
    };
    await store.put('bookings', booking);
    publish(v.id);
    return { booking };
  });

  const myBooking = (req, id) => {
    const u = need(req, 'client');
    const b = store.get('bookings', id);
    if (!b || b.userId !== u.id) fail(404, 'Бронь не найдена');
    return b;
  };
  route('GET', '/bookings', ({ req }) => {
    const u = need(req, 'client');
    return {
      bookings: store.where('bookings', b => b.userId === u.id).sort((a, b) => b.createdAt - a.createdAt).slice(0, 50).map(b => {
        const v = store.get('venues', b.venueId);
        const expired = b.status === 'awaiting_payment' && b.holdUntil < Date.now();
        return { ...b, status: expired ? 'expired' : b.status, venueName: v?.name, paymentQr: v?.paymentQr, paymentNote: v?.paymentNote };
      }),
      paymentsDemo
    };
  });
  route('POST', '/bookings/:id/pay', async ({ req, params }) => {
    const b = myBooking(req, params.id);
    if (b.status !== 'awaiting_payment' || !isActive(b)) fail(409, 'Время на оплату вышло. Оформите бронь заново');
    const v = venueById(b.venueId);
    if (v.paymentQr) { b.status = 'review'; b.payMethod = 'qr'; }
    else if (paymentsDemo) { b.status = 'confirmed'; b.payMethod = 'demo'; }
    else fail(409, 'Заведение пока не настроило приём оплаты. Позвоните им');
    await store.put('bookings', b);
    if (b.status === 'confirmed') await depositTx(b);
    publish(b.venueId);
    return { booking: b };
  });
  route('POST', '/bookings/:id/cancel', async ({ req, params }) => {
    const b = myBooking(req, params.id);
    if (!['awaiting_payment', 'review', 'confirmed'].includes(b.status)) fail(409, 'Эту бронь уже нельзя отменить');
    b.status = 'cancelled';
    await store.put('bookings', b);
    publish(b.venueId);
  });

  // ---------- администратор платформы ----------
  const accounts = venueId => ({
    manager: store.find('users', u => u.venueId === venueId && u.role === 'manager')?.login || '',
    terminal: store.find('users', u => u.venueId === venueId && u.role === 'terminal')?.login || ''
  });
  route('GET', '/admin/venues', ({ req }) => {
    need(req, 'admin');
    return {
      venues: store.all('venues').map(v => ({ ...card(v), published: v.published, accounts: accounts(v.id) })),
      leads: store.all('leads').sort((a, b) => b.at - a.at).slice(0, 200), contacts: contacts(),
      stats: { clients: store.where('users', u => u.role === 'client').length, bookings: store.all('bookings').length }
    };
  });
  route('POST', '/admin/venues', async ({ req, body }) => {
    need(req, 'admin');
    const name = required(body.name, 'Название', 60);
    const m = normLogin(required(body.managerLogin, 'Логин редактора', 40));
    const t = normLogin(required(body.terminalLogin, 'Логин моноблока', 40));
    if (m === t) fail(400, 'Логины редактора и моноблока должны отличаться');
    loginFree(m); loginFree(t);
    const mp = checkPassword(body.managerPassword), tp = checkPassword(body.terminalPassword);
    const venue = {
      id: uid(), name, kind: text(body.kind, 40) || 'Кафе', about: '', address: text(body.address, 120), phone: '', instagram: '',
      open: '10:00', close: '23:00', slotHours: 2, deposit: 200, posts: [], published: false,
      floors: [{ id: uid(6), name: '1 этаж', w: 1200, h: 800, elements: [] }], createdAt: Date.now()
    };
    await store.put('venues', venue);
    await store.put('users', { id: uid(), role: 'manager', name: `${name}: редактор`, login: m, pass: hashSecret(mp), venueId: venue.id });
    await store.put('users', { id: uid(), role: 'terminal', name: `${name}: моноблок`, login: t, pass: hashSecret(tp), venueId: venue.id });
    return { id: venue.id };
  });
  route('PUT', '/admin/venues/:id', async ({ req, params, body }) => {
    need(req, 'admin');
    const v = venueById(params.id);
    if (body.name !== undefined) v.name = required(body.name, 'Название', 60);
    if (body.published !== undefined) v.published = !!body.published;
    await store.put('venues', v);
  });
  route('PUT', '/admin/venues/:id/accounts', async ({ req, params, body }) => {
    need(req, 'admin');
    venueById(params.id);
    if (!['manager', 'terminal'].includes(body.role)) fail(400, 'Неизвестная роль');
    const user = store.find('users', u => u.venueId === params.id && u.role === body.role) || fail(404, 'Аккаунт не найден');
    const login = normLogin(required(body.login, 'Логин', 40));
    loginFree(login, user.id);
    user.login = login;
    if (body.password) user.pass = hashSecret(checkPassword(body.password));
    await store.put('users', user);
    await dropSessions(user.id);
  });
  route('DELETE', '/admin/venues/:id', async ({ req, params }) => {
    need(req, 'admin');
    venueById(params.id);
    for (const u of store.where('users', u => u.venueId === params.id)) { await dropSessions(u.id); await store.del('users', u.id); }
    for (const col of ['categories', 'dishes', 'waiters', 'shifts', 'bookings', 'orders', 'txs'])
      for (const d of store.where(col, d => d.venueId === params.id)) await store.del(col, d.id);
    await store.del('venues', params.id);
  });
  // материал и цвет: только из каталога и в виде #rrggbb
  const look = o => ({
    ...(Object.hasOwn(MATERIALS, o.material) && { material: o.material }),
    ...(/^(#[0-9a-f]{6})?$/i.test(o.color ?? '-') && { color: o.color })
  });
  route('PUT', '/admin/venues/:id/plan', async ({ req, params, body }) => {
    need(req, 'admin');
    const v = venueById(params.id);
    if (!Array.isArray(body.floors) || !body.floors.length || body.floors.length > 10) fail(400, 'Нужен хотя бы один этаж (не больше 10)');
    const ids = new Set();
    const floors = body.floors.map((f, i) => ({
      id: /^[\w-]{1,20}$/.test(f.id) ? f.id : uid(6), name: text(f.name, 30) || `Этаж ${i + 1}`,
      w: num(f.w, { min: 400, max: 4000, def: 1200 }), h: num(f.h, { min: 300, max: 4000, def: 800 }), ...look(f),
      elements: (Array.isArray(f.elements) ? f.elements.slice(0, 800) : []).map(e => {
        if (!Object.hasOwn(ELEMENTS, e.type)) fail(400, 'Неизвестный элемент в плане');
        let id = /^[\w-]{1,20}$/.test(e.id) && !ids.has(e.id) ? e.id : uid(6);
        ids.add(id);
        const out = {
          id, type: e.type, x: num(e.x, { min: -200, max: 4200 }), y: num(e.y, { min: -200, max: 4200 }),
          w: num(e.w, { min: 6, max: 4000, def: 60 }), h: num(e.h, { min: 6, max: 4000, def: 60 }),
          rot: num(e.rot, { min: 0, max: 359 }), label: text(e.label, 30), ...look(e)
        };
        if (e.bookable && BOOKABLE.includes(e.type)) {
          out.bookable = true;
          if (e.type !== 'room') out.seats = num(e.seats, { min: 1, max: 100, def: 4 });
          if (e.deposit !== undefined && e.deposit !== null && e.deposit !== '') out.deposit = num(e.deposit, { max: 1e6 });
          if (!out.label) fail(400, 'У каждой точки брони должно быть название');
        }
        return out;
      })
    }));
    v.floors = floors;
    await store.put('venues', v);
    publish(v.id);
    return { floors };
  });

  // ---------- общепит: редактор ----------
  route('GET', '/manager/venue', ({ req }) => {
    const { venue } = manager(req);
    return { venue: { ...venue, ...card(venue) }, terminalLogin: accounts(venue.id).terminal, paymentsDemo };
  });
  route('PUT', '/manager/venue', async ({ req, body }) => {
    const { venue: v } = manager(req);
    for (const [k, max] of [['name', 60], ['kind', 40], ['about', 600], ['address', 120], ['phone', 30], ['instagram', 40], ['paymentNote', 200]])
      if (body[k] !== undefined) v[k] = k === 'name' ? required(body[k], 'Название', max) : text(body[k], max);
    for (const k of ['open', 'close']) if (/^([01]\d|2[0-3]):[0-5]\d$/.test(body[k] || '')) v[k] = body[k];
    if (body.slotHours !== undefined) v.slotHours = num(body.slotHours, { min: 1, max: 12, def: 2 });
    if (body.deposit !== undefined) v.deposit = num(body.deposit, { max: 1e6 });
    for (const k of ['avatar', 'cover', 'paymentQr']) if (body[k] !== undefined) v[k] = imageId(body[k]);
    await store.put('venues', v);
    publish(v.id);
  });
  route('POST', '/manager/posts', async ({ req, body }) => {
    const { venue: v } = manager(req);
    const image = imageId(body.image) || fail(400, 'Добавьте фото');
    v.posts = [{ id: uid(6), image, caption: text(body.caption, 300), at: Date.now() }, ...(v.posts || [])].slice(0, 60);
    await store.put('venues', v);
  });
  route('DELETE', '/manager/posts/:id', async ({ req, params }) => {
    const { venue: v } = manager(req);
    v.posts = (v.posts || []).filter(p => p.id !== params.id);
    await store.put('venues', v);
  });

  route('GET', '/manager/menu', ({ req }) => menuOf(manager(req).venue.id));
  route('POST', '/manager/categories', async ({ req, body }) => {
    const { venue } = manager(req);
    await store.put('categories', { id: uid(), venueId: venue.id, name: required(body.name, 'Название каталога', 40), type: body.type === 'drink' ? 'drink' : 'food', sort: Date.now() });
    publish(venue.id);
  });
  route('PUT', '/manager/categories/:id', async ({ req, params, body }) => {
    const { venue } = manager(req);
    const c = owned('categories', params.id, venue.id);
    c.name = required(body.name, 'Название каталога', 40);
    await store.put('categories', c);
    publish(venue.id);
  });
  route('DELETE', '/manager/categories/:id', async ({ req, params }) => {
    const { venue } = manager(req);
    owned('categories', params.id, venue.id);
    if (store.find('dishes', d => d.categoryId === params.id)) fail(409, 'Сначала удалите или перенесите блюда из этого каталога');
    await store.del('categories', params.id);
    publish(venue.id);
  });
  const dishFields = (venueId, body) => ({
    categoryId: owned('categories', body.categoryId, venueId).id,
    name: required(body.name, 'Название', 80), composition: text(body.composition, 500), details: text(body.details, 500),
    price: num(body.price, { max: 1e6 }), portion: text(body.portion, 40), people: num(body.people, { min: 1, max: 50, def: 1 }),
    special: !!body.special, image: imageId(body.image), stopped: !!body.stopped
  });
  route('POST', '/manager/dishes', async ({ req, body }) => {
    const { venue } = manager(req);
    await store.put('dishes', { id: uid(), venueId: venue.id, ...dishFields(venue.id, body) });
    publish(venue.id);
  });
  route('PUT', '/manager/dishes/:id', async ({ req, params, body }) => {
    const { venue } = manager(req);
    const d = owned('dishes', params.id, venue.id);
    await store.put('dishes', { ...d, ...dishFields(venue.id, body) });
    publish(venue.id);
  });
  route('POST', '/manager/dishes/:id/stop', async ({ req, params, body }) => {
    const { venue } = manager(req);
    const d = owned('dishes', params.id, venue.id);
    d.stopped = !!body.stopped;
    await store.put('dishes', d);
    publish(venue.id);
  });
  route('DELETE', '/manager/dishes/:id', async ({ req, params }) => {
    const { venue } = manager(req);
    owned('dishes', params.id, venue.id);
    await store.del('dishes', params.id);
    publish(venue.id);
  });

  // персонал и посещаемость
  const pinFree = (venueId, pin, exceptId) => {
    if (!/^\d{4}$/.test(pin || '')) fail(400, 'PIN состоит из 4 цифр');
    if (store.find('waiters', w => w.venueId === venueId && w.active && w.id !== exceptId && checkSecret(pin, w.pin))) fail(409, 'Такой PIN уже есть, придумайте другой');
    return hashSecret(pin);
  };
  route('GET', '/manager/staff', ({ req, query }) => {
    const { venue } = manager(req);
    const since = Date.now() - num(query.days, { min: 1, max: 366, def: 30 }) * DAY;
    return {
      waiters: store.where('waiters', w => w.venueId === venue.id && w.active).map(w => ({ id: w.id, name: w.name })),
      shifts: store.where('shifts', s => s.venueId === venue.id && s.start >= since).sort((a, b) => b.start - a.start)
    };
  });
  route('POST', '/manager/waiters', async ({ req, body }) => {
    const { venue } = manager(req);
    const name = required(body.name, 'Имя', 50);
    await store.put('waiters', { id: uid(), venueId: venue.id, name, pin: pinFree(venue.id, body.pin), active: true });
  });
  route('PUT', '/manager/waiters/:id', async ({ req, params, body }) => {
    const { venue } = manager(req);
    const w = owned('waiters', params.id, venue.id);
    w.name = required(body.name, 'Имя', 50);
    if (body.pin) w.pin = pinFree(venue.id, body.pin, w.id);
    await store.put('waiters', w);
  });
  const endShift = async waiterId => {
    for (const s of store.where('shifts', s => s.waiterId === waiterId && !s.end)) { s.end = Date.now(); await store.put('shifts', s); }
  };
  route('DELETE', '/manager/waiters/:id', async ({ req, params }) => {
    const { venue } = manager(req);
    const w = owned('waiters', params.id, venue.id);
    if (store.find('orders', o => o.waiterId === w.id && o.status === 'open')) fail(409, 'У официанта есть открытые счета');
    w.active = false;
    await store.put('waiters', w);
    await endShift(w.id);
  });
  route('POST', '/manager/shifts/:id/end', async ({ req, params }) => {
    const { venue } = manager(req);
    const s = owned('shifts', params.id, venue.id);
    s.end ||= Date.now();
    await store.put('shifts', s);
  });

  // брони заведения
  route('GET', '/manager/bookings', ({ req }) => {
    const { venue } = manager(req);
    const list = store.where('bookings', b => b.venueId === venue.id && b.end > Date.now() - 2 * DAY && !(b.status === 'awaiting_payment' && b.holdUntil < Date.now()));
    return { bookings: list.sort((a, b) => a.start - b.start) };
  });
  route('POST', '/manager/bookings/:id', async ({ req, params, body }) => {
    const { venue } = manager(req);
    const b = owned('bookings', params.id, venue.id);
    const allowed = { confirm: [['review', 'awaiting_payment'], 'confirmed'], cancel: [['review', 'awaiting_payment', 'confirmed'], 'cancelled'], noshow: [['confirmed'], 'no_show'] }[body.action] || fail(400, 'Неизвестное действие');
    if (!allowed[0].includes(b.status)) fail(409, 'Статус брони уже изменился');
    if (body.action === 'confirm' && busyPoints(store, venue, b.start, b.end).has(b.pointId) && !isActive(b)) fail(409, 'Это место уже занято другой бронью');
    b.status = allowed[1];
    await store.put('bookings', b);
    if (body.action === 'confirm') await depositTx(b);
    publish(venue.id);
  });

  // деньги
  route('GET', '/manager/finance', ({ req, query }) => {
    const { venue } = manager(req);
    const days = num(query.days, { min: 1, max: 366, def: 30 });
    const local = t => new Date(t + TZ_MIN * 60_000).toISOString().slice(0, 10);
    const dates = Array.from({ length: days }, (_, i) => local(Date.now() - (days - 1 - i) * DAY));
    const since = Date.parse(dates[0] + 'T00:00:00Z') - TZ_MIN * 60_000;
    const txs = store.where('txs', t => t.venueId === venue.id && t.at >= since).sort((a, b) => b.at - a.at);
    const orders = store.where('orders', o => o.venueId === venue.id && o.status === 'closed' && o.closedAt >= since);
    const group = (list, key, val) => Object.entries(list.reduce((m, x) => (m[key(x)] = (m[key(x)] || 0) + val(x), m), {})).sort((a, b) => b[1] - a[1]);
    const daily = dates.map(date => ({ date, in: 0, out: 0 }));
    for (const t of txs) { const d = daily.find(x => x.date === local(t.at)); if (d) d[t.type] += t.amount; }
    const items = orders.flatMap(o => o.items);
    return {
      totals: {
        in: txs.filter(t => t.type === 'in').reduce((s, t) => s + t.amount, 0),
        out: txs.filter(t => t.type === 'out').reduce((s, t) => s + t.amount, 0),
        bills: orders.length,
        average: orders.length ? Math.round(orders.reduce((s, o) => s + o.total, 0) / orders.length) : 0
      },
      daily,
      inBy: group(txs.filter(t => t.type === 'in'), t => t.category, t => t.amount),
      outBy: group(txs.filter(t => t.type === 'out'), t => t.category, t => t.amount),
      topDishes: group(items, i => i.name, i => i.qty).slice(0, 8),
      waiters: group(orders, o => o.waiterName, o => o.total),
      txs: txs.slice(0, 500)
    };
  });
  route('POST', '/manager/txs', async ({ req, body }) => {
    const { venue } = manager(req);
    const amount = num(body.amount, { max: 1e9 }) || fail(400, 'Укажите сумму');
    await store.put('txs', { id: uid(), venueId: venue.id, type: body.type === 'in' ? 'in' : 'out', amount, category: required(body.category, 'Статья', 40), note: text(body.note, 150), at: Date.now(), auto: false });
  });
  route('DELETE', '/manager/txs/:id', async ({ req, params }) => {
    const { venue } = manager(req);
    if (owned('txs', params.id, venue.id).auto) fail(409, 'Автоматические записи удалять нельзя');
    await store.del('txs', params.id);
  });

  // ---------- моноблок ----------
  const terminal = req => { const u = need(req, 'terminal'); return { u, venue: venueById(u.venueId) }; };
  const pinSessions = new Map(); // токен официанта -> { waiterId, venueId, seen }
  const waiterOf = (req, venueId) => {
    const s = pinSessions.get(req.headers['x-waiter'] || '');
    if (!s || s.venueId !== venueId || Date.now() - s.seen > 5 * 60_000) fail(428, 'Введите PIN ещё раз');
    const w = store.get('waiters', s.waiterId);
    if (!w?.active) fail(428, 'Введите PIN ещё раз');
    s.seen = Date.now();
    return w;
  };
  route('POST', '/terminal/pin', async ({ req, body }) => {
    const { u, venue } = terminal(req);
    limit('pin:' + u.id, 10);
    const w = store.find('waiters', w => w.venueId === venue.id && w.active && checkSecret(String(body.pin || ''), w.pin)) || fail(403, 'PIN не найден');
    let shift = store.find('shifts', s => s.waiterId === w.id && !s.end);
    const started = !shift;
    if (started) {
      shift = { id: uid(), venueId: venue.id, waiterId: w.id, waiterName: w.name, start: Date.now(), end: null };
      await store.put('shifts', shift);
    }
    const token = uid(18);
    pinSessions.set(token, { waiterId: w.id, venueId: venue.id, seen: Date.now() });
    return { token, waiter: { id: w.id, name: w.name }, shift, started };
  });
  route('POST', '/terminal/end-shift', async ({ req }) => {
    const { venue } = terminal(req);
    const w = waiterOf(req, venue.id);
    if (store.find('orders', o => o.waiterId === w.id && o.status === 'open')) fail(409, 'Сначала закройте свои счета');
    await endShift(w.id);
    pinSessions.delete(req.headers['x-waiter']);
  });
  route('GET', '/terminal/state', ({ req }) => {
    const { venue } = terminal(req);
    const now = Date.now();
    return {
      venue: { id: venue.id, name: venue.name, floors: venue.floors },
      orders: store.where('orders', o => o.venueId === venue.id && o.status === 'open'),
      bookings: store.where('bookings', b => b.venueId === venue.id && ['confirmed', 'review', 'seated'].includes(b.status) && b.end > now && b.start < now + 12 * 3600e3)
        .map(({ userId, ...b }) => b).sort((a, b) => a.start - b.start),
      onShift: store.where('shifts', s => s.venueId === venue.id && !s.end).map(s => ({ id: s.waiterId, name: s.waiterName, start: s.start })),
      ...menuOf(venue.id)
    };
  });
  route('POST', '/terminal/orders', async ({ req, body }) => {
    const { venue } = terminal(req);
    const w = waiterOf(req, venue.id);
    const point = pointsOf(venue).find(p => p.id === body.pointId) || fail(404, 'Стол не найден');
    const open = store.where('orders', o => o.venueId === venue.id && o.status === 'open');
    if (open.some(o => linkedIds(venue, point.id).includes(o.pointId))) fail(409, 'Это место уже обслуживается');
    let booking = null;
    if (body.bookingId) {
      booking = owned('bookings', body.bookingId, venue.id);
      if (booking.pointId !== point.id || booking.status !== 'confirmed') fail(409, 'Бронь нельзя посадить за этот стол');
      booking.status = 'seated';
    }
    const items = booking ? booking.items.map(i => ({ ...i })) : [];
    const order = { id: uid(), venueId: venue.id, pointId: point.id, pointLabel: point.label, waiterId: w.id, waiterName: w.name, bookingId: booking?.id || null, items, total: sum(items), status: 'open', openedAt: Date.now() };
    await store.put('orders', order);
    if (booking) await store.put('bookings', booking);
    publish(venue.id);
    return { order };
  });
  const myOrder = (req, id) => {
    const { venue } = terminal(req);
    const w = waiterOf(req, venue.id);
    const o = owned('orders', id, venue.id);
    if (o.status !== 'open') fail(409, 'Счёт уже закрыт');
    if (o.waiterId !== w.id) fail(403, `Это стол официанта ${o.waiterName}. Изменять счёт может только он`);
    return { venue, o };
  };
  route('POST', '/terminal/orders/:id/items', async ({ req, params, body }) => {
    const { venue, o } = myOrder(req, params.id);
    const dish = store.get('dishes', body.dishId);
    const delta = num(body.delta, { min: -50, max: 50, def: 1 });
    const line = o.items.find(i => i.dishId === body.dishId);
    if (delta > 0) {
      if (!dish || dish.venueId !== venue.id) fail(404, 'Блюдо не найдено');
      if (dish.stopped) fail(409, `«${dish.name}» в стоп-листе`);
      if (line) line.qty += delta;
      else o.items.push({ dishId: dish.id, name: dish.name, price: dish.price, qty: delta });
    } else if (line) {
      line.qty += delta;
      if (line.qty <= 0) o.items = o.items.filter(i => i !== line);
    }
    o.total = sum(o.items);
    await store.put('orders', o);
    publish(venue.id);
    return { order: o };
  });
  route('POST', '/terminal/orders/:id/close', async ({ req, params, body }) => {
    const { venue, o } = myOrder(req, params.id);
    o.status = 'closed';
    o.closedAt = Date.now();
    o.payMethod = { cash: 'Наличные', card: 'Карта', qr: 'QR' }[body.payMethod] || 'Наличные';
    await store.put('orders', o);
    if (o.total > 0) await store.put('txs', { id: 'ord-' + o.id, venueId: venue.id, type: 'in', amount: o.total, category: `Счета: ${o.payMethod}`, note: `${o.pointLabel}, ${o.waiterName}`, at: o.closedAt, auto: true });
    const b = o.bookingId && store.get('bookings', o.bookingId);
    if (b) { b.status = 'done'; b.end = Math.min(b.end, Date.now()); await store.put('bookings', b); }
    publish(venue.id);
  });
}
