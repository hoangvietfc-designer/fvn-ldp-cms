import {
  createElement, Undo2, Redo2, Copy, Scissors, Clipboard, Bold, Italic, Underline,
  Strikethrough, Code, List, ListOrdered, Quote, IndentIncrease, IndentDecrease,
  AlignLeft, AlignCenter, AlignRight, AlignJustify, Link, Anchor, Image, Table,
  Minus, Maximize, PanelRight, Check, Highlighter, Subscript, Superscript,
  RemoveFormatting, Omega, CircleHelp, ClipboardType,
} from 'lucide';

const icons = {
  undo: Undo2, redo: Redo2, copy: Copy, cut: Scissors, paste: Clipboard,
  bold: Bold, italic: Italic, underline: Underline, strike: Strikethrough,
  code: Code, list: List, numbered: ListOrdered, quote: Quote,
  indent: IndentIncrease, outdent: IndentDecrease,
  left: AlignLeft, center: AlignCenter, right: AlignRight, justify: AlignJustify,
  link: Link, anchor: Anchor, image: Image, table: Table, rule: Minus,
  expand: Maximize, panel: PanelRight, check: Check, highlight: Highlighter,
  subscript: Subscript, superscript: Superscript, clear: RemoveFormatting,
  symbol: Omega, help: CircleHelp, plain: ClipboardType,
};

export function articleIcon(name) {
  const svg = createElement(icons[name]);
  svg.setAttribute('aria-hidden', 'true');
  return svg;
}
