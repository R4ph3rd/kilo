/* global queueMicrotask */
// Minimal in-repo stand-in for the Figma plugin API used by plugin/code.src.js.
// It enforces the constraints that make real plugins throw (fonts not loaded, invalid bindings,
// absolute positioning outside auto layout, variants on mismatched properties).

const BINDABLE = new Set([
  'width',
  'height',
  'itemSpacing',
  'counterAxisSpacing',
  'paddingTop',
  'paddingRight',
  'paddingBottom',
  'paddingLeft',
  'topLeftRadius',
  'topRightRadius',
  'bottomLeftRadius',
  'bottomRightRadius',
]);
const TEXT_BINDABLE = new Set(['fontSize', 'lineHeight', 'fontWeight']);
const AUTO_ONLY = new Set([
  'itemSpacing',
  'paddingTop',
  'paddingRight',
  'paddingBottom',
  'paddingLeft',
]);

const fail = (message) => {
  throw new Error(`fake figma: ${message}`);
};

export function createFakeFigma({
  fonts = defaultFonts(),
  maxModes = 4,
  maxPages = Infinity,
} = {}) {
  const calls = {};
  const count = (name) => (calls[name] = (calls[name] || 0) + 1);
  const loaded = new Set();
  let ids = 0;

  class Node {
    constructor(type) {
      this.id = `n${++ids}`;
      this.type = type;
      this.name = type;
      this.children = type === 'TEXT' || type === 'RECTANGLE' ? undefined : [];
      this.reactions = [];
      this.parent = null;
      this.x = 0;
      this.y = 0;
      this.width = 100;
      this.height = 100;
      this.data = {};
      this.boundVariables = {};
      this._fills = type === 'FRAME' ? [{ type: 'SOLID', color: { r: 1, g: 1, b: 1 } }] : [];
      this._layoutPositioning = 'AUTO';
      this.layoutMode = 'NONE';
      this.strokes = [];
      this.visible = true;
      this._sizing = ['FIXED', 'FIXED'];
    }
    set layoutSizingHorizontal(v) {
      this.sizing(0, v);
    }
    get layoutSizingHorizontal() {
      return this._sizing[0];
    }
    set layoutSizingVertical(v) {
      this.sizing(1, v);
    }
    get layoutSizingVertical() {
      return this._sizing[1];
    }
    sizing(axis, value) {
      const auto = (n) => !!n && !!n.layoutMode && n.layoutMode !== 'NONE';
      if (value === 'FILL' && !auto(this.parent)) fail('FILL needs an auto layout parent');
      if (value === 'HUG' && !auto(this) && this.type !== 'TEXT') fail('HUG needs auto layout');
      this._sizing = this._sizing.slice();
      this._sizing[axis] = value;
    }
    swapComponent(component) {
      if (this.type !== 'INSTANCE') fail('swapComponent is for instances');
      if (!component || component.type !== 'COMPONENT') fail('swap to a component');
      count('swapComponent');
      const fresh = component.createInstance();
      this.mainComponent = component;
      this.children = fresh.children.map((c) => Object.assign(c, { parent: this }));
      this.width = fresh.width;
      this.height = fresh.height;
    }
    rescale(factor) {
      if (!(factor > 0)) fail(`bad scale ${factor}`);
      const scale = (n) => {
        n.width *= factor;
        n.height *= factor;
        (n.children || []).forEach(scale);
      };
      scale(this);
    }
    set strokesIncludedInLayout(v) {
      if (this.layoutMode === 'NONE') fail('strokesIncludedInLayout needs auto layout');
      this._strokesIncluded = v;
    }
    get strokesIncludedInLayout() {
      return !!this._strokesIncluded;
    }
    get fills() {
      return this._fills;
    }
    set fills(v) {
      if (!Array.isArray(v)) fail('fills must be an array');
      this._fills = v;
    }
    get layoutPositioning() {
      return this._layoutPositioning;
    }
    set layoutPositioning(v) {
      if (v === 'ABSOLUTE' && (!this.parent || this.parent.layoutMode === 'NONE'))
        fail('ABSOLUTE needs an auto layout parent');
      this._layoutPositioning = v;
    }
    appendChild(child) {
      if (!this.children) fail(`${this.type} cannot have children`);
      if (this.type === 'INSTANCE' || this.inInstance()) fail('an instance keeps its layers');
      if (child.parent) child.parent.children.splice(child.parent.children.indexOf(child), 1);
      child.parent = this;
      this.children.push(child);
    }
    inInstance() {
      for (let n = this.parent; n; n = n.parent) if (n.type === 'INSTANCE') return true;
      return false;
    }
    createInstance() {
      if (this.type !== 'COMPONENT') fail('createInstance is for components');
      count('createInstance');
      const copy = (node) => {
        const out = Object.create(Object.getPrototypeOf(node));
        Object.assign(out, node, { id: `n${++ids}`, data: {}, parent: null, reactions: [] });
        if (node.children)
          out.children = node.children.map((c) => Object.assign(copy(c), { parent: out }));
        return out;
      };
      const instance = copy(this);
      instance.type = 'INSTANCE';
      instance.mainComponent = this;
      return instance;
    }
    async setReactionsAsync(reactions) {
      for (const { trigger, actions } of reactions) {
        if (trigger.type !== 'ON_CLICK') fail('unknown trigger');
        for (const action of actions) {
          if (action.type === 'BACK') continue;
          if (!['NAVIGATE', 'OVERLAY'].includes(action.navigation)) fail('unknown navigation');
          const to = byId(action.destinationId);
          if (!to || to.type !== 'FRAME') fail('destination must be a frame');
          if (!['PAGE', 'SECTION'].includes(to.parent.type)) fail('destination not top level');
          if (pageOf(to) !== pageOf(this)) fail('destination on another page');
        }
      }
      this.reactions = reactions;
    }
    resize(w, h) {
      if (this.inInstance() && this.type !== 'INSTANCE')
        fail('cannot resize a layer of an instance');
      if (!(w >= 0.01 && h >= 0.01)) fail(`bad size ${w}x${h}`);
      this.width = w;
      this.height = h;
    }
    resizeWithoutConstraints(w, h) {
      this.resize(w, h);
    }
    setBoundVariable(field, variable) {
      const textField = this.type === 'TEXT' && TEXT_BINDABLE.has(field);
      if (textField) needFont(this.fontName);
      else if (!BINDABLE.has(field)) fail(`cannot bind ${field}`);
      if (AUTO_ONLY.has(field) && this.layoutMode === 'NONE') fail(`${field} needs auto layout`);
      if (!variable || variable.resolvedType !== 'FLOAT') fail(`bad variable for ${field}`);
      this.boundVariables[field] = variable;
    }
    setExplicitVariableModeForCollection(collection, modeId) {
      if (!collection || !collection.modes.some((m) => m.modeId === modeId)) fail('unknown mode');
      this.mode = modeId;
    }
    async setEffectStyleIdAsync(id) {
      if (!styles.EFFECT.some((s) => s.id === id)) fail('unknown effect style');
      this.effectStyleId = id;
    }
    setPluginData(key, value) {
      this.data[key] = value;
    }
    getPluginData(key) {
      return this.data[key] || '';
    }
    async loadAsync() {
      if (this.type !== 'PAGE') fail('loadAsync is for pages');
    }
    remove() {
      if (this.parent) this.parent.children.splice(this.parent.children.indexOf(this), 1);
      this.parent = null;
    }
    findAll(predicate) {
      return (this.children || []).flatMap((c) => [
        ...(predicate(c) ? [c] : []),
        ...c.findAll(predicate),
      ]);
    }
  }

  const byId = (id) => [root, ...root.findAll(() => true)].find((n) => n.id === id);
  const pageOf = (node) => (node.type === 'PAGE' ? node : node.parent && pageOf(node.parent));

  class Text extends Node {
    constructor() {
      super('TEXT');
      this._fontName = { family: 'Inter', style: 'Regular' };
      this._characters = '';
    }
    get fontName() {
      return this._fontName;
    }
    set fontName(v) {
      needFont(v);
      this._fontName = v;
    }
    get characters() {
      return this._characters;
    }
    set characters(v) {
      needFont(this._fontName);
      this._characters = v;
      this.width = Math.max(1, v.length * 7);
      this.height = 18;
    }
    async setTextStyleIdAsync(id) {
      const style = styles.TEXT.find((s) => s.id === id);
      if (!style) fail('unknown text style');
      needFont(style.fontName);
      this.textStyleId = id;
    }
  }

  const needFont = (f) => {
    if (!loaded.has(`${f.family}/${f.style}`)) fail(`font not loaded ${f.family} ${f.style}`);
  };

  const styles = { TEXT: [], PAINT: [], EFFECT: [], GRID: [] };
  const createStyle = (kind) => () => {
    count(`create${kind}Style`);
    const style = { id: `s${++ids}`, name: '', type: kind };
    if (kind === 'TEXT') {
      let fontName = null;
      Object.defineProperty(style, 'fontName', {
        get: () => fontName,
        set: (v) => {
          needFont(v);
          fontName = v;
        },
      });
    }
    styles[kind].push(style);
    return style;
  };

  const collections = [];
  const variables = [];
  const root = new Node('DOCUMENT');
  const firstPage = new Node('PAGE');
  firstPage.name = 'Page 1';
  root.appendChild(firstPage);

  const figma = {
    calls,
    styles,
    collections,
    variableList: variables,
    root,
    currentPage: firstPage,
    messages: [],
    ui: {
      onmessage: null,
      postMessage: (m) => figma.messages.push(m),
    },
    showUI(html) {
      count('showUI');
      // A screen chunk document posts its data as soon as it runs.
      const script = /<script>\n([\s\S]*)\n<\/script>/.exec(html);
      if (!script) return;
      new Function('parent', script[1])({
        postMessage: (m) => queueMicrotask(() => figma.ui.onmessage(m.pluginMessage)),
      });
    },
    notify: () => count('notify'),
    closePlugin: () => count('closePlugin'),
    async listAvailableFontsAsync() {
      return fonts.map((fontName) => ({ fontName }));
    },
    async loadFontAsync(f) {
      count('loadFontAsync');
      if (!fonts.some((x) => x.family === f.family && x.style === f.style))
        fail(`no font ${f.family}`);
      loaded.add(`${f.family}/${f.style}`);
    },
    createPage() {
      count('createPage');
      if (root.children.length >= maxPages) fail('page limit');
      const page = new Node('PAGE');
      root.appendChild(page);
      return page;
    },
    async setCurrentPageAsync(page) {
      figma.currentPage = page;
    },
    createFrame: () => (count('createFrame'), new Node('FRAME')),
    createRectangle: () => (count('createRectangle'), new Node('RECTANGLE')),
    createSection() {
      count('createSection');
      const section = new Node('SECTION');
      figma.currentPage.appendChild(section);
      return section;
    },
    createText: () => (count('createText'), new Text()),
    createComponent: () => (count('createComponent'), new Node('COMPONENT')),
    createNodeFromSvg(svg) {
      count('createNodeFromSvg');
      if (!/^<svg[\s>]/.test(svg)) fail('not an svg');
      const frame = new Node('FRAME');
      const size = (k) => Number((svg.match(new RegExp(` ${k}="([\\d.]+)"`)) || [0, 24])[1]);
      frame.resize(Math.max(0.01, size('width')), Math.max(0.01, size('height')));
      frame.svg = svg;
      const vector = new Node('VECTOR');
      const paint = (attr) => {
        const m = svg.match(new RegExp(` ${attr}="#([0-9a-f]{6})"`));
        if (!m) return [];
        const at = (i) => parseInt(m[1].slice(i, i + 2), 16) / 255;
        return [{ type: 'SOLID', color: { r: at(0), g: at(2), b: at(4) } }];
      };
      vector.fills = paint('fill');
      vector.strokes = paint('stroke');
      vector.children = [];
      frame.appendChild(vector);
      return frame;
    },
    combineAsVariants(nodes, parent) {
      count('combineAsVariants');
      if (!nodes.length || nodes.some((n) => n.type !== 'COMPONENT')) fail('components only');
      const keys = (n) =>
        n.name
          .split(', ')
          .map((p) => p.split('=')[0])
          .join();
      if (nodes.some((n) => keys(n) !== keys(nodes[0]))) fail('variants disagree on properties');
      if (new Set(nodes.map((n) => n.name)).size !== nodes.length) fail('duplicate variant');
      const set = new Node('COMPONENT_SET');
      parent.appendChild(set);
      for (const n of nodes) set.appendChild(n);
      return set;
    },
    variables: {
      async getLocalVariableCollectionsAsync() {
        return collections.slice();
      },
      async getLocalVariablesAsync() {
        return variables.slice();
      },
      createVariableCollection(name) {
        count('createVariableCollection');
        const c = {
          id: `c${++ids}`,
          name,
          modes: [{ modeId: `m${++ids}`, name: 'Mode 1' }],
          renameMode(id, n) {
            this.modes.find((m) => m.modeId === id).name = n;
          },
          addMode(n) {
            if (this.modes.length >= maxModes) fail('mode limit');
            const modeId = `m${++ids}`;
            this.modes.push({ modeId, name: n });
            return modeId;
          },
        };
        collections.push(c);
        return c;
      },
      createVariable(name, collection, resolvedType) {
        count('createVariable');
        if (/[.{}]/.test(name)) fail(`invalid variable name ${name}`);
        if (variables.some((v) => v.name === name && v.variableCollectionId === collection.id))
          fail(`duplicate variable ${name}`);
        const variable = {
          id: `v${++ids}`,
          name,
          resolvedType,
          variableCollectionId: collection.id,
          values: {},
          setValueForMode(modeId, value) {
            if (!collection.modes.some((m) => m.modeId === modeId)) fail('unknown mode');
            const ok =
              resolvedType === 'COLOR'
                ? value && typeof value.r === 'number'
                : typeof value === (resolvedType === 'FLOAT' ? 'number' : 'string');
            if (!ok || Number.isNaN(value)) fail(`bad value for ${name}`);
            this.values[modeId] = value;
          },
        };
        variables.push(variable);
        return variable;
      },
      setBoundVariableForPaint(paint, field, variable) {
        count('setBoundVariableForPaint');
        if (paint.type !== 'SOLID' || field !== 'color') fail('paint binding');
        if (!variable || variable.resolvedType !== 'COLOR') fail('colour variable expected');
        return { ...paint, boundVariables: { color: { type: 'VARIABLE_ALIAS', id: variable.id } } };
      },
    },
    createTextStyle: createStyle('TEXT'),
    createPaintStyle: createStyle('PAINT'),
    createEffectStyle: createStyle('EFFECT'),
    createGridStyle: createStyle('GRID'),
    async getLocalTextStylesAsync() {
      return styles.TEXT.slice();
    },
    async getLocalPaintStylesAsync() {
      return styles.PAINT.slice();
    },
    async getLocalEffectStylesAsync() {
      return styles.EFFECT.slice();
    },
    async getLocalGridStylesAsync() {
      return styles.GRID.slice();
    },
  };
  return figma;
}

export function defaultFonts() {
  const weights = ['Light', 'Regular', 'Medium', 'SemiBold', 'Bold', 'ExtraBold', 'Black'];
  return [
    { family: 'Inter', style: 'Regular' },
    ...weights.map((style) => ({ family: 'Figtree', style })),
    ...weights.map((w) => ({
      family: 'Figtree',
      style: w === 'Regular' ? 'Italic' : `${w} Italic`,
    })),
    ...weights.map((w) => ({ family: 'Bricolage Grotesque', style: `SemiCondensed ${w}` })),
  ];
}
