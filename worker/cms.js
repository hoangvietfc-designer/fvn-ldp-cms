const cmsIdPattern = /^(settings|home|product|project|article)\/[a-z0-9]+(?:-[a-z0-9]+)*$/;
const cmsMediaPattern = /^\/media\/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const cmsUploadMax = 2 * 1024 * 1024;

async function cmsRows(env) {
  return (await env.DB.prepare('SELECT id, draft, published, hidden, revision, updated_at, published_at FROM cms_entries').all()).results;
}

function cmsDefaultFields(fields) {
  return Object.fromEntries(Object.entries(fields).map(([key, [, type, options]]) => [
    key, ['rows', 'projects', 'articles', 'layout'].includes(type) ? [] : type === 'select' ? Object.keys(options)[0] : '',
  ]));
}

// Upgrade only the previous FVN launch content. A new upload or custom copy wins.
function cmsRefreshPresentation(id, data, defaults) {
  if (id === 'home/landing') {
    const oldBanner = data.image === '/media/8508e647-357a-43ec-b5e5-d4af641d7570';
    if (oldBanner || data.image === '/assets/hero-nha-pho.webp') {
      data.image = defaults.image;
      data.heroAlt = defaults.heroAlt;
      data.heroCaption = defaults.heroCaption;
      if (data.heroMobile === '/assets/hero-nha-pho-small.webp') data.heroMobile = '';
    }
    if (oldBanner || (data.headline === 'Lam sóng' && data.accent === 'vân gỗ.')) {
      for (const key of ['headline','accent','kicker','heroIntro','heroSecondary']) data[key] = defaults[key];
    }
    if (data.aboutHeading === 'Xưởng Sản Xuất Lam Sóng Kim Loại' || data.aboutHeading === 'Chuyên sản xuất lam sóng vân gỗ.') {
      data.aboutHeading = defaults.aboutHeading;
      if (/^(Với dây chuyền sản xuất hiện đại|FVN sản xuất lam sóng vân gỗ với hai dòng)/.test(data.about)) data.about = defaults.about;
    }
    // Restore the original four figures without overwriting customized CMS rows.
    if (data.values.map(row => row.heading).join('|') === '100%|20+|100%|4 Màu sắc' &&
        data.values[1].body === 'Năm Tuổi thọ bề mặt & độ bền màu.') {
      data.values[1] = { ...defaults.values[1] };
      data.values[3].heading = defaults.values[3].heading;
    }
    if (['Tomato và Economy.', 'Hai dòng sản phẩm chủ lực'].includes(data.productsTitle)) data.productsTitle = defaults.productsTitle;
    if (data.productsIntro.startsWith('Giải pháp lam sóng linh hoạt') || data.productsIntro.startsWith('Cả hai là lam')) data.productsIntro = defaults.productsIntro;
    if (data.projectHeading === 'Lam sóng trên công trình thực tế.') data.projectHeading = defaults.projectHeading;
    if (/Tomato & Economy/.test(data.seoTitle)) data.seoTitle = defaults.seoTitle;
    const order = data.layout.filter(row => row.visible).map(row => row.id).join(',');
    if ((oldBanner && order === 'hero,about,products,projects,contact,articles') ||
        order === 'hero,products,projects,contact,atelier,about,articles') data.layout = defaults.layout;
  }
  if (id === 'settings/site') {
    if (data.navLinks.map(link => link.href).join(',') === '/#san-pham,/#gioi-thieu,/#cong-trinh,/tin-tuc/') data.navLinks = defaults.navLinks;
    if (data.footerText === 'Lam sóng vân gỗ Tomato & Economy') data.footerText = defaults.footerText;
    if (data.productsLabel === 'Xem Tomato và Economy') data.productsLabel = defaults.productsLabel;
    if (['tel:+84969336012', 'tel:0969336012'].includes(cmsPhoneHref(data.widgetPhone || ''))) data.widgetPhone = '';
  }
  if (id === 'product/tomato' || id === 'product/economy') {
    if (data.image === '/media/9c52c93a-0383-4d3d-be12-b0c9021fb60b') {
      data.image = defaults.image;
      data.imageAlt = defaults.imageAlt;
    }
    if (['Tomato','Economy','Lam sóng nhôm cuộn','Lam sóng hợp kim nhôm kẽm cuộn'].includes(data.title)) data.title = defaults.title;
    for (const key of ['specIntro','compareCta','compareTitle','compareLink','specCaption','seoTitle']) {
      if (/Tomato|Economy/.test(data[key])) data[key] = defaults[key];
    }
  }
  for (const key of ['imageNote','paletteNote','productsNote','projectNote','applications','atelierNote']) {
    if (defaults && defaults[key] && /đang (cập nhật|được đối chiếu|được xác nhận)|chờ đối chiếu/.test(data[key])) data[key] = defaults[key];
  }
}

function cmsNormalize(id, stored, upgrade = true) {
  const kind = id.split('/')[0];
  const baseline = cmsSeed[id];
  const config = cmsKinds[kind];
  const savedFields = Object.fromEntries(Object.entries(stored ?? {}).filter(([key]) => Object.hasOwn(config.fields, key)));
  const result = { ...cmsDefaultFields(config.fields), ...config.defaults, ...baseline, ...savedFields };
  if (kind === 'product' && Array.isArray(result.swatches)) {
    result.swatches = result.swatches.map(row => ({ projectPhotos: [], ...row }));
  }
  if (kind === 'product' && Array.isArray(result.specs)) {
    result.specs = result.specs.map(row => ({ cells: [], ...row }));
  }
  if (kind === 'home' && !Object.hasOwn(savedFields, 'contactProject') &&
      result.contactImage !== baseline.contactImage) result.contactProject = '';
  if (id === 'home/landing' && !Object.hasOwn(savedFields, 'dealerPolicyTitle')) {
    // Adopt the v23 defaults for untouched fields in older CMS records.
    const oldLabels = {
      contactKicker: 'Liên hệ đại lý',
      contactHeading: 'Hợp tác phân phối Tomato & Economy.',
      contactIntro: 'Trao đổi về dòng sản phẩm, khu vực phân phối và chính sách dành cho đại lý.',
      hotlineTitle: 'Hotline tư vấn đại lý',
    };
    for (const [key, value] of Object.entries(oldLabels)) {
      if (result[key] === value) result[key] = baseline[key];
    }
    const oldOrder = ['hero', 'products', 'atelier', 'about', 'projects', 'articles', 'contact'];
    if (Array.isArray(result.layout) && result.layout.length === oldOrder.length &&
        result.layout.every((section, index) => section.id === oldOrder[index] && section.visible === true)) {
      result.layout = baseline.layout;
    }
  }
  if (kind === 'settings') {
    result.navLinks = result.navLinks.map(link => link.href === '/#tin-tuc' ? { ...link, href: '/tin-tuc/' } : link);
    if (result.articleBackHref === '/#tin-tuc') result.articleBackHref = baseline.articleBackHref;
    const previousLabels = { dealerLabel: 'Đăng ký làm đại lý', consultLabel: 'Liên hệ tư vấn', widgetTitle: 'Liên hệ' };
    for (const [key, label] of Object.entries(previousLabels)) {
      if (result[key] === label) result[key] = baseline[key];
    }
  }
  if (upgrade && baseline && stored && !stored._presentationVersion) cmsRefreshPresentation(id, result, baseline);
  if (kind === 'article') {
    if (!baseline) {
      result.actionLabel ||= cmsSeed['settings/site'].productsLabel;
      result.actionHref ||= cmsSeed['settings/site'].productsHref;
    }
    const defaults = cmsDefaultFields(cmsKinds.article.fields.sections[2]);
    if (!Array.isArray(result.sections)) return result;
    result.sections = result.sections.map(section => {
      if (!section || typeof section !== 'object' || Array.isArray(section)) return section;
      const original = baseline?.sections.find(item => item.heading === section.heading);
      return { ...defaults, ...original, ...section };
    });
  }
  return result;
}

function cmsHomeLayout(layout) {
  const sections = new Map(layout.map(item => [item.id, item.visible]));
  for (const { id, visible } of cmsSeed['home/landing'].layout) {
    if (!sections.has(id)) sections.set(id, visible);
  }
  return [...sections].map(([id, visible]) => ({ id, visible }));
}

function cmsPublic(rows) {
  const docs = new Map(Object.entries(cmsSeed));
  const extras = [];
  for (const row of rows) {
    if (row.hidden) docs.delete(row.id);
    else if (row.published && docs.has(row.id)) docs.set(row.id, cmsNormalize(row.id, JSON.parse(row.published)));
    else if (row.published) extras.push(row);
  }
  extras.sort((a, b) => (b.published_at ?? '').localeCompare(a.published_at ?? '') || a.id.localeCompare(b.id));
  return new Map([...extras.map(row => [row.id, cmsNormalize(row.id, JSON.parse(row.published))]), ...docs]);
}

function cmsImageAllowed(value) {
  if (cmsMediaPattern.test(value)) return true;
  return value.startsWith('/assets/') && Object.hasOwn(assetIndex, value) && assetIndex[value].type.startsWith('image/');
}

function cmsPhoneHref(value) {
  const digits = value.replace(/[\s().-]/g, '');
  return /^\+?\d{8,15}$/.test(digits) ? 'tel:' + digits : '';
}

function cmsHref(value) {
  if (value.startsWith('/') && !value.startsWith('//') && !/\s|[\\<>]/.test(value)) return true;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

function cmsMediaPaths(value, paths = new Set()) {
  if (typeof value === 'string' && cmsMediaPattern.test(value)) paths.add(value);
  if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      if (key === 'bodyHtml' && typeof child === 'string') {
        for (const [, src] of child.matchAll(/<img src="([^"]+)"/g)) {
          if (cmsMediaPattern.test(src)) paths.add(src);
        }
      } else {
        cmsMediaPaths(child, paths);
      }
    }
  }
  return paths;
}

function cmsValidateFields(fields, input, publish) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Dữ liệu nội dung không hợp lệ.');
  const result = {};
  for (const [key, [label, type, options]] of Object.entries(fields)) {
    const raw = input[key];
    if (type === 'layout') {
      if (!Array.isArray(raw) || raw.some(row => !row || !Object.hasOwn(options, row.id) || typeof row.visible !== 'boolean') ||
          new Set(raw.map(row => row.id)).size !== raw.length) throw new Error('Thứ tự hoặc trạng thái khối trang chủ không hợp lệ.');
      result[key] = cmsHomeLayout(raw);
      continue;
    }
    if (['rows', 'projects', 'articles'].includes(type)) {
      if (!Array.isArray(raw) || raw.length > 35) throw new Error(`Kiểm tra danh sách ${label}.`);
      if (key === 'sections' && publish && !raw.length) throw new Error('Bài viết cần ít nhất một mục nội dung.');
      if (key === 'atelierTones' && publish && !raw.length) throw new Error('Thư viện bề mặt cần ít nhất một tông.');
      if (type !== 'rows' && raw.some(item => typeof item !== 'string' || !cmsIdPattern.test(type.slice(0, -1) + '/' + item))) throw new Error(`Kiểm tra mục trong ${label}.`);
      result[key] = type === 'rows' ? raw.map(row => cmsValidateFields(options, row, publish)) : [...new Set(raw)];
      continue;
    }
    const value = typeof raw === 'string' ? raw.trim() : '';
    const maxLength = { rich: 45000, textarea: 5000 }[type] ?? 250;
    if ((options === true && publish && !value) || value.length > maxLength) {
      throw new Error(`Kiểm tra trường ${label}.`);
    }
    if (value && type === 'href' && !cmsHref(value)) throw new Error(`Đường dẫn ${label} không hợp lệ. Dùng đường dẫn bắt đầu bằng / hoặc https://.`);
    if (value && ['slug', 'product', 'project'].includes(type) && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)) throw new Error(`Kiểm tra ${label}.`);
    if (value && type === 'image' && !cmsImageAllowed(value)) throw new Error(`Ảnh của trường ${label} không hợp lệ.`);
    if (type === 'select' && !Object.hasOwn(options, value)) throw new Error(`Chọn ${label}.`);
    if (value && type === 'phone' && !cmsPhoneHref(value)) throw new Error(`${label} không hợp lệ. Nhập từ 8 đến 15 chữ số.`);
    result[key] = type === 'rich' ? cmsSanitizeArticleHtml(value) : value;
  }
  return result;
}

async function cmsList(env, role) {
  const rows = await cmsRows(env);
  const records = new Map(Object.entries(cmsSeed).map(([id, data]) => [id, { id, data: cmsNormalize(id, data, false), status: 'published', revision: 0, hasDraft: false }]));
  for (const row of rows) {
    const data = cmsNormalize(row.id, JSON.parse(row.draft));
    const published = row.published ? cmsNormalize(row.id, JSON.parse(row.published)) : cmsSeed[row.id];
    records.set(row.id, {
      id: row.id, data, status: row.hidden ? 'hidden' : published ? 'published' : 'draft',
      revision: row.revision, hasDraft: !published || Object.keys(data).some(key => JSON.stringify(data[key]) !== JSON.stringify(published[key])),
      updatedAt: row.updated_at,
    });
  }
  const images = Object.keys(assetIndex).filter(key => key.startsWith('/assets/') && cmsImageAllowed(key));
  const uploads = new Set();
  for (const row of rows) {
    cmsMediaPaths(JSON.parse(row.draft), uploads);
    if (row.published) cmsMediaPaths(JSON.parse(row.published), uploads);
  }
  return json({ role, kinds: cmsKinds, records: [...records.values()], images: [...images, ...uploads] });
}

async function cmsSave(request, env, role) {
  const form = await readJsonBody(request, 320000);
  if (!form || typeof form.id !== 'string' || !cmsIdPattern.test(form.id) || form.id.length > 94 ||
      !Number.isSafeInteger(form.revision) || form.revision < 0 || !['save', 'publish', 'hide'].includes(form.action)) {
    return json({ message: 'Yêu cầu chỉnh sửa không hợp lệ.' }, 400);
  }
  const { id, action, revision } = form;
  if (!cmsCanPublish(role) && action !== 'save') return json({ message: 'Tài khoản này chưa có quyền xuất bản hoặc ẩn nội dung.' }, 403);
  const [kind] = id.split('/');
  const type = cmsKinds[kind];
  const initial = cmsSeed[id];
  if (!initial && !type.create) return json({ message: 'Mục nội dung không tồn tại.' }, 404);
  if (action === 'hide' && !type.create) return json({ message: 'Mục này cần hiển thị trên website.' }, 422);

  let data;
  try {
    if (!form.data || typeof form.data !== 'object' || Array.isArray(form.data)) throw new Error('Dữ liệu nội dung không hợp lệ.');
    data = cmsValidateFields(type.fields, cmsNormalize(id, form.data, false), action === 'publish');
    if (kind === 'product') {
      if (data.specs.some(row => row.cells.length !== data.specColumns.length)) {
        throw new Error('Số ô trong mỗi dòng phải khớp với số cột bổ sung.');
      }
      if (action === 'publish') {
        const names = [data.specCode, data.specSize, data.specThickness, ...data.specColumns.map(c => c.label)];
        if (new Set(names.map(s => s.toLowerCase())).size !== names.length) throw new Error('Tên cột quy cách không được trùng nhau.');
        data.specs = data.specs.filter(row => row.code || row.size || row.thickness || row.cells.some(c => c.value));
      }
    }
    if (action === 'publish' && data.sections?.some(section => !section.bodyHtml && !section.body && !section.image && !section.table)) {
      throw new Error('Nhập nội dung cho từng mục bài viết trước khi xuất bản.');
    }
    const anchors = data.sections?.map(section => section.anchor).filter(Boolean);
    if (action === 'publish' && anchors && new Set(anchors).size !== anchors.length) throw new Error('Các ID mục lục cần khác nhau.');
    if (data.compareWith && id === 'product/' + data.compareWith) throw new Error('Chọn một dòng sản phẩm khác để đối chiếu.');
    if (initial?.title && !type.fields.title) data.title = initial.title;
  } catch (error) {
    return json({ message: error.message }, 422);
  }
  const draft = JSON.stringify({ ...data, _presentationVersion: 1 });
  const date = new Date().toISOString();
  const publish = action === 'publish';
  const hide = action === 'hide';
  const result = revision === 0
    ? await env.DB.prepare(`
      INSERT INTO cms_entries (id, draft, published, hidden, revision, published_at, updated_at)
      VALUES (?, ?, ?, ?, 1, ?, ?) ON CONFLICT(id) DO NOTHING
      `).bind(id, draft, publish ? draft : null, Number(hide), publish ? date : null, date).run()
    : await env.DB.prepare(`
      UPDATE cms_entries SET draft = ?,
        published = CASE WHEN ? THEN ? ELSE published END,
        hidden = CASE WHEN ? THEN 1 WHEN ? THEN 0 ELSE hidden END,
        revision = revision + 1,
        published_at = CASE WHEN ? THEN ? ELSE published_at END,
        updated_at = ?
      WHERE id = ? AND revision = ?
      `).bind(draft, Number(publish), draft, Number(hide), Number(publish), Number(publish), date, date, id, revision).run();
  if (!result.meta.changes) return json({ message: 'Mục này vừa được thay đổi. Tải lại CMS trước khi lưu tiếp.' }, 409);
  return json({ ok: true, revision: revision + 1, updatedAt: date });
}

function cmsFileType(bytes) {
  if (bytes.length < 16) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if ([137,80,78,71,13,10,26,10].every((value, i) => bytes[i] === value)) return 'image/png';
  const header = String.fromCharCode(...bytes.slice(0, 12));
  return header.startsWith('RIFF') && header.endsWith('WEBP') ? 'image/webp' : null;
}

async function cmsUpload(request, env) {
  const length = Number(request.headers.get('Content-Length'));
  if (length > cmsUploadMax) return json({ message: 'Ảnh vượt quá 2 MB.' }, 413);
  const parts = [];
  let size = 0;
  if (!request.body) return json({ message: 'Chọn một ảnh để tải lên.' }, 400);
  const reader = request.body.getReader();
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > cmsUploadMax) {
      await reader.cancel();
      return json({ message: 'Ảnh vượt quá 2 MB.' }, 413);
    }
    parts.push(value);
  }
  const buffer = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {
    buffer.set(part, offset);
    offset += part.length;
  }
  const type = cmsFileType(buffer);
  if (!type) return json({ message: 'Chọn ảnh JPG, PNG hoặc WebP.' }, 415);
  const id = crypto.randomUUID();
  await env.CMS_MEDIA.put(id, buffer, { httpMetadata: { contentType: type } });
  return json({ path: '/media/' + id }, 201);
}

async function cmsMedia(request, env, path) {
  if (!cmsMediaPattern.test(path)) return new Response('Không tìm thấy ảnh.', { status: 404 });
  if (request.method !== 'GET' && request.method !== 'HEAD') return json({ message: 'Phương thức không hợp lệ.' }, 405, 'GET, HEAD');
  const admin = await cmsRole(request, env);
  if (!admin) {
    const live = cmsPublic(await cmsRows(env));
    const published = Array.from(live.values()).some(item => cmsMediaPaths(item).has(path));
    if (!published) return new Response('Không tìm thấy ảnh.', { status: 404 });
  }
  const key = path.slice('/media/'.length);
  const object = request.method === 'HEAD' ? await env.CMS_MEDIA.head(key) : await env.CMS_MEDIA.get(key);
  if (!object) return new Response('Không tìm thấy ảnh.', { status: 404 });
  return new Response(request.method === 'HEAD' ? null : object.body, { headers: {
    'Content-Type': object.httpMetadata.contentType, 'X-Content-Type-Options': 'nosniff',
    'Cache-Control': admin ? 'private, no-store' : 'private, max-age=300',
    'Content-Length': String(object.size),
  } });
}

async function cmsDealerRequests(request, env, url) {
  if (request.method === 'GET') {
    const page = Number(url.searchParams.get('page') ?? 0);
    if (!Number.isSafeInteger(page) || page < 0 || page > 1000000) return json({ message: 'Trang đăng ký không hợp lệ.' }, 400);
    const { results } = await env.DB.prepare(`
      SELECT id, name, phone, region, message, created_at, status, internal_note, revision
      FROM dealer_requests ORDER BY created_at DESC, id DESC LIMIT 31 OFFSET ?
    `).bind(page * 30).all();
    return json({ requests: results.slice(0, 30), hasMore: results.length > 30 });
  }
  const form = await readJsonBody(request);
  if (!form || typeof form.id !== 'string' || !requestIdPattern.test(form.id) ||
      !['new', 'contacted', 'closed'].includes(form.status) ||
      !Number.isSafeInteger(form.revision) || form.revision < 0 ||
      typeof form.note !== 'string' || form.note.length > 2000) {
    return json({ message: 'Dữ liệu xử lý đăng ký không hợp lệ.' }, 400);
  }
  const result = await env.DB.prepare(`
    UPDATE dealer_requests SET status = ?, internal_note = ?, revision = revision + 1
    WHERE id = ? AND revision = ?
  `).bind(form.status, form.note.trim(), form.id, form.revision).run();
  return result.meta.changes
    ? json({ ok: true, revision: form.revision + 1 })
    : json({ message: 'Đăng ký đã thay đổi. Tải lại danh sách trước khi lưu.' }, 409);
}

async function cmsPreview(request, env) {
  if (request.method !== 'GET') return json({ message: 'Bản xem thử chỉ đọc.' }, 405, 'GET');
  const published = cmsPublic(await cmsRows(env));
  const records = [...published].map(([id, data]) => ({ id, data: { ...data }, status: 'published' }));
  for (const { data } of records) {
    for (const [key, kind] of [['projectIds', 'project'], ['projectOrder', 'project'], ['articleOrder', 'article']]) {
      if (Array.isArray(data[key])) data[key] = data[key].filter(slug => published.has(kind + '/' + slug));
    }
    for (const [key, kind] of [['contactProject', 'project'], ['compareWith', 'product']]) {
      if (data[key] && !published.has(kind + '/' + data[key])) data[key] = '';
    }
  }
  return json({ role: 'preview', kinds: cmsKinds, records, images: [] });
}

async function cmsApi(request, env, url) {
  if (url.pathname === '/api/cms/public-preview') return cmsPreview(request, env);
  const claim = url.pathname === '/api/cms/invitations/claim';
  const read = request.method === 'GET';
  if (!read && request.method !== 'POST') return json({ message: 'Phương thức không hợp lệ.' }, 405, 'GET, POST');
  if (!read && request.headers.get('Origin') !== url.origin) return json({ message: 'Mở CMS trên website FVN để lưu nội dung.' }, 403);
  if (claim) return cmsClaimInvite(request, env);

  const role = await cmsRole(request, env);
  if (!role) return json({ message: 'Tài khoản này chưa có quyền vào CMS FVN.' }, 403);
  const invitations = url.pathname === '/api/cms/invitations';
  const inbox = url.pathname === '/api/cms/dealer-requests';
  if (invitations || inbox) {
    if (role !== 'owner') return json({ message: 'Mục này chỉ dành cho chủ sở hữu FVN.' }, 403);
    return invitations ? cmsManageInvites(request, env) : cmsDealerRequests(request, env, url);
  }
  if (url.pathname === '/api/cms') {
    if (read) return cmsList(env, role);
    if (request.headers.get('Content-Type')?.split(';')[0] !== 'application/json') return json({ message: 'Định dạng gửi không hợp lệ.' }, 415);
    return cmsSave(request, env, role);
  }
  if (!read && url.pathname === '/api/cms/media') return cmsUpload(request, env);
  return json({ message: 'Không tìm thấy đường dẫn.' }, 404);
}
