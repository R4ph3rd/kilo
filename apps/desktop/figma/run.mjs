/* global console, process */
// `node figma/run.mjs [--only <regex>]` runs the scenarios once; `--twice` runs them twice (fresh
// contexts, then reused pages) and fails if any screenshot differs.
import { run } from './lib/run.mjs';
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
if (args.includes('--twice')) {
  const second = await run({ name: 'run2', only, reuse: true });
  const diff = first.filter((r, i) => r.hash !== second[i].hash);
  for (const r of diff) console.log(`DIFF ${r.key}`);
  console.log(`identical ${first.length - diff.length}/${first.length}`);
  bad = bad.concat(diff);
}
process.exit(bad.length ? 1 : 0);
