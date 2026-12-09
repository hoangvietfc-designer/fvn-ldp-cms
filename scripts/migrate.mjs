import { readdir, readFile } from 'node:fs/promises';
import pg from 'pg';

async function loadDotEnv() {
  try {
    const text = await readFile(new URL('../.env', import.meta.url), 'utf8');
    for (const line of text.split('\n')) {
      const match = /^([A-Z_][A-Z0-9_]*)=(.*)$/.exec(line.trim());
      if (match && !(match[1] in process.env)) process.env[match[1]] = match[2];
    }
  } catch {}
}
await loadDotEnv();

const { Client } = pg;
const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error('Thiếu DATABASE_URL (đặt trong .env hoặc biến môi trường).');
  process.exit(1);
}

const client = new Client({ connectionString, ssl: { rejectUnauthorized: false } });
await client.connect();
try {
  await client.query('CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())');
  const { rows: appliedRows } = await client.query('SELECT name FROM schema_migrations');
  const applied = new Set(appliedRows.map((row) => row.name));

  const files = (await readdir('drizzle')).filter((name) => name.endsWith('.sql')).sort();
  for (const name of files) {
    if (applied.has(name)) {
      console.log(`- bỏ qua (đã áp dụng): ${name}`);
      continue;
    }
    const sql = await readFile(new URL(name, new URL('../drizzle/', import.meta.url)), 'utf8');
    console.log(`- áp dụng: ${name}`);
    await client.query('BEGIN');
    try {
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [name]);
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw new Error(`Lỗi khi áp dụng ${name}: ${error.message}`);
    }
  }
  console.log('Hoàn tất migration.');
} finally {
  await client.end();
}
