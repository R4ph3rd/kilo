// Screens data: converted frames with instances, prototype links, and the split into chunks.
import { createBuilder, prune } from '../model.mjs';
import { createMatcher, markFill } from './match.mjs';
import { transitionsOf } from './plan.mjs';

/** Above this size the screens go to separate chunk files. */
export const SPLIT_AT = 15_000_000;
export const CHUNK_SIZE = 8_000_000;

export const emptyScreens = () => ({
  index: [],
  chunks: [],
  ecarts: [],
});

const overlapOf = (node, x, y, box) => {
  const w = Math.max(0, Math.min(x + node.w, box.x + box.w) - Math.max(x, box.x));
  const h = Math.max(0, Math.min(y + node.h, box.y + box.h) - Math.max(y, box.y));
  return (w * h) / (node.w * node.h + box.w * box.h - w * h);
};

/** The slot of a container holds the content, one level down. */
const childrenOf = (node) => (node.slot === undefined ? node.c || [] : [[node.slot, 0, 0]]);

/** Below this share of common area, the layer is not what was clicked: it gets its own zone. */
const FITS = 0.6;

export function fits(nodes, root, path, box) {
  let node = nodes[root];
  let x = 0;
  let y = 0;
  for (const i of path) {
    const [ref, cx, cy] = childrenOf(node)[i];
    node = nodes[ref];
    x += cx;
    y += cy;
  }
  return path.length > 0 && overlapOf(node, x, y, box) >= FITS;
}

/** Path (child positions) of the layer that best covers the clicked box; [] is the frame itself. */
export function layerAt(nodes, root, box) {
  let best = { score: 0.1, path: [] };
  const visit = (index, x, y, path) => {
    const node = nodes[index];
    if (path.length) {
      const score = overlapOf(node, x, y, box);
      if (score > best.score + 0.001) best = { score, path };
    }
    childrenOf(node).forEach(([ref, cx, cy], i) => visit(ref, x + cx, y + cy, path.concat(i)));
  };
  visit(root, 0, 0, []);
  return best.path;
}

/** Keeps in a table only what the given pages draw. */
function pack(pages, nodes, svgs) {
  const copy = JSON.parse(JSON.stringify(pages));
  const frames = copy.flatMap((p) => p.sections.flatMap((s) => s.frames));
  // Dark and light frames share a node: `prune` renumbers each holder once.
  const pruned = prune([{ variants: frames }], nodes, svgs);
  return { pages: copy, nodes: pruned.nodes, svgs: pruned.svgs };
}

/** One chunk when everything is small enough, else groups of whole pages (flows). */
export function splitPages(
  pages,
  nodes,
  svgs,
  { splitAt = SPLIT_AT, chunkSize = CHUNK_SIZE } = {},
) {
  if (!pages.length) return [];
  const all = pack(pages, nodes, svgs);
  if (JSON.stringify(all).length <= splitAt) return [all];
  const chunks = [];
  let group = [];
  let size = 0;
  for (const page of pages) {
    const own = JSON.stringify(pack([page], nodes, svgs)).length;
    if (group.length && size + own > chunkSize) {
      chunks.push(pack(group, nodes, svgs));
      group = [];
      size = 0;
    }
    group.push(page);
    size += own;
  }
  chunks.push(pack(group, nodes, svgs));
  return chunks;
}

/**
 * @param plan    planScreens()
 * @param shots   captureScreens().shots
 * @param library {components, nodes, svgs}: the component data instances are matched against
 * @param matcher token matcher
 */
export function buildScreens(plan, shots, library, matcher, split) {
  const builder = createBuilder(matcher);
  const instances = createMatcher(library, builder);
  const roots = new Map();
  const linkEcarts = [];
  for (const run of plan.runs) {
    const shot = shots.get(run.id);
    if (!shot) continue;
    roots.set(
      run.id,
      builder.addScreen(shot.light, shot.dark, run.frames[0].name, instances.match),
    );
  }
  const keys = new Map();
  for (const run of plan.runs)
    if (roots.has(run.id)) for (const f of run.frames) keys.set(f.key, run.id);
  // A dialog opened from another state of the same dialog would take BACK into it.
  const overlaid = (step) =>
    plan.runs.some((r) => r.id.startsWith(`${step}/`) && (shots.get(r.id) || {}).overlay);
  const byHistory = (link, shot) =>
    link.openers.length > 0 && !(shot.overlay && link.openers.some(overlaid));
  const links = new Map();
  const places = new Set();
  for (const link of plan.links) {
    if (!keys.has(link.from) || !keys.has(link.to)) continue;
    const run = plan.runs.find((r) => r.id === link.run);
    const shot = shots.get(link.run);
    const next = transitionsOf(run.step)[link.index];
    const click = (shot.clicks || [])[link.index];
    if (next.click && !click)
      linkEcarts.push({
        kind: 'screen-link',
        value: `élément cliqué introuvable : ${next.click}`,
        count: 1,
        components: [run.frames[0].name],
      });
    const path = click ? layerAt(builder.nodes, roots.get(link.run), click) : [];
    const made = { to: link.to, path };
    if (click) {
      // `box` is where the plugin draws a hotspot when `zone` is set or the layer is taken.
      made.box = [click.x, click.y, click.w, click.h].map((v) => Math.round(v * 100) / 100);
      if (!fits(builder.nodes, roots.get(link.run), path, click)) made.zone = true;
    }
    // Two transitions on one element, or two without a click: Figma keeps one per place.
    const place = `${link.from} ${made.box ? made.box.join(',') : 'écran'}`;
    if (places.has(place))
      linkEcarts.push({
        kind: 'screen-link',
        value: `plusieurs transitions au même endroit : ${next.click || 'sans clic'}`,
        count: 1,
        components: [run.frames[0].name],
      });
    places.add(place);
    // A dialog or drawer that opens over the screen is an overlay. Closing goes to the listed
    // screen, or BACK when it depends on where the user came from.
    const opens = !!(shots.get(link.dest) || {}).overlay;
    const closing = link.back || (shot.overlay && !opens && link.reverse);
    if (closing && byHistory(link, shot)) made.back = true;
    else if (opens && !shot.overlay) made.overlay = true;
    if (!links.has(link.from)) links.set(link.from, []);
    links.get(link.from).push(made);
  }
  // The flows keep their numbers; the file lists them journey by journey.
  const pages = plan.pages
    .slice()
    .sort((a, b) => a.journeyAt - b.journeyAt)
    .map((page) => ({
      ...page,
      sections: page.sections
        .map((section) => ({
          title: section.title,
          frames: section.frames
            .filter((f) => keys.has(f.key))
            .map((f) => {
              const node = roots.get(keys.get(f.key));
              const frame = { ...f, node };
              if (links.has(f.key)) {
                // `link` is the scenario's first transition, `more` the others.
                const [first, ...more] = links.get(f.key);
                frame.link = first;
                if (more.length) frame.more = more;
              }
              return frame;
            }),
        }))
        .filter((s) => s.frames.length),
    }))
    .filter((p) => p.sections.length);

  markFill(builder.nodes);
  const unique = new Map();
  for (const e of [...instances.unmatched(), ...linkEcarts, ...builder.ecarts()]) {
    const key = `${e.kind}|${e.value}`;
    const known = unique.get(key);
    if (!known) unique.set(key, { ...e });
    else {
      known.count += e.count;
      known.components = [...new Set(known.components.concat(e.components))].sort();
    }
  }
  return {
    index: pages.map((p) => ({
      key: p.key,
      title: p.title,
      app: p.app,
      flow: p.flow,
      journey: p.journey,
      ...p.coverage,
      frames: p.sections.reduce((a, s) => a + s.frames.length, 0),
    })),
    chunks: splitPages(pages, builder.nodes, builder.svgs, split),
    ecarts: [...unique.values()],
  };
}
