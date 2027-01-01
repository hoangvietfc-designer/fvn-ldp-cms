// Public cache requests never carry cookies or query strings.
const origin = 'https://fvn-ldp-cms.vercel.app';
const publicPath = /^\/(?:|tin-tuc\/|(?:san-pham|tin-tuc|cong-trinh)\/[a-z0-9-]+\.html|assets\/[a-zA-Z0-9_-]+\.(?:webp|woff)|media\/[a-f0-9-]{36}|style\.css|(?:site|gallery|nav)\.js|robots\.txt|sitemap\.xml|api\/contact)$/;

// Only the primary HTTPS hostname handles CMS sessions.
const cmsPath = /^\/(?:(?:admin|cms|api\/cms)(?:\/[a-zA-Z0-9_.-]*)*|cms-login\.css)$/;
async function serveCms(request, url, session) {
  const { method } = request;
  const headers = new Headers();
  const write = method === 'POST';
  const denied = { 'Cache-Control': 'private, no-store' };
  if (write) {
    if (request.headers.get('Origin') !== url.origin || request.headers.get('Sec-Fetch-Site') === 'cross-site') {
      return new Response(null, { status: 403, headers: denied });
    }
    // Translate the browser origin only after validating it at the edge.
    headers.set('Origin', origin);
  } else if (method !== 'GET' && method !== 'HEAD') {
    return new Response(null, { status: 405, headers: denied });
  }
  for (const name of ['Content-Type', 'Accept', 'Sec-Fetch-Site']) {
    if (request.headers.has(name)) headers.set(name, request.headers.get(name));
  }
  if (session) headers.set('Cookie', session);
  const upstream = await fetch(origin + url.pathname + url.search, {
    method, headers, body: write ? request.body : undefined, redirect: 'manual', cache: 'no-store',
  });
  const response = new Response(upstream.body, upstream);
  const out = response.headers;
  out.set('Cache-Control', 'private, no-store');
  out.set('X-Robots-Tag', 'noindex, nofollow');
  const location = out.get('Location');
  if (location) {
    const target = new URL(location, origin + url.pathname);
    if (target.origin !== origin) return new Response(null, { status: 502, headers: denied });
    out.set('Location', url.origin + target.pathname + target.search + target.hash);
  }
  return response;
}

async function load(path, store, previous, ctx) {
  const response = await fetch(origin + path, { redirect: 'manual', signal: AbortSignal.timeout(8000) });
  if (response.status === 404 || response.status === 410) {
    if (previous) ctx.waitUntil(store.delete(path));
    return null;
  }
  if (response.status !== 200 || response.headers.has('set-cookie')) throw Error('Origin unavailable');
  const type = response.headers.get('content-type') || 'application/octet-stream';
  const value = await response.arrayBuffer();
  const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', value)), b => b.toString(16).padStart(2,'0')).join('');
  const metadata = { type, hash };
  if (previous?.hash !== hash || previous.type !== type) {
    ctx.waitUntil(store.put(path, value, { metadata }));
  }
  return { value, metadata };
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const primary = 'thegioilamsong.vn';
    if (url.hostname === 'www.' + primary || (url.hostname === primary && url.protocol !== 'https:')) {
      url.protocol = 'https:';
      url.host = primary;
      return Response.redirect(url.href, 301);
    }
    const path = url.pathname;
    if (url.hostname === primary) {
      const session = (request.headers.get('Cookie') || '').split(';').map(s => s.trim())
        .find(s => s.startsWith('fvn_cms_session='));
      const preview = publicPath.test(path) && url.searchParams.has('cms-preview');
      const privateMedia = session && path.startsWith('/media/') && publicPath.test(path);
      if (cmsPath.test(path) || preview || privateMedia) return serveCms(request, url, session);
    }
    if (!['GET','HEAD'].includes(request.method)) return new Response(null, { status: 405 });
    if (['/admin','/admin/','/cms','/cms/'].includes(path)) return Response.redirect('https://' + primary + '/admin', 302);
    if (!publicPath.test(path) || url.searchParams.has('cms-preview')) return new Response('Không tìm thấy trang', { status: 404 });
    const key = new Request(url.origin + path);
    const cache = caches.default;
    let result = await cache.match(key);
    if (!result) {
      const saved = await env.SITE.getWithMetadata(path, 'arrayBuffer');
      let item = saved;
      try {
        if (!saved.value || !path.startsWith('/media/')) item = await load(path, env.SITE, saved.metadata, ctx);
      } catch {
        if (!saved.value) return new Response('Tạm thời chưa tải được trang.', { status: 503 });
      }
      if (!item) return new Response('Không tìm thấy trang', { status: 404 });
      const type = item.metadata.type;
      const body = /html|xml|text\/plain/.test(type)
        ? new TextDecoder().decode(item.value).replaceAll(origin + '/', url.origin + '/') : item.value;
      result = new Response(body, { headers: {
        'Content-Type': type, 'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'public, max-age=0, s-maxage=' + (/^\/(media|assets)\//.test(path) ? 3600 : 120),
        ...(url.hostname === primary ? {} : { 'X-Robots-Tag': 'noindex' })
      } });
      ctx.waitUntil(cache.put(key, result.clone()));
    }
    return request.method === 'HEAD' ? new Response(null, { headers: result.headers }) : result;
  }
};
