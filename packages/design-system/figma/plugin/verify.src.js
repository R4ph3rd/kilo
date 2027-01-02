/* global figma, DATA, state, log, tick, loadChunks, variantName, ownPages */
// « Vérifier » : reads back what Figma really laid out (absoluteBoundingBox) and compares it with
// the boxes Chromium drew, which the data carries. Same rules as code.src.js: ES2019 at most.

/** A box further than this from the capture, in pixels, is reported. */
const OFF = 1;
/** A screen with a box further than this is visibly wrong. */
const FAR = 64;
const WORST = (DATA.meta && DATA.meta.worst) || 100;

const round = (v) => Math.round(v * 100) / 100;

function relative(node, origin) {
  const box = node.absoluteBoundingBox;
  if (!box) return null;
  return { x: box.x - origin.x, y: box.y - origin.y, w: box.width, h: box.height };
}

function newGroup() {
  return { nodes: 0, off: 0, overlaps: 0, overflow: 0, wrap: 0, missing: 0 };
}

function note(ctx, where, kind, offset, expected, got) {
  if (kind === 'box' && offset > ctx.peak) ctx.peak = offset;
  ctx.worst.push({
    where: where,
    kind: kind,
    offset: round(offset),
    expected: expected,
    got: got,
  });
  // Kept short while walking a file of tens of thousands of layers.
  if (ctx.worst.length > 4 * WORST) {
    ctx.worst.sort((a, b) => b.offset - a.offset);
    ctx.worst.length = WORST;
  }
}

const boxOf = (b) => [round(b.x), round(b.y), round(b.w), round(b.h)];

/** Largest difference between two boxes. Text is compared where its glyphs are, by alignment. */
function distance(node, got, want, slack) {
  const dy = Math.max(Math.abs(got.y - want.y), Math.abs(got.h - want.h));
  if (node.type === 'TEXT') {
    const align = node.textAlignHorizontal;
    if (align === 'CENTER') return Math.max(dy, Math.abs(got.x + got.w / 2 - want.x - want.w / 2));
    if (align === 'RIGHT') return Math.max(dy, Math.abs(got.x + got.w - want.x - want.w));
    // A left-aligned line sized to its glyphs may be narrower than the block that held it in the
    // browser: the glyphs are in the same place.
    // Below half the block, it is more likely a cut string or another font.
    const hugging =
      node.textAutoResize === 'WIDTH_AND_HEIGHT' && got.w < want.w && got.w >= want.w / 2;
    const dw = hugging ? 0 : Math.max(0, Math.abs(got.w - want.w) - slack);
    return Math.max(dy, Math.abs(got.x - want.x), dw);
  }
  return Math.max(dy, Math.abs(got.x - want.x), Math.abs(got.w - want.w));
}

function compareBox(ctx, node, got, want, where, slack) {
  ctx.group.nodes += 1;
  const offset = distance(node, got, want, slack);
  if (offset <= OFF) return;
  ctx.group.off += 1;
  note(ctx, where, 'box', offset, boxOf(want), boxOf(got));
}

const intersect = (a, b) => {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return Math.min(w, h);
};

const outside = (box, w, h) => Math.max(-box.x, -box.y, box.x + box.w - w, box.y + box.h - h, 0);

const rows = (boxes) => {
  const tops = [];
  for (const b of boxes) if (!tops.some((t) => Math.abs(t - b.y) <= 2)) tops.push(b.y);
  return tops.length;
};

/** The texts and glyphs under a node, with their boxes from `origin`. */
function leaves(node, origin, out) {
  for (const child of node.children || []) {
    if (child.visible === false) continue;
    if (child.type === 'TEXT')
      out.push({ node: child, key: child.characters, box: relative(child, origin) });
    else if (child.name === 'icon' && child.type === 'FRAME')
      out.push({ node: child, key: null, box: relative(child, origin) });
    else leaves(child, origin, out);
  }
  return out;
}

/** An instance is compared by what it shows: each captured text and glyph against the built one. */
function compareLeaves(ctx, node, item, where) {
  const origin = node.absoluteBoundingBox;
  if (!origin || !item.cap) return;
  const built = leaves(node, origin, []);
  const used = [];
  for (const leaf of item.cap) {
    const want = { x: leaf[0], y: leaf[1], w: leaf[2], h: leaf[3] };
    let best = null;
    let gap = Infinity;
    for (const found of built) {
      if (found.key !== leaf[4] || used.indexOf(found) >= 0 || !found.box) continue;
      const d = distance(found.node, found.box, want, 0);
      if (d < gap) {
        best = found;
        gap = d;
      }
    }
    const name = where + ' > ' + (leaf[4] === null ? 'icône' : '« ' + leaf[4].slice(0, 30) + ' »');
    if (!best) {
      ctx.group.nodes += 1;
      ctx.group.missing += 1;
      note(ctx, name, 'missing', Math.max(want.w, want.h), boxOf(want), null);
      continue;
    }
    used.push(best);
    // What already sticks out in the capture (a clipped watermark) may do so on the instance.
    if (outside(want, item.w, item.h) > OFF) best.sticks = true;
    compareBox(ctx, best.node, best.box, want, name, 0);
  }
  const box = relative(node, origin);
  for (const found of built) {
    const spill = found.box && !found.sticks ? outside(found.box, box.w, box.h) : 0;
    if (spill > OFF) {
      ctx.group.overflow += 1;
      note(ctx, where, 'overflow', spill, boxOf(box), boxOf(found.box));
    }
  }
}

// Positions count from `from`: the container instance, for the content it holds inside its border.
function compareChildren(ctx, node, data, table, where, from) {
  const origin = (from || node).absoluteBoundingBox;
  if (!origin || !data.c || !node.children) return;
  const pairs = [];
  data.c.forEach((ref, i) => {
    const item = table.nodes[ref[0]];
    const child = node.children[i];
    if (!child || item.hidden || child.visible === false) return;
    const got = relative(child, origin);
    if (!got) return;
    const want = { x: ref[1], y: ref[2], w: item.w, h: item.h };
    const name = where + ' > ' + i + ' ' + child.name.slice(0, 40);
    // A wrapped text is widened by half a pixel on purpose (font metrics).
    compareBox(ctx, child, got, want, name, item.ml ? 0.5 : 0);
    const spill = outside(got, origin.width, origin.height);
    if (spill > OFF + (item.ml ? 1 : 0) && outside(want, data.w, data.h) <= OFF) {
      ctx.group.overflow += 1;
      note(ctx, name, 'overflow', spill, boxOf(want), boxOf(got));
    }
    pairs.push({ got: got, want: want, name: name });
    // What a screen puts in a container is built from its layers: they are compared one by one.
    // The variant of an instance is not: its texts and glyphs are.
    const held = item.t === 'C' && item.slot !== undefined && child.children[0];
    if (held) compareChildren(ctx, held, table.nodes[item.slot], table, name, child);
    else if (item.t === 'C' || item.slot !== undefined) compareLeaves(ctx, child, item, name);
    else if (item.t === 'F' && child.type !== 'INSTANCE')
      compareChildren(ctx, child, item, table, name);
  });
  for (let i = 0; i < pairs.length; i++) {
    for (let j = i + 1; j < pairs.length; j++) {
      const over = intersect(pairs[i].got, pairs[j].got);
      if (over > OFF && intersect(pairs[i].want, pairs[j].want) <= OFF) {
        ctx.group.overlaps += 1;
        note(ctx, pairs[j].name, 'overlap', over, boxOf(pairs[j].want), boxOf(pairs[j].got));
      }
    }
  }
  if (data.l && data.l.wrap) {
    const got = rows(pairs.map((p) => p.got));
    const want = rows(pairs.map((p) => p.want));
    if (got !== want) {
      ctx.group.wrap += 1;
      note(ctx, where, 'wrap', Math.abs(got - want) * 100, { rows: want }, { rows: got });
    }
  }
}

/** A component variant or a screen frame: its own size, then everything in it. */
function compareRoot(ctx, node, data, table, where) {
  const box = node.absoluteBoundingBox;
  if (!box) return;
  ctx.group.nodes += 1;
  const offset = Math.max(Math.abs(box.width - data.w), Math.abs(box.height - data.h));
  if (offset > OFF) {
    ctx.group.off += 1;
    note(ctx, where, 'box', offset, [0, 0, data.w, data.h], [0, 0, box.width, box.height]);
  }
  if (data.t === 'F') compareChildren(ctx, node, data, table, where);
}

const sum = (groups) =>
  Object.keys(groups).reduce((a, key) => {
    for (const k of Object.keys(a)) a[k] += groups[key][k];
    return a;
  }, newGroup());

/** Measures everything this plugin built in the file. */
async function measureFile() {
  const ctx = { worst: [], group: null, peak: 0 };
  const perScreen = { total: 0, off: 0, far: 0 };
  const components = {};
  const screens = {};
  const frames = {};
  for (const chunk of state.chunks) {
    for (const page of chunk.pages) {
      for (const section of page.sections) {
        for (const spec of section.frames)
          frames[spec.key] = { spec: spec, chunk: chunk, page: page };
      }
    }
  }
  const specs = {};
  for (const component of DATA.components) specs[component.name] = component;
  for (const page of ownPages()) {
    await page.loadAsync();
    for (const set of page.findAll((n) => n.type === 'COMPONENT_SET')) {
      const component = specs[set.getPluginData('component')];
      if (!component) continue;
      const variants = {};
      for (const v of component.variants) variants[variantName(component, v)] = v;
      ctx.group = components[component.name] || (components[component.name] = newGroup());
      for (const node of set.children) {
        const variant = variants[node.name];
        if (!variant) continue;
        const where = component.name + ' [' + node.name + ']';
        compareRoot(ctx, node, DATA.nodes[variant.node], DATA, where);
      }
      await tick();
    }
    for (const node of page.findAll((n) => n.type === 'FRAME' && !!n.getPluginData('frame'))) {
      const found = frames[node.getPluginData('frame')];
      if (!found) continue;
      const key = found.page.key;
      ctx.group = screens[key] || (screens[key] = newGroup());
      ctx.peak = 0;
      compareRoot(ctx, node, found.chunk.nodes[found.spec.node], found.chunk, node.name);
      perScreen.total += 1;
      if (ctx.peak > OFF) perScreen.off += 1;
      if (ctx.peak > FAR) perScreen.far += 1;
      await tick();
    }
  }
  ctx.worst.sort((a, b) => b.offset - a.offset);
  return {
    format: 'kilo-figma-fidelity',
    version: DATA.meta.version,
    date: DATA.meta.date,
    sources: DATA.meta.sources,
    threshold: OFF,
    totals: { components: sum(components), screens: sum(screens) },
    perScreen: perScreen,
    components: components,
    screens: screens,
    worst: ctx.worst.slice(0, WORST),
  };
}

const share = (t) => (t.nodes ? round((100 * t.off) / t.nodes) : 0);

function summaryLine(title, t) {
  return (
    title +
    ' : ' +
    t.off +
    ' boîtes sur ' +
    t.nodes +
    ' à plus de ' +
    OFF +
    ' px (' +
    share(t) +
    ' %), ' +
    t.overlaps +
    ' chevauchements, ' +
    t.overflow +
    ' débordements, ' +
    t.wrap +
    ' retours à la ligne faux, ' +
    t.missing +
    ' absents'
  );
}

const screenLine = (p) =>
  'Écrans avec une boîte à plus de ' +
  OFF +
  ' px : ' +
  p.off +
  ' sur ' +
  p.total +
  ', dont ' +
  p.far +
  ' à plus de ' +
  FAR +
  ' px';

async function verify(load) {
  if (load) state.chunks = await loadChunks();
  const report = await measureFile();
  log('Vérification de la mise en page :');
  log(summaryLine('Composants', report.totals.components));
  log(summaryLine('Écrans', report.totals.screens));
  log(screenLine(report.perScreen));
  figma.ui.postMessage({
    type: 'report',
    name: 'kilo-figma-fidelity-' + DATA.meta.version + '.json',
    json: JSON.stringify(report, null, 2),
  });
  return report;
}

// Called by code.src.js, which is shipped in the same file.
void verify;
