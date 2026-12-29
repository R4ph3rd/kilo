// Turns measured boxes into auto layout when a simple auto layout reproduces them.

const TOL = 1.5;
const near = (a, b) => Math.abs(a - b) <= TOL;
const num = (v) => parseFloat(v) || 0;

const JUSTIFY = {
  'flex-start': 'MIN',
  start: 'MIN',
  normal: 'MIN',
  center: 'CENTER',
  'flex-end': 'MAX',
  end: 'MAX',
  'space-between': 'SPACE_BETWEEN',
};
const ALIGN = {
  'flex-start': 'MIN',
  start: 'MIN',
  center: 'CENTER',
  'flex-end': 'MAX',
  end: 'MAX',
};

/** Positions an auto layout would give the children, to compare with the DOM. */
export function simulate(parent, kids, l) {
  const H = l.mode === 'HORIZONTAL';
  const [pt, pr, pb, pl] = l.pad;
  const main = (k) => (H ? k.w : k.h);
  const cross = (k) => (H ? k.h : k.w);
  const innerMain = H ? parent.w - pl - pr : parent.h - pt - pb;
  const innerCross = H ? parent.h - pt - pb : parent.w - pl - pr;
  if (l.wrap) {
    let x = 0;
    let y = 0;
    let line = 0;
    return kids.map((k) => {
      if (x > 0 && x + main(k) > innerMain + TOL) {
        x = 0;
        y += line + l.crossGap;
        line = 0;
      }
      const out = { x: parent.x + pl + x, y: parent.y + pt + y };
      x += main(k) + l.gap;
      line = Math.max(line, cross(k));
      return out;
    });
  }
  const used = kids.reduce((a, k) => a + main(k), 0) + l.gap * (kids.length - 1);
  let gap = l.gap;
  let cursor = 0;
  if (l.primary === 'CENTER') cursor = (innerMain - used) / 2;
  if (l.primary === 'MAX') cursor = innerMain - used;
  if (l.primary === 'SPACE_BETWEEN' && kids.length > 1) {
    gap = (innerMain - kids.reduce((a, k) => a + main(k), 0)) / (kids.length - 1);
  }
  return kids.map((k) => {
    let off = 0;
    if (l.cross === 'CENTER') off = (innerCross - cross(k)) / 2;
    if (l.cross === 'MAX') off = innerCross - cross(k);
    const out = H
      ? { x: parent.x + pl + cursor, y: parent.y + pt + off }
      : { x: parent.x + pl + off, y: parent.y + pt + cursor };
    cursor += main(k) + gap;
    return out;
  });
}

const reproduces = (parent, kids, l) =>
  simulate(parent, kids, l).every((p, i) => near(p.x, kids[i].x) && near(p.y, kids[i].y));

/**
 * @param parent {x,y,w,h} rect of the container
 * @param style  computed style of the container
 * @param kids   rects of the in-flow children
 * @returns {mode, gap, crossGap, pad:[t,r,b,l], primary, cross, wrap, source:'css'|'measured'} or null
 */
export function inferLayout(parent, style, kids) {
  if (!kids.length) return null;
  const flex = /flex/.test(style.display || '');
  const grid = /grid/.test(style.display || '');
  const cssPad = [
    num(style.paddingTop) + num(style.borderTopWidth),
    num(style.paddingRight) + num(style.borderRightWidth),
    num(style.paddingBottom) + num(style.borderBottomWidth),
    num(style.paddingLeft) + num(style.borderLeftWidth),
  ];
  let mode;
  if (flex) mode = /column/.test(style.flexDirection) ? 'VERTICAL' : 'HORIZONTAL';
  else {
    const stacked = kids.every((k, i) => i === 0 || k.y >= kids[i - 1].y + kids[i - 1].h - TOL);
    mode = stacked ? 'VERTICAL' : 'HORIZONTAL';
  }
  const H = mode === 'HORIZONTAL';
  const wrap = H && (grid || /^wrap$/.test(style.flexWrap || '')) && kids.length > 1;
  const gap = num(H ? style.columnGap : style.rowGap);
  const crossGap = num(H ? style.rowGap : style.columnGap);
  const align = [ALIGN[style.alignItems], 'MIN', 'CENTER', 'MAX'].filter(Boolean);
  const primary = JUSTIFY[style.justifyContent] || 'MIN';

  // 1. What the CSS declares.
  for (const cross of align) {
    const l = { mode, gap, crossGap, pad: cssPad, primary, cross, wrap: false, source: 'css' };
    if (reproduces(parent, kids, l)) return l;
    if (wrap) {
      const w = { ...l, primary: 'MIN', cross: 'MIN', wrap: true };
      if (reproduces(parent, kids, w)) return w;
    }
  }
  // 2. What was measured (covers margins).
  const gaps = kids
    .slice(1)
    .map((k, i) => (H ? k.x - (kids[i].x + kids[i].w) : k.y - (kids[i].y + kids[i].h)));
  if (gaps.some((g) => g < -TOL || !near(g, gaps[0]))) return null;
  const first = kids[0];
  const measuredGap = gaps.length ? Math.max(0, Math.round(gaps[0] * 100) / 100) : 0;
  const minCross = Math.min(...kids.map((k) => (H ? k.y - parent.y : k.x - parent.x)));
  const top = Math.max(0, first.y - parent.y);
  const left = Math.max(0, first.x - parent.x);
  const pad = H ? [Math.max(0, minCross), 0, 0, left] : [top, 0, 0, Math.max(0, minCross)];
  for (const cross of ['MIN', 'CENTER', 'MAX']) {
    let p = pad;
    if (cross !== 'MIN') p = H ? [cssPad[0], 0, cssPad[2], left] : [top, cssPad[1], 0, cssPad[3]];
    const l = {
      mode,
      gap: measuredGap,
      crossGap,
      pad: p,
      primary: 'MIN',
      cross,
      wrap: false,
      source: 'measured',
    };
    if (reproduces(parent, kids, l)) return l;
  }
  return null;
}
