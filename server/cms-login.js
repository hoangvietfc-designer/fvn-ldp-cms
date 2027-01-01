import { createHash, createHmac, randomBytes, timingSafeEqual, scryptSync } from 'node:crypto';
import { Readable } from 'node:stream';
import { authenticateCmsAccount, loadCmsAccountSession, normalizeCmsUsername } from './cms-accounts.js';

export const cmsLoginPath = '/admin/login';
export const cmsLogoutPath = '/admin/logout';
const cookieName = 'fvn_cms_session';
const sessionSeconds = 8 * 60 * 60;
const formLimit = 4096;
const privateHeaders = {
  'Cache-Control': 'private, no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow',
};
export const cmsFormHeaders = {
  ...privateHeaders,
  'Content-Type': 'text/html; charset=utf-8',
  'Referrer-Policy': 'same-origin',
  'Content-Security-Policy': "default-src 'none'; style-src 'self'; font-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
};

function sameValue(left, right) {
  const digest = (value) => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(left), digest(right));
}

function signSession(value, password) {
  const secret = process.env.CMS_SESSION_SECRET || password;
  return createHmac('sha256', secret)
    .update(JSON.stringify(['fvn-cms-session-v1', password, value]))
    .digest('base64url');
}

function sessionCookie(value, maxAge) {
  const secure = process.env.VERCEL || process.env.NODE_ENV === 'production' ? '; Secure' : '';
  return `${cookieName}=${value}; Max-Age=${maxAge}; Path=/; HttpOnly; SameSite=Lax${secure}`;
}

export async function readCmsSession(headers, password, db) {
  if (!password) return null;
  const cookie = (headers.get('cookie') || '').split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(cookieName + '='));
  const token = cookie?.slice(cookieName.length + 1);
  const match = /^((\d{10})\.[a-f0-9]{32}(?:\.([a-f0-9-]{36})\.(\d{1,10}))?)\.([\w-]{43})$/.exec(token || '');
  if (!match) return null;
  const [, value, expiry, id, version, signature] = match;
  if (Number(expiry) <= Math.floor(Date.now() / 1000) || !sameValue(signature, signSession(value, password))) return null;
  if (!id) return { role: 'owner' };
  return loadCmsAccountSession(db, id, Number(version));
}

export function isCmsSameOrigin(headers, url) {
  return headers.get('sec-fetch-site') !== 'cross-site' && headers.get('origin') === url.origin;
}

export function redirectToCms(res, location, cookie) {
  const headers = { ...privateHeaders, Location: location };
  if (cookie) headers['Set-Cookie'] = cookie;
  res.writeHead(303, headers);
  res.end();
}

function loginPage(req, res, { status = 200, error = '', disabled = false } = {}) {
  const errorId = error ? ' aria-describedby="login-error"' : '';
  res.writeHead(status, cmsFormHeaders);
  if (req.method === 'HEAD') return res.end();
  res.end(`<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#f5f1e8">
  <title>Đăng nhập · CMS FVN</title>
  <link rel="stylesheet" href="/style.css">
  <link rel="stylesheet" href="/cms-login.css">
</head>
<body class="login-body">
  <main class="login-layout">
    <div class="login-panel">
      <a class="brand" href="/" aria-label="FVN, về website">
        <span class="brand-mark" aria-hidden="true"><i></i><i></i><i></i></span><strong>FVN</strong>
      </a>
      <section class="login-content" aria-labelledby="login-title">
        <h1 id="login-title">Đăng nhập CMS</h1>
        <p class="login-intro">Quản trị nội dung website FVN.</p>
        ${error ? `<p class="login-error" id="login-error" role="alert">${error}</p>` : ''}
        ${disabled ? '' : `<form class="login-form" action="${cmsLoginPath}" method="post"${errorId}>
          <label for="login-user">Tên đăng nhập</label>
          <input id="login-user" name="username" type="text" autocomplete="username" autocapitalize="none" spellcheck="false" required>
          <label for="login-password">Mật khẩu</label>
          <input id="login-password" name="password" type="password" autocomplete="current-password" required>
          <button class="button button-primary" type="submit">Đăng nhập</button>
        </form>`}
      </section>
      <a class="text-link login-back" href="/">Về website FVN</a>
    </div>
    <div class="login-image" aria-hidden="true"></div>
  </main>
</body>
</html>`);
}

export async function readCmsForm(req, headers) {
  if (headers.get('content-type')?.split(';')[0].trim() !== 'application/x-www-form-urlencoded'
      || Number(headers.get('content-length')) > formLimit) return null;
  const reader = (req.body?.getReader ? req.body : Readable.toWeb(req)).getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return new URLSearchParams(Buffer.concat(chunks).toString('utf8'));
      size += value.byteLength;
      if (size > formLimit) return null;
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
}

export async function handleCmsLogin(req, res, url, headers, { username, password, session, db, owner }) {
  const logout = url.pathname === cmsLogoutPath;
  if (!logout && (req.method === 'GET' || req.method === 'HEAD')) {
    if (session) return redirectToCms(res, '/admin');
    if (password) return loginPage(req, res);
    return loginPage(req, res, {
      status: 503,
      error: 'CMS chưa sẵn sàng. Vui lòng liên hệ quản trị viên.',
      disabled: true,
    });
  }
  if (req.method !== 'POST') {
    res.writeHead(405, { ...privateHeaders, Allow: logout ? 'POST' : 'GET, HEAD, POST' });
    return res.end();
  }
  if (!isCmsSameOrigin(headers, url)) {
    res.writeHead(403, { ...privateHeaders, 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Yêu cầu không hợp lệ.');
  }
  if (logout) return redirectToCms(res, cmsLoginPath, sessionCookie('', 0));
  if (!password) {
    return loginPage(req, res, {
      status: 503,
      error: 'CMS chưa sẵn sàng. Vui lòng liên hệ quản trị viên.',
      disabled: true,
    });
  }
  const form = await readCmsForm(req, headers);
  if (!form) return loginPage(req, res, { status: 400, error: 'Không thể đọc thông tin đăng nhập.' });
  const enteredName = form.get('username') ?? '';
  const enteredPassword = form.get('password') ?? '';
  const accountName = normalizeCmsUsername(enteredName);
  const isOwnerName = accountName === normalizeCmsUsername(username);
  const matchesOwner = () => owner
    ? timingSafeEqual(scryptSync(enteredPassword, owner.salt, 64, { N: 32768, r: 8, p: 1, maxmem: 67108864 }), Buffer.from(owner.verifier, 'hex'))
    : sameValue(enteredPassword, password);
  const identity = isOwnerName
    ? (sameValue(enteredName, username) && matchesOwner() ? { role: 'owner' } : null)
    : await authenticateCmsAccount(db, accountName, enteredPassword);
  if (!identity) {
    return loginPage(req, res, { status: 401, error: 'Tên đăng nhập hoặc mật khẩu chưa đúng. Vui lòng thử lại.' });
  }
  const expires = Math.floor(Date.now() / 1000) + sessionSeconds;
  const account = identity.role === 'admin' ? `.${identity.id}.${identity.version}` : '';
  const value = `${expires}.${randomBytes(16).toString('hex')}${account}`;
  return redirectToCms(res, '/admin', sessionCookie(`${value}.${signSession(value, password)}`, sessionSeconds));
}
