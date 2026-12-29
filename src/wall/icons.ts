const strokes = {
  logo: '<path d="M4 6l8-4 8 4v10l-8 5-8-5zM4 6l8 5 8-5m-8 5v10"/>',
  reset: '<path d="M3 11a9 9 0 1 1 2.4 7M3 4v7h7"/>',
  open: '<path d="M3 19V5h6l2 3h10v3M3 19l3-8h16l-3 8z"/>',
  export: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
  layers: '<path d="m2 7 10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5"/>',
  labels: '<path d="M3 4h9l9 9-8 8-10-10z"/><circle cx="8" cy="9" r="1"/>',
  plus: '<path d="M4 12h16M12 4v16"/>',
  minus: '<path d="M4 12h16"/>',
  focus:
    '<path d="M4 9V4h5m6 0h5v5m0 6v5h-5M9 20H4v-5"/><circle cx="12" cy="12" r="3"/>',
  pin: '<path d="M9 3h9m-8 0v6l-4 5h14l-4-5V3m-3 11v7" transform="rotate(36 12 12)"/>',
  go: '<path d="M4 12h16m-7-7 7 7-7 7"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  flow: '<path d="M3 6h6q3 0 3 3v6q0 3 3 3h6m-4-4 4 4-4 4"/><circle cx="3" cy="6" r="1.25"/>',
  arrow: '<path d="m9 6 6 6-6 6"/>',
  warn: '<path d="M12 3 2 20h20zM12 9v4m0 3v.1"/>',
  eye: '<path d="M2 12c5-10 15-10 20 0-5 10-15 10-20 0"/><circle cx="12" cy="12" r="3"/>',
};
export function svg(id: keyof typeof strokes) {
  return (
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    strokes[id] +
    "</svg>"
  );
}
