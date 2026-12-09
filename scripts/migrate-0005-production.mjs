import { readFile } from 'node:fs/promises';
import pg from 'pg';

const name = '0005_cms_accounts.sql';
const projectRef = 'ljahvwxswrcxrgtbhfko';

async function migrate() {
  if (process.env.VERCEL_ENV !== 'production') return;

  const database = new URL(process.env.DATABASE_URL);
  const isDirect = database.hostname === `db.${projectRef}.supabase.co`;
  const isPooler = database.hostname.endsWith('.pooler.supabase.com') && database.username.endsWith('.' + projectRef);
  if (!['postgres:', 'postgresql:'].includes(database.protocol) || (!isDirect && !isPooler)) {
    throw new Error('The production DATABASE_URL does not match the confirmed Supabase project.');
  }
  for (const option of ['sslmode', 'sslcert', 'sslkey', 'sslrootcert']) database.searchParams.delete(option);

  const sql = await readFile(new URL('../drizzle/' + name, import.meta.url), 'utf8');
  const client = new pg.Client({
    connectionString: database.toString(),
    ssl: { rejectUnauthorized: true },
    connectionTimeoutMillis: 10000,
    query_timeout: 15000,
  });
  let stage = 'connect';
  try {
    await client.connect();
    stage = 'preflight';
    const { rows: [target] } = await client.query(`
      select to_regclass('public.cms_entries') is not null as has_entries,
             to_regclass('public.cms_media') is not null as has_media,
             to_regclass('public.schema_migrations') is not null as has_history
    `);
    if (!target.has_entries || !target.has_media || !target.has_history) {
      throw new Error('The production database does not have the expected CMS tables and migration history.');
    }

    stage = 'apply';
    await client.query('begin');
    try {
      await client.query("set local lock_timeout = '5s'");
      await client.query("select pg_advisory_xact_lock(hashtext('fvn:cms:0005'))");
      const { rowCount } = await client.query('select 1 from public.schema_migrations where name = $1', [name]);
      if (!rowCount) {
        await client.query(sql);
        await client.query('insert into public.schema_migrations (name) values ($1)', [name]);
      }

      stage = 'verify';
      await client.query('select id, username, password_salt, password_hash, active, session_version from cms_private.accounts limit 0');
      const { rows: [permissions] } = await client.query(`
        select has_schema_privilege('anon', 'cms_private', 'USAGE') as anon_access,
               has_schema_privilege('authenticated', 'cms_private', 'USAGE') as authenticated_access
      `);
      if (permissions.anon_access || permissions.authenticated_access) {
        throw new Error('The CMS accounts schema grants unexpected access to API roles.');
      }
      await client.query('commit');
      console.log(rowCount ? 'Migration 0005 already applied and verified.' : 'Migration 0005 applied and verified.');
    } catch (error) {
      await client.query('rollback').catch(() => {});
      throw error;
    }
  } catch (error) {
    const code = typeof error.code === 'string' && /^[A-Z0-9_]+$/.test(error.code) ? ` (${error.code})` : '';
    throw new Error(`Migration 0005 failed during ${stage}${code}.`);
  } finally {
    await client.end().catch(() => {});
  }
}

try {
  await migrate();
} catch (error) {
  const message = error.message.startsWith('Migration 0005 failed') ? error.message
    : 'Migration 0005 could not validate its production configuration.';
  console.error(message);
  process.exitCode = 1;
}
