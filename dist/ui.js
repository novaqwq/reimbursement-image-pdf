const icons = {
  board: 'M3 3h7v8H3zM14 3h7v5h-7zM3 15h7v6H3zM14 12h7v9h-7z',
  history: 'M3 4v6h6 M3.7 9a9 9 0 1 1 0 7 M12 7v5l3 2',
  shield: 'm12 2 8 3v7q0 6-8 10-8-4-8-10V5z M8.5 12l2.4 2.5 4.8-5',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9 9a3 3 0 1 1 4 3q-1 .4-1 2M12 17h.01',
  chev: 'm6 9 6 6 6-6',
  up: 'm6 15 6-6 6 6',
  down: 'm6 9 6 6 6-6',
  prev: 'm15 6-6 6 6 6',
  next: 'm9 6 6 6-6 6',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  download: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  upload: 'M12 16V3M7 8l5-5 5 5M4 15v5h16v-5',
  sample: 'M4 5h6l2 2h8v13H4z M10 11l4 2.4-4 2.5z',
  layers: 'm12 3 10 5-10 5L2 8z M2 12l10 5 10-5 M2 16l10 5 10-5',
  link: 'M10 13a5 5 0 0 0 7 .1l3-3a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7-.1l-3 3a5 5 0 0 0 7 7l2-2',
  doc: 'M5 3h9l5 5v13H5z M14 3v6h5 M9 13h6 M9 17h4',
  spark: 'm9 4 2 6 6 2-6 2-2 6-2-6-6-2 6-2z M19 2v6m-3-3h6m-3 11v5m-2.5-2.5h5',
  close: 'M6 6l12 12M6 18 18 6',
  check: 'm4 12 5 5L20 6',
  edit: 'M3 21l5-1L21 7l-4-4L4 16z M14 6l4 4',
  trash: 'M3 6h18m-12 0V3h6v3M6 6l1 15h10l1-15m-8 4v7m4-7v7',
  rotate: 'M21 4v6h-6m5 0a8.5 8.5 0 1 0 .1 5',
  photo:
    'M3 4h18v16H3z M3 17l5-5 4 4 4-5 5 6 M11 9a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
  receipt: 'M5 3h14v18l-3-2-4 2-4-2-3 2z M9 7h6m-6 4h6m-6 4h3',
  wallet: 'M3 8V6q0-2 2-2h12v4M3 8h17v12H5q-2 0-2-2z M20 12h-4v4h4',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7v5l3 2',
  warning: 'M12 2 2 21h20zM12 9v5m0 3h.01',
  folder: 'M3 5h7l2 3h9v12H3z',
  zoom: 'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0M16 16l5 5M7 10.5h7m-3.5-3.5v7',
}
export const icon = (name, n = 19) =>
  '<svg aria-hidden="true" width="' +
  n +
  '" height="' +
  n +
  '" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.85"><path d="' +
  icons[name] +
  '"/></svg>'
export const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (m) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        m
      ],
  )
export const button = (
  action,
  label,
  ico,
  id = '',
  cls = 'icon',
  disabled = false,
) =>
  '<button type="button" class="' +
  cls +
  '" data-act="' +
  action +
  '" data-id="' +
  esc(id) +
  '" aria-label="' +
  esc(label) +
  '" title="' +
  esc(label) +
  '" ' +
  (disabled ? 'disabled' : '') +
  '>' +
  icon(ico, 18) +
  (cls === 'icon' ? '' : esc(label)) +
  '</button>'
export const time = (t) =>
  new Date(t).toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
export const $ = (q) => document.querySelector(q)
