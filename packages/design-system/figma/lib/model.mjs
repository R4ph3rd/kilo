// Light + dark raw trees -> compact, deduplicated node table bound to tokens.
import { capturedRows, fitWrap, inferLayout } from './layout.mjs';
import { colorKey, parseColor, parseShadow, toHex } from './tokens.mjs';

const num = (v) => parseFloat(v) || 0;
const r1 = (v) => Math.round(v * 10) / 10;
const SIDES = ['Top', 'Right', 'Bottom', 'Left'];

export function createBuilder(matcher) {
  const nodes = [];
  const nodeIndex = new Map();
  const svgs = [];
  const svgIndex = new Map();
  const gaps = new Map();

  // Trial conversions (instance matching) record nothing.
  let quiet = 0;
  let hook = null;

  function ecart(kind, value, component) {
    if (quiet) return;
    const key = `${kind}|${value}`;
    const e = gaps.get(key) || { kind, value: String(value), count: 0, components: new Set() };
    e.count += 1;
    e.components.add(component);
    gaps.set(key, e);
  }

  function intern(node) {
    const key = JSON.stringify(node);
    let i = nodeIndex.get(key);
    if (i === undefined) {
      i = nodes.push(node) - 1;
      nodeIndex.set(key, i);
    }
    return i;
  }

  function paint(light, dark, role, component) {
    const c = parseColor(light);
    if (!c || c[3] === 0) return null;
    const token = matcher.color(light, dark === undefined ? light : dark, role);
    if (token) return { v: token };
    ecart('couleur', `${toHex(c)}${c[3] < 1 ? ` à ${Math.round(c[3] * 100)} %` : ''}`, component);
    return { c: c.map((v) => Math.round(v * 1000) / 1000) };
  }

  /** Spacing value -> token name or null; unknown declared values are gaps. */
  function space(v, component, report) {
    if (!v) return null;
    const t = matcher.space(v);
    if (!t && report) ecart('espacement', `${r1(v)}px`, component);
    return t;
  }

  function decorate(out, L, D, component) {
    const s = L.style;
    const d = D.style;
    if (/gradient/.test(s.backgroundImage || '')) ecart('dégradé', s.backgroundImage, component);
    const fill = paint(s.backgroundColor, d.backgroundColor, 'fill', component);
    if (fill) out.f = fill;
    const widths = SIDES.map((side) =>
      s[`border${side}Style`] && s[`border${side}Style`] !== 'none'
        ? num(s[`border${side}Width`])
        : 0,
    );
    const side = SIDES[widths.findIndex((w) => w > 0)];
    if (side) {
      const declared = SIDES.map((x, i) =>
        widths[i] && s[`declared${x}Width`] ? num(s[`declared${x}Width`]) : widths[i],
      );
      const stroke = paint(s[`border${side}Color`], d[`border${side}Color`], 'stroke', component);
      // A transparent border draws nothing but takes room: an invisible stroke keeps that room.
      out.s = stroke || { c: [0, 0, 0, 0], x: 1 };
      out.sw = declared.every((w) => w === declared[0]) ? declared[0] : declared;
      out.bd = 1;
      if (stroke) {
        if (s[`border${side}Style`] === 'dashed') out.dash = 1;
        ecart('épaisseur de trait', `${declared.find((w) => w > 0)}px`, component);
      }
    } else if (s.outlineStyle && s.outlineStyle !== 'none' && num(s.outlineWidth) > 0) {
      const stroke = paint(s.outlineColor, d.outlineColor, 'stroke', component);
      if (stroke) {
        out.s = stroke;
        out.sw = num(s.outlineWidth);
        ecart('épaisseur de trait', `${out.sw}px`, component);
      }
    }
    const radii = [
      'borderTopLeftRadius',
      'borderTopRightRadius',
      'borderBottomRightRadius',
      'borderBottomLeftRadius',
    ].map((k) => {
      const raw = s[k] || '';
      if (raw.endsWith('%'))
        return {
          v: (Math.min(L.rect.w, L.rect.h) * num(raw)) / 100,
          t: num(raw) >= 50 ? 'radius-pill' : null,
        };
      const v = num(raw);
      return { v, t: v ? matcher.radius(v) : null };
    });
    if (radii.some((x) => x.v > 0)) {
      for (const x of radii) if (x.v > 0 && !x.t) ecart('rayon', `${r1(x.v)}px`, component);
      out.r = radii.map((x) => (x.t ? x.t : r1(x.v)));
    }
    if (s.boxShadow && s.boxShadow !== 'none') {
      const token = matcher.shadow(s.boxShadow);
      if (token) out.sh = token;
      else {
        out.shx = parseShadow(s.boxShadow);
        ecart('ombre', s.boxShadow, component);
      }
    }
    if (s.opacity !== undefined && s.opacity !== '' && +s.opacity < 1) out.o = +s.opacity;
    if (s.overflow && s.overflow !== 'visible') out.clip = 1;
  }

  /** [primary, counter]: the axes whose DOM size is exactly content plus padding and gaps. */
  function hugging(layout, rect, flow) {
    if (layout.wrap || layout.primary === 'SPACE_BETWEEN' || !flow.length) return null;
    const H = layout.mode === 'HORIZONTAL';
    const [pt, pr, pb, pl] = layout.pad;
    const main = flow.map((k) => (H ? k.c.rect.w : k.c.rect.h));
    const cross = flow.map((k) => (H ? k.c.rect.h : k.c.rect.w));
    const usedMain =
      main.reduce((a, v) => a + v, 0) + layout.gap * (flow.length - 1) + (H ? pl + pr : pt + pb);
    const usedCross = Math.max(...cross) + (H ? pt + pb : pl + pr);
    const hug = [
      Math.abs(usedMain - (H ? rect.w : rect.h)) <= 1,
      Math.abs(usedCross - (H ? rect.h : rect.w)) <= 1,
    ];
    return hug.some(Boolean) ? hug : null;
  }

  const painted = (n) => n.f || (n.s && !n.s.x) || n.sh || n.shx || n.r || n.o !== undefined;

  /**
   * The sliding pill of a segmented control or of tabs becomes the fill of the option it covers:
   * an instance can repaint an option, not move a layer.
   */
  function mergePill(kids) {
    const pill = kids.find((k) => (k.c.cls || []).includes('kl-slide__pill'));
    if (!pill) return kids;
    const covers = (k) =>
      k !== pill &&
      Math.abs(k.c.rect.x - pill.c.rect.x) <= 2 &&
      Math.abs(k.c.rect.w - pill.c.rect.w) <= 2;
    const option = kids.find(covers);
    if (!option) return kids;
    const painting = [
      'backgroundColor',
      'boxShadow',
      'borderTopLeftRadius',
      'borderTopRightRadius',
      'borderBottomRightRadius',
      'borderBottomLeftRadius',
    ];
    const take = (node, from) => ({
      ...node,
      style: { ...node.style, ...Object.fromEntries(painting.map((k) => [k, from.style[k]])) },
    });
    return kids
      .filter((k) => k !== pill)
      .map((k) => (k === option ? { c: take(k.c, pill.c), d: take(k.d, pill.d) } : k));
  }

  function convert(L, D, component, own) {
    // Screens only: a subtree drawn by a design-system component may become an instance of it.
    if (!own && hook && (L.cls || L.kl)) {
      const match = hook;
      hook = null;
      quiet += 1;
      const plain = convert(L, D, component);
      quiet -= 1;
      hook = match;
      const instance = match(L, plain, component);
      // A free-content container: its content, with its own instances, goes into the slot.
      if (instance && instance.slot) {
        const content = convert(L, D, component, true);
        for (const key of ['f', 's', 'sw', 'dash', 'bd', 'r', 'sh', 'shx', 'o', 'wv', 'hv'])
          delete content[key];
        return { ...instance, slot: intern(content) };
      }
      if (instance) return instance;
    }
    const w = r1(Math.max(0.01, L.rect.w));
    const h = r1(Math.max(0.01, L.rect.h));
    const dark = D && D.style ? D : L;

    if (L.type === 'text') {
      const s = L.style;
      const family = (s.fontFamily || '').split(',')[0].replace(/["']/g, '').trim();
      const size = num(s.fontSize);
      const weight = num(s.fontWeight) || 400;
      const lineHeight = s.lineHeight === 'normal' ? 0 : num(s.lineHeight);
      const letterSpacing = num(s.letterSpacing);
      const italic = /italic|oblique/.test(s.fontStyle || '');
      const spec = { family, size, weight, lineHeight, letterSpacing };
      // A text style would set the upright face back.
      const style = italic ? null : matcher.textStyle(spec);
      const partial = style ? null : matcher.typography(spec);
      if (partial) {
        const em = Math.round((letterSpacing / size) * 1000) / 1000;
        const detail = [em ? `${em}em` : '', italic ? 'italique' : ''].filter(Boolean);
        ecart(
          'typographie',
          [`${family} ${size}/${r1(lineHeight)} ${weight}`, ...detail].join(' ') +
            `, proche de ${partial.nearest}`,
          component,
        );
      }
      const out = { t: 'T', s: L.text, w, h, ff: family, fs: size, fw: weight };
      if (lineHeight) out.lh = r1(lineHeight);
      if (letterSpacing) out.ls = r1(letterSpacing);
      if (style) out.ts = style;
      else if (Object.keys(partial.bind).length) out.tb = partial.bind;
      if (italic) out.it = 1;
      const fill = paint(s.color, dark.style.color, 'text', component);
      if (fill) out.f = fill;
      if (/center/.test(s.textAlign)) out.al = 'CENTER';
      if (/right|end/.test(s.textAlign)) out.al = 'RIGHT';
      if (s.textTransform === 'uppercase') out.up = 1;
      if (/line-through/.test(s.textDecorationLine || '')) out.deco = 'STRIKETHROUGH';
      else if (/underline/.test(s.textDecorationLine || '')) out.deco = 'UNDERLINE';
      if (L.lines > 1) out.ml = 1;
      // The text of a form control is as wide as the control, not as its glyphs.
      if (L.fx) out.fx = 1;
      return out;
    }

    if (L.type === 'svg') {
      const colours = new Map();
      const re = /(fill|stroke|stop-color)="([^"]+)"/g;
      const darkAttrs = [...(dark.svg || L.svg).matchAll(re)];
      let i = 0;
      let markup = L.svg.replace(re, (all, attr, value) => {
        const d = darkAttrs[i++];
        const c = parseColor(value);
        if (!c) return all;
        if (c[3] === 0) return `${attr}="none"`;
        const hex = toHex(c);
        if (!colours.has(colorKey(c))) {
          colours.set(colorKey(c), [
            hex,
            paint(value, d ? d[2] : value, attr === 'stroke' ? 'stroke' : 'fill', component),
          ]);
        }
        return `${attr}="${hex}"`;
      });
      markup = markup.replace(/(\d+\.\d{3,})/g, (m) => String(Math.round(Number(m) * 100) / 100));
      let ix = svgIndex.get(markup);
      if (ix === undefined) {
        ix = svgs.push(markup) - 1;
        svgIndex.set(markup, ix);
      }
      return { t: 'S', i: ix, w, h, k: [...colours.values()] };
    }

    if (L.type === 'image') {
      const out = { t: 'I', n: L.name, w, h };
      decorate(out, L, dark, component);
      return out;
    }

    const host = L.name === 'story' || L.name === 'screen';
    const out = { t: 'F', n: L.sem || L.name, w, h };
    if (L.name !== 'story') decorate(out, L, dark, component);
    const darkKids = dark.children || [];
    let kids = mergePill(L.children.map((c, i) => ({ c, d: darkKids[i] || c })));

    // Collapse wrappers that paint nothing and add nothing. A flex item that grows is kept: in a
    // wider instance it is what pushes its siblings to the end (the time column of a timeline).
    const grows = num(L.style && L.style.flexGrow) > 0;
    const textOnly = kids.length === 1 && kids[0].c.type === 'text';
    if (!painted(out) && kids.length === 1 && !host && !(grows && textOnly)) {
      const k = kids[0].c.rect;
      if (Math.abs(k.w - L.rect.w) < 1 && Math.abs(k.h - L.rect.h) < 1) {
        return convert(kids[0].c, kids[0].d, component);
      }
    }

    // A text has its parent's computed style: its position is not its own.
    const isAbsolute = (k) =>
      k.c.type !== 'text' && /absolute|fixed/.test((k.c.style && k.c.style.position) || '');
    const flow = kids.filter((k) => !isAbsolute(k));
    let shrink = null;
    let nested = null;
    const layout = inferLayout(
      L.rect,
      host ? {} : L.style,
      flow.map((k) => k.c.rect),
    );
    if (layout) {
      const l = { m: layout.mode === 'HORIZONTAL' ? 'H' : 'V' };
      const css = layout.source === 'css';
      const bindings = {};
      if (layout.gap) {
        l.gap = r1(layout.gap);
        const t = space(layout.gap, component, css);
        if (t) bindings.gap = t;
      }
      if (layout.wrap) {
        l.wrap = 1;
        l.cg = r1(layout.crossGap);
        const t = space(layout.crossGap, component, css);
        if (t) bindings.cg = t;
      }
      // Figma adds the border itself (strokesIncludedInLayout): the padding is the declared one.
      const borders = SIDES.map((side) =>
        out.bd && L.style[`border${side}Style`] !== 'none' ? num(L.style[`border${side}Width`]) : 0,
      );
      const pad = layout.pad.map((p, i) => Math.max(0, p - borders[i]));
      if (layout.wrap) {
        const boxes = flow.map((k) => k.c.rect);
        const rows = capturedRows(boxes);
        const widths = boxes.map((b) => r1(b.w));
        const [, right, , left] = layout.pad;
        const fit = fitWrap(L.rect.w, widths, rows, layout.gap, left, right, borders[1]);
        if (fit) {
          const own = r1(fit.right - borders[1]);
          if (Math.abs(own - pad[1]) > 0.05) pad[1] = own;
          if (fit.shrink) shrink = { by: fit.shrink, kids: flow.map((k) => k.c) };
        } else nested = rows;
      }
      if (pad.some((p) => p > 0)) {
        l.pad = pad.map(r1);
        const declared = SIDES.map((side) => (css ? num(L.style[`padding${side}`]) : 0));
        bindings.pad = pad.map((p, i) => {
          const t = space(declared[i] || p, component, css && declared[i] > 0);
          return t && (!declared[i] || declared[i] === p) ? t : null;
        });
        if (!bindings.pad.some(Boolean)) delete bindings.pad;
      }
      const hug = L.name === 'screen' ? null : hugging(layout, L.rect, flow);
      if (hug) l.hug = hug;
      if (layout.primary !== 'MIN') l.pa = layout.primary;
      if (layout.cross !== 'MIN') l.ca = layout.cross;
      if (Object.keys(bindings).length) l.b = bindings;
      out.l = l;
    }

    const wt = matcher.size(w, 'width');
    const ht = matcher.size(h, 'height');
    if (!host && painted(out)) {
      if (wt) out.wv = wt;
      if (ht) out.hv = ht;
    }
    // A size bound to a token is fixed, not hugged.
    if (out.l && out.l.hug) {
      const H = out.l.m === 'H';
      const hug = [out.l.hug[0] && !(H ? out.wv : out.hv), out.l.hug[1] && !(H ? out.hv : out.wv)];
      if (hug.some(Boolean)) out.l.hug = hug.map((v) => (v ? 1 : 0));
      else delete out.l.hug;
    }

    // A box around one thing takes its size from it, so that an override inside resizes it: the
    // width of a single line of text, else the height.
    if (!out.l && !host && kids.length === 1) {
      const only = kids[0].c;
      const t = only.rect;
      if (Math.abs(t.w - L.rect.w) <= 1 && Math.abs(t.x - L.rect.x) <= 1 && t.y >= L.rect.y - 0.5) {
        const top = Math.max(0, r1(t.y - L.rect.y));
        const bottom = Math.max(0, r1(L.rect.h - t.h - top));
        const line = only.type === 'text' && only.lines === 1;
        out.l = { m: line ? 'H' : 'V', hug: [1, 0] };
        if (top || bottom) out.l.pad = [top, 0, bottom, 0];
      }
    }

    // A border that takes room starts the row inside it.
    const inset = ['Top', 'Left'].map((side) =>
      out.bd && L.style[`border${side}Style`] !== 'none' ? num(L.style[`border${side}Width`]) : 0,
    );
    const inner = {
      x: L.rect.x + inset[1],
      y: L.rect.y + inset[0],
      w: L.rect.w - 2 * inset[1],
      h: L.rect.h - inset[0],
    };
    const row = !out.l && !host && baselineRow(inner, kids);
    if (row) out.l = row.l;

    // Figma shares the free space equally between the children that fill: flex items that grow from
    // different contents keep their measured widths.
    const growing = kids.filter((k) => num(k.c.style && k.c.style.flexGrow) > 0);
    const equal = growing.every((k) => Math.abs(k.c.rect.w - growing[0].c.rect.w) <= 1);
    out.c = kids.map((k) => {
      let node = convert(k.c, k.d, component);
      let y = r1(k.c.rect.y - L.rect.y);
      if (row) y = r1(Math.max(0, k.c.rect.y - inner.y));
      // Auto layout has one alignment per row: an item set lower is padded down into place.
      if (row && y > 0) {
        const box = { t: 'F', n: 'baseline', w: node.w, h: r1(node.h + y) };
        box.l = { m: 'V', pad: [y, 0, 0, 0], hug: [1, 1] };
        box.c = [[intern(node), 0, y]];
        node = box;
        y = 0;
      }
      // The flexible item of a row takes what the others leave.
      if (node.t === 'F' && out.l && out.l.m === 'H' && equal && growing.includes(k)) node.grow = 1;
      if (shrink && shrink.kids.includes(k.c))
        node.w = Math.floor((node.w - shrink.by) * 100) / 100;
      // Every item of the row starts inside the border, the lower ones through their wrapper.
      if (row) y = r1(inset[0]);
      const ref = [intern(node), r1(k.c.rect.x - L.rect.x), y];
      if (layout && isAbsolute(k)) ref.push(1);
      return ref;
    });
    if (!out.c.length) delete out.c;
    else if (nested) nestRows(out, nested);
    return out;
  }

  /** Rows that no wrapping width reproduces become one frame each, in a column. */
  function nestRows(out, rows) {
    const flow = out.c.filter((ref) => !ref[3]);
    const { gap, cg, b = {} } = out.l;
    const lines = rows.map((row, n) => {
      const refs = row.map((i) => flow[i]);
      const [x0, y0] = [refs[0][1], Math.min(...refs.map((r) => r[2]))];
      const kids = refs.map((r) => nodes[r[0]]);
      const line = {
        t: 'F',
        n: `Rangée ${n + 1}`,
        w: r1(refs.at(-1)[1] + kids.at(-1).w - x0),
        h: r1(Math.max(...refs.map((r, i) => r[2] + kids[i].h)) - y0),
        l: { m: 'H', hug: [1, 1] },
        c: refs.map((r) => [r[0], r1(r[1] - x0), r1(r[2] - y0)]),
      };
      if (gap) line.l.gap = gap;
      if (b.gap) line.l.b = { gap: b.gap };
      return [intern(line), x0, y0];
    });
    out.c = lines.concat(out.c.filter((ref) => ref[3]));
    const column = { m: 'V' };
    if (cg) column.gap = cg;
    const bind = {};
    if (b.cg) bind.gap = b.cg;
    if (b.pad) bind.pad = b.pad;
    if (Object.keys(bind).length) column.b = bind;
    if (out.l.pad) column.pad = out.l.pad;
    out.l = column;
  }

  /**
   * Items side by side with one gap but different offsets (texts on a baseline): an auto layout row,
   * so that a longer text on an instance pushes what follows.
   */
  function baselineRow(rect, kids) {
    if (kids.length < 2 || kids.some((k) => k.c.style && /absolute|fixed/.test(k.c.style.position)))
      return null;
    const boxes = kids.map((k) => k.c.rect);
    const gaps = boxes.slice(1).map((b, i) => b.x - (boxes[i].x + boxes[i].w));
    if (gaps.some((g) => g < 0 || Math.abs(g - gaps[0]) > 1.5)) return null;
    if (Math.abs(boxes[0].x - rect.x) > 1) return null;
    const bottom = Math.max(...boxes.map((b) => b.y + b.h - rect.y));
    if (boxes.some((b) => b.y < rect.y - 1) || Math.abs(bottom - rect.h) > 1.5) return null;
    const l = { m: 'H', gap: r1(Math.max(0, gaps[0])) };
    return { l };
  }

  /**
   * A story holding one box that fills it: that box is the variant itself, so the component gets its
   * fill, radius, auto layout and size instead of a neutral wrapper around it.
   */
  function variantRoot(story) {
    if (!story.c || story.c.length !== 1) return story;
    const [ref, x, y] = story.c[0];
    const child = nodes[ref];
    const same = (a, b) => Math.abs(a - b) < 1;
    const fits = x === 0 && y === 0 && same(child.w, story.w) && same(child.h, story.h);
    return child.t === 'F' && fits ? child : story;
  }

  return {
    nodes,
    svgs,
    add: (light, dark, component) => intern(variantRoot(convert(light, dark || light, component))),
    ecart,
    /** A screen tree; `match(raw, plain, label)` returns the instance node, or null to keep frames. */
    addScreen(light, dark, label, match) {
      hook = match || null;
      try {
        return intern(convert(light, dark || light, label));
      } finally {
        hook = null;
      }
    },
    intern,
    ecarts: () =>
      [...gaps.values()]
        .map((e) => ({ ...e, components: [...e.components].sort() }))
        .sort(
          (a, b) =>
            a.kind.localeCompare(b.kind) || b.count - a.count || a.value.localeCompare(b.value),
        ),
  };
}

/** The one écart total, used by the data, the cover page and the plugin log. */
export function totals(ecarts) {
  const byKind = {};
  for (const e of ecarts) {
    const k = (byKind[e.kind] = byKind[e.kind] || { distinct: 0, occurrences: 0 });
    k.distinct += 1;
    k.occurrences += e.count;
  }
  return {
    distinct: ecarts.length,
    occurrences: ecarts.reduce((a, e) => a + e.count, 0),
    byKind,
  };
}

/** Keeps only the nodes and SVGs reachable from the variants and renumbers them. */
export function prune(components, nodes, svgs) {
  const newNodes = [];
  const newSvgs = [];
  const nodeMap = new Map();
  const svgMap = new Map();
  const visit = (i) => {
    if (nodeMap.has(i)) return nodeMap.get(i);
    const n = { ...nodes[i] };
    if (n.c) n.c = n.c.map(([k, ...rest]) => [visit(k), ...rest]);
    if (n.slot !== undefined) n.slot = visit(n.slot);
    if (n.t === 'S') {
      if (!svgMap.has(n.i)) svgMap.set(n.i, newSvgs.push(svgs[n.i]) - 1);
      n.i = svgMap.get(n.i);
    }
    const j = newNodes.push(n) - 1;
    nodeMap.set(i, j);
    return j;
  };
  for (const c of components) for (const v of c.variants) v.node = visit(v.node);
  return { nodes: newNodes, svgs: newSvgs };
}
