// reached.json: for each component of src/features seen on screen, the first step that shows it.
// Written by a complete run of the scenarios, read by coverage.test.mjs (which has no browser).
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { flows } from '../scenarios.mjs';

const FIGMA_DIR = resolve(import.meta.dirname, '..');
const FEATURES = resolve(FIGMA_DIR, '..', 'src', 'features');
export const REACHED = join(FIGMA_DIR, 'reached.json');

/** PascalCase function or class exports: by name, by default, or listed in `export { }`. */
const DECLARED =
  /^export\s+(?:default\s+)?(?:async\s+)?(?:function|class|const)\s+([A-Z]\w*[a-z]\w*)/gm;
const LISTED = /^export\s+(?:default\s+|\{\s*)([A-Z]\w*[a-z]\w*(?:\s*,\s*[A-Z]\w*)*)\s*\}?;/gm;

/** Component name -> file, for every component exported under src/features. */
export function componentsInSources() {
  const found = new Map();
  for (const file of readdirSync(FEATURES, { recursive: true }).sort()) {
    if (!file.endsWith('.tsx') || /\.(test|stories)\.tsx$/.test(file)) continue;
    const source = readFileSync(join(FEATURES, file), 'utf8');
    for (const m of source.matchAll(DECLARED)) found.set(m[1], file);
    for (const m of source.matchAll(LISTED))
      for (const name of m[1].split(',')) found.set(name.trim(), file);
  }
  return found;
}

export function writeReached(records) {
  const order = flows.flatMap((f) => f.steps.map((s) => s.id));
  const sorted = [...records].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  const reached = {};
  for (const name of [...componentsInSources().keys()].sort()) {
    const first = sorted.find((r) => r.components.includes(name));
    if (first) reached[name] = first.id;
  }
  writeFileSync(REACHED, `${JSON.stringify(reached, null, 2)}\n`);
}
