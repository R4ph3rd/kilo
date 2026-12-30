/* global figma, __html__, DATA, setTimeout */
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

const state = {
  variables: {}, // "Collection/token" -> variable
  collections: {}, // name -> collection
  textStyles: {}, // style name -> style
  effectStyles: {}, // token -> style
  fonts: [],
  loaded: {},
  fallbacks: {},
  storybook: '', // "https://domain" once given in the plugin window, else links stay relative
};

const log = (text) => figma.ui.postMessage({ type: 'log', text: text });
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

async function applyFrame(node, data) {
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
    const child = await build(DATA.nodes[ref[0]]);
    node.appendChild(child);
    const absolute = !!ref[3];
    if (layout && absolute) child.layoutPositioning = 'ABSOLUTE';
    if (!layout || absolute) {
      child.x = ref[1];
      child.y = ref[2];
    }
  }
  // Set once the children are in: a hugging axis takes its size from them.
  if (layout && layout.hug) {
    if (layout.hug[0]) node.primaryAxisSizingMode = 'AUTO';
    if (layout.hug[1]) node.counterAxisSizingMode = 'AUTO';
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
  if (data.ml) {
    // A little slack: font metrics differ slightly between the browser and Figma.
    node.resize(size(data.w + 2), size(data.h));
    node.textAutoResize = 'HEIGHT';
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

function buildSvg(data) {
  const node = figma.createNodeFromSvg(DATA.svgs[data.i]);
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

async function build(data) {
  if (data.t === 'T') return buildText(data);
  if (data.t === 'S') return buildSvg(data);
  if (data.t === 'I') return buildImage(data);
  const node = figma.createFrame();
  node.name = data.n;
  await applyFrame(node, data);
  return node;
}

// ---- Pages --------------------------------------------------------------------------------

const ownPages = () => figma.root.children.filter((p) => p.getPluginData(MARK) === 'page');

const NO_PAGE =
  'Aucune page disponible : ce fichier a atteint la limite de pages de votre offre Figma. ' +
  'Créez un nouveau fichier dans vos brouillons, ou supprimez une page, puis relancez. ' +
  'Rien n’a été modifié.';

// One target per wanted page, found before anything else is written. The pages this plugin made
// earlier are reused first; missing ones are created. Figma does not tell the page limit, so the
// budget is what createPage accepts: beyond it, the remaining sections share the last page.
function preparePages(names) {
  const own = ownPages();
  const targets = [];
  for (let i = 0; i < names.length; i++) {
    let page = own[i];
    if (!page) {
      try {
        page = figma.createPage();
      } catch {
        if (!targets.length) throw new Error(NO_PAGE);
        break;
      }
      page.name = names[i];
      page.setPluginData(MARK, 'page');
    }
    targets.push({ page: page, name: names[i], y: 0 });
  }
  const last = targets[targets.length - 1];
  for (const name of names.slice(targets.length)) {
    log('Limite de pages atteinte : « ' + name + ' » est ajoutée à la page précédente.');
  }
  return {
    all: names.map((name, i) => targets[i] || last),
    unused: own.slice(targets.length),
  };
}

async function emptyPages(targets) {
  for (const target of targets) {
    // Pages of a dynamic-page plugin must be loaded before their content is read.
    await target.page.loadAsync();
    for (const child of target.page.children.slice()) child.remove();
    target.page.name = target.name;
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
    .map((key) => key + '=' + variant.props[key])
    .join(', ');
}

async function componentSet(target, component) {
  target.page.appendChild(await label(component.name, 700, 30, 'Bricolage Grotesque'));
  const title = target.page.children[target.page.children.length - 1];
  title.x = 0;
  title.y = target.y;
  target.y += title.height + 16;

  const nodes = [];
  for (const variant of component.variants) {
    const node = figma.createComponent();
    node.name = variantName(component, variant);
    await applyFrame(node, DATA.nodes[variant.node]);
    target.page.appendChild(node);
    nodes.push(node);
  }
  const set = figma.combineAsVariants(nodes, target.page);
  set.name = component.name;
  set.description = component.description + '\nStorybook : ' + storybookUrl(component.storyPath);
  if (state.storybook) set.documentationLinks = [{ uri: storybookUrl(component.storyPath) }];
  // combineAsVariants leaves the variants on top of each other: lay them out in rows.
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
  set.x = 0;
  set.y = target.y;
  target.y += set.height + 80;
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

async function run(confirm, storybook) {
  if (ownPages().length && !(await confirm())) {
    log('Annulé : rien n’a été modifié.');
    return null;
  }
  const names = ['Couverture', 'Tokens'].concat(DATA.pages.map((p) => p.name));
  // Fails here, before any variable or style is touched, when there is no page to write to.
  const pages = preparePages(names);
  state.fonts = await figma.listAvailableFontsAsync();
  await figma.loadFontAsync(FALLBACK_FONT);
  state.loaded[FALLBACK_FONT.family + '/' + FALLBACK_FONT.style] = true;
  state.storybook = storybook;
  figma.root.setPluginData('domain', state.storybook);
  await buildVariables();
  await buildStyles();

  await emptyPages(pages.all.filter((t, i) => pages.all.indexOf(t) === i));
  const cover = pages.all[0];
  await figma.setCurrentPageAsync(cover.page);
  await coverPage(cover);
  await tokensPage(pages.all[1]);
  let sets = 0;
  for (let i = 0; i < DATA.pages.length; i++) {
    const target = pages.all[i + 2];
    for (const name of DATA.pages[i].components) {
      const component = DATA.components.find((c) => c.name === name);
      await componentSet(target, component);
      sets += 1;
      log(sets + '/' + DATA.components.length + ' ' + name);
      await tick();
    }
  }
  // Own pages with no section left (a section was removed from the design system).
  for (const page of pages.unused) page.remove();

  const fallbacks = Object.keys(state.fallbacks);
  if (fallbacks.length) log('Polices de remplacement pour : ' + fallbacks.join(', '));
  log('Terminé : ' + sets + ' composants, ' + totalsLine() + '.');
  return { sets: sets, fallbacks: fallbacks };
}

let answer = null;
const askReplace = () =>
  new Promise((resolve) => {
    answer = resolve;
    figma.ui.postMessage({ type: 'confirm' });
  });

figma.showUI(__html__, { width: 420, height: 440 });
// The address given last time, in this file.
figma.ui.postMessage({ type: 'init', domain: figma.root.getPluginData('domain') });
figma.ui.onmessage = async (message) => {
  if (message.type === 'confirm' && answer) answer(message.ok);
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
