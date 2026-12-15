// Хранилище: всё держим в памяти, каждое изменение сразу пишем в Postgres
// (если задан DATABASE_URL) или в файл data/db.json (для локальной разработки).
import fs from 'node:fs';
import path from 'node:path';

const COLLECTIONS = ['users', 'sessions', 'venues', 'categories', 'dishes', 'waiters', 'shifts', 'bookings', 'orders', 'txs', 'leads', 'settings'];

export async function createStore({ databaseUrl, dataDir }) {
  const mem = Object.fromEntries(COLLECTIONS.map(c => [c, new Map()]));
  let pool = null, queue = Promise.resolve(), timer = null;
  const file = path.join(dataDir, 'db.json');
  const imgDir = path.join(dataDir, 'img');

  if (databaseUrl) {
    const { default: pg } = await import('pg');
    pool = new pg.Pool({ connectionString: databaseUrl, max: 4 });
    pool.on('error', e => console.error('Postgres:', e.message));
    await pool.query('CREATE TABLE IF NOT EXISTS docs (col text, id text, data jsonb NOT NULL, PRIMARY KEY (col, id))');
    await pool.query('CREATE TABLE IF NOT EXISTS images (id text PRIMARY KEY, venue text, mime text NOT NULL, data bytea NOT NULL)');
    const { rows } = await pool.query('SELECT col, id, data FROM docs');
    for (const r of rows) mem[r.col]?.set(r.id, r.data);
  } else {
    fs.mkdirSync(imgDir, { recursive: true });
    if (fs.existsSync(file)) {
      const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
      for (const c of COLLECTIONS) for (const d of saved[c] || []) mem[c].set(d.id, d);
    }
  }

  const writeFile = () => {
    clearTimeout(timer); timer = null;
    const out = Object.fromEntries(COLLECTIONS.map(c => [c, [...mem[c].values()]]));
    fs.writeFileSync(file + '.tmp', JSON.stringify(out));
    fs.renameSync(file + '.tmp', file);
  };
  const persist = (sql, args) => {
    if (!pool) { timer ||= setTimeout(writeFile, 100); return Promise.resolve(); }
    const job = queue.then(() => pool.query(sql, args));
    queue = job.catch(e => console.error('Ошибка записи в БД:', e.message));
    return job;
  };

  return {
    persistent: !!pool,
    get: (c, id) => mem[c].get(id),
    all: c => [...mem[c].values()],
    where: (c, fn) => [...mem[c].values()].filter(fn),
    find: (c, fn) => [...mem[c].values()].find(fn),
    put(c, doc) {
      mem[c].set(doc.id, doc);
      return persist('INSERT INTO docs (col,id,data) VALUES ($1,$2,$3) ON CONFLICT (col,id) DO UPDATE SET data=EXCLUDED.data', [c, doc.id, JSON.stringify(doc)]);
    },
    // пачкой: демо-данные и другие большие вставки одним запросом
    putMany(rows) {
      for (const [c, doc] of rows) mem[c].set(doc.id, doc);
      return persist('INSERT INTO docs (col,id,data) SELECT col,id,data FROM jsonb_to_recordset($1::jsonb) AS x(col text,id text,data jsonb) ON CONFLICT (col,id) DO UPDATE SET data=EXCLUDED.data', [JSON.stringify(rows.map(([col, data]) => ({ col, id: data.id, data })))]);
    },
    del(c, id) {
      mem[c].delete(id);
      return persist('DELETE FROM docs WHERE col=$1 AND id=$2', [c, id]);
    },
    async putImage(id, venue, mime, buf) {
      if (pool) await pool.query('INSERT INTO images (id,venue,mime,data) VALUES ($1,$2,$3,$4)', [id, venue, mime, buf]);
      else fs.writeFileSync(path.join(imgDir, `${id}.${mime.split('/')[1]}`), buf);
    },
    async getImage(id) {
      if (!/^[\w-]+$/.test(id)) return null;
      if (pool) return (await pool.query('SELECT mime, data FROM images WHERE id=$1', [id])).rows[0] || null;
      for (const ext of ['jpeg', 'png', 'webp']) {
        const p = path.join(imgDir, `${id}.${ext}`);
        if (fs.existsSync(p)) return { mime: 'image/' + ext, data: fs.readFileSync(p) };
      }
      return null;
    },
    async close() { if (timer) writeFile(); await queue; await pool?.end(); }
  };
}
