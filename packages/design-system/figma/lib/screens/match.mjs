// Finds the design-system components inside a screen and turns them into instances of the
// component sets built from the same data. The mapping is derived from the captured variants: the
// root element of each one (its `data-kl` attribute, else the `kl-*` classes of its own source).

const TOLERANCE = 2;
/** Layout primitives: pure containers, kept as frames and not reported. */
export const LAYOUT = new Set(['Stack', 'Inline', 'Grid', 'Show', 'Container']);
/** Content slots: an instance only when a story draws exactly the same thing. */
const SLOTS = new Set(['Panel', 'PageLayout', 'SidebarLayout', 'Dialog']);
/** A bigger subtree is a composition of components rather than one variant of a component. */
export const MAX_LAYERS = 40;
export const MAX_SCREEN_VARIANTS = 60;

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

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const near = (a, b) => Math.abs((a || 0) - (b || 0)) <= TOLERANCE;

const PAINT = ['f', 's', 'sw', 'r', 'sh', 'shx', 'o', 'dash', 'clip'];
const TEXT = ['ff', 'fs', 'fw', 'lh', 'ls', 'f', 'al', 'up', 'deco', 'it', 'ml'];
const LAYOUT_KEYS = ['m', 'gap', 'pad', 'pa', 'ca', 'wrap', 'cg'];

/** Whether an auto layout takes that size from its content. */
function hugs(node, axis) {
  if (!node.l || !node.l.hug) return false;
  const primary = node.l.m === 'H' ? 'w' : 'h';
  return !!node.l.hug[axis === primary ? 0 : 1];
}

/**
 * The axes on which the size of an inner frame shows nothing: it paints nothing and no sibling is
 * placed after it. Its text then simply overflows or leaves room.
 */
function loose(parent, child, last) {
  const painted = PAINT.some((k) => k !== 'sw' && child[k] !== undefined) || child.t === 'I';
  if (painted || !parent.l) return { w: false, h: false };
  const main = parent.l.m === 'H' ? 'w' : 'h';
  const trailing = last && !parent.l.pa && !parent.l.wrap;
  const cross = !parent.l.ca;
  return { w: main === 'w' ? trailing : cross, h: main === 'h' ? trailing : cross };
}

/**
 * Whether `b` (screen) can be drawn by an instance of `a` (variant): same layers, paints and icons,
 * texts free. Fills `texts` with [path, characters] for the texts that differ.
 */
export function compatible(a, A, b, B, path = [], texts = []) {
  if (a.t !== b.t) return null;
  if (a.t === 'T') {
    if (TEXT.some((k) => !same(a[k], b[k]))) return null;
    if (a.s !== b.s) texts.push([path, b.s]);
    return texts;
  }
  if (a.t === 'S') return A.svgs[a.i] === B.svgs[b.i] && same(a.k, b.k) ? texts : null;
  if (PAINT.some((k) => !same(a[k], b[k]))) return null;
  if (a.t === 'I') return near(a.w, b.w) && near(a.h, b.h) ? texts : null;
  if (!a.l !== !b.l) return null;
  if (a.l && LAYOUT_KEYS.some((k) => !same(a.l[k], b.l[k]))) return null;
  const ak = a.c || [];
  const bk = b.c || [];
  if (ak.length !== bk.length) return null;
  for (let i = 0; i < ak.length; i++) {
    const [ra, xa, ya, abs] = ak[i];
    const [rb, xb, yb, abs2] = bk[i];
    const ca = A.nodes[ra];
    const cb = B.nodes[rb];
    if (!abs !== !abs2) return null;
    // Positions an instance cannot change: everything outside auto layout.
    if (!a.l || abs) {
      const centred = ca.t === 'T' && ca.al;
      if (!near(ya, yb) || (!centred && !near(xa, xb))) return null;
    }
    if (ca.t === 'F' || ca.t === 'I') {
      const free = abs || loose(a, ca, i === ak.length - 1);
      if (!hugs(ca, 'w') && !free.w && !near(ca.w, cb.w)) return null;
      if (!hugs(ca, 'h') && !free.h && !near(ca.h, cb.h)) return null;
    } else if (ca.t === 'T' && ca.ml && !near(ca.w, cb.w)) return null;
    if (!compatible(ca, A, cb, B, path.concat(i), texts)) return null;
  }
  return texts;
}

const countLayers = (node, table) =>
  1 + (node.c || []).reduce((a, [ref]) => a + countLayers(table.nodes[ref], table), 0);

/** A variant drawn in a `story` wrapper around a single box or icon: compare with what it holds. */
function effective(node, table) {
  if (node.n === 'story' && node.c && node.c.length === 1) {
    const [ref, x, y] = node.c[0];
    if (near(x, 0) && near(y, 0)) return { node: table.nodes[ref], path: [0] };
  }
  return { node, path: [] };
}

/**
 * @param components {name, match: {classes}, variants: {props, node, cls}[]}[] and their node table
 * @param screen the screen builder ({nodes, svgs, intern}) that the screen variants are added to
 * @returns {{match, variants, unmatched}} `match` is the hook of `addScreen`
 */
export function createMatcher({ components, nodes, svgs }, screen) {
  const table = { nodes, svgs };
  const byName = new Map(components.map((c) => [c.name, c]));
  const byClass = new Map();
  for (const c of components)
    for (const cls of (c.match && c.match.classes) || []) byClass.set(cls, c);
  const variants = {};
  const unmatched = new Map();

  function componentOf(raw) {
    if (raw.kl && byName.has(raw.kl)) return byName.get(raw.kl);
    for (const cls of raw.cls || []) if (byClass.has(cls)) return byClass.get(cls);
    return null;
  }

  const instance = (component, props, node, path, texts) => {
    const out = { t: 'C', of: component.name, p: props, w: node.w, h: node.h };
    if (texts.length) out.o = texts.map(([p, s]) => [path.concat(p), s]);
    return out;
  };

  function report(component, reason, label) {
    const value = `${component.name} : ${reason}`;
    const entry = unmatched.get(value) || { count: 0, screens: new Set() };
    entry.count += 1;
    entry.screens.add(label);
    unmatched.set(value, entry);
  }

  /** The real variant that looks the most like the element, to name a screen variant after it. */
  function nearest(component, raw) {
    const cls = new Set(raw.cls || []);
    const score = (v) => {
      const own = v.cls || [];
      const common = own.filter((c) => cls.has(c)).length;
      return common * 2 - (own.length - common) - (cls.size - common);
    };
    return component.variants.reduce((best, v) => (score(v) > score(best) ? v : best));
  }

  function match(raw, plain, label) {
    const component = componentOf(raw);
    if (!component || !component.variants.length) return null;
    for (const v of component.variants) {
      const target = effective(nodes[v.node], table);
      const texts = compatible(target.node, table, plain, screen);
      if (texts) return instance(component, v.props, plain, target.path, texts);
    }
    const added = variants[component.name] || [];
    for (const v of added) {
      const texts = compatible(screen.nodes[v.node], screen, plain, screen);
      if (texts) return instance(component, v.props, plain, [], texts);
    }
    if (LAYOUT.has(component.name)) return null;
    if (SLOTS.has(component.name)) return (report(component, 'contenu libre', label), null);
    if (countLayers(plain, screen) > MAX_LAYERS)
      return (report(component, 'composition trop grande', label), null);
    if (added.length >= MAX_SCREEN_VARIANTS)
      return (report(component, 'trop de variantes d’écran', label), null);
    const props = { ...nearest(component, raw).props, story: `Écran ${added.length + 1}` };
    if (raw.disabled && 'disabled' in props) props.disabled = 'true';
    added.push({ props, node: screen.intern(plain) });
    variants[component.name] = added;
    return instance(component, props, plain, [], []);
  }

  return {
    match,
    variants,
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
