// @vitest-environment node
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { dropInertAxes, extractComponents, planVariants } from '../lib/variants.mjs';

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
      { story: 'On', variant: 'a', checked: 'true' },
      { story: 'On', variant: 'b', checked: 'true' },
      { story: 'On', variant: 'a', checked: 'false' },
    ]);
    expect(plan[2].args).toEqual({ checked: false });
  });

  it('expands a long union only when it is the single axis', () => {
    const long = {
      prop: 'name',
      kind: 'union',
      values: Array.from({ length: 50 }, (_, i) => `i${i}`),
      fallback: 'none',
    };
    expect(planVariants(stories, [long])).toHaveLength(51);
    expect(planVariants(stories, [long, list[0]]).every((p) => p.axis !== 'name')).toBe(true);
  });

  it('drops the axes that change nothing', () => {
    const variant = (axis, node, props) => ({ axis, node, props });
    const { variants, inert } = dropInertAxes([
      variant(null, 1, { story: 'On', variant: 'a', eager: 'false' }),
      variant('eager', 1, { story: 'On', variant: 'a', eager: 'true' }),
      variant('variant', 2, { story: 'On', variant: 'b', eager: 'false' }),
    ]);
    expect(inert).toEqual(['eager']);
    expect(variants.map((v) => v.props)).toEqual([
      { story: 'On', variant: 'a' },
      { story: 'On', variant: 'b' },
    ]);
  });
});

it('keeps room for the prop values when a component has many screen stories', () => {
  const stories = Array.from({ length: 30 }, (_, i) => ({ id: `s${i}`, name: `S${i}`, args: {} }));
  const axes = [
    { prop: 'size', kind: 'union', values: ['md', 'lg'], fallback: 'md' },
    {
      prop: 'on',
      kind: 'boolean',
      values: ['false', 'true'],
      fallback: 'false',
    },
  ];
  const plan = planVariants(stories, axes);
  expect(plan.filter((v) => !v.axis)).toHaveLength(30);
  expect(plan.filter((v) => v.axis).map((v) => v.axis)).toEqual(['size', 'on']);
});
