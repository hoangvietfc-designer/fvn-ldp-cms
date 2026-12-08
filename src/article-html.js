import { parseFragment } from 'parse5';

export const articleAlignments = ['left', 'center', 'right', 'justify'];
export const articleStyles = ['lead', 'note'];
export const articleSizes = ['14', '16', '18', '20', '24', '28'];
export const articleColors = ['ink', 'brown', 'green', 'blue', 'red'];
export const articleSpacing = ['compact', 'normal', 'relaxed'];
export const articleAnchorPattern = /^bai-viet-[a-z0-9]+(?:-[a-z0-9]+)*$/;
const richTags = new Set([
  'p', 'br', 'strong', 'em', 'u', 's', 'sub', 'sup', 'code', 'pre', 'ul', 'ol', 'li',
  'blockquote', 'h3', 'h4', 'span', 'mark', 'a', 'img', 'figure', 'figcaption', 'table', 'thead',
  'tbody', 'tfoot', 'tr', 'th', 'td', 'hr',
]);
const discardTags = new Set(['script', 'style', 'iframe', 'object', 'embed', 'template', 'noscript']);
const aliases = new Map(Object.entries({
  b: 'strong', i: 'em', strike: 's', h1: 'h3', h2: 'h3', h5: 'h4', h6: 'h4',
}));

export function articleHref(value) {
  if (articleAnchorPattern.test(value.slice(1)) && value.startsWith('#')) return true;
  if (/^\/(?!\/)[^\s\\<>]*$/.test(value)) return true;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password;
  } catch {
    return false;
  }
}

function escape(value) {
  return value.replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
}

const opening = (tag, attrs) => '<' + tag + Object.entries(attrs)
  .map(([name, value]) => ' ' + name + '="' + escape(value) + '"').join('') + '>';

export function normalizeArticleHtml(html, { imageAllowed, clipboard = false, lazyImages = false }) {
  const fragment = parseFragment(html, { scriptingEnabled: true });
  let hasContent = false;

  function render(node, depth) {
    if (depth > 48) return '';
    if (node.nodeName === '#text') {
      hasContent ||= Boolean(node.value.trim());
      return escape(node.value);
    }
    if (!node.tagName || node.namespaceURI !== 'http://www.w3.org/1999/xhtml' || discardTags.has(node.tagName)) return '';

    const tag = aliases.get(node.tagName) ?? node.tagName;
    const attrs = Object.fromEntries(node.attrs.map(({ name, value }) => [name, value]));
    if (tag === 'img') {
      if (!attrs.src || !imageAllowed(attrs.src)) return '';
      hasContent = true;
      const imageAttrs = { src: attrs.src, alt: attrs.alt?.slice(0, 250) ?? '' };
      if (lazyImages) imageAttrs.loading = 'lazy';
      return opening(tag, imageAttrs);
    }
    if ((tag === 'span' || tag === 'a') && attrs.id && attrs.id.length <= 75 && articleAnchorPattern.test(attrs.id)) {
      const children = (node.childNodes ?? []).map(child => render(child, depth + 1)).join('');
      return opening('span', { id: attrs.id, 'data-article-anchor': '' }) + '</span>' + children;
    }

    let content = (node.childNodes ?? []).map(child => render(child, depth + 1)).join('');
    // Word often expresses semantic formatting as inline styles. Translate only known values.
    const styles = clipboard ? (attrs.style ?? '').toLowerCase() : '';
    if (styles) {
      if (/font-weight\s*:\s*(bold|[6-9]00)\b/.test(styles) && tag !== 'strong') content = '<strong>' + content + '</strong>';
      if (/font-style\s*:\s*italic\b/.test(styles) && tag !== 'em') content = '<em>' + content + '</em>';
      if (/text-decoration(?:-line)?\s*:[^;]*\bunderline\b/.test(styles) && tag !== 'u') content = '<u>' + content + '</u>';
      if (/text-decoration(?:-line)?\s*:[^;]*\bline-through\b/.test(styles) && tag !== 's') content = '<s>' + content + '</s>';
    }
    if (tag === 'span') {
      const format = {};
      if (articleSizes.includes(attrs['data-article-size'])) format['data-article-size'] = attrs['data-article-size'];
      if (articleColors.includes(attrs['data-article-color'])) format['data-article-color'] = attrs['data-article-color'];
      return Object.keys(format).length ? opening(tag, format) + content + '</span>' : content;
    }
    if (!richTags.has(tag)) {
      if (clipboard && tag === 'div') return '<p>' + content + '</p>';
      return content;
    }
    if (tag === 'br' || tag === 'hr') return '<' + tag + '>';
    if (tag === 'a') return attrs.href && articleHref(attrs.href) ? opening(tag, { href: attrs.href }) + content + '</a>' : content;

    const safe = {};
    if (tag === 'table') safe.class = 'reading-table';
    if (['th', 'td'].includes(tag)) {
      for (const key of ['rowspan', 'colspan']) {
        if (/^[1-9]\d?$/.test(attrs[key] ?? '') && Number(attrs[key]) <= 30) safe[key] = attrs[key];
      }
    }
    if (tag === 'ol' && /^[1-9]\d{0,5}$/.test(attrs.start ?? '')) safe.start = attrs.start;
    if (['p', 'h3', 'h4'].includes(tag)) {
      const align = attrs['data-article-align'] ?? styles.match(/text-align\s*:\s*(left|center|right|justify)\b/)?.[1];
      if (articleAlignments.includes(align)) safe['data-article-align'] = align;
      if (/^[1-3]$/.test(attrs['data-article-indent'] ?? '')) safe['data-article-indent'] = attrs['data-article-indent'];
      if (articleSpacing.includes(attrs['data-article-spacing'])) safe['data-article-spacing'] = attrs['data-article-spacing'];
      if (tag === 'p' && articleStyles.includes(attrs['data-article-style'])) safe['data-article-style'] = attrs['data-article-style'];
    }
    return opening(tag, safe) + content + '</' + tag + '>';
  }

  const normalized = fragment.childNodes.map(node => render(node, 0)).join('');
  return hasContent || clipboard ? normalized : '';
}
