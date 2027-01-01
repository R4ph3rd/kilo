// Variant axes from the component props (TypeScript types) and the variant plan of a component.
import { resolve } from 'node:path';
import ts from 'typescript';
import { EXAMPLE } from './variants-names.mjs';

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
    // `defaultChecked` is the uncontrolled form of `checked`: one property, not two that disagree.
    const names = new Set(axes.map((a) => a.prop));
    const single = axes.filter((a) => {
      const base = /^default([A-Z].*)$/.exec(a.prop);
      return !base || !names.has(base[1][0].toLowerCase() + base[1].slice(1));
    });
    // The choice of an icon is not a variant: it is an instance swap on the nested icon.
    for (const a of single) if (name !== 'Icon' && /^icon/.test(a.prop)) a.swap = true;
    return { name, file, axes: single };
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

/** Above this many combinations a matrix is not drawn whole (see `matrixPlan`). */
export const MATRIX_CAP = 320;

const argsOf = (axis, value) => (axis.kind === 'boolean' ? value === 'true' : value);

/**
 * The first renders of a component: one per story (up to maxStories), then each value of each axis
 * applied alone to the first story, which tells whether that value draws anything.
 * @param stories {{id, name, args}[]}
 */
export function planVariants(stories, axes, { maxStories = 60 } = {}) {
  const picked = stories.slice(0, maxStories);
  const variantAxes = axes.filter((a) => !a.swap);
  const single = variantAxes.length === 1;
  const plan = picked.map((st) => {
    const props = {};
    for (const a of variantAxes) props[a.prop] = valueOf(a, st.args);
    return { story: st.id, name: clean(st.name), args: null, axis: null, props };
  });
  const base = plan[0];
  if (!base) return plan;
  for (const axis of variantAxes) {
    if (!single && axis.values.length > BIG_UNION) continue;
    for (const value of axis.values) {
      if (value === base.props[axis.prop]) continue;
      plan.push({
        story: base.story,
        name: base.name,
        args: { [axis.prop]: argsOf(axis, value) },
        axis: axis.prop,
        props: { ...base.props, [axis.prop]: clean(value) },
      });
    }
  }
  return plan;
}

/**
 * The combinations left to render for a whole matrix of the values that draw something, given the
 * probes. Too large a product keeps the probes only.
 * @param probes renders of `planVariants`, each with `draws` (what it looks like, comparable)
 */
export function matrixPlan(probes, axes, { cap = MATRIX_CAP } = {}) {
  const base = probes[0];
  if (!base) return [];
  const useful = [];
  for (const axis of axes.filter((a) => !a.swap)) {
    const values = probes
      .filter((p) => p.axis === axis.prop && p.draws !== base.draws)
      .map((p) => p.props[axis.prop]);
    // A story may show that a value draws something the first story cannot (no icon to colour).
    for (const p of probes)
      if (!p.axis && p.draws !== base.draws && p.props[axis.prop] !== base.props[axis.prop])
        values.push(p.props[axis.prop]);
    const own = [base.props[axis.prop], ...values.filter((v) => axis.values.includes(v))];
    if (new Set(own).size > 1) useful.push({ axis, values: [...new Set(own)] });
  }
  if (useful.reduce((a, u) => a * u.values.length, 1) > cap) return [];
  let combos = [{}];
  for (const { axis, values } of useful)
    combos = combos.flatMap((c) => values.map((v) => ({ ...c, [axis.prop]: v })));
  const done = new Set(
    probes
      .filter((p) => p === base || p.axis)
      .map((p) => useful.map((u) => p.props[u.axis.prop]).join('|')),
  );
  return combos
    .filter((c) => !done.has(useful.map((u) => c[u.axis.prop]).join('|')))
    .map((c) => {
      const args = {};
      for (const { axis } of useful)
        if (c[axis.prop] !== base.props[axis.prop]) args[axis.prop] = argsOf(axis, c[axis.prop]);
      return {
        story: base.story,
        name: base.name,
        args,
        axis: '*',
        props: { ...base.props, ...c },
      };
    });
}

export { EXAMPLE };

/**
 * From renders to the variants of a component: the real props, every value of which draws something,
 * and apart from them the stories that show other content, each once.
 * @param renders {props, name, axis, node}[], the first story first; `node` is what is drawn
 * @returns {{variants: {props, node, cls}[], inert: string[]}} main variants have the props as
 *   properties, examples have `Exemple` only
 */
export function finalizeVariants(renders) {
  const base = renders[0];
  if (!base) return { variants: [], inert: [] };
  const axes = Object.keys(base.props);
  const key = (props, names = axes) => names.map((n) => `${n}=${props[n]}`).join(', ');
  const matrix = new Map();
  for (const r of [base, ...renders.filter((x) => x.axis)])
    if (!matrix.has(key(r.props))) matrix.set(key(r.props), r);
  let main = [...matrix.values()];
  let live = axes.slice();
  const inert = [];
  // A value that never draws anything else than the base value does is not a value.
  for (let again = true; again;) {
    again = false;
    for (const axis of live) {
      const values = [...new Set(main.map((r) => r.props[axis]))];
      const byKey = new Map(main.map((r) => [key(r.props, live), r]));
      const dead = values.filter(
        (v) =>
          v !== base.props[axis] &&
          main
            .filter((r) => r.props[axis] === v)
            .every((r) => {
              const twin = byKey.get(key({ ...r.props, [axis]: base.props[axis] }, live));
              return twin && twin.node === r.node;
            }),
      );
      if (dead.length) {
        main = main.filter((r) => !dead.includes(r.props[axis]));
        again = true;
      }
      if (values.length - dead.length < 2) {
        live = live.filter((a) => a !== axis);
        inert.push(axis);
        again = true;
        break;
      }
    }
  }
  if (!live.length) main = [];
  const seen = new Set(main.map((r) => r.node));
  const names = new Set();
  const examples = [];
  for (const r of renders.filter((x) => !x.axis)) {
    if (seen.has(r.node)) continue;
    seen.add(r.node);
    let name = r.name;
    for (let n = 2; names.has(name); n++) name = `${r.name} ${n}`;
    names.add(name);
    examples.push({ ...r, props: { [EXAMPLE]: name } });
  }
  const pick = (r, props) => ({ props, node: r.node, cls: r.cls || [] });
  return {
    variants: [
      ...main.map((r) => pick(r, Object.fromEntries(live.map((a) => [a, r.props[a]])))),
      ...examples.map((r) => pick(r, r.props)),
    ],
    inert,
  };
}

/** Property name -> its values, in the order they appear. */
export function propertiesOf(variants) {
  const out = {};
  for (const v of variants)
    for (const [k, value] of Object.entries(v.props)) {
      out[k] = out[k] || [];
      if (!out[k].includes(value)) out[k].push(value);
    }
  return out;
}
