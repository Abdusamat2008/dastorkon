// Каталог материалов и элементов зала. Общий для браузера и сервера (сервер проверяет значения).
export const MATERIALS = {
  oak: 'Натуральный дуб', walnut: 'Орех', parquet: 'Паркет', laminate: 'Ламинат', panel: 'Деревянные панели',
  tile: 'Светлая плитка', tile_dark: 'Тёмная плитка', marble: 'Белый мрамор', marble_dark: 'Чёрный мрамор',
  concrete: 'Цемент', asphalt: 'Асфальт', stone: 'Камень', brick: 'Кирпич', plaster: 'Штукатурка',
  carpet: 'Ковролин', grass: 'Газон', leather: 'Натуральная кожа', eco: 'Искусственная кожа', fabric: 'Ткань',
  velvet: 'Бархат', fur: 'Мех', rattan: 'Ротанг', metal: 'Металл', plastic: 'Пластик', glass: 'Стекло'
};

const FLOOR = ['oak', 'walnut', 'parquet', 'laminate', 'tile', 'tile_dark', 'marble', 'marble_dark', 'concrete', 'carpet', 'stone', 'grass', 'asphalt'];
const WALL = ['plaster', 'brick', 'stone', 'panel', 'concrete', 'marble', 'oak', 'walnut', 'glass', 'metal'];
const TOP = ['oak', 'walnut', 'laminate', 'marble', 'marble_dark', 'glass', 'metal', 'plastic', 'stone', 'concrete'];
const SOFT = ['leather', 'eco', 'fabric', 'velvet', 'fur', 'rattan', 'oak', 'walnut', 'plastic', 'metal'];
const WOODY = ['oak', 'walnut', 'panel', 'glass', 'metal', 'plastic'];
const HARD = ['oak', 'walnut', 'stone', 'brick', 'marble', 'marble_dark', 'concrete', 'metal', 'plastic'];

// name, группа в палитре, размер по умолчанию, материалы (первый по умолчанию), цвет по умолчанию
const e = (name, group, w, h, materials = null, color = '', draw = null) => ({ name, group, w, h, materials, color, draw });
export const ELEMENTS = {
  wall: e('Стена', 'build', 200, 14, WALL, '#d8d2c8', 'line'),
  window: e('Окно', 'build', 140, 16, ['plastic', 'oak', 'walnut', 'metal']),
  door: e('Дверь', 'build', 90, 30, WOODY),
  room: e('Комната', 'build', 260, 220, FLOOR, '', 'box'),
  column: e('Колонна', 'build', 40, 40, ['marble', ...WALL.filter(m => m !== 'marble')]),
  partition: e('Перегородка', 'build', 160, 12, ['rattan', 'panel', 'glass', 'fabric', 'metal'], '', 'line'),
  stairs: e('Лестница', 'build', 110, 90, HARD),
  table: e('Стол', 'seat', 90, 90, TOP),
  round: e('Круглый стол', 'seat', 100, 100, TOP),
  chair: e('Стул', 'seat', 36, 36, SOFT, '#b9724a'),
  armchair: e('Кресло', 'seat', 58, 58, SOFT, '#2f6b5a'),
  sofa: e('Диван', 'seat', 170, 58, SOFT, '#8a5a44'),
  pouf: e('Пуф', 'seat', 44, 44, ['velvet', 'fabric', 'leather', 'eco', 'fur'], '#c8553d'),
  bar: e('Барная стойка', 'service', 220, 60, HARD, '', 'box'),
  cashier: e('Касса', 'service', 100, 55, HARD),
  kitchen: e('Кухня', 'service', 200, 80, ['metal', 'marble', 'stone', 'concrete'], '', 'box'),
  stage: e('Сцена', 'service', 220, 120, ['walnut', 'oak', 'laminate', 'carpet', 'marble_dark'], '', 'box'),
  wc: e('Санузел', 'service', 70, 70, ['tile', 'tile_dark', 'marble', 'concrete']),
  tree: e('Дерево', 'decor', 100, 100, null, '#3f8450'),
  pine: e('Ель', 'decor', 80, 80, null, '#2d6247'),
  bush: e('Куст', 'decor', 70, 45, null, '#56924a'),
  plant: e('Растение', 'decor', 46, 46, null, '#3c8f63'),
  flowers: e('Цветы', 'decor', 70, 40, null, '#e0607e'),
  rug: e('Ковёр', 'decor', 180, 130, ['carpet', 'fur', 'fabric', 'velvet'], '#a63d40', 'box'),
  curtain: e('Штора', 'decor', 140, 18, ['velvet', 'fabric'], '#8e2f46'),
  lamp: e('Торшер', 'decor', 40, 40, null, '#f6c25b'),
  fireplace: e('Камин', 'decor', 130, 55, ['brick', 'stone', 'marble', 'marble_dark', 'concrete']),
  aquarium: e('Аквариум', 'decor', 150, 50, null, '#2f9fc4'),
  fountain: e('Фонтан', 'decor', 120, 120, ['stone', 'marble', 'concrete']),
  piano: e('Пианино', 'decor', 130, 80, ['marble_dark', 'walnut', 'oak', 'plastic']),
  tv: e('Телевизор', 'decor', 110, 14),
  umbrella: e('Зонт', 'decor', 110, 110, ['fabric'], '#e8a13a'),
  text: e('Надпись', 'decor', 120, 32, null, '#1c2420')
};
export const GROUPS = { build: 'Здание', seat: 'Мебель', service: 'Зоны', decor: 'Декор' };
export const FLOOR_MATERIALS = FLOOR;
export const BOOKABLE = ['table', 'round', 'room'];
export const COLORS = ['', '#ffffff', '#d8d2c8', '#b9724a', '#8a5a44', '#3b302b', '#c8553d', '#a63d40', '#8e2f46', '#e0a13a', '#2f6b5a', '#56924a', '#2f7f9f', '#31477a', '#6b4c8a', '#23272b'];
