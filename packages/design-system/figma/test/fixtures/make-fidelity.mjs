#!/usr/bin/env node
/* global process, console */
// Cuts the components the emulator check runs on out of a freshly generated kilo-ds.json:
//   node figma/generate.mjs --no-screens --out <dir>
//   node figma/test/fixtures/make-fidelity.mjs <dir>/kilo-ds.json
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { prune, totals } from '../../lib/model.mjs';

/** The families the first run in Figma got wrong: grids, segments, rows of controls, icons. */
const NAMES = [
  'Icon',
  'Button',
  'SegmentedControl',
  'Badge',
  'Numpad',
  'Panel',
  'ProductTile',
  'PaymentPanel',
  'ShelfLabel',
  'OrderCard',
  'CategoryNav',
  'SlotPicker',
];
const PER_COMPONENT = 10;

const data = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const components = data.components
  .filter((c) => NAMES.includes(c.name))
  .map((c) => {
    if (c.name === 'Icon') return c;
    const main = c.variants.filter((v) => v.props.Exemple === undefined);
    const rest = c.variants.filter((v) => v.props.Exemple !== undefined);
    const variants = [...main.slice(0, PER_COMPONENT), ...rest.slice(0, PER_COMPONENT)];
    const properties = {};
    for (const v of variants)
      for (const [k, value] of Object.entries(v.props))
        properties[k] = [...new Set([...(properties[k] || []), value])];
    return { ...c, variants, properties };
  });
const { nodes, svgs } = prune(components, data.nodes, data.svgs);
const pages = data.pages
  .map((p) => ({ ...p, components: p.components.filter((n) => NAMES.includes(n)) }))
  .filter((p) => p.components.length);
const out = {
  meta: data.meta,
  tokens: data.tokens,
  pages,
  components,
  nodes,
  svgs,
  ecarts: [],
  totals: totals([]),
  skipped: [],
  screens: { index: [], chunks: [], ecarts: [] },
};
const file = resolve(import.meta.dirname, 'fidelity.json');
writeFileSync(file, `${JSON.stringify(out)}\n`);
console.log(`${file}: ${components.length} composants, ${nodes.length} calques`);
