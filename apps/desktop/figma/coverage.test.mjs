/* global process */
// Every screen, panel or dialog component under src/features must be on screen in at least one
// scenario frame. Run with `node --test apps/desktop/figma/coverage.test.mjs` (a few minutes).
//
// Why runtime tracing: static analysis of the scenarios cannot tell which branches of a component
// tree a click sequence reaches. The list of components is read from the sources; what is reached
// is read from the React fiber tree of every frame (the build is unminified, so names survive),
// counting only components that drew something.
//
// `KILO_FIGMA_MANIFEST=<manifest.json>` checks an existing run instead of running the scenarios.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { run } from './lib/run.mjs';

const FEATURES = resolve(import.meta.dirname, '..', 'src', 'features');
/** PascalCase function or class exports: by name, by default, or listed in `export { }`. */
const DECLARED =
  /^export\s+(?:default\s+)?(?:async\s+)?(?:function|class|const)\s+([A-Z]\w*[a-z]\w*)/gm;
const LISTED = /^export\s+(?:default\s+|\{\s*)([A-Z]\w*[a-z]\w*(?:\s*,\s*[A-Z]\w*)*)\s*\}?;/gm;

function componentsInSources() {
  const found = new Map();
  for (const file of readdirSync(FEATURES, { recursive: true })) {
    if (!file.endsWith('.tsx') || /\.(test|stories)\.tsx$/.test(file)) continue;
    const source = readFileSync(join(FEATURES, file), 'utf8');
    for (const m of source.matchAll(DECLARED)) found.set(m[1], file);
    for (const m of source.matchAll(LISTED))
      for (const name of m[1].split(',')) found.set(name.trim(), file);
  }
  return found;
}

test('every feature component is reached by a scenario', { timeout: 3_600_000 }, async () => {
  const manifest = process.env.KILO_FIGMA_MANIFEST;
  const records = manifest
    ? JSON.parse(readFileSync(manifest, 'utf8'))
    : await run({ name: 'coverage' });
  assert.deepEqual(
    records.filter((r) => r.failed || r.errors.length).map((r) => r.key),
    [],
    'scenarios that did not run cleanly',
  );
  const reached = new Set(records.flatMap((r) => r.components));
  const declared = componentsInSources();
  assert.ok(declared.size > 50, 'the source scan found too few components');
  const missing = [...declared]
    .filter(([name]) => !reached.has(name))
    .map(([name, file]) => `${name} (src/features/${file})`);
  assert.deepEqual(missing, [], 'add a scenario that shows these components');
});
