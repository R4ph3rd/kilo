#!/usr/bin/env node
// Checks a shop's `site/` folder, then that the store builds (K-PLT-144).
// Usage: pnpm site:check [dir]   (default apps/store/site)
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { checkSite, report } from './site-check/rules.mjs';
import { buildStore, loadStoreModules, storeRoot } from './site-check/store.mjs';

const arg = process.argv[2];
const dir = arg ? resolve(process.env.INIT_CWD ?? process.cwd(), arg) : join(storeRoot, 'site');

const [validator] = await loadStoreModules('/src/site/validate.ts');
const errors = checkSite(dir, validator);
if (!errors.length) {
  const out = mkdtempSync(join(tmpdir(), 'kilo-site-check-'));
  try {
    await buildStore(out);
  } catch (e) {
    errors.push(`La construction de la boutique a échoué : ${e instanceof Error ? e.message : e}`);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}
process.exitCode = report(errors);
