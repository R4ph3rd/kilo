// Finds the design-system components inside a screen and turns them into instances of the
// component sets built from the same data. The mapping is derived from the captured variants: the
// root element of each one (its `data-kl` attribute, else the `kl-*` classes of its own source).

import {
  costOf,
  createDiff,
  fillBits,
  hugs,
  isPhoto,
  near,
  painted,
  recolouring,
  shapeOf,
  sharesRow,
} from './diff.mjs';
import { EXAMPLE } from '../variants-names.mjs';

/** Layout primitives: pure containers, kept as frames and not reported. */
export const LAYOUT = new Set(['Stack', 'Inline', 'Grid', 'Show', 'Container']);
/** Content slots: an instance only when a story draws exactly the same thing. */
const SLOTS = new Set(['Panel', 'PageLayout', 'SidebarLayout', 'Dialog', 'DataTable']);
/** The components nested as swappable instances inside the others. */
export const GLYPHS = ['Icon', 'CategoryIllustration'];
export const PHOTO = 'ProductImage';
/** Components whose `icon` prop no story axis covers: variants without one get a hidden slot. */
export const OPTIONAL_ICON = { Badge: 14, Button: 20 };

/** The shallowest element of a raw story tree that the component itself rendered. */
export function rootOfStory(raw, name, source) {
  const queue = [raw];
  while (queue.length) {
    const node = queue.shift();
    if (node.name !== 'story') {
      if (node.kl === name) return { cls: node.cls || [], kl: true };
      // The first design-system element is the root; when another component drew it, this one is
      // a composition without a root of its own and no class identifies it.
      if (node.kl) return null;
      if (node.cls) {
        const own = node.cls.filter((c) => source.includes(c));
        return own.length ? { cls: own, kl: false } : null;
      }
    }
    queue.push(...(node.children || []));
  }
  return null;
}

/**
 * @param roots {name, variants: rootOfStory[]}[]
 * @returns {Record<string, string[]>} per component the classes that no other component's root has
 */
export function deriveClasses(roots) {
  const owners = new Map();
  const dataKl = new Set();
  for (const { name, variants } of roots) {
    for (const root of variants.filter(Boolean)) {
      if (root.kl) dataKl.add(name);
      // Tones and states are shared modifiers, never an identity.
      for (const c of root.cls.filter((k) => !/^kl-tone-/.test(k)))
        owners.set(c, (owners.get(c) || new Set()).add(name));
    }
  }
  const out = {};
  for (const { name } of roots) {
    const classes = [...owners]
      .filter(([, set]) => set.size === 1 && set.has(name))
      .map(([c]) => c)
      .sort();
    if (classes.length || dataKl.has(name)) out[name] = classes;
  }
  return out;
}

/** A variant drawn in a `story` wrapper around a single box or icon: compare with what it holds. */
function effective(node, table) {
  // The plugin boxes a variant that is a lone text or icon.
  if (node.t !== 'F') return { node, path: [0] };
  if (node.n === 'story' && node.c && node.c.length === 1) {
    const [ref, x, y] = node.c[0];
    if (near(x, 0) && near(y, 0)) return { node: table.nodes[ref], path: [0] };
  }
  return { node, path: [] };
}

/** Lookups of the nested components: a glyph by its shape, a photo by what it draws. */
function library({ components, nodes, svgs }) {
  const table = { nodes, svgs };
  const byName = new Map(components.map((c) => [c.name, c]));
  const shapes = new Map();
  for (const name of GLYPHS) {
    for (const v of (byName.get(name) || { variants: [] }).variants) {
      const { node } = effective(nodes[v.node], table);
      if (node.t !== 'S') continue;
      const { shape } = shapeOf(svgs[node.i]);
      if (!shapes.has(shape)) shapes.set(shape, []);
      shapes.get(shape).push({ of: name, p: v.props, node, table });
    }
  }
  const glyph = (shape, width) =>
    (shapes.get(shape) || [])
      .slice()
      .sort((a, b) => Math.abs(a.node.w - width) - Math.abs(b.node.w - width))[0] || null;

  function photo(target, B) {
    const component = byName.get(PHOTO);
    if (!component) return null;
    const diff = createDiff(table, B, { glyph, photo: () => null });
    let best = null;
    for (const v of component.variants) {
      const from = effective(nodes[v.node], table);
      // The wrapper around the photo is not swapped: a story wrapper cannot be nested.
      if (from.path.length || !isPhoto(from.node)) continue;
      const result = diff(from.node, target);
      if (result.fail) continue;
      const cost = costOf(result.ops);
      if (!best || cost < best.cost) best = { of: PHOTO, p: v.props, ops: result.ops, cost };
    }
    return best;
  }

  return { table, byName, shapes, glyph, photo };
}

/**
 * A column whose boxes all take its width stretches them in CSS: it stops hugging that width, so
 * that they fill it and a width override on an instance reaches them.
 */
function stretch(parent, kids) {
  const l = parent.l;
  if (!l || l.m !== 'V' || !l.hug || !l.hug[1] || !kids.length) return;
  const pad = l.pad || [0, 0, 0, 0];
  const inner = parent.w - pad[1] - pad[3] - (parent.bd ? 2 : 0);
  const boxes = kids.filter((k) => k.t === 'F' || k.t === 'C');
  if (!boxes.length || boxes.some((k) => Math.abs(k.w - inner) > 2)) return;
  if (boxes.some((k) => k.l || k.t === 'C')) l.hug = [l.hug[0], 0];
}

/**
 * The text of a form control fills its field, so that it follows it when an instance is resized.
 * The field's right padding, which a text box does not show, is set to what the capture leaves.
 */
function padControlText(parent, kids) {
  const [text] = kids;
  if (!parent.l || kids.length !== 1 || !text.fx) return;
  const pad = parent.l.pad || [0, 0, 0, 0];
  const right = Math.round((parent.w - pad[3] - text.w) * 10) / 10;
  if (right < 0 || right > 8 || parent.bd) return;
  parent.l.pad = [pad[0], right, pad[2], pad[3]];
  if (parent.l.b && parent.l.b.pad) parent.l.b.pad[1] = null;
}

/** A box that fills its parent's width does not take it from its content: its children can fill. */
function dropHugWidth({ t, l }) {
  if (t !== 'F' || !l || !l.hug || l.wrap) return;
  const axis = l.m === 'H' ? 0 : 1;
  if (l.hug[axis]) l.hug = l.hug.map((hug, i) => (i === axis ? 0 : hug));
}

/** Marks the fill of every auto layout child, as the plugin sets it. */
export function markFill(nodes) {
  // Children come before their parents in the table: backwards, a box knows whether it fills
  // before its own children are looked at.
  for (const parent of nodes.slice().reverse()) {
    const kids = (parent.c || []).filter((ref) => !ref[3]).map((ref) => nodes[ref[0]]);
    const shared = sharesRow(parent, kids);
    stretch(parent, kids);
    padControlText(parent, kids);
    for (const ref of parent.c || []) {
      const bits = fillBits(parent, nodes[ref[0]], ref[3], kids.length, shared);
      if (bits) ref[4] = bits;
      if (bits) ref[3] = ref[3] || 0;
      if (bits & 1) dropHugWidth(nodes[ref[0]]);
    }
  }
}

/** Adds the hidden icon of `OPTIONAL_ICON`, coloured like the label next to it. */
function addIconSlots({ nodes, svgs }, lib) {
  const slots = new Map();
  for (const [name, size] of Object.entries(OPTIONAL_ICON)) {
    for (const v of (lib.byName.get(name) || { variants: [] }).variants) {
      const { node } = effective(nodes[v.node], lib.table);
      const kids = (node.c || []).map(([ref]) => nodes[ref]);
      const label = kids.find((k) => k.t === 'T');
      if (!node.l || node.l.m !== 'H' || !label || !label.f || kids.some((k) => k.t === 'S'))
        continue;
      const glyph = [...lib.shapes.values()]
        .flat()
        .find((g) => g.of === 'Icon' && g.p.name === 'check');
      if (!glyph) return;
      const key = `${size}|${JSON.stringify(label.f)}`;
      if (!slots.has(key)) {
        const { colours } = shapeOf(svgs[glyph.node.i]);
        const slot = {
          t: 'S',
          i: glyph.node.i,
          w: size,
          h: size,
          k: colours.map((hex) => [hex, label.f]),
          as: { of: 'Icon', p: glyph.p },
          hidden: 1,
        };
        const recolour = recolouring(glyph.node, lib.table, slot, lib.table);
        if (recolour.length) slot.as.o = [{ p: [], c: recolour }];
        slots.set(key, nodes.push(slot) - 1);
      }
      node.c.unshift([slots.get(key), 0, 0]);
    }
  }
}

export const SLOT_STORY = 'Slot';
const isSlot = (v) => v.props[EXAMPLE] === SLOT_STORY;
const CHROME = ['f', 's', 'sw', 'dash', 'bd', 'r', 'sh', 'shx', 'o'];

/**
 * A variant for each content container whose content is one nested instance, which a screen swaps
 * for a component holding what it puts inside.
 */
function addSlotVariants(components, nodes) {
  for (const component of components) {
    if (!SLOTS.has(component.name) || !component.variants.length) continue;
    const [first] = component.variants;
    const { node } = effective(nodes[first.node], { nodes });
    const slot = nodes.push({ t: 'F', n: 'contenu', w: 320, h: 120, slot: 1 }) - 1;
    const root = { t: 'F', n: node.n, w: 320, h: 120, l: { m: 'V', hug: [1, 1] } };
    for (const key of CHROME) if (node[key] !== undefined) root[key] = node[key];
    // The border takes room inside the 320 by 120 of the slot variant.
    if (root.bd) {
      const [top, right = top, bottom = top, left = right] = [].concat(root.sw);
      Object.assign(nodes[slot], { w: 320 - left - right, h: 120 - top - bottom });
    }
    root.c = [[slot, 0, 0]];
    const props = { [EXAMPLE]: SLOT_STORY };
    if (component.properties)
      (component.properties[EXAMPLE] = component.properties[EXAMPLE] || []).push(SLOT_STORY);
    component.variants.push({ props, node: nodes.push(root) - 1, cls: first.cls });
  }
}

/**
 * Prepares the component data: fill sizing, and the icons and photos drawn inside a component
 * noted as nested instances (`as`), so that a screen can swap them.
 */
export function nestComponents(data) {
  const { nodes, svgs } = data;
  markFill(nodes);
  const lib = library(data);
  const diff = createDiff(lib.table, lib.table, lib);
  addIconSlots(data, lib);
  addSlotVariants(data.components, nodes);
  for (const node of nodes) {
    if (node.hidden) continue;
    if (node.t === 'S') {
      const target = lib.glyph(shapeOf(svgs[node.i]).shape, node.w);
      if (!target) continue;
      const result = createDiff(target.table, lib.table, lib)(target.node, node);
      if (result.fail) continue;
      node.as = { of: target.of, p: target.p };
      if (result.ops.length) node.as.o = result.ops;
    } else if (isPhoto(node)) {
      const found = lib.photo(node, { nodes, svgs });
      if (!found) continue;
      node.as = { of: found.of, p: found.p };
      if (found.ops.length) node.as.o = found.ops;
    }
  }
  return diff;
}

/** Classes that tell one variant from another (modifiers), not shared by both. */
function classMismatch(variant, raw) {
  const own = new Set(variant.cls || []);
  const cls = new Set(raw.cls || []);
  return [...own].filter((c) => !cls.has(c)).length + [...cls].filter((c) => !own.has(c)).length;
}

/**
 * What an element showed in the browser, from its own corner: [x, y, w, h, text or null, font size].
 * The instance that stands for it is checked against these boxes (plugin « Vérifier »).
 */
export function captured(node, table, x = 0, y = 0, out = []) {
  const round = (v) => Math.round(v * 10) / 10;
  if (node.t === 'T') out.push([round(x), round(y), node.w, node.h, node.s, node.fs]);
  else if (node.t === 'S') {
    if (!node.hidden) out.push([round(x), round(y), node.w, node.h, null]);
  } else {
    for (const [ref, cx, cy] of node.c || [])
      captured(table.nodes[ref], table, x + cx, y + cy, out);
  }
  return out;
}

const countLayers = (node, table) =>
  1 + (node.c || []).reduce((a, [ref]) => a + countLayers(table.nodes[ref], table), 0);

/**
 * @param data {components: {name, match, variants: {props, node, cls}[]}[], nodes, svgs}, prepared
 *   by `nestComponents`
 * @param screen the screen builder ({nodes, svgs})
 * @returns {{match, unmatched}} `match` is the hook of `addScreen`
 */
export function createMatcher(data, screen) {
  const lib = library(data);
  const { nodes } = data;
  const byClass = new Map();
  for (const c of data.components)
    for (const cls of (c.match && c.match.classes) || []) byClass.set(cls, c);
  const unmatched = new Map();

  function componentOf(raw) {
    if (raw.kl && lib.byName.has(raw.kl)) return lib.byName.get(raw.kl);
    for (const cls of raw.cls || []) if (byClass.has(cls)) return byClass.get(cls);
    return null;
  }

  function report(component, reason, label) {
    const value = `${component.name} : ${reason}`;
    const entry = unmatched.get(value) || { count: 0, screens: new Set() };
    entry.count += 1;
    entry.screens.add(label);
    unmatched.set(value, entry);
  }

  function match(raw, plain, label) {
    const component = componentOf(raw);
    if (!component || !component.variants.length) return null;
    // A live region with nothing in it draws nothing.
    if (plain.t === 'F' && !painted(plain) && !(plain.c || []).length) return null;
    const diff = createDiff(lib.table, screen, lib);
    const slot = SLOTS.has(component.name);
    const layers = countLayers(plain, screen);
    const ranked = component.variants
      .filter((v) => !isSlot(v))
      .map((v) => ({ v, classes: classMismatch(v, raw) }))
      .sort((a, b) => a.classes - b.classes);
    let best = null;
    let reason = '';
    let closest = Infinity;
    // The refusal reported is that of the variant nearest in size to the element.
    const refuse = (value, from) => {
      const gap = Math.abs(countLayers(from.node, lib.table) - layers);
      if (gap < closest) [closest, reason] = [gap, value];
    };
    for (const { v, classes } of ranked) {
      if (best && classes > best.classes) break;
      const from = effective(nodes[v.node], lib.table);
      // The wrapper of a story hugs what it holds: only the held layer is compared.
      const result = diff(from.node, plain);
      if (result.fail) {
        refuse(result.fail, from);
        continue;
      }
      const hidden = result.ops.filter((o) => o.hide).length;
      if (slot && (hidden || result.ops.some((o) => o.swap))) {
        refuse('contenu libre', from);
        continue;
      }
      // More hidden than shown: the element is not that variant.
      if (hidden >= layers) {
        refuse('trop de calques à masquer', from);
        continue;
      }
      const cost = costOf(result.ops);
      if (!best || cost < best.cost) best = { v, from, ops: result.ops, cost, classes };
      if (!cost) break;
    }
    const container = !best && slot && component.variants.find(isSlot);
    if (container && plain.t === 'F' && plain.c) {
      // The container's own look goes on the instance, its content into the slot.
      const bare = (node) => {
        const look = { ...node, t: 'F', w: 0, h: 0 };
        delete look.c;
        delete look.l;
        delete look.n;
        return look;
      };
      const ops = diff(bare(nodes[container.node]), bare(plain)).ops || [];
      const out = { t: 'C', of: component.name, p: container.props, w: plain.w, h: plain.h };
      out.hg = [1, 1];
      out.slot = true;
      out.cap = captured(plain, screen);
      if (ops.length) out.o = ops;
      return out;
    }
    if (!best) {
      if (!LAYOUT.has(component.name)) report(component, slot ? 'contenu libre' : reason, label);
      return null;
    }
    const out = { t: 'C', of: component.name, p: best.v.props, w: plain.w, h: plain.h };
    const hug = [hugs(plain, 'w') ? 1 : 0, hugs(plain, 'h') ? 1 : 0];
    if (hug[0] || hug[1]) out.hg = hug;
    out.cap = captured(plain, screen);
    const ops = best.ops.map((o) => ({ ...o, p: best.from.path.concat(o.p) }));
    // A story's wrapper hugs what it holds. On a screen of another width, the held layer has to
    // follow the instance.
    const wrapper = nodes[best.v.node];
    const held = best.from.node;
    const wraps = best.ops.some((o) => !o.p.length && o.ml);
    const follows = held.t === 'T' ? wraps : held.t === 'F' && held.l;
    if (best.from.path.length && wrapper.l && follows && !hug[0] && Math.abs(held.w - plain.w) > 2)
      ops.push({ p: best.from.path, x: ['FILL', null] });
    // A root cannot hug children that fill it.
    if (out.hg && best.ops.some((o) => o.p.length === 1 && o.x && o.x[0] === 'FILL')) out.hg[0] = 0;
    if (ops.length) out.o = ops;
    return out;
  }

  return {
    match,
    unmatched: () =>
      [...unmatched]
        .map(([value, e]) => ({
          kind: 'screen-unmatched',
          value,
          count: e.count,
          components: [...e.screens].sort(),
        }))
        .sort((a, b) => a.value.localeCompare(b.value)),
  };
}
