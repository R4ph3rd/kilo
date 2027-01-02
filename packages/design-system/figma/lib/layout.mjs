// Turns measured boxes into auto layout when a simple auto layout reproduces them.

// The fidelity target: an auto layout is used only when it puts every box within 1 px.
const TOL = 1;
const near = (a, b) => Math.abs(a - b) <= TOL;
const num = (v) => parseFloat(v) || 0;

const JUSTIFY = {
  'flex-start': 'MIN',
  'flow-start': 'MIN',
  start: 'MIN',
  normal: 'MIN',
  center: 'CENTER',
  'flex-end': 'MAX',
  // How Chrome 158 reports `flex-end`.
  'flow-end': 'MAX',
  end: 'MAX',
  'space-between': 'SPACE_BETWEEN',
};
const ALIGN = {
  'flex-start': 'MIN',
  'flow-start': 'MIN',
  start: 'MIN',
  center: 'CENTER',
  'flex-end': 'MAX',
  'flow-end': 'MAX',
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
 * Rows of a wrapping layout as the browser drew them: a child starts a new row when it does not
 * stand right of the one before.
 */
export function capturedRows(kids) {
  const rows = [];
  kids.forEach((k, i) => {
    const row = rows.at(-1);
    if (row && k.x >= kids[i - 1].x + kids[i - 1].w - TOL && k.y < kids[i - 1].y + kids[i - 1].h)
      row.push(i);
    else rows.push([i]);
  });
  return rows;
}

/** How far a row stays from breaking differently, when there is room for it. */
const SLACK = 4;

/**
 * Figma breaks a line as soon as a child does not fit: an exact fit (three columns of 114.7 in 360)
 * gives one column less. The inner width is chosen between what the widest row needs and what would
 * let the next child come up, so that rounding and font metrics change nothing.
 * @returns {{right: number, shrink: number}} the right padding, and what each child of the widest
 *   row must lose when the padding cannot give it; null when no width gives these rows
 */
export function fitWrap(parent, widths, rows, gap, left, right, border) {
  const used = rows.map((row) => row.reduce((a, i) => a + widths[i], 0) + gap * (row.length - 1));
  const need = Math.max(...used);
  const room = Math.min(
    Infinity,
    ...rows.slice(0, -1).map((row, n) => used[n] + gap + widths[rows[n + 1][0]]),
  );
  const slack = Math.min(SLACK, (room - need) / 2);
  // Rows of equal children end where the next one would start: no width separates them.
  if (!(slack > 0.05)) return null;
  const inner = parent - left - right;
  const wanted = Math.min(Math.max(inner, need + slack), room - slack);
  const padded = parent - left - wanted;
  if (padded >= border) return { right: padded, shrink: 0 };
  // Out of padding: the whole width, then as little off the children as keeps them in the row.
  const short = need + Math.min(0.3, slack) - (parent - left - border);
  if (short <= 0) return { right: border, shrink: 0 };
  const widest = rows[used.indexOf(need)];
  return short <= 2 ? { right: border, shrink: short / widest.length } : null;
}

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
