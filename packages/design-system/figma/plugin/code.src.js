/* global figma, __html__, __uiFiles__, DATA, setTimeout, verify */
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
  // Fill and hug last: changing a text's resizing mode would undo them.
  const list = ops || [];
  for (const op of list.filter((o) => !o.x).concat(list.filter((o) => o.x))) {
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
    if (Math.abs((width ? instance.width : instance.height) - (width ? data.w : data.h)) <= 1)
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

/** Every unit of the file, in order: one per page on a paid plan, grouped on three pages else. */
function units() {
  const list = [
    { id: 'cover', title: '00 Couverture', starter: 0 },
    { id: 'sommaire', title: '01 Sommaire', starter: 0 },
    { id: 'foundations', title: '02 Fondations', starter: 0 },
  ];
  for (const group of DATA.pages) {
    list.push({
      id: 'comp:' + group.name,
      title: '03 Composants — ' + group.name,
      starter: 1,
      group: group,
    });
  }
  for (const flow of flowPages()) {
    list.push({ id: 'flow:' + flow.key, title: flow.title, starter: 2, flow: flow });
  }
  list.push({ id: 'ecarts', title: '90 Écarts', starter: 0 });
  return list;
}

/** @returns {{starter, targets: {unit, page}[], unused}} */
async function preparePages() {
  const list = units();
  const claimed = claimPages(list.length);
  let pages = claimed.pages;
  if (!pages.length) throw new Error(NO_PAGE);
  const starter = pages.length < list.length;
  const unused = claimed.unused;
  if (starter) {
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
  const targets = list.map((unit, i) => ({
    unit: unit,
    page: starter ? at(unit.starter) : pages[i],
  }));
  pages.forEach((page, i) => {
    page.name = starter ? STARTER_PAGES[i] : list[i].title;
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

async function coverPage(target) {
  const meta = DATA.meta;
  place(target, await label(meta.name + ' : design system', 800, 64, 'Bricolage Grotesque'));
  place(target, await label('Version ' + meta.version, 600, 22));
  place(target, await label('Généré le ' + meta.date, 500, 18));
  const url = storybookUrl(meta.storybook);
  const link = await label('Storybook : ' + url, 500, 18);
  if (state.storybook) link.hyperlink = { type: 'URL', value: url };
  place(target, link, 48);
  const reading = [
    'Comment lire ce fichier :',
    'Sommaire : toutes les pages, avec un lien et le nombre d’écrans.',
    'Fondations puis Composants : variables, styles et ensembles de variantes.',
    'Caisse, Boutique, Lanceur serveur : une page par flux, les étapes de gauche à droite,',
    'les variantes d’état en dessous. Nom d’un écran : flux.étape Écran — état.',
    'Le mode présentation suit les clics du parcours.',
  ];
  place(target, await label(reading.join('\n'), 500, 16), 48);
  place(target, await label('Écarts (valeurs sans jeton) : ' + totalsLine(), 700, 22));
  const kinds = Object.keys(DATA.totals.byKind).map((kind) => {
    const t = DATA.totals.byKind[kind];
    return kind + ' : ' + t.distinct + ' (' + t.occurrences + '). ' + (KINDS[kind] || '');
  });
  place(target, await label(kinds.join('\n') || 'Aucun', 600, 14));
  const lines = DATA.ecarts.slice(0, 80).map((e) => e.kind + ' ' + e.value + ' : ' + e.count);
  if (DATA.ecarts.length > 80)
    lines.push('… liste complète dans kilo-ds.json (' + DATA.ecarts.length + ')');
  place(target, await label(lines.join('\n'), 500, 14));
}

async function swatches(modeName, modeId, colours) {
  const board = stack('Couleurs ' + modeName, false, 8);
  board.paddingTop = 16;
  board.paddingBottom = 16;
  board.paddingLeft = 16;
  board.paddingRight = 16;
  if (modeId) board.setExplicitVariableModeForCollection(state.collections.Couleurs, modeId);
  board.fills = [solid({ v: 'bg' })];
  const title = await label(modeName, 700, 18);
  title.fills = [solid({ v: 'ink' })];
  board.appendChild(title);
  for (const v of colours.variables) {
    const row = stack(v.token, true, 12);
    const chip = figma.createRectangle();
    chip.resize(48, 48);
    chip.fills = [solid({ v: v.token })];
    row.appendChild(chip);
    const name = await label(v.name, 500, 14);
    name.fills = [solid({ v: 'ink' })];
    row.appendChild(name);
    board.appendChild(row);
  }
  return board;
}

async function tokensPage(target) {
  const colours = DATA.tokens.collections.find((c) => c.name === 'Couleurs');
  const collection = state.collections.Couleurs;
  const boards = stack('Couleurs', true, 24);
  for (const mode of collection.modes)
    boards.appendChild(await swatches(mode.name, mode.modeId, colours));
  place(target, boards, 48);

  const scale = stack('Échelle typographique', false, 16);
  for (const spec of DATA.tokens.textStyles) {
    const sample = await label(
      spec.name + ' : 0,742 kg, 6,30 €/kg',
      spec.weight,
      spec.size,
      spec.family,
    );
    await sample.setTextStyleIdAsync(state.textStyles[spec.name].id);
    scale.appendChild(sample);
  }
  place(target, scale, 48);

  const groups = [
    [
      'Espacements',
      (node, v) => node.setBoundVariable('width', state.variables['Espacements/' + v.name]),
    ],
    [
      'Rayons',
      (node, v) =>
        RADII.forEach((r) => node.setBoundVariable(r, state.variables['Rayons/' + v.name])),
    ],
    [
      'Cibles tactiles',
      (node, v) => node.setBoundVariable('height', state.variables['Cibles tactiles/' + v.name]),
    ],
  ];
  for (const group of groups) {
    const spec = DATA.tokens.collections.find((c) => c.name === group[0]);
    const board = stack(group[0], false, 8);
    for (const v of spec.variables) {
      const row = stack(v.token, true, 12);
      const sample = figma.createRectangle();
      sample.resize(
        group[0] === 'Espacements' ? size(v.values[0]) : 64,
        group[0] === 'Espacements' ? 16 : 64,
      );
      sample.fills = [solid({ v: 'lilac-soft' })];
      group[1](sample, v);
      row.appendChild(sample);
      row.appendChild(await label(v.name + ' : ' + v.values[0], 500, 14));
      board.appendChild(row);
    }
    place(target, board, 48);
  }

  const shadows = stack('Ombres', true, 48);
  for (const spec of DATA.tokens.effectStyles) {
    const item = stack(spec.token, false, 8);
    const card = figma.createFrame();
    card.resize(160, 96);
    card.fills = [solid({ v: 'surface' })];
    await card.setEffectStyleIdAsync(state.effectStyles[spec.token].id);
    item.appendChild(card);
    item.appendChild(await label(spec.name, 500, 14));
    shadows.appendChild(item);
  }
  place(target, shadows);
}

function variantName(component, variant) {
  return Object.keys(component.properties)
    .filter((key) => variant.props[key] !== undefined)
    .map((key) => key + '=' + variant.props[key])
    .join(', ');
}

/** Stories that show other content than the props: a set of their own, so that nothing conflicts. */
const isExample = (variant) => variant.props.Exemple !== undefined;

/** Variants side by side in rows: combineAsVariants leaves them on top of each other. */
function layOutSet(set) {
  const gap = 32;
  let x = gap;
  let y = gap;
  let row = 0;
  let width = 0;
  for (const node of set.children) {
    if (x > gap && x + node.width > 2000) {
      x = gap;
      y += row + gap;
      row = 0;
    }
    node.x = x;
    node.y = y;
    x += node.width + gap;
    row = Math.max(row, node.height);
    width = Math.max(width, x);
  }
  set.resizeWithoutConstraints(size(width), size(y + row + gap));
}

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

/** Puts the title and the set of a component at the next free line of its page. */
function placeSet(target, built) {
  built.title.x = 0;
  built.title.y = target.y;
  target.y += built.title.height + 16;
  built.set.x = 0;
  built.set.y = target.y;
  target.y += built.set.height + 80;
  if (built.examples) {
    built.examples.x = 0;
    built.examples.y = target.y - 48;
    target.y += built.examples.height + 32;
  }
}

async function componentSet(target, component) {
  const title = await label(component.name, 700, 30, 'Bricolage Grotesque');
  title.setPluginData('unit', target.unit.id);
  target.page.appendChild(title);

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
    groups[isExample(variant) ? 1 : 0].push(node);
    byKey[variantKey(variant.props)] = node;
  }
  state.sets[component.name] = byKey;
  const sets = [];
  groups.forEach((nodes, i) => {
    if (!nodes.length) return;
    const set = figma.combineAsVariants(nodes, target.page);
    set.name = component.name + (i && groups[0].length ? ' · Exemples' : '');
    set.setPluginData('unit', target.unit.id);
    set.setPluginData('component', component.name);
    set.description = component.description + '\nStorybook : ' + storybookUrl(component.storyPath);
    if (state.storybook) set.documentationLinks = [{ uri: storybookUrl(component.storyPath) }];
    layOutSet(set);
    if (!i) attempt('propriété d’icône', () => iconProperties(set, component));
    sets.push(set);
  });
  return { title: title, set: sets[0], examples: sets[1] };
}

// ---- Screens ------------------------------------------------------------------------------

const GAP = { slot: 40, column: 120, row: 80, padding: 80, section: 200 };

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

/** Steps left to right, viewports side by side, state rows below their step. */
async function buildSection(title, frames, chunk) {
  const section = figma.createSection();
  section.name = title;
  const built = [];
  const widths = [];
  const heights = [];
  const cells = {};
  for (const spec of frames) {
    const node = await buildFrame(spec, chunk);
    section.appendChild(node);
    const cell = spec.col + ':' + spec.row;
    const offset = cells[cell] || 0;
    built.push({ spec: spec, node: node, offset: offset });
    cells[cell] = offset + node.width + GAP.slot;
    widths[spec.col] = Math.max(widths[spec.col] || 0, offset + node.width);
    heights[spec.row] = Math.max(heights[spec.row] || 0, node.height);
    await tick();
  }
  const starts = (sizes, gap) => {
    const out = [];
    let at = GAP.padding;
    for (let i = 0; i < sizes.length; i++) {
      out.push(at);
      at += (sizes[i] || 0) + gap;
    }
    out.push(at - gap + GAP.padding);
    return out;
  };
  const xs = starts(widths, GAP.column);
  const ys = starts(heights, GAP.row);
  for (const item of built) {
    item.node.x = xs[item.spec.col] + item.offset;
    item.node.y = ys[item.spec.row];
  }
  section.resizeWithoutConstraints(size(xs[xs.length - 1]), size(ys[ys.length - 1]));
  return section;
}

function flowData(key) {
  for (const chunk of state.chunks) {
    const page = chunk.pages.find((p) => p.key === key);
    if (page) return { page: page, chunk: chunk };
  }
  throw new Error('écrans manquants : ' + key);
}

async function flowUnit(target, starter) {
  const found = flowData(target.unit.flow.key);
  state.locals = { byNode: {}, list: [], names: {}, frame: '' };
  const sections = [];
  for (const sub of found.page.sections) {
    sections.push(await buildSection(sub.title, sub.frames, found.chunk));
  }
  const locals = state.locals.list.length ? localSection(state.locals.list) : null;
  if (!starter) {
    for (const section of sections) place(target, section, GAP.section);
    if (locals) place(target, locals, GAP.section);
    return;
  }
  // One section per flow, holding its sub-flows when there are several.
  let outer = sections[0];
  if (sections.length > 1) {
    outer = figma.createSection();
    let y = GAP.padding;
    let width = 0;
    for (const section of sections) {
      outer.appendChild(section);
      section.x = GAP.padding;
      section.y = y;
      y += section.height + GAP.row;
      width = Math.max(width, section.width);
    }
    outer.resizeWithoutConstraints(size(width + 2 * GAP.padding), size(y - GAP.row + GAP.padding));
  }
  outer.name = target.unit.title;
  place(target, outer, GAP.section);
  if (locals) place(target, locals, GAP.section);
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

/**
 * « On click, navigate to » on the layer the scenario clicks. Figma links within one page only: a
 * step on another page gets a visible « Suite » label with a link to it instead.
 */
async function prototype(pages) {
  const frames = screenFrames(pages);
  const starts = new Map(pages.map((p) => [p, []]));
  const reached = {};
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
  for (const page of pages) {
    for (const old of page.findAll((n) => n.type === 'TEXT' && !!n.getPluginData('suite')))
      old.remove();
  }
  for (const spec of specs) {
    const from = frames[spec.key];
    const to = frames[spec.link.to];
    if (!from || !to) continue;
    if (from.page !== to.page) {
      await suite(from, to, spec.key);
      apart += 1;
      continue;
    }
    let node = from.node;
    for (const i of spec.link.path) node = (node.children && node.children[i]) || node;
    await node.setReactionsAsync([
      {
        trigger: { type: 'ON_CLICK' },
        actions: [
          {
            type: 'NODE',
            destinationId: to.node.id,
            navigation: 'NAVIGATE',
            transition: null,
            preserveScrollPosition: false,
          },
        ],
      },
    ]);
    reached[spec.link.to] = true;
    links += 1;
  }
  for (const spec of specs) {
    const from = frames[spec.key];
    if (from && !reached[spec.key] && spec.link.path)
      starts.get(from.page).push({ nodeId: from.node.id, name: from.node.name });
  }
  for (const page of pages) {
    if (starts.get(page).length) page.flowStartingPoints = starts.get(page);
  }
  if (links) log('Prototype : ' + links + ' liens.');
  if (apart) log(apart + ' renvois « → Suite » vers un écran d’une autre page.');
}

// ---- Contents and écarts ------------------------------------------------------------------

async function row(cells, weight) {
  const line = stack(cells[0], true, 24);
  const widths = [520, 360, 120];
  for (let i = 0; i < cells.length; i++) {
    const text = await label(cells[i], weight, 14);
    text.textAutoResize = 'HEIGHT';
    text.resize(widths[i], 20);
    line.appendChild(text);
  }
  return line;
}

async function summaryPage(target, targets) {
  place(target, await label('Sommaire', 800, 48, 'Bricolage Grotesque'), 32);
  const table = stack('Tableau des pages', false, 12);
  table.appendChild(await row(['Page', 'Contenu', 'Écrans'], 700));
  let total = 0;
  for (const t of targets) {
    const unit = t.unit;
    if (unit.id === 'sommaire') continue;
    const count = unit.flow ? unit.flow.frames : 0;
    total += count;
    const content = unit.flow
      ? unit.flow.app + ' : ' + unit.flow.flow
      : unit.group
        ? unit.group.components.length + ' composants'
        : '';
    const line = await row([unit.title, content, unit.flow ? String(count) : ''], 500);
    const first = t.page.children.find((n) => n.getPluginData('unit') === unit.id);
    if (first) line.children[0].hyperlink = { type: 'NODE', value: first.id };
    table.appendChild(line);
  }
  table.appendChild(await row(['Total', flowPages().length + ' flux', String(total)], 700));
  place(target, table);
}

const screenEcarts = () =>
  SC.ecarts.map((e) => {
    const where = e.components.slice(0, 3).join(', ') + (e.components.length > 3 ? ', …' : '');
    return e.kind + ' ' + e.value + ' : ' + e.count + ' (' + where + ')';
  });

async function ecartsPage(target) {
  place(target, await label('Écarts', 800, 48, 'Bricolage Grotesque'), 32);
  place(target, await label('Composants : ' + totalsLine(), 700, 22));
  const own = DATA.ecarts.map((e) => e.kind + ' ' + e.value + ' : ' + e.count);
  place(target, await label(own.join('\n') || 'Aucun', 500, 14), 48);
  place(target, await label('Écrans : ' + SC.ecarts.length + ' écarts distincts', 700, 22));
  const lines = screenEcarts();
  place(target, await label(lines.join('\n') || 'Aucun', 500, 14));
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
const SUMMARIES = ['cover', 'sommaire', 'ecarts'];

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
    done = done.filter((id) => id === 'foundations');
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
  await figma.setCurrentPageAsync(plan.pages[0]);
  for (const page of plan.unused) page.remove();
  if (done.length) {
    collectSets(plan.pages);
    log('Reprise : ' + done.length + ' parties déjà construites sont conservées.');
  }

  // Components and screens first: the cover, contents and écarts pages come last.
  const work = plan.targets.filter((t) => SUMMARIES.indexOf(t.unit.id) < 0);
  const byId = (id) => plan.targets.find((t) => t.unit.id === id);
  const total = work.length + SUMMARIES.length;
  const progress = (n, text) =>
    figma.ui.postMessage({ type: 'progress', done: n, total: total, label: text });
  await coverPage(byId('cover'));
  let sets = 0;
  let step = 0;
  const built = {};
  for (const name of NESTED) {
    const target = work.find(
      (t) =>
        t.unit.group && t.unit.group.components.indexOf(name) >= 0 && done.indexOf(t.unit.id) < 0,
    );
    if (!target) continue;
    target.y = bottom(target.page);
    built[name] = await componentSet(
      target,
      DATA.components.find((c) => c.name === name),
    );
  }
  for (const target of work) {
    const unit = target.unit;
    progress(step++, unit.title);
    if (done.indexOf(unit.id) >= 0) {
      if (unit.group) sets += unit.group.components.length;
      continue;
    }
    // The nested sets wait out of the way until their turn.
    const waiting = Object.keys(built).map((name) => built[name]);
    target.y = bottom({
      children: target.page.children.filter(
        (c) => !waiting.some((b) => b.title === c || b.set === c || b.examples === c),
      ),
    });
    if (unit.id === 'foundations') await tokensPage(target);
    else if (unit.group) {
      for (const name of unit.group.components) {
        const component = DATA.components.find((c) => c.name === name);
        placeSet(target, built[name] || (await componentSet(target, component)));
        delete built[name];
        sets += 1;
        log(sets + '/' + DATA.components.length + ' ' + name);
        await tick();
      }
    } else {
      await flowUnit(target, plan.starter);
      log('Écrans : ' + unit.title + ' (' + unit.flow.frames + ')');
    }
    done.push(unit.id);
    save(build);
    await tick();
  }
  await prototype(plan.pages);
  const ecarts = byId('ecarts');
  ecarts.y = bottom(ecarts.page);
  await ecartsPage(ecarts);
  const summary = byId('sommaire');
  summary.y = bottom(summary.page);
  await summaryPage(summary, plan.targets);
  for (const page of plan.pages) {
    restack(page, plan.targets);
    orderForPanel(page);
  }
  build.complete = true;
  save(build);
  progress(total, 'Vérification');
  try {
    await verify(false);
  } catch (error) {
    log('Vérification impossible : ' + (error && error.message ? error.message : error));
  }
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
