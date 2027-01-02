/* global console, process */
// `node figma/run.mjs [--only <regex>]` runs the scenarios once; `--twice` runs them twice (fresh
// contexts, then reused pages) and fails if any screenshot differs. A clean run of everything
// rewrites reached.json.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { OUT, run } from './lib/run.mjs';
import { writeReached } from './lib/reached.mjs';
import { flows } from './scenarios.mjs';

const args = process.argv.slice(2);
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;
const first = await run({ name: 'run1', only });
let bad = first.filter((r) => r.failed || r.errors.length);
for (const r of bad) if (r.errors.length) console.log(`ERROR ${r.key}: ${r.errors.join('; ')}`);
const steps = flows.reduce((a, f) => a + f.steps.length, 0);
const variants = flows.reduce((a, f) => a + f.steps.filter((s) => s.variantOf).length, 0);
console.log(
  `flows ${flows.length}, steps ${steps - variants}, state variations ${variants}, states ${steps}, frames ${first.length}, failed ${bad.length}`,
);
// The record the coverage test reads: only a complete, clean run may write it.
if (!only && !bad.length) writeReached(first);
/** Requests that got past the mocks, by host. */
function escaped(name) {
  const hosts = JSON.parse(readFileSync(join(OUT, name, 'escapes.json'), 'utf8'));
  const count = {};
  for (const h of hosts) count[h] = (count[h] ?? 0) + 1;
  console.log(`${name} requests past the mocks: ${hosts.length} ${JSON.stringify(count)}`);
  return Object.keys(count).filter((h) => h.startsWith('sync.kilo.test'));
}
let leaked = escaped('run1');
if (args.includes('--twice')) {
  const second = await run({ name: 'run2', only, reuse: true });
  const diff = first.filter((r, i) => r.hash !== second[i].hash);
  for (const r of diff) console.log(`DIFF ${r.key}`);
  console.log(`identical ${first.length - diff.length}/${first.length}`);
  bad = bad.concat(diff);
  leaked = leaked.concat(escaped('run2'));
}
process.exit(bad.length || leaked.length ? 1 : 0);
