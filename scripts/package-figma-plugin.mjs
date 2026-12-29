#!/usr/bin/env node
// Zips the Figma plugin as kilo-figma-plugin-<version>.zip (folder kilo-figma-plugin/), after
// checking that the committed generated files are up to date (K-PLT-154).
// Usage: node scripts/package-figma-plugin.mjs [--out <dir>] [--check]
//   --check only runs the staleness check. Needs git, `zip` and Chromium for Playwright
//   (PW_CHROMIUM_PATH picks another one).
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const PLUGIN_DIR = 'packages/design-system/figma/plugin';
export const PLUGIN_FILES = ['manifest.json', 'code.js', 'ui.html'];
export const FOLDER = 'kilo-figma-plugin';
export const DATA_FILE = 'packages/design-system/figma/kilo-ds.json';
export const GENERATED = [DATA_FILE, `${PLUGIN_DIR}/code.js`];

function runGenerator(root, env) {
  const r = spawnSync('pnpm', ['--filter', '@kilo/design-system', 'figma'], {
    cwd: root,
    env,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (r.status !== 0) throw new Error('the Figma generator failed');
}

/**
 * Runs the generator and throws when it changes a generated file. The committed date is passed
 * back to the generator: it follows the last commit of the inputs, which a commit holding both a
 * change and its regenerated files, a squash, a merge or a shallow clone all move.
 */
export function checkGenerated(root, generate = runGenerator) {
  const { date } = JSON.parse(readFileSync(join(root, DATA_FILE), 'utf8')).meta;
  generate(root, { ...process.env, KILO_FIGMA_DATE: date });
  const diff = spawnSync('git', ['diff', '--exit-code', '--stat', '--', ...GENERATED], {
    cwd: root,
    encoding: 'utf8',
  });
  if (diff.status === 0) return;
  if (diff.status !== 1) throw new Error(`git diff failed: ${diff.error ?? diff.stderr}`);
  throw new Error(
    `The generated Figma files are stale:\n${diff.stdout}` +
      'Run `pnpm --filter @kilo/design-system figma` and commit the result.',
  );
}

/** Checks, then writes <outDir>/kilo-figma-plugin-<version>.zip and returns its path. */
export function packageFigmaPlugin({ root, outDir, generate }) {
  checkGenerated(root, generate);
  const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  const zip = resolve(outDir, `${FOLDER}-${version}.zip`);
  const stage = mkdtempSync(join(tmpdir(), 'kilo-figma-'));
  try {
    mkdirSync(join(stage, FOLDER));
    for (const f of PLUGIN_FILES) copyFileSync(join(root, PLUGIN_DIR, f), join(stage, FOLDER, f));
    mkdirSync(dirname(zip), { recursive: true });
    // `zip` adds to an existing archive: start from none. -D: no directory entry.
    rmSync(zip, { force: true });
    execFileSync('zip', ['-qrXD', zip, FOLDER], { cwd: stage });
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
  return zip;
}

function main() {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const args = process.argv.slice(2);
  const at = args.indexOf('--out');
  const outDir = at >= 0 ? args[at + 1] : join(root, 'dist');
  try {
    if (args.includes('--check')) {
      checkGenerated(root);
      process.stdout.write('generated Figma files are up to date\n');
    } else {
      process.stdout.write(`${packageFigmaPlugin({ root, outDir })}\n`);
    }
  } catch (e) {
    process.stderr.write(`${e.message}\n`);
    process.exit(1);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
