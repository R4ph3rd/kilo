// The part of kilo-ds.json that is the same on every machine (K-PLT-156).
//
// Measured geometry changes with the browser build and the system fonts, and so does everything the
// generator derives from it: sizes, positions, auto layout, hug, size and spacing bindings, line
// counts, wrappers collapsed or kept, and the écart counts. None of that is here. What remains comes
// from the sources: tokens, styles, pages, components, variant properties and, per variant, the
// texts, icons and painted layers with their token bindings, in document order.
//
// Of the screens (data.screens): the pages with their journey, sections and frames in order, with
// their titles, keys, names and place (column, row, viewport, theme: what picks the flow starting
// points), every transition (`link` and `more`: target and action) and the flow index. Not what is
// drawn in a frame, the layer a link sits on, nor the screen écarts: they follow the measured sizes.
// The fingerprint of the sources covers them.

const TEXT = ['t', 's', 'ff', 'fs', 'fw', 'lh', 'ls', 'ts', 'tb', 'it', 'f', 'al', 'up', 'deco'];
const BOX = ['t', 'n', 'f', 's', 'sw', 'dash', 'r', 'sh', 'shx', 'o'];

const pick = (node, keys) =>
  Object.fromEntries(keys.filter((k) => node[k] !== undefined).map((k) => [k, node[k]]));

/** A box that paints nothing may or may not survive the generator's collapsing: it is left out. */
const painted = (n) =>
  n.f || (n.s && !n.s.x) || n.sh || n.shx || n.r || n.o !== undefined || n.t === 'I';

function layers(data, index, out = []) {
  const node = data.nodes[index];
  if (node.t === 'T') out.push(pick(node, TEXT));
  else if (node.t === 'S') {
    // The outer width and height are measured.
    const svg = data.svgs[node.i].replace(/^<svg[^>]*>/, (tag) =>
      tag.replace(/ (width|height)="[^"]*"/g, ''),
    );
    out.push({ t: 'S', svg, k: node.k });
  } else if (painted(node)) {
    const box = pick(node, BOX);
    if (box.s?.x) {
      delete box.s;
      delete box.sw;
    }
    out.push(box);
  }
  for (const [child] of node.c ?? []) layers(data, child, out);
  return out;
}

/** The transitions of a frame in order, without `path`, the measured layer they sit on. */
const transitions = ({ link, more = [] }) =>
  (link ? [link, ...more] : more).map((l) => pick(l, ['to', 'back', 'overlay']));

const FRAME = ['key', 'name', 'col', 'row', 'viewport', 'theme'];

/** The flows in the order the plugin gives them their starting points. */
const screenIndex = (index = []) =>
  index.map((flow) =>
    pick(flow, ['key', 'title', 'app', 'flow', 'journey', 'steps', 'states', 'links']),
  );

/** The Figma structure of the screens, in the order of the chunks. */
const screenPages = (chunks) =>
  chunks
    .flatMap((chunk) => chunk.pages)
    .map(({ key, title, app, flow, journey, sections }) => ({
      key,
      title,
      app,
      flow,
      journey,
      sections: sections.map((section) => ({
        title: section.title,
        frames: section.frames.map((frame) => ({
          ...pick(frame, FRAME),
          links: transitions(frame),
        })),
      })),
    }));

/** `chunks` are the screens' chunks when they are shipped as files instead of being in the data. */
export function figmaDigest(data, chunks = data.screens?.chunks ?? []) {
  const { name, version, storybook } = data.meta;
  return {
    meta: { name, version, storybook },
    tokens: data.tokens,
    pages: data.pages,
    skipped: data.skipped,
    components: data.components.map(({ variants, ...component }) => ({
      ...component,
      variants: variants.map((v) => ({ props: v.props, layers: layers(data, v.node) })),
    })),
    screens: screenPages(chunks),
    screenIndex: screenIndex(data.screens?.index),
  };
}

/** Names of what differs between two digests: sections, components, screen pages, flow index. */
export function digestDifferences(a, b) {
  const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
  const out = ['meta', 'tokens', 'pages', 'skipped'].filter((k) => !same(a[k], b[k]));
  const byName = (d) => new Map(d.components.map((c) => [c.name, c]));
  const [x, y] = [byName(a), byName(b)];
  for (const name of new Set([...x.keys(), ...y.keys()])) {
    if (!same(x.get(name), y.get(name))) out.push(`component ${name}`);
  }
  const byKey = (d) => new Map(d.screens.map((p) => [p.key, p]));
  const [u, v] = [byKey(a), byKey(b)];
  const before = out.length;
  for (const key of new Set([...u.keys(), ...v.keys()])) {
    if (!same(u.get(key), v.get(key))) out.push(`screen page ${(u.get(key) || v.get(key)).title}`);
  }
  if (out.length === before && !same([...u.keys()], [...v.keys()])) out.push('screen page order');
  if (!same(a.screenIndex, b.screenIndex)) out.push('screen flow index');
  return out;
}
