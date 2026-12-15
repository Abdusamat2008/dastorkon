// Демо-данные: 6 вымышленных заведений с залами, меню, бронями и историей за 30 дней.
// Они помечены значком «Демо». Пароль демо-аккаунтов: DEMO_PASSWORD (по умолчанию demo12345).
import { uid, hashSecret } from './util.js';
import { pointsOf } from './booking.js';

export const SEED_VERSION = 2;
const DAY = 864e5, TZ = 6 * 3600e3;

// повторяемый «случайный» генератор, чтобы демо было одинаковым
let s = 42;
const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647;
const pick = a => a[Math.floor(rnd() * a.length)];

let n = 0;
const el = (type, x, y, w, h, extra = {}) => ({ id: 'd' + (++n), type, x, y, w, h, rot: 0, label: '', ...extra });
const mat = (material, color) => ({ material, ...(color !== undefined && { color }) });
const point = (label, seats, extra = {}) => ({ label, bookable: true, seats, ...extra });

// наборы мебели
function four(x, y, label, chair, top = 'oak') {
  return [
    el('chair', x + 6, y - 34, 34, 34, chair), el('chair', x + 50, y - 34, 34, 34, chair),
    el('chair', x + 6, y + 90, 34, 34, { ...chair, rot: 180 }), el('chair', x + 50, y + 90, 34, 34, { ...chair, rot: 180 }),
    el('table', x, y, 90, 90, { material: top, ...point(label, 4) })
  ];
}
const booth = (x, y, label, soft, top = 'walnut') => [
  el('sofa', x, y, 180, 58, soft), el('sofa', x, y + 168, 180, 58, { ...soft, rot: 180 }),
  el('table', x + 20, y + 72, 140, 82, { material: top, ...point(label, 6) })
];
const two = (x, y, label, chair, top = 'marble') => [
  el('armchair', x - 62, y + 6, 56, 56, { ...chair, rot: 270 }), el('armchair', x + 76, y + 6, 56, 56, { ...chair, rot: 90 }),
  el('round', x, y, 70, 70, { material: top, ...point(label, 2) })
];
function roundSix(x, y, label, chair, top = 'walnut') {
  return [
    el('chair', x + 37, y - 40, 36, 36, chair), el('chair', x + 37, y + 114, 36, 36, { ...chair, rot: 180 }),
    el('chair', x - 40, y + 37, 36, 36, { ...chair, rot: 270 }), el('chair', x + 114, y + 37, 36, 36, { ...chair, rot: 90 }),
    el('round', x, y, 110, 110, { material: top, ...point(label, 6) })
  ];
}
const room = (x, y, w, h, label, floor, deposit) => el('room', x, y, w, h, { material: floor, label, bookable: true, deposit });
const walls = (W, H, material, color) => [
  el('wall', 20, 20, W - 40, 16, mat(material, color)), el('wall', 20, 20, 16, H - 40, mat(material, color)),
  el('wall', W - 36, 20, 16, H - 40, mat(material, color)),
  el('wall', 20, H - 36, W / 2 - 80, 16, mat(material, color)), el('wall', W / 2 + 60, H - 36, W / 2 - 80, 16, mat(material, color)),
  el('door', W / 2 - 60, H - 52, 120, 32, mat('walnut'))
];
const windows = (xs, y = 20) => xs.map(x => el('window', x, y, 150, 16, mat('oak')));
const floor = (name, w, h, material, elements) => ({ id: uid(6), name, w, h, material, elements });

const PLANS = {
  alatoo() {
    const chair = mat('velvet', '#2f6b5a'), soft = mat('velvet', '#8e2f46');
    return [floor('1 этаж', 1200, 800, 'parquet', [
      el('rug', 70, 90, 620, 250, mat('carpet', '#a63d40')),
      ...walls(1200, 800, 'brick'), ...windows([140, 420]),
      room(830, 36, 334, 330, 'Юрта-комната', 'walnut', 1000), el('wall', 814, 36, 16, 230, mat('panel')),
      el('rug', 850, 60, 296, 280, mat('fur', '#d8d2c8')),
      el('sofa', 890, 70, 220, 60, soft), el('table', 915, 165, 170, 90, mat('walnut')), el('sofa', 890, 286, 220, 60, { ...soft, rot: 180 }),
      ...four(130, 160, 'Стол 1', chair), ...four(340, 160, 'Стол 2', chair), ...four(550, 160, 'Стол 3', chair),
      ...booth(90, 440, 'Диван 4', mat('leather', '#8a5a44')), ...roundSix(420, 495, 'Круглый 5', chair),
      el('bar', 880, 470, 260, 70, { ...mat('walnut'), label: 'Бар' }), el('stairs', 1020, 640, 130, 110, { ...mat('oak'), label: 'Наверх' }),
      el('fireplace', 610, 705, 140, 55, mat('stone')), el('tree', 700, 45, 90, 90), el('tree', 36, 660, 100, 100),
      el('plant', 750, 700, 50, 50), el('lamp', 70, 390, 40, 40), el('aquarium', 620, 340, 150, 50), el('wc', 310, 690, 70, 70, mat('tile'))
    ]), floor('2 этаж', 900, 600, 'oak', [
      ...walls(900, 600, 'panel'), ...windows([120, 380, 640], 20),
      ...two(180, 150, 'У окна 6', mat('leather', '#3b302b')), ...two(480, 150, 'У окна 7', mat('leather', '#3b302b')),
      ...booth(120, 290, 'Диван 8', mat('leather', '#3b302b'), 'marble_dark'), ...four(470, 370, 'Стол 9', chair),
      el('piano', 700, 330, 140, 90, mat('marble_dark')), el('stairs', 730, 450, 130, 100, { ...mat('oak'), label: 'Вниз' }), el('plant', 40, 510, 56, 56)
    ])];
  },
  anar() {
    const soft = mat('fabric', '#a63d40');
    return [floor('Зал', 1100, 760, 'tile', [
      el('rug', 70, 90, 260, 380, mat('carpet', '#31477a')),
      ...walls(1100, 760, 'plaster', '#d8d2c8'), ...windows([120, 360, 600]),
      ...booth(100, 110, 'Топчан 1', soft), ...booth(100, 430, 'Топчан 2', soft), ...booth(360, 110, 'Топчан 3', mat('fabric', '#31477a')),
      ...four(400, 440, 'Стол 4', mat('rattan', '')), ...four(620, 440, 'Стол 5', mat('rattan', '')),
      el('fountain', 620, 150, 150, 150, mat('stone')),
      room(816, 36, 248, 290, 'Семейная комната', 'oak', 600), el('partition', 800, 36, 16, 230, mat('rattan')),
      el('rug', 838, 60, 204, 240, mat('fabric', '#a63d40')), el('round', 885, 120, 110, 110, mat('walnut')),
      el('pouf', 915, 70, 48, 48), el('pouf', 915, 236, 48, 48), el('pouf', 835, 152, 48, 48), el('pouf', 1000, 152, 48, 48),
      el('kitchen', 820, 620, 240, 100, { ...mat('metal'), label: 'Тандыр и кухня' }), el('column', 560, 330, 46, 46, mat('marble')),
      el('plant', 45, 680, 56, 56), el('plant', 760, 680, 56, 56), el('flowers', 420, 640, 90, 44)
    ])];
  },
  zhailoo() {
    const chair = mat('rattan', '');
    return [floor('Летняя терраса', 1200, 780, 'grass', [
      el('room', 340, 40, 520, 700, mat('oak')),
      el('tree', 30, 30, 130, 130), el('tree', 1030, 40, 140, 140), el('pine', 40, 620, 110, 110), el('pine', 1070, 600, 100, 100),
      el('bush', 200, 40, 90, 55), el('bush', 900, 700, 100, 60), el('flowers', 200, 710, 110, 46), el('flowers', 920, 50, 100, 46),
      ...roundSix(430, 130, 'Терраса 1', chair, 'oak'), ...roundSix(660, 130, 'Терраса 2', chair, 'oak'),
      ...four(430, 390, 'Терраса 3', chair), ...four(680, 390, 'Терраса 4', chair),
      el('umbrella', 100, 190, 130, 130, mat('fabric', '#c8553d')), ...two(130, 360, 'Под зонтом 5', chair, 'metal'),
      el('umbrella', 960, 220, 130, 130, mat('fabric', '#2f7f9f')), ...two(990, 390, 'Под зонтом 6', chair, 'metal'),
      el('stage', 470, 590, 260, 120, { ...mat('walnut'), label: 'Живая музыка' }),
      el('fountain', 130, 470, 130, 130, mat('marble')),
      room(880, 480, 270, 110, 'Беседка', 'walnut', 500)
    ])];
  },
  borsok() {
    const soft = mat('fabric', '#e0a13a');
    return [floor('Зал', 1000, 700, 'laminate', [
      ...walls(1000, 700, 'plaster', '#ffffff'), ...windows([90, 290, 490, 690]),
      ...two(160, 110, 'У окна 1', soft), ...two(440, 110, 'У окна 2', soft), ...two(720, 110, 'У окна 3', soft),
      el('rug', 80, 300, 360, 270, mat('fabric', '#31477a')),
      ...booth(170, 310, 'Диван 4', mat('eco', '#2f7f9f'), 'oak'), ...four(560, 370, 'Стол 5', mat('plastic', '#e0a13a'), 'plastic'),
      el('bar', 730, 320, 70, 260, mat('marble')), el('cashier', 850, 320, 110, 60, mat('oak')), el('kitchen', 840, 440, 110, 190, mat('metal')),
      el('plant', 45, 610, 56, 56), el('plant', 400, 610, 56, 56), el('lamp', 60, 260, 40, 40), el('tv', 610, 645, 130, 14)
    ])];
  },
  navat() {
    const soft = mat('leather', '#23272b');
    return [floor('Лаунж', 1100, 720, 'tile_dark', [
      ...walls(1100, 720, 'concrete'), el('curtain', 80, 40, 420, 22), el('curtain', 560, 40, 420, 22, mat('velvet', '#31477a')),
      room(36, 70, 300, 300, 'VIP 1', 'walnut', 1500), room(36, 390, 300, 294, 'VIP 2', 'walnut', 1500),
      el('partition', 336, 70, 14, 230, mat('panel')), el('partition', 336, 390, 14, 230, mat('panel')),
      el('rug', 62, 110, 250, 230, mat('fur', '#3b302b')), el('sofa', 76, 100, 220, 62, mat('velvet', '#6b4c8a')), el('table', 100, 200, 170, 80, mat('marble_dark')), el('tv', 120, 345, 130, 14),
      el('rug', 62, 430, 250, 220, mat('fur', '#3b302b')), el('sofa', 76, 420, 220, 62, mat('velvet', '#8e2f46')), el('table', 100, 520, 170, 80, mat('marble_dark')), el('tv', 120, 660, 130, 14),
      ...booth(430, 130, 'Диван 1', soft, 'marble_dark'), ...booth(680, 130, 'Диван 2', soft, 'marble_dark'),
      ...two(490, 480, 'Столик 3', mat('velvet', '#e0a13a'), 'glass'), ...two(700, 480, 'Столик 4', mat('velvet', '#e0a13a'), 'glass'),
      el('bar', 930, 200, 120, 330, { ...mat('marble_dark'), label: 'Бар' }), el('aquarium', 520, 630, 200, 46), el('lamp', 395, 390, 46, 46), el('lamp', 870, 110, 46, 46)
    ])];
  },
  ormon() {
    const chair = mat('leather', '#b9724a');
    return [floor('Зал', 1100, 760, 'stone', [
      el('room', 340, 100, 690, 560, mat('oak')),
      ...walls(1100, 760, 'stone'), ...windows([140, 420, 700]),
      el('fireplace', 60, 320, 140, 60, { ...mat('brick'), rot: 270 }), el('rug', 130, 260, 170, 200, mat('fur', '#d8d2c8')),
      ...two(160, 140, 'У камина 1', chair, 'walnut'), ...two(160, 500, 'У камина 2', chair, 'walnut'),
      ...four(390, 180, 'Стол 3', chair, 'walnut'), ...four(590, 180, 'Стол 4', chair, 'walnut'), ...four(790, 180, 'Стол 5', chair, 'walnut'),
      ...booth(390, 390, 'Диван 6', mat('leather', '#8a5a44')), ...roundSix(690, 440, 'Круглый 7', chair),
      el('pine', 930, 620, 90, 90), el('pine', 40, 620, 90, 90), el('pine', 940, 45, 80, 80), el('column', 320, 330, 46, 46, mat('oak'))
    ])];
  }
};

// блюда: ключ → [название, состав, порция, картинка, каталог]
const DISH = {
  besh: ['Бешбармак', 'Баранина, домашняя лапша, лук, бульон', '450 г', 'besh', 'Горячее'],
  beshBig: ['Бешбармак на компанию', 'Мясо на кости, лапша, чучук', '2,5 кг', 'besh_big', 'Горячее'],
  plov: ['Плов узгенский', 'Рис, говядина, жёлтая морковь, чеснок', '400 г', 'plov', 'Горячее'],
  manty: ['Манты', 'Говядина, лук, тонкое тесто', '5 шт', 'manty', 'Горячее'],
  shashlik: ['Шашлык из баранины', 'Баранина, лук, зелень, соус', '3 шампура', 'shashlik', 'Горячее'],
  shorpo: ['Шорпо', 'Баранина, картофель, морковь, зелень', '400 мл', 'shorpo', 'Супы'],
  lagman: ['Лагман', 'Тянутая лапша, говядина, овощи', '500 г', 'lagman', 'Супы'],
  samsa: ['Самса из тандыра', 'Слоёное тесто, говядина, лук', '3 шт', 'samsa', 'Выпечка'],
  salad: ['Салат из свежих овощей', 'Помидоры, огурцы, зелень, сыр', '250 г', 'salad', 'Салаты'],
  burger: ['Бургер с говядиной', 'Котлета из говядины, сыр, картофель фри', '380 г', 'burger', 'Горячее'],
  pizza: ['Пицца с колбасой', 'Тесто, томаты, моцарелла, колбаса', '32 см', 'pizza', 'Горячее'],
  dessert: ['Медовик', 'Мёд, сметанный крем, ягоды', '150 г', 'dessert', 'Десерты'],
  tea: ['Чай с чабрецом', 'Чёрный чай, горный чабрец', '800 мл', 'tea', 'Напитки'],
  coffee: ['Капучино', 'Эспрессо, молоко', '300 мл', 'coffee', 'Напитки'],
  maksym: ['Максым', 'Национальный напиток из злаков', '300 мл', 'maksym', 'Напитки'],
  compote: ['Компот из кураги', 'Курага, вода, сахар', '300 мл', 'compote', 'Напитки']
};

const VENUES = [
  { plan: 'alatoo', name: 'Ала-Тоо', kind: 'Ресторан национальной кухни', address: 'Бишкек, проспект Чуй', open: '10:00', close: '23:00', deposit: 300,
    about: 'Бешбармак по семейному рецепту, манты и чай в юрта-комнате.\nДва этажа, камин и живые деревья в зале.',
    menu: { besh: 450, beshBig: 2600, plov: 350, manty: 320, shorpo: 280, lagman: 300, samsa: 210, salad: 220, dessert: 190, tea: 120, maksym: 90, compote: 100 }, stop: ['lagman'] },
  { plan: 'anar', name: 'Чайхана «Анар»', kind: 'Чайхана', address: 'Бишкек, улица Киевская', open: '09:00', close: '23:00', deposit: 200,
    about: 'Топчаны, фонтан во дворе и горячая самса прямо из тандыра.',
    menu: { plov: 320, samsa: 180, shashlik: 520, lagman: 290, shorpo: 260, manty: 300, salad: 190, tea: 100, compote: 80, dessert: 160 }, stop: ['shashlik'] },
  { plan: 'zhailoo', name: 'Жайлоо', kind: 'Семейное кафе с летней террасой', address: 'Бишкек, бульвар Эркиндик', open: '11:00', close: '22:00', deposit: 250,
    about: 'Терраса среди деревьев, зонтики, живая музыка по вечерам.',
    menu: { shashlik: 560, besh: 420, pizza: 540, burger: 390, salad: 230, samsa: 200, dessert: 210, tea: 110, coffee: 180, compote: 90 }, stop: [] },
  { plan: 'borsok', name: 'Борсок кофе', kind: 'Кофейня', address: 'Бишкек, улица Токтогула', open: '08:00', close: '22:00', deposit: 100,
    about: 'Завтраки весь день, кофе и столики у окна.',
    menu: { coffee: 190, tea: 130, dessert: 220, burger: 380, pizza: 520, salad: 240, compote: 110 }, stop: ['pizza'] },
  { plan: 'navat', name: 'Түн лаунж', kind: 'Лаунж с VIP-комнатами', address: 'Бишкек, улица Ибраимова', open: '12:00', close: '02:00', deposit: 500,
    about: 'Две отдельные комнаты с телевизором, мягкие диваны и приглушённый свет.',
    menu: { burger: 480, pizza: 640, shashlik: 680, salad: 310, dessert: 290, coffee: 220, tea: 250, compote: 150 }, stop: [] },
  { plan: 'ormon', name: 'Арча', kind: 'Гриль-ресторан', address: 'Бишкек, улица Ахунбаева', open: '11:00', close: '00:00', deposit: 400,
    about: 'Камин, камень и дерево. Мясо на углях.',
    menu: { shashlik: 640, besh: 490, shorpo: 320, salad: 280, burger: 450, samsa: 240, dessert: 260, tea: 140, coffee: 200 }, stop: [] }
];

export async function seedDemo(store, password) {
  // убираем прежнее демо, реальные заведения не трогаем
  const old = store.where('venues', v => v.demo || String(v.about).startsWith('Демо-заведение'));
  for (const v of old) {
    for (const u of store.where('users', u => u.venueId === v.id)) await store.del('users', u.id);
    for (const col of ['categories', 'dishes', 'waiters', 'shifts', 'bookings', 'orders', 'txs'])
      for (const d of store.where(col, d => d.venueId === v.id)) await store.del(col, d.id);
    await store.del('venues', v.id);
  }

  const rows = [];
  const add = (col, doc) => (rows.push([col, doc]), doc);
  const pass = hashSecret(password), pins = [hashSecret('1111'), hashSecret('2222')];
  const now = Date.now(), todayStart = Math.floor((now + TZ) / DAY) * DAY - TZ;
  const guests = ['Айдана', 'Тимур', 'Мээрим', 'Данияр', 'Алина', 'Эрлан'];

  VENUES.forEach((cfg, i) => {
    const id = uid();
    const floors = PLANS[cfg.plan]();
    const venue = add('venues', {
      id, demo: true, name: cfg.name, kind: cfg.kind, about: cfg.about, address: cfg.address, phone: `+996 700 000 00${i}`, instagram: '',
      open: cfg.open, close: cfg.close, slotHours: 2, deposit: cfg.deposit, published: true, createdAt: now - i * 1000, floors,
      cover: `/demo/cover_${cfg.plan}.jpg`, avatar: '',
      posts: [1, 2, 3].map(k => ({ id: uid(6), image: `/demo/post_${cfg.plan}_${k}.jpg`, caption: ['Наш зал', 'Уютный уголок', 'Ждём в гости'][k - 1], at: now - k * DAY }))
    });
    // первые аккаунты без номера: demo-editor и demo-kassa
    const suffix = i ? i + 1 : '';
    if (!store.find('users', u => u.login === 'demo-editor' + suffix)) add('users', { id: uid(), role: 'manager', login: 'demo-editor' + suffix, name: `${cfg.name}: редактор`, venueId: id, pass });
    if (!store.find('users', u => u.login === 'demo-kassa' + suffix)) add('users', { id: uid(), role: 'terminal', login: 'demo-kassa' + suffix, name: `${cfg.name}: моноблок`, venueId: id, pass });
    const waiters = ['Айбек', 'Нурай'].map((name, k) => add('waiters', { id: uid(), venueId: id, name, pin: pins[k], active: true }));

    const cats = {};
    const dishes = Object.entries(cfg.menu).map(([key, price]) => {
      const [name, composition, portion, image, cat] = DISH[key];
      cats[cat] ||= add('categories', { id: uid(), venueId: id, name: cat, type: cat === 'Напитки' ? 'drink' : 'food', sort: Object.keys(cats).length });
      return add('dishes', {
        id: uid(), venueId: id, categoryId: cats[cat].id, name, composition, price, portion, image: `/demo/${image}.jpg`,
        people: key === 'beshBig' ? 6 : 1, special: key === 'beshBig', details: key === 'beshBig' ? 'Заказывайте за 2 часа' : '', stopped: cfg.stop.includes(key)
      });
    });
    const sellable = dishes.filter(d => !d.stopped);
    const points = pointsOf(venue);

    // история: счета, смены и расходы за 30 дней
    for (let day = 30; day >= 1; day--) {
      const start = todayStart - day * DAY;
      waiters.forEach((w, k) => (day + k) % 4 && add('shifts', { id: uid(), venueId: id, waiterId: w.id, waiterName: w.name, start: start + (10 + k) * 3600e3, end: start + (19 + k) * 3600e3 + rnd() * 3600e3 }));
      const count = 2 + Math.floor(rnd() * 3);
      for (let k = 0; k < count; k++) {
        const at = start + (12 + rnd() * 9) * 3600e3, w = pick(waiters), p = pick(points);
        const items = Array.from({ length: 2 + Math.floor(rnd() * 3) }, () => pick(sellable)).map(d => ({ dishId: d.id, name: d.name, price: d.price, qty: 1 + Math.floor(rnd() * 2) }));
        const total = items.reduce((a, x) => a + x.price * x.qty, 0), payMethod = pick(['Наличные', 'Карта', 'QR', 'QR']), oid = uid();
        add('orders', { id: oid, venueId: id, pointId: p.id, pointLabel: p.label, waiterId: w.id, waiterName: w.name, items, total, status: 'closed', openedAt: at - 3600e3, closedAt: at, payMethod });
        add('txs', { id: 'ord-' + oid, venueId: id, type: 'in', amount: total, category: `Счета: ${payMethod}`, note: `${p.label}, ${w.name}`, at, auto: true });
      }
      const expense = (category, amount) => add('txs', { id: uid(), venueId: id, type: 'out', amount, category, note: '', at: start + 9 * 3600e3, auto: false });
      if (day % 3 === 0) expense('Продукты', 2500 + Math.floor(rnd() * 30) * 100);
      if (day % 15 === 0) expense('Зарплата', 14000);
      if (day === 20) expense('Коммунальные', 5200);
    }

    // брони на ближайшие дни
    for (let k = 0; k < 4; k++) {
      const p = points[(k * 3 + 1) % points.length], start = todayStart + (1 + (k % 3)) * DAY + (18 + (k % 2)) * 3600e3;
      const d = pick(sellable);
      add('bookings', {
        id: uid(), code: uid(4).toUpperCase().replace(/[-_]/g, 'X'), venueId: id, userId: 'demo', name: guests[(i + k) % guests.length], phone: `+996700000${100 + k}`,
        pointId: p.id, pointLabel: p.label, kind: p.type === 'room' ? 'room' : 'table', guests: p.type === 'room' ? null : Math.min(p.seats, 2 + k),
        start, end: start + 2 * 3600e3, comment: '', items: [{ dishId: d.id, name: d.name, price: d.price, qty: 2 }], total: d.price * 2,
        deposit: p.deposit ?? cfg.deposit, status: 'confirmed', holdUntil: now, createdAt: now - k * 3600e3
      });
    }
  });

  add('settings', { id: 'seed', version: SEED_VERSION });
  await store.putMany(rows);
  console.log(`Демо-данные созданы: ${VENUES.length} заведений`);
}
