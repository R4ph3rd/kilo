/* global figma, __html__, __uiFiles__, DATA, setTimeout, verify, summaryLine, screenLine */
// Kilo design system builder. `DATA` is prepended by figma/generate.mjs.
// ES2019 at most (optional catch binding): the plugin sandbox is not guaranteed to parse optional
// chaining, nullish coalescing or object spread.

const MARK = 'kilo';
const WEIGHTS = {
  100: 'Thin',
  200: 'ExtraLight',
  300: 'Light',
  400: 'Regular',
  500: 'Medium',
  600: 'SemiBold',
  700: 'Bold',
  800: 'ExtraBold',
  900: 'Black',
};
const FALLBACK_FONT = { family: 'Inter', style: 'Regular' };

const SC = DATA.screens;

const state = {
  variables: {}, // "Collection/token" -> variable
  collections: {}, // name -> collection
  textStyles: {}, // style name -> style
  effectStyles: {}, // token -> style
  fonts: [],
  loaded: {},
  fallbacks: {},
  storybook: '', // "https://domain" once given in the plugin window, else links stay relative
  logs: [], // replayed when the window is shown again after a screen chunk
  chunks: [],
  sets: {}, // component name -> variant name -> component
  refused: {}, // override -> how many times Figma refused it
  slot: null, // the empty component a container's slot holds in the library
  locals: null, // the contents built for the flow in progress: {byNode, list, frame}
};

const log = (text) => {
  state.logs.push(text);
  figma.ui.postMessage({ type: 'log', text: text });
};
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const norm = (s) => String(s).replace(/[\s-]/g, '').toLowerCase();

// ---- Fonts --------------------------------------------------------------------------------

function pickFont(family, weight, italic) {
  const rounded = Math.min(900, Math.max(100, Math.round(weight / 100) * 100));
  const name = WEIGHTS[rounded];
  const face = !italic ? name : name === 'Regular' ? 'Italic' : name + ' Italic';
  const wanted = family === 'Bricolage Grotesque' ? ['SemiCondensed ' + face, face] : [face];
  const styles = state.fonts.filter((f) => f.fontName.family === family);
  for (const w of wanted) {
    const hit = styles.find((f) => norm(f.fontName.style) === norm(w));
    if (hit) return hit.fontName;
  }
  state.fallbacks[family + ' ' + face] = true;
  if (italic) return pickFont(family, weight, false);
  const regular = styles.find((f) => norm(f.fontName.style) === 'regular');
  return regular ? regular.fontName : FALLBACK_FONT;
}

async function font(family, weight, italic) {
  const chosen = pickFont(family, weight, italic);
  const key = chosen.family + '/' + chosen.style;
  if (!state.loaded[key]) {
    await figma.loadFontAsync(chosen);
    state.loaded[key] = true;
  }
  return chosen;
}

// ---- Variables and styles -----------------------------------------------------------------

async function findOrCreateCollection(name) {
  const all = await figma.variables.getLocalVariableCollectionsAsync();
  return all.find((c) => c.name === name) || figma.variables.createVariableCollection(name);
}

async function fillCollection(spec, existing, modeNames) {
  const collection = await findOrCreateCollection(spec.name);
  collection.renameMode(collection.modes[0].modeId, modeNames[0]);
  const modeIds = [collection.modes[0].modeId];
  for (let i = 1; i < modeNames.length; i++) {
    const found = collection.modes.find((m) => m.name === modeNames[i]);
    if (found) modeIds.push(found.modeId);
    else {
      try {
        modeIds.push(collection.addMode(modeNames[i]));
      } catch {
        // Figma Starter allows a single mode per collection.
        modeIds.push(null);
      }
    }
  }
  state.collections[spec.name] = collection;
  for (const v of spec.variables) {
    let variable = existing.find(
      (x) => x.variableCollectionId === collection.id && x.name === v.name,
    );
    if (!variable) variable = figma.variables.createVariable(v.name, collection, v.type);
    variable.description = v.description;
    modeIds.forEach((modeId, i) => {
      if (modeId === null) return;
      const value = v.values[spec.modes.indexOf(modeNames[i])];
      variable.setValueForMode(
        modeId,
        toVariableValue(v.type, value === undefined ? v.values[0] : value),
      );
    });
    state.variables[spec.name + '/' + v.name] = variable;
  }
  return modeIds;
}

function toVariableValue(type, value) {
  if (type !== 'COLOR') return value;
  return { r: value[0], g: value[1], b: value[2], a: value[3] };
}

async function buildVariables() {
  const existing = await figma.variables.getLocalVariablesAsync();
  for (const spec of DATA.tokens.collections) {
    const modeIds = await fillCollection(spec, existing, spec.modes);
    if (modeIds.indexOf(null) >= 0) {
      log(
        'Votre offre Figma ne permet qu’un mode : collection « ' +
          spec.name +
          ' (Sombre) » séparée.',
      );
      const dark = {
        name: spec.name + ' (Sombre)',
        modes: ['Sombre'],
        variables: spec.variables.map((v) => ({
          name: v.name,
          type: v.type,
          values: [v.values[1]],
          description: v.description,
        })),
      };
      await fillCollection(dark, existing, dark.modes);
    }
    log('Variables : ' + spec.name + ' (' + spec.variables.length + ')');
  }
}

function numberVariable(token) {
  const prefix = {
    space: ['Espacements', 'espacement'],
    radius: ['Rayons', 'rayon'],
    size: [
      token.indexOf('size-touch') === 0 ? 'Cibles tactiles' : 'Tailles',
      token.indexOf('size-touch') === 0 ? 'cible' : 'taille',
    ],
  }[token.split('-')[0]];
  return state.variables[prefix[0] + '/' + prefix[1] + '/' + token];
}

const colorVariable = (token) => state.variables['Couleurs/couleur/' + token];

function tokenValue(token) {
  for (const collection of DATA.tokens.collections) {
    const hit = collection.variables.find((v) => v.token === token);
    if (hit) return hit.values[0];
  }
  return 0;
}

function solid(paint) {
  let rgba = paint.c;
  if (paint.v) rgba = tokenValue(paint.v);
  const base = {
    type: 'SOLID',
    color: { r: rgba[0], g: rgba[1], b: rgba[2] },
    opacity: rgba[3] === undefined ? 1 : rgba[3],
  };
  if (!paint.v) return base;
  return figma.variables.setBoundVariableForPaint(base, 'color', colorVariable(paint.v));
}

const byName = (list, name) => list.find((s) => s.name === name);

function effectsOf(shadows) {
  return shadows.map((s) => ({
    type: s.inset ? 'INNER_SHADOW' : 'DROP_SHADOW',
    color: { r: s.color[0], g: s.color[1], b: s.color[2], a: s.color[3] },
    offset: { x: s.x, y: s.y },
    radius: s.blur,
    spread: s.spread,
    visible: true,
    blendMode: 'NORMAL',
  }));
}

async function buildStyles() {
  const texts = await figma.getLocalTextStylesAsync();
  for (const spec of DATA.tokens.textStyles) {
    const style = byName(texts, spec.name) || figma.createTextStyle();
    style.name = spec.name;
    style.description = spec.description;
    style.fontName = await font(spec.family, spec.weight);
    style.fontSize = spec.size;
    style.lineHeight = { unit: 'PIXELS', value: spec.lineHeight };
    style.letterSpacing = { unit: 'PERCENT', value: spec.letterSpacing };
    state.textStyles[spec.name] = style;
  }
  const paints = await figma.getLocalPaintStylesAsync();
  const colours = DATA.tokens.collections.find((c) => c.name === 'Couleurs');
  for (const v of colours.variables) {
    const style = byName(paints, v.name) || figma.createPaintStyle();
    style.name = v.name;
    style.description = v.description;
    style.paints = [solid({ v: v.token })];
  }
  const effects = await figma.getLocalEffectStylesAsync();
  for (const spec of DATA.tokens.effectStyles) {
    const style = byName(effects, spec.name) || figma.createEffectStyle();
    style.name = spec.name;
    style.description = spec.description;
    style.effects = effectsOf(spec.shadows);
    state.effectStyles[spec.token] = style;
  }
  const grids = await figma.getLocalGridStylesAsync();
  for (const spec of DATA.tokens.gridStyles) {
    const style = byName(grids, spec.name) || figma.createGridStyle();
    style.name = spec.name;
    style.description = spec.description;
    style.layoutGrids = [
      {
        pattern: 'COLUMNS',
        alignment: 'MIN',
        gutterSize: 0,
        count: 1,
        sectionSize: spec.width,
        offset: 0,
      },
    ];
  }
  log('Styles créés.');
}

// ---- Layers -------------------------------------------------------------------------------

const size = (v) => Math.max(0.01, v);
const RADII = ['topLeftRadius', 'topRightRadius', 'bottomRightRadius', 'bottomLeftRadius'];
const PADS = ['paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft'];

async function decorate(node, data) {
  node.fills = data.f ? [solid(data.f)] : [];
  if (data.s) {
    node.strokes = [solid(data.s)];
    node.strokeAlign = 'INSIDE';
    if (Array.isArray(data.sw)) {
      node.strokeTopWeight = data.sw[0];
      node.strokeRightWeight = data.sw[1];
      node.strokeBottomWeight = data.sw[2];
      node.strokeLeftWeight = data.sw[3];
    } else node.strokeWeight = data.sw;
    if (data.dash) node.dashPattern = [4, 4];
  }
  if (data.r) {
    data.r.forEach((r, i) => {
      const token = typeof r === 'string';
      node[RADII[i]] = token ? tokenValue(r) : r;
      if (token) node.setBoundVariable(RADII[i], numberVariable(r));
    });
  }
  if (data.sh) await node.setEffectStyleIdAsync(state.effectStyles[data.sh].id);
  if (data.shx) node.effects = effectsOf(data.shx);
  if (data.o !== undefined) node.opacity = data.o;
}

async function applyFrame(node, data, table) {
  const layout = data.l;
  if (layout) node.layoutMode = layout.m === 'H' ? 'HORIZONTAL' : 'VERTICAL';
  node.resize(size(data.w), size(data.h));
  await decorate(node, data);
  node.clipsContent = !!data.clip;
  if (layout) {
    const bound = layout.b || {};
    node.primaryAxisSizingMode = 'FIXED';
    node.counterAxisSizingMode = 'FIXED';
    node.primaryAxisAlignItems = layout.pa || 'MIN';
    node.counterAxisAlignItems = layout.ca || 'MIN';
    node.itemSpacing = layout.gap || 0;
    if (bound.gap) node.setBoundVariable('itemSpacing', numberVariable(bound.gap));
    if (layout.wrap) {
      node.layoutWrap = 'WRAP';
      node.counterAxisSpacing = layout.cg;
      if (bound.cg) node.setBoundVariable('counterAxisSpacing', numberVariable(bound.cg));
    }
    // A CSS border takes room inside the box; an outline does not.
    if (data.bd) node.strokesIncludedInLayout = true;
    PADS.forEach((key, i) => {
      node[key] = layout.pad ? layout.pad[i] : 0;
      if (bound.pad && bound.pad[i]) node.setBoundVariable(key, numberVariable(bound.pad[i]));
    });
  }
  for (const ref of data.c || []) {
    const item = table.nodes[ref[0]];
    const child = await build(item, table);
    node.appendChild(child);
    // An instance is sized and overridden once it is in place.
    if (item.t === 'C') await override(child, item, table);
    else if (item.as && child.type === 'INSTANCE') await nest(child, item);
    const absolute = !!ref[3];
    if (layout && absolute) child.layoutPositioning = 'ABSOLUTE';
    if (!layout || absolute) {
      child.x = ref[1];
      child.y = ref[2];
    }
    // Bit 1: fills the width, bit 2: the height.
    if (ref[4] & 1) attempt('remplissage', () => (child.layoutSizingHorizontal = 'FILL'));
    if (ref[4] & 2) attempt('remplissage', () => (child.layoutSizingVertical = 'FILL'));
  }
  // Set once the children are in: a hugging axis takes its size from them. A parent cannot hug
  // along an axis where its children fill: hugging would undo the fill.
  if (layout && layout.hug) {
    const across = layout.m === 'H' ? 2 : 1;
    const refs = (data.c || []).filter((ref) => !ref[3]);
    if (layout.hug[0] && !refs.some((ref) => ref[4] & (3 - across)))
      node.primaryAxisSizingMode = 'AUTO';
    if (layout.hug[1] && !(refs.length && refs.every((ref) => ref[4] & across)))
      node.counterAxisSizingMode = 'AUTO';
  }
  if (data.wv) node.setBoundVariable('width', numberVariable(data.wv));
  if (data.hv) node.setBoundVariable('height', numberVariable(data.hv));
}

const TYPE_FIELDS = { fontSize: 'taille', lineHeight: 'interligne', fontWeight: 'graisse' };

// A text that misses a whole style still follows the variables of the values it shares with one.
function bindTypography(node, data) {
  for (const field of Object.keys(data.tb)) {
    // Binding the weight picks the family's default face: it would undo italic or semi condensed.
    if (field === 'fontWeight' && /Italic|Condensed/.test(node.fontName.style)) continue;
    const name = 'Typographie/typo/' + data.tb[field] + '/' + TYPE_FIELDS[field];
    node.setBoundVariable(field, state.variables[name]);
  }
}

async function buildText(data) {
  const node = figma.createText();
  node.fontName = await font(data.ff, data.fw, !!data.it);
  node.characters = data.s;
  node.fontSize = data.fs;
  if (data.lh) node.lineHeight = { unit: 'PIXELS', value: data.lh };
  if (data.ls) node.letterSpacing = { unit: 'PIXELS', value: data.ls };
  if (data.ts) await node.setTextStyleIdAsync(state.textStyles[data.ts].id);
  else if (data.tb) bindTypography(node, data);
  node.fills = data.f ? [solid(data.f)] : [];
  if (data.al) node.textAlignHorizontal = data.al;
  if (data.up) node.textCase = 'UPPER';
  if (data.deco) node.textDecoration = data.deco;
  if (data.ml || data.fx) {
    // A little slack: font metrics differ slightly between the browser and Figma.
    node.resize(size(data.w + (data.ml ? 0.5 : 0)), size(data.h));
    // A control's one line of text is cut, never wrapped.
    node.textAutoResize = data.ml ? 'HEIGHT' : 'NONE';
  } else node.textAutoResize = 'WIDTH_AND_HEIGHT';
  return node;
}

const hex = (color) =>
  '#' +
  [color.r, color.g, color.b]
    .map((v) => ('0' + Math.round(v * 255).toString(16)).slice(-2))
    .join('');

function recolor(node, map) {
  for (const key of ['fills', 'strokes']) {
    const paints = node[key];
    if (!Array.isArray(paints) || !paints.length) continue;
    node[key] = paints.map((p) => {
      if (p.type !== 'SOLID') return p;
      const paint = map[hex(p.color)];
      if (!paint) return p;
      if (!paint.v) return p;
      return figma.variables.setBoundVariableForPaint(p, 'color', colorVariable(paint.v));
    });
  }
  for (const child of node.children || []) recolor(child, map);
}

function buildSvg(data, table) {
  const node = figma.createNodeFromSvg(table.svgs[data.i]);
  node.name = 'icon';
  node.fills = [];
  const map = {};
  for (const entry of data.k) map[entry[0]] = entry[1];
  recolor(node, map);
  return node;
}

async function buildImage(data) {
  const node = figma.createFrame();
  node.name = 'photo : ' + data.n;
  node.resize(size(data.w), size(data.h));
  await decorate(node, data);
  if (!data.f) node.fills = [solid({ v: 'surface-sunken' })];
  return node;
}

const variantKey = (props) =>
  Object.keys(props)
    .sort()
    .map((key) => key + '=' + props[key])
    .join(', ');

const variantOf = (of, props) => (state.sets[of] || {})[variantKey(props)];

function instanceOf(of, props) {
  const variant = variantOf(of, props);
  if (!variant) throw new Error('variante introuvable : ' + of + ' ' + variantKey(props));
  const instance = variant.createInstance();
  instance.name = of;
  return instance;
}

async function build(data, table) {
  // An icon or a photo inside a component is an instance, so that screens can swap it.
  if (data.as && variantOf(data.as.of, data.as.p)) return instanceOf(data.as.of, data.as.p);
  if (data.t === 'T') return buildText(data);
  if (data.t === 'S') return buildSvg(data, table);
  if (data.t === 'I') return buildImage(data);
  if (data.t === 'C') return instanceOf(data.of, data.p);
  if (data.slot) {
    const instance = slotPlaceholder().createInstance();
    instance.resize(size(data.w), size(data.h));
    return instance;
  }
  const node = figma.createFrame();
  node.name = data.n;
  await applyFrame(node, data, table);
  return node;
}

// ---- Instance overrides -------------------------------------------------------------------

// An override Figma refuses is reported at the end rather than stopping the build.
function attempt(what, change) {
  try {
    change();
  } catch {
    state.refused[what] = (state.refused[what] || 0) + 1;
  }
}

const differs = (node, w, h) => Math.abs(node.width - w) > 0.5 || Math.abs(node.height - h) > 0.5;

/** A lone icon scales with its box, which a plain resize does not do. */
const isGlyph = (of) => of === 'Icon' || of === 'CategoryIllustration';

function resizeInstance(node, of, w, h) {
  if (!differs(node, w, h)) return;
  if (isGlyph(of)) attempt('taille', () => node.rescale(size(w) / node.width));
  if (differs(node, w, h)) attempt('taille', () => node.resize(size(w), size(h)));
}

/** The size, colour and visibility of an icon or photo nested in a component. */
async function nest(instance, data) {
  resizeInstance(instance, data.as.of, data.w, data.h);
  await applyOps(instance, data.as.o);
  if (data.hidden) instance.visible = false;
}

function setStroke(node, change) {
  node.strokes = change.s ? [solid(change.s)] : [];
  if (!change.s) return;
  node.strokeAlign = 'INSIDE';
  if (Array.isArray(change.sw)) {
    node.strokeTopWeight = change.sw[0];
    node.strokeRightWeight = change.sw[1];
    node.strokeBottomWeight = change.sw[2];
    node.strokeLeftWeight = change.sw[3];
  } else node.strokeWeight = change.sw;
  node.dashPattern = change.dash ? [4, 4] : [];
}

function setLayout(node, layout) {
  const bound = layout.b || {};
  const bind = (field, token) => {
    if (token) node.setBoundVariable(field, numberVariable(token));
  };
  node.primaryAxisAlignItems = layout.pa || 'MIN';
  node.counterAxisAlignItems = layout.ca || 'MIN';
  node.itemSpacing = layout.gap || 0;
  bind('itemSpacing', bound.gap);
  if (layout.cg !== undefined) {
    node.counterAxisSpacing = layout.cg;
    bind('counterAxisSpacing', bound.cg);
  }
  PADS.forEach((key, i) => {
    node[key] = layout.pad ? layout.pad[i] : 0;
    bind(key, bound.pad && bound.pad[i]);
  });
}

async function setText(node, op) {
  await figma.loadFontAsync(node.fontName);
  if (op.ty) {
    const type = op.ty;
    node.fontName = await font(type.ff, type.fw, !!type.it);
    node.fontSize = type.fs;
    node.lineHeight = type.lh ? { unit: 'PIXELS', value: type.lh } : { unit: 'AUTO' };
    node.letterSpacing = { unit: 'PIXELS', value: type.ls || 0 };
    if (type.ts) await node.setTextStyleIdAsync(state.textStyles[type.ts].id);
    else if (type.tb) bindTypography(node, type);
  }
  if (op.t !== undefined) node.characters = op.t;
  if (op.al !== undefined) node.textAlignHorizontal = op.al || 'LEFT';
  if (op.up !== undefined) node.textCase = op.up ? 'UPPER' : 'ORIGINAL';
  if (op.deco !== undefined) node.textDecoration = op.deco || 'NONE';
  if (op.ml !== undefined) node.textAutoResize = op.ml ? 'HEIGHT' : 'WIDTH_AND_HEIGHT';
}

async function applyOp(node, op) {
  if (op.swap) node.swapComponent(variantOf(op.swap.of, op.swap.p));
  if (op.rs) resizeInstance(node, op.swap ? op.swap.of : node.name, op.rs[0], op.rs[1]);
  if (op.show) node.visible = true;
  if (op.hide) node.visible = false;
  if (op.c) {
    const map = {};
    for (const entry of op.c) map[entry[0]] = entry[1];
    recolor(node, map);
  }
  if (node.type === 'TEXT') await setText(node, op);
  if (op.f !== undefined) node.fills = op.f ? [solid(op.f)] : [];
  if (op.s) setStroke(node, op.s);
  if (op.r) {
    op.r.forEach((r, i) => {
      const token = typeof r === 'string';
      node[RADII[i]] = token ? tokenValue(r) : r;
      if (token) node.setBoundVariable(RADII[i], numberVariable(r));
    });
  }
  if (op.sh) {
    if (op.sh.sh) await node.setEffectStyleIdAsync(state.effectStyles[op.sh.sh].id);
    else node.effects = op.sh.shx ? effectsOf(op.sh.shx) : [];
  }
  if (op.o !== undefined) node.opacity = op.o;
  if (op.clip !== undefined) node.clipsContent = !!op.clip;
  if (op.l) setLayout(node, op.l);
  if (op.x) {
    if (op.x[0]) node.layoutSizingHorizontal = op.x[0];
    if (op.x[1]) node.layoutSizingVertical = op.x[1];
  }
}

const REFUSALS = ['swap', 'hide', 't', 'x', 'rs'];

async function applyOps(instance, ops) {
  // A size is fixed before the content changes it. Fill and hug come last: changing a text's
  // resizing mode would undo them.
  const list = ops || [];
  const fixes = (o) => !!o.x && o.x.indexOf('FILL') < 0 && o.x.indexOf('HUG') < 0;
  const ordered = list
    .filter(fixes)
    .concat(list.filter((o) => !o.x))
    .concat(list.filter((o) => o.x && !fixes(o)));
  for (const op of ordered) {
    let node = instance;
    for (const i of op.p) node = node && node.children && node.children[i];
    const what = REFUSALS.find((key) => op[key] !== undefined) || 'apparence';
    try {
      if (!node) throw new Error('layer');
      await applyOp(node, op);
    } catch {
      state.refused[what] = (state.refused[what] || 0) + 1;
    }
  }
}

/** What a container's slot holds in the library, before a screen swaps it. */
function slotPlaceholder() {
  if (state.slot) return state.slot;
  const component = figma.createComponent();
  component.name = 'Slot / contenu';
  component.resize(320, 120);
  component.fills = [solid({ v: 'surface-sunken' })];
  component.setPluginData('slot', '1');
  state.slot = component;
  return component;
}

/** The local component holding what a screen puts inside a container, one per distinct content. */
async function localContent(index, table) {
  const known = state.locals.byNode[index];
  if (known) return known;
  const component = figma.createComponent();
  state.locals.byNode[index] = component;
  state.locals.list.push(component);
  const count = (state.locals.names[state.locals.frame] || 0) + 1;
  state.locals.names[state.locals.frame] = count;
  component.name = state.locals.frame + ' / contenu' + (count > 1 ? ' ' + count : '');
  await applyFrame(component, table.nodes[index], table);
  return component;
}

/** The hidden section of a page that holds the local contents of its screens. */
function localSection(components) {
  const section = figma.createSection();
  section.name = 'Contenus locaux';
  let y = GAP.padding;
  let width = 0;
  for (const component of components) {
    section.appendChild(component);
    component.x = GAP.padding;
    component.y = y;
    y += component.height + GAP.slot;
    width = Math.max(width, component.width);
  }
  section.resizeWithoutConstraints(size(width + 2 * GAP.padding), size(y + GAP.padding));
  section.visible = false;
  return section;
}

/** One occurrence of a component on a screen: its size and what differs from the variant. */
async function override(instance, data, table) {
  resizeInstance(instance, data.of, data.w, data.h);
  await applyOps(instance, data.o);
  if (data.slot !== undefined) {
    const content = await localContent(data.slot, table);
    try {
      instance.children[0].swapComponent(content);
    } catch {
      state.refused.contenu = (state.refused.contenu || 0) + 1;
    }
  }
  // Only an auto layout can hug: the others keep their measured size.
  const auto = instance.layoutMode && instance.layoutMode !== 'NONE';
  // Resized again, both axes: a hidden or changed layer must not shrink what hugged in the library.
  if (auto) attempt('taille', () => instance.resize(size(data.w), size(data.h)));
  if (auto && data.hg) {
    hugIfSame(instance, data, 'layoutSizingHorizontal', data.hg[0]);
    hugIfSame(instance, data, 'layoutSizingVertical', data.hg[1]);
  }
}

// Hugging is kept only when it gives the captured size: a stretched grid cell would otherwise
// fall back to the natural size of the component.
function hugIfSame(instance, data, sizing, wanted) {
  if (!wanted) return;
  attempt('ajustement au contenu', () => {
    instance[sizing] = 'HUG';
    const width = sizing === 'layoutSizingHorizontal';
    // Half a pixel: a pixel kept on every field of a form adds up.
    if (Math.abs((width ? instance.width : instance.height) - (width ? data.w : data.h)) <= 0.5)
      return;
    instance[sizing] = 'FIXED';
    instance.resize(size(width ? data.w : instance.width), size(width ? instance.height : data.h));
  });
}

// ---- Pages --------------------------------------------------------------------------------

const ownPages = () => figma.root.children.filter((p) => p.getPluginData(MARK) === 'page');

const NO_PAGE =
  'Aucune page disponible : ce fichier a atteint la limite de pages de votre offre Figma. ' +
  'Créez un nouveau fichier dans vos brouillons, ou supprimez une page, puis relancez. ' +
  'Rien n’a été modifié.';

// One target per wanted page, found before anything else is written. The pages this plugin made
// earlier are reused first; missing ones are created. Figma does not tell the page limit, so the
// budget is what createPage accepts.
function claimPages(count) {
  const own = ownPages();
  const pages = [];
  const created = [];
  for (let i = 0; i < count; i++) {
    let page = own[i];
    if (!page) {
      try {
        page = figma.createPage();
      } catch {
        break;
      }
      page.setPluginData(MARK, 'page');
      created.push(page);
    }
    pages.push(page);
  }
  return { pages: pages, created: created, unused: own.slice(pages.length) };
}

const STARTER_PAGES = ['Couverture & fondations', 'Composants', 'Écrans'];

const flowPages = () => SC.index;

/** The sections of the page tree, each opened by an empty separator page (paid plans). */
const SECTIONS = {
  found: 'FONDATIONS',
  comp: 'COMPOSANTS',
  till: 'CAISSE',
  store: 'BOUTIQUE',
  launcher: 'LANCEUR SERVEUR',
  annex: 'ANNEXES',
};
const APP_SECTIONS = { Caisse: 'till', Boutique: 'store' };

const FOUNDATIONS = [
  ['found:colours', 'Couleurs', 'Les jetons de couleur, une carte par thème.'],
  ['found:type', 'Typographie', 'Les styles de texte et les variables typographiques.'],
  [
    'found:sizes',
    'Espacements, rayons, tailles',
    'Les échelles d’espacement, de rayon, de taille, les cibles tactiles et les ombres.',
  ],
  ['found:icons', 'Icônes et illustrations', 'Les icônes et les images du système.'],
];

/**
 * The page of each unit. The flows of a journey share one, since Figma cannot link two pages: its
 * first unit opens it with the header.
 */
function onPages(list) {
  const journeys = {};
  for (const unit of list) {
    const journey = unit.flow && (unit.flow.journey || unit.title);
    unit.pageTitle = journey || unit.title;
    unit.pageKey = journey ? 'journey:' + journey : unit.id;
    unit.head = !journeys[unit.pageKey];
    if (!journey) continue;
    const page = journeys[unit.pageKey] || { head: unit, flows: [], screens: 0 };
    journeys[unit.pageKey] = page;
    page.flows.push(unit.flow.flow);
    page.screens += unit.flow.frames;
    page.head.description =
      page.flows.length + ' flux, ' + page.screens + ' écrans : ' + page.flows.join(', ') + '.';
  }
  return list;
}

/** Every unit of the file, in order: a page or a journey each on a paid plan, three pages else. */
function units() {
  const list = [];
  const add = (id, title, starter, section, description, more) => {
    const unit = Object.assign(
      { id: id, title: title, starter: starter, section: section, description: description },
      more,
    );
    list.push(unit);
    return unit;
  };
  const open = (section) =>
    add('sep:' + section, '———  ' + SECTIONS[section] + '  ———', 0, section, '', {
      separator: true,
    });
  add('cover', 'Couverture', 0, null, 'Composants, jetons et écrans du logiciel Kilo.');
  add('sommaire', 'Sommaire', 0, null, 'Toutes les pages, avec un lien.');
  add('journal', 'Journal des versions', 0, null, 'Les changements de Kilo, version par version.');
  open('found');
  for (const f of FOUNDATIONS) add(f[0], f[1], 0, 'found', f[2]);
  open('comp');
  for (const group of DATA.pages) {
    const names = group.components.join(', ');
    add('comp:' + group.name, group.title || group.name, 1, 'comp', names, { group: group });
  }
  let current = '';
  for (const flow of flowPages()) {
    const section = APP_SECTIONS[flow.app] || 'launcher';
    if (section !== current) open(section);
    current = section;
    add('flow:' + flow.key, flow.title, 2, section, '', { flow: flow });
  }
  open('annex');
  add('ecarts', 'Écarts', 0, 'annex', 'Les valeurs du système qui n’ont pas de jeton.');
  add('fidelity', 'Rapport de fidélité', 0, 'annex', 'Ce que Figma n’a pas pu reproduire.');
  return onPages(list);
}

/** @returns {{starter, targets: {unit, page}[], unused}} */
async function preparePages() {
  let list = units();
  const keys = [];
  for (const unit of list) if (keys.indexOf(unit.pageKey) < 0) keys.push(unit.pageKey);
  const claimed = claimPages(keys.length);
  let pages = claimed.pages;
  if (!pages.length) throw new Error(NO_PAGE);
  const starter = pages.length < keys.length;
  const unused = claimed.unused;
  if (starter) {
    list = list.filter((unit) => !unit.separator);
    for (const page of pages.slice(STARTER_PAGES.length)) unused.push(page);
    pages = pages.slice(0, STARTER_PAGES.length);
    // A new file comes with an empty « Page 1 » that counts in the limit: it makes the third page.
    const blank = figma.root.children.find((p) => p.name === 'Page 1' && !p.getPluginData(MARK));
    if (pages.length < STARTER_PAGES.length && blank) {
      await blank.loadAsync();
      if (!blank.children.length) {
        blank.setPluginData(MARK, 'page');
        pages.push(blank);
      }
    }
    for (let i = pages.length; i < STARTER_PAGES.length; i++) {
      log('Limite de pages atteinte : « ' + STARTER_PAGES[i] + ' » partage la page précédente.');
    }
  }
  const at = (i) => pages[Math.min(i, pages.length - 1)];
  const targets = list.map((unit) => ({
    unit: unit,
    page: starter ? at(unit.starter) : pages[keys.indexOf(unit.pageKey)],
  }));
  // Without separator pages, a title band opens each section on its page.
  if (starter) {
    const opened = {};
    for (const target of targets) {
      const section = target.unit.section;
      if (section && !opened[section]) target.band = SECTIONS[section];
      opened[section] = true;
    }
  }
  pages.forEach((page, i) => {
    page.name = starter ? STARTER_PAGES[i] : list.find((u) => u.pageKey === keys[i]).pageTitle;
  });
  return { starter: starter, targets: targets, pages: pages, unused: unused };
}

/** Removes what is not kept from a previous run. */
async function emptyPages(pages, keep) {
  for (const page of pages) {
    // Pages of a dynamic-page plugin must be loaded before their content is read.
    await page.loadAsync();
    for (const child of page.children.slice()) {
      if (keep.indexOf(child.getPluginData('unit')) < 0) child.remove();
    }
  }
}

/** The next free line of a page. */
const bottom = (page) =>
  page.children.reduce((y, child) => Math.max(y, child.y + child.height + 80), 0);

/** Pages holding several units (three-page layout, resumed run): stack them in reading order. */
function restack(page, targets) {
  const order = targets.filter((t) => t.page === page).map((t) => t.unit.id);
  if (order.length < 2) return;
  let cursor = 0;
  for (const id of order) {
    const own = page.children.filter((c) => c.getPluginData('unit') === id);
    if (!own.length) continue;
    const shift =
      cursor -
      Math.min.apply(
        null,
        own.map((c) => c.y),
      );
    for (const node of own) node.y += shift;
    cursor = bottom({ children: own }) + 80;
  }
}

// The layer panel lists the last child first: appending in reverse reading order (top to bottom,
// left to right) makes the panel read like the canvas.
function orderForPanel(parent) {
  const read = parent.children.slice().sort((a, b) => a.y - b.y || a.x - b.x);
  for (let i = read.length - 1; i >= 0; i--) {
    parent.appendChild(read[i]);
    if (read[i].type === 'SECTION') orderForPanel(read[i]);
  }
}

async function label(text, weight, fontSize, family) {
  const node = figma.createText();
  node.fontName = await font(family || 'Figtree', weight);
  node.characters = text;
  node.fontSize = fontSize;
  node.fills = [{ type: 'SOLID', color: { r: 0.04, g: 0.02, b: 0.11 } }];
  node.textAutoResize = 'WIDTH_AND_HEIGHT';
  return node;
}

function place(target, node, gap) {
  node.setPluginData('unit', target.unit.id);
  target.page.appendChild(node);
  node.x = 0;
  node.y = target.y;
  target.y += node.height + (gap === undefined ? 24 : gap);
}

function stack(name, horizontal, gap) {
  const node = figma.createFrame();
  node.name = name;
  node.layoutMode = horizontal ? 'HORIZONTAL' : 'VERTICAL';
  node.primaryAxisSizingMode = 'AUTO';
  node.counterAxisSizingMode = 'AUTO';
  node.itemSpacing = gap;
  node.fills = [];
  return node;
}

const KINDS = {
  typographie:
    'Texte hors d’un style complet (souvent l’interligne de 24 px hérité, une autre graisse ou ' +
    'une taille hors échelle). Taille, interligne et graisse restent liés aux variables quand la ' +
    'valeur existe.',
  'épaisseur de trait': 'tokens.json n’a pas de jeton d’épaisseur de trait.',
  espacement: 'Espacement hors de l’échelle des jetons.',
  rayon: 'Arrondi hors de l’échelle des jetons.',
  couleur: 'Couleur qui ne correspond à aucun jeton dans les deux thèmes.',
  ombre: 'Ombre hors des jetons.',
  dégradé: 'Les dégradés ne sont pas reproduits.',
};

const storybookUrl = (path) => state.storybook + path;

const totalsLine = () =>
  DATA.totals.distinct + ' écarts distincts (' + DATA.totals.occurrences + ' occurrences)';

// ---- Documentation frames ------------------------------------------------------------------

const DOC = { text: 960, gap: 160, padding: 64, radius: 10, column: 5000 };

async function docText(text, fontSize, weight, options) {
  const opts = options || {};
  const node = await label(text, weight, fontSize, opts.family);
  node.fills = [solid({ v: opts.colour || 'ink' })];
  if (opts.width) {
    // Resize first: it would otherwise leave the text on a fixed height.
    node.resize(opts.width, node.height);
    node.textAutoResize = 'HEIGHT';
  }
  return node;
}

const display = (text, fontSize, colour) =>
  docText(text, fontSize, 800, { family: 'Bricolage Grotesque', colour: colour });

async function storyLink(path) {
  const url = storybookUrl(path);
  const link = await docText('Storybook : ' + url, 20, 500, { colour: 'ink-muted' });
  if (state.storybook) link.hyperlink = { type: 'URL', value: url };
  return link;
}

function pad(node, value) {
  for (const p of PADS) node[p] = value;
}

/** The top of a unit: title, one line, version and Storybook link. */
async function header(unit) {
  const node = stack('En-tête — ' + unit.pageTitle, false, 16);
  node.appendChild(await display(unit.pageTitle, 96));
  node.appendChild(await docText(unit.description, 24, 500, { width: DOC.text * 2 }));
  const version = 'Version ' + DATA.meta.version + ' · généré le ' + DATA.meta.date;
  node.appendChild(await docText(version, 20, 600, { colour: 'ink-muted' }));
  node.appendChild(await storyLink(DATA.meta.storybook));
  return node;
}

/** The section title of a page that has no separator pages (Starter). */
async function band(title) {
  const node = stack('Bandeau — ' + title, false, 0);
  pad(node, DOC.padding);
  node.fills = [solid({ v: 'ink' })];
  node.appendChild(await display(title, 96, 'ink-inverse'));
  return node;
}

/** Places the band and the header of a unit at the next free line of its page. */
async function openUnit(target) {
  if (target.band) place(target, await band(target.band), 80);
  if (target.unit.head) place(target, await header(target.unit), 80);
}

/** A white card with its title. It waits on the page until `grid` takes it. */
async function card(target, name, title, description) {
  const node = stack(name, false, 24);
  pad(node, DOC.padding);
  const space = state.variables['Espacements/espacement/space-16'];
  if (space) for (const p of PADS) node.setBoundVariable(p, space);
  node.fills = [solid({ v: 'surface' })];
  node.strokes = [solid({ v: 'line' })];
  node.strokeWeight = 1;
  for (const r of RADII) node[r] = DOC.radius;
  const radius = state.variables['Rayons/rayon/radius-sm'];
  if (radius) for (const r of RADII) node.setBoundVariable(r, radius);
  node.setPluginData('unit', target.unit.id);
  target.page.appendChild(node);
  node.appendChild(await display(title, 48));
  if (description)
    node.appendChild(await docText(description, 20, 500, { width: DOC.text, colour: 'ink-muted' }));
  return node;
}

/** The cards of a unit in columns, read top to bottom then left to right. */
function grid(target, cards) {
  const node = stack('Grille — ' + target.unit.title, true, DOC.gap);
  const total = cards.reduce((sum, c) => sum + c.height + DOC.gap, 0);
  const limit = Math.max(DOC.column, total / 4);
  let column = null;
  let height = 0;
  for (const item of cards) {
    if (!column || (height && height + item.height > limit)) {
      column = stack('Colonne ' + (node.children.length + 1), false, DOC.gap);
      node.appendChild(column);
      height = 0;
    }
    column.appendChild(item);
    height += item.height + DOC.gap;
  }
  place(target, node, DOC.gap);
}

// ---- Cover, contents and journal pages -----------------------------------------------------

async function textCard(target, name, title, lines, description) {
  const node = await card(target, name, title, description);
  node.appendChild(await docText(lines.join('\n') || 'Aucun', 18, 500, { width: DOC.text }));
  return node;
}

async function coverPage(target) {
  await openUnit(target);
  const reading = [
    'Sommaire : toutes les pages, avec un lien et le nombre d’écrans.',
    'Fondations puis Composants : variables, styles et ensembles de variantes.',
    'Caisse, Boutique, Lanceur serveur : les flux, les étapes de gauche à droite,',
    'les variantes d’état en dessous. Nom d’un écran : flux.étape Écran — état.',
    'Le mode présentation suit les clics du parcours.',
  ];
  const kinds = Object.keys(DATA.totals.byKind).map((kind) => {
    const t = DATA.totals.byKind[kind];
    return kind + ' : ' + t.distinct + ' (' + t.occurrences + '). ' + (KINDS[kind] || '');
  });
  grid(target, [
    await textCard(target, 'Lecture', 'Comment lire ce fichier', reading),
    await textCard(target, 'Écarts', 'Écarts', kinds, 'Valeurs sans jeton : ' + totalsLine()),
  ]);
}

async function journalPage(target) {
  await openUnit(target);
  const cards = [];
  for (const entry of DATA.journal || []) {
    cards.push(
      await textCard(target, entry.version, entry.version, entry.lines, entry.title || ''),
    );
  }
  if (!cards.length) {
    const lines = ['Version ' + DATA.meta.version + '. Le détail est dans CHANGELOG.md.'];
    cards.push(await textCard(target, 'Version courante', DATA.meta.version, lines));
  }
  grid(target, cards);
}

// ---- Foundations ---------------------------------------------------------------------------

async function swatches(modeName, modeId, colours) {
  const board = stack('Nuancier ' + modeName, false, 8);
  pad(board, 16);
  if (modeId) board.setExplicitVariableModeForCollection(state.collections.Couleurs, modeId);
  board.fills = [solid({ v: 'bg' })];
  for (const v of colours.variables) {
    const row = stack(v.token, true, 12);
    const chip = figma.createRectangle();
    chip.name = 'Pastille';
    chip.resize(48, 48);
    chip.fills = [solid({ v: v.token })];
    row.appendChild(chip);
    row.appendChild(await docText(v.name, 14, 500));
    board.appendChild(row);
  }
  return board;
}

const collectionSpec = (name) => DATA.tokens.collections.find((c) => c.name === name);

async function colourCards(target) {
  const colours = collectionSpec('Couleurs');
  const cards = [];
  for (const mode of state.collections.Couleurs.modes) {
    const node = await card(target, 'Couleurs ' + mode.name, mode.name, 'Thème ' + mode.name + '.');
    node.appendChild(await swatches(mode.name, mode.modeId, colours));
    cards.push(node);
  }
  return cards;
}

async function typeCards(target) {
  const styles = await card(
    target,
    'Styles de texte',
    'Styles de texte',
    'L’échelle typographique.',
  );
  for (const spec of DATA.tokens.textStyles) {
    const sample = await docText(spec.name + ' : 0,742 kg, 6,30 €/kg', spec.size, spec.weight, {
      family: spec.family,
    });
    await sample.setTextStyleIdAsync(state.textStyles[spec.name].id);
    styles.appendChild(sample);
  }
  const spec = collectionSpec('Typographie');
  const lines = spec ? spec.variables.map((v) => v.name + ' : ' + v.values[0]) : [];
  return [styles, await textCard(target, 'Variables', 'Variables', lines)];
}

const SCALES = [
  [
    'Espacements',
    (node, variable) => node.setBoundVariable('width', variable),
    (v) => [size(v.values[0]), 16],
  ],
  [
    'Rayons',
    (node, variable) => RADII.forEach((r) => node.setBoundVariable(r, variable)),
    () => [64, 64],
  ],
  [
    'Cibles tactiles',
    (node, variable) => node.setBoundVariable('height', variable),
    () => [64, 64],
  ],
  ['Tailles'],
  ['Points de rupture'],
];

async function sizeCards(target) {
  const cards = [];
  for (const scale of SCALES) {
    const spec = collectionSpec(scale[0]);
    if (!spec) continue;
    const node = await card(target, scale[0], scale[0], spec.variables.length + ' jetons.');
    for (const v of spec.variables) {
      const row = stack(v.token, true, 12);
      if (scale[1]) {
        const sample = figma.createRectangle();
        sample.name = 'Spécimen';
        const box = scale[2](v);
        sample.resize(box[0], box[1]);
        sample.fills = [solid({ v: 'lilac-soft' })];
        scale[1](sample, state.variables[scale[0] + '/' + v.name]);
        row.appendChild(sample);
      }
      row.appendChild(await docText(v.name + ' : ' + v.values[0], 14, 500));
      node.appendChild(row);
    }
    cards.push(node);
  }
  const shadows = await card(target, 'Ombres', 'Ombres', 'Les styles d’effet.');
  const row = stack('Spécimens d’ombre', true, 48);
  for (const spec of DATA.tokens.effectStyles) {
    const item = stack(spec.token, false, 8);
    const sample = figma.createFrame();
    sample.name = 'Spécimen';
    sample.resize(160, 96);
    sample.fills = [solid({ v: 'surface' })];
    await sample.setEffectStyleIdAsync(state.effectStyles[spec.token].id);
    item.appendChild(sample);
    item.appendChild(await docText(spec.name, 14, 500));
    row.appendChild(item);
  }
  shadows.appendChild(row);
  cards.push(shadows);
  return cards;
}

const GALLERIES = [
  ['Icon', 'Icônes', 12],
  ['CategoryIllustration', 'Illustrations de catégorie', 6],
  ['ProductImage', 'Images de produit', 6],
];

/** Instances of the picture sets, for a look at all of them side by side. */
async function pictureCards(target) {
  const cards = [];
  for (const gallery of GALLERIES) {
    const set = state.sets[gallery[0]];
    if (!set) continue;
    const variants = Object.keys(set).map((key) => set[key]);
    const node = await card(target, gallery[1], gallery[1], 'Composant « ' + gallery[0] + ' ».');
    let line = null;
    for (let i = 0; i < variants.length; i++) {
      if (i % gallery[2] === 0) {
        line = stack('Rangée ' + (i / gallery[2] + 1), true, 32);
        node.appendChild(line);
      }
      const values = variants[i].name.split(', ').map((part) => part.slice(part.indexOf('=') + 1));
      const item = stack(values.join(' '), false, 8);
      item.appendChild(variants[i].createInstance());
      item.appendChild(await docText(values.join('\n'), 12, 500, { colour: 'ink-muted' }));
      line.appendChild(item);
    }
    cards.push(node);
  }
  return cards;
}

const FOUNDATION_CARDS = {
  'found:colours': colourCards,
  'found:type': typeCards,
  'found:sizes': sizeCards,
  'found:icons': pictureCards,
};

async function foundationPage(target) {
  await openUnit(target);
  grid(target, await FOUNDATION_CARDS[target.unit.id](target));
}

// ---- Components ----------------------------------------------------------------------------

function variantName(component, variant) {
  return Object.keys(component.properties)
    .filter((key) => variant.props[key] !== undefined)
    .map((key) => key + '=' + variant.props[key])
    .join(', ');
}

/** Stories that show other content than the props: a set of their own, so that nothing conflicts. */
const isExample = (variant) => variant.props.Exemple !== undefined;

/** The nested icons of a variant, outermost first. */
function nestedIcons(node, icons) {
  for (const child of node.children || []) {
    if (child.type !== 'INSTANCE') nestedIcons(child, icons);
    else if (child.name === 'Icon') icons.push(child);
  }
  return icons;
}

/**
 * The icon of a component is chosen on the instance, not by a variant: an instance swap property,
 * and a switch where every variant keeps it hidden.
 */
function iconProperties(set, component) {
  if (!component.swaps) return;
  const found = set.children.map((node) =>
    (node.children || []).length ? nestedIcons(node, []) : [],
  );
  component.swaps.forEach((prop, i) => {
    const icons = found.map((list) => list[i]).filter(Boolean);
    if (!icons.length) return;
    const label = i ? 'Icône ' + (i + 1) : 'Icône';
    const main = icons[0].mainComponent;
    const swap = set.addComponentProperty(label, 'INSTANCE_SWAP', main.id);
    for (const icon of icons) icon.componentPropertyReferences = { mainComponent: swap };
    if (icons.length === set.children.length && icons.every((icon) => !icon.visible)) {
      const shown = set.addComponentProperty('Avec ' + label.toLowerCase(), 'BOOLEAN', false);
      for (const icon of icons)
        icon.componentPropertyReferences = { mainComponent: swap, visible: shown };
    }
  });
}

/** The sets nested in the others, in the order they depend on each other. */
const NESTED = ['Icon', 'CategoryIllustration', 'ProductImage'];

const GRID = { gap: 32, width: 3200 };

/**
 * Which property runs along the columns: the one with the most values whose columns stay readable.
 * The others give the rows. Without one, a variant per row.
 */
function variantAxes(component, nodes) {
  const keys = Object.keys(component.properties).filter((key) => {
    const first = component.variants[0].props[key];
    return component.variants.some((v) => v.props[key] !== first);
  });
  const along = (axis) => {
    const columns = [];
    const rows = [];
    const cells = component.variants.map((variant, i) => {
      const column = axis ? axis + '=' + variant.props[axis] : '';
      const row = keys
        .filter((key) => key !== axis)
        .map((key) => key + '=' + variant.props[key])
        .join(' · ');
      if (columns.indexOf(column) < 0) columns.push(column);
      if (rows.indexOf(row) < 0) rows.push(row);
      return { node: nodes[i], column: columns.indexOf(column), row: rows.indexOf(row) };
    });
    const widths = columns.map(() => 0);
    const heights = rows.map(() => 0);
    for (const cell of cells) {
      widths[cell.column] = Math.max(widths[cell.column], cell.node.width);
      heights[cell.row] = Math.max(heights[cell.row], cell.node.height);
    }
    return { columns: columns, rows: rows, cells: cells, widths: widths, heights: heights };
  };
  const count = (key) => new Set(component.variants.map((v) => v.props[key])).size;
  const ordered = keys.slice().sort((a, b) => count(b) - count(a));
  for (const axis of ordered) {
    const layout = along(axis);
    const width = layout.widths.reduce((sum, w) => sum + w + GRID.gap, 0);
    if (width <= GRID.width) return layout;
  }
  return along(null);
}

const starts = (sizes, gap) => {
  const out = [gap];
  for (const value of sizes) out.push(out[out.length - 1] + value + gap);
  return out;
};

/** The set laid out on its axes, with a label above each column and before each row. */
async function variantGrid(component, set, nodes) {
  const layout = variantAxes(component, nodes);
  const heads = [];
  const sides = [];
  for (let i = 0; i < layout.columns.length; i++) {
    const node = await docText(layout.columns[i], 16, 600, { colour: 'ink-muted' });
    layout.widths[i] = Math.max(layout.widths[i], node.width);
    heads.push(node);
  }
  for (let i = 0; i < layout.rows.length; i++) {
    const node = await docText(layout.rows[i], 16, 600, { colour: 'ink-muted' });
    layout.heights[i] = Math.max(layout.heights[i], node.height);
    sides.push(node);
  }
  const xs = starts(layout.widths, GRID.gap);
  const ys = starts(layout.heights, GRID.gap);
  for (const cell of layout.cells) {
    cell.node.x = xs[cell.column];
    cell.node.y = ys[cell.row];
  }
  const width = xs[xs.length - 1];
  const height = ys[ys.length - 1];
  set.resizeWithoutConstraints(size(width), size(height));

  const box = figma.createFrame();
  box.name = 'Grille des variantes';
  box.fills = [];
  box.clipsContent = false;
  const left = layout.rows.some((r) => r)
    ? Math.max.apply(
        null,
        sides.map((n) => n.width),
      ) + GRID.gap
    : 0;
  const top = layout.columns.some((c) => c) ? 40 : 0;
  box.appendChild(set);
  set.x = left;
  set.y = top;
  heads.forEach((node, i) => {
    if (!layout.columns[i]) return node.remove();
    box.appendChild(node);
    node.x = left + xs[i];
    node.y = 0;
  });
  sides.forEach((node, i) => {
    if (!layout.rows[i]) return node.remove();
    box.appendChild(node);
    node.x = 0;
    node.y = top + ys[i];
  });
  box.resizeWithoutConstraints(size(left + width), size(top + height));
  return box;
}

/** The card of a component: description, Storybook link, variant grid, usage notes. */
async function componentCard(target, component) {
  const box = await card(target, component.name, component.name, component.description);
  box.appendChild(await storyLink(component.storyPath));

  // The props in one set, the stories that show other content in another.
  const groups = [[], []];
  const byKey = {};
  for (const variant of component.variants) {
    const node = figma.createComponent();
    node.name = variantName(component, variant);
    const data = DATA.nodes[variant.node];
    if (data.t === 'F') await applyFrame(node, data, DATA);
    else {
      // A lone icon or text: the component is its box.
      node.resize(size(data.w), size(data.h));
      node.fills = [];
      const child = await build(data, DATA);
      node.appendChild(child);
      if (data.as && child.type === 'INSTANCE') await nest(child, data);
    }
    target.page.appendChild(node);
    groups[isExample(variant) ? 1 : 0].push({ node: node, variant: variant });
    byKey[variantKey(variant.props)] = node;
  }
  state.sets[component.name] = byKey;
  for (let i = 0; i < groups.length; i++) {
    if (!groups[i].length) continue;
    const nodes = groups[i].map((entry) => entry.node);
    const set = figma.combineAsVariants(nodes, target.page);
    set.name = component.name + (i && groups[0].length ? ' · Exemples' : '');
    set.setPluginData('component', component.name);
    set.description = component.description + '\nStorybook : ' + storybookUrl(component.storyPath);
    if (state.storybook) set.documentationLinks = [{ uri: storybookUrl(component.storyPath) }];
    const group = {
      properties: component.properties,
      variants: groups[i].map((entry) => entry.variant),
    };
    box.appendChild(await variantGrid(group, set, nodes));
    if (!i) attempt('propriété d’icône', () => iconProperties(set, component));
  }
  if (component.notes) {
    box.appendChild(await docText('Notes d’usage', 24, 700));
    box.appendChild(await docText(component.notes, 18, 500, { width: DOC.text }));
  }
  return box;
}

// ---- Screens ------------------------------------------------------------------------------

const GAP = { slot: 40, column: 200, row: 120, padding: 80, section: 200, label: 16 };

/** Starter has one mode per collection: a dark screen is rebound to the dark collection. */
function rebindDark(node, dark) {
  for (const key of ['fills', 'strokes']) {
    const paints = node[key];
    if (!Array.isArray(paints) || !paints.length) continue;
    node[key] = paints.map((p) => {
      const bound = p.boundVariables && p.boundVariables.color;
      const name = bound && state.variableNames[bound.id];
      return name && dark[name]
        ? figma.variables.setBoundVariableForPaint(p, 'color', dark[name])
        : p;
    });
  }
  for (const child of node.children || []) rebindDark(child, dark);
}

function darken(frame) {
  const colours = state.collections.Couleurs;
  const mode = colours.modes.find((m) => m.name === 'Sombre');
  if (mode) frame.setExplicitVariableModeForCollection(colours, mode.modeId);
  else {
    const dark = {};
    const names = Object.keys(state.variables);
    for (const key of names) {
      if (key.indexOf('Couleurs (Sombre)/') === 0)
        dark[key.slice('Couleurs (Sombre)/'.length)] = state.variables[key];
    }
    state.variableNames = {};
    for (const key of names) {
      if (key.indexOf('Couleurs/') === 0)
        state.variableNames[state.variables[key].id] = key.slice('Couleurs/'.length);
    }
    rebindDark(frame, dark);
  }
}

async function buildFrame(spec, chunk) {
  const data = chunk.nodes[spec.node];
  const frame = figma.createFrame();
  frame.name = spec.name;
  state.locals.frame = spec.name;
  await applyFrame(frame, data, chunk);
  frame.clipsContent = true;
  if (spec.theme === 'dark') darken(frame);
  frame.setPluginData('frame', spec.key);
  return frame;
}

/** The name of a flow and its steps, at the top of its card. */
async function titleBand(unit, sections) {
  const steps = [];
  for (const sub of sections) {
    for (const spec of sub.frames) if (spec.row === 0 && !steps[spec.col]) steps[spec.col] = spec;
  }
  const names = steps.filter((spec) => spec).map((spec) => spec.name);
  const title = await display(unit.flow.flow, 96);
  title.name = 'Titre';
  const list = await docText(names.join('  →  '), 24, 500, {
    width: DOC.text * 2,
    colour: 'ink-muted',
  });
  list.name = 'Étapes';
  const flow = unit.flow;
  if (!flow.steps) return [title, list];
  const counts = flow.steps + ' étapes · ' + flow.states + ' états · ' + flow.links + ' liens';
  const coverage = await docText(counts, 24, 700);
  coverage.name = 'Couverture du flux';
  return [title, coverage, list];
}

/** Puts the band at the top of a section and returns the height it takes. */
function addBand(section, nodes) {
  let y = GAP.padding;
  for (const node of nodes) {
    section.appendChild(node);
    node.x = GAP.padding;
    node.y = y;
    y += node.height + GAP.label;
  }
  return nodes.length ? y - GAP.padding + GAP.row - GAP.label : 0;
}

const bandWidth = (nodes) =>
  nodes.reduce((width, node) => Math.max(width, node.width + 2 * GAP.padding), 0);

/** Steps left to right, viewports side by side, state rows below their step, each one labelled. */
async function buildSection(title, frames, chunk, head) {
  const section = figma.createSection();
  section.name = title;
  section.fills = [solid({ v: 'surface' })];
  const top = addBand(section, head);
  const built = [];
  const widths = [];
  const heights = [];
  const labels = [];
  const cells = {};
  for (const spec of frames) {
    const node = await buildFrame(spec, chunk);
    section.appendChild(node);
    const text = await docText(spec.name, spec.row ? 24 : 32, 700, { width: node.width });
    text.name = (spec.row ? 'État — ' : 'Étape — ') + spec.name;
    section.appendChild(text);
    const cell = spec.col + ':' + spec.row;
    const offset = cells[cell] || 0;
    built.push({ spec: spec, node: node, text: text, offset: offset });
    cells[cell] = offset + node.width + GAP.slot;
    widths[spec.col] = Math.max(widths[spec.col] || 0, offset + node.width);
    heights[spec.row] = Math.max(heights[spec.row] || 0, node.height);
    labels[spec.row] = Math.max(labels[spec.row] || 0, text.height + GAP.label);
    await tick();
  }
  const along = (count, sizeOf, gap, from) => {
    const out = [];
    let at = from;
    for (let i = 0; i < count; i++) {
      out.push(at);
      at += sizeOf(i) + gap;
    }
    out.push(at - gap + GAP.padding);
    return out;
  };
  const xs = along(widths.length, (i) => widths[i] || 0, GAP.column, GAP.padding);
  const ys = along(
    heights.length,
    (i) => (labels[i] || 0) + (heights[i] || 0),
    GAP.row,
    GAP.padding + top,
  );
  for (const item of built) {
    item.node.x = xs[item.spec.col] + item.offset;
    item.node.y = ys[item.spec.row] + labels[item.spec.row];
    item.text.x = item.node.x;
    item.text.y = ys[item.spec.row];
  }
  const width = Math.max(xs[xs.length - 1], bandWidth(head));
  section.resizeWithoutConstraints(size(width), size(ys[ys.length - 1]));
  return section;
}

function flowData(key) {
  for (const chunk of state.chunks) {
    const page = chunk.pages.find((p) => p.key === key);
    if (page) return { page: page, chunk: chunk };
  }
  throw new Error('écrans manquants : ' + key);
}

/** One card (a white section) per flow, holding its sub-flows when there are several. */
async function flowUnit(target) {
  const found = flowData(target.unit.flow.key);
  state.locals = { byNode: {}, list: [], names: {}, frame: '' };
  await openUnit(target);
  const subs = found.page.sections;
  const head = await titleBand(target.unit, subs);
  const sections = [];
  for (const sub of subs) {
    const own = subs.length > 1 ? [] : head;
    sections.push(await buildSection(sub.title, sub.frames, found.chunk, own));
  }
  let outer = sections[0];
  if (sections.length > 1) {
    outer = figma.createSection();
    outer.fills = [solid({ v: 'surface' })];
    let y = GAP.padding + addBand(outer, head);
    let width = bandWidth(head);
    for (const section of sections) {
      outer.appendChild(section);
      section.x = GAP.padding;
      section.y = y;
      y += section.height + GAP.row;
      width = Math.max(width, section.width + 2 * GAP.padding);
    }
    outer.resizeWithoutConstraints(size(width), size(y - GAP.row + GAP.padding));
  }
  outer.name = target.unit.title;
  place(target, outer, GAP.section);
  if (state.locals.list.length) place(target, localSection(state.locals.list), GAP.section);
}

/** Every screen frame of the file by its key. */
function screenFrames(pages) {
  const out = {};
  for (const page of pages) {
    for (const node of page.findAll((n) => n.type === 'FRAME' && !!n.getPluginData('frame'))) {
      out[node.getPluginData('frame')] = { node: node, page: page };
    }
  }
  return out;
}

/** Where a flow goes on, next to the frame: Figma has no prototype link to another page. */
async function suite(from, to, key) {
  const node = await label('→ Suite : ' + to.page.name + ' / ' + to.node.name, 600, 16);
  node.name = 'suite';
  node.setPluginData('suite', key);
  from.node.parent.appendChild(node);
  node.x = from.node.x;
  node.y = from.node.y + from.node.height + 16;
  node.hyperlink = { type: 'NODE', value: to.node.id };
}

/** The reaction of a link: a step back, a dialog over the screen, or the next screen. */
function actionOf(link, to) {
  if (link.back) return { type: 'BACK' };
  return {
    type: 'NODE',
    destinationId: to.node.id,
    navigation: link.overlay ? 'OVERLAY' : 'NAVIGATE',
    transition: null,
    preserveScrollPosition: false,
  };
}

/** One flow starting point per flow and viewport, on its first screen, named after it. */
function startingPoints(frames, pages) {
  const starts = new Map(pages.map((p) => [p, []]));
  for (const entry of SC.index) {
    const flow = flowData(entry.key).page;
    const first = flow.sections[0].frames.filter(
      (f) => f.col === 0 && f.row === 0 && f.theme === 'light' && frames[f.key],
    );
    for (const spec of first) {
      const from = frames[spec.key];
      const name = flow.app + ' — ' + flow.flow + (first.length > 1 ? ' · ' + spec.viewport : '');
      starts.get(from.page).push({ nodeId: from.node.id, name: name });
    }
  }
  for (const page of pages) {
    if (starts.get(page).length) page.flowStartingPoints = starts.get(page);
  }
}

/** A see-through layer over the clicked box, above the content of the frame. */
function hotspot(frame, box, key) {
  const zone = figma.createRectangle();
  zone.name = 'Zone cliquable';
  zone.fills = [];
  zone.setPluginData('hotspot', key);
  frame.appendChild(zone);
  if (frame.layoutMode && frame.layoutMode !== 'NONE') zone.layoutPositioning = 'ABSOLUTE';
  zone.x = box[0];
  zone.y = box[1];
  zone.resize(size(box[2]), size(box[3]));
  return zone;
}

/** The layer at a path of child positions, or null when Figma's layers do not follow it. */
function layerOf(frame, path) {
  let node = frame;
  for (const i of path) node = node && node.children && node.children[i];
  return node || null;
}

/**
 * A reaction on each layer the scenario clicks. Figma links within one page only, which the
 * journeys are made for: a step left on another page gets a visible « Suite » label instead.
 */
async function prototype(pages) {
  const frames = screenFrames(pages);
  const specs = [];
  for (const chunk of state.chunks) {
    for (const page of chunk.pages) {
      for (const section of page.sections) {
        for (const spec of section.frames) if (spec.link) specs.push(spec);
      }
    }
  }
  let links = 0;
  let apart = 0;
  let shared = 0;
  for (const page of pages) {
    for (const old of page.findAll(
      (n) => !!(n.getPluginData('suite') || n.getPluginData('hotspot')),
    ))
      old.remove();
  }
  for (const spec of specs) {
    const from = frames[spec.key];
    if (!from) continue;
    const taken = new Map();
    const zones = [];
    for (const link of [spec.link].concat(spec.more || [])) {
      const to = frames[link.to];
      if (!to) continue;
      if (from.page !== to.page) {
        await suite(from, to, spec.key);
        apart += 1;
        continue;
      }
      const node = link.zone ? null : layerOf(from.node, link.path);
      if (node && !taken.has(node)) taken.set(node, actionOf(link, to));
      else if (link.box) zones.push({ box: link.box, action: actionOf(link, to) });
      else shared += 1;
    }
    // The smallest zone goes on top; two transitions on one box keep the first.
    zones.sort((a, b) => b.box[2] * b.box[3] - a.box[2] * a.box[3]);
    const boxes = {};
    for (const zone of zones) {
      if (boxes[zone.box]) shared += 1;
      else taken.set(hotspot(from.node, zone.box, spec.key), zone.action);
      boxes[zone.box] = true;
    }
    for (const entry of Array.from(taken)) {
      await entry[0].setReactionsAsync([{ trigger: { type: 'ON_CLICK' }, actions: [entry[1]] }]);
      links += 1;
    }
  }
  startingPoints(frames, pages);
  if (links) log('Prototype : ' + links + ' liens.');
  if (shared) log(shared + ' transitions au même endroit qu’une autre, non posées (voir Écarts).');
  if (apart) log(apart + ' renvois « → Suite » vers un écran d’une autre page.');
}

// ---- Contents and écarts ------------------------------------------------------------------

async function row(cells, weight) {
  const line = stack(cells[0], true, 24);
  const widths = [520, 360, 120];
  for (let i = 0; i < cells.length; i++) {
    const text = await label(cells[i], weight, 14);
    text.resize(widths[i], 20);
    text.textAutoResize = 'HEIGHT';
    line.appendChild(text);
  }
  return line;
}

async function summaryPage(target, targets) {
  await openUnit(target);
  const box = await card(target, 'Pages', 'Pages', 'Cliquer un nom ouvre la page.');
  const table = stack('Tableau des pages', false, 12);
  table.appendChild(await row(['Page', 'Contenu', 'Écrans'], 700));
  let total = 0;
  for (const t of targets) {
    const unit = t.unit;
    if (unit.id === 'sommaire' || unit.separator) continue;
    const count = unit.flow ? unit.flow.frames : 0;
    total += count;
    const content = unit.flow
      ? unit.pageTitle
      : unit.group
        ? unit.group.components.length + ' composants'
        : '';
    const line = await row([unit.title, content, unit.flow ? String(count) : ''], 500);
    const own = t.page.children.filter((n) => n.getPluginData('unit') === unit.id);
    const first = own.find((n) => n.type === 'SECTION') || own[0];
    if (first) line.children[0].hyperlink = { type: 'NODE', value: first.id };
    table.appendChild(line);
  }
  table.appendChild(await row(['Total', flowPages().length + ' flux', String(total)], 700));
  box.appendChild(table);
  grid(target, [box]);
}

const screenEcarts = () =>
  SC.ecarts.map((e) => {
    const where = e.components.slice(0, 3).join(', ') + (e.components.length > 3 ? ', …' : '');
    return e.kind + ' ' + e.value + ' : ' + e.count + ' (' + where + ')';
  });

/**
 * The variant properties that change nothing on some rows: the neighbours across that property are
 * the same drawing.
 */
function maskedProps(component) {
  const main = component.variants.filter((v) => v.props.Exemple === undefined);
  if (!main.length) return [];
  const names = Object.keys(main[0].props);
  const lines = [];
  for (const prop of names) {
    const rows = {};
    for (const variant of main) {
      const key = names
        .filter((n) => n !== prop)
        .map((n) => variant.props[n])
        .join('|');
      (rows[key] = rows[key] || []).push(variant);
    }
    const all = Object.keys(rows)
      .map((key) => rows[key])
      .filter((row) => row.length > 1);
    const same = (row) => row.every((v) => v.node === row[0].node);
    const masked = all.filter(same);
    if (!masked.length) continue;
    if (masked.length === all.length) {
      lines.push(component.name + ' : « ' + prop + ' » ne change rien');
      continue;
    }
    const when = [];
    for (const other of names.filter((n) => n !== prop)) {
      const values = [];
      for (const row of all) {
        if (values.indexOf(row[0].props[other]) < 0) values.push(row[0].props[other]);
      }
      for (const value of values) {
        if (all.filter((row) => row[0].props[other] === value).every(same)) {
          when.push(other + ' = ' + value);
        }
      }
    }
    const where = when.length ? 'quand ' + when.join(', ') : 'dans ' + masked.length + ' cas';
    lines.push(component.name + ' : « ' + prop + ' » ne change rien ' + where);
  }
  return lines;
}

async function ecartsPage(target) {
  await openUnit(target);
  const own = DATA.ecarts.map((e) => e.kind + ' ' + e.value + ' : ' + e.count);
  const screens = SC.ecarts.length + ' écarts distincts.';
  grid(target, [
    await textCard(target, 'Écarts des composants', 'Composants', own, totalsLine() + '.'),
    await textCard(target, 'Écarts des écrans', 'Écrans', screenEcarts(), screens),
    await textCard(
      target,
      'Propriétés sans effet',
      'Propriétés sans effet',
      [].concat.apply([], DATA.components.map(maskedProps)),
      'Des variantes voisines sont identiques : le composant ne distingue pas ces valeurs.',
    ),
  ]);
}

/** What « Vérifier » measured on this file, as cards. */
async function measuredCards(target, report) {
  if (!report) {
    const none = ['La vérification n’a pas abouti : relancez « Vérifier ».'];
    return [await textCard(target, 'Fidélité mesurée', 'Fidélité mesurée', none)];
  }
  const totals = [
    summaryLine('Composants', report.totals.components),
    summaryLine('Écrans', report.totals.screens),
    screenLine(report.perScreen),
  ];
  const worst = report.worst.slice(0, 20).map((w) => w.offset + ' px — ' + w.where);
  return [
    await textCard(
      target,
      'Fidélité mesurée',
      'Fidélité mesurée',
      totals,
      'Boîtes comparées à la capture du navigateur, avec les polices de ce fichier.',
    ),
    await textCard(target, 'Plus grands écarts', 'Plus grands écarts', worst),
  ];
}

async function fidelityPage(target, report) {
  await openUnit(target);
  const measured = await measuredCards(target, report);
  const refused = Object.keys(state.refused).map((key) => key + ' : ' + state.refused[key]);
  grid(
    target,
    measured.concat([
      await textCard(
        target,
        'Réglages refusés',
        'Réglages d’instance refusés',
        refused,
        'Refusés par Figma pendant cette exécution.',
      ),
      await textCard(
        target,
        'Polices de remplacement',
        'Polices de remplacement',
        Object.keys(state.fallbacks),
      ),
      await textCard(target, 'Éléments ignorés', 'Éléments ignorés', DATA.skipped || []),
    ]),
  );
}

// ---- Screen chunks ------------------------------------------------------------------------

let chunkArrived = null;
const uiDocument = () =>
  typeof __uiFiles__ !== 'undefined' && __uiFiles__.main ? __uiFiles__.main : __html__;
const showWindow = () => figma.showUI(uiDocument(), { width: 420, height: 480 });

/** The embedded chunks, or those the chunk documents post, one after the other. */
async function loadChunks() {
  if (!SC.files) return SC.chunks;
  const chunks = [];
  for (let i = 0; i < SC.files.length; i++) {
    const arrived = new Promise((resolve) => (chunkArrived = resolve));
    figma.showUI(__uiFiles__[SC.files[i]], { visible: false });
    chunks.push(await arrived);
  }
  showWindow();
  for (const text of state.logs) figma.ui.postMessage({ type: 'log', text: text });
  log('Écrans chargés : ' + chunks.length + ' fichiers.');
  return chunks;
}

// ---- Run ----------------------------------------------------------------------------------

// The sandbox has no URL global. Host (a name, an IPv4 or [::1]), optional port and path: no
// space, user, query or fragment.
const ADDRESS =
  /^(https?:\/\/)?(\[::1\]|[a-z0-9\u00c0-\u024f.-]+)(:\d{1,5})?(\/[a-z0-9\u00c0-\u024f._~%!$&'()*+,;=:@/-]*)?$/i;

/** A name made of non-empty labels, none starting or ending with a hyphen. */
const validHost = (host) =>
  host === '[::1]' || host.split('.').every((label) => label && !/^-|-$/.test(label));

/** This machine or the store network, where a Kilo server speaks plain http. */
function isLocal(host) {
  if (host === '[::1]' || host.toLowerCase() === 'localhost') return true;
  if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return false;
  const ip = host.split('.').map(Number);
  if (ip.some((n) => n > 255)) return false;
  return (
    ip[0] === 127 ||
    ip[0] === 10 ||
    (ip[0] === 172 && ip[1] >= 16 && ip[1] <= 31) ||
    (ip[0] === 192 && ip[1] === 168)
  );
}

/**
 * "kilo.example.fr", "https://kilo.example.fr/storybook/" -> "https://kilo.example.fr". Without a
 * scheme a local host gets http, any other https. Empty stays empty (relative links). Null when it
 * is not an http(s) address: without a scheme the host must have a dot (or be local), so that a
 * mistyped "https//…" is refused.
 */
function originOf(input) {
  const text = String(input || '').trim();
  if (!text) return '';
  const m = ADDRESS.exec(text);
  if (!m || !validHost(m[2]) || (m[3] && Number(m[3].slice(1)) > 65535)) return null;
  const local = isLocal(m[2]);
  if (!m[1] && !local && m[2].indexOf('.') < 0) return null;
  const path = (m[4] || '')
    .replace(/\/+$/, '')
    .replace(/\/storybook$/i, '')
    .replace(/\/+$/, '');
  const scheme = m[1] ? m[1].toLowerCase() : local ? 'http://' : 'https://';
  return scheme + m[2] + (m[3] || '') + path;
}

const BAD_ADDRESS =
  'Adresse non valide : saisissez une adresse comme https://kilo.example.fr, sans espace, ou ' +
  'laissez le champ vide. Rien n’a été modifié.';

const saved = () => {
  try {
    return JSON.parse(figma.root.getPluginData('build')) || {};
  } catch {
    return {};
  }
};

const save = (build) => figma.root.setPluginData('build', JSON.stringify(build));

/** The variants of the component sets kept from an interrupted run. */
function collectSets(pages) {
  for (const page of pages) {
    const [slot] = page.findAll((n) => n.type === 'COMPONENT' && !!n.getPluginData('slot'));
    if (slot) state.slot = slot;
    for (const set of page.findAll((n) => n.type === 'COMPONENT_SET')) {
      const byKey = {};
      for (const variant of set.children) {
        const props = {};
        for (const part of variant.name.split(', ')) {
          const at = part.indexOf('=');
          props[part.slice(0, at)] = part.slice(at + 1);
        }
        byKey[variantKey(props)] = variant;
      }
      const name = set.getPluginData('component');
      state.sets[name] = Object.assign(state.sets[name] || {}, byKey);
    }
  }
}

/** Rebuilt on every run: they sum up the rest. */
const SUMMARIES = ['cover', 'sommaire', 'ecarts', 'fidelity'];

async function run(confirm, storybook) {
  const before = saved();
  const resumable = before.key === DATA.meta.sources && !before.complete && before.done;
  if (ownPages().length && !resumable && !(await confirm())) {
    log('Annulé : rien n’a été modifié.');
    return null;
  }
  // Fails here, before any variable or style is touched, when there is no page to write to.
  const plan = await preparePages();
  const resume = resumable && before.starter === plan.starter && !plan.unused.length;
  let done = resume ? before.done : [];
  // Instances follow their component: a component left to build rebuilds them all, and the screens.
  if (plan.targets.some((t) => t.unit.group && done.indexOf(t.unit.id) < 0))
    done = done.filter((id) => id.indexOf('found:') === 0 && id !== 'found:icons');
  state.chunks = await loadChunks();
  state.sets = {};
  state.slot = null;
  state.refused = {};
  state.fonts = await figma.listAvailableFontsAsync();
  await figma.loadFontAsync(FALLBACK_FONT);
  state.loaded[FALLBACK_FONT.family + '/' + FALLBACK_FONT.style] = true;
  state.storybook = storybook;
  figma.root.setPluginData('domain', state.storybook);
  await buildVariables();
  await buildStyles();

  const build = { key: DATA.meta.sources, starter: plan.starter, done: done, complete: false };
  save(build);
  await emptyPages(plan.pages, done);
  // Own pages in order, after the pages that are not the plugin's.
  for (const page of plan.pages) figma.root.appendChild(page);
  // The empty « Page 1 » of a new file would stand above the cover: it goes last.
  for (const page of figma.root.children.slice()) {
    if (page.name !== 'Page 1' || page.getPluginData(MARK)) continue;
    await page.loadAsync();
    if (!page.children.length) figma.root.appendChild(page);
  }
  await figma.setCurrentPageAsync(plan.pages[0]);
  for (const page of plan.unused) page.remove();
  if (done.length) {
    collectSets(plan.pages);
    log('Reprise : ' + done.length + ' parties déjà construites sont conservées.');
  }

  // Components and screens first: the cover, contents and écarts pages come last.
  const byId = (id) => plan.targets.find((t) => t.unit.id === id);
  const work = plan.targets.filter((t) => SUMMARIES.indexOf(t.unit.id) < 0 && !t.unit.separator);
  // The picture gallery shows instances: it is built after the components, before the screens.
  const gallery = work.findIndex((t) => t.unit.id === 'found:icons');
  const moved = work.splice(gallery, 1)[0];
  const firstFlow = work.findIndex((t) => t.unit.flow);
  work.splice(firstFlow < 0 ? work.length : firstFlow, 0, moved);
  const total = work.length + SUMMARIES.length;
  const progress = (n, text) =>
    figma.ui.postMessage({ type: 'progress', done: n, total: total, label: text });
  // Where the next node of a unit goes: below the rest, ignoring the nested cards that wait.
  const freeLine = (target) => {
    const waiting = Object.keys(built).map((name) => built[name]);
    return bottom({ children: target.page.children.filter((c) => waiting.indexOf(c) < 0) });
  };
  const built = {};
  let sets = 0;
  let step = 0;
  const start = async (id, make) => {
    const target = byId(id);
    if (done.indexOf(id) >= 0) return;
    target.y = freeLine(target);
    await make(target);
  };
  await start('cover', coverPage);
  await start('journal', journalPage);
  for (const name of NESTED) {
    const target = work.find(
      (t) =>
        t.unit.group && t.unit.group.components.indexOf(name) >= 0 && done.indexOf(t.unit.id) < 0,
    );
    if (!target) continue;
    const component = DATA.components.find((c) => c.name === name);
    built[name] = await componentCard(target, component);
    built[name].y = -built[name].height - DOC.gap;
  }
  for (const target of work) {
    const unit = target.unit;
    if (unit.id === 'journal') continue;
    progress(step++, unit.title);
    if (done.indexOf(unit.id) >= 0) {
      if (unit.group) sets += unit.group.components.length;
      continue;
    }
    target.y = freeLine(target);
    if (unit.section === 'found') await foundationPage(target);
    else if (unit.group) {
      await openUnit(target);
      const cards = [];
      for (const name of unit.group.components) {
        const component = DATA.components.find((c) => c.name === name);
        cards.push(built[name] || (await componentCard(target, component)));
        delete built[name];
        sets += 1;
        log(sets + '/' + DATA.components.length + ' ' + name);
        await tick();
      }
      grid(target, cards);
    } else {
      await flowUnit(target);
      log('Écrans : ' + unit.title + ' (' + unit.flow.frames + ')');
    }
    done.push(unit.id);
    save(build);
    await tick();
  }
  await prototype(plan.pages);
  await start('ecarts', ecartsPage);
  // Measured before the report page, which shows the figures.
  progress(total, 'Vérification');
  let report = null;
  try {
    report = await verify(false);
  } catch (error) {
    log('Vérification impossible : ' + (error && error.message ? error.message : error));
  }
  await start('fidelity', (target) => fidelityPage(target, report));
  await start('sommaire', (target) => summaryPage(target, plan.targets));
  for (const page of plan.pages) {
    restack(page, plan.targets);
    orderForPanel(page);
  }
  build.complete = true;
  save(build);
  progress(total, 'Terminé');

  const fallbacks = Object.keys(state.fallbacks);
  if (fallbacks.length) log('Polices de remplacement pour : ' + fallbacks.join(', '));
  const refused = Object.keys(state.refused);
  if (refused.length) {
    const list = refused.map((key) => key + ' ' + state.refused[key]).join(', ');
    log('Réglages d’instance refusés par Figma : ' + list + '.');
  }
  const screens = SC.index.reduce((a, p) => a + p.frames, 0);
  const counted = screens ? ' composants, ' + screens + ' écrans, ' : ' composants, ';
  log('Terminé : ' + sets + counted + totalsLine() + '.');
  return { sets: sets, fallbacks: fallbacks };
}

/** « Vérifier » on a file built earlier. */
async function verifyOnDemand() {
  try {
    await verify(true);
  } catch (error) {
    log('Erreur : ' + (error && error.message ? error.message : error));
  }
  figma.ui.postMessage({ type: 'done' });
}

let answer = null;
const askReplace = () =>
  new Promise((resolve) => {
    answer = resolve;
    figma.ui.postMessage({ type: 'confirm' });
  });

showWindow();
// The address given last time, in this file.
figma.ui.postMessage({ type: 'init', domain: figma.root.getPluginData('domain') });
figma.ui.onmessage = async (message) => {
  if (message.type === 'confirm' && answer) answer(message.ok);
  if (message.type === 'chunk' && chunkArrived) chunkArrived(message.data);
  if (message.type === 'verify') await verifyOnDemand();
  if (message.type !== 'build') return;
  const storybook = originOf(message.domain);
  if (storybook === null) {
    figma.ui.postMessage({ type: 'invalid', text: BAD_ADDRESS });
    figma.ui.postMessage({ type: 'done' });
    return;
  }
  try {
    await run(askReplace, storybook);
  } catch (error) {
    log('Erreur : ' + (error && error.message ? error.message : error));
    figma.notify('La construction a échoué, voir le journal.', { error: true });
  }
  figma.ui.postMessage({ type: 'done' });
};
