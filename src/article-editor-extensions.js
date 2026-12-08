import { Extension, Mark, Node } from '@tiptap/core';
import { articleAlignments, articleAnchorPattern, articleColors, articleSizes, articleSpacing, articleStyles } from './article-html.js';

function enumAttribute(attribute, choices) {
  return {
    default: null,
    parseHTML: element => choices.includes(element.getAttribute(attribute)) ? element.getAttribute(attribute) : null,
    renderHTML: attrs => choices.includes(attrs[attribute]) ? { [attribute]: attrs[attribute] } : {},
  };
}

export const ArticleLayout = Extension.create({
  name: 'articleLayout',
  addGlobalAttributes() {
    return [
      {
        types: ['paragraph', 'heading'],
        attributes: {
          'data-article-align': enumAttribute('data-article-align', articleAlignments),
          'data-article-spacing': enumAttribute('data-article-spacing', articleSpacing),
          'data-article-indent': enumAttribute('data-article-indent', ['1', '2', '3']),
        },
      },
      {
        types: ['paragraph'],
        attributes: { 'data-article-style': enumAttribute('data-article-style', articleStyles) },
      },
    ];
  },
});

export const ArticleAnchor = Node.create({
  name: 'articleAnchor',
  group: 'inline',
  inline: true,
  atom: true,
  addAttributes() {
    return { id: { default: null } };
  },
  parseHTML() {
    return [{
      tag: 'span[data-article-anchor]',
      getAttrs: element => articleAnchorPattern.test(element.id) ? null : false,
    }];
  },
  renderHTML({ HTMLAttributes }) {
    return ['span', { ...HTMLAttributes, 'data-article-anchor': '' }];
  },
});

function scriptMark(name, tag, other) {
  return Mark.create({
    name,
    excludes: other,
    parseHTML: () => [{ tag }],
    renderHTML: () => [tag, 0],
  });
}

export const ArticleHighlight = scriptMark('articleHighlight', 'mark', '');
export const ArticleText = Mark.create({
  name: 'articleText',
  addAttributes() {
    return {
      'data-article-size': enumAttribute('data-article-size', articleSizes),
      'data-article-color': enumAttribute('data-article-color', articleColors),
    };
  },
  parseHTML() {
    return [{ tag: 'span[data-article-size], span[data-article-color]' }];
  },
  renderHTML({ HTMLAttributes }) {
    return ['span', HTMLAttributes, 0];
  },
});

export const ArticleSubscript = scriptMark('subscript', 'sub', 'superscript');
export const ArticleSuperscript = scriptMark('superscript', 'sup', 'subscript');
