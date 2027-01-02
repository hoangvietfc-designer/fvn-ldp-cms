import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import Image from '@tiptap/extension-image';
import { TableKit } from '@tiptap/extension-table';
import { DOMSerializer } from '@tiptap/pm/model';
import { articleAlignments, articleAnchorPattern, articleHref, articleSizes, normalizeArticleHtml } from './article-html.js';
import { ArticleAnchor, ArticleHighlight, ArticleLayout, ArticleSubscript, ArticleSuperscript, ArticleText } from './article-editor-extensions.js';
import { articleIcon } from './article-editor-icons.js';

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

function control(label, action, { icon, glyph, compact = false } = {}) {
  const button = node('button', compact ? 'cms-rich-icon' : '');
  button.type = 'button';
  if (icon) button.append(articleIcon(icon));
  if (glyph) button.append(node('span', 'cms-rich-glyph', glyph));
  if (compact) {
    button.title = label;
    button.setAttribute('aria-label', label);
  } else {
    button.append(document.createTextNode(label));
  }
  // Keep the text selection as the mouse moves from the paper to a tool.
  button.addEventListener('mousedown', event => event.preventDefault());
  button.addEventListener('click', action);
  return button;
}

function field(label, input) {
  const wrap = node('label', 'cms-rich-field-label');
  wrap.append(node('span', '', label), input);
  return wrap;
}

function picker(label, options, action) {
  const select = node('select');
  select.setAttribute('aria-label', label);
  for (const [value, title] of options) {
    const option = node('option', '', title);
    option.value = value;
    select.append(option);
  }
  select.addEventListener('change', () => action(select.value));
  return select;
}

const canUseLocalImage = value => /^(?:\/media\/[0-9a-f-]{36}|\/assets\/[a-z0-9/_-]+\.(?:webp|png|jpe?g))$/i.test(value);
const acceptedImage = type => /^(image\/(webp|png|jpeg))$/.test(type);
const maxImageBytes = 2 * 1024 * 1024;
const paragraphStyles = [
  ['', 'Văn bản'], ['h3', 'Tiêu đề'], ['h4', 'Tiêu đề phụ'], ['lead', 'Mở bài'], ['note', 'Ghi chú'],
];
const namedNodes = { heading: 'Tiêu đề', paragraph: 'Đoạn văn', bulletList: 'Danh sách', orderedList: 'Danh sách số', listItem: 'Mục', blockquote: 'Trích dẫn', table: 'Bảng', tableCell: 'Ô', tableHeader: 'Ô tiêu đề', codeBlock: 'Khối mã' };
const alignLabels = ['Căn trái', 'Căn giữa', 'Căn phải', 'Căn đều'];

async function uploadImage(file, signal) {
  const response = await fetch('/api/cms/media', {
    method: 'POST',
    headers: { 'Content-Type': file.type },
    body: file,
    signal,
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.message ?? 'Chưa tải được ảnh.');
  return data.path;
}

export function mountArticleEditor(host, { html, plainText, label, editable = true, onChange, onUpload }) {
  const ribbon = node('div', 'cms-rich-ribbon');
  const utilities = node('div', 'cms-rich-utilities');
  const tabs = node('nav', 'cms-rich-tabs');
  tabs.setAttribute('aria-label', 'Nhóm công cụ soạn thảo');
  const quick = node('div', 'cms-rich-quick');
  const tools = node('div', 'cms-rich-tools');
  const workspace = node('div', 'cms-rich-workspace');
  const canvas = node('div', 'cms-rich-canvas');
  const doc = node('div', 'cms-rich-document');
  const source = node('textarea', 'cms-rich-source');
  source.setAttribute('aria-label', 'Mã HTML của nội dung bài viết');
  source.readOnly = !editable;
  source.spellcheck = false;
  source.hidden = true;
  const properties = node('aside', 'cms-rich-properties');
  properties.setAttribute('aria-label', 'Thuộc tính vùng chọn');
  properties.hidden = !window.matchMedia('(min-width: 1220px)').matches;
  const status = node('div', 'cms-rich-footer');
  const path = node('span', 'cms-rich-path');
  const count = node('span', 'cms-rich-count');
  const feedback = node('p', 'cms-rich-status');
  feedback.setAttribute('role', 'status');
  const chooser = node('input');
  chooser.type = 'file';
  chooser.accept = 'image/webp,image/png,image/jpeg';
  chooser.hidden = true;
  const modal = node('dialog', 'cms-rich-dialog');
  const modalTitle = node('h2');
  const modalBody = node('div', 'cms-rich-dialog-body');
  const modalActions = node('div', 'cms-rich-dialog-actions');
  const modalStatus = node('p', 'cms-rich-status');
  modalStatus.setAttribute('role', 'status');
  modal.append(modalTitle, modalBody, modalStatus, modalActions);
  utilities.append(tabs, quick);
  ribbon.append(utilities, tools);
  canvas.append(doc, source);
  workspace.append(canvas, properties);
  status.append(path, count);
  host.replaceChildren(ribbon, workspace, status, feedback, chooser, modal);

  let upload;
  let sourceMode = false;
  let spellcheck = true;
  let renderedSource = '';
  let sourceEdited = false;
  const editingControls = [];
  const selectionUpdates = [];
  const panels = new Map();
  const normalize = (value, clipboard = false) => normalizeArticleHtml(value, { imageAllowed: canUseLocalImage, clipboard });
  const content = html ? normalize(html) : {
    type: 'doc',
    content: plainText.split(/\n\s*\n/).map(part => ({
      type: 'paragraph',
      content: part ? part.split('\n').flatMap((text, index) => [
        ...(index ? [{ type: 'hardBreak' }] : []), ...(text ? [{ type: 'text', text }] : []),
      ]) : undefined,
    })),
  };
  const editor = new Editor({
    element: doc,
    editable,
    extensions: [
      StarterKit.configure({
        heading: { levels: [3, 4] },
        link: { openOnClick: false, autolink: false, linkOnPaste: false, isAllowedUri: articleHref },
      }),
      Image, TableKit.configure({ table: { resizable: false } }), ArticleLayout, ArticleText,
      ArticleAnchor, ArticleHighlight, ArticleSubscript, ArticleSuperscript,
    ],
    content,
    editorProps: {
      attributes: {
        role: 'textbox', 'aria-label': label, 'aria-multiline': 'true', 'aria-readonly': String(!editable),
        lang: 'vi', 'data-placeholder': editable ? 'Bắt đầu viết nội dung…' : '',
      },
      transformPastedHTML: value => normalize(value, true),
      handlePaste: (_view, event) => {
        const file = [...(event.clipboardData?.files ?? [])].find(item => acceptedImage(item.type));
        if (!editable || !file || event.clipboardData.getData('text/html')) return false;
        void insertUpload(file);
        return true;
      },
    },
    onUpdate: ({ editor: instance }) => onChange(instance.getHTML()),
  });

  const run = (command, ...args) => editor.chain().focus()[command](...args).run();
  const isEditable = () => editable && !sourceMode;
  const blockType = () => editor.isActive('heading') ? 'heading' : 'paragraph';
  const blockValue = attribute => editor.getAttributes(blockType())[attribute] ?? '';
  const changeBlock = (attribute, value) => run('updateAttributes', blockType(), { [attribute]: value || null });

  function editButton(label, action, appearance, { active, enabled } = {}) {
    const button = control(label, action, appearance);
    editingControls.push([button, enabled]);
    if (active) selectionUpdates.push(() => button.setAttribute('aria-pressed', String(active())));
    return button;
  }

  function mark(label, glyph, name, icon) {
    return editButton(label, () => run('toggleMark', name), { glyph, icon, compact: true }, { active: () => editor.isActive(name) });
  }

  function group(panel, label, ...items) {
    const container = node('div', 'cms-rich-group');
    const row = node('div', 'cms-rich-group-items');
    row.append(...items);
    container.append(row, node('span', 'cms-rich-group-label', label));
    panel.append(container);
  }

  function addTab(id, title) {
    const panel = node('div', 'cms-rich-panel');
    const button = control(title, () => showTab(id));
    tabs.append(button);
    tools.append(panel);
    panels.set(id, { panel, button });
    return panel;
  }

  function showTab(id) {
    for (const [key, { panel, button }] of panels) {
      panel.hidden = key !== id;
      button.setAttribute('aria-pressed', String(key === id));
    }
  }

  function openDialog(title, fields, actions, apply) {
    modalTitle.textContent = title;
    modal.setAttribute('aria-label', title);
    modalStatus.textContent = '';
    modalBody.replaceChildren(...fields);
    modalActions.replaceChildren(...actions, control('Đóng', () => modal.close()));
    modalBody.onkeydown = event => {
      if (apply && event.key === 'Enter' && event.target.tagName === 'INPUT') {
        event.preventDefault();
        apply();
      }
    };
    modal.showModal();
  }

  function linkDialog() {
    const url = node('input');
    url.value = editor.getAttributes('link').href ?? '';
    url.placeholder = 'https://…';
    const apply = () => {
      const value = url.value.trim();
      if (!articleHref(value)) {
        modalStatus.textContent = 'Nhập địa chỉ https://, đường dẫn /… hoặc #bai-viet-…';
        return;
      }
      modal.close();
      if (editor.state.selection.empty && !editor.isActive('link')) {
        run('insertContent', { type: 'text', text: value, marks: [{ type: 'link', attrs: { href: value } }] });
      } else {
        editor.chain().focus().extendMarkRange('link').setLink({ href: value }).run();
      }
    };
    openDialog('Liên kết', [field('Đường dẫn', url)], [control('Áp dụng', apply)], apply);
  }

  function anchorDialog() {
    const id = node('input');
    id.placeholder = 'bang-quy-cach';
    id.maxLength = 65;
    const apply = () => {
      const value = 'bai-viet-' + id.value.trim().toLowerCase().replace(/^bai-viet-/, '');
      if (!articleAnchorPattern.test(value)) {
        modalStatus.textContent = 'Dùng chữ không dấu, số và dấu gạch ngang.';
        return;
      }
      let exists = false;
      editor.state.doc.descendants(item => {
        if (item.type.name === 'articleAnchor' && item.attrs.id === value) exists = true;
      });
      if (exists) {
        modalStatus.textContent = 'Tên điểm neo này đã có trong phần nội dung.';
        return;
      }
      modal.close();
      run('insertContent', { type: 'articleAnchor', attrs: { id: value } });
      feedback.textContent = 'Đã chèn điểm neo #' + value + '.';
    };
    const hint = node('p', '', 'Ví dụ, tên bang-quy-cach tạo liên kết #bai-viet-bang-quy-cach trong bài.');
    openDialog('Điểm neo', [field('Tên điểm neo', id), hint], [control('Chèn điểm neo', apply)], apply);
  }

  function imageDialog() {
    const currentImage = editor.isActive('image') ? editor.getAttributes('image') : null;
    const url = node('input');
    url.setAttribute('list', 'cms-images');
    url.value = currentImage?.src ?? '';
    url.placeholder = '/assets/… hoặc /media/…';
    const alt = node('input');
    alt.value = currentImage?.alt ?? '';
    alt.maxLength = 250;
    const apply = () => {
      const path = url.value.trim();
      if (!canUseLocalImage(path)) {
        modalStatus.textContent = 'Chọn ảnh trong thư viện CMS hoặc tải ảnh từ máy.';
        return;
      }
      modal.close();
      if (currentImage) run('updateAttributes', 'image', { src: path, alt: alt.value.trim() });
      else run('setImage', { src: path, alt: alt.value.trim() });
    };
    const file = control('Tải ảnh từ máy', () => {
      chooser.dataset.alt = alt.value;
      chooser.click();
    });
    openDialog('Ảnh trong bài', [field('Ảnh trong thư viện CMS', url), field('Mô tả ảnh (ALT)', alt)], [
      control(currentImage ? 'Cập nhật ảnh' : 'Chèn ảnh', apply), file,
    ], apply);
  }

  async function insertUpload(file, text = '') {
    if (!isEditable() || upload) return;
    if (!acceptedImage(file.type) || !file.size || file.size > maxImageBytes) {
      feedback.textContent = 'Chọn ảnh JPG, PNG hoặc WebP tối đa 2 MB.';
      return;
    }
    upload = new AbortController();
    onUpload(1);
    sync();
    feedback.textContent = 'Đang tải ảnh…';
    try {
      const result = await uploadImage(file, upload.signal);
      const alt = text.trim() || file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ');
      if (!editor.isDestroyed) {
        const action = editor.isActive('image') ? ['updateAttributes', 'image', { src: result, alt }] : ['setImage', { src: result, alt }];
        run(...action);
        feedback.textContent = 'Đã chèn ảnh.';
      }
    } catch (error) {
      if (error.name !== 'AbortError') feedback.textContent = error.message;
    } finally {
      upload = null;
      onUpload(-1);
      if (!editor.isDestroyed) sync();
    }
  }

  chooser.addEventListener('change', () => {
    const file = chooser.files[0];
    chooser.value = '';
    if (!file) return;
    modal.close();
    void insertUpload(file, chooser.dataset.alt ?? '');
  });

  async function copySelection(cut) {
    const { from, to } = editor.state.selection;
    const snapshot = editor.state.doc;
    const selected = editor.state.selection.content().content;
    const text = selected.textBetween(0, selected.size, '\n');
    const fragment = node('div');
    fragment.append(DOMSerializer.fromSchema(editor.schema).serializeFragment(selected));
    try {
      if (navigator.clipboard.write && typeof ClipboardItem !== 'undefined') {
        await navigator.clipboard.write([new ClipboardItem({
          'text/plain': new Blob([text], { type: 'text/plain' }),
          'text/html': new Blob([fragment.innerHTML], { type: 'text/html' }),
        })]);
      } else if (text) {
        await navigator.clipboard.writeText(text);
      } else {
        throw new Error('Clipboard unavailable');
      }
      if (cut && isEditable() && editor.state.doc === snapshot) run('deleteRange', { from, to });
      feedback.textContent = cut ? 'Đã cắt phần đã chọn.' : 'Đã sao chép phần đã chọn.';
    } catch {
      if (isEditable()) editor.commands.focus();
      feedback.textContent = cut ? 'Dùng Ctrl+X hoặc ⌘X để cắt.' : 'Dùng Ctrl+C hoặc ⌘C để sao chép.';
    }
  }

  function insertClipboard(clip, plain) {
    const html = clip.getData('text/html');
    const text = clip.getData('text/plain');
    if (!plain && html) editor.view.pasteHTML(html);
    else if (text) editor.view.pasteText(text);
    editor.commands.focus();
  }

  function pasteDialog(mode) {
    const plain = mode === 'plain';
    const box = node('textarea');
    const apply = () => {
      if (!box.value) return;
      modal.close();
      editor.view.pasteText(box.value);
      editor.commands.focus();
    };
    box.addEventListener('paste', event => {
      const clipboard = event.clipboardData;
      if (!clipboard?.getData('text/html') && !clipboard?.getData('text/plain')) return;
      event.preventDefault();
      modal.close();
      insertClipboard(clipboard, plain);
    });
    const title = { regular: 'Dán nội dung', plain: 'Dán văn bản thuần', word: 'Dán từ Word' }[mode];
    const hint = mode === 'word'
      ? 'Dán nội dung đã sao chép từ Word để giữ tiêu đề, bảng và định dạng cơ bản.'
      : 'Nhấn Ctrl+V hoặc ⌘V trong ô bên dưới.';
    openDialog(title, [node('p', '', hint), field('Nội dung cần dán', box)], [control('Chèn văn bản', apply)]);
  }

  function tableDialog() {
    const rows = node('input');
    const columns = node('input');
    for (const input of [rows, columns]) {
      input.type = 'number';
      input.min = '1';
      input.max = '12';
      input.value = '3';
    }
    const header = node('input');
    header.type = 'checkbox';
    header.checked = true;
    const apply = () => {
      const size = [rows.valueAsNumber, columns.valueAsNumber];
      if (!size.every(number => Number.isInteger(number) && number >= 1 && number <= 12)) {
        modalStatus.textContent = 'Nhập số hàng và số cột từ 1 đến 12.';
        return;
      }
      modal.close();
      run('insertTable', { rows: size[0], cols: size[1], withHeaderRow: header.checked });
    };
    openDialog('Chèn bảng', [field('Số hàng', rows), field('Số cột', columns), field('Dùng hàng đầu làm tiêu đề', header)], [
      control('Chèn bảng', apply),
    ], apply);
  }

  function symbolDialog() {
    const list = node('div', 'cms-rich-symbols');
    for (const char of [...'©®™°±×÷µΩ§¶•…–—✓→←∞≤≥', 'm²', 'm³']) {
      list.append(control(char, () => {
        modal.close();
        run('insertContent', char);
      }));
    }
    openDialog('Ký tự đặc biệt', [list], []);
  }

  function setSource(show) {
    if (sourceMode === show) return;
    if (show) {
      source.value = editor.getHTML();
      renderedSource = source.value;
      sourceEdited = false;
    } else if (editable && sourceEdited) {
      editor.commands.setContent(renderedSource || '<p></p>', { emitUpdate: false });
    }
    sourceMode = show;
    source.hidden = !show;
    doc.hidden = show;
    feedback.textContent = show && editable ? 'Mã HTML chỉ lưu các thẻ và thuộc tính được hỗ trợ.' : '';
    sync();
    if (show) source.focus();
    else if (editable) editor.commands.focus();
  }

  source.addEventListener('input', () => {
    if (!editable) return;
    sourceEdited = true;
    renderedSource = normalize(source.value);
    onChange(renderedSource);
    updateStatus();
  });

  function setExpanded(show) {
    host.classList.toggle('is-expanded', show);
    expand.setAttribute('aria-pressed', String(show));
    if (show) expand.focus();
  }

  function currentStyle() {
    const headingLevel = editor.getAttributes('heading').level;
    return editor.isActive('heading') ? 'h' + headingLevel : blockValue('data-article-style');
  }

  function applyStyle(value) {
    if (value === 'h3' || value === 'h4') return run('setHeading', { level: Number(value.slice(1)) });
    return editor.chain().focus().setParagraph().updateAttributes('paragraph', {
      'data-article-style': value || null,
    }).run();
  }

  function indent(direction) {
    if (editor.isActive('listItem')) return run(direction > 0 ? 'sinkListItem' : 'liftListItem', 'listItem');
    const level = Math.max(0, Math.min(3, Number(blockValue('data-article-indent')) + direction));
    return changeBlock('data-article-indent', level ? String(level) : '');
  }

  function alignTools() {
    return articleAlignments.map((value, i) => editButton(alignLabels[i], () => changeBlock('data-article-align', value), {
      icon: value, compact: true,
    }, { active: () => (blockValue('data-article-align') || 'left') === value }));
  }

  function styleCards() {
    return paragraphStyles.map(([value, title]) => {
      const button = editButton(title, () => applyStyle(value), {}, { active: () => currentStyle() === value });
      button.className = 'cms-rich-style-card';
      button.dataset.style = value;
      button.prepend(node('strong', '', 'Aa'));
      return button;
    });
  }

  function typePicker(label, attribute, options) {
    const read = () => editor.getAttributes('articleText')[attribute] ?? '';
    const select = picker(label, options, value => {
      const attrs = { ...editor.getAttributes('articleText'), [attribute]: value || null };
      if (Object.values(attrs).some(Boolean)) run('setMark', 'articleText', attrs);
      else run('unsetMark', 'articleText');
    });
    editingControls.push([select]);
    selectionUpdates.push(() => { select.value = read(); });
    return select;
  }

  function toggleView(label, icon, pressed, action, compact = false) {
    const button = control(label, action, { icon, compact });
    selectionUpdates.push(() => button.setAttribute('aria-pressed', String(pressed())));
    return button;
  }

  const write = addTab('write', 'Trang đầu');
  const insert = addTab('insert', 'Chèn');
  const design = addTab('style', 'Kiểu chữ');
  const layout = addTab('layout', 'Bố cục');
  const view = addTab('view', 'Hiển thị');

  const undo = editButton('Hoàn tác', () => run('undo'), { icon: 'undo', compact: true }, { enabled: () => editor.can().undo() });
  const redo = editButton('Làm lại', () => run('redo'), { icon: 'redo', compact: true }, { enabled: () => editor.can().redo() });
  const isExpanded = () => host.classList.contains('is-expanded');
  const expand = toggleView('Toàn màn hình', 'expand', isExpanded, () => setExpanded(!isExpanded()), true);
  const inspect = toggleView('Bảng thuộc tính', 'panel', () => !properties.hidden, () => {
    properties.hidden = !properties.hidden;
    sync();
  }, true);
  quick.append(undo, redo, inspect, expand);
  host.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !modal.open && isExpanded()) {
      event.preventDefault();
      setExpanded(false);
      expand.focus();
    }
  });

  group(write, 'Bảng tạm',
    editButton('Cắt', () => void copySelection(true), { icon: 'cut', compact: true }, { enabled: () => !editor.state.selection.empty }),
    editButton('Sao chép', () => void copySelection(false), { icon: 'copy', compact: true }, { enabled: () => !editor.state.selection.empty }),
    editButton('Dán', () => pasteDialog('regular'), { icon: 'paste', compact: true }),
    editButton('Dán văn bản thuần', () => pasteDialog('plain'), { icon: 'plain', compact: true }),
    editButton('Dán từ Word', () => pasteDialog('word'), { glyph: 'W', compact: true }),
  );
  group(write, 'Định dạng chữ',
    mark('In đậm', null, 'bold', 'bold'), mark('In nghiêng', null, 'italic', 'italic'),
    mark('Gạch chân', null, 'underline', 'underline'), mark('Gạch ngang chữ', null, 'strike', 'strike'),
    mark('Chỉ số dưới', null, 'subscript', 'subscript'), mark('Chỉ số trên', null, 'superscript', 'superscript'),
    mark('Mã nội dòng', null, 'code', 'code'), mark('Tô sáng', null, 'articleHighlight', 'highlight'),
    editButton('Xóa định dạng', () => editor.chain().focus().unsetAllMarks().clearNodes().run(), { icon: 'clear', compact: true }),
  );
  group(write, 'Đoạn văn',
    editButton('Danh sách dấu đầu dòng', () => run('toggleBulletList'), { icon: 'list', compact: true }, { active: () => editor.isActive('bulletList') }),
    editButton('Danh sách đánh số', () => run('toggleOrderedList'), { icon: 'numbered', compact: true }, { active: () => editor.isActive('orderedList') }),
    editButton('Trích dẫn', () => run('toggleBlockquote'), { icon: 'quote', compact: true }, { active: () => editor.isActive('blockquote') }),
    ...alignTools(),
  );
  group(write, 'Kiểu đoạn', ...styleCards());

  group(insert, 'Liên kết',
    editButton('Liên kết', linkDialog, { icon: 'link' }),
    editButton('Gỡ liên kết', () => editor.chain().focus().extendMarkRange('link').unsetLink().run(), {}, { enabled: () => editor.isActive('link') }),
    editButton('Điểm neo', anchorDialog, { icon: 'anchor' }),
  );
  group(insert, 'Nội dung',
    editButton('Chèn ảnh', imageDialog, { icon: 'image' }, { enabled: () => !upload }),
    editButton('Chèn bảng', tableDialog, { icon: 'table' }, { enabled: () => !editor.isActive('table') }),
    editButton('Đường phân cách', () => run('setHorizontalRule'), { icon: 'rule' }),
    editButton('Ký tự đặc biệt', symbolDialog, { icon: 'symbol' }),
  );
  const tableTools = [
    ['Thêm hàng trên', 'addRowBefore'], ['Thêm hàng dưới', 'addRowAfter'], ['Xóa hàng', 'deleteRow'],
    ['Thêm cột trái', 'addColumnBefore'], ['Thêm cột phải', 'addColumnAfter'], ['Xóa cột', 'deleteColumn'],
    ['Hàng tiêu đề', 'toggleHeaderRow'], ['Gộp ô', 'mergeCells'], ['Tách ô', 'splitCell'], ['Xóa bảng', 'deleteTable'],
  ];
  const tablePanel = node('div', 'cms-rich-table-tools');
  tablePanel.append(...tableTools.map(([title, command]) => editButton(title, () => run(command), {}, { enabled: () => editor.can()[command]() })));
  insert.append(tablePanel);
  selectionUpdates.push(() => { tablePanel.hidden = !editor.isActive('table'); });

  function spacingPicker() {
    const select = picker('Giãn dòng', [['', 'Mặc định'], ['compact', 'Gọn'], ['normal', 'Vừa'], ['relaxed', 'Thoáng']], value =>
      changeBlock('data-article-spacing', value));
    editingControls.push([select]);
    selectionUpdates.push(() => { select.value = blockValue('data-article-spacing'); });
    return select;
  }
  const sizes = [['', 'Mặc định'], ...articleSizes.map(value => [value, value + ' px'])];
  const colors = [['', 'Mặc định'], ['ink', 'Than'], ['brown', 'Nâu gỗ'], ['green', 'Xanh lá'], ['blue', 'Xanh lam'], ['red', 'Đỏ đất']];
  group(design, 'Kiểu đoạn', ...styleCards());
  group(design, 'Văn bản',
    field('Cỡ chữ', typePicker('Cỡ chữ', 'data-article-size', sizes)),
    field('Màu chữ', typePicker('Màu chữ', 'data-article-color', colors)),
    editButton('Khối mã', () => run('toggleCodeBlock'), { icon: 'code' }, { active: () => editor.isActive('codeBlock') }),
  );
  group(layout, 'Căn lề', ...alignTools());
  group(layout, 'Đoạn văn',
    editButton('Giảm thụt lề', () => indent(-1), { icon: 'outdent' }),
    editButton('Tăng thụt lề', () => indent(1), { icon: 'indent' }),
    field('Giãn dòng', spacingPicker()),
  );

  const zoom = picker('Thu phóng vùng soạn', [['85', '85%'], ['100', '100%'], ['115', '115%'], ['130', '130%']], value => {
    canvas.dataset.zoom = value;
  });
  zoom.value = '100';
  group(view, 'Chế độ xem',
    toggleView('Mã HTML', 'code', () => sourceMode, () => setSource(!sourceMode)),
    toggleView('Kiểm tra chính tả', 'check', () => spellcheck, () => {
      spellcheck = !spellcheck;
      editor.view.dom.spellcheck = spellcheck;
      sync();
    }),
    field('Thu phóng', zoom),
    control('Trợ giúp', () => openDialog('Phím tắt soạn thảo', [
      node('p', '', 'Dùng Ctrl trên Windows hoặc ⌘ trên macOS.'),
      node('p', '', 'Giữ Ctrl hoặc ⌘ rồi nhấn B để in đậm, I để in nghiêng, U để gạch chân hoặc Z để hoàn tác.'),
      node('p', '', 'Giữ Ctrl hoặc ⌘ rồi nhấn X để cắt, C để sao chép, V để dán hoặc Shift+V để dán văn bản thuần.'),
      node('p', '', 'Nhấn Shift+Enter để xuống dòng trong cùng đoạn hoặc Esc để thoát toàn màn hình.'),
    ], []), { icon: 'help' }),
  );

  const styleSelect = picker('Kiểu đoạn', paragraphStyles, applyStyle);
  editingControls.push([styleSelect]);
  selectionUpdates.push(() => { styleSelect.value = currentStyle(); });
  const font = node('p', 'cms-rich-font', 'Be Vietnam Pro');
  properties.append(
    node('h3', '', 'Thuộc tính'), field('Kiểu đoạn', styleSelect),
    node('p', 'cms-rich-font-label', 'Phông chữ'), font,
    field('Cỡ chữ', typePicker('Cỡ chữ vùng chọn', 'data-article-size', sizes)),
    field('Màu chữ', typePicker('Màu chữ vùng chọn', 'data-article-color', colors)),
    field('Giãn dòng', spacingPicker()),
  );

  function updateStatus() {
    const text = sourceMode
      ? new DOMParser().parseFromString(renderedSource, 'text/html').body.textContent
      : editor.getText({ blockSeparator: '\n' });
    const words = text.trim() ? text.trim().split(/\s+/u).length : 0;
    count.textContent = new Intl.NumberFormat('vi-VN').format(words) + ' từ';
    if (sourceMode) {
      path.textContent = 'Mã HTML';
    } else {
      const position = editor.state.selection.$from;
      const nodes = [];
      for (let i = 1; i <= position.depth; i++) {
        const name = namedNodes[position.node(i).type.name];
        if (name) nodes.push(name);
      }
      path.textContent = ['Bài viết', ...nodes].join(' / ');
    }
    editor.view.dom.dataset.empty = String(editor.isEmpty);
  }

  function sync() {
    for (const [input, enabled] of editingControls) input.disabled = !isEditable() || (enabled ? !enabled() : false);
    for (const update of selectionUpdates) update();
    updateStatus();
  }

  editor.view.dom.spellcheck = spellcheck;
  editor.on('transaction', sync);
  showTab('write');
  sync();
  return () => {
    upload?.abort();
    if (modal.open) modal.close();
    editor.destroy();
  };
}
