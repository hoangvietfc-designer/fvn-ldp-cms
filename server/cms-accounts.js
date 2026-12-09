import { randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const deriveKey = promisify(scrypt);
const usernamePattern = /^[a-z0-9][a-z0-9._-]{2,39}$/;
const accountIdPattern = /^[a-f0-9-]{36}$/;
const keyLength = 64;

export function normalizeCmsUsername(value) {
  return (value ?? '').trim().toLowerCase();
}

export function isCmsUsername(value) {
  return usernamePattern.test(value);
}

export function isCmsPassword(value) {
  return typeof value === 'string' && value.length >= 12 && value.length <= 128;
}

async function passwordKey(password, salt) {
  return deriveKey(password, salt, keyLength, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
}

async function passwordFields(password) {
  const salt = randomBytes(16).toString('hex');
  return [salt, (await passwordKey(password, salt)).toString('hex')];
}

export async function authenticateCmsAccount(db, username, password) {
  if (!isCmsUsername(username) || !isCmsPassword(password)) return null;
  let account;
  try {
    account = await db.prepare(
      'SELECT id, username, active, session_version, password_salt, password_hash FROM cms_private.accounts WHERE username = ?',
    ).bind(username).first();
  } catch (error) {
    if (error.code === '42P01') return null;
    throw error;
  }
  const candidate = await passwordKey(password, account?.password_salt ?? '0'.repeat(32));
  const stored = account ? Buffer.from(account.password_hash, 'hex') : Buffer.alloc(keyLength);
  const valid = stored.length === keyLength && timingSafeEqual(candidate, stored);
  if (!valid || !account?.active) return null;
  return { id: account.id, username: account.username, version: account.session_version, role: 'admin' };
}

export async function loadCmsAccountSession(db, id, version) {
  const account = await db.prepare(
    'SELECT username, session_version FROM cms_private.accounts WHERE id = ? AND active = TRUE',
  ).bind(id).first();
  return account?.session_version === version ? { id, username: account.username, version, role: 'admin' } : null;
}

export async function listCmsAccounts(db) {
  const { results } = await db.prepare('SELECT id, username, active FROM cms_private.accounts ORDER BY username').all();
  return results;
}

export async function changeCmsAccount(db, form, ownerUsername) {
  const action = form.get('action');
  const password = form.get('password');
  if (action === 'create') {
    const username = normalizeCmsUsername(form.get('username'));
    if (!isCmsUsername(username)) return { status: 400, error: 'Tên đăng nhập phải có từ 3 đến 40 ký tự, gồm chữ không dấu, số, dấu chấm, gạch dưới hoặc gạch ngang.' };
    if (username === normalizeCmsUsername(ownerUsername)) return { status: 409, error: 'Tên đăng nhập này đang được chủ sở hữu sử dụng.' };
    if (!isCmsPassword(password)) return { status: 400, error: 'Mật khẩu phải có từ 12 đến 128 ký tự.' };
    const [salt, hash] = await passwordFields(password);
    const { meta } = await db.prepare(
      'INSERT INTO cms_private.accounts (id, username, password_salt, password_hash) VALUES (?, ?, ?, ?) ON CONFLICT (username) DO NOTHING',
    ).bind(randomUUID(), username, salt, hash).run();
    return meta.changes ? { notice: 'created' } : { status: 409, error: 'Tên đăng nhập này đã được sử dụng.' };
  }

  const id = form.get('id');
  if (!id || !accountIdPattern.test(id)) return { status: 400, error: 'Tài khoản không hợp lệ.' };
  if (action === 'reset') {
    if (!isCmsPassword(password)) return { status: 400, error: 'Mật khẩu mới phải có từ 12 đến 128 ký tự.' };
    const [salt, hash] = await passwordFields(password);
    const { meta } = await db.prepare(
      'UPDATE cms_private.accounts SET password_salt = ?, password_hash = ?, session_version = session_version + 1 WHERE id = ?',
    ).bind(salt, hash, id).run();
    return meta.changes ? { notice: 'reset' } : { status: 404, error: 'Không tìm thấy tài khoản.' };
  }
  if (action !== 'disable' && action !== 'enable') return { status: 400, error: 'Thao tác không hợp lệ.' };

  const active = action === 'enable';
  const { meta } = await db.prepare(
    'UPDATE cms_private.accounts SET active = ?, session_version = session_version + 1 WHERE id = ? AND active <> ?',
  ).bind(active, id, active).run();
  if (meta.changes) return { notice: action };
  const exists = await db.prepare('SELECT id FROM cms_private.accounts WHERE id = ?').bind(id).first();
  return exists ? { notice: action } : { status: 404, error: 'Không tìm thấy tài khoản.' };
}
