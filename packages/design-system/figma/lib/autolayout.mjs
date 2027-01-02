// Offline emulator of Figma's layout rules. It works on any node tree that uses the property names
// of the plugin API, so that the real plugin code runs on it (test/fakeFigma.mjs) and what it would
// build in Figma can be measured.
//
// Behaviour modelled, from Figma's documentation (help centre "Guide to auto layout",
// https://help.figma.com/hc/en-us/articles/360040451373, and the plugin API reference,
// https://developers.figma.com/docs/plugins/api/). The pages were not reachable from the machine
// that wrote this file: the rules below are the documented ones as known at that time, and the
// plugin's « Vérifier » mode is what confronts them with the real product.
//  - Wrap (help: "Wrap", api: layoutWrap): horizontal only; a child goes to the next row when it
//    does not fit in the remaining inner width. `counterAxisSpacing` separates rows.
//  - Hug and fill (help: "Resizing: hug contents, fill container"; api: layoutSizingHorizontal):
//    fill children share what the others leave. A parent cannot hug along an axis where a child
//    fills: on the primary axis the child keeps its size, on the counter axis fill children take the
//    size of the largest sibling.
//  - Min and max (help: "Set minimum and maximum dimensions"; api: minWidth): clamp hug and fill.
//  - Space between (api: primaryAxisAlignItems): the free space goes between the children, and
//    `itemSpacing` is ignored; a single child stays at the start.
//  - Absolute position (help: "Absolute position"; api: layoutPositioning): out of the flow, placed
//    by x/y and constraints.
//  - Strokes (api: strokesIncludedInLayout): inside strokes take room when it is set.
//  - Constraints (api: constraints): a resize of a frame without auto layout moves and resizes its
//    children accordingly; the default MIN/MIN leaves them in place.
//  - Text (api: textAutoResize): WIDTH_AND_HEIGHT hugs both axes, HEIGHT wraps at the width.

const EPS = 0.01;
const H = 0;
const V = 1;

export const isAuto = (n) => !!n && !!n.layoutMode && n.layoutMode !== 'NONE';
const flows = (n) => n.visible !== false && n.layoutPositioning !== 'ABSOLUTE';
const clamp = (v, min, max) => {
  let out = v;
  if (max !== undefined && max !== null) out = Math.min(out, max);
  if (min !== undefined && min !== null) out = Math.max(out, min);
  return out;
};

/** 'FIXED', 'HUG' or 'FILL' of a node along an axis (0: width, 1: height). */
export function sizingOf(node, axis) {
  if ((axis === H ? node.fillH : node.fillV) && isAuto(node.parent) && flows(node)) return 'FILL';
  if (node.type === 'TEXT') {
    if (node.textAutoResize === 'WIDTH_AND_HEIGHT') return 'HUG';
    return axis === V && node.textAutoResize === 'HEIGHT' ? 'HUG' : 'FIXED';
  }
  if (!isAuto(node)) return 'FIXED';
  const primary = (node.layoutMode === 'HORIZONTAL') === (axis === H);
  const mode = primary ? node.primaryAxisSizingMode : node.counterAxisSizingMode;
  return mode === 'AUTO' ? 'HUG' : 'FIXED';
}

const limits = (n, axis) => (axis === H ? [n.minWidth, n.maxWidth] : [n.minHeight, n.maxHeight]);

function strokeInsets(node) {
  if (!node.strokesIncludedInLayout || !node.strokes || !node.strokes.length) return [0, 0, 0, 0];
  const all = node.strokeWeight || 0;
  return ['strokeTopWeight', 'strokeRightWeight', 'strokeBottomWeight', 'strokeLeftWeight'].map(
    (k) => (node[k] === undefined ? all : node[k]),
  );
}

/** [top, right, bottom, left], strokes included. */
export function padding(node) {
  const s = strokeInsets(node);
  return ['paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft'].map(
    (k, i) => (node[k] || 0) + s[i],
  );
}

function textSize(node, width, measure) {
  const one = measure(node);
  if (node.textAutoResize === 'WIDTH_AND_HEIGHT') return [one.w, one.h];
  const w = width === undefined ? node.width : width;
  if (node.textAutoResize !== 'HEIGHT') return [w, node.height];
  // As wide as the measured box: the same line breaks.
  const lines = w >= one.w - 0.5 ? 1 : Math.ceil(one.w / Math.max(1, w));
  return [w, one.h * lines];
}

/** Rows of a wrapping auto layout: children that fit side by side. */
export function wrapRows(kids, sizes, inner, gap) {
  const rows = [];
  let row = [];
  let used = 0;
  kids.forEach((kid, i) => {
    const w = sizingOf(kid, H) === 'FILL' ? kid.minWidth || 0 : sizes[i][0];
    if (row.length && used + gap + w > inner + EPS) {
      rows.push(row);
      row = [];
      used = 0;
    }
    used += (row.length ? gap : 0) + w;
    row.push(i);
  });
  if (row.length) rows.push(row);
  return rows;
}

/** Distance from the top of a node to its first text baseline. */
function baseline(node, h) {
  if (node.type === 'TEXT') {
    const size = node.fontSize || 14;
    const line = (node.lineHeight && node.lineHeight.value) || size * 1.25;
    return (line - size) / 2 + size * 0.8;
  }
  for (const c of node.children || []) {
    if (!flows(c)) continue;
    const inner = baseline(c, c.height);
    if (inner !== null) return c.y + inner;
  }
  return node.children && node.children.length ? null : h;
}

/**
 * Lays a node and everything under it out. `forced` holds the sizes a parent imposes (fill).
 * @param measure (textNode) -> {w, h} of the text on as few lines as the browser drew it
 */
export function layout(node, measure, forced = [undefined, undefined]) {
  if (node.type === 'TEXT') {
    const width = forced[H] === undefined ? undefined : forced[H];
    const [w, h] = textSize(node, width, measure);
    node.setSize(
      clamp(forced[H] === undefined ? w : forced[H], ...limits(node, H)),
      clamp(forced[V] === undefined ? h : forced[V], ...limits(node, V)),
    );
    return;
  }
  const children = node.children || [];
  if (!isAuto(node)) {
    const w = forced[H] === undefined ? node.width : forced[H];
    const h = forced[V] === undefined ? node.height : forced[V];
    if (w !== node.width || h !== node.height) constrain(node, w, h);
    for (const c of children) layout(c, measure);
    return;
  }
  const kids = children.filter(flows);
  const main = node.layoutMode === 'HORIZONTAL' ? H : V;
  const cross = main === H ? V : H;
  const pad = padding(node);
  const before = [pad[3], pad[0]];
  const total = [pad[1] + pad[3], pad[0] + pad[2]];
  const gap = node.itemSpacing || 0;
  const wrap = node.layoutWrap === 'WRAP' && main === H;
  const rowGap = node.counterAxisSpacing === undefined ? gap : node.counterAxisSpacing;

  for (const c of kids) layout(c, measure);
  const sizes = kids.map((c) => [c.width, c.height]);
  const sizing = [sizingOf(node, H), sizingOf(node, V)];
  const own = [node.width, node.height];
  const known = (axis) => forced[axis] !== undefined || sizing[axis] !== 'HUG';
  for (const axis of [H, V]) if (forced[axis] !== undefined) own[axis] = forced[axis];

  const relayout = (i, width, height) => {
    layout(kids[i], measure, [width, height]);
    sizes[i] = [kids[i].width, kids[i].height];
  };
  const fills = (i, axis) => sizingOf(kids[i], axis) === 'FILL';

  /** Shares the free primary space of one line between the children that fill it. */
  const fillMain = (line) => {
    const filling = line.filter((i) => fills(i, main));
    if (!filling.length || !known(main)) return;
    let free =
      own[main] -
      total[main] -
      gap * (line.length - 1) -
      line.filter((i) => !fills(i, main)).reduce((a, i) => a + sizes[i][main], 0);
    let open = filling.slice();
    const out = new Map();
    // Children stopped by their min or max leave the rest to the others.
    for (let again = true; again;) {
      again = false;
      const share = free / Math.max(1, open.length);
      for (const i of open) {
        const v = clamp(share, ...limits(kids[i], main));
        if (v !== share) {
          out.set(i, v);
          free -= v;
          open = open.filter((j) => j !== i);
          again = true;
          break;
        }
        out.set(i, share);
      }
    }
    for (const [i, v] of out) {
      const forcedSize = [undefined, undefined];
      forcedSize[main] = Math.max(EPS, v);
      relayout(i, forcedSize[H], forcedSize[V]);
    }
  };

  const hugMain = () => {
    if (!known(main)) {
      const used =
        sizes.reduce((a, s) => a + s[main], 0) + gap * Math.max(0, kids.length - 1) + total[main];
      own[main] = used;
    }
    own[main] = clamp(own[main], ...limits(node, main));
  };
  hugMain();

  const lines = () =>
    wrap && known(main)
      ? wrapRows(kids, sizes, own[main] - total[main], gap)
      : [kids.map((k, i) => i)];
  let rows = kids.length ? lines() : [];
  for (const row of rows) fillMain(row);

  const lineCross = (row) =>
    Math.max(
      0,
      ...row.filter((i) => !fills(i, cross) || rows.length > 1).map((i) => sizes[i][cross]),
    );
  if (!known(cross)) {
    let size = 0;
    rows.forEach((row, n) => {
      let line = lineCross(row);
      // Only fill children: the hug parent keeps the size of the largest one.
      if (!line && row.length) line = Math.max(...row.map((i) => sizes[i][cross]));
      size += line + (n ? rowGap : 0);
    });
    own[cross] = size + total[cross];
  }
  own[cross] = clamp(own[cross], ...limits(node, cross));

  const innerCross = own[cross] - total[cross];
  const heights = rows.map((row) => {
    if (rows.length === 1 && !wrap) return innerCross;
    const line = lineCross(row);
    return line || Math.max(...row.map((i) => sizes[i][cross]));
  });
  rows.forEach((row, n) => {
    for (const i of row) {
      if (!fills(i, cross)) continue;
      const size = [undefined, undefined];
      size[cross] = clamp(Math.max(EPS, heights[n]), ...limits(kids[i], cross));
      if (fills(i, main)) size[main] = sizes[i][main];
      relayout(i, size[H], size[V]);
    }
  });
  // A child that filled the cross axis may have changed its primary size (wrapped text).
  if (!known(main)) hugMain();

  node.setSize(Math.max(EPS, own[H]), Math.max(EPS, own[V]));

  let crossAt = before[cross];
  rows.forEach((row, n) => {
    const used = row.reduce((a, i) => a + sizes[i][main], 0);
    const free = own[main] - total[main] - used - gap * (row.length - 1);
    let space = gap;
    let at = before[main];
    const align = node.primaryAxisAlignItems || 'MIN';
    if (align === 'CENTER') at += free / 2;
    if (align === 'MAX') at += free;
    if (align === 'SPACE_BETWEEN' && row.length > 1)
      space = (own[main] - total[main] - used) / (row.length - 1);
    const counter = node.counterAxisAlignItems || 'MIN';
    const bases =
      counter === 'BASELINE' ? row.map((i) => baseline(kids[i], sizes[i][V]) || 0) : null;
    const deepest = bases ? Math.max(...bases) : 0;
    row.forEach((i, k) => {
      let off = 0;
      if (counter === 'CENTER') off = (heights[n] - sizes[i][cross]) / 2;
      if (counter === 'MAX') off = heights[n] - sizes[i][cross];
      if (bases) off = deepest - bases[k];
      const pos = [0, 0];
      pos[main] = at;
      pos[cross] = crossAt + off;
      kids[i].setPosition(pos[H], pos[V]);
      at += sizes[i][main] + space;
    });
    crossAt += heights[n] + rowGap;
  });

  for (const c of children) if (!flows(c)) layout(c, measure);
}

/** A resize of a frame without auto layout: the children follow their constraints. */
export function constrain(node, w, h) {
  const delta = [w - node.width, h - node.height];
  const scale = [w / Math.max(EPS, node.width), h / Math.max(EPS, node.height)];
  node.setSize(w, h);
  if (isAuto(node)) return;
  for (const c of node.children || []) {
    const rules = c.constraints || {};
    const pos = [c.x, c.y];
    const size = [c.width, c.height];
    [rules.horizontal, rules.vertical].forEach((rule, axis) => {
      if (rule === 'STRETCH') size[axis] += delta[axis];
      if (rule === 'MAX') pos[axis] += delta[axis];
      if (rule === 'CENTER') pos[axis] += delta[axis] / 2;
      if (rule === 'SCALE') {
        pos[axis] *= scale[axis];
        size[axis] *= scale[axis];
      }
    });
    c.setPosition(pos[0], pos[1]);
    if (size[0] !== c.width || size[1] !== c.height)
      constrain(c, Math.max(EPS, size[0]), Math.max(EPS, size[1]));
  }
}

const WEIGHTS = ['Thin', 'ExtraLight', 'Light', 'Regular', 'Medium', 'SemiBold', 'Bold'];
const weightName = (fw) => WEIGHTS.concat(['ExtraBold', 'Black'])[Math.round(fw / 100) - 1];

/**
 * Measured text boxes of the captured data, looked up by characters, size and weight. A text drawn
 * at several widths is looked up by the width it gets. Texts of form controls (`fx`) are left out:
 * their box is the field's, not the glyphs'. As in Figma, a line is as high as the layer's own line
 * height, and a text sized to its glyphs is never as wide as a field or a block that held it.
 */
export function textMeasure(tables) {
  // No string of the product is wider than this: a wider box was stretched by its parent.
  const glyphs = (text, fs, e) => !e.ml && e.w <= text.length * fs * 0.95 + 4;
  const known = new Map();
  const add = (key, entry) => {
    if (!known.has(key)) known.set(key, []);
    known.get(key).push(entry);
  };
  for (const table of tables) {
    for (const n of table.nodes || []) {
      if (n.t === 'T' && !n.fx) {
        const entry = { w: n.w, h: n.h, ml: !!n.ml, lh: n.lh };
        add(`${n.s}|${n.fs}|${weightName(n.fw)}|${n.ff}`, entry);
        add(`${n.s}|${n.fs}`, entry);
      }
    }
  }
  // A text only a screen shows (an override) is in no table: what its instance captured stands in.
  for (const table of tables) {
    for (const n of table.nodes || []) {
      for (const [, , w, h, text, fs] of n.cap || []) {
        // Only where no table has the text at that width. A box two font sizes high is a wrapped
        // text: it only tells how many lines the text takes at that width.
        if (text === null) continue;
        const seen = known.get(`${text}|${fs}`) || [];
        if (h >= fs * 2) add(`${text}|${fs}|wrapped`, { w, h });
        else if (!seen.some((e) => Math.abs(e.w - w) <= 1)) add(`${text}|${fs}`, { w, h });
      }
    }
  }
  return (node) => {
    const style = ((node.fontName && node.fontName.style) || 'Regular')
      .replace(/SemiCondensed | ?Italic/g, '')
      .trim();
    const size = node.fontSize || 14;
    const line = (node.lineHeight && node.lineHeight.value) || Math.round(size * 1.25);
    const styled = known.get(
      `${node.characters}|${size}|${style || 'Regular'}|${node.fontName && node.fontName.family}`,
    );
    // A text the width of its glyphs needs a single-line box, whatever its style.
    const wraps = node.textAutoResize !== 'WIDTH_AND_HEIGHT';
    const usable = (list) => (list || []).filter((e) => wraps || glyphs(node.characters, size, e));
    const own = usable(styled);
    const hits = own.length ? own : usable(known.get(`${node.characters}|${size}`));
    const wrapped = wraps ? known.get(`${node.characters}|${size}|wrapped`) || [] : [];
    if (!hits.length && !wrapped.length)
      return { w: Math.max(1, node.characters.length * size * 0.52), h: line };
    const wanted = node.textAutoResize === 'HEIGHT' ? node.width : Infinity;
    // Same line height first; then the box captured at that width. A text that takes the width of
    // its glyphs leaves out the boxes far wider than the narrowest one: their parent stretched them.
    // (Close widths are the same glyphs with or without tabular figures: the first one stands.)
    const narrowest = Math.min(...hits.filter((e) => !e.ml).map((e) => e.w));
    const stretched = (e) => (e.w > narrowest * 1.15 ? e.w : 0);
    const rank = (e) =>
      (e.lh && Math.abs(e.lh - line) > 0.5 ? 1e6 : 0) +
      (wanted === Infinity ? stretched(e) : Math.abs(e.w + (e.ml ? 0.5 : 0) - wanted));
    const count = (e) => Math.max(1, Math.round(e.h / (e.lh || line)));
    // A width never takes more lines than a narrower one did in the browser: of the boxes that
    // fit, the one with the fewest lines stands.
    const fitting = (wanted === Infinity ? [] : hits.concat(wrapped))
      .filter((e) => e.w <= wanted + 0.5 && !(e.lh && Math.abs(e.lh - line) > 0.5))
      .sort((a, b) => count(a) - count(b) || rank(a) - rank(b));
    // With none, a wrapped box is no use: the lines it took are not those of a narrower width.
    if (!fitting.length && !hits.length)
      return { w: Math.max(1, node.characters.length * size * 0.52), h: line };
    const best = fitting[0] || hits.reduce((a, e) => (rank(e) < rank(a) ? e : a));
    const lines = count(best);
    return { w: best.w, h: lines * line };
  };
}
