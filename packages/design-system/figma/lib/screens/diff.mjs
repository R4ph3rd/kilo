// What turns an instance of a component variant into what a screen draws: only overrides Figma
// keeps on an instance (texts, paints, visibility, sizing, auto layout spacing, swaps of the nested
// icon and photo instances). Anything else is a refusal with its reason.

const TOLERANCE = 2;
export const near = (a, b) => Math.abs((a || 0) - (b || 0)) <= TOLERANCE;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export const isPhoto = (node) => node.t === 'F' && /^(kl-)?pimg( |$)/.test(node.n);

/** Whether an auto layout takes that size from its content. */
export function hugs(node, axis) {
  if (!node.l || !node.l.hug) return false;
  const primary = node.l.m === 'H' ? 'w' : 'h';
  return !!node.l.hug[axis === primary ? 0 : 1];
}

/** 1: the child fills its auto layout parent across the width, 2: across the height, 3: both. */
export function fillBits(parent, child, absolute, siblings, shared) {
  if (!parent.l || absolute) return 0;
  // An instance ('C') fills like the box it stands for.
  if (!(['F', 'I', 'C'].includes(child.t) || (child.t === 'T' && (child.ml || child.fx)))) return 0;
  const pad = parent.l.pad || [0, 0, 0, 0];
  const border = !parent.bd ? [0, 0, 0, 0] : [].concat(parent.sw);
  const [bt, br = bt, bb = bt, bl = br] = border;
  const inner = {
    w: parent.w - pad[1] - pad[3] - br - bl,
    h: parent.h - pad[0] - pad[2] - bt - bb,
  };
  const main = parent.l.m === 'H' ? 'w' : 'h';
  // A photo follows its frame: the frame does not take its size from it.
  // Items that share a row fill it even when the row measures as wide as they are.
  // So does what a photo box holds: a screen resizes the box.
  const fills = (axis) =>
    (child.t === 'I' || isPhoto(parent) || (shared && axis === 'w') || !hugs(parent, axis)) &&
    (axis !== main
      ? Math.abs(child[axis] - inner[axis]) <= 1
      : siblings === 1
        ? Math.abs(child[axis] - inner[axis]) <= 1
        : !!shared && axis === 'w');
  // In a wrapping row a filling child has no width of its own: the rows would be lost.
  const grows = child.grow && main === 'w' && !parent.l.wrap;
  return (grows || fills('w') ? 1 : 0) + (child.t !== 'T' && fills('h') ? 2 : 0);
}

/** A layer of a table, or one made up for a wrapper the converter collapsed. */
const layer = (table, ref) => (typeof ref === 'number' ? table.nodes[ref] : ref);
const inFlow = (node) => (node.c || []).filter((ref) => !ref[3]).length;

/** Whether the children of a row share its width equally, as flex items that grow alike. */
export function sharesRow(parent, kids) {
  const l = parent.l;
  if (!l || l.m !== 'H' || l.wrap || kids.length < 2) return false;
  if (kids.some((k) => k.t !== 'F' || Math.abs(k.w - kids[0].w) > 1)) return false;
  const pad = l.pad || [0, 0, 0, 0];
  const used = kids.length * kids[0].w + (kids.length - 1) * (l.gap || 0) + pad[1] + pad[3];
  return Math.abs(used - parent.w) <= 2;
}

const PAINTS = ['f', 's', 'sw', 'dash', 'r', 'sh', 'shx', 'o', 'clip'];
export const painted = (n) =>
  n.f || (n.s && !n.s.x) || n.sh || n.shx || n.o !== undefined || n.t === 'I';
const empty = (n) => n.t === 'F' && !painted(n) && !(n.c || []).length && (n.w <= 1 || n.h <= 1);
const wrapper = (n) => n.t === 'F' && !painted(n) && !n.r && n.c && n.c.length === 1;

/** An SVG without its size and colours, and its distinct colours in order. */
export function shapeOf(svg) {
  const colours = [];
  const shape = svg
    .replace(/^<svg[^>]*>/, (tag) => tag.replace(/ (width|height)="[^"]*"/g, ''))
    .replace(/(fill|stroke|stop-color)="(#[0-9a-f]+)"/g, (all, attr, hex) => {
      if (!colours.includes(hex)) colours.push(hex);
      return `${attr}="#"`;
    });
  return { shape, colours };
}

const paintOf = (node, hex) => (node.k.find(([h]) => h === hex) || [])[1] || null;

/** The recolouring of `from` (a glyph as it stands) into `to`, [] when they agree. */
export function recolouring(from, A, to, B) {
  const a = shapeOf(A.svgs[from.i]).colours;
  const b = shapeOf(B.svgs[to.i]).colours;
  const out = a.map((hex, i) => [hex, paintOf(to, b[i] || b[0])]);
  const changed = a.some((hex, i) => !same(paintOf(from, hex), out[i][1]));
  return changed ? out.filter(([, paint]) => paint) : [];
}

const COST = { t: 0.3, hide: 3, show: 0, swap: 2, c: 0.5 };
const costOf = (ops) =>
  ops.reduce(
    (sum, op) =>
      sum +
      Object.keys(op).reduce(
        (a, k) => a + (k === 'p' ? 0 : COST[k] === undefined ? 1 : COST[k]),
        0,
      ),
    0,
  );

const ok = (ops) => ({ ops });
const no = (reason) => ({ fail: reason });

/**
 * @param A node table of the component, B of the screen
 * @param ctx {glyph(shape, width) -> {of, p, node, table} | null, photo(node, table) -> match | null}
 */
export function createDiff(A, B, ctx) {
  function text(a, b, path) {
    const op = { p: path };
    if (a.s !== b.s) op.t = b.s;
    if (!same(a.f, b.f)) op.f = b.f || null;
    if (['ff', 'fs', 'fw', 'lh', 'ls', 'it'].some((k) => !same(a[k], b[k])))
      op.ty = { ff: b.ff, fs: b.fs, fw: b.fw, lh: b.lh, ls: b.ls, it: b.it, ts: b.ts, tb: b.tb };
    for (const k of ['al', 'up', 'deco', 'ml']) if (!same(a[k], b[k])) op[k] = b[k] || 0;
    return ok(Object.keys(op).length > 1 ? [op] : []);
  }

  function glyph(a, b, path) {
    const op = { p: path };
    const from = shapeOf(A.svgs[a.i]).shape;
    const to = shapeOf(B.svgs[b.i]).shape;
    // The variant's own root is not swappable: only a nested icon is an instance.
    if (!path.length || !a.as) {
      if (from !== to) return no('pictogramme différent');
      if (!near(a.w, b.w) && path.length) return no('taille de pictogramme');
      const colours = recolouring(a, A, b, B);
      return ok(colours.length ? [{ ...op, c: colours }] : []);
    }
    if (from !== to) {
      const target = ctx.glyph(to, b.w);
      if (!target) return no('pictogramme hors bibliothèque');
      op.swap = { of: target.of, p: target.p };
      const colours = recolouring(target.node, target.table, b, B);
      if (colours.length) op.c = colours;
    } else {
      const colours = recolouring(a, A, b, B);
      if (colours.length) op.c = colours;
    }
    if (op.swap || !near(a.w, b.w) || !near(a.h, b.h)) op.rs = [b.w, b.h];
    return ok(Object.keys(op).length > 1 ? [op] : []);
  }

  /** Size and sizing of an inner layer: only hug, fill, or a size that shows nothing. */
  const bits = (table, parent, child, ref) =>
    fillBits(
      parent,
      child,
      ref[3],
      inFlow(parent),
      sharesRow(
        parent,
        (parent.c || []).filter((r) => !r[3]).map((r) => layer(table, r[0])),
      ),
    );

  function sizing(parent, a, b, refA, refB, last) {
    // The library is already marked: its bits are what the instance will do.
    const fa = refA[4] || 0;
    const fb = bits(B, parent.b, b, refB);
    if (a.t === 'T') {
      // A wrapped text measures its longest line: in the same container, the box is the same.
      // A screen text longer than the sample's longest line would wrap earlier in the sample's
      // box: it takes the width its block leaves.
      if (a.ml && b.ml && !(fa & 1) && b.w - a.w > TOLERANCE && parent.b.l && parent.b.w >= b.w)
        return { x: ['FILL', null] };
      const same = a.ml && (near(parent.a.w, parent.b.w) || b.w < a.w);
      if (!b.ml || near(a.w, b.w) || fa & fb & 1 || same) return {};
      return fb & 1 ? { x: ['FILL', null] } : no('largeur de texte multiligne');
    }
    const x = [null, null];
    for (const [i, axis, bit] of [
      [0, 'w', 1],
      [1, 'h', 2],
    ]) {
      // What fills in the variant still fills on the instance, and no override can stop it.
      if (fa & bit && !(fb & bit) && stretches(parent.b, b, axis))
        return no('dimension interne fixe');
      // A box the variant sizes to its content would shrink or grow with the screen's text.
      if (a.t === 'F' && hugs(a, axis) && !hugs(b, axis) && near(a[axis], b[axis])) {
        x[i] = 'FIXED';
        continue;
      }
      if (near(a[axis], b[axis]) || (hugs(a, axis) && hugs(b, axis)) || fa & fb & bit) continue;
      // A screen layer measured as hugging may in fact take all the width its parent leaves. As
      // a hug it would shrink what stretches inside it (the time column of a timeline).
      if (i === 0 && hugs(b, axis) && !hugs(a, axis) && spans(parent.b, b, axis)) {
        // The variant's fill already gives that width.
        if (fa & bit) continue;
        if (parent.b.l && parent.b.l.m === 'V') {
          x[i] = 'FILL';
          continue;
        }
      }
      // The next sibling stands where the variant's size would put it: hugging would pull it up.
      const next = axis === main(parent.b) && following(parent.b, refB);
      if (next) {
        const room = next[i + 1] - refB[i + 1] - ((parent.b.l && parent.b.l.gap) || 0);
        if (near(room, a[axis]) && !near(room, b[axis])) continue;
      }
      if (fb & bit) x[i] = 'FILL';
      else if (hugs(b, axis) && a.l) x[i] = 'HUG';
      else if (!loose(parent.a, a, axis, last, refA[3])) return no('dimension interne fixe');
    }
    return x[0] || x[1] ? { x } : {};
  }

  const main = (parent) => parent.l && !parent.l.wrap && (parent.l.m === 'H' ? 'w' : 'h');
  const following = (parent, ref) => {
    const flow = (parent.c || []).filter((r) => !r[3]);
    const at = flow.indexOf(ref);
    return at < 0 ? null : flow[at + 1];
  };

  /** Whether filling its parent would give a layer another size than the screen's. */
  function stretches(parent, child, axis) {
    if (!parent.l) return false;
    const main = parent.l.m === 'H' ? 'w' : 'h';
    const pad = parent.l.pad || [0, 0, 0, 0];
    let used = axis === 'w' ? pad[1] + pad[3] : pad[0] + pad[2];
    // Along the layout, the siblings and the gaps take their part of the room.
    const kids = (parent.c || []).filter((ref) => !ref[3]).map((ref) => layer(B, ref[0]));
    if (axis === main && kids.length > 1) {
      if (parent.l.wrap) return false;
      used += (parent.l.gap || 0) * (kids.length - 1);
      used += kids.reduce((sum, kid) => sum + kid[axis], 0) - child[axis];
    }
    return parent[axis] - used - child[axis] > 4;
  }

  /** Whether the child takes all the room its parent leaves inside its padding and border. */
  function spans(parent, child, axis) {
    const pad = (parent.l && parent.l.pad) || [0, 0, 0, 0];
    const border = !parent.bd ? [0, 0, 0, 0] : [].concat(parent.sw);
    const [top, right = top, bottom = top, left = right] = border;
    const used = axis === 'w' ? pad[1] + pad[3] + right + left : pad[0] + pad[2] + top + bottom;
    return near(child[axis], parent[axis] - used);
  }

  /** A frame that paints nothing and moves no sibling: its size shows nothing. */
  function loose(parent, child, axis, last, absolute) {
    if (painted(child) || child.r) return false;
    if (absolute || !parent.l) return true;
    const main = parent.l.m === 'H' ? 'w' : 'h';
    return axis === main ? last && !parent.l.pa && !parent.l.wrap : !parent.l.ca;
  }

  function frame(a, b, path) {
    const op = { p: path };
    for (const k of PAINTS) {
      if (same(a[k], b[k])) continue;
      if (k === 'clip') op.clip = b.clip || 0;
      else if (k === 'f') op.f = b.f || null;
      else if (k === 'r') op.r = b.r || [0, 0, 0, 0];
      else if (k === 'o') op.o = b.o === undefined ? 1 : b.o;
      else if (k === 'sh' || k === 'shx') op.sh = { sh: b.sh, shx: b.shx };
      else op.s = { s: b.s || null, sw: b.sw, dash: b.dash };
    }
    const ak = a.c || [];
    // What the screen hides (a label with no room) needs no layer of its own.
    const bk = (b.c || []).filter((ref) => !empty(layer(B, ref[0])));
    const auto = a.l && b.l && a.l.m === b.l.m && !a.l.wrap === !b.l.wrap;
    if (auto) {
      // The right padding of a control text is the library's (`padControlText`): it stays.
      let pad = b.l.pad;
      if (ak.length === 1 && layer(A, ak[0][0]).fx && a.l.pad)
        pad = [0, 1, 2, 3].map((i) => (i === 1 ? a.l.pad[1] : (pad && pad[i]) || 0));
      const look = { ...b.l, pad };
      if (['gap', 'pad', 'pa', 'ca', 'cg'].some((k) => !same(a.l[k], look[k])))
        op.l = { gap: b.l.gap, pad, pa: b.l.pa, ca: b.l.ca, cg: b.l.cg, b: b.l.b };
    }
    const m = ak.length;
    const n = bk.length;
    if (n > m) return no('calques absents des stories');
    // Order-preserving alignment of the screen's children on the variant's: the others are hidden.
    const pairs = new Map();
    let reason = 'structure différente';
    const pair = (i, j) => {
      const key = `${i}:${j}`;
      if (!pairs.has(key)) {
        const result = child(a, b, ak[i], bk[j], path.concat(i), i === m - 1, auto);
        if (result.fail && i === j) reason = result.fail;
        pairs.set(key, result);
      }
      return pairs.get(key);
    };
    const best = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(null));
    best[0][0] = { cost: 0, ops: [] };
    for (let i = 1; i <= m; i++) {
      for (let j = 0; j <= Math.min(i, n); j++) {
        const skip = best[i - 1][j];
        if (skip) {
          // A slot the component keeps hidden needs nothing to stay so.
          const gone = layer(A, ak[i - 1][0]);
          // An empty spacer the screen has too stays: it pushes its siblings apart.
          const off =
            gone.hidden || (empty(gone) && (b.c || []).some((ref) => empty(layer(B, ref[0]))));
          best[i][j] = {
            cost: skip.cost + (off ? 0 : COST.hide),
            ops: off ? skip.ops : skip.ops.concat({ p: path.concat(i - 1), hide: 1 }),
          };
        }
        const before = j > 0 && best[i - 1][j - 1];
        if (!before) continue;
        const result = pair(i - 1, j - 1);
        if (result.fail) continue;
        const cost = before.cost + costOf(result.ops);
        if (!best[i][j] || cost <= best[i][j].cost)
          best[i][j] = { cost, ops: before.ops.concat(result.ops) };
      }
    }
    if (!best[m][n]) return no(reason);
    const own = Object.keys(op).length > 1 ? [op] : [];
    return ok(own.concat(best[m][n].ops));
  }

  function child(a, b, refA, refB, path, last, auto) {
    const ca = layer(A, refA[0]);
    const cb = layer(B, refB[0]);
    if (!refA[3] !== !refB[3]) return no('positionnement différent');
    // Positions an instance cannot change: everything outside a common auto layout.
    if (!auto || refA[3]) {
      const centred = ca.t === 'T' && ca.al;
      if (!near(refA[2], refB[2]) || (!centred && !near(refA[1], refB[1])))
        return no('disposition différente');
    }
    let result = node(ca, cb, path);
    if (!result.fail && ca.hidden) result = ok([{ p: path, show: 1 }].concat(result.ops));
    if (result.fail || ca.t === 'S') return result;
    // A text the screen holds in a box of its own: its width is that of the text in the box.
    const boxed = ca.t === 'T' && cb.t === 'F' && (cb.c || []).length === 1;
    const size = boxed
      ? sizing({ a, b: cb }, ca, layer(B, cb.c[0][0]), refA, cb.c[0], last)
      : sizing({ a, b }, ca, cb, refA, refB, last);
    // Filling must give about the screen's width. The longest line of a wrapped text is at least
    // three quarters of its container; a box the instance has no layer for is its container.
    const pad = (b.l && b.l.pad) || [0, 0, 0, 0];
    const room = b.w - pad[1] - pad[3];
    const narrow = boxed ? cb.w < room * 0.9 : cb.t === 'T' && b.l && cb.w < room * 0.75;
    if (ca.t === 'T' && size.x && narrow) return no('largeur de texte multiligne');
    if (size.fail) return size;
    return size.x ? ok([{ p: path, x: size.x }].concat(result.ops)) : result;
  }

  function plain(a, b, path) {
    if (a.t !== b.t) return no('structure différente');
    if (a.t === 'T') return text(a, b, path);
    if (a.t === 'S') return glyph(a, b, path);
    if (a.t === 'I') return ok([]);
    return frame(a, b, path);
  }

  /** A nested photo of another look: swap the ProductImage instance, then override it. */
  function photo(a, b, path) {
    const direct = plain(a, b, path);
    if (!direct.fail || !a.as || !path.length) return direct;
    const match = ctx.photo(b, B);
    if (!match) return direct;
    // A swap takes the size of the new component: the photo's box is set again.
    const op = { p: path, swap: { of: match.of, p: match.p }, rs: [b.w, b.h] };
    return ok([op].concat(match.ops.map((o) => ({ ...o, p: path.concat(o.p) }))));
  }

  function node(a, b, path) {
    // The screen's wrapper showed nothing and was collapsed: put it back around the layer.
    if (a.t === 'F' && b.t !== 'F' && path.length && (isPhoto(a) || (!painted(a) && a.l))) {
      const around = {
        t: 'F',
        n: a.n,
        w: b.w,
        h: b.h,
        l: a.l && { ...a.l, pad: undefined },
        c: [[b, 0, 0]],
        made: 1,
      };
      const inner = node(a, around, path);
      if (!inner.fail) return inner;
    }
    const result = isPhoto(a) && isPhoto(b) ? photo(a, b, path) : plain(a, b, path);
    if (!result.fail) return result;
    // A wrapper that shows nothing is kept or collapsed depending on the measured sizes.
    if (path.length && wrapper(a) && !wrapper(b)) {
      const inner = node(layer(A, a.c[0][0]), b, path.concat(0));
      if (!inner.fail && (near(a.w, b.w) || hugs(a, 'w')) && (near(a.h, b.h) || hugs(a, 'h')))
        return inner;
    }
    if (!b.made && wrapper(b) && !wrapper(a) && near(b.c[0][1], 0) && near(b.c[0][2], 0)) {
      const inner = node(a, layer(B, b.c[0][0]), path);
      if (!inner.fail) return inner;
    }
    return result;
  }

  return (a, b, path = []) => node(a, b, path);
}

export { costOf };
