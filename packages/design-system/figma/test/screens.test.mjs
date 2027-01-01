/* global document */
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { inputsOf } from '../lib/date.mjs';
import { createBuilder } from '../lib/model.mjs';
import { layerAt, splitPages } from '../lib/screens/build.mjs';
import { chunkHtml, externalize, manifestUi } from '../lib/screens/files.mjs';
import { compatible, createMatcher, deriveClasses, rootOfStory } from '../lib/screens/match.mjs';
import { loadApps, planScreens } from '../lib/screens/plan.mjs';
import { serialize } from '../lib/serialize.mjs';
import { sourcesFingerprint } from '../lib/sources.mjs';
import { apps, data, fixtureScreens, tokens } from './screensFixture.mjs';

const tmp = mkdtempSync(join(tmpdir(), 'kilo-screens-'));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

describe('planScreens', () => {
  const plan = planScreens(apps());

  it('numbers and titles the pages from the app and flow order', () => {
    expect(plan.pages.map((p) => p.title)).toEqual([
      '10 Caisse — Vente',
      '11 Caisse — Retour',
      '30 Boutique — Accueil',
    ]);
  });

  it('names the frames, with the viewport and theme suffixes', () => {
    const names = plan.pages.flatMap((p) => p.sections.flatMap((s) => s.frames.map((f) => f.name)));
    expect(names).toEqual([
      '10.01 Vente — ticket vide',
      '10.02 Vente — ticket ouvert',
      '10.01 Vente — ticket vide · Sombre',
      '10.03 Paiement — espèces',
      '11.01 Retour — choix du ticket',
      '30.01 Accueil — catalogue · Mobile',
      '30.01 Accueil — catalogue · Desktop',
    ]);
  });

  it('puts the journey in columns and state variations in rows below their step', () => {
    const [vente] = plan.pages;
    expect(vente.sections).toHaveLength(1);
    expect(vente.sections[0].frames.map((f) => [f.col, f.row])).toEqual([
      [0, 0],
      [0, 1],
      [0, 2],
      [1, 0],
    ]);
  });

  it('links each step to the next one, in the same theme when there is one', () => {
    expect(plan.links.map((l) => [l.from, l.to])).toEqual([
      ['till/vente/vide/Till/light', 'till/vente/paiement/Till/light'],
      ['till/vente/vide/Till/dark', 'till/vente/paiement/Till/light'],
      ['till/vente/paiement/Till/light', 'till/retour/a/Till/light'],
    ]);
  });

  it('reads the store contract: same titles stack, flow order numbers pages, global ids', () => {
    const go = async () => {};
    const window = { name: 'Window', width: 900, height: 600 };
    const step = (id, title, more) => ({ id, title, state: id, viewports: [window], go, ...more });
    const plan = planScreens([
      {
        dir: 'store',
        app: { id: 's', title: 'Boutique', order: 30 },
        start: go,
        flows: [
          {
            id: 'one',
            title: 'Arrivée',
            order: 32,
            steps: [
              step('s.load', 'Ouverture', { next: { stepId: 's.home' } }),
              step('s.error', 'Ouverture'),
              step('s.more', 'Aide', { section: 'Aide' }),
            ],
          },
          { id: 'two', title: 'Accueil', order: 33, steps: [step('s.home', 'Accueil')] },
        ],
      },
    ]);
    expect(plan.pages.map((p) => p.title)).toEqual([
      '32 Boutique — Arrivée',
      '33 Boutique — Accueil',
    ]);
    expect(plan.pages[0].sections.map((s) => s.title)).toEqual(['Arrivée', 'Aide']);
    expect(plan.pages[0].sections[0].frames.map((f) => [f.col, f.row])).toEqual([
      [0, 0],
      [0, 1],
    ]);
    expect(plan.runs[0].window).toEqual(window);
    expect(plan.links).toEqual([
      expect.objectContaining({
        from: 's/one/s.load/Window/light',
        to: 's/two/s.home/Window/light',
      }),
    ]);
  });

  it('refuses a broken scenario with the place', () => {
    const broken = apps();
    broken[1].flows[0].steps[0].viewports = ['Montre'];
    expect(() => planScreens(broken)).toThrow(/till\/retour\/a.*Montre/);
    const lost = apps();
    lost[1].flows[1].steps[0].next.stepId = 'nulle-part';
    expect(() => planScreens(lost)).toThrow(/nulle-part/);
  });

  it('skips an app without scenarios with a warning', async () => {
    const warnings = [];
    expect(await loadApps(tmp, { warn: (w) => warnings.push(w) })).toEqual([]);
    expect(warnings).toHaveLength(3);
    const fixtures = join(import.meta.dirname, 'fixtures/apps');
    const found = await loadApps(fixtures, { warn: () => {} });
    expect(found.map((a) => a.dir)).toEqual(['desktop']);
    expect(planScreens(found).pages[0].title).toBe('10 Caisse — Vente');
  });
});

describe('component matching', () => {
  const raw = (name, cls, children = [], more = {}) => ({ name, cls, children, ...more });

  it('reads the root of a story from data-kl or its own classes', () => {
    const story = raw('story', undefined, [raw('div', ['kl-field'], [], { kl: 'TextArea' })]);
    expect(rootOfStory(story, 'TextArea', "'kl-field'")).toEqual({ cls: ['kl-field'], kl: true });
    // A composition: its root is drawn by another component.
    expect(rootOfStory(story, 'DateTimeField', '')).toBeNull();
    const plain = raw('story', undefined, [raw('div', undefined, [raw('b', ['kl-chip'])])]);
    expect(rootOfStory(plain, 'Chip', "'kl-chip'")).toEqual({ cls: ['kl-chip'], kl: false });
  });

  it('keeps as identity only the classes no other root has', () => {
    const roots = [
      { name: 'A', variants: [{ cls: ['kl-card', 'kl-a', 'kl-tone-leaf'] }] },
      { name: 'B', variants: [{ cls: ['kl-card'] }] },
      { name: 'C', variants: [{ cls: ['kl-card'], kl: true }] },
    ];
    expect(deriveClasses(roots)).toEqual({ A: ['kl-a'], C: [] });
  });

  it('identifies the committed components', () => {
    const of = (name) => data.components.find((c) => c.name === name).match;
    expect(of('Button')).toEqual({ classes: ['kl-btn'] });
    // Shared classes: the data-kl attribute identifies them.
    for (const name of ['TextField', 'TextArea', 'Select', 'Banner', 'LotTrace', 'DayClose'])
      expect(of(name), name).toEqual({ classes: [] });
  });

  const leaf = (s, more) => ({ t: 'T', s, ff: 'Figtree', fs: 15, fw: 600, w: 10, h: 24, ...more });
  const frame = (w, kids, more) => ({
    t: 'F',
    w,
    h: 48,
    l: { m: 'H', hug: [1, 0] },
    c: kids.map((_, i) => [i, 0, 0]),
    ...more,
  });

  it('accepts other texts, and refuses other paints, layers or sizes', () => {
    const a = { nodes: [leaf('A')], svgs: [] };
    const b = { nodes: [leaf('B')], svgs: [] };
    const check = (x, y) => compatible(x, a, y, b);
    expect(check(frame(50, [1]), frame(90, [1]))).toEqual([[[0], 'B']]);
    expect(check(frame(50, [1]), frame(50, [1], { f: { v: 'leaf' } }))).toBeNull();
    expect(check(frame(50, [1]), frame(50, []))).toBeNull();
    expect(check(leaf('A', { fs: 12 }), leaf('A'))).toBeNull();
  });

  it('turns a known element into an instance, with a screen variant when no story draws it', () => {
    const screen = createBuilder(tokens);
    const library = {
      components: [
        {
          name: 'Chip',
          match: { classes: ['kl-chip'] },
          variants: [{ props: { story: 'Default' }, node: 0, cls: ['kl-chip'] }],
        },
        { name: 'Panel', match: { classes: ['kl-panel'] }, variants: [{ props: {}, node: 0 }] },
      ],
      nodes: [{ t: 'F', w: 1, h: 1, f: { v: 'leaf' } }],
      svgs: [],
    };
    const matcher = createMatcher(library, screen);
    const plain = { t: 'F', n: 'Puce', w: 80, h: 48 };
    const first = matcher.match({ cls: ['kl-chip'] }, plain, 'Écran');
    expect(first).toEqual({ t: 'C', of: 'Chip', p: { story: 'Écran 1' }, w: 80, h: 48 });
    expect(matcher.match({ cls: ['kl-chip'] }, plain, 'Écran').p).toEqual({ story: 'Écran 1' });
    expect(matcher.variants.Chip).toHaveLength(1);
    // A content slot stays a frame and is reported.
    expect(matcher.match({ cls: ['kl-panel'] }, plain, '10.01 Vente')).toBeNull();
    expect(matcher.unmatched()).toEqual([
      {
        kind: 'screen-unmatched',
        value: 'Panel : contenu libre',
        count: 1,
        components: ['10.01 Vente'],
      },
    ]);
  });
});

describe('screens data', () => {
  const screens = fixtureScreens();

  it('replaces component subtrees with instances', () => {
    const instances = screens.chunks[0].nodes.filter((n) => n.t === 'C');
    expect(instances.length).toBeGreaterThan(0);
    expect(new Set(instances.map((n) => n.of))).toEqual(new Set(['Badge']));
  });

  it('attaches each link to the layer the step clicks', () => {
    const frame = screens.chunks[0].pages[0].sections[0].frames[0];
    expect(frame.link).toEqual({ to: 'till/vente/paiement/Till/light', path: [1] });
    expect(layerAt([{ w: 10, h: 10 }], 0, { x: 1, y: 1, w: 2, h: 2 })).toEqual([]);
  });

  it('keeps one chunk when small and splits by flow when big', () => {
    expect(screens.chunks).toHaveLength(1);
    const split = fixtureScreens({ splitAt: 100, chunkSize: 100 });
    expect(split.chunks.map((c) => c.pages.map((p) => p.key))).toEqual([
      ['till/vente'],
      ['till/retour'],
      ['store/accueil'],
    ]);
    for (const chunk of split.chunks) {
      for (const section of chunk.pages.flatMap((p) => p.sections))
        for (const f of section.frames) expect(chunk.nodes[f.node].t).toBe('F');
    }
    expect(splitPages([], [], [])).toEqual([]);
    const { screens: out, files } = externalize(split);
    expect(out.files).toEqual(['screens-1', 'screens-2', 'screens-3']);
    expect(out.chunks).toEqual([]);
    expect(files[0].content).toContain("type: 'chunk', index: 0");
    expect(chunkHtml({ s: '</script>' }, 0)).not.toContain('</script>"');
    expect(manifestUi(out.files)).toMatchObject({ main: 'ui.html', 'screens-1': 'screens-1.html' });
    expect(manifestUi([])).toBe('ui.html');
  });
});

describe('screen serialization', () => {
  it('draws the document with data-kl, classes and names without « div »', () => {
    document.body.innerHTML =
      '<main><div data-kl="Banner" class="kl-banner"><b>Bonjour</b></div><div>x</div></main>';
    const tree = serialize(document.body, {
      screen: { w: 100, h: 100 },
      getRect: () => ({ x: 0, y: 0, width: 50, height: 20 }),
      getTextRect: () => ({ x: 0, y: 0, width: 20, height: 10, lines: 1 }),
      getStyle: (el, pseudo) =>
        pseudo
          ? { content: 'none' }
          : {
              display: 'block',
              visibility: 'visible',
              opacity: '1',
              backgroundColor: 'rgb(0, 0, 0)',
            },
    });
    expect(tree.name).toBe('screen');
    const names = [];
    const visit = (n) => {
      if (n.sem) names.push(n.sem);
      (n.children || []).forEach(visit);
    };
    visit(tree);
    expect(names).toContain('Contenu');
    expect(names).toContain('banner');
    expect(names).toContain('Groupe');
    expect(JSON.stringify(tree)).toContain('"kl":"Banner"');
  });
});

describe('sources fingerprint', () => {
  it('covers the scenarios and the app sources, not their tests', () => {
    const root = join(tmp, 'repo');
    const put = (path, value) => {
      mkdirSync(join(root, path, '..'), { recursive: true });
      writeFileSync(join(root, path), value);
    };
    put('apps/desktop/src/App.tsx', 'a');
    put('apps/store/figma/scenarios.mjs', 'b');
    expect(inputsOf(root)).toContain('apps/desktop/src');
    expect(inputsOf(root)).toContain('apps/store/figma');
    expect(inputsOf(root)).not.toContain('apps/server-launcher/src');
    const inputs = ['apps/desktop/src', 'apps/store/figma'];
    const before = sourcesFingerprint(root, inputs);
    put('apps/desktop/src/App.test.tsx', 'test');
    expect(sourcesFingerprint(root, inputs)).toBe(before);
    put('apps/store/figma/scenarios.mjs', 'c');
    expect(sourcesFingerprint(root, inputs)).not.toBe(before);
  });
});
