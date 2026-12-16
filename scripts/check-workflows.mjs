#!/usr/bin/env node
// Offline sanity check of .github/workflows/*.yml (actionlint is not available offline).
// Needs python3 with PyYAML to parse; checks the shape every job must have.
// Usage: node scripts/check-workflows.mjs
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Workflows that are tag-driven on purpose. */
const TAG_ONLY_ALLOWED = new Set(['release.yml']);

/** Errors for a `push` trigger that filters on tags only (branch pushes would never run). */
export function pushFilterErrors(file, wf) {
  const on = wf.on ?? wf.true;
  const push = on && typeof on === 'object' && !Array.isArray(on) ? on.push : undefined;
  if (!push || typeof push !== 'object') return [];
  const hasBranches = push.branches !== undefined || push['branches-ignore'] !== undefined;
  const tagOnly = push.tags !== undefined || push['tags-ignore'] !== undefined;
  if (tagOnly && !hasBranches && !TAG_ONLY_ALLOWED.has(basename(file))) {
    return [
      `${file}: push filter has only tags/tags-ignore, so branch pushes never run (add branches)`,
    ];
  }
  return [];
}

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', '.github', 'workflows');
const py = `
import sys, json, yaml
out = {}
for f in sys.argv[1:]:
    with open(f) as h:
        out[f] = yaml.safe_load(h)
print(json.dumps(out))
`;

function main() {
  const files = readdirSync(dir)
    .filter((f) => f.endsWith('.yml'))
    .map((f) => join(dir, f));
  const r = spawnSync('python3', ['-c', py, ...files], { encoding: 'utf8' });
  if (r.status !== 0) {
    process.stderr.write(`YAML parse failed:\n${r.stderr}`);
    process.exit(1);
  }
  const docs = JSON.parse(r.stdout);
  let errors = 0;
  const fail = (m) => {
    process.stderr.write(`${m}\n`);
    errors++;
  };
  for (const [file, wf] of Object.entries(docs)) {
    const on = wf.on ?? wf.true; // YAML 1.1 parses a bare `on` key as boolean true
    if (!on) fail(`${file}: no triggers`);
    for (const m of pushFilterErrors(file, wf)) fail(m);
    const jobs = wf.jobs ?? {};
    for (const [id, job] of Object.entries(jobs)) {
      if (!job['runs-on'] && !job.uses) fail(`${file}: job ${id} has neither runs-on nor uses`);
      if (!job.uses && !Array.isArray(job.steps)) fail(`${file}: job ${id} has no steps`);
      for (const n of [job.needs ?? []].flat()) {
        if (!jobs[n]) fail(`${file}: job ${id} needs unknown job ${n}`);
      }
      if (job.uses?.startsWith('./')) {
        const target = join(dir, '..', '..', job.uses.slice(2));
        if (!files.includes(target)) fail(`${file}: job ${id} uses missing ${job.uses}`);
      }
    }
  }
  if (errors) process.exit(1);
  process.stdout.write(`workflows ok: ${Object.keys(docs).length} files\n`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
