const paths = {
  undo: 'M9 5 4 10l5 5M4 10h10a5 5 0 0 1 0 10h-3',
  redo: 'm15 5 5 5-5 5m5-5H10a5 5 0 0 0 0 10h3',
  copy: 'M8 8h12v13H8zM16 4H4v13',
  cut: 'm7 7 13 13M14 10l6-6M6 19l5-5M8 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm0 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
  paste: 'M9 5H5v16h14V5h-4M9 3h6v5H9zM8 12h8m-8 4h8',
  bold: 'M7 4h6a4 4 0 0 1 0 8H7V4Zm0 8h7a4 4 0 0 1 0 8H7v-8Z',
  italic: 'M11 4h8M5 20h8M15 4 9 20',
  underline: 'M6 4v7a6 6 0 0 0 12 0V4M4 21h16',
  strike: 'M6 7c1-5 12-5 12 0M6 17c1 5 12 5 12 0m-14-5h16',
  code: 'm9 7-5 5 5 5m6-10 5 5-5 5',
  list: 'M9 5h11M9 12h11M9 19h11M4 5h.01M4 12h.01M4 19h.01',
  numbered: 'M10 6h10m-10 6h10m-10 7h10M4 3h1v5M4 12c0-2 4-2 3 0l-3 3h3m-3 3h2l-1 1c3 0 2 3-1 2',
  quote: 'M10 6a7 7 0 0 0-6 7h5v5H4m16-12a7 7 0 0 0-6 7h5v5h-5',
  indent: 'M3 4h18M3 20h18M12 9h9m-9 6h9M4 9l4 3-4 3',
  outdent: 'M3 4h18M3 20h18M12 9h9m-9 6h9M8 9l-4 3 4 3',
  left: 'M3 5h18M3 10h12M3 15h18M3 20h12',
  center: 'M3 5h18M6 10h12M3 15h18M6 20h12',
  right: 'M3 5h18M9 10h12M3 15h18M9 20h12',
  justify: 'M3 5h18M3 10h18M3 15h18M3 20h18',
  link: 'm10 14 4-4m-6 6-1 1a3 3 0 0 1-4-4l5-5a3 3 0 0 1 4 0m4 0 1-1a3 3 0 0 1 4 4l-5 5a3 3 0 0 1-4 0',
  anchor: 'M5 21V4m0 1c4-4 9 4 14 0v10c-5 4-10-4-14 0',
  image: 'M3 4h18v16H3zM3 17l6-6 4 4 3-3 5 5M16 8h.01',
  table: 'M3 4h18v16H3zM3 10h18M3 15h18M9 4v16m6-16v16',
  rule: 'M3 12h18',
  expand: 'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5',
  panel: 'M3 4h18v16H3zm12 0v16',
  check: 'm4 12 5 5L20 6',
};

export function articleIcon(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', paths[name]);
  svg.append(path);
  return svg;
}
