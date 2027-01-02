// Fails when a screen, panel or dialog component of the till is reached by no scenario. No browser.
//   node --test apps/desktop/figma/coverage.test.mjs
//
// Why a record: static analysis of the scenarios cannot tell which branches of a component tree a
// click sequence reaches. The list of components is read from the sources; what is reached was read
// from the React fiber tree of every frame (unminified build, so names survive), counting only
// components that drew something. `node figma/run.mjs` writes that record (reached.json) after a
// complete clean run: a new component fails here until a scenario shows it and the run is redone.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  planScreens,
  transitionsOf,
} from '../../../packages/design-system/figma/lib/screens/plan.mjs';
import { componentsInSources, REACHED } from './lib/reached.mjs';
import { app, flows, start } from './scenarios.mjs';

const steps = flows.flatMap((f) => f.steps);
const ids = steps.map((s) => s.id);

/** Development tools, absent from a production build: never part of a frame. */
const DEV_ONLY = new Set(['ScaleSimulator']);

test('every feature component is reached by a scenario', () => {
  const reached = JSON.parse(readFileSync(REACHED, 'utf8'));
  const declared = componentsInSources();
  assert.ok(declared.size > 50, 'the source scan found too few components');
  const missing = [...declared]
    .filter(([name]) => !DEV_ONLY.has(name) && !ids.includes(reached[name]))
    .map(([name, file]) => `${name} (src/features/${file})`);
  assert.deepEqual(
    missing,
    [],
    'add a scenario that shows these components, then run figma/run.mjs',
  );
});

test('ids are unique, next links and variants point to a step', () => {
  assert.equal(new Set(ids).size, ids.length);
  steps.forEach((s, i) => {
    for (const next of transitionsOf(s))
      assert.ok(ids.includes(next.stepId), `${s.id}: ${next.stepId}`);
    if (s.variantOf) assert.ok(ids.slice(0, i).includes(s.variantOf), `${s.id}: ${s.variantOf}`);
  });
});

test('the generator reads the scenarios: one column per main step, pages 10 to 29', () => {
  const { pages } = planScreens([{ dir: 'desktop', app, start, flows }]);
  assert.equal(pages.length, flows.length);
  assert.match(pages.at(-1).title, /^29 /);
  const columns = new Set(
    pages.flatMap((p) =>
      p.sections.flatMap((s) => s.frames.map((f) => `${p.key} ${s.title} ${f.col}`)),
    ),
  );
  assert.equal(columns.size, steps.filter((s) => !s.variantOf).length);
  assert.ok(
    pages.every((p) => !JSON.stringify(p).includes('\u200b')),
    'no invisible character',
  );
});
