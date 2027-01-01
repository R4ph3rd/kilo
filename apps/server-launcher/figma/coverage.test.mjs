// Fails when a component, a state or an error of the launcher is reached by no scenario.
//   node --test apps/server-launcher/figma/coverage.test.mjs
// Static: apps/store/figma/check.mjs proves in a browser that each component is really on screen.
/* global URL */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { transitionsOf } from '../../../packages/design-system/figma/lib/screens/plan.mjs';
import { markers } from './markers.mjs';
import { flows } from './scenarios.mjs';

const src = new URL('../src/', import.meta.url);
const read = (file) => readFileSync(new URL(file, src), 'utf8');
const steps = flows.flatMap((f) => f.steps);

test('every component file is shown by a scenario', () => {
  const names = readdirSync(src)
    .filter((f) => f.endsWith('.tsx') && !f.includes('.test.') && f !== 'main.tsx')
    .map((f) => f.replace('.tsx', ''));
  for (const name of names) {
    assert.ok(markers[name], `${name}: add a marker in markers.mjs`);
    assert.ok(
      steps.some((s) => s.screens.includes(name)),
      `${name}: no scenario shows it`,
    );
  }
});

test('every view state has a scenario', () => {
  const states = /type ViewState = ([^;]+);/.exec(read('model.ts'))[1].match(/\w+/g);
  assert.equal(states.length, 5);
  for (const state of states)
    assert.ok(
      steps.some((s) => s.view === state),
      state,
    );
});

test('every error of describeError has a scenario', () => {
  const keys = [...read('model.ts').matchAll(/title: t\('(launcher\.error\.\w+)'/g)];
  assert.ok(keys.length >= 7);
  for (const [, key] of keys)
    assert.ok(
      steps.some((s) => s.error === key),
      key,
    );
});

test('ids are unique and every next link points to a step', () => {
  const ids = steps.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const s of steps)
    for (const next of transitionsOf(s)) assert.ok(ids.includes(next.stepId), next.stepId);
});
