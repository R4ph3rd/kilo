import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import * as ds from '../../src/index';
import { bundle, pluginSource } from '../lib/bundle.mjs';
import { generatedDate, INPUTS } from '../lib/date.mjs';
import { totals } from '../lib/model.mjs';
import { buildTokenModel } from '../lib/tokens.mjs';
import { createFakeFigma, defaultFonts } from './fakeFigma.mjs';
import { runPlugin } from './runPlugin.mjs';

const read = (file) => readFileSync(resolve(import.meta.dirname, '..', file), 'utf8');
const data = JSON.parse(read('kilo-ds.json'));
const tokens = JSON.parse(read('../src/tokens/tokens.json'));
const exported = Object.entries(ds)
  .filter(([k, v]) => typeof v === 'function' && /^[A-Z][a-z]/.test(k))
  .map(([k]) => k);

// The committed data also holds the app screens. Building them all takes minutes: one test does it,
// the others run the committed plugin on the components alone.
const screenCount = data.screens.index.reduce((a, p) => a + p.frames, 0);
const componentsOnly = bundle(
  { ...data, screens: { index: [], chunks: [], ecarts: [] } },
  pluginSource(resolve(import.meta.dirname, '../plugin')),
);
const build = (figma, options) => runPlugin(figma, { source: componentsOnly, ...options });
const sets = (figma) =>
  figma.root.children.flatMap((p) => p.findAll((n) => n.type === 'COMPONENT_SET'));
/** A component has a set for its props and, when stories show other content, one for those. */
const setNames = exported.flatMap((name) => {
  const { variants } = data.components.find((c) => c.name === name);
  const examples = variants.filter((v) => v.props.Exemple !== undefined).length;
  return examples && examples < variants.length ? [name, `${name} · Exemples`] : [name];
});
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
    // Examples show other content than the props: their size is their own.
    for (const { props, node } of variantsOf('Button').filter((v) => !v.props.Exemple)) {
      expect(node.n).toBe('kl-btn');
      // A `block` button fills a 360 px column; the others are as wide as their content.
      if (props.block === 'true') expect(node.w).toBeLessThan(400);
      else expect(node.w).toBeLessThan(300);
    }
    // The « Set » story is a row of every icon.
    for (const { node } of variantsOf('Icon').filter((v) => v.props.Exemple !== 'Set')) {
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
  it('draws disabled fields sunken (R-G3)', () => {
    const fills = (i) => {
      const n = data.nodes[i];
      return [n.f && n.f.v, ...(n.c || []).flatMap(([k]) => fills(k))];
    };
    const names = ['TextField', 'DateTimeField', 'Checkbox', 'ConsentField', 'SearchField'];
    for (const name of [...names, 'TextArea', 'Select']) {
      const set = data.components.find((c) => c.name === name);
      const disabled = set.variants.filter((v) => v.props.disabled === 'true');
      expect(disabled.length, name).toBeGreaterThan(0);
      for (const v of disabled) expect(fills(v.node), name).toContain('surface-sunken');
      const first = set.variants.find((v) => v.props.disabled === 'false');
      expect(fills(first.node), name).not.toContain('surface-sunken');
    }
    // Full slots are sunken in any state: the disabled form sinks more layers than the enabled one.
    const form = data.components.find((c) => c.name === 'CheckoutForm');
    const sunken = (value) =>
      fills(form.variants.find((v) => v.props.disabled === value).node).filter(
        (f) => f === 'surface-sunken',
      ).length;
    expect(sunken('true')).toBeGreaterThan(sunken('false'));
  });
  it('lets the auto layout hug where the DOM does', () => {
    const hugging = data.nodes.filter((n) => n.l && n.l.hug);
    expect(hugging.length).toBeGreaterThan(100);
  });
  it('embeds the same data and the current plugin source in code.js', () => {
    expect(read('plugin/code.js')).toBe(
      bundle(data, pluginSource(resolve(import.meta.dirname, '../plugin'))),
    );
  });
  it('is dated from the inputs, never from the clock (F6)', () => {
    expect(generatedDate('.', '2030-01-02')).toBe('2030-01-02');
    expect(generatedDate('.', '', () => '2026-12-20')).toBe('2026-12-20');
    expect(() => generatedDate('.', 'demain')).toThrow('AAAA-MM-JJ');
    expect(() => generatedDate('.', '', () => '')).toThrow('KILO_FIGMA_DATE');
    expect(INPUTS).toContain('packages/design-system/src');
    expect(read('generate.mjs')).not.toContain('new Date(');
  });
  it('avoids syntax the plugin sandbox may not parse', () => {
    const source = pluginSource(resolve(import.meta.dirname, '../plugin'));
    expect(source).not.toMatch(/\?\.|\?\?|\{\s*\.\.\./);
  });
});

describe('plugin run against the fake Figma API', () => {
  let figma;
  beforeAll(async () => {
    figma = await build(createFakeFigma());
  }, 120000);

  it('finishes without error', () => {
    expect(logs(figma).filter((l) => l.startsWith('Erreur'))).toEqual([]);
    const { distinct, occurrences } = data.totals;
    expect(logs(figma).at(-1)).toBe(
      `Terminé : ${exported.length} composants, ` +
        `${distinct} écarts distincts (${occurrences} occurrences).`,
    );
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

  it('binds what it can of a text that misses a full style (F3)', () => {
    const texts = figma.root.children.flatMap((p) => p.findAll((n) => n.type === 'TEXT'));
    const partial = texts.filter((t) => !t.textStyleId && t.boundVariables.fontSize);
    expect(partial.length).toBeGreaterThan(100);
    expect(partial.some((t) => t.boundVariables.lineHeight)).toBe(true);
    expect(partial.some((t) => t.boundVariables.fontWeight)).toBe(true);
  });

  it('keeps 1.5 px borders and the padding token (F5)', () => {
    const all = figma.root.children.flatMap((p) => p.findAll(() => true));
    const button = all.find((n) => n.type === 'COMPONENT_SET' && n.name === 'Button').children[0];
    expect(button.strokeWeight).toBe(1.5);
    expect(button.strokesIncludedInLayout).toBe(true);
    expect(button.boundVariables.paddingLeft).toBeDefined();
  });

  it('picks the italic face when the family has one, and reports it when not (F4)', async () => {
    // Bricolage Grotesque ships upright only: the italic titles are reported as replaced.
    expect(logs(figma).join('\n')).toMatch(/Polices de remplacement.*Italic/);
    const italics = ['ExtraBold Italic', 'Bold Italic'].map((w) => ({
      family: 'Bricolage Grotesque',
      style: `SemiCondensed ${w}`,
    }));
    const other = await build(createFakeFigma({ fonts: [...defaultFonts(), ...italics] }));
    const slanted = other.root.children.flatMap((p) =>
      p.findAll((n) => n.type === 'TEXT' && /Italic/.test(n.fontName.style)),
    );
    expect(slanted.length).toBeGreaterThan(0);
    expect(data.ecarts.some((e) => /italique/.test(e.value))).toBe(true);
  }, 120000);

  it('writes relative Storybook links, or absolute ones once a domain is given (F10)', async () => {
    const description = () => sets(figma).find((s) => s.name === 'Button').description;
    expect(description()).toContain('Storybook : /storybook/?path=/story/');
    const other = await build(createFakeFigma(), { domain: 'kilo.example.fr/storybook/' });
    const button = sets(other).find((s) => s.name === 'Button');
    expect(button.description).toContain(
      'Storybook : https://kilo.example.fr/storybook/?path=/story/',
    );
    expect(button.documentationLinks[0].uri).toMatch(/^https:\/\/kilo\.example\.fr\/storybook\//);
    expect(other.root.getPluginData('domain')).toBe('https://kilo.example.fr');
  }, 120000);

  it.each([
    'kilo example.fr',
    'ftp://kilo.example.fr',
    'https//kilo.example.fr',
    'https://',
    'https://user@kilo.example.fr',
    'https://kilo.example.fr/?a=1',
    'bonjour',
    'kilo.fr:99999',
    'kilo..fr',
    'https://-kilo.fr',
    'kilo-.example.fr',
  ])('refuses the address « %s » before writing anything (F6)', async (domain) => {
    const other = await build(createFakeFigma(), { domain });
    const sent = other.messages.map((m) => m.type);
    expect(sent).toEqual(['init', 'invalid', 'done']);
    expect(other.messages[1].text).toContain('Adresse non valide');
    expect(other.variableList).toHaveLength(0);
    expect(other.root.children).toHaveLength(1);
    expect(other.root.getPluginData('domain')).toBe('');
  });

  it.each([
    ['  HTTP://kilo.local:3000/storybook// ', 'http://kilo.local:3000'],
    ['https://example.fr/kilo///', 'https://example.fr/kilo'],
    ['localhost:3000', 'http://localhost:3000'],
    ['127.0.0.1', 'http://127.0.0.1'],
    ['[::1]:3000', 'http://[::1]:3000'],
    ['10.1.2.3:65535', 'http://10.1.2.3:65535'],
    ['172.16.0.1', 'http://172.16.0.1'],
    ['172.31.255.254', 'http://172.31.255.254'],
    ['192.168.1.20/storybook', 'http://192.168.1.20'],
    ['172.32.0.1', 'https://172.32.0.1'],
    ['https://192.168.1.20', 'https://192.168.1.20'],
    ['', ''],
  ])(
    'normalises the address « %s » (F6)',
    async (domain, origin) => {
      const other = await build(createFakeFigma(), { domain });
      expect(other.root.getPluginData('domain')).toBe(origin);
      expect(logs(other).at(-1)).toMatch(/^Terminé/);
    },
    120000,
  );

  it('names the pages without task IDs (F9)', () => {
    expect(data.pages.map((p) => p.name).filter((n) => /K-[A-Z]+-\d/.test(n))).toEqual([]);
  });

  it('renders the 1280 px till at 1280 px (F9)', () => {
    const till = data.components
      .find((c) => c.name === 'PageLayout')
      .variants.find((v) => v.props.Exemple === 'Till 1280 X 800');
    expect(data.nodes[till.node].w).toBe(1280);
  });

  it('counts one écart total, per occurrence (F9)', () => {
    expect(data.totals).toEqual(totals(data.ecarts));
    expect(data.totals.occurrences).toBe(data.ecarts.reduce((a, e) => a + e.count, 0));
  });

  it('creates one component set per exported component with its variant properties', () => {
    const built = sets(figma);
    expect(built.map((s) => s.name).sort()).toEqual([...setNames].sort());
    for (const set of built) {
      const [name, suffix] = set.name.split(' · ');
      const spec = data.components.find((c) => c.name === name);
      const alone = !setNames.includes(`${name} · Exemples`);
      const own = spec.variants.filter(
        (v) => alone || (v.props.Exemple !== undefined) === !!suffix,
      );
      // Screens never add variants: they override instances of the story variants.
      expect(set.children).toHaveLength(own.length);
      expect(set.description).toContain('/storybook/?path=/story/');
      for (const variant of set.children) {
        expect(variant.name.split(', ').map((p) => p.split('=')[0])).toEqual(
          Object.keys(spec.properties).filter((key) => own[0].props[key] !== undefined),
        );
      }
    }
    const button = data.components.find((c) => c.name === 'Button');
    expect(button.properties.variant).toEqual(expect.arrayContaining(['primary', 'pay', 'danger']));
    expect(button.properties.loading).toEqual(expect.arrayContaining(['true']));
  });

  it('lays out the cover, tokens and section pages and leaves the other pages alone', () => {
    const names = figma.root.children.map((p) => p.name);
    // The empty « Page 1 » of a new file goes after the pages of the plugin.
    expect(names).toEqual([
      'Couverture',
      'Sommaire',
      'Journal des versions',
      '———  FONDATIONS  ———',
      'Couleurs',
      'Typographie',
      'Espacements, rayons, tailles',
      'Icônes et illustrations',
      '———  COMPOSANTS  ———',
      ...data.pages.map((p) => p.title || p.name),
      '———  ANNEXES  ———',
      'Écarts',
      'Rapport de fidélité',
      'Page 1',
    ]);
    expect(figma.currentPage.name).toBe('Couverture');
  });

  it('shows the measured fidelity and the properties without effect on their pages', () => {
    const texts = (name) =>
      figma.root.children
        .find((p) => p.name === name)
        .findAll((n) => n.type === 'TEXT')
        .map((n) => n.characters)
        .join('\n');
    expect(texts('Rapport de fidélité')).toMatch(/Composants : \d+ boîtes sur \d+/);
    expect(texts('Rapport de fidélité')).toMatch(/Écrans avec une boîte à plus de 1 px/);
    expect(texts('Écarts')).toContain('Propriétés sans effet');
  });

  it('can run again without duplicating anything', async () => {
    const foreign = figma.root.children[0];
    const variables = figma.variableList.length;
    const pages = figma.root.children.length;
    await build(figma);
    expect(figma.variableList).toHaveLength(variables);
    expect(figma.styles.TEXT).toHaveLength(data.tokens.textStyles.length);
    expect(figma.root.children).toHaveLength(pages);
    expect(figma.root.children).toContain(foreign);
    expect(sets(figma)).toHaveLength(setNames.length);
  }, 120000);

  it('changes nothing when the replacement is refused', async () => {
    const before = figma.root.children.slice();
    const created = figma.calls.createPage;
    await build(figma, { answer: false });
    expect(figma.root.children).toEqual(before);
    expect(figma.calls.createPage).toBe(created);
  });
});

describe('Figma Starter limits and missing fonts', () => {
  const errors = (figma) => logs(figma).filter((l) => l.startsWith('Erreur'));

  it('runs a second time in a file limited to 3 pages, reusing its pages', async () => {
    const figma = await build(createFakeFigma({ maxModes: 1, maxPages: 3 }));
    const pages = figma.root.children.slice();
    const variables = figma.variableList.length;
    const created = figma.calls.createPage;
    await build(figma);
    expect(errors(figma)).toEqual([]);
    expect(logs(figma).filter((l) => l.startsWith('Terminé'))).toHaveLength(2);
    expect(figma.root.children).toEqual(pages);
    expect(pages.map((p) => p.name).sort()).toEqual([
      'Composants',
      'Couverture & fondations',
      'Écrans',
    ]);
    expect(sets(figma)).toHaveLength(setNames.length);
    expect(figma.variableList).toHaveLength(variables);
    // The only new attempts are the probes the limit refuses.
    expect(figma.calls.createPage).toBe(created + 1);
  }, 120000);

  it('stops with a French message before writing when no page is available', async () => {
    const figma = await build(createFakeFigma({ maxPages: 1 }));
    expect(errors(figma)).toEqual([expect.stringContaining('limite de pages')]);
    expect(figma.variableList).toHaveLength(0);
    expect(figma.collections).toHaveLength(0);
    expect(Object.values(figma.styles).flat()).toHaveLength(0);
    expect(figma.root.children).toHaveLength(1);
  });

  it('keeps both themes, shares pages and reports replacement fonts', async () => {
    const figma = await build(
      createFakeFigma({
        maxModes: 1,
        maxPages: 3,
        fonts: defaultFonts().filter((f) => f.family !== 'Bricolage Grotesque'),
      }),
    );
    expect(logs(figma).filter((l) => l.startsWith('Erreur'))).toEqual([]);
    expect(figma.collections.map((c) => c.name)).toContain('Couleurs (Sombre)');
    expect(figma.root.children).toHaveLength(3);
    expect(sets(figma)).toHaveLength(setNames.length);
    expect(logs(figma).join('\n')).toContain('Polices de remplacement');
  }, 120000);
});

describe('committed screens in the plugin', () => {
  it('builds every committed screen on a page per journey', async () => {
    const figma = await runPlugin(createFakeFigma());
    expect(logs(figma).filter((l) => /^Erreur|refus/.test(l))).toEqual([]);
    const pages = figma.root.children.map((p) => p.name);
    expect(pages).toEqual(expect.arrayContaining(data.screens.index.map((p) => p.journey)));
    const frames = figma.root.children.flatMap((p) => p.findAll((n) => !!n.getPluginData('frame')));
    expect(frames).toHaveLength(screenCount);
  }, 900000);
});
