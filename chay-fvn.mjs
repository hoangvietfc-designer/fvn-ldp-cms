import { mkdir, readdir, readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import worker from './dist/server/index.js';

const host = '127.0.0.1';
const port = Number(process.argv[2] ?? 4173);
if (!Number.isInteger(port) || port < 1024 || port > 65535) {
  console.error('Chọn cổng từ 1024 đến 65535. Ví dụ: node chay-fvn.mjs 4180');
  process.exit(1);
}
const origin = 'http://' + host + ':' + port;

const dataDir = new URL('./.fvn-local/', import.meta.url);
await mkdir(dataDir, { recursive: true });
const db = new DatabaseSync(fileURLToPath(new URL('cms.sqlite', dataDir)));
db.exec(`
  CREATE TABLE IF NOT EXISTS local_migrations (name TEXT PRIMARY KEY);
  CREATE TABLE IF NOT EXISTS local_media (id TEXT PRIMARY KEY, body BLOB NOT NULL, content_type TEXT NOT NULL);
`);
const migrationsDir = new URL('./drizzle/', import.meta.url);
const applied = new Set(db.prepare('SELECT name FROM local_migrations').all().map(({ name }) => name));
for (const name of (await readdir(migrationsDir)).filter(name => name.endsWith('.sql')).sort()) {
  if (applied.has(name)) continue;
  const sql = await readFile(new URL(name, migrationsDir), 'utf8');
  db.exec('BEGIN IMMEDIATE');
  try {
    if (!db.prepare('SELECT name FROM local_migrations WHERE name = ?').get(name)) {
      db.exec(sql);
      db.prepare('INSERT INTO local_migrations (name) VALUES (?)').run(name);
    }
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

const localAdminEmail = 'cms-local@fvn.test';
const findMedia = db.prepare('SELECT body, content_type AS type FROM local_media WHERE id = ?');
const findMediaMetadata = db.prepare('SELECT length(body) AS size, content_type AS type FROM local_media WHERE id = ?');
const insertMedia = db.prepare('INSERT INTO local_media (id, body, content_type) VALUES (?, ?, ?)');
const env = {
  CMS_ADMIN_EMAIL: localAdminEmail,
  DB: {
    prepare(sql) {
      const stmt = db.prepare(sql);
      function query(args) {
        return {
          run: async () => ({ meta: { changes: Number(stmt.run(...args).changes) } }),
          all: async () => ({ results: stmt.all(...args) }),
          first: async () => stmt.get(...args) ?? null,
        };
      }
      return { ...query([]), bind: (...args) => query(args) };
    },
  },
  CMS_MEDIA: {
    async put(id, body, { httpMetadata }) {
      insertMedia.run(id, body, httpMetadata.contentType);
    },
    async get(id) {
      const stored = findMedia.get(id);
      return stored && { body: stored.body, size: stored.body.byteLength, httpMetadata: { contentType: stored.type } };
    },
    async head(id) {
      const stored = findMediaMetadata.get(id);
      return stored && { size: stored.size, httpMetadata: { contentType: stored.type } };
    },
  },
};

const server = createServer(async (incoming, outgoing) => {
  try {
    if (incoming.headers.host !== new URL(origin).host) {
      outgoing.writeHead(421).end();
      return;
    }
    const url = new URL(incoming.url, origin);
    if (url.origin !== origin) {
      outgoing.writeHead(400).end();
      return;
    }
    const method = incoming.method;
    const headers = new Headers(incoming.headers);
    headers.set('oai-authenticated-user-id', 'fvn-local-owner');
    headers.set('oai-authenticated-user-email', localAdminEmail);
    const init = { method, headers };
    if (method !== 'GET' && method !== 'HEAD') {
      init.body = Readable.toWeb(incoming);
      init.duplex = 'half';
    }
    const response = await worker.fetch(new Request(url, init), env);
    outgoing.writeHead(response.status, Object.fromEntries(response.headers));
    outgoing.end(Buffer.from(await response.arrayBuffer()));
  } catch (error) {
    console.error(error.message);
    outgoing.writeHead(500).end('Lỗi khi chạy FVN trên máy này.');
  }
});
server.on('error', error => {
  if (error.code === 'EADDRINUSE') console.error('Cổng ' + port + ' đang được dùng. Thử node chay-fvn.mjs 4180.');
  else console.error(error.message);
  process.exitCode = 1;
});
server.listen(port, host, () => {
  console.log('Landing page  ' + origin + '/');
  console.log('Quản trị CMS  ' + origin + '/admin');
  console.log('Xem thử CMS   ' + origin + '/admin/preview');
  console.log('Nhấn Ctrl+C để dừng.');
});
