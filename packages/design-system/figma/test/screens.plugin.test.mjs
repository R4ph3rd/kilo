/* global structuredClone */
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { bundle, pluginSource } from '../lib/bundle.mjs';
import { externalize } from '../lib/screens/files.mjs';
import { createFakeFigma } from './fakeFigma.mjs';
import { runPlugin } from './runPlugin.mjs';
import { data, fixtureScreens } from './screensFixture.mjs';

const source = pluginSource(resolve(import.meta.dirname, '../plugin'));
const code = (screens) => bundle({ ...data, screens }, source);
const screens = fixtureScreens();
const run = (figma, options = {}) =>
  runPlugin(figma, { source: code(options.screens || screens), ...options });

const logs = (figma) => figma.messages.filter((m) => m.type === 'log').map((m) => m.text);
const pageNames = (figma) => figma.root.children.map((p) => p.name);
const page = (figma, name) => figma.root.children.find((p) => p.name === name);
const frames = (figma) =>
  figma.root.children.flatMap((p) => p.findAll((n) => !!n.getPluginData('frame')));
const frame = (figma, key) => frames(figma).find((f) => f.getPluginData('frame') === key);
const JOURNEY = 'Caisse — Vente et retours et retour';
/** As the layer panel lists them: the last child first. */
const panel = (node) => node.children.slice().reverse();

describe('screens in the plugin', () => {
  let figma;
  beforeAll(async () => {
    figma = await run(createFakeFigma());
  }, 120000);

  it('finishes with the screen count', () => {
    expect(logs(figma).filter((l) => l.startsWith('Erreur'))).toEqual([]);
    expect(logs(figma).at(-1)).toContain('7 écrans');
    expect(figma.messages.filter((m) => m.type === 'progress').at(-1).label).toBe('Terminé');
  });

  it('creates the pages of the plan in order, each section behind an empty separator', () => {
    const groups = data.pages.map((g) => g.title || g.name);
    const foundations = [
      'Couleurs',
      'Typographie',
      'Espacements, rayons, tailles',
      'Icônes et illustrations',
    ];
    expect(pageNames(figma).slice(0, -1)).toEqual([
      'Couverture',
      'Sommaire',
      'Journal des versions',
      '———  FONDATIONS  ———',
      ...foundations,
      '———  COMPOSANTS  ———',
      ...groups,
      '———  CAISSE  ———',
      // The fixture's « retour » is in no journey; its link merges it with « vente ».
      'Caisse — Vente et retours et retour',
      '———  BOUTIQUE  ———',
      'Boutique — Accueil',
      '———  ANNEXES  ———',
      'Écarts',
      'Rapport de fidélité',
    ]);
    const separators = figma.root.children.filter((p) => p.name.startsWith('———'));
    expect(separators.map((p) => p.children.length)).toEqual([0, 0, 0, 0, 0]);
  });

  it('opens every page with a header: a large title, a line, the version and Storybook', () => {
    for (const p of figma.root.children.slice(0, -1).filter((x) => !x.name.startsWith('———'))) {
      const head = panel(p)[0];
      expect([p.name, head.name]).toEqual([p.name, `En-tête — ${p.name}`]);
      expect([head.x, head.y]).toEqual([0, 0]);
      expect(head.children[0].characters).toBe(p.name);
      expect(head.children[0].fontSize).toBe(96);
      expect(head.children[2].characters).toContain(`Version ${data.meta.version}`);
      expect(head.children[3].characters).toContain('/storybook/');
    }
  });

  const cardsOf = (name) =>
    page(figma, name)
      .children.find((n) => n.name.startsWith('Grille — '))
      .children.flatMap((column) => column.children);

  it('puts the content on white cards in columns, one per component in index order', () => {
    const group = data.pages.find((g) => g.components.includes('Button'));
    const cards = cardsOf(group.title || group.name);
    expect(cards.map((c) => c.name)).toEqual(group.components);
    for (const card of cards) {
      expect(card.layoutMode).toBe('VERTICAL');
      expect(card.paddingTop).toBe(64);
      expect(card.topLeftRadius).toBe(10);
      expect(card.boundVariables.topLeftRadius.name).toBe('rayon/radius-sm');
      expect(card.fills[0].boundVariables.color).toBeDefined();
      expect(card.strokes).toHaveLength(1);
      expect(card.children[0].characters).toBe(card.name);
      expect(card.children[0].fontSize).toBe(48);
    }
    const [grid] = page(figma, group.title || group.name).children.filter((n) =>
      n.name.startsWith('Grille'),
    );
    expect(grid.itemSpacing).toBe(160);
    expect(grid.children[0].itemSpacing).toBe(160);
  });

  it('lays each set on labelled axes without two variants on one spot', () => {
    const group = data.pages.find((g) => g.components.includes('Button'));
    const box = cardsOf(group.title || group.name)
      .find((c) => c.name === 'Button')
      .children.find((n) => n.name === 'Grille des variantes');
    const set = box.children.find((n) => n.type === 'COMPONENT_SET');
    const spots = set.children.map((v) => `${v.x}:${v.y}`);
    expect(new Set(spots).size).toBe(spots.length);
    const labels = box.children.filter((n) => n.type === 'TEXT').map((n) => n.characters);
    expect(labels.some((text) => /^\w+=/.test(text))).toBe(true);
    for (const variant of set.children) {
      expect(variant.x + variant.width).toBeLessThanOrEqual(set.width);
      expect(variant.y + variant.height).toBeLessThanOrEqual(set.height);
    }
  });

  it('shows the foundations as cards, one per token group', () => {
    expect(cardsOf('Couleurs').map((c) => c.name)).toEqual(['Couleurs Clair', 'Couleurs Sombre']);
    expect(cardsOf('Espacements, rayons, tailles').map((c) => c.name)).toEqual([
      'Espacements',
      'Rayons',
      'Cibles tactiles',
      'Tailles',
      'Points de rupture',
      'Ombres',
    ]);
    expect(cardsOf('Icônes et illustrations')[0].name).toBe('Icônes');
  });

  it('names its own layers', () => {
    const own = figma.root.children.flatMap((p) =>
      p.children.filter((n) => n.type === 'FRAME').flatMap((n) => [n, ...n.findAll(() => true)]),
    );
    const unnamed = own.filter((n) => n.name === 'FRAME' && !n.getPluginData('frame'));
    expect(unnamed.filter((n) => n.parent.name.startsWith('Grille'))).toEqual([]);
  });

  it('draws a flow as a white card: title band, labelled steps 200 px apart', () => {
    const section = page(figma, JOURNEY).children.find((n) => n.name === '10 Caisse — Vente');
    expect(section.fills[0].boundVariables.color).toBeDefined();
    const titles = section.findAll((n) => n.name === 'Titre');
    expect([titles[0].characters, titles[0].fontSize]).toEqual(['Vente', 96]);
    const vide = frame(figma, 'till/vente/vide/Till/light');
    const pay = frame(figma, 'till/vente/paiement/Till/light');
    expect(pay.x - (vide.x + vide.width)).toBeGreaterThanOrEqual(200);
    const step = section.findAll((n) => n.name === `Étape — ${vide.name}`)[0];
    expect(step.fontSize).toBe(32);
    expect(step.x).toBe(vide.x);
    expect(step.y + step.height).toBeLessThanOrEqual(vide.y);
    const state = section.findAll((n) => n.name.startsWith('État — '));
    expect(state.length).toBeGreaterThan(0);
  });

  it('builds sections and frames that read in order in the layer panel', () => {
    const section = page(figma, JOURNEY).children.find((n) => n.name === '10 Caisse — Vente');
    expect(
      panel(section)
        .filter((f) => f.type === 'FRAME')
        .map((f) => f.name),
    ).toEqual([
      '10.01 Vente — ticket vide',
      '10.03 Paiement — espèces',
      '10.02 Vente — ticket ouvert',
      '10.01 Vente — ticket vide · Sombre',
    ]);
    const [vide, pay, dark, open] = [
      'till/vente/vide/Till/light',
      'till/vente/paiement/Till/light',
      'till/vente/vide/Till/dark',
      'till/vente/ouvert/Till/light',
    ].map((k) => frame(figma, k));
    expect(pay.x).toBeGreaterThan(vide.x);
    expect(pay.y).toBe(vide.y);
    expect(open.x).toBe(vide.x);
    expect(dark.y).toBeGreaterThan(open.y);
    expect(dark.mode).toBeDefined();
  });

  it('places instances of the component sets, with the texts of the screen', () => {
    const instances = frame(figma, 'till/vente/vide/Till/light').findAll(
      (n) => n.type === 'INSTANCE',
    );
    expect(instances.map((i) => i.name)).toEqual(['Badge', 'Icon']);
    // The badge's optional icon is a nested instance, hidden here.
    expect(instances[1].parent).toBe(instances[0]);
    expect(instances[1].visible).toBe(false);
    expect(instances[0].mainComponent.parent.name).toBe('Badge');
    const texts = instances[0].findAll((n) => n.type === 'TEXT');
    expect(texts.map((t) => t.characters)).toEqual(['ticket vide']);
  });

  it('plays the flow: click, then navigate', () => {
    const from = frame(figma, 'till/vente/vide/Till/light');
    const to = frame(figma, 'till/vente/paiement/Till/light');
    const [reaction] = from.children[1].reactions;
    expect(reaction.actions[0]).toMatchObject({ navigation: 'NAVIGATE', destinationId: to.id });
    expect(page(figma, JOURNEY).flowStartingPoints[0].nodeId).toBe(from.id);
  });

  it('keeps every link of a journey on its page: no « Suite » label', () => {
    const pay = frame(figma, 'till/vente/paiement/Till/light');
    const to = frame(figma, 'till/retour/a/Till/light');
    expect(pay.children[1].reactions[0].actions[0].destinationId).toBe(to.id);
    expect(figma.root.findAll((n) => !!n.getPluginData('suite'))).toEqual([]);
  });

  it('stacks the flows of a journey under one header', () => {
    const own = panel(page(figma, JOURNEY));
    expect(own.map((n) => n.name)).toEqual([
      `En-tête — ${JOURNEY}`,
      '10 Caisse — Vente',
      '11 Caisse — Retour',
    ]);
    expect(own[0].children[1].characters).toBe('2 flux, 5 écrans : Vente, Retour.');
    const counts = own[1].findAll((n) => n.name === 'Couverture du flux')[0];
    expect(counts.characters).toBe('2 étapes · 3 états · 2 liens');
  });

  it('opens presentation mode on each flow, by name and viewport', () => {
    const names = (name) => page(figma, name).flowStartingPoints.map((p) => p.name);
    expect(names(JOURNEY)).toEqual(['Caisse — Vente', 'Caisse — Retour']);
    expect(names('Boutique — Accueil')).toEqual([
      'Boutique — Accueil · Mobile',
      'Boutique — Accueil · Desktop',
    ]);
  });

  it('labels a step left on another page, with a link to the frame', async () => {
    const apart = structuredClone(screens);
    apart.index.find((p) => p.key === 'till/retour').journey = 'Caisse — Ailleurs';
    const other = await run(createFakeFigma(), { screens: apart });
    const suites = other.root.findAll((n) => n.type === 'TEXT' && !!n.getPluginData('suite'));
    const pay = frame(other, 'till/vente/paiement/Till/light');
    const to = frame(other, 'till/retour/a/Till/light');
    const [label] = suites;
    expect(suites).toHaveLength(1);
    expect(label.characters).toBe('→ Suite : Caisse — Ailleurs / 11.01 Retour — choix du ticket');
    expect(label.hyperlink).toEqual({ type: 'NODE', value: to.id });
    expect(label.parent).toBe(pay.parent);
    expect(label.x).toBe(pay.x);
    expect(label.y).toBeGreaterThanOrEqual(pay.y + pay.height);
    expect(pay.children[1].reactions).toHaveLength(0);
    expect(logs(other).join('\n')).toContain('1 renvois « → Suite »');
  }, 120000);

  it('draws a hotspot over the clicked box when the layer does not stand for it', async () => {
    const zoned = structuredClone(screens);
    const [vente] = zoned.chunks[0].pages;
    const spec = vente.sections[0].frames.find((f) => f.key === 'till/vente/vide/Till/light');
    const to = 'till/vente/ouvert/Till/light';
    spec.link = { to, path: [1], box: [16, 64, 100, 48] };
    spec.more = [
      { to, path: [1], box: [200, 10, 40, 40] },
      { to, path: [], box: [4, 4, 300, 200], zone: true },
    ];
    const other = await run(createFakeFigma(), { screens: zoned });
    const from = frame(other, spec.key);
    const zones = from.children.filter((n) => n.name === 'Zone cliquable');
    // The larger one first, so that the smaller stays on top.
    expect(zones.map((z) => [z.x, z.y, z.width, z.height])).toEqual([
      [4, 4, 300, 200],
      [200, 10, 40, 40],
    ]);
    expect(zones.every((z) => z.reactions.length === 1 && z.fills.length === 0)).toBe(true);
    expect(from.children[1].reactions).toHaveLength(1);
  }, 120000);

  it('opens a dialog as an overlay, goes back with BACK, and keeps one click per layer', async () => {
    const dialog = structuredClone(screens);
    const [vente] = dialog.chunks[0].pages;
    const spec = vente.sections[0].frames.find((f) => f.key === 'till/vente/vide/Till/light');
    const to = 'till/vente/ouvert/Till/light';
    spec.link = { to, path: [1], overlay: true };
    spec.more = [
      { to, path: [0], back: true },
      { to, path: [1] },
    ];
    const other = await run(createFakeFigma(), { screens: dialog });
    const from = frame(other, spec.key);
    expect(from.children[1].reactions[0].actions[0]).toMatchObject({ navigation: 'OVERLAY' });
    expect(from.children[0].reactions[0].actions).toEqual([{ type: 'BACK' }]);
    expect(logs(other).join('\n')).toContain('1 transitions au même endroit');
  }, 120000);

  it('lists every page with a link in the contents', () => {
    const table = page(figma, 'Sommaire').findAll((n) => n.name === 'Tableau des pages')[0];
    const rows = table.children.map((r) => r.children.map((c) => c.characters));
    expect(rows).toContainEqual(['10 Caisse — Vente', JOURNEY, '4']);
    expect(rows.at(-1)).toEqual(['Total', '3 flux', '7']);
    const linked = table.children.filter((r) => r.children[0].hyperlink);
    expect(linked.length).toBe(rows.length - 2);
    expect(linked[0].children[0].hyperlink.type).toBe('NODE');
  });

  it('asks before replacing a finished file, and rebuilds it', async () => {
    const before = pageNames(figma);
    await run(figma);
    expect(figma.messages.some((m) => m.type === 'confirm')).toBe(true);
    expect(pageNames(figma)).toEqual(before);
    expect(frames(figma)).toHaveLength(7);
  }, 120000);
});

describe('three pages (Starter)', () => {
  it('uses three pages, with one section per flow in the same order', async () => {
    // A new file: the empty « Page 1 » is the third page of the limit.
    const figma = await run(createFakeFigma({ maxPages: 3, maxModes: 1 }));
    expect(logs(figma).filter((l) => l.startsWith('Erreur'))).toEqual([]);
    expect(pageNames(figma)).toEqual(['Couverture & fondations', 'Composants', 'Écrans']);
    const bands = (name) =>
      panel(page(figma, name))
        .filter((n) => n.name.startsWith('Bandeau — '))
        .map((n) => n.children[0].characters);
    expect(bands('Couverture & fondations')).toEqual(['FONDATIONS', 'ANNEXES']);
    expect(bands('Composants')).toEqual(['COMPOSANTS']);
    expect(bands('Écrans')).toEqual(['CAISSE', 'BOUTIQUE']);
    expect(panel(page(figma, 'Couverture & fondations'))[0].name).toBe('En-tête — Couverture');
    const all = panel(page(figma, 'Écrans')).filter((n) => n.type === 'SECTION');
    expect(all.map((s) => s.name)).toEqual([
      '10 Caisse — Vente',
      '11 Caisse — Retour',
      '30 Boutique — Accueil',
    ]);
    // Both flows are on one page: the cross-flow link exists.
    const pay = frame(figma, 'till/vente/paiement/Till/light');
    expect(pay.children[1].reactions).toHaveLength(1);
    expect(figma.root.findAll((n) => !!n.getPluginData('suite'))).toEqual([]);
    const dark = frame(figma, 'till/vente/vide/Till/dark');
    const bound = figma.variableList.find((v) => v.id === dark.fills[0]?.boundVariables.color.id);
    if (bound) {
      const collection = figma.collections.find((c) => c.id === bound.variableCollectionId);
      expect(collection.name).toBe('Couleurs (Sombre)');
    }
  }, 120000);
});

describe('instance overrides', () => {
  // A hand-made occurrence of committed variants: what the matcher emits, applied by the plugin.
  const button = data.components.find((c) => c.name === 'Button');
  const variant = button.variants.find(
    (v) => data.nodes[v.node].c.length === 2 && data.nodes[data.nodes[v.node].c[0][0]].as,
  );
  const icon = data.components
    .find((c) => c.name === 'Icon')
    .variants.filter((v) => v.props.name)
    .at(-1);
  const out = structuredClone(screens);
  const [chunk] = out.chunks;
  const spec = chunk.pages[0].sections[0].frames[0];
  const add = (node) => chunk.nodes.push(node) - 1;
  const instance = add({
    t: 'C',
    of: 'Button',
    p: variant.props,
    w: 300,
    h: 48,
    o: [
      {
        p: [0],
        swap: { of: 'Icon', p: icon.props },
        rs: [24, 24],
        c: [['#0b051d', { v: 'leaf' }]],
      },
      { p: [1], t: 'Encaisser' },
      { p: [], f: { v: 'leaf' }, l: { gap: 12 } },
    ],
  });
  const hidden = add({
    t: 'C',
    of: 'Button',
    p: variant.props,
    w: 120,
    h: 48,
    o: [{ p: [0], hide: 1 }],
  });
  spec.node = add({
    t: 'F',
    n: 'screen',
    w: 400,
    h: 200,
    l: { m: 'V' },
    c: [
      [instance, 0, 0, 0, 1],
      [hidden, 0, 60],
    ],
  });

  it('swaps, hides, rewrites, repaints and fills without a refusal', async () => {
    const figma = await run(createFakeFigma(), { screens: out });
    expect(logs(figma).filter((l) => /Erreur|refusés/.test(l))).toEqual([]);
    const [first, second] = frame(figma, spec.key).children;
    expect(first.layoutSizingHorizontal).toBe('FILL');
    expect(first.itemSpacing).toBe(12);
    const [glyph, label] = first.children;
    expect(glyph.type).toBe('INSTANCE');
    expect(glyph.mainComponent.name).toContain(`name=${icon.props.name}`);
    expect(glyph.width).toBe(24);
    expect(label.characters).toBe('Encaisser');
    expect(second.children[0].visible).toBe(false);
    // The component keeps its own icon: the override stays on the instance.
    expect(first.mainComponent.children[0].mainComponent).not.toBe(glyph.mainComponent);
  }, 120000);

  it('reports an override Figma refuses, and goes on', async () => {
    const broken = structuredClone(out);
    broken.chunks[0].nodes[instance].o.push({ p: [9], t: 'x' });
    const figma = await run(createFakeFigma(), { screens: broken });
    expect(logs(figma).join('\n')).toContain('refusés par Figma : t 1');
    expect(logs(figma).at(-1)).toContain('Terminé');
  }, 120000);
});

describe('containers', () => {
  // A panel of the committed data holding one line of text, as the matcher emits it.
  const slot = data.components
    .find((c) => c.name === 'Panel')
    .variants.find((v) => v.props.Exemple === 'Slot' || v.props.story === 'Slot');
  const out = structuredClone(screens);
  const [chunk] = out.chunks;
  const [first, second] = chunk.pages[0].sections[0].frames;
  const add = (node) => chunk.nodes.push(node) - 1;
  const label = add({
    t: 'T',
    s: 'Dans le panneau',
    w: 120,
    h: 24,
    ff: 'Figtree',
    fs: 16,
    fw: 400,
  });
  const content = add({ t: 'F', n: 'Contenu', w: 300, h: 80, c: [[label, 0, 0]] });
  const panel = add({
    t: 'C',
    of: 'Panel',
    p: slot.props,
    w: 300,
    h: 80,
    hg: [1, 1],
    slot: content,
  });
  for (const spec of [first, second])
    spec.node = add({ t: 'F', n: 'screen', w: 400, h: 200, c: [[panel, 0, 0]] });

  it('keeps the container an instance, its content a local component on a hidden section', async () => {
    const figma = await run(createFakeFigma(), { screens: out });
    expect(logs(figma).filter((l) => /Erreur|refusés/.test(l))).toEqual([]);
    const [section] = figma.root.findAll(
      (n) => n.type === 'SECTION' && n.name === 'Contenus locaux',
    );
    expect(section.visible).toBe(false);
    // One component for one content, shared by the frames that show it.
    expect(section.children.map((c) => c.name)).toEqual([`${first.name} / contenu`]);
    for (const spec of [first, second]) {
      const [instance] = frame(figma, spec.key).children;
      expect(instance.mainComponent.parent.name).toBe('Panel · Exemples');
      expect(instance.children[0].mainComponent).toBe(section.children[0]);
    }
    const [text] = section.children[0].findAll((n) => n.type === 'TEXT');
    expect(text.characters).toBe('Dans le panneau');
  }, 120000);
});

describe('chunks and resume', () => {
  const split = externalize(fixtureScreens({ splitAt: 100, chunkSize: 100 }));
  const uiFiles = Object.fromEntries([
    ['main', '<p></p>'],
    ...split.files.map((f) => [f.name, f.content]),
  ]);

  it('loads the chunk documents one after the other', async () => {
    const figma = await run(createFakeFigma(), { screens: split.screens, uiFiles });
    expect(logs(figma).join('\n')).toContain('Écrans chargés : 3 fichiers.');
    expect(frames(figma)).toHaveLength(7);
  }, 120000);

  it('resumes an interrupted run at the first unfinished flow', async () => {
    const figma = createFakeFigma();
    const createSection = figma.createSection;
    let calls = 0;
    figma.createSection = () => {
      if (++calls === 2) throw new Error('coupure');
      return createSection();
    };
    await run(figma);
    expect(logs(figma).at(-1)).toContain('coupure');
    const kept = frame(figma, 'till/vente/vide/Till/light');
    const sets = figma.calls.combineAsVariants;
    figma.createSection = createSection;
    await run(figma);
    expect(figma.messages.some((m) => m.type === 'confirm')).toBe(false);
    expect(logs(figma).join('\n')).toContain('Reprise');
    expect(figma.calls.combineAsVariants).toBe(sets);
    expect(frame(figma, 'till/vente/vide/Till/light')).toBe(kept);
    expect(frames(figma)).toHaveLength(7);
    expect(kept.children[1].reactions).toHaveLength(1);
  }, 120000);
});
