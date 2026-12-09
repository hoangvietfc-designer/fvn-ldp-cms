import { changeCmsAccount, listCmsAccounts } from './cms-accounts.js';
import { cmsFormHeaders, cmsLogoutPath, isCmsSameOrigin, readCmsForm, redirectToCms } from './cms-login.js';

export const cmsAccountsPath = '/admin/accounts';
const notices = new Map([
  ['created', 'Đã thêm tài khoản quản trị.'],
  ['reset', 'Đã đặt lại mật khẩu và kết thúc các phiên đăng nhập cũ.'],
  ['disable', 'Đã vô hiệu hóa tài khoản và kết thúc các phiên đăng nhập cũ.'],
  ['enable', 'Đã kích hoạt lại tài khoản.'],
]);

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}

function accountRow(account) {
  const id = escapeHtml(account.id);
  const username = escapeHtml(account.username);
  return `<li class="cms-account-row">
    <div class="cms-account-name"><strong>${username}</strong>
      <span>Quản trị viên · ${account.active ? 'Đang hoạt động' : 'Đã vô hiệu hóa'}</span>
    </div>
    <div class="cms-account-actions">
      <form method="post" action="${cmsAccountsPath}">
        <input type="hidden" name="id" value="${id}">
        <button class="button button-outline" name="action" value="${account.active ? 'disable' : 'enable'}">${account.active ? 'Vô hiệu hóa' : 'Kích hoạt lại'}</button>
      </form>
      <details>
        <summary class="text-link">Đặt lại mật khẩu</summary>
        <form method="post" action="${cmsAccountsPath}" class="cms-account-form">
          <input type="hidden" name="id" value="${id}">
          <label class="cms-field">Mật khẩu mới
            <input type="password" name="password" autocomplete="new-password" minlength="12" maxlength="128" required>
          </label>
          <button class="button button-primary" name="action" value="reset">Lưu mật khẩu</button>
        </form>
      </details>
    </div>
  </li>`;
}

function accountsPage(req, res, { ownerUsername, accounts = [], status = 200, error = '', notice = '' }) {
  res.writeHead(status, cmsFormHeaders);
  if (req.method === 'HEAD') return res.end();
  const content = status === 503 ? '' : `
    <section class="cms-account-section" aria-labelledby="cms-account-add">
      <h2 id="cms-account-add">Thêm quản trị viên</h2>
      <p>Quản trị viên có thể chỉnh sửa và xuất bản nội dung website.</p>
      <form method="post" action="${cmsAccountsPath}" class="cms-account-form">
        <label class="cms-field">Tên đăng nhập
          <input name="username" autocomplete="off" autocapitalize="none" spellcheck="false" minlength="3" maxlength="40" pattern="[A-Za-z0-9][A-Za-z0-9._\\-]{2,39}" required>
        </label>
        <label class="cms-field">Mật khẩu (ít nhất 12 ký tự)
          <input name="password" type="password" autocomplete="new-password" minlength="12" maxlength="128" required>
        </label>
        <button class="button button-primary" name="action" value="create">Thêm quản trị viên</button>
      </form>
    </section>
    <section class="cms-account-section" aria-labelledby="cms-account-list">
      <h2 id="cms-account-list">Danh sách tài khoản</h2>
      <ul class="cms-account-list">
        <li class="cms-account-row"><div class="cms-account-name"><strong>${escapeHtml(ownerUsername)}</strong><span>Chủ sở hữu · Đang hoạt động</span></div></li>
        ${accounts.map(accountRow).join('')}
      </ul>
    </section>`;
  res.end(`<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Tài khoản CMS · FVN</title>
  <link rel="stylesheet" href="/style.css">
  <link rel="stylesheet" href="/cms/admin.css">
</head>
<body class="cms-body">
  <header class="cms-header">
    <a href="/admin" class="cms-brand" aria-label="Trang quản trị FVN"><span>FVN</span><span>Quản trị nội dung</span></a>
    <div class="cms-header-actions">
      <a class="button button-outline" href="/admin">Về CMS</a>
      <form method="post" action="${cmsLogoutPath}"><button class="text-link" type="submit">Đăng xuất</button></form>
    </div>
  </header>
  <main class="cms-accounts shell">
    <h1>Tài khoản CMS</h1>
    ${error ? `<p class="cms-account-message" role="alert">${escapeHtml(error)}</p>` : ''}
    ${notice ? `<p class="cms-account-message" role="status">${escapeHtml(notice)}</p>` : ''}
    ${content}
  </main>
</body>
</html>`);
}

export async function handleCmsAccounts(req, res, url, headers, { db, session, ownerUsername }) {
  if (!session) return redirectToCms(res, '/admin/login');
  if (session.role !== 'owner' || (req.method === 'POST' && !isCmsSameOrigin(headers, url))) {
    res.writeHead(403, { 'Cache-Control': 'no-store', 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Chỉ chủ sở hữu CMS có quyền thực hiện thao tác này.');
  }
  if (!['GET', 'HEAD', 'POST'].includes(req.method)) {
    res.writeHead(405, { 'Cache-Control': 'no-store', Allow: 'GET, HEAD, POST' });
    return res.end();
  }

  try {
    let outcome = {};
    if (req.method === 'POST') {
      const form = await readCmsForm(req, headers);
      outcome = form ? await changeCmsAccount(db, form, ownerUsername)
        : { status: 400, error: 'Không thể đọc thông tin tài khoản.' };
      if (outcome.notice) return redirectToCms(res, cmsAccountsPath + '?notice=' + outcome.notice);
    }
    const accounts = await listCmsAccounts(db);
    const notice = notices.get(url.searchParams.get('notice')) ?? '';
    return accountsPage(req, res, { ownerUsername, accounts, notice, ...outcome });
  } catch (error) {
    console.error('CMS account operation failed', error.code ?? error.name);
    return accountsPage(req, res, {
      ownerUsername,
      status: 503,
      error: 'Tạm thời chưa thể quản lý tài khoản CMS. Vui lòng thử lại sau.',
    });
  }
}
