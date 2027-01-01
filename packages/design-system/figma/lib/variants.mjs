// Variant axes from the component props (TypeScript types) and the variant plan of a component.
import { resolve } from 'node:path';
import ts from 'typescript';

/** Props that never change what is drawn. */
const IGNORED = new Set([
  'autoFocus',
  'dismissOnScrim',
  'priority',
  'multiple',
  'required',
  'children',
]);
/** DOM attributes a component inherits that do change its drawing. */
const INHERITED = new Set(['disabled', 'checked']);

/** Names of the runtime exports of the entry file that are components. */
function componentSymbols(checker, entry) {
  const mod = checker.getSymbolAtLocation(entry);
  return checker
    .getExportsOfModule(mod)
    .map((s) => ({
      name: s.name,
      symbol: s.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(s) : s,
    }))
    .filter(
      ({ name, symbol }) => /^[A-Z][a-z]/.test(name) && symbol.flags & ts.SymbolFlags.Function,
    );
}

function axisValues(checker, type) {
  const parts = (type.isUnion() ? type.types : [type]).filter(
    (t) => !(t.flags & (ts.TypeFlags.Undefined | ts.TypeFlags.Null)),
  );
  if (parts.length && parts.every((t) => t.flags & ts.TypeFlags.BooleanLike)) {
    return { kind: 'boolean', values: ['false', 'true'] };
  }
  if (parts.length > 1 && parts.every((t) => t.isStringLiteral())) {
    return { kind: 'union', values: parts.map((t) => t.value) };
  }
  return null;
}

/** Literal defaults written in the parameter destructuring: ({ variant = 'primary' }). */
function defaultsOf(decl) {
  const out = {};
  const param = decl.parameters[0];
  if (param && ts.isObjectBindingPattern(param.name)) {
    for (const el of param.name.elements) {
      const key = (el.propertyName || el.name).getText();
      const init = el.initializer;
      if (!init) continue;
      if (ts.isStringLiteralLike(init)) out[key] = init.text;
      if (init.kind === ts.SyntaxKind.TrueKeyword) out[key] = 'true';
      if (init.kind === ts.SyntaxKind.FalseKeyword) out[key] = 'false';
    }
  }
  return out;
}

/**
 * @returns {{name, file, axes: {prop, kind, values, fallback}[]}[]} one entry per exported component
 */
export function extractComponents(entryFile) {
  const entry = resolve(entryFile);
  const program = ts.createProgram([entry], {
    jsx: ts.JsxEmit.ReactJSX,
    strict: true,
    noEmit: true,
    skipLibCheck: true,
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    resolveJsonModule: true,
  });
  const checker = program.getTypeChecker();
  return componentSymbols(checker, program.getSourceFile(entry)).map(({ name, symbol }) => {
    const decl = symbol.valueDeclaration;
    const file = decl.getSourceFile().fileName;
    const axes = [];
    const param = decl.parameters && decl.parameters[0];
    if (param) {
      const defaults = defaultsOf(decl);
      const source = decl.getSourceFile().getText();
      for (const prop of checker.getTypeAtLocation(param).getProperties()) {
        if (IGNORED.has(prop.name)) continue;
        const d = prop.valueDeclaration || (prop.declarations && prop.declarations[0]);
        const own = d && !d.getSourceFile().fileName.includes('node_modules');
        const inherited =
          INHERITED.has(prop.name) &&
          (new RegExp(`\\b${prop.name}\\b`).test(source) ||
            /\{\.\.\.(p|rest|props)\}/.test(source));
        if (!own && !inherited) continue;
        const found = axisValues(checker, checker.getTypeOfSymbolAtLocation(prop, param));
        if (!found) continue;
        const fallback =
          defaults[prop.name] !== undefined
            ? defaults[prop.name]
            : found.kind === 'boolean'
              ? 'false'
              : 'none';
        axes.push({ prop: prop.name, ...found, fallback });
      }
    }
    return { name, file, axes };
  });
}

/** Figma forbids "=" and "," inside variant values. */
export const clean = (v) => String(v).replace(/[=,]/g, ' ').trim();

// An uncontrolled story sets `defaultChecked` where the prop is `checked`.
const valueOf = (axis, args) => {
  const initial = `default${axis.prop[0].toUpperCase()}${axis.prop.slice(1)}`;
  const v = args ? (args[axis.prop] ?? args[initial]) : undefined;
  return v === undefined || v === null ? axis.fallback : clean(v);
};

/** A longer union (icon names) is only expanded when it is the component's single axis. */
const BIG_UNION = 8;

/**
 * One variant per story (up to maxStories), then each remaining axis value applied to the first story.
 * Small axes come first so the cap never starves a boolean.
 * @param stories {{id, name, args}[]}
 */
export function planVariants(stories, axes, { maxStories = 40, max = 40 } = {}) {
  const picked = stories.slice(0, maxStories);
  const plan = picked.map((st) => {
    const props = { story: clean(st.name) };
    for (const a of axes) props[a.prop] = valueOf(a, st.args);
    return { story: st.id, args: null, axis: null, props };
  });
  const base = plan[0];
  if (!base) return plan;
  const single = axes.length === 1;
  const expanded = axes
    .filter((a) => single || a.values.length <= BIG_UNION)
    .sort((a, b) => a.values.length - b.values.length);
  // Screen states add stories: they never crowd out the prop values.
  const limit = single ? picked.length + axes[0].values.length : Math.max(max, picked.length + 28);
  for (const axis of expanded) {
    for (const value of axis.values) {
      if (plan.length >= limit) return plan;
      if (value === base.props[axis.prop]) continue;
      plan.push({
        story: base.story,
        args: { [axis.prop]: axis.kind === 'boolean' ? value === 'true' : value },
        axis: axis.prop,
        props: { ...base.props, [axis.prop]: clean(value) },
      });
    }
  }
  return plan;
}

/** Drops the axes whose overrides all drew exactly the base story (and their variants). */
export function dropInertAxes(variants) {
  const base = variants[0];
  const inert = new Set();
  const axes = new Set(variants.map((v) => v.axis).filter(Boolean));
  for (const axis of axes) {
    if (variants.filter((v) => v.axis === axis).every((v) => v.node === base.node)) inert.add(axis);
  }
  const moved = new Set(
    variants
      .filter((v) => !v.axis)
      .flatMap((v) => Object.keys(v.props).filter((k) => v.props[k] !== base.props[k])),
  );
  const kept = variants.filter((v) => !inert.has(v.axis));
  // A property whose value never varies and never draws anything is noise.
  for (const axis of inert) {
    if (!moved.has(axis)) for (const v of kept) delete v.props[axis];
  }
  return { variants: kept, inert: [...inert].filter((a) => !moved.has(a)) };
}
