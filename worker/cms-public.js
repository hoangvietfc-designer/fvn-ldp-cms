const cmsProjects = '/cong-trinh/';
const cmsArticles = '/tin-tuc/';
const cmsProducts = '/san-pham/';
const cmsShared = 'settings/site';

function cmsEscape(value = '') {
  return String(value).replace(/[&<>"']/g, ch => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[ch]));
}

function cmsReplace(html, fields) {
  return html.replace(/<!--cms:([\w]+)-->([\s\S]*?)<!--\/cms:\1-->/g, (section, key) =>
    Object.hasOwn(fields, key) && fields[key] !== undefined ? fields[key] : section);
}

function cmsLink(html, marker, href) {
  return html.replace(/<a\b[^>]*>/g, tag => tag.includes(' ' + marker)
    ? tag.replace(/href="[^"]*"/, () => 'href="' + cmsEscape(href) + '"') : tag);
}

function cmsDocument(title, summary, html) {
  return html.replace(/<title>[\s\S]*?<\/title>/i, () => '<title>' + cmsEscape(title) + '</title>')
    .replace(/(<meta name="description" content=")[^"]*(")/i, (_, start, end) => start + cmsEscape(summary) + end);
}

function cmsRawPage(path) {
  const asset = assetIndex[path];
  return new TextDecoder().decode(Uint8Array.from(atob(asset.content), char => char.charCodeAt(0)));
}

function cmsPicture(src, alt = '', priority = false, marker = '') {
  if (!src) return '';
  return `<img src="${cmsEscape(src)}" alt="${cmsEscape(alt)}" ${priority ? 'fetchpriority="high"' : 'loading="lazy"'}${marker ? ' ' + marker : ''}>`;
}

function cmsChanged(data, initial, key) {
  return JSON.stringify(data[key]) !== JSON.stringify(initial?.[key]);
}

function cmsTextFields(data, initial) {
  return Object.fromEntries(Object.entries(data)
    .filter(([key, value]) => typeof value === 'string' && cmsChanged(data, initial, key))
    .map(([key, value]) => [key, cmsEscape(value)]));
}

function cmsEntries(docs, kind, except, priority = []) {
  const items = new Map([...docs].filter(([id]) => id.startsWith(kind + '/') && id !== except));
  const ordered = [];
  for (const slug of priority) {
    const id = kind + '/' + slug;
    if (items.has(id)) {
      ordered.push([id, items.get(id)]);
      items.delete(id);
    }
  }
  return [...ordered, ...items];
}

function cmsProjectCard(id, project, mode, index) {
  const featured = mode === 'home' && index === 0 ? ' featured' : '';
  const filter = mode === 'home' ? ` data-project-type="${cmsEscape(project.filter)}"` : '';
  const note = mode === 'catalog' && project.observation ? `<p class="catalog-project-observation">${cmsEscape(project.observation)}</p>` : '';
  return `<article class="project-card${featured}"${filter}>
    <a class="project-open" href="${cmsProjects + id.split('/')[1]}.html" aria-label="${cmsEscape(project.title)}">
      <span class="project-image media">${cmsPicture(project.image, project.imageAlt)}</span>
      <span class="project-caption"><span><span class="project-type">${cmsEscape(project.category)}</span><span class="project-name">${cmsEscape(project.title)}</span></span><span class="project-icon plus" aria-hidden="true"></span></span>
    </a>${note}
  </article>`;
}

function cmsProjectCards(items, mode, shared) {
  return items.length ? items.map(([id, data], index) => cmsProjectCard(id, data, mode, index)).join('\n') : `<p class="note">${cmsEscape(shared.emptyProjects)}</p>`;
}

function cmsArticleCards(items, shared, showSummary = false) {
  return items.length ? items.map(([id, article]) => `<article class="news-card">
    <a class="news-open" href="${cmsArticles + id.split('/')[1]}.html">
      <span class="news-image media">${cmsPicture(article.image)}</span>
      <span class="news-topic">${cmsEscape(article.category)}</span>
      <span class="news-name">${cmsEscape(article.title)}</span>
      ${showSummary && article.summary ? `<span class="news-summary">${cmsEscape(article.summary)}</span>` : ''}
      <span class="read-link">${cmsEscape(shared.readLabel)}</span>
    </a>
  </article>`).join('\n') : `<p class="note">${cmsEscape(shared.emptyArticles)}</p>`;
}

function cmsDefinitionRows(rows) {
  return rows.map(row => `<div><dt>${cmsEscape(row.heading)}</dt><dd>${cmsEscape(row.body)}</dd></div>`).join('');
}

function cmsRenderShared(html, shared, kind, home) {
  const fields = cmsTextFields(shared, cmsSeed[cmsShared]);
  const phone = cmsPhoneHref(home.phone) ? home.phone : cmsSeed['home/landing'].phone;
  const call = cmsPhoneHref(phone);
  const phoneIcon = '<span class="widget-phone" aria-hidden="true"></span>';
  fields.hotlineNumber = cmsEscape(phone);
  const address = shared.footerAddress?.trim();
  fields.footerAddressLine = address
    ? `<span class="footer-contact">Địa chỉ: ${cmsEscape(address)}</span>` : '';
  const currentHref = { product: '/#san-pham', project: '/#cong-trinh', article: cmsArticles, news: cmsArticles }[kind];
  {
    const dealerHref = '/#dai-ly';
    const isDealerLink = href => ['#dai-ly', '#dang-ky-dai-ly'].includes(href.replace(/^\//, ''));
    const navLinks = shared.navLinks.some(item => isDealerLink(item.href)) ? shared.navLinks
      : [...shared.navLinks, { href: dealerHref, label: shared.dealerNavLabel }];
    fields.navigation = navLinks.map(item => {
      const dealer = isDealerLink(item.href);
      const href = dealer ? dealerHref : item.href;
      const classes = dealer ? ' class="nav-dealer-link"' : '';
      const current = href === currentHref ? ` aria-current="${kind === 'news' ? 'page' : 'true'}"` : '';
      const label = dealer && fields.dealerNavLabel !== undefined ? shared.dealerNavLabel : item.label;
      return `<a${classes} href="${cmsEscape(href)}"${current}>${cmsEscape(label)}</a>`;
    }).join('') + `<a class="mobile-nav-contact" href="${call}">${cmsEscape(shared.dealerLabel)}</a>`;
    const crumb = navLinks.find(item => item.href === currentHref);
    if (crumb) fields.breadcrumbCategory = cmsEscape(crumb.label);
  }
  if (fields.brandName !== undefined || fields.brandLogo !== undefined) {
    fields.brandMarkup = shared.brandLogo ? cmsPicture(shared.brandLogo, '', true)
      : `<span class="brand-mark" aria-hidden="true"><i></i><i></i><i></i></span><strong>${cmsEscape(shared.brandName)}</strong>`;
    html = html.replace(/<a\b[^>]*data-site-brand=""[^>]*>/g, tag =>
      tag.replace(/aria-label="[^"]*"/, () => `aria-label="${cmsEscape(shared.brandName)}, về trang chủ"`));
  }
  if (shared.footerLinks.length) {
    fields.footerLinks = `<nav class="footer-links">${shared.footerLinks.map(item =>
      `<a class="text-link" href="${cmsEscape(item.href)}">${cmsEscape(item.label)}</a>`).join('')}</nav>`;
  }
  html = cmsLink(html, 'data-site-dealer=""', call);
  html = cmsLink(html, 'data-site-link="consult"', call);
  for (const key of ['products', 'projectBack', 'articleBack']) {
    if (fields[key + 'Href'] !== undefined) html = cmsLink(html, `data-site-link="${key}"`, shared[key + 'Href']);
  }
  const widgetCall = cmsPhoneHref(shared.widgetPhone ?? '');
  const widgetLabel = shared.widgetTitle + ' ' + (widgetCall ? shared.widgetPhone : phone);
  const widget = `<a class="contact-widget" href="${widgetCall || call}" aria-label="${cmsEscape(widgetLabel)}">${phoneIcon}${cmsEscape(shared.widgetTitle)}</a>`;
  fields.footerDirectory = `<nav class="footer-directory" aria-label="Liên kết cuối trang"><a href="/#san-pham">Sản phẩm</a><a href="/#be-mat">Bảng màu</a><a href="/#cong-trinh">Công trình</a><a href="/#dai-ly">Đại lý</a></nav>`;
  return cmsReplace(html, fields).replace('</body>' , () => widget + '\n</body>');
}

function cmsProductHref(slug) {
  return cmsProducts + slug + '.html';
}

function cmsHomeProductId(slug) {
  return ['tomato', 'economy'].includes(slug) ? slug : 'product-' + slug;
}

function cmsHomeProductCards(products, shared) {
  if (!products.length) return '<p class="note">Sản phẩm đang cập nhật.</p>';
  return products.map(([id, product]) => {
    const slug = id.split('/')[1];
    const anchor = cmsHomeProductId(slug);
    return `<article class="product-card" id="${anchor}" aria-labelledby="${anchor}-title" tabindex="-1">
      <a href="${cmsProductHref(slug)}" tabindex="-1" aria-label="${cmsEscape(product.title)}" class="product-visual product-visual-${slug === 'economy' ? 'light' : 'warm'}">${cmsPicture(product.image, product.imageAlt || product.title)}</a>
      <div class="product-copy"><h3 id="${anchor}-title"><a href="${cmsProductHref(slug)}">${cmsEscape(product.title)}</a></h3><p>${cmsEscape(product.summary || product.material)}</p></div>
      <a class="icon-button product-detail" href="${cmsProductHref(slug)}" aria-label="${cmsEscape(shared.detailLabel + ' ' + product.title)}"><span>${cmsEscape(shared.detailLabel)}</span><span class="plus" aria-hidden="true"></span></a>
    </article>`;
  }).join('');
}

function cmsApplyHomeLayout(html, layout) {
  const main = /(<main id="noi-dung">)([\s\S]*?)(<\/main>)/;
  const atelierPattern = /<!--home:atelier-->([\s\S]*?)<!--\/home:atelier-->/;
  const slot = '<!--atelier-placement-->';
  return html.replace(main, (_, start, content, end) => {
    const atelier = content.match(atelierPattern)[1];
    const regions = new Map(Array.from(
      content.replace(atelierPattern, slot).matchAll(/<!--home:(\w+)-->([\s\S]*?)<!--\/home:\1-->/g),
      ([, id, markup]) => [id, markup],
    ));
    const shown = cmsHomeLayout(layout).filter(section => section.visible).map(section => section.id);
    const combine = shown.includes('products') && shown[shown.indexOf('products') + 1] === 'atelier';
    regions.set('products', regions.get('products').replace(slot, combine ? atelier : ''));
    regions.set('atelier', combine ? '' : `<div class="home-atelier section"><div class="shell">${atelier}</div></div>`);
    return start + shown.map(id => regions.get(id)).join('\n') + end;
  });
}

function cmsHomeTargets(layout) {
  const anchors = {
    products: ['san-pham'], atelier: ['be-mat'], about: ['gioi-thieu'],
    projects: ['cong-trinh'], articles: ['tin-tuc'], contact: ['dai-ly', 'dang-ky-dai-ly'],
  };
  return new Set(cmsHomeLayout(layout).filter(item => !item.visible).flatMap(item => anchors[item.id] ?? []));
}

function cmsHomeLinkVisible(href, disabled, base) {
  try {
    const url = new URL(href, base);
    return url.origin !== base.origin || !['/', '/index.html'].includes(url.pathname) || !disabled.has(decodeURIComponent(url.hash.slice(1)));
  } catch {
    return true;
  }
}

function cmsRemoveHiddenLinks(html, layout, base) {
  const disabled = cmsHomeTargets(layout);
  if (!disabled.size) return html;
  const keep = href => cmsHomeLinkVisible(href, disabled, base);
  const strip = /<a\b[^>]*?\bhref="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g;
  // Keep the breadcrumb category as text when its landing section is hidden.
  html = html.replace(/(<nav\b[^>]*class="breadcrumb"[^>]*>)([\s\S]*?)(<\/nav>)/g, (_, start, links, end) =>
    start + links.replace(strip, (link, href, label) => keep(href) ? link : '<span>' + label + '</span>') + end);
  return html.replace(strip, (link, href) => keep(href) ? link : '');
}

function cmsHeroSlides(data) {
  const first = { image: data.image, mobile: data.heroMobile, alt: data.heroAlt, caption: data.heroCaption };
  return [first, ...data.heroSlides].filter(slide => slide.image).map((slide, index) => {
    const mobile = slide.mobile ? `<source media="(max-width: 767px)" srcset="${cmsEscape(slide.mobile)}">` : '';
    const caption = slide.caption ? `<figcaption>${cmsEscape(slide.caption)}</figcaption>` : '';
    return `<figure class="hero-slide"><picture>${mobile}${cmsPicture(slide.image, slide.alt, index === 0)}</picture>${caption}</figure>`;
  }).join('');
}

// Headings such as "20+" or "4 Màu sắc" show their leading number large.
function cmsValueRows(rows) {
  return rows.map(row => {
    const [, number = '', rest] = /^(\d[\d.,]*\s?[%+]?)?(.*)$/s.exec(row.heading);
    const heading = (number && `<span class="value-number">${cmsEscape(number.trim())}</span> `) + cmsEscape(rest.trim());
    return `<div><dt>${heading}</dt><dd>${cmsEscape(row.body)}</dd></div>`;
  }).join('');
}

function cmsRenderHome(html, data, docs, shared) {
  const initial = cmsSeed['home/landing'];
  const fields = cmsTextFields(data, initial);
  fields.headline = (fields.headline !== undefined || fields.accent !== undefined)
    ? `${cmsEscape(data.headline)} <em>${cmsEscape(data.accent)}</em>` : undefined;
  fields.heroSlides = cmsHeroSlides(data);
  if (data.heroText !== 'on') {
    html = html.replace(/<!--intro:start-->[\s\S]*?<!--intro:end-->/,
      () => '<h1 id="hero-title" class="hero-accessible">' + cmsEscape(data.seoTitle || data.headline) + '</h1>');
  }
  if (fields.heroSecondaryHref !== undefined) html = cmsLink(html, 'data-hero-secondary=""', data.heroSecondaryHref);
  const contactProject = docs.get('project/' + data.contactProject);
  const contactImage = cmsPicture(data.contactImage, data.contactImageAlt);
  fields.contactMedia = contactProject && contactImage
    ? `<a class="contact-project-image" href="${cmsProjects + data.contactProject}.html" aria-label="${cmsEscape('Xem công trình ' + contactProject.title)}">${contactImage}<span class="contact-project-action" aria-hidden="true">Xem công trình</span></a>`
    : `<div class="contact-project-image">${contactImage}</div>`;
  if (fields.aboutPhoto !== undefined || fields.aboutPhotoAlt !== undefined) fields.aboutPhoto = cmsPicture(data.aboutPhoto, data.aboutPhotoAlt);
  if (cmsChanged(data, initial, 'values')) fields.values = cmsValueRows(data.values);
  for (const key of ['dealerPolicyRows', 'dealerBenefitsRows']) {
    fields[key] = cmsDefinitionRows(data[key]);
  }
  if (cmsChanged(data, initial, 'atelierTones') && data.atelierTones.length) {
    const [first] = data.atelierTones;
    fields.atelierOptions = data.atelierTones.map((tone, index) => `<button type="button" aria-pressed="${index === 0}" data-grain data-sample="${cmsEscape(tone.sample)}" data-macro="${cmsEscape(tone.macro)}" data-name="${cmsEscape(tone.name)}" data-description="${cmsEscape(tone.description)}">${cmsPicture(tone.macro)}${cmsEscape(tone.name)}</button>`).join('');
    fields.atelierTone = cmsEscape(first.description);
    fields.atelierSample = cmsPicture(first.sample, first.name, false, 'data-atelier-sample');
    fields.atelierMacro = cmsPicture(first.macro, first.name, false, 'data-atelier-macro');
  }
  const products = cmsEntries(docs, 'product', null, ['tomato', 'economy']);
  fields.productCards = cmsHomeProductCards(products, shared);
  const sameCatalog = products.length === 2 && products[0][0] === 'product/tomato' && products[1][0] === 'product/economy';
  const originalNames = sameCatalog && products.every(([id, product]) => product.title === cmsSeed[id].title);
  if (!originalNames && fields.productsTitle === undefined) fields.productsTitle = 'Lam sóng vân gỗ.';
  if (!originalNames && fields.productsIntro === undefined) fields.productsIntro = 'Khám phá các dòng lam sóng vân gỗ theo nhu cầu công trình.';
  const projects = cmsEntries(docs, 'project', null, data.projectOrder);
  fields.projectCards = cmsProjectCards(projects, 'home', shared);
  if (projects.some(([, project]) => project.filter === 'khac')) {
    fields.filterOtherButton = `<button type="button" data-filter="khac" aria-pressed="false">${cmsEscape(data.filterOther)}</button>`;
  }
  fields.articleCards = cmsArticleCards(cmsEntries(docs, 'article', null, data.articleOrder).slice(0, 3), shared);
  return cmsApplyHomeLayout(cmsReplace(html, fields), data.layout);
}

function cmsRenderProduct(html, id, data, docs, shared) {
  const initial = cmsSeed[id];
  const fields = cmsTextFields(data, initial);
  if (fields.material !== undefined) fields.material = `<strong>${fields.material}</strong>`;
  if (fields.image !== undefined || fields.imageAlt !== undefined) fields.image = cmsPicture(data.image, data.imageAlt, true);
  if (fields.grain !== undefined || fields.grainAlt !== undefined) fields.grain = cmsPicture(data.grain, data.grainAlt);
  const columns = data.specColumns || [];
  const labels = [data.specCode, data.specSize, data.specThickness, ...columns.map(c => c.label)];
  fields.specHeaders = labels.map(label => `<th scope="col">${cmsEscape(label)}</th>`).join('');
  fields.specs = data.specs.length ? data.specs.map(row => {
    const values = [row.size, row.thickness, ...columns.map((_, i) => row.cells?.[i]?.value)];
    return `<tr><th scope="row">${cmsEscape(row.code || '—')}</th>${values.map(value => `<td>${cmsEscape(value || '—')}</td>`).join('')}</tr>`;
  }).join('') : `<tr><td colspan="${labels.length}" class="spec-request">
    <a class="text-link" data-request="quy cách và bản vẽ mặt cắt" data-site-dealer="" href="tel:+84969336011">Liên hệ FVN để nhận quy cách và bản vẽ</a>
  </td></tr>`;
  fields.swatches = data.swatches.map(s => {
    const photos = (s.projectPhotos || []).filter(photo => photo.image);
    return `<li><figure data-project-photos="${cmsEscape(JSON.stringify(photos))}">${cmsPicture(s.image, s.name)}<figcaption>${cmsEscape(s.name)}${s.code ? `<small class="catalog-swatch-code">${cmsEscape(s.code)}</small>` : ''}</figcaption></figure></li>`;
  }).join('');
  if (cmsChanged(data, initial, 'readingRows')) fields.readingRows = cmsDefinitionRows(data.readingRows);
  if (cmsChanged(data, initial, 'faqRows')) fields.faqRows = data.faqRows.map(item => `<details><summary>${cmsEscape(item.heading)}</summary>${cmsParagraphs(item.body)}</details>`).join('');
  fields.projectCards = cmsProjectCards(data.projectIds.map(slug => ['project/' + slug, docs.get('project/' + slug)]).filter(([, item]) => item), 'catalog', shared);
  const peerId = 'product/' + data.compareWith;
  const peer = docs.get(peerId);
  if (peer && peerId !== id) {
    const variants = peerId === 'product/tomato' && id === 'product/economy'
      ? [[peerId, peer], [id, data]] : [[id, data], [peerId, peer]];
    const changedPair = initial && (data.compareWith !== initial.compareWith || data.title !== initial.title || peer.title !== cmsSeed[peerId]?.title);
    if (changedPair && fields.compareTitle === undefined) fields.compareTitle = cmsEscape(`So sánh ${data.title} và ${peer.title}`);
    if (changedPair && fields.compareLink === undefined) fields.compareLink = cmsEscape(`Xem chi tiết ${peer.title}`);
    const headers = `<th scope="col">${cmsEscape(data.compareCriteria)}</th>${variants.map(([variantId, variant]) =>
      `<th scope="col"${id === variantId ? ' class="catalog-current"' : ''}>${cmsEscape(variant.title)}</th>`).join('')}`;
    html = html.replace(/<!--compareHeaders-->[\s\S]*?<!--\/compareHeaders-->/, () => headers);
    html = cmsLink(html, 'data-compare-link', cmsProductHref(data.compareWith));
    fields.comparison = ['material', 'profile', 'finish'].map(key => `<tr><th scope="row">${cmsEscape(data[key + 'Label'])}</th>${variants.map(([variantId, variant]) =>
      `<td${id === variantId ? ' class="catalog-current"' : ''}>${cmsEscape(variant[key])}</td>`).join('')}</tr>`).join('');
  } else {
    html = html.replace(/<!--compareBlock-->[\s\S]*?<!--\/compareBlock-->/, '')
      .replace(/<a\b[^>]*href="#so-sanh"[^>]*>[\s\S]*?<\/a>/, '');
  }
  fields.extraPhotos = (data.extraPhotos ?? []).map(photo =>
    cmsFigure(photo.image, photo.alt || data.title, '', 'catalog-photo')).join('');
  if (!data.grain) html = html.replace(/<!--grainBlock-->[\s\S]*?<!--\/grainBlock-->/, '');
  return cmsReplace(html, fields);
}

function cmsParagraphs(body) {
  return body.split(/\n\s*\n/).filter(Boolean).map(text => `<p>${cmsEscape(text).replace(/\n/g, '<br>')}</p>`).join('');
}

function cmsFigure(src, alt, caption, className) {
  if (!src) return '';
  const credit = caption ? `<figcaption>${cmsEscape(caption)}</figcaption>` : '';
  return `<figure class="${className}">${cmsPicture(src, alt)}${credit}</figure>`;
}

function cmsRenderProject(html, id, data, docs, shared) {
  const fields = Object.fromEntries(['title','category','summary','caption','heading','body','location','material','detailCaption']
    .map(key => [key, cmsEscape(data[key] || (['location','material'].includes(key) ? shared.pendingLabel : ''))]));
  for (const key of ['location', 'material']) {
    if (!data[key] || data[key] === 'Đang xác nhận' || data[key] === shared.pendingLabel) {
      html = html.split('\n').filter(line => !line.includes(`<!--cms:${key}-->`)).join('\n');
    }
  }
  fields.body = fields.body.replace(/\n/g, '<br>');
  fields.crumb = cmsEscape(data.title);
  fields.application = cmsEscape(data.category);
  fields.image = cmsPicture(data.image, data.imageAlt, true);
  fields.detailImage = cmsPicture(data.detailImage, data.detailImageAlt || data.detailCaption);
  fields.gallery = data.gallery.map(image => cmsFigure(image.image, image.alt, image.caption, 'case-close')).join('');
  fields.projectCards = cmsProjectCards(cmsEntries(docs, 'project', id).slice(0, 4), 'related', shared);
  return cmsReplace(html, fields);
}

function cmsArticleTable(text) {
  if (!text) return '';
  const [headers, ...rows] = text.split('\n').filter(row => row.trim()).map(row => row.split('|').map(cell => cmsEscape(cell.trim())));
  if (!headers?.length) return '';
  return `<table class="reading-table"><thead><tr>${headers.map(cell => `<th scope="col">${cell}</th>`).join('')}</tr></thead><tbody>${rows.map(row => `<tr>${headers.map((_, i) =>
    i === 0 ? `<th scope="row">${row[i] ?? ''}</th>` : `<td>${row[i] ?? ''}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}

function cmsRenderArticle(html, id, data, docs, shared) {
  const baseline = cmsSeed[id];
  const fields = Object.fromEntries(['title','category','summary','caption','actionLabel'].map(key => [key, cmsEscape(data[key])]));
  fields.crumb = fields.category;
  fields.image = cmsPicture(data.image, data.imageAlt, true);
  if (data.actionHref) html = cmsLink(html, 'data-article-action=""', data.actionHref);
  if (!baseline || cmsChanged(data, baseline, 'sections')) {
    const reserved = new Set(data.sections.map(section => section.anchor));
    const sections = data.sections.map((section, index) => {
      let key = section.anchor || 'muc-' + (index + 1);
      while (!section.anchor && reserved.has(key)) key += '-bai';
      reserved.add(key);
      return { ...section, key };
    });
    fields.toc = sections.map(s => `<li><a href="#${s.key}">${cmsEscape(s.heading)}</a></li>`).join('');
    fields.sections = sections.map(s => `<section id="${s.key}" aria-labelledby="${s.key}-tieu-de"><h2 id="${s.key}-tieu-de">${cmsEscape(s.heading)}</h2>${s.bodyHtml ? cmsSanitizeArticleHtml(s.bodyHtml) : cmsParagraphs(s.body)}${cmsArticleTable(s.table)}${cmsFigure(s.image, s.imageAlt, s.imageCaption, 'reading-photo')}</section>`).join('');
  }
  fields.articleCards = cmsArticleCards(cmsEntries(docs, 'article', id).slice(0, 4), shared);
  return cmsReplace(html, fields);
}

async function cmsContact(env) {
  const id = 'home/landing';
  try {
    const row = await env.DB.prepare('SELECT published FROM cms_entries WHERE id = ?').bind(id).first();
    if (row?.published) return { phone: cmsNormalize(id, JSON.parse(row.published)).phone };
  } catch (error) {
    console.error('CMS contact read failed', error.name);
  }
  return { phone: cmsSeed[id].phone };
}

async function cmsPage(request, env, path) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return null;
  const home = path === '/';
  const news = path === cmsArticles;
  const matched = path.match(/^\/(san-pham|cong-trinh|tin-tuc)\/([a-z0-9-]+)\.html$/);
  if (!home && !news && !matched) return null;
  const kind = home ? 'home' : news ? 'news' : { 'san-pham': 'product', 'cong-trinh': 'project', 'tin-tuc': 'article' }[matched[1]];
  const id = home ? 'home/landing' : news ? 'news/index' : kind + '/' + matched[2];
  const pageUrl = new URL(request.url);
  const preview = pageUrl.searchParams.get('cms-preview');
  if (preview !== null && !await cmsRole(request, env)) return new Response('Tài khoản này chưa có quyền xem bản nháp.', {
    status: 403, headers: seoHiddenHeaders,
  });
  if (preview !== null && preview !== id && !(home && preview === cmsShared)) {
    return new Response('Không tìm thấy bản nháp.', { status: 404, headers: seoHiddenHeaders });
  }
  const rows = await cmsRows(env);
  const docs = cmsPublic(rows);
  if (preview) {
    const row = rows.find(item => item.id === preview);
    if (!row) return new Response('Không tìm thấy bản nháp.', { status: 404, headers: seoHiddenHeaders });
    docs.set(preview, cmsNormalize(preview, JSON.parse(row.draft)));
  }
  const shared = docs.get(cmsShared);
  const homeContent = docs.get('home/landing');
  const doc = news ? { title: 'Tin tức', summary: homeContent.articleIntro } : docs.get(id);
  if (!doc) return new Response('Không tìm thấy trang.', { status: 404 });
  const templates = { product: cmsProducts + 'tomato.html', project: cmsProjects + 'nha-pho-hien-dai.html', article: cmsArticles + 'tomato-va-economy.html' };
  const template = home ? '/index.html' : news ? cmsArticles + '_list.html' : assetIndex[path] ? path : templates[kind];
  let rendered = cmsRawPage(template);
  if (home) rendered = cmsRenderHome(rendered, doc, docs, shared);
  else if (news) rendered = cmsReplace(rendered, {
    articleIntro: cmsEscape(doc.summary),
    articleCards: cmsArticleCards(cmsEntries(docs, 'article'), shared, true),
  });
  else {
    const render = { product: cmsRenderProduct, project: cmsRenderProject, article: cmsRenderArticle }[kind];
    rendered = render(rendered, id, doc, docs, shared);
  }
  const fallbackTitle = [doc.title, kind === 'product' ? doc.summary : '', shared.brandName].filter(Boolean).join(' | ');
  const title = doc.seoTitle || fallbackTitle;
  const summary = doc.seoDescription || doc.summary || doc.about;
  rendered = cmsDocument(title, summary, rendered);
  rendered = cmsRenderShared(rendered, shared, kind, homeContent);
  rendered = cmsRemoveHiddenLinks(rendered, homeContent.layout, pageUrl);
  if (!preview) {
    const modified = seoDate(rows.find(row => row.id === id)?.published_at);
    rendered = seoPageHead(rendered, { kind, id, title, summary, doc, shared, home: homeContent, modified, origin: env.SEO_ORIGIN });
  }
  if (preview) rendered = rendered.replace(/<body[^>]*>/, tag =>
    tag + '<p class="cms-preview-banner">Bản xem trước · Nội dung chỉ hiển thị sau khi xuất bản</p>');
  return new Response(request.method === 'HEAD' ? null : rendered, { headers: {
    'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff',
    ...(preview ? seoHiddenHeaders : {}),
  } });
}
