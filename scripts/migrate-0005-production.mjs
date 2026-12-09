import { readFile, writeFile } from 'node:fs/promises';
import { rootCertificates } from 'node:tls';
import pg from 'pg';
import { handleCmsAccounts } from '../server/cms-accounts-page.js';

const name = '0005_cms_accounts.sql';
const projectRef = 'ljahvwxswrcxrgtbhfko';

async function migrate() {
  if (process.env.VERCEL_ENV !== 'production') return 'skipped';

  if (!process.env.DATABASE_URL) return 'missing-database-url';
  const database = new URL(process.env.DATABASE_URL);
  const isDirect = database.hostname === `db.${projectRef}.supabase.co`;
  const isPooler = database.hostname.endsWith('.pooler.supabase.com') && database.username.endsWith('.' + projectRef);
  if (!['postgres:', 'postgresql:'].includes(database.protocol) || (!isDirect && !isPooler)) {
    return 'database-target-mismatch';
  }
  for (const option of ['sslmode', 'sslcert', 'sslkey', 'sslrootcert']) database.searchParams.delete(option);

  const sql = await readFile(new URL('../drizzle/' + name, import.meta.url), 'utf8');
  const supabaseCa = await readFile(new URL('./supabase-prod-ca.crt', import.meta.url), 'utf8');
  const client = new pg.Client({
    connectionString: database.toString(),
    ssl: { rejectUnauthorized: true, ca: [...rootCertificates, supabaseCa] },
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
      return 'cms-tables-or-history-missing';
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
      stage = 'accounts-page';
      const db = { prepare: (query) => ({ all: async () => ({ results: (await client.query(query)).rows }) }) };
      let pageStatus;
      let pageHtml;
      const res = { writeHead: (status) => { pageStatus = status; }, end: (html) => { pageHtml = html; } };
      await handleCmsAccounts({ method: 'GET' }, res, new URL('https://fvn-ldp-cms.vercel.app/admin/accounts'),
        new Headers(), { db, session: { role: 'owner' }, ownerUsername: 'build-smoke-test' });
      if (pageStatus !== 200 || !pageHtml?.includes('Thêm quản trị viên') || !pageHtml.includes('Danh sách tài khoản')) {
        throw new Error('The owner account page could not read the production table.');
      }
      await client.query('commit');
      return rowCount ? 'already-applied-and-account-page-verified' : 'applied-and-account-page-verified';
    } catch (error) {
      await client.query('rollback').catch(() => {});
      throw error;
    }
  } catch (error) {
    const code = typeof error.code === 'string' && /^[A-Z0-9_]+$/.test(error.code) ? `-${error.code}` : '';
    return `failed-${stage}${code}`;
  } finally {
    await client.end().catch(() => {});
  }
}

const outcome = await migrate().catch(() => 'invalid-database-configuration');
console.log('Migration 0005 result: ' + outcome);
await writeFile(new URL('../public/fvn-release-check-84dc57b86b4c.txt', import.meta.url), outcome + '\n');
