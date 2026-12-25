// Entry of the checker of the exported template: `node tools/site-check.mjs [site folder]`.
// Vite bundles it with the validator into one file at export time (scripts/export-boutique.mjs).
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkSiteConfigText, formatSiteError } from '../../apps/store/src/site/validate.ts';
import { checkSite, report } from './rules.mjs';

const dir = process.argv[2]
  ? resolve(process.argv[2])
  : fileURLToPath(new URL('../site', import.meta.url));
process.exitCode = report(checkSite(dir, { checkSiteConfigText, formatSiteError }));
