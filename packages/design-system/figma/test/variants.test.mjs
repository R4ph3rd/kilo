// @vitest-environment node
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  extractComponents,
  finalizeVariants,
  matrixPlan,
  planVariants,
  propertiesOf,
} from '../lib/variants.mjs';

let components;
const axes = (name) =>
  Object.fromEntries(components.find((c) => c.name === name).axes.map((a) => [a.prop, a]));

beforeAll(() => {
  components = extractComponents(resolve(import.meta.dirname, '../../src/index.ts'));
}, 60000);

describe('variant extraction from the component props', () => {
  it('reads union props with their defaults', () => {
    const button = axes('Button');
    expect(button.variant.values).toEqual(['primary', 'pay', 'secondary', 'ghost', 'danger']);
    expect(button.variant.fallback).toBe('primary');
    expect(button.size.values).toEqual(['md', 'lg', 'xl']);
    expect(button.loading.kind).toBe('boolean');
    expect(button.disabled.values).toEqual(['false', 'true']);
  });

  it('reads aliased unions and booleans, and ignores functions, numbers and text', () => {
    const tile = axes('ProductTile');
    expect(tile.stock.values).toEqual(['ok', 'low', 'out']);
    expect(Object.keys(tile)).toEqual(expect.arrayContaining(['pinned', 'selected', 'category']));
    expect(tile.price).toBeUndefined();
    expect(tile.name).toBeUndefined();
    expect(tile.onAdd).toBeUndefined();
  });

  it('covers every exported component and only components', () => {
    const names = components.map((c) => c.name);
    expect(names).toContain('AuditList');
    expect(names).not.toContain('eur');
    expect(names).not.toContain('MICROS_PER_EUR');
    expect(names).not.toContain('DEFAULT_NAV');
  });
});

describe('variant plan', () => {
  const list = [
    { prop: 'variant', kind: 'union', values: ['a', 'b'], fallback: 'a' },
    { prop: 'checked', kind: 'boolean', values: ['false', 'true'], fallback: 'false' },
  ];
  const stories = [{ id: 's--on', name: 'On', args: { defaultChecked: true } }];

  it('keeps one variant per story then applies each other value to the first story', () => {
    const plan = planVariants(stories, list);
    expect(plan.map((p) => p.props)).toEqual([
      { variant: 'a', checked: 'true' },
      { variant: 'b', checked: 'true' },
      { variant: 'a', checked: 'false' },
    ]);
    expect(plan[2].args).toEqual({ checked: false });
  });

  it('expands a long union only when it is the single axis, and never an icon choice', () => {
    const long = {
      prop: 'name',
      kind: 'union',
      values: Array.from({ length: 50 }, (_, i) => `i${i}`),
      fallback: 'none',
    };
    expect(planVariants(stories, [long])).toHaveLength(51);
    expect(planVariants(stories, [long, list[0]]).every((p) => p.axis !== 'name')).toBe(true);
    expect(planVariants(stories, [{ ...long, prop: 'icon', swap: true }])).toHaveLength(1);
  });

  const probes = (draws) =>
    planVariants(stories, list).map((p) => ({ ...p, draws: draws(p.props) }));

  it('renders the rest of the matrix of the values that draw something', () => {
    const all = matrixPlan(
      probes((p) => p.variant + p.checked),
      list,
    );
    expect(all.map((p) => [p.props, p.args])).toEqual([
      [
        { variant: 'b', checked: 'false' },
        { variant: 'b', checked: false },
      ],
    ]);
    expect(
      matrixPlan(
        probes((p) => p.variant),
        list,
      ),
    ).toEqual([]);
    expect(
      matrixPlan(
        probes((p) => p.variant + p.checked),
        list,
        { cap: 3 },
      ),
    ).toEqual([]);
  });

  const render = (props, node, axis = null, name = 'On') => ({ props, node, axis, name });

  it('drops the values and properties that draw nothing', () => {
    const { variants, inert } = finalizeVariants([
      render({ eager: 'false', tone: 'none' }, 1),
      render({ eager: 'true', tone: 'none' }, 1, 'eager'),
      render({ eager: 'false', tone: 'info' }, 1, 'tone'),
      render({ eager: 'false', tone: 'danger' }, 2, 'tone'),
    ]);
    expect(inert).toEqual(['eager']);
    expect(variants.map((v) => v.props)).toEqual([{ tone: 'none' }, { tone: 'danger' }]);
  });

  it('keeps the other stories apart, once each, so that nothing conflicts', () => {
    const { variants } = finalizeVariants([
      render({ size: 'md' }, 1, null, 'Default'),
      render({ size: 'lg' }, 2, null, 'Large'),
      render({ size: 'md' }, 3, null, 'Long'),
      render({ size: 'md' }, 3, null, 'Long again'),
      render({ size: 'lg' }, 2, 'size'),
    ]);
    expect(variants.map((v) => v.props)).toEqual([
      { size: 'md' },
      { size: 'lg' },
      { Exemple: 'Long' },
    ]);
    expect(propertiesOf(variants)).toEqual({ size: ['md', 'lg'], Exemple: ['Long'] });
  });

  it('has examples only when no property draws anything', () => {
    const { variants, inert } = finalizeVariants([
      render({ eager: 'false' }, 1, null, 'A'),
      render({ eager: 'false' }, 2, null, 'B'),
      render({ eager: 'true' }, 1, 'eager', 'A'),
    ]);
    expect(inert).toEqual(['eager']);
    expect(variants.map((v) => v.props)).toEqual([{ Exemple: 'A' }, { Exemple: 'B' }]);
  });
});
