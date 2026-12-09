const seoOrigin = 'https://fvn-tomato-economy.onecus-crm-9497.chatgpt.site';
const seoHiddenHeaders = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' };

function seoUrl(path, origin) {
  return new URL(path, origin || seoOrigin).href;
}

function seoPublishedPath(id) {
  if (id === 'home/landing') return '/';
  if (id === 'news/index') return cmsArticles;
  const [kind, slug] = id.split('/');
  const prefix = { product: cmsProducts, project: cmsProjects, article: cmsArticles }[kind];
  return prefix && cmsIdPattern.test(id) ? prefix + slug + '.html' : '';
}

function seoDate(value) {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString() : undefined;
}

async function seoDiscovery(request, env, pathname) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return json({ message: 'Phương thức không hợp lệ.' }, 405, 'GET, HEAD');
  }
  const isRobots = pathname === '/robots.txt';
  let body;
  if (isRobots) {
    body = 'User-agent: *\nDisallow: /api/\n\nSitemap: ' + seoUrl('/sitemap.xml', env.SEO_ORIGIN) + '\n';
  } else {
    const rows = await cmsRows(env);
    const dates = new Map(rows.map(row => [row.id, seoDate(row.published_at)]));
    const pages = ['news/index', ...cmsPublic(rows).keys()]
      .map(id => ({ path: seoPublishedPath(id), date: dates.get(id) }))
      .filter(page => page.path)
      .sort((left, right) => left.path.localeCompare(right.path));
    const entries = pages.map(({ path, date }) =>
      '  <url><loc>' + cmsEscape(seoUrl(path, env.SEO_ORIGIN)) + '</loc>' + (date ? '<lastmod>' + date + '</lastmod>' : '') + '</url>');
    body = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">', ...entries, '</urlset>', ''].join('\n');
  }
  return new Response(request.method === 'HEAD' ? null : body, { headers: {
    'Content-Type': isRobots ? 'text/plain; charset=utf-8' : 'application/xml; charset=utf-8',
    'Cache-Control': isRobots ? 'public, max-age=3600' : 'no-cache',
    'X-Content-Type-Options': 'nosniff',
  } });
}

function seoImage(src, origin) {
  return src && cmsImageAllowed(src) ? seoUrl(src, origin) : undefined;
}

function seoBreadcrumb(kind, url, doc, shared, home, origin) {
  const itemNames = { product: ['san-pham', 'Sản phẩm'], project: ['cong-trinh', 'Công trình'], article: ['tin-tuc', 'Tin tức'] };
  const [anchor, name] = itemNames[kind];
  const categoryPath = kind === 'article' ? cmsArticles : '/#' + anchor;
  const category = seoUrl(categoryPath, origin);
  const navName = shared.navLinks.find(link => link.href === categoryPath)?.label ?? name;
  const items = [{ name: shared.breadcrumbHome, item: seoUrl('/', origin) }];
  if (kind === 'article' || !cmsHomeTargets(home.layout).has(anchor)) items.push({ name: navName, item: category });
  items.push({ name: doc.title, item: url });
  return {
    '@type': 'BreadcrumbList',
    '@id': url + '#breadcrumb',
    itemListElement: items.map((item, index) => ({ '@type': 'ListItem', position: index + 1, ...item })),
  };
}

function seoSchema({ kind, url, title, summary, image, doc, shared, home, modified, origin }) {
  const organization = { '@id': seoUrl('/#organization', origin) };
  const website = { '@id': seoUrl('/#website', origin) };
  const page = {
    '@type': 'WebPage', '@id': url + '#webpage', url, name: title, description: summary,
    inLanguage: 'vi', isPartOf: website, ...(image ? { image } : {}),
  };
  if (kind === 'home') {
    const logo = seoImage(shared.brandLogo, origin);
    return [
      {
        '@type': 'Organization', ...organization, name: shared.brandName, url,
        telephone: home.phone, ...(logo ? { logo } : {}),
      },
      { '@type': 'WebSite', ...website, name: shared.brandName, url, inLanguage: 'vi', publisher: organization },
      page,
    ];
  }
  if (kind === 'news') return [{ ...page, '@type': 'CollectionPage' }];
  const breadcrumb = seoBreadcrumb(kind, url, doc, shared, home, origin);
  const graph = [{ ...page, breadcrumb: { '@id': breadcrumb['@id'] } }, breadcrumb];
  if (kind === 'product') {
    graph.push({
      '@type': 'Product', '@id': url + '#product', url, name: doc.title, description: doc.summary,
      material: doc.material, brand: organization, ...(image ? { image } : {}),
    });
  }
  if (kind === 'article') {
    graph.push({
      '@type': 'Article', '@id': url + '#article', headline: doc.title, description: doc.summary,
      articleSection: doc.category, inLanguage: 'vi', publisher: organization,
      mainEntityOfPage: { '@id': page['@id'] }, ...(modified ? { dateModified: modified } : {}),
      ...(image ? { image } : {}),
    });
  }
  return graph;
}

function seoPageHead(html, context) {
  const { kind, id, title, summary, doc, shared, origin } = context;
  const url = seoUrl(seoPublishedPath(id), origin);
  const image = seoImage(doc.image, origin);
  const alt = kind === 'home' ? doc.heroAlt : doc.imageAlt;
  const social = {
    'og:type': kind === 'article' ? 'article' : 'website',
    'og:site_name': shared.brandName,
    'og:locale': 'vi_VN',
    'og:title': title,
    'og:description': summary,
    'og:url': url,
    ...(image ? { 'og:image': image, 'og:image:alt': alt || title } : {}),
  };
  const meta = Object.entries(social).map(([property, value]) =>
    '<meta property="' + property + '" content="' + cmsEscape(value) + '">');
  const schema = JSON.stringify({ '@context': 'https://schema.org', '@graph': seoSchema({ ...context, url, image }) })
    .replace(/</g, '\\u003c');
  return html.replace('</head>', () => [
    '<link rel="canonical" href="' + cmsEscape(url) + '">',
    ...meta,
    '<meta name="twitter:card" content="' + (image ? 'summary_large_image' : 'summary') + '">',
    '<script type="application/ld+json">' + schema + '</script>',
    '</head>',
  ].join('\n  '));
}
