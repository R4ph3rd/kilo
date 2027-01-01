/* global console, process */
// Flows of the apps without a browser: coverage per flow, the steps no transition reaches, the
// links that cross two pages and the inventory entries without a screen. Exits 1 on the last two,
// or on a flow that is in no journey. `node figma/flows.mjs`.
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { checkInventory, flowCoverage, INVENTORIES } from './lib/screens/inventory.mjs';
import { JOURNEYS, loadApps, planScreens } from './lib/screens/plan.mjs';

const repo = resolve(import.meta.dirname, '../../..');
const apps = await loadApps(join(repo, 'apps'));
const plan = planScreens(apps);
const coverage = flowCoverage(plan);
for (const f of coverage) {
  const alone = f.alone.length ? `, sans transition : ${f.alone.join(' ')}` : '';
  console.log(
    `${f.journey} | ${f.title} : ${f.steps} étapes, ${f.states} états, ${f.links} liens${alone}`,
  );
}

const journey = new Map(plan.pages.map((p) => [p.key, p.journey]));
const pageOf = (key) => journey.get(key.split('/').slice(0, 2).join('/'));
const crossing = plan.links.filter((l) => pageOf(l.from) !== pageOf(l.to)).length;
const problems = apps.flatMap(({ dir, flows }) => {
  const known = (JOURNEYS[dir] || []).flatMap(([, ids]) => ids);
  const lost = flows.filter((f) => !known.includes(f.id));
  const file = join(repo, 'docs/design-system/screens', INVENTORIES[dir]);
  return [
    ...lost.map((f) => `flux « ${f.id} » sans parcours (JOURNEYS, figma/lib/screens/plan.mjs)`),
    ...(existsSync(file) ? checkInventory(plan, dir, readFileSync(file, 'utf8')) : []),
  ];
});
console.log(`${plan.links.length} liens de cadre à cadre, ${crossing} entre deux pages`);
for (const problem of problems) console.error(problem);
if (problems.length || crossing) process.exitCode = 1;
