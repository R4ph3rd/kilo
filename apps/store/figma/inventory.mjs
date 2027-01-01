/* global console */
// Rewrites the tables of docs/design-system/screens/store.md and launcher.md from their scenarios:
// order, numbers and the « Suite » column. Name, id and sources of a row are kept as written; the
// text around the tables is untouched. `node apps/store/figma/inventory.mjs`.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { transitionsOf } from '../../../packages/design-system/figma/lib/screens/plan.mjs';

const repo = resolve(import.meta.dirname, '../../..');
const two = (n) => String(n).padStart(2, '0');

for (const [dir, file] of [
  ['store', 'store.md'],
  ['server-launcher', 'launcher.md'],
]) {
  const { flows } = await import(`../../${dir}/figma/scenarios.mjs`);
  const path = resolve(repo, 'docs/design-system/screens', file);
  const lines = readFileSync(path, 'utf8').split('\n');
  const rows = new Map();
  for (const line of lines) {
    const id = line.match(/^\|\s*\d+\.\d+\s*\|[^|]*\|\s*`([^`]+)`/)?.[1];
    if (id)
      rows.set(
        id,
        line.split('|').map((c) => c.trim()),
      );
  }
  const number = new Map(
    flows.flatMap((f) => f.steps.map((s, i) => [s.id, `${two(f.order)}.${two(i + 1)}`])),
  );
  const row = (step) => {
    const kept = rows.get(step.id);
    if (!kept) throw new Error(`${file} : ligne absente pour « ${step.id} »`);
    const list = transitionsOf(step);
    const ids = (back) => list.filter((n) => !!n.back === back).map((n) => `\`${n.stepId}\``);
    const cell = [
      ids(false).join(', '),
      ids(true).length ? `retour : ${ids(true).join(', ')}` : '',
      step.variantOf ? `état de ${number.get(step.variantOf)}` : '',
    ]
      .filter(Boolean)
      .join(' ; ');
    return `| ${number.get(step.id)} | ${kept[2]} | \`${step.id}\` | ${kept[4]} | ${cell} |`;
  };
  const out = [];
  let flow = -1;
  let written = false;
  for (const line of lines) {
    if (/^\|\s*\d+\.\d+\s*\|/.test(line)) {
      if (!written) out.push(...flows[flow].steps.map(row));
      written = true;
      continue;
    }
    if (/^\|\s*N°\s*\|/.test(line)) {
      flow += 1;
      written = false;
    }
    out.push(line);
  }
  writeFileSync(path, out.join('\n'));
  console.log(`${file} : ${rows.size} écrans`);
}
