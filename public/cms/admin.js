const previewMode = document.body.hasAttribute('data-cms-preview');
const nav = document.querySelector('.cms-nav');
const list = document.querySelector('.cms-list');
const listPanel = document.querySelector('.cms-records');
const listTitle = document.querySelector('#cms-list-title');
const statusLine = document.querySelector('.cms-status');
const editor = document.querySelector('#cms-editor-form');
const fields = document.querySelector('.cms-fields');
const createDialog = document.querySelector('#cms-create');
const newForm = createDialog.querySelector('form');
const addArticle = document.querySelector('#cms-add-article');
const richEditors = new Set();
let activeUploads = 0;
const dealerPanel = document.querySelector('.cms-dealer-panel');
const openGroups = new Set();
const inboxDirty = new Set();
const leadStates = { new: 'Mới', contacted: 'Đã liên hệ', closed: 'Đã xử lý' };
const publicLink = document.querySelector('.cms-public-link');
const previewLink = document.querySelector('.cms-preview-link');

let role = null;
let kinds = {};
let records = [];
let kind = 'home';
let current = null;
let dirty = false;
let busy = false;

const stateText = { published: 'Đang hiển thị', draft: 'Bản nháp', hidden: 'Đã ẩn' };
const routes = { settings: '/', home: '/', product: '/san-pham/', project: '/cong-trinh/', article: '/tin-tuc/' };

function element(tag, text, className) {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  if (className) el.className = className;
  return el;
}

function button(text, className, onClick) {
  const el = element('button', text, className);
  el.type = 'button';
  el.addEventListener('click', onClick);
  return el;
}

function setStatus(text, tone = '') {
  statusLine.textContent = text;
  statusLine.dataset.tone = tone;
  statusLine.hidden = !text;
}

function setBusy(value) {
  busy = value;
  editor.setAttribute('aria-busy', String(value));
  fields.inert = value;
  editor.querySelectorAll('.cms-actions button').forEach(el => el.disabled = value);
}

function canSwitch() {
  return !busy && !activeUploads && (!(dirty || inboxDirty.size) || window.confirm('Chuyển mục và bỏ các sửa đổi chưa lưu?'));
}

function kindFor(id) {
  return id.split('/')[0];
}

function cleanSlug(title) {
  return title.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70).replace(/-+$/, '');
}

function defaults(definition) {
  return Object.fromEntries(Object.entries(definition).map(([key, [, type, opts]]) =>
    [key, ['rows', 'projects', 'articles'].includes(type) ? [] : type === 'select' ? Object.keys(opts)[0] : '']));
}

function selectKind(key) {
  kind = key;
  current = structuredClone(records.find(record => kindFor(record.id) === kind) ?? null);
  dirty = false;
  inboxDirty.clear();
  openGroups.clear();
  setStatus('');
  render();
  if (kind === 'inbox') loadDealerRequests(0);
}

function showCreateDialog() {
  newForm.reset();
  createDialog.querySelector('h2').textContent = { article: 'Tạo bài viết', product: 'Thêm sản phẩm' }[kind] ?? 'Tạo nội dung';
  newForm.querySelector('.cms-dialog-error').textContent = '';
  createDialog.showModal();
}

addArticle.addEventListener('click', () => {
  if (previewMode || !canSwitch()) return;
  if (kind !== 'article') selectKind('article');
  showCreateDialog();
});

function renderNavigation() {
  const groups = Object.entries(kinds);
  if (role === 'owner') groups.push(['inbox', { label: 'Hồ sơ đại lý' }]);
  nav.replaceChildren(...groups.map(([key, value]) => {
    const el = button(value.label, '', () => {
      if (key === kind || !canSwitch()) return;
      selectKind(key);
    });
    el.setAttribute('aria-pressed', String(key === kind));
    return el;
  }));
  const matching = records.filter(r => kindFor(r.id) === kind);
  listPanel.hidden = kind === 'inbox' || !kinds[kind];
  listTitle.textContent = kinds[kind]?.create ? 'Danh sách ' + kinds[kind].label.toLocaleLowerCase('vi') : 'Đang quản lý';
  list.replaceChildren(...matching.map(record => {
    const item = button('', 'cms-list-item', () => {
      if (current?.id === record.id || !canSwitch()) return;
      current = structuredClone(record);
      openGroups.clear();
      dirty = false;
      setStatus('');
      render();
    });
    item.setAttribute('aria-pressed', String(record.id === current?.id));
    const badge = element('span', record.hasDraft && record.status === 'published' ? 'Có bản nháp' : stateText[record.status], 'cms-badge');
    badge.dataset.state = record.hasDraft && record.status === 'published' ? 'draft' : record.status;
    item.append(element('strong', record.data.title || record.id.split('/')[1]), badge);
    return item;
  }));
  if (!previewMode && kinds[kind]?.create && kind !== 'article') list.prepend(button(kind === 'product' ? 'Thêm sản phẩm' : 'Tạo mới', 'button button-outline', () => {
    if (canSwitch()) showCreateDialog();
  }));
}

function update(data, key, value) {
  data[key] = value;
  dirty = true;
}

async function api(url, options) {
  const response = await fetch(url, options);
  const result = await response.json();
  if (!response.ok) throw new Error(result.message ?? 'Yêu cầu không thành công.');
  return result;
}

function mediaField(key, label, data, required) {
  const frame = element('fieldset', '', 'cms-media-picker');
  frame.append(element('legend', label));
  const image = element('img', '', 'cms-image-preview');
  image.alt = '';
  const inputLabel = element('label', 'Ảnh từ bộ tư liệu hoặc đường dẫn ảnh đã tải', 'cms-field');
  const input = element('input');
  input.setAttribute('list', 'cms-images');
  input.spellcheck = false;
  input.required = required;
  input.value = data[key] ?? '';
  inputLabel.append(input);
  const renderPreview = () => {
    const safe = /^\/(?:assets\/[\w.-]+\.(?:webp|png|jpe?g)|media\/[\da-f-]{36})$/i.test(input.value);
    if (safe) image.src = input.value;
    else image.removeAttribute('src');
    image.hidden = !safe;
  };
  input.addEventListener('input', () => {
    update(data, key, input.value);
    renderPreview();
  });
  const chooser = element('input');
  chooser.type = 'file';
  chooser.accept = 'image/jpeg,image/png,image/webp';
  chooser.hidden = true;
  const upload = button('Tải ảnh mới', 'cms-upload', () => chooser.click());
  chooser.addEventListener('change', async () => {
    const file = chooser.files[0];
    if (!file || busy) return;
    if (file.size > 2 * 1024 * 1024) {
      setStatus('Ảnh cần có dung lượng tối đa 2 MB.', 'error');
      return;
    }
    setBusy(true);
    upload.disabled = true;
    setStatus('Đang tải ảnh…');
    try {
      const { path } = await api('/api/cms/media', { method:'POST', headers:{'Content-Type':file.type || 'application/octet-stream'}, body:file });
      input.value = path;
      update(data, key, path);
      renderPreview();
      setStatus('Ảnh đã tải lên. Lưu bản nháp hoặc xuất bản để dùng ảnh.');
    } catch (error) {
      setStatus(error.message, 'error');
    } finally {
      chooser.value = '';
      upload.disabled = false;
      setBusy(false);
    }
  });
  renderPreview();
  frame.append(image, inputLabel, chooser, upload);
  return frame;
}

function specTable(data) {
  const frame = element('fieldset', '', 'cms-spec-grid cms-wide');
  frame.append(element('legend', 'Bảng quy cách'));
  const rows = data.specs;
  const columns = data.specColumns;
  const base = [['specCode','code'], ['specSize','size'], ['specThickness','thickness']];
  const scroll = element('div', '', 'cms-spec-scroll');
  const tools = element('div', '', 'cms-row-tools');
  const input = (object, key, label, required = false) => {
    const field = element('input');
    field.value = object[key] || '';
    field.maxLength = 250;
    field.required = required;
    field.setAttribute('aria-label', label);
    field.placeholder = required ? 'Tên cột' : '—';
    field.addEventListener('input', () => update(object, key, field.value));
    return field;
  };
  function draw() {
    const table = element('table');
    const header = table.createTHead().insertRow();
    function heading(object, key, index) {
      const th = element('th');
      th.scope = 'col';
      th.append(input(object, key, 'Tên cột ' + (header.cells.length + 1), true));
      if (index !== undefined) th.append(button('Xóa cột', 'text-link', () => {
        if (rows.some(row => row.cells[index].value) && !confirm('Xóa cột và toàn bộ dữ liệu trong cột này?')) return;
        columns.splice(index, 1);
        for (const row of rows) row.cells.splice(index, 1);
        dirty = true;
        draw();
      }));
      header.append(th);
    }
    for (const [label] of base) heading(data, label);
    columns.forEach((col, i) => heading(col, 'label', i));
    header.append(element('th', 'Thao tác'));
    const body = table.createTBody();
    rows.forEach((row, index) => {
      const tr = body.insertRow();
      const prefix = 'Dòng ' + (index + 1) + ' · ';
      for (const [label, key] of base) tr.insertCell().append(input(row, key, prefix + data[label]));
      columns.forEach((col, i) => tr.insertCell().append(input(row.cells[i], 'value', prefix + col.label)));
      const actions = tr.insertCell();
      for (const [name, step] of [['Lên', -1], ['Xuống', 1]]) {
        const move = button(name, 'text-link', () => {
          rows.splice(index + step, 0, rows.splice(index, 1)[0]);
          dirty = true;
          draw();
        });
        move.disabled = !rows[index + step];
        actions.append(move);
      }
      actions.append(button('Xóa', 'text-link', () => {
        if (!confirm('Xóa dòng quy cách này?')) return;
        rows.splice(index, 1);
        dirty = true;
        draw();
      }));
    });
    scroll.replaceChildren(table);
    addRow.disabled = rows.length >= 35;
    addColumn.disabled = columns.length >= 35;
    return table;
  }
  const addRow = button('Thêm dòng', 'button button-outline', () => {
    rows.push({code:'', size:'', thickness:'', cells:columns.map(() => ({value:''}))});
    dirty = true;
    draw().tBodies[0].lastElementChild.querySelector('input').focus();
  });
  const addColumn = button('Thêm cột', 'button button-outline', () => {
    columns.push({label:''});
    for (const row of rows) row.cells.push({value:''});
    dirty = true;
    draw().tHead.rows[0].cells[base.length + columns.length - 1].querySelector('input').focus();
  });
  tools.append(addRow, addColumn);
  frame.append(element('p', 'Sửa tên cột ngay trong bảng. Nhập cả đơn vị cho kích thước và độ dày. Kéo ngang để xem thêm cột.', 'note'), tools, scroll);
  draw();
  return frame;
}

function projectUploads(rows) {
  const box = element('div', '', 'cms-project-uploads');
  const chooser = element('input');
  chooser.type = 'file';
  chooser.multiple = true;
  chooser.hidden = true;
  chooser.accept = 'image/jpeg,image/png,image/webp';
  const upload = button('Tải ảnh công trình', 'button button-outline', () => chooser.click());
  upload.disabled = rows.length >= 35;
  box.append(element('p', 'Có thể chọn nhiều ảnh cùng lúc, tối đa 2 MB/ảnh. Ảnh đầu tiên sẽ hiện khi khách bấm vào màu.', 'note'), chooser, upload);
  chooser.addEventListener('change', async () => {
    const files = Array.from(chooser.files);
    chooser.value = '';
    if (busy || !files.length) return;
    if (rows.length + files.length > 35) return setStatus('Mỗi màu có tối đa 35 ảnh công trình.', 'error');
    if (files.some(f => f.size > 2 * 1024 * 1024)) return setStatus('Mỗi ảnh cần có dung lượng tối đa 2 MB.', 'error');
    let count = 0;
    setBusy(true);
    try {
      for (const file of files) {
        setStatus(`Đang tải ảnh ${count + 1}/${files.length}…`);
        const {path} = await api('/api/cms/media', {method:'POST', headers:{'Content-Type':file.type || 'application/octet-stream'}, body:file});
        rows.push({image:path, caption:''});
        dirty = true;
        count++;
      }
      setStatus(`Đã thêm ${count} ảnh. Lưu bản nháp hoặc xuất bản để giữ thay đổi.`);
    } catch (error) {
      setStatus(`Đã thêm ${count}/${files.length} ảnh. ${error.message}`, 'error');
    } finally {
      setBusy(false);
      if (count) renderEditor();
    }
  });
  return box;
}

function repeatField(key, label, spec, data) {
  const frame = element('fieldset', '', 'cms-repeat cms-wide');
  frame.append(element('legend', label));
  const rows = data[key];
  if (key === 'projectPhotos') frame.append(projectUploads(rows));
  else if (!rows.length) frame.append(element('p', 'Chưa có mục nào.', 'note'));
  rows.forEach((row, index) => {
    const panel = element('div', '', 'cms-repeat-row');
    const top = element('div', '', 'cms-row-top');
    const tools = element('div', '', 'cms-row-tools');
    const reorder = (direction) => {
      [rows[index], rows[index + direction]] = [rows[index + direction], rows[index]];
      dirty = true;
      renderEditor();
    };
    const up = button('Lên', '', () => reorder(-1));
    const down = button('Xuống', '', () => reorder(1));
    up.disabled = index === 0;
    down.disabled = index === rows.length - 1;
    const remove = button('Bỏ', '', () => {
      rows.splice(index, 1);
      dirty = true;
      renderEditor();
    });
    remove.setAttribute('aria-label', `Bỏ mục ${index + 1} trong ${label}`);
    tools.append(up,down,remove);
    const rowTitle = key === 'projectPhotos' ? `Ảnh ${index + 1}` : key === 'heroSlides' ? `Slide ${index + 2}` : row.heading || row.name || row.label || row.code || `${label} ${index + 1}`;
    top.append(element('strong', rowTitle), tools);
    const content = element('div', '', 'cms-row-fields');
    for (const [name, field] of Object.entries(spec)) {
      if (key === 'sections' && (name === 'body' ||
          (!row.image && ['image', 'imageAlt', 'imageCaption'].includes(name)) || (!row.table && name === 'table'))) continue;
      content.append(renderField(name, field, row));
    }
    panel.append(top,content);
    frame.append(panel);
  });
  frame.append(button(key === 'projectPhotos' ? 'Chọn ảnh từ thư viện' : key === 'sections' ? 'Thêm mục bài viết' : key === 'heroSlides' ? 'Thêm slide' : 'Thêm mục', 'button button-outline', () => {
    if (rows.length >= 35) return setStatus('Đã đạt giới hạn 35 mục.', 'error');
    rows.push(defaults(spec));
    dirty = true;
    renderEditor();
  }));
  return frame;
}

function relationField(key, label, data, relation) {
  const frame = element('fieldset', '', 'cms-repeat cms-wide');
  frame.append(element('legend', label));
  const items = records.filter(item => kindFor(item.id) === relation && item.status !== 'hidden');
  const names = new Map(items.map(record => [record.id.split('/')[1], record.data.title]));
  const selected = data[key];
  const slugs = [...selected, ...[...names.keys()].filter(slug => !selected.includes(slug))];
  for (const slug of slugs) {
    const index = selected.indexOf(slug);
    const wrap = element('div', '', 'cms-relation');
    const line = element('label', '', 'cms-project-check');
    const check = element('input');
    check.type = 'checkbox';
    check.checked = index >= 0;
    check.addEventListener('change', () => {
      update(data, key, check.checked ? [...data[key], slug] : data[key].filter(item => item !== slug));
      renderEditor();
    });
    line.append(check, element('span', names.get(slug) || slug));
    wrap.append(line);
    if (index >= 0) {
      const tools = element('div', '', 'cms-row-tools');
      for (const [direction, text] of [[-1, 'Lên'], [1, 'Xuống']]) {
        const move = button(text, '', () => {
          [selected[index], selected[index + direction]] = [selected[index + direction], selected[index]];
          dirty = true;
          renderEditor();
        });
        move.disabled = !selected[index + direction];
        move.setAttribute('aria-label', `${text} · ${names.get(slug) || slug}`);
        tools.append(move);
      }
      wrap.append(tools);
    }
    frame.append(wrap);
  }
  return frame;
}

function layoutField(key, label, options, data) {
  const box = element('fieldset', '', 'cms-layout cms-wide');
  box.append(element('legend', label),
    element('p', 'Kéo tay nắm để đổi thứ tự hoặc dùng nút Lên và Xuống. Bật các khối cần hiển thị.', 'cms-layout-hint'));
  const stack = element('ol', '', 'cms-layout-stack');
  const announcement = element('p', '', 'cms-layout-announcement');
  announcement.setAttribute('role', 'status');
  const rows = data[key];
  let drag;

  function refreshButtons() {
    [...stack.children].forEach((row, index) => {
      row.querySelector('[data-move="up"]').disabled = index === 0;
      row.querySelector('[data-move="down"]').disabled = index === rows.length - 1;
    });
  }

  function move(row, index, focusControl) {
    const from = rows.findIndex(item => item.id === row.dataset.section);
    if (from === index || index < 0 || index >= rows.length) return;
    const [section] = rows.splice(from, 1);
    rows.splice(index, 0, section);
    stack.insertBefore(row, stack.children[index + Number(index > from)] ?? null);
    dirty = true;
    refreshButtons();
    const fallback = row.querySelector(focusControl)?.disabled ? '.cms-layout-grip' : focusControl;
    row.querySelector(fallback)?.focus({ preventScroll: true });
    announcement.textContent = `${options[section.id]} ở vị trí ${index + 1} trên ${rows.length}.`;
  }

  function dropTarget(event) {
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest('.cms-layout-row');
    if (!target || target.parentElement !== stack || target === drag.row) return null;
    const bounds = target.getBoundingClientRect();
    const after = event.clientY > bounds.top + bounds.height / 2;
    return { target, after };
  }

  function clearDropTarget() {
    if (drag.target) delete drag.target.dataset.drop;
  }

  function markDropTarget(position) {
    clearDropTarget();
    const hit = dropTarget(position);
    drag.target = hit?.target;
    if (hit) hit.target.dataset.drop = hit.after ? 'after' : 'before';
  }

  function scrollWhileDragging() {
    if (!drag) return;
    const edge = 48;
    const { clientY } = drag.position;
    const step = clientY < edge ? -8 : clientY > window.innerHeight - edge ? 8 : 0;
    if (step) {
      window.scrollBy(0, step);
      markDropTarget(drag.position);
    }
    drag.frame = requestAnimationFrame(scrollWhileDragging);
  }

  for (const section of rows) {
    const name = options[section.id];
    const row = element('li', '', 'cms-layout-row');
    row.dataset.section = section.id;
    const grip = element('button', '', 'cms-layout-grip');
    grip.type = 'button';
    grip.setAttribute('aria-label', 'Kéo để di chuyển ' + name);
    grip.title = 'Kéo để đổi thứ tự';
    for (const glyph of ['up', 'down']) {
      const control = element('span', '', 'cms-grip-' + glyph);
      control.setAttribute('aria-hidden', 'true');
      grip.append(control);
    }
    grip.addEventListener('keydown', event => {
      const direction = { ArrowUp: -1, ArrowDown: 1 }[event.key];
      if (direction && !busy) {
        event.preventDefault();
        move(row, rows.indexOf(section) + direction, '.cms-layout-grip');
      }
    });
    grip.addEventListener('pointerdown', event => {
      if (busy || drag || !event.isPrimary || event.button !== 0) return;
      grip.setPointerCapture(event.pointerId);
      drag = { row, id: event.pointerId, position: event, frame: requestAnimationFrame(scrollWhileDragging) };
      row.dataset.dragging = '';
    });
    grip.addEventListener('pointermove', event => {
      if (drag?.id !== event.pointerId) return;
      drag.position = event;
      markDropTarget(event);
    });
    const endDrag = event => {
      if (drag?.id !== event.pointerId) return;
      const hit = event.type === 'pointerup' ? dropTarget(event) : null;
      clearDropTarget();
      delete row.dataset.dragging;
      cancelAnimationFrame(drag.frame);
      drag = null;
      if (hit) {
        const from = rows.findIndex(item => item.id === section.id);
        const target = rows.findIndex(item => item.id === hit.target.dataset.section);
        move(row, target + Number(hit.after) - Number(from < target), '.cms-layout-grip');
      }
    };
    grip.addEventListener('pointerup', endDrag);
    grip.addEventListener('pointercancel', endDrag);
    grip.addEventListener('lostpointercapture', endDrag);

    const toggle = element('label', '', 'cms-layout-switch');
    const check = element('input');
    check.type = 'checkbox';
    check.role = 'switch';
    check.checked = section.visible;
    check.setAttribute('aria-label', 'Hiển thị ' + name);
    const state = element('span', section.visible ? 'Bật' : 'Tắt');
    check.addEventListener('change', () => {
      section.visible = check.checked;
      dirty = true;
      state.textContent = check.checked ? 'Bật' : 'Tắt';
    });
    toggle.append(check, state);

    const controls = element('div', '', 'cms-layout-controls');
    for (const [id, direction, text] of [['up', -1, 'Lên'], ['down', 1, 'Xuống']]) {
      const selector = `[data-move="${id}"]`;
      const control = button(text, '', () => move(row, rows.indexOf(section) + direction, selector));
      control.dataset.move = id;
      control.setAttribute('aria-label', text + ' · ' + name);
      controls.append(control);
    }
    row.append(grip, element('strong', name, 'cms-layout-name'), toggle, controls);
    stack.append(row);
  }
  refreshButtons();
  box.append(stack, announcement);
  return box;
}

function entrySelect(key, label, data, type) {
  const wrap = element('label', label, 'cms-field');
  const select = element('select');
  select.add(new Option('Không chọn', ''));
  for (const record of records.filter(r => kindFor(r.id) === type && r.id !== current.id)) {
    const title = record.data.title + (record.status === 'published' ? '' : ' · ' + stateText[record.status]);
    select.add(new Option(title, record.id.split('/')[1]));
  }
  if (data[key] && ![...select.options].some(option => option.value === data[key])) {
    select.add(new Option(data[key], data[key]));
  }
  select.value = data[key];
  select.addEventListener('change', () => update(data, key, select.value));
  wrap.append(select);
  return wrap;
}

function richField(key, label, data) {
  const container = element('div', '', 'cms-rich-field cms-wide');
  const host = element('div', '', 'cms-rich-host');
  const ready = element('p', 'Đang tải trình soạn thảo…', 'cms-rich-status');
  const slot = { destroy: null };
  host.append(ready);
  container.append(element('p', label, 'cms-rich-label'), host);
  richEditors.add(slot);

  const observer = new IntersectionObserver(async ([entry]) => {
    if (!entry.isIntersecting) return;
    observer.disconnect();
    try {
      const { mountArticleEditor } = await import(previewMode ? '/admin/preview-rich.js' : '/cms/article-editor.js');
      if (!richEditors.has(slot)) return;
      slot.destroy = mountArticleEditor(host, {
        html: data[key],
        plainText: data.body ?? '',
        editable: !previewMode,
        label,
        onChange: html => {
          update(data, key, html);
          data.body = '';
        },
        onUpload: delta => { activeUploads += delta; },
      });
    } catch {
      if (richEditors.has(slot)) {
        ready.textContent = 'Chưa tải được trình soạn thảo. Tải lại trang để thử lại.';
        host.replaceChildren(ready);
      }
    }
  });
  slot.destroy = () => observer.disconnect();
  observer.observe(host);
  return container;
}

function renderField(key, [label, type, options], data) {
  if (type === 'rich') return richField(key, label, data);
  if (type === 'layout') return layoutField(key, label, options, data);
  if (['product', 'project'].includes(type)) return entrySelect(key, label, data, type);
  if (type === 'rows') return repeatField(key, label, options, data);
  if (['projects','articles'].includes(type)) return relationField(key, label, data, type.slice(0, -1));
  if (type === 'image') return mediaField(key, label, data, options === true);
  const wrap = element('label', label, 'cms-field' + (type === 'textarea' ? ' cms-wide' : ''));
  const input = element(type === 'textarea' ? 'textarea' : type === 'select' ? 'select' : 'input');
  if (type === 'select') {
    for (const [value, text] of Object.entries(options)) input.add(new Option(text, value));
  } else {
    input.maxLength = type === 'textarea' ? 5000 : 250;
    if (type === 'phone') input.type = 'tel';
    if (key === 'widgetPhone') input.placeholder = 'Để trống để dùng hotline trang chủ';
    if (type === 'href') input.placeholder = '/#san-pham hoặc https://…';
    if (type === 'textarea') input.rows = 4;
  }
  input.value = data[key] ?? '';
  input.required = options === true;
  input.addEventListener('input', () => {
    update(data, key, input.value);
    if (key === 'title') document.querySelector('#cms-title').textContent = input.value;
  });
  wrap.append(input);
  return wrap;
}

function renderEditor() {
  for (const rich of richEditors) rich.destroy();
  richEditors.clear();
  const title = document.querySelector('#cms-title');
  const type = document.querySelector('.cms-type');
  const state = document.querySelector('.cms-state');
  editor.hidden = !current;
  dealerPanel.hidden = kind !== 'inbox';
  if (!current) {
    title.textContent = kind === 'inbox' ? 'Hồ sơ đại lý' : 'Chọn một mục nội dung';
    type.textContent = '';
    delete state.dataset.state;
    state.textContent = kind === 'inbox' ? 'Các đăng ký đã nhận từ form trước đây.' : '';
    publicLink.hidden = true;
    previewLink.hidden = true;
    return;
  }
  const [,slug] = current.id.split('/');
  title.textContent = current.data.title || slug;
  type.textContent = kinds[kind].label;
  state.dataset.state = current.hasDraft && current.status === 'published' ? 'draft' : current.status;
  state.textContent = stateText[current.status] + (current.status === 'published' && current.hasDraft ? ' · Có bản nháp' : '');
  publicLink.href = routes[kind] + (['home', 'settings'].includes(kind) ? '' : slug + '.html');
  publicLink.hidden = current.status !== 'published';
  previewLink.href = publicLink.getAttribute('href') + '?cms-preview=' + encodeURIComponent(current.id);
  previewLink.hidden = !current.revision || (current.status === 'published' && !current.hasDraft);
  editor.querySelector('button[type="submit"]').hidden = !canPublish();
  editor.querySelector('[data-action="hide"]').hidden = !canPublish() || !kinds[kind].create || current.status !== 'published';
  const groupEntries = Object.entries(kinds[kind].groups);
  editor.querySelector('.cms-actions').hidden = previewMode;
  fields.replaceChildren(...groupEntries.map(([label, keys], index) => {
    const group = element('details', '', 'cms-field-group');
    group.open = !openGroups.size ? index === 0 : openGroups.has(label);
    const summary = element('summary');
    summary.append(element('h2', label, 'cms-section-title'));
    group.append(summary);
    const groupFields = element('div', '', 'cms-group-fields');
    for (const key of keys) {
      if (kind === 'product' && ['specCode', 'specSize', 'specThickness'].includes(key)) continue;
      const field = key === 'specs' ? specTable(current.data) : renderField(key, kinds[kind].fields[key], current.data);
      if (key === 'heroText') {
        field.classList.add('cms-wide');
        field.append(element('span', 'Mỗi slide có hai ảnh. Điện thoại dưới 768 px dùng ảnh dọc. Nếu bỏ trống, trang sẽ dùng ảnh máy tính và cắt hai bên. Đặt chữ cách mép ảnh ít nhất 10%. Tối đa 2 MB mỗi ảnh.', 'note'));
      }
      groupFields.append(field);
    }
    group.append(groupFields);
    group.querySelector('summary').addEventListener('click', () => {
      if (!openGroups.size) openGroups.add(groupEntries[0][0]);
      if (group.open) openGroups.delete(label);
      else openGroups.add(label);
    });
    return group;
  }));
  if (previewMode) {
    for (const input of fields.querySelectorAll('button, input, select, textarea')) input.disabled = true;
  }
}

function render() {
  renderNavigation();
  renderEditor();
}

async function load(selectId, preserveStatus = false) {
  const payload = await api(previewMode ? '/api/cms/public-preview' : '/api/cms');
  role = payload.role;
  document.querySelector('[data-open-invites]').hidden = role !== 'owner';
  kinds = payload.kinds;
  addArticle.hidden = previewMode || !kinds.article?.create;
  records = payload.records;
  document.querySelector('#cms-images').replaceChildren(...payload.images.map(path => {
    const option = element('option');
    option.value = path;
    return option;
  }));
  current = structuredClone(records.find(record => record.id === selectId) ?? records[0] ?? null);
  kind = current ? kindFor(current.id) : 'home';
  if (!preserveStatus) setStatus('');
  render();
}

async function submit(action) {
  if (previewMode || busy || !current || (!canPublish() && action !== 'save')) return;
  if (activeUploads) {
    setStatus('Chờ ảnh tải xong trước khi lưu hoặc xuất bản.', 'error');
    return;
  }
  if (action === 'publish' && !editor.reportValidity()) return;
  if (action === 'hide' && !window.confirm('Ẩn mục này khỏi website? Bạn có thể xuất bản lại từ CMS.')) return;
  setBusy(true);
  setStatus(action === 'publish' ? 'Đang xuất bản…' : 'Đang lưu…');
  try {
    const id = current.id;
    const result = await api('/api/cms', {
      method:'POST', headers:{'Content-Type':'application/json'},
      body:JSON.stringify({ id, action, revision:current.revision, data:current.data }),
    });
    current.revision = result.revision;
    dirty = false;
    setStatus({save:'Đã lưu bản nháp.',publish:'Đã xuất bản lên website.',hide:'Đã ẩn khỏi website.'}[action]);
    try {
      await load(id, true);
    } catch {
      setStatus('Đã lưu thay đổi. Tải lại CMS để cập nhật trạng thái.');
    }
  } catch (error) {
    setStatus(error.message, 'error');
  } finally {
    setBusy(false);
    if (!statusLine.hidden) statusLine.scrollIntoView({ block: 'nearest' });
  }
}

editor.addEventListener('invalid', event => {
  const group = event.target.closest('.cms-field-group');
  if (group) {
    group.open = true;
    openGroups.add(group.querySelector('summary').textContent);
  }
}, true);
function canPublish() {
  return role === 'owner' || role === 'admin';
}

editor.addEventListener('submit', event => { event.preventDefault(); submit(canPublish() ? 'publish' : 'save'); });
editor.querySelector('[data-action="save"]').addEventListener('click', () => submit('save'));
editor.querySelector('[data-action="hide"]').addEventListener('click', () => submit('hide'));

newForm.elements.title.addEventListener('input', () => {
  if (!newForm.elements.slug.dataset.edited) newForm.elements.slug.value = cleanSlug(newForm.elements.title.value);
});
newForm.elements.slug.addEventListener('input', () => { newForm.elements.slug.dataset.edited = 'true'; });
createDialog.addEventListener('close', () => { delete newForm.elements.slug.dataset.edited; });
newForm.querySelector('[data-cancel]').addEventListener('click', () => createDialog.close());
newForm.addEventListener('submit', event => {
  event.preventDefault();
  if (previewMode) return;
  const form = Object.fromEntries(new FormData(newForm));
  const id = kind + '/' + form.slug;
  if (records.some(r => r.id === id)) {
    newForm.querySelector('.cms-dialog-error').textContent = 'Đường dẫn này đã tồn tại.';
    return;
  }
  if (!form.title.trim()) {
    newForm.querySelector('.cms-dialog-error').textContent = 'Nhập tên cho mục nội dung.';
    return;
  }
  const data = { ...defaults(kinds[kind].fields), ...kinds[kind].defaults, title: form.title.trim() };
  if (kind === 'article') {
    const shared = records.find(record => record.id === 'settings/site').data;
    data.actionLabel = shared.productsLabel;
    data.actionHref = shared.productsHref;
    data.sections = [{ ...defaults(kinds.article.fields.sections[2]), heading: 'Nội dung' }];
  }
  current = { id, data, status:'draft', revision:0 };
  openGroups.clear();
  if (kind === 'article') {
    openGroups.add('Thông tin bài viết');
    openGroups.add('Nội dung bài viết');
  }
  dirty = true;
  createDialog.close();
  setStatus('Nhập nội dung và lưu bản nháp hoặc xuất bản.');
  render();
  if (kind === 'product' || kind === 'article') submit('save');
});
window.addEventListener('beforeunload', event => {
  if (dirty || inboxDirty.size) event.preventDefault();
});
const leadDate = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' });

function leadCard(record) {
  const card = element('details', '', 'cms-lead-card');
  const title = element('summary');
  const badge = element('span', leadStates[record.status]);
  title.append(element('strong', record.name), element('span', leadDate.format(new Date(record.created_at))), badge);
  const info = element('div', '', 'cms-lead-info');
  const phone = element('a', record.phone, 'text-link');
  phone.href = 'tel:' + record.phone;
  info.append(phone);
  if (record.region) info.append(element('p', record.region));
  if (record.message) info.append(element('p', record.message, 'cms-lead-message'));
  const form = element('form', '', 'cms-lead-form');
  const statusLabel = element('label', 'Trạng thái', 'cms-field');
  const select = element('select');
  for (const [value, label] of Object.entries(leadStates)) select.add(new Option(label, value));
  select.value = record.status;
  statusLabel.append(select);
  const noteLabel = element('label', 'Ghi chú nội bộ', 'cms-field');
  const note = element('textarea');
  note.rows = 2;
  note.maxLength = 2000;
  note.value = record.internal_note;
  noteLabel.append(note);
  const save = element('button', 'Lưu xử lý', 'button button-outline');
  save.type = 'submit';
  const result = element('p', '', 'cms-lead-status');
  result.setAttribute('role', 'status');
  form.append(statusLabel, noteLabel, save, result);
  form.addEventListener('input', () => inboxDirty.add(record.id));
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy) return;
    const payload = { id: record.id, status: select.value, note: note.value, revision: record.revision };
    busy = true;
    form.inert = true;
    result.textContent = 'Đang lưu…';
    try {
      const saved = await api('/api/cms/dealer-requests', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
      });
      record.revision = saved.revision;
      badge.textContent = leadStates[payload.status];
      result.textContent = 'Đã lưu xử lý.';
      inboxDirty.delete(record.id);
    } catch (error) {
      result.textContent = error.message;
    } finally {
      form.inert = false;
      busy = false;
    }
  });
  card.append(title, info, form);
  return card;
}

async function loadDealerRequests(page) {
  dealerPanel.replaceChildren();
  setStatus('Đang tải đăng ký…');
  busy = true;
  try {
    const { requests, hasMore } = await api('/api/cms/dealer-requests?page=' + page);
    setStatus('');
    dealerPanel.replaceChildren(...requests.map(leadCard));
    if (!requests.length) dealerPanel.append(element('p', 'Chưa có đăng ký đại lý.', 'note'));
    const pages = element('div', '', 'cms-actions');
    for (const [visible, text, value] of [[page > 0, 'Trang trước', page - 1], [hasMore, 'Trang sau', page + 1]]) {
      if (visible) pages.append(button(text, 'button button-outline', () => {
        if (!canSwitch()) return;
        inboxDirty.clear();
        loadDealerRequests(value);
      }));
    }
    if (pages.childElementCount) dealerPanel.append(pages);
  } catch (error) {
    setStatus(error.message, 'error');
    dealerPanel.append(button('Tải lại', 'button button-outline', () => loadDealerRequests(page)));
  } finally {
    busy = false;
  }
}

const invites = document.querySelector('#cms-invites');
const inviteList = invites.querySelector('.cms-invite-list');
const inviteStatus = invites.querySelector('[data-invite-status]');
const issuedInvite = invites.querySelector('[data-issued-invite]');
const copyInvite = invites.querySelector('[data-copy-invite]');
const inviteRoute = '/api/cms/invitations';

function updateInvite(action, id) {
  return api(inviteRoute, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, id }),
  });
}

async function loadInvites() {
  const { invitations } = await api(inviteRoute);
  inviteList.replaceChildren(...invitations.map(invite => {
    const item = element('li');
    const info = element('div');
    info.append(element('strong', invite.accepted_email || 'Chưa nhận lời mời'));
    if (!invite.accepted_email) info.append(element('small', 'Hết hạn ' + leadDate.format(new Date(invite.expires_at))));
    const revoke = button('Thu hồi', 'text-link', async () => {
      revoke.disabled = true;
      try {
        await updateInvite('revoke', invite.id);
        await loadInvites();
        inviteStatus.textContent = 'Đã thu hồi quyền từ lời mời này.';
      } catch (error) {
        inviteStatus.textContent = error.message;
        revoke.disabled = false;
      }
    });
    item.append(info, revoke);
    return item;
  }));
}

document.querySelector('[data-open-invites]').addEventListener('click', () => {
  invites.showModal();
  inviteStatus.textContent = '';
  loadInvites().catch(error => { inviteStatus.textContent = error.message; });
});

invites.querySelector('[data-new-invite]').addEventListener('click', async event => {
  const create = event.currentTarget;
  create.disabled = true;
  try {
    const { link, expiresAt } = await updateInvite('create');
    issuedInvite.value = new URL(link, location.origin).href;
    issuedInvite.parentElement.hidden = false;
    copyInvite.hidden = false;
    inviteStatus.textContent = 'Link dùng đến ' + leadDate.format(new Date(expiresAt)) + '.';
    await loadInvites();
  } catch (error) {
    inviteStatus.textContent = error.message;
  } finally {
    create.disabled = false;
  }
});

copyInvite.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(issuedInvite.value);
    inviteStatus.textContent = 'Đã sao chép link mời.';
  } catch {
    issuedInvite.select();
    inviteStatus.textContent = 'Sao chép link trong ô đã chọn.';
  }
});

load().catch(error => setStatus(error.message, 'error'));
