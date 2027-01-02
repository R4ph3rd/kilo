// A small screens set built without a browser: hand-written raw trees, as `serialize` returns them,
// matched against the committed component data.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildScreens } from '../lib/screens/build.mjs';
import { planScreens } from '../lib/screens/plan.mjs';
import { createMatcher } from '../lib/tokens.mjs';

const read = (file) => JSON.parse(readFileSync(resolve(import.meta.dirname, '..', file), 'utf8'));
export const data = read('kilo-ds.json');
export const tokens = createMatcher(read('../src/tokens/tokens.json'));

const ink = {
  color: 'rgb(11, 5, 29)',
  fontFamily: 'Figtree',
  fontSize: '16px',
  lineHeight: '24px',
};
const overline = {
  ...ink,
  fontSize: '12px',
  fontWeight: '700',
  lineHeight: '16px',
  letterSpacing: '0.5px',
  textTransform: 'uppercase',
};
const box = (name, rect, children = [], more = {}) => ({
  type: 'box',
  name,
  rect,
  style: {},
  children,
  ...more,
});
const text = (value, rect) => ({ type: 'text', text: value, rect, lines: 1, style: ink });

/** A screen holding a panel element that the component data knows, and a "button" layer. */
export const rawScreen = (w, h, title) =>
  box('screen', { x: 0, y: 0, w, h }, [
    // A neutral badge as the browser computes it.
    box(
      'div',
      { x: 16, y: 16, w: 136, h: 22 },
      [{ ...text(title, { x: 24, y: 19, w: 120, h: 16 }), style: overline }],
      {
        cls: ['kl-badge'],
        sem: 'Titre',
        style: {
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          columnGap: '4px',
          paddingTop: '3px',
          paddingRight: '8px',
          paddingBottom: '3px',
          paddingLeft: '8px',
          backgroundColor: 'rgb(241, 237, 228)',
          borderTopLeftRadius: '4px',
          borderTopRightRadius: '4px',
          borderBottomRightRadius: '4px',
          borderBottomLeftRadius: '4px',
        },
      },
    ),
    box('div', { x: 16, y: 64, w: 100, h: 48 }, [text('OK', { x: 16, y: 76, w: 20, h: 24 })], {
      sem: 'Bouton « OK »',
    }),
  ]);

const step = (id, title, state, more = {}) => ({
  id,
  title,
  state,
  viewports: ['Till'],
  go: async () => {},
  ...more,
});
const app = (id, title, order, flows) => ({
  app: { id, title, order },
  start: async () => ({}),
  flows,
});

export const apps = () => [
  {
    dir: 'store',
    ...app('store', 'Boutique', 2, [
      {
        id: 'accueil',
        title: 'Accueil',
        order: 1,
        steps: [step('a', 'Accueil', 'catalogue', { viewports: ['Mobile', 'Desktop'] })],
      },
    ]),
  },
  {
    dir: 'desktop',
    ...app('till', 'Caisse', 1, [
      {
        id: 'retour',
        title: 'Retour',
        order: 2,
        steps: [step('a', 'Retour', 'choix du ticket')],
      },
      {
        id: 'vente',
        title: 'Vente',
        order: 1,
        steps: [
          step('vide', 'Vente', 'ticket vide', {
            dark: true,
            next: { stepId: 'paiement', click: 'text=OK' },
          }),
          step('ouvert', 'Vente', 'ticket ouvert'),
          step('paiement', 'Paiement', 'espèces', {
            next: { stepId: 'retour/a', click: 'text=OK' },
          }),
        ],
      },
    ]),
  },
];

export function fixtureScreens(split) {
  const plan = planScreens(apps());
  const shots = new Map(
    plan.runs.map((run) => {
      const size = { Mobile: [390, 844], Desktop: [1440, 900] }[run.viewport] || [1280, 800];
      const raw = rawScreen(size[0], size[1], run.step.state);
      return [run.id, { light: raw, dark: raw, clicks: [{ x: 16, y: 64, w: 100, h: 48 }] }];
    }),
  );
  return buildScreens(plan, shots, data, tokens, split);
}
