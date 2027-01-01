// @vitest-environment node
/* global structuredClone */
// The plugin builds on the emulator, then measures itself with « Vérifier ».
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { measure } from '../lib/fidelity.mjs';

const read = (file) => JSON.parse(readFileSync(resolve(import.meta.dirname, file), 'utf8'));
const committed = read('../kilo-ds.json');
const componentsOnly = (data) => ({ ...data, screens: { index: [], chunks: [], ecarts: [] } });
const problems = ({ off, overlaps, overflow, wrap, missing }) => ({
  off,
  overlaps,
  overflow,
  wrap,
  missing,
});
const none = { off: 0, overlaps: 0, overflow: 0, wrap: 0, missing: 0 };

/**
 * The differences left on the whole library, each with its reason (« écarts »).
 * ProductCard: Chromium sets tabular figures on prices, Figma's plugin API cannot.
 * RepackLabel: a line of text one pixel taller than its box, kept inside it by Figma.
 */
const ALLOWED = { ProductCard: { off: 5 }, RepackLabel: { overflow: 1 } };

describe('fidelity of the components (emulated)', () => {
  const fixture = read('fixtures/fidelity.json');

  it('lays every box of the extract within 1 px of the capture', async () => {
    const report = await measure(fixture);
    expect(report.refused).toEqual([]);
    expect(report.totals.components.nodes).toBeGreaterThan(1000);
    expect(report.worst).toEqual([]);
    expect(problems(report.totals.components)).toEqual(none);
  }, 120000);

  it('reports a grid that gets the wrong number of rows', async () => {
    const broken = structuredClone(fixture);
    const pad = broken.nodes.find((n) => n.n === 'kl-pad__keys' && n.l.wrap);
    // One column less fits.
    pad.l = { ...pad.l, gap: 40, b: undefined };
    const report = await measure(broken);
    expect(report.totals.components.wrap).toBeGreaterThan(0);
    expect(report.worst.map((w) => w.kind)).toContain('wrap');
    expect(report).toMatchObject({ format: 'kilo-figma-fidelity', threshold: 1 });
  }, 120000);
});

// Data generated before K-DSY-058 has no `meta.layout`: nothing to hold it to.
describe.runIf(committed.meta.layout >= 2)('fidelity of the committed components', () => {
  let report;
  beforeAll(async () => {
    report = await measure(componentsOnly(committed));
  }, 600000);

  it('has no difference beyond the listed écarts', () => {
    for (const [name, group] of Object.entries(report.components)) {
      const allowed = ALLOWED[name] || {};
      for (const [kind, count] of Object.entries(problems(group)))
        expect(count, `${name} ${kind}`).toBeLessThanOrEqual(allowed[kind] || 0);
    }
  });
});
