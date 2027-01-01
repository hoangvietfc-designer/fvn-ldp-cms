import { Readable } from 'node:stream';
import { cmsAccountsPath, handleCmsAccounts } from '../server/cms-accounts-page.js';
import { cmsLoginPath, cmsLogoutPath, handleCmsLogin, isCmsSameOrigin, readCmsSession, redirectToCms } from '../server/cms-login.js';
import { createEnv } from '../server/pg-env.js';

let workerPromise;
function loadWorker() {
  if (!workerPromise) workerPromise = import('../dist/server/index.js').then((module) => module.default);
  return workerPromise;
}

const adminEmail = process.env.CMS_ADMIN_EMAIL || 'owner@fvn.local';
const env = createEnv({ adminEmail, initialEditorInvite: process.env.CMS_INITIAL_EDITOR_INVITE });
env.SEO_ORIGIN = process.env.SITE_ORIGIN || 'https://fvn-ldp-cms.vercel.app';

const publicCmsPaths = new Set(['/cms/invite.js', '/cms/admin.css', '/api/cms/public-preview']);
const adminPagePaths = new Set(['/admin', '/admin/', '/cms', '/cms/', '/cms/index.html']);

function requiresCmsAuth(pathname) {
  if (publicCmsPaths.has(pathname)) return false;
  if (adminPagePaths.has(pathname)) return true;
  if (pathname === '/cms' || pathname.startsWith('/cms/')) return true;
  if (pathname.startsWith('/api/cms')) return true;
  return false;
}

function checkBasicAuth(headers, username, password) {
  if (!password) return false;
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
  return user === username && pass === password;
}

export default async function handler(req, res) {
  const host = req.headers.host || 'localhost';
  const protocol = process.env.VERCEL || req.socket?.encrypted ? 'https' : 'http';
  const url = new URL(req.url, `${protocol}://${host}`);
  // The production CMS now writes only to Cloudflare D1.
  if (process.env.VERCEL_ENV === 'production') {
    if (!['GET', 'HEAD'].includes(req.method)) {
      res.writeHead(409, { 'Cache-Control': 'no-store', 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ message: 'Vui lòng mở https://thegioilamsong.vn/admin để chỉnh sửa.' }));
    }
    if (/^\/(admin|cms)(\/|$)/.test(url.pathname)) {
      res.writeHead(302, { Location: 'https://thegioilamsong.vn/admin', 'Cache-Control': 'no-store' });
      return res.end();
    }
  }
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (Array.isArray(value)) headers.set(key, value.join(', '));
    else if (value != null) headers.set(key, String(value));
  }

  headers.delete('oai-authenticated-user-id');
  headers.delete('oai-authenticated-user-email');

  try {
    const username = process.env.CMS_ADMIN_USER || 'fvn-owner';
    const password = process.env.CMS_ADMIN_PASSWORD;
    const protectedRoute = requiresCmsAuth(url.pathname);
    const accountsPage = url.pathname === cmsAccountsPath;
    const optionalAuth = ['GET', 'HEAD'].includes(req.method) &&
      (url.searchParams.has('cms-preview') || url.pathname.startsWith('/media/'));
    const session = protectedRoute || accountsPage || optionalAuth || url.pathname === cmsLoginPath
      ? await readCmsSession(headers, password, env.DB)
      : null;
    if (url.pathname === cmsLoginPath || url.pathname === cmsLogoutPath) {
      return await handleCmsLogin(req, res, url, headers, { username, password, session, db: env.DB });
    }
    if (accountsPage) {
      return await handleCmsAccounts(req, res, url, headers, { db: env.DB, session, ownerUsername: username });
    }
    const authorized = (protectedRoute || optionalAuth) && (session || checkBasicAuth(headers, username, password));
    if (protectedRoute) {
      if (!authorized) {
        if (adminPagePaths.has(url.pathname) && ['GET', 'HEAD'].includes(req.method)) {
          return redirectToCms(res, cmsLoginPath);
        }
        res.writeHead(password ? 401 : 503, {
          'Cache-Control': 'no-store',
          'Content-Type': 'application/json; charset=utf-8',
        });
        return res.end(JSON.stringify({ message: password
          ? 'Phiên đăng nhập đã hết hạn hoặc chưa được xác thực. Vui lòng đăng nhập tại /admin.'
          : 'CMS chưa sẵn sàng. Vui lòng liên hệ quản trị viên.',
        }));
      }
      if (session && !['GET', 'HEAD', 'OPTIONS'].includes(req.method) && !isCmsSameOrigin(headers, url)) {
        res.writeHead(403, { 'Cache-Control': 'no-store', 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ message: 'Yêu cầu không hợp lệ.' }));
      }
    }
    if (authorized) {
      const admin = session?.role === 'admin';
      headers.set('oai-authenticated-user-id', admin ? session.id : 'fvn-vercel-owner');
      headers.set('oai-authenticated-user-email', admin ? `${session.username}@fvn.local` : adminEmail);
    }

    const init = { method: req.method, headers };
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      init.body = Readable.toWeb(req);
      init.duplex = 'half';
    }
    const worker = await loadWorker();
    const requestEnv = session ? { ...env, CMS_SESSION_ROLE: session.role } : env;
    const response = await worker.fetch(new Request(url, init), requestEnv);
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch (error) {
    console.error(error);
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Lỗi máy chủ.');
  }
}
