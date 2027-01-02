/* global document, process */
import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import prettier from 'prettier';
import { afterAll, describe, expect, it } from 'vitest';
import { inputsOf } from '../lib/date.mjs';
import { createBuilder } from '../lib/model.mjs';
import { layerAt, splitPages } from '../lib/screens/build.mjs';
import { chunkHtml, externalize, manifestUi } from '../lib/screens/files.mjs';
import { createDiff, fillBits, sharesRow } from '../lib/screens/diff.mjs';
import {
  createMatcher,
  deriveClasses,
  nestComponents,
  rootOfStory,
} from '../lib/screens/match.mjs';
import { writeChunks } from '../lib/screens/write.mjs';
import { groupTitle, parseIndex } from '../lib/docs.mjs';
import { checkInventory } from '../lib/screens/inventory.mjs';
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

  it('groups the flows of a journey on one page and merges the journeys a link joins', () => {
    const go = async () => {};
    const step = (id, more) => ({ id, title: id, state: id, viewports: ['Till'], go, ...more });
    const flow = (id, order, steps) => ({ id, title: id, order, steps });
    const desktop = (flows) => ({
      dir: 'desktop',
      app: { id: 'till', title: 'Caisse', order: 10 },
      start: go,
      flows,
    });
    const apart = planScreens([
      desktop([
        flow('vente', 1, [step('a')]),
        flow('stock', 2, [step('b')]),
        flow('paiement', 3, [step('c')]),
        flow('inconnu', 4, [step('d')]),
      ]),
    ]);
    // Flows keep their numbering order; `journeyAt` places them in the file.
    expect(apart.pages.map((p) => [p.flow, p.journey, p.journeyAt])).toEqual([
      ['vente', 'Caisse — Vente et retours', 0],
      ['stock', 'Caisse — Réception et stocks', 1],
      ['paiement', 'Caisse — Vente et retours', 0],
      ['inconnu', 'Caisse — inconnu', 2],
    ]);
    const joined = planScreens([
      desktop([
        flow('vente', 1, [step('a', { next: [{ stepId: 'b' }, { stepId: 'c' }] })]),
        flow('stock', 2, [step('b')]),
        flow('paiement', 3, [step('c', { next: { stepId: 'a', click: 'text=Retour' } })]),
      ]),
    ]);
    expect(new Set(joined.pages.map((p) => p.journey))).toEqual(
      new Set(['Caisse — Vente et retours et réception et stocks']),
    );
    expect(joined.links.map((l) => [l.run.split('/')[2], l.index, l.back])).toEqual([
      ['a', 0, false],
      ['a', 1, false],
      ['c', 0, true],
    ]);
    expect(joined.pages[0].coverage).toEqual({ steps: 1, states: 1, links: 2 });
  });

  it('keeps BACK for the screens several others lead to, else names the target', () => {
    const go = async () => {};
    const step = (id, next) => ({ id, title: id, state: id, viewports: ['Till'], go, next });
    const close = (stepId) => ({ stepId, click: 'role=button[name="Fermer"]' });
    const built = planScreens([
      {
        dir: 'desktop',
        app: { id: 'till', title: 'Caisse', order: 10 },
        start: go,
        flows: [
          {
            id: 'vente',
            title: 'Vente',
            order: 1,
            steps: [
              step('a', [{ stepId: 'seul' }, { stepId: 'partage' }]),
              step('b', { stepId: 'partage' }),
              step('seul', close('a')),
              step('partage', [close('a'), { stepId: 'b', back: true }]),
            ],
          },
        ],
      },
    ]);
    const closing = built.links
      .filter((l) => l.back)
      .map((l) => [l.run.split('/')[2], l.openers.length]);
    expect(closing).toEqual([
      ['seul', 0],
      ['partage', 2],
      ['partage', 2],
    ]);
  });

  it('checks an inventory: every screen and transition it lists is drawn', () => {
    const table = [
      '| N° | Écran — état | Id | Source | Suite |',
      '| 10.01 | Vente — ticket vide | `vide` | a.tsx | `paiement` |',
      '| 10.02 | Vente — ticket ouvert | `ouvert` | a.tsx |  |',
    ].join('\n');
    const list = [
      '**01.01 Vente — ticket vide** (`vide`)',
      '- Suite : `text=OK` vers 01.02',
      '- État « ouvert » — Vente (`ouvert`) · Caisse',
      '**01.02 Paiement — espèces** (`paiement`)',
    ].join('\n');
    expect(checkInventory(plan, 'desktop', table)).toEqual([]);
    expect(checkInventory(plan, 'desktop', list)).toEqual([]);
    const gap = table.replace('| `paiement` |', '| `ouvert`, `perdu` |');
    expect(checkInventory(plan, 'desktop', gap)).toEqual([
      'desktop.md : transition « vide » vers « ouvert » sans écran',
      'desktop.md : transition « vide » vers « perdu » sans écran',
    ]);
    expect(checkInventory(plan, 'desktop', list.replace('`ouvert`', '`absent`'))).toEqual([
      'desktop.md : écran « absent » sans scénario',
    ]);
    // « Retour » lines and the transitions listed under a state are read too.
    const more = `${list}\n- Retour : \`text=Fermer\` vers 01.01`;
    expect(checkInventory(plan, 'desktop', more)).toEqual([
      'desktop.md : transition « paiement » vers « vide » sans écran',
    ]);
    const state = list.replace('· Caisse', '· Caisse\n  - Suite : automatique vers `perdu`');
    expect(checkInventory(plan, 'desktop', state)).toEqual([
      'desktop.md : transition « ouvert » vers « perdu » sans écran',
    ]);
    expect(checkInventory(plan, 'desktop', '')).toEqual(['desktop.md : aucun écran lu']);
  });

  // In its own Node process: the scenarios import Node-only helpers of the apps.
  it('gives every flow of the apps a journey, and covers their inventories', () => {
    const script = resolve(import.meta.dirname, '../flows.mjs');
    const out = execFileSync(process.execPath, [script], { encoding: 'utf8' });
    expect(out).toMatch(/ 0 entre deux pages/);
  }, 60000);

  it('names every INDEX.md group in French', () => {
    const index = resolve(import.meta.dirname, '../../../../docs/design-system/INDEX.md');
    const { sections } = parseIndex(readFileSync(index, 'utf8'));
    expect(sections.length).toBeGreaterThan(0);
    for (const section of sections) expect(groupTitle(section.name)).toMatch(/^Composants — /);
    expect(() => groupTitle('Nouveau groupe')).toThrow(/GROUP_TITLES/);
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

  it('gives neighbouring screens with one title their own column with `column`', () => {
    const go = async () => {};
    const step = (id, more) => ({
      id,
      title: 'Vente',
      state: id,
      viewports: ['Till'],
      go,
      ...more,
    });
    const plan = planScreens([
      {
        dir: 'desktop',
        app: { id: 'c', title: 'Caisse' },
        start: go,
        flows: [
          {
            id: 'v',
            title: 'Vente',
            steps: [
              step('grille', { column: 'grille' }),
              step('vide', { variantOf: 'grille' }),
              step('pesee', { column: 'pesee' }),
              step('erreur', { column: 'pesee' }),
              step('autre'),
              step('encore'),
            ],
          },
        ],
      },
    ]);
    expect(plan.pages[0].sections[0].frames.map((f) => [f.col, f.row])).toEqual([
      [0, 0],
      [0, 1],
      [1, 0],
      [1, 1],
      [2, 0],
      [2, 1],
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
  const row = (w, n, more) => ({
    t: 'F',
    w,
    h: 48,
    l: { m: 'H', hug: [1, 0] },
    c: Array.from({ length: n }, (_, i) => [i, 0, 0]),
    ...more,
  });
  const check = (a, x, b, y) =>
    createDiff({ nodes: x, svgs: [] }, { nodes: y, svgs: [] }, {})(a, b);

  it('expresses texts, paints and absent layers as overrides, and refuses the rest', () => {
    const one = [leaf('A')];
    const two = [leaf('B'), leaf('C')];
    expect(check(row(50, 1), one, row(90, 1), [leaf('B')]).ops).toEqual([{ p: [0], t: 'B' }]);
    expect(check(row(50, 1), one, row(50, 1, { f: { v: 'leaf' } }), one).ops).toEqual([
      { p: [], f: { v: 'leaf' } },
    ]);
    expect(check(row(50, 2), two, row(50, 1), [leaf('C')]).ops).toEqual([{ p: [0], hide: 1 }]);
    expect(check(row(50, 1), one, row(50, 2), two).fail).toBe('calques absents des stories');
    // A layer of an instance cannot be resized.
    const inner = (w) => [{ t: 'F', w, h: 20, f: { v: 'ink' } }];
    expect(check(row(50, 1), inner(10), row(50, 1), inner(30)).fail).toBe('dimension interne fixe');
  });

  it('marks the children that fill an auto layout', () => {
    const parent = { w: 100, h: 60, l: { m: 'V', pad: [0, 10, 0, 10], hug: [1, 0] } };
    expect(fillBits(parent, { t: 'F', w: 80, h: 20 }, 0, 2)).toBe(1);
    expect(fillBits(parent, { t: 'F', w: 80, h: 60 }, 0, 1)).toBe(1);
    expect(fillBits(parent, { t: 'F', w: 80, h: 20 }, 1, 2)).toBe(0);
    expect(fillBits(parent, { t: 'T', w: 80, h: 20 }, 0, 2)).toBe(0);
  });

  it('stretches the items that share a row, or take what is left of it', () => {
    const row = { w: 200, h: 48, l: { m: 'H', gap: 8, hug: [1, 0] } };
    const half = { t: 'F', w: 96, h: 48 };
    expect(sharesRow(row, [half, half])).toBe(true);
    expect(sharesRow(row, [half, { t: 'F', w: 40, h: 48 }])).toBe(false);
    expect(fillBits(row, half, 0, 2, true) & 1).toBe(1);
    expect(fillBits(row, { ...half, w: 40, grow: 1 }, 0, 2) & 1).toBe(1);
    expect(fillBits(row, half, 0, 2) & 1).toBe(0);
  });

  it('nests the icons of the committed components, with a hidden slot where a prop needs one', () => {
    const nested = data.nodes.filter((n) => n.as);
    expect(new Set(nested.map((n) => n.as.of))).toEqual(
      new Set(['Icon', 'CategoryIllustration', 'ProductImage']),
    );
    const badge = data.components.find((c) => c.name === 'Badge');
    // A badge without an icon keeps its slot, hidden, so that a screen can put one in.
    const bare = badge.variants.find((v) => v.props.tone === 'neutral');
    expect(data.nodes[data.nodes[bare.node].c[0][0]]).toMatchObject({
      hidden: 1,
      as: { of: 'Icon' },
    });
    expect(data.screens.variants).toBeUndefined();
  });

  it('turns a known element into an instance of a story variant, or reports why not', () => {
    const svg = (d, size) =>
      `<svg width="${size}" height="${size}"><path d="${d}" fill="#0b051d"/></svg>`;
    const ink = [['#0b051d', { v: 'ink' }]];
    const icon = (i) => ({ t: 'S', i, w: 16, h: 16, k: ink });
    const library = {
      components: [
        {
          name: 'Icon',
          variants: [
            { props: { name: 'add' }, node: 0 },
            { props: { name: 'bin' }, node: 1 },
          ],
        },
        {
          name: 'Chip',
          match: { classes: ['kl-chip'] },
          variants: [{ props: { story: 'Default' }, node: 4 }],
        },
        { name: 'Panel', match: { classes: ['kl-panel'] }, variants: [{ props: {}, node: 4 }] },
      ],
      nodes: [icon(0), icon(1), icon(0), leaf('Ajouter'), row(80, 2)],
      svgs: [svg('M0', 16), svg('M1', 16)],
    };
    library.nodes[4].c = [
      [2, 0, 0],
      [3, 20, 0],
    ];
    nestComponents(library);
    expect(library.nodes[2].as).toEqual({ of: 'Icon', p: { name: 'add' } });

    const screen = { nodes: [icon(0), leaf('Retirer')], svgs: [svg('M1', 16)] };
    const matcher = createMatcher(library, screen);
    const plain = { ...row(80, 2), n: 'Puce' };
    expect(matcher.match({ cls: ['kl-chip'] }, plain, 'Écran')).toEqual({
      t: 'C',
      of: 'Chip',
      p: { story: 'Default' },
      w: 80,
      h: 48,
      hg: [1, 0],
      // What the element showed in the browser, for the fidelity check.
      cap: [[0, 0, 16, 16, null], expect.any(Array)],
      o: [
        { p: [0], swap: { of: 'Icon', p: { name: 'bin' } }, rs: [16, 16] },
        { p: [1], t: 'Retirer' },
      ],
    });
    // A content container takes its slot variant: its content goes into a component of its own.
    const panel = matcher.match({ cls: ['kl-panel'] }, { ...plain, f: { v: 'surface' } }, '10.01');
    expect(panel).toMatchObject({ t: 'C', of: 'Panel', p: { Exemple: 'Slot' }, slot: true });
    expect(panel.o).toEqual([{ p: [], f: { v: 'surface' } }]);
    expect(matcher.unmatched()).toEqual([]);
    // Nothing inside: nothing to hold.
    const empty = { ...plain, c: undefined, f: { v: 'surface' } };
    expect(matcher.match({ cls: ['kl-panel'] }, empty, '10.01')).toBeNull();
    expect(matcher.unmatched()).toMatchObject([{ value: 'Panel : contenu libre', count: 1 }]);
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
    expect(frame.link).toEqual({
      to: 'till/vente/paiement/Till/light',
      path: [1],
      box: [16, 64, 100, 48],
    });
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

  it('writes a manifest that prettier accepts when the screens are chunked', async () => {
    const dir = join(tmp, 'plugin');
    mkdirSync(dir);
    const manifest = join(import.meta.dirname, '../plugin/manifest.json');
    copyFileSync(manifest, join(dir, 'manifest.json'));
    const options = { ...(await prettier.resolveConfig(manifest)), parser: 'json' };
    const check = async () =>
      prettier.check(readFileSync(join(dir, 'manifest.json'), 'utf8'), options);

    const forced = externalize(fixtureScreens({ splitAt: 100, chunkSize: 100 }));
    await writeChunks(dir, forced.files);
    expect(await check()).toBe(true);
    expect(readdirSync(dir).filter((f) => f.startsWith('screens-'))).toHaveLength(3);
    // Back to embedded screens: the chunk files and their entries go.
    await writeChunks(dir, []);
    expect(await check()).toBe(true);
    expect(readdirSync(dir)).toEqual(['manifest.json']);
  });
});

describe('rows off one line', () => {
  it('lays out texts on a baseline as a row, padded down into place', () => {
    const builder = createBuilder(tokens);
    const style = { color: 'rgb(11, 5, 29)', fontFamily: 'Figtree', fontSize: '16px' };
    const text = (x, y, w, h) => ({
      type: 'text',
      text: 'a',
      lines: 1,
      rect: { x, y, w, h },
      style,
    });
    const raw = {
      type: 'box',
      name: 'screen',
      rect: { x: 0, y: 0, w: 100, h: 34 },
      style: {},
      children: [
        {
          type: 'box',
          name: 'price',
          rect: { x: 0, y: 0, w: 100, h: 34 },
          style: {},
          children: [text(0, 0, 40, 34), text(48, 14, 30, 18)],
        },
      ],
    };
    const screen = builder.addScreen(raw, raw, 'Écran');
    const price = builder.nodes[builder.nodes[screen].c[0][0]];
    expect(price.l).toMatchObject({ m: 'H', gap: 8 });
    const lowered = builder.nodes[price.c[1][0]];
    expect(lowered).toMatchObject({ n: 'baseline', l: { pad: [14, 0, 0, 0] } });
    expect(price.c[1][2]).toBe(0);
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
    // The store screens show data seeded through the server and the shared packages.
    for (const path of ['apps/server/src', 'packages/core/src', 'packages/db/src']) {
      put(`${path}/seed.ts`, 'seed');
      expect(inputsOf(root)).toContain(path);
    }
    const inputs = ['apps/desktop/src', 'apps/store/figma'];
    const before = sourcesFingerprint(root, inputs);
    put('apps/desktop/src/App.test.tsx', 'test');
    expect(sourcesFingerprint(root, inputs)).toBe(before);
    put('apps/store/figma/scenarios.mjs', 'c');
    expect(sourcesFingerprint(root, inputs)).not.toBe(before);
  });
});

describe('overrides of a screen wider than its stories', () => {
  const box = (more) => ({ t: 'F', n: 'b', w: 200, h: 24, l: { m: 'V', hug: [1, 0] }, ...more });
  const text = (w) => ({ t: 'T', s: 'x', w, h: 48, ml: 1, fs: 16, fw: 400 });
  const check = (a, x, b, y) =>
    createDiff({ nodes: x, svgs: [] }, { nodes: y, svgs: [] }, {})(a, b);

  it('gives a text longer than the sample the width of its block', () => {
    const root = box({ c: [[0, 0, 0]] });
    expect(check(root, [text(150)], root, [text(180)]).ops).toEqual([
      { p: [0], x: ['FILL', null] },
    ]);
  });

  it('fills the column with a layer that takes all of it, rather than hugging', () => {
    const stack = { t: 'F', n: 's', w: 200, h: 100, l: { m: 'V', hug: [1, 0] }, c: [[0, 0, 0]] };
    const list = (w) => ({ t: 'F', n: 'l', w, h: 24, l: { m: 'V', hug: [1, 0] } });
    const variant = [{ ...list(100), l: { m: 'V' } }];
    expect(check(stack, variant, stack, [list(200)]).ops).toEqual([{ p: [0], x: ['FILL', null] }]);
  });
});
