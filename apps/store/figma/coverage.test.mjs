// Fails when a screen, a component or a route of the store is reached by no scenario.
//   node --test apps/store/figma/coverage.test.mjs
// Static: check.mjs proves in a browser that each declared component is really on screen.
/* global URL */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { transitionsOf } from '../../../packages/design-system/figma/lib/screens/plan.mjs';
import { markers } from './markers.mjs';
import { flows } from './scenarios.mjs';

const src = new URL('../src/', import.meta.url);
const steps = flows.flatMap((f) => f.steps);
const shown = new Set(steps.flatMap((s) => s.screens));

/** Names of the components exported by the `.tsx` files of a folder (not the tests). */
const components = (dir) =>
  readdirSync(new URL(dir, src))
    .filter((f) => f.endsWith('.tsx') && !f.includes('.test.') && f !== 'context.tsx')
    .map((f) => f.replace('.tsx', ''));

/** `CartPage.tsx` exports `CartPage`, `Order.tsx` is marked `Order`, `CartView.tsx` `CartView`. */
test('every screen and component file is shown by a scenario', () => {
  for (const name of [...components('screens/'), ...components('components/')]) {
    assert.ok(markers[name], `${name}: add a marker in markers.mjs`);
    assert.ok(shown.has(name), `${name}: no scenario shows it`);
  }
});

test('every route has a scenario', () => {
  const routes = [...readFileSync(new URL('lib/route.ts', src), 'utf8').matchAll(/case '(\w+)':/g)];
  assert.ok(routes.length >= 8);
  const screenOf = {
    categorie: 'Category',
    recherche: 'Search',
    produit: 'Product',
    offre: 'Offer',
    panier: 'CartPage',
    commande: 'Checkout',
    compte: 'Account',
    confidentialite: 'Privacy',
  };
  for (const [, route] of routes) {
    assert.ok(screenOf[route], `new route « ${route} »: add its scenario`);
    assert.ok(shown.has(screenOf[route]), `route « ${route} »: no scenario`);
  }
});

test('ids are unique and every next link points to a step', () => {
  const ids = steps.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const s of steps)
    for (const next of transitionsOf(s)) assert.ok(ids.includes(next.stepId), next.stepId);
});
