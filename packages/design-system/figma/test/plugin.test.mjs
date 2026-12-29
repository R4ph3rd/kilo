import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import * as ds from '../../src/index';
import { bundle } from '../lib/bundle.mjs';
import { buildTokenModel } from '../lib/tokens.mjs';
import { createFakeFigma, defaultFonts } from './fakeFigma.mjs';
import { runPlugin } from './runPlugin.mjs';

const read = (file) => readFileSync(resolve(import.meta.dirname, '..', file), 'utf8');
const data = JSON.parse(read('kilo-ds.json'));
const tokens = JSON.parse(read('../src/tokens/tokens.json'));
const exported = Object.entries(ds)
  .filter(([k, v]) => typeof v === 'function' && /^[A-Z][a-z]/.test(k))
  .map(([k]) => k);

const sets = (figma) =>
  figma.root.children.flatMap((p) => p.findAll((n) => n.type === 'COMPONENT_SET'));
const logs = (figma) => figma.messages.filter((m) => m.type === 'log').map((m) => m.text);

describe('generated data is current', () => {
  it('matches tokens.json (run `pnpm --filter @kilo/design-system figma`)', () => {
    expect(data.tokens).toEqual(buildTokenModel(tokens));
  });
  it('covers every exported component', () => {
    expect(data.components.map((c) => c.name).sort()).toEqual([...exported].sort());
    expect(data.skipped).toEqual([]);
    expect(data.pages.flatMap((p) => p.components).sort()).toEqual([...exported].sort());
  });
  it('sizes each variant to the component, not to the story (F1)', () => {
    const variantsOf = (name) =>
      data.components
        .find((c) => c.name === name)
        .variants.map((v) => ({ props: v.props, node: data.nodes[v.node] }));
    for (const { props, node } of variantsOf('Button')) {
      expect(node.n).toBe('kl-btn');
      // A `block` button fills a 360 px column; the others are as wide as their content.
      if (props.block === 'true') expect(node.w).toBeLessThan(400);
      else expect(node.w).toBeLessThan(300);
    }
    // The « Set » story is a row of every icon.
    for (const { node } of variantsOf('Icon').filter((v) => v.props.story !== 'Set')) {
      expect(node.w).toBeLessThanOrEqual(48);
      expect(node.h).toBeLessThanOrEqual(48);
    }
  });
  it('leaves the Storybook background out of the variants (F1)', () => {
    // Only page components paint `bg` themselves.
    const painted = data.components.flatMap((c) =>
      c.variants
        .map((v) => data.nodes[v.node])
        .filter((n) => n.f && n.f.v === 'bg' && n.n !== 'kl-page')
        .map(() => c.name),
    );
    expect(painted).toEqual([]);
  });
  it('lets the auto layout hug where the DOM does', () => {
    const hugging = data.nodes.filter((n) => n.l && n.l.hug);
    expect(hugging.length).toBeGreaterThan(100);
  });
  it('embeds the same data and the current plugin source in code.js', () => {
    expect(read('plugin/code.js')).toBe(bundle(data, read('plugin/code.src.js')));
  });
  it('avoids syntax the plugin sandbox may not parse', () => {
    const source = read('plugin/code.src.js');
    expect(source).not.toMatch(/\?\.|\?\?|\{\s*\.\.\./);
  });
});

describe('plugin run against the fake Figma API', () => {
  let figma;
  beforeAll(async () => {
    figma = await runPlugin(createFakeFigma());
  }, 120000);

  it('finishes without error', () => {
    expect(logs(figma).filter((l) => l.startsWith('Erreur'))).toEqual([]);
    expect(logs(figma).at(-1)).toMatch(/^Terminé : \d+ composants, \d+ valeurs non liées\.$/);
  });

  it('creates every variable and style', () => {
    const expected = data.tokens.collections.reduce((a, c) => a + c.variables.length, 0);
    expect(figma.variableList).toHaveLength(expected);
    expect(figma.collections.map((c) => c.name)).toEqual(
      data.tokens.collections.map((c) => c.name),
    );
    expect(figma.styles.TEXT).toHaveLength(data.tokens.textStyles.length);
    expect(figma.styles.PAINT).toHaveLength(tokens.color.tokens.length);
    expect(figma.styles.EFFECT).toHaveLength(data.tokens.effectStyles.length);
    expect(figma.styles.GRID).toHaveLength(data.tokens.gridStyles.length);
    expect(figma.styles.PAINT[0].paints[0].boundVariables.color).toBeDefined();
  });

  it('creates one component set per exported component with its variant properties', () => {
    const built = sets(figma);
    expect(built.map((s) => s.name).sort()).toEqual([...exported].sort());
    for (const set of built) {
      const spec = data.components.find((c) => c.name === set.name);
      expect(set.children).toHaveLength(spec.variants.length);
      expect(set.description).toContain('/storybook/?path=/story/');
      for (const variant of set.children) {
        expect(variant.name.split(', ').map((p) => p.split('=')[0])).toEqual(
          Object.keys(spec.properties),
        );
      }
    }
    const button = data.components.find((c) => c.name === 'Button');
    expect(button.properties.variant).toEqual(expect.arrayContaining(['primary', 'pay', 'danger']));
    expect(button.properties.loading).toEqual(expect.arrayContaining(['true']));
  });

  it('lays out the cover, tokens and section pages and leaves the other pages alone', () => {
    const names = figma.root.children.map((p) => p.name);
    expect(names).toEqual(['Page 1', 'Couverture', 'Tokens', ...data.pages.map((p) => p.name)]);
    expect(figma.currentPage.name).toBe('Couverture');
  });

  it('can run again without duplicating anything', async () => {
    const foreign = figma.root.children[0];
    const variables = figma.variableList.length;
    const pages = figma.root.children.length;
    await runPlugin(figma);
    expect(figma.variableList).toHaveLength(variables);
    expect(figma.styles.TEXT).toHaveLength(data.tokens.textStyles.length);
    expect(figma.root.children).toHaveLength(pages);
    expect(figma.root.children).toContain(foreign);
    expect(sets(figma)).toHaveLength(exported.length);
  }, 120000);

  it('changes nothing when the replacement is refused', async () => {
    const before = figma.root.children.slice();
    const created = figma.calls.createPage;
    await runPlugin(figma, { answer: false });
    expect(figma.root.children).toEqual(before);
    expect(figma.calls.createPage).toBe(created);
  });
});

describe('Figma Starter limits and missing fonts', () => {
  const errors = (figma) => logs(figma).filter((l) => l.startsWith('Erreur'));

  it('runs a second time in a file limited to 3 pages, reusing its pages', async () => {
    const figma = await runPlugin(createFakeFigma({ maxModes: 1, maxPages: 3 }));
    const pages = figma.root.children.slice();
    const variables = figma.variableList.length;
    const created = figma.calls.createPage;
    await runPlugin(figma);
    expect(errors(figma)).toEqual([]);
    expect(logs(figma).filter((l) => l.startsWith('Terminé'))).toHaveLength(2);
    expect(figma.root.children).toEqual(pages);
    expect(pages.map((p) => p.name)).toEqual(['Page 1', 'Couverture', 'Tokens']);
    expect(sets(figma)).toHaveLength(exported.length);
    expect(figma.variableList).toHaveLength(variables);
    // The only new attempts are the probes the limit refuses.
    expect(figma.calls.createPage).toBe(created + 1);
  }, 120000);

  it('stops with a French message before writing when no page is available', async () => {
    const figma = await runPlugin(createFakeFigma({ maxPages: 1 }));
    expect(errors(figma)).toEqual([expect.stringContaining('limite de pages')]);
    expect(figma.variableList).toHaveLength(0);
    expect(figma.collections).toHaveLength(0);
    expect(Object.values(figma.styles).flat()).toHaveLength(0);
    expect(figma.root.children).toHaveLength(1);
  });

  it('keeps both themes, shares pages and reports replacement fonts', async () => {
    const figma = await runPlugin(
      createFakeFigma({
        maxModes: 1,
        maxPages: 3,
        fonts: defaultFonts().filter((f) => f.family !== 'Bricolage Grotesque'),
      }),
    );
    expect(logs(figma).filter((l) => l.startsWith('Erreur'))).toEqual([]);
    expect(figma.collections.map((c) => c.name)).toContain('Couleurs (Sombre)');
    expect(figma.root.children).toHaveLength(3);
    expect(sets(figma)).toHaveLength(exported.length);
    expect(logs(figma).join('\n')).toContain('Polices de remplacement');
  }, 120000);
});
