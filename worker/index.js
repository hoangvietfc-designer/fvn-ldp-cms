const requestLimit = 8192;
const requestIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function json(data, status = 200, allowedMethods) {
  const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
  if (allowedMethods) headers.Allow = allowedMethods;
  return Response.json(data, { status, headers });
}

async function readJsonBody(request, limit = requestLimit) {
  if (!request.body || Number(request.headers.get('Content-Length')) > limit) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let body = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      return null;
    }
    body += decoder.decode(value, { stream: true });
  }

  try {
    return JSON.parse(body + decoder.decode());
  } catch {
    return null;
  }
}

const cmsAdminPaths = new Set(['/admin', '/admin/', '/cms', '/cms/', '/cms/index.html']);
const cmsInvitePages = new Set([cmsInvitePath, cmsInvitePath + '/']);
const cmsPublicAssets = new Set(['/cms/invite.js', '/cms/admin.css']);
const cmsPreviewPaths = new Set(['/admin/preview', '/admin/preview/']);
const cmsPreviewAssets = new Map([
  ['/admin/preview.js', '/cms/admin.js'],
  ['/admin/preview-rich.js', '/cms/article-editor.js'],
]);

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/index.html' && ['GET', 'HEAD'].includes(request.method)) {
      return new Response(null, { status: 308, headers: { Location: '/' + url.search } });
    }
    if (['/tin-tuc', '/tin-tuc/_list.html'].includes(url.pathname) && ['GET', 'HEAD'].includes(request.method)) {
      return new Response(null, { status: 308, headers: { Location: cmsArticles + url.search } });
    }
    if (url.pathname === '/robots.txt' || url.pathname === '/sitemap.xml') {
      try {
        return await seoDiscovery(request, env, url.pathname);
      } catch (error) {
        console.error('SEO discovery read failed', error.name);
        return new Response('Tạm thời chưa tải được sitemap.', { status: 503, headers: { 'Cache-Control': 'no-store' } });
      }
    }
    if (url.pathname === '/api/cms' || url.pathname.startsWith('/api/cms/')) {
      try {
        return await cmsApi(request, env, url);
      } catch (error) {
        console.error('CMS request failed', error.name);
        return json({ message: 'CMS tạm thời không xử lý được yêu cầu.' }, 503);
      }
    }
    if (url.pathname.startsWith('/media/')) {
      try {
        return await cmsMedia(request, env, url.pathname);
      } catch (error) {
        console.error('CMS media read failed', error.name);
        return new Response('Ảnh tạm thời không tải được.', { status: 503 });
      }
    }
    const adminIndex = cmsAdminPaths.has(url.pathname);
    const invitePage = cmsInvitePages.has(url.pathname);
    const previewPage = cmsPreviewPaths.has(url.pathname);
    const cmsAsset = url.pathname.startsWith('/cms/');
    if ((adminIndex || cmsAsset) && !cmsPublicAssets.has(url.pathname)) {
      const headers = seoHiddenHeaders;
      if (adminIndex && !cmsIdentity(request) && (request.method === 'GET' || request.method === 'HEAD')) {
        return new Response(null, { status: 303, headers: { ...headers, Location: cmsSignInPath('/admin') } });
      }
      try {
        if (!await cmsRole(request, env)) {
          return new Response('Tài khoản này chưa có quyền vào CMS FVN. Hãy dùng link mời do chủ sở hữu gửi.', { status: 403, headers });
        }
      } catch (error) {
        console.error('CMS access check failed', error.name);
        return new Response('Tạm thời chưa thể kiểm tra quyền CMS.', { status: 503, headers });
      }
    }
    if (url.pathname === '/api/contact/requests') {
      const { phone } = await cmsContact(env);
      return json({ message: 'Vui lòng liên hệ FVN qua hotline.', phone }, 410);
    }
    if (url.pathname === '/api/contact') {
      return request.method === 'GET'
        ? json(await cmsContact(env))
        : json({ message: 'Phương thức không hợp lệ.' }, 405, 'GET');
    }

    try {
      const published = await cmsPage(request, env, url.pathname);
      if (published) return published;
    } catch (error) {
      console.error('CMS page read failed', error.name);
      return new Response('Nội dung tạm thời không tải được. Vui lòng thử lại.', { status: 503 });
    }

    const route = adminIndex || previewPage ? '/cms/index.html' : invitePage ? '/cms/invite.html'
      : cmsPreviewAssets.get(url.pathname) ?? (url.pathname === '/' ? '/index.html' : url.pathname);
    const asset = Object.hasOwn(assetIndex, route) ? assetIndex[route] : null;
    if (!asset) return new Response('Không tìm thấy trang.', { status: 404 });
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('Phương thức không hợp lệ.', { status: 405, headers: { Allow: 'GET, HEAD' } });
    }

    const headers = {
      'Content-Type': asset.type,
      'Cache-Control': route.startsWith('/cms/') ? 'private, no-store' : route.startsWith('/assets/') ? 'public, max-age=600' : 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    };
    if (route.startsWith('/cms/')) {
      headers['Referrer-Policy'] = 'no-referrer';
      headers['X-Robots-Tag'] = seoHiddenHeaders['X-Robots-Tag'];
    }
    if (previewPage && request.method === 'GET') {
      const html = cmsRawPage(route)
        .replace('<title>CMS FVN</title>', '<title>Xem thử CMS FVN</title>')
        .replace('<body class="cms-body">', '<body class="cms-body" data-cms-preview>')
        .replace('src="/cms/admin.js"', 'src="/admin/preview.js"')
        .replace('href="/admin" class="cms-brand"', 'href="/admin/preview" class="cms-brand"')
        .replace('data-preview-banner hidden', 'data-preview-banner');
      return new Response(html, { headers });
    }
    if (adminIndex && env.CMS_SESSION_ROLE && request.method === 'GET') {
      headers['Referrer-Policy'] = 'same-origin';
      const html = cmsRawPage(route)
        .replace('<!--cms-accounts-->', env.CMS_SESSION_ROLE === 'owner'
          ? '<a class="text-link" href="/admin/accounts">Tài khoản CMS</a>' : '')
        .replace(
          '<!--cms-sign-out-->',
          '<form method="post" action="/admin/logout"><button class="text-link" type="submit">Đăng xuất</button></form>',
        );
      return new Response(html, { headers });
    }
    const bytes = request.method === 'HEAD' ? null : Uint8Array.from(atob(asset.content), (character) => character.charCodeAt(0));
    return new Response(bytes, { headers });
  },
};
