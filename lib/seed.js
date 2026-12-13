// Демо-заведение, чтобы после первого деплоя было что посмотреть.
// Пароли демо-аккаунтов совпадают с ADMIN_PASSWORD. PIN официантов: 1111 и 2222.
import { uid, hashSecret } from './util.js';

let n = 0;
const el = (type, x, y, w, h, extra = {}) => ({ id: 'd' + (++n), type, x, y, w, h, rot: 0, label: '', ...extra });

function tableFour(x, y, label) {
  return [
    el('chair', x + 5, y - 34, 30, 30), el('chair', x + 55, y - 34, 30, 30),
    el('chair', x + 5, y + 94, 30, 30, { rot: 180 }), el('chair', x + 55, y + 94, 30, 30, { rot: 180 }),
    el('table', x, y, 90, 90, { label, bookable: true, seats: 4 })
  ];
}

export async function seedDemo(store, password) {
  const id = uid();
  const floor1 = [
    el('wall', 20, 20, 1060, 14), el('wall', 20, 706, 460, 14), el('wall', 580, 706, 500, 14),
    el('wall', 20, 20, 14, 700), el('wall', 1066, 20, 14, 700),
    el('door', 480, 690, 100, 30), el('window', 130, 20, 180, 14), el('window', 430, 20, 180, 14),
    el('room', 750, 34, 316, 300, { label: 'Юрта-комната', bookable: true, deposit: 1000 }),
    el('wall', 736, 34, 14, 210), el('wall', 750, 334, 316, 14),
    el('sofa', 790, 70, 230, 55), el('table', 820, 150, 170, 80), el('sofa', 790, 250, 230, 55, { rot: 180 }),
    ...tableFour(110, 130, 'Стол 1'), ...tableFour(320, 130, 'Стол 2'), ...tableFour(530, 130, 'Стол 3'),
    el('sofa', 50, 330, 55, 180, { rot: 0 }), el('table', 130, 370, 100, 100, { label: 'Диван 4', bookable: true, seats: 6 }), el('sofa', 255, 330, 55, 180),
    el('round', 420, 380, 110, 110, { label: 'Круглый 5', bookable: true, seats: 6 }),
    el('chair', 458, 340, 34, 34), el('chair', 458, 496, 34, 34, { rot: 180 }), el('chair', 380, 418, 34, 34, { rot: 270 }), el('chair', 536, 418, 34, 34, { rot: 90 }),
    el('bar', 780, 500, 240, 60, { label: 'Бар' }), el('stairs', 940, 600, 110, 90, { label: 'Наверх' }),
    el('plant', 40, 640, 50, 50), el('plant', 660, 40, 50, 50), el('wc', 50, 570, 60, 60)
  ];
  const floor2 = [
    el('wall', 20, 20, 760, 14), el('wall', 20, 506, 760, 14), el('wall', 20, 20, 14, 500), el('wall', 766, 20, 14, 500),
    el('window', 140, 506, 220, 14), el('window', 440, 506, 220, 14),
    ...tableFour(110, 120, 'Стол 6'), ...tableFour(330, 120, 'Стол 7'),
    el('armchair', 130, 340, 60, 60), el('round', 215, 335, 70, 70, { label: 'У окна 8', bookable: true, seats: 2 }), el('armchair', 310, 340, 60, 60),
    el('stairs', 640, 60, 110, 90, { label: 'Вниз' })
  ];
  await store.put('venues', {
    id, name: 'Ала-Тоо', kind: 'Ресторан национальной кухни', about: 'Демо-заведение. Бешбармак, манты из тандыра и чай в юрта-комнате.',
    address: 'Бишкек, проспект Чуй, 100', phone: '+996 700 000 000', instagram: '', open: '10:00', close: '23:00', slotHours: 2, deposit: 200,
    posts: [], published: true, createdAt: Date.now(),
    floors: [{ id: 'f1', name: '1 этаж', w: 1100, h: 740, elements: floor1 }, { id: 'f2', name: '2 этаж', w: 800, h: 540, elements: floor2 }]
  });
  const user = (role, login, name) => store.put('users', { id: uid(), role, login, name, venueId: id, pass: hashSecret(password) });
  await user('manager', 'demo-editor', 'Ала-Тоо: редактор');
  await user('terminal', 'demo-kassa', 'Ала-Тоо: моноблок');
  for (const [name, pin] of [['Айбек', '1111'], ['Нурай', '2222']])
    await store.put('waiters', { id: uid(), venueId: id, name, pin: hashSecret(pin), active: true });

  const cat = async (name, type, sort) => { const c = { id: uid(), venueId: id, name, type, sort }; await store.put('categories', c); return c.id; };
  const hot = await cat('Горячее', 'food', 1), soup = await cat('Супы', 'food', 2), drinks = await cat('Напитки', 'drink', 3);
  const dish = (categoryId, name, price, composition, extra = {}) => store.put('dishes', {
    id: uid(), venueId: id, categoryId, name, price, composition, details: '', portion: '', people: 1, special: false, image: '', stopped: false, ...extra
  });
  await dish(hot, 'Бешбармак', 450, 'Баранина, домашняя лапша, лук, бульон', { portion: '450 г' });
  await dish(hot, 'Бешбармак на компанию', 2600, 'Мясо на кости, лапша, казы', { people: 6, special: true, details: 'Заказывайте за 2 часа' });
  await dish(hot, 'Манты', 320, 'Говядина, лук, тесто, 5 штук', { portion: '5 шт' });
  await dish(hot, 'Плов', 350, 'Рис лазер, говядина, жёлтая морковь, чеснок', { portion: '400 г' });
  await dish(soup, 'Шорпо', 280, 'Баранина, картофель, морковь, зелень', { portion: '400 мл' });
  await dish(soup, 'Лагман', 300, 'Тянутая лапша, говядина, овощи', { portion: '500 г', stopped: true });
  await dish(drinks, 'Чай с чабрецом', 120, 'Чёрный чай, горный чабрец', { portion: 'чайник 800 мл', people: 3 });
  await dish(drinks, 'Максым', 90, 'Национальный напиток из злаков', { portion: '300 мл' });
  await dish(drinks, 'Компот из кураги', 100, 'Курага, вода, сахар', { portion: '300 мл' });
}
