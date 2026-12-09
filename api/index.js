import { Readable } from 'node:stream';
import { createEnv } from '../server/pg-env.js';

let workerPromise;
function loadWorker() {
  if (!workerPromise) workerPromise = import('../dist/server/index.js').then((module) => module.default);
  return workerPromise;
}

const adminEmail = process.env.CMS_ADMIN_EMAIL || 'owner@fvn.local';
const env = createEnv({ adminEmail, initialEditorInvite: process.env.CMS_INITIAL_EDITOR_INVITE });

// Tạm thời: gate Basic Auth thay cho "Sign in with ChatGPT" (chỉ tồn tại trên nền tảng Sites).
// Việc này phải được thay bằng xác thực thật khi lên VPS — xem docs/SRS.md mục 5.
const publicCmsPaths = new Set(['/cms/invite.js', '/cms/admin.css', '/api/cms/public-preview']);

function needsOwnerAuth(pathname) {
  if (publicCmsPaths.has(pathname)) return false;
  if (pathname === '/admin' || pathname === '/admin/') return true;
  if (pathname === '/cms' || pathname.startsWith('/cms/')) return true;
  if (pathname.startsWith('/api/cms')) return true;
  return false;
}

function checkBasicAuth(headers) {
  const header = headers.get('authorization') || '';
  const match = /^Basic\s+(.+)$/i.exec(header);
  if (!match) return false;
  let decoded;
  try {
    decoded = Buffer.from(match[1], 'base64').toString('utf8');
  } catch {
    return false;
  }
  const sep = decoded.indexOf(':');
  const user = sep >= 0 ? decoded.slice(0, sep) : decoded;
  const pass = sep >= 0 ? decoded.slice(sep + 1) : '';
  return user === (process.env.CMS_ADMIN_USER || 'fvn-owner') && pass === process.env.CMS_ADMIN_PASSWORD;
}

export default async function handler(req, res) {
  const host = req.headers.host || 'localhost';
  const url = new URL(req.url, `https://${host}`);
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (Array.isArray(value)) headers.set(key, value.join(', '));
    else if (value != null) headers.set(key, String(value));
  }

  if (needsOwnerAuth(url.pathname)) {
    if (!process.env.CMS_ADMIN_PASSWORD) {
      res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('CMS chưa cấu hình CMS_ADMIN_PASSWORD trên môi trường này.');
      return;
    }
    if (!checkBasicAuth(headers)) {
      res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="FVN CMS"', 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Cần đăng nhập để vào CMS.');
      return;
    }
    headers.set('oai-authenticated-user-id', 'fvn-vercel-owner');
    headers.set('oai-authenticated-user-email', adminEmail);
  }

  const init = { method: req.method, headers };
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    init.body = Readable.toWeb(req);
    init.duplex = 'half';
  }

  try {
    const worker = await loadWorker();
    const response = await worker.fetch(new Request(url, init), env);
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch (error) {
    console.error(error);
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Lỗi máy chủ.');
  }
}
