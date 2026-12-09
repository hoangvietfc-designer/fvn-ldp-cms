import pg from 'pg';

const { Pool } = pg;
let pool;

function getPool() {
  if (!pool) {
    pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false }, max: 3 });
  }
  return pool;
}

function toPositional(sql) {
  let i = 0;
  return sql.replace(/\?/g, () => '$' + (++i));
}

function dbBinding() {
  return {
    prepare(sql) {
      const text = toPositional(sql);
      function query(args) {
        return {
          run: async () => {
            const result = await getPool().query(text, args);
            return { meta: { changes: result.rowCount } };
          },
          all: async () => {
            const result = await getPool().query(text, args);
            return { results: result.rows };
          },
          first: async () => {
            const result = await getPool().query(text, args);
            return result.rows[0] ?? null;
          },
        };
      }
      return { ...query([]), bind: (...args) => query(args) };
    },
  };
}

function mediaBinding() {
  return {
    async put(id, body, { httpMetadata }) {
      const bytes = Buffer.from(body);
      await getPool().query(
        'INSERT INTO cms_media (id, body, content_type) VALUES ($1, $2, $3) ON CONFLICT (id) DO UPDATE SET body = EXCLUDED.body, content_type = EXCLUDED.content_type',
        [id, bytes, httpMetadata.contentType],
      );
    },
    async get(id) {
      const result = await getPool().query('SELECT body, content_type AS type FROM cms_media WHERE id = $1', [id]);
      const row = result.rows[0];
      return row && { body: row.body, size: row.body.length, httpMetadata: { contentType: row.type } };
    },
    async head(id) {
      const result = await getPool().query('SELECT length(body) AS size, content_type AS type FROM cms_media WHERE id = $1', [id]);
      const row = result.rows[0];
      return row && { size: Number(row.size), httpMetadata: { contentType: row.type } };
    },
  };
}

export function createEnv({ adminEmail, initialEditorInvite } = {}) {
  return {
    CMS_ADMIN_EMAIL: adminEmail,
    CMS_INITIAL_EDITOR_INVITE: initialEditorInvite,
    DB: dbBinding(),
    CMS_MEDIA: mediaBinding(),
  };
}
