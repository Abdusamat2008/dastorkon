// Правила занятости столов и комнат
const HOLDING = ['awaiting_payment', 'review', 'confirmed', 'seated'];

export function pointsOf(venue) {
  return (venue.floors || []).flatMap(f => f.elements.filter(e => e.bookable).map(e => ({ ...e, floorId: f.id, floorName: f.name })));
}

export const isActive = (b, now = Date.now()) =>
  HOLDING.includes(b.status) && !(b.status === 'awaiting_payment' && b.holdUntil < now);

const inside = (table, room) => {
  const cx = table.x + table.w / 2, cy = table.y + table.h / 2;
  return cx >= room.x && cx <= room.x + room.w && cy >= room.y && cy <= room.y + room.h;
};

// Комната и столы внутри неё блокируют друг друга
export function linkedIds(venue, pointId) {
  const points = pointsOf(venue);
  const p = points.find(x => x.id === pointId);
  if (!p) return [pointId];
  const linked = points.filter(o => o.floorId === p.floorId && o.id !== p.id && (
    (p.type === 'room' && o.type !== 'room' && inside(o, p)) ||
    (p.type !== 'room' && o.type === 'room' && inside(p, o))));
  return [p.id, ...linked.map(x => x.id)];
}

export function busyPoints(store, venue, start, end) {
  const now = Date.now();
  const busy = new Set();
  const mark = id => linkedIds(venue, id).forEach(x => busy.add(x));
  for (const b of store.all('bookings'))
    if (b.venueId === venue.id && isActive(b, now) && b.start < end && b.end > start) mark(b.pointId);
  // стол с открытым счётом занят ближайшие часы
  if (start < now + (venue.slotHours || 2) * 3600e3)
    for (const o of store.all('orders'))
      if (o.venueId === venue.id && o.status === 'open') mark(o.pointId);
  return busy;
}

export function withinHours(venue, hhmm) {
  const min = s => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
  const t = min(hhmm), open = min(venue.open || '00:00'), close = min(venue.close || '00:00');
  if (open === close) return true;              // круглосуточно
  return open < close ? t >= open && t < close : t >= open || t < close;
}
