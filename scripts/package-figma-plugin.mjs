#!/usr/bin/env node
// Zips the Figma plugin as kilo-figma-plugin-<version>.zip (folder kilo-figma-plugin/), generated on
// the spot, after checking that the committed generated files are up to date (K-PLT-154). "Up to
// date" compares the fingerprint of the sources (meta.sources), then the generated content without
// measured geometry, which differs between machines (K-PLT-156, figma-digest.mjs).
// Usage: node scripts/package-figma-plugin.mjs [--out <dir>] [--check]
//   --check only runs the staleness check. Needs git, `zip` and Chromium for Playwright
//   (PW_CHROMIUM_PATH picks another one). SIGINT, SIGTERM and SIGHUP stop the generator, put the
//   committed files back and exit with 128 + the signal number.
import { execFileSync, spawn } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { constants, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

import { sourcesFingerprint } from '../packages/design-system/figma/lib/sources.mjs';
import { digestDifferences, figmaDigest } from './figma-digest.mjs';

export const PLUGIN_DIR = 'packages/design-system/figma/plugin';
export const PLUGIN_FILES = ['manifest.json', 'code.js', 'ui.html'];
export const FOLDER = 'kilo-figma-plugin';
export const DATA_FILE = 'packages/design-system/figma/kilo-ds.json';

// SIGHUP: the generator is detached, so a closed terminal only reaches this process.
const SIGNALS = ['SIGINT', 'SIGTERM', 'SIGHUP'];
/** How long an interrupted generator may take to stop before it is killed. */
const GRACE_MS = 5000;

export class Interrupted extends Error {
  constructor(signal) {
    super(`interrupted by ${signal}, the committed Figma files are restored`);
    this.exitCode = 128 + constants.signals[signal];
  }
}

/** False once no process of the group is left. */
function signalGroup(pid, signal) {
  try {
    process.kill(-pid, signal);
    return true;
  } catch {
    return false;
  }
}

/** Stops pnpm and everything it started: a survivor could write the files again. */
async function stopTree(pid, signal) {
  if (process.platform === 'win32') {
    const kill = spawn('taskkill', ['/pid', String(pid), '/t', '/f'], { stdio: 'ignore' });
    await new Promise((done) => kill.on('error', done).on('exit', done));
    return;
  }
  signalGroup(pid, signal);
  for (let waited = 0; signalGroup(pid, 0) && waited < 2 * GRACE_MS; waited += 50) {
    if (waited === GRACE_MS) signalGroup(pid, 'SIGKILL');
    await sleep(50);
  }
}

/** Runs the generator. Not spawnSync: that would hold the signal handlers back until it ends. */
async function runGenerator(root, env, abort) {
  const windows = process.platform === 'win32';
  const child = spawn('pnpm', ['--filter', '@kilo/design-system', 'figma'], {
    cwd: root,
    env,
    // Its own process group, so that the whole tree can be signalled. No stdin: a background
    // group that reads the terminal is suspended.
    stdio: ['ignore', 'inherit', 'inherit'],
    detached: !windows,
    shell: windows,
  });
  let stopped;
  const stop = () => (stopped = stopTree(child.pid, abort.reason));
  abort.addEventListener('abort', stop, { once: true });
  try {
    const status = await new Promise((done, fail) => child.on('error', fail).on('exit', done));
    await stopped;
    if (status !== 0) throw new Error('the Figma generator failed');
  } finally {
    abort.removeEventListener('abort', stop);
  }
}

const DATA_LINE = /^const DATA = (.*);$/m;

/** What code.js embeds, and the rest of it (code.src.js and the header). */
function splitCode(code) {
  const data = DATA_LINE.exec(code);
  if (!data) throw new Error(`no DATA line in ${PLUGIN_DIR}/code.js`);
  return { data: JSON.parse(data[1]), source: code.replace(DATA_LINE, '') };
}

/** What of the committed files does not match the fresh ones, geometry aside. */
export function staleness(committed, fresh) {
  const data = figmaDigest(JSON.parse(committed.json));
  const code = splitCode(committed.code);
  const out = digestDifferences(data, figmaDigest(JSON.parse(fresh.json))).map(
    (d) => `kilo-ds.json: ${d}`,
  );
  if (!isDeepStrictEqual(code.data, JSON.parse(committed.json)))
    out.push('code.js: its data is not that of kilo-ds.json');
  if (code.source !== splitCode(fresh.code).source) out.push('code.js: the plugin source');
  return out;
}

const REGENERATE = 'Run `pnpm --filter @kilo/design-system figma` and commit the result.';

/**
 * Fails on a changed source before anything runs (K-PLT-157: this is what catches a change of
 * geometry only). Then runs the generator, throws when the committed files are stale, and calls
 * `use` while the fresh files are in place. The committed files are put back afterwards, also on
 * SIGINT, SIGTERM and SIGHUP (throws Interrupted). Their date is passed to the generator, so that it does
 * not depend on the history of the checkout.
 */
export async function checkGenerated(root, generate = runGenerator, use = () => {}) {
  const read = () => ({
    json: readFileSync(join(root, DATA_FILE), 'utf8'),
    code: readFileSync(join(root, PLUGIN_DIR, 'code.js'), 'utf8'),
  });
  const committed = read();
  const { date, sources } = JSON.parse(committed.json).meta;
  if (sources !== sourcesFingerprint(root)) {
    throw new Error(
      `The generated Figma files are stale: sources changed, regenerate.\n${REGENERATE}`,
    );
  }
  const abort = new globalThis.AbortController();
  const interrupt = (signal) => abort.abort(signal);
  for (const s of SIGNALS) process.on(s, interrupt);
  const stopIfInterrupted = () => {
    if (abort.signal.aborted) throw new Interrupted(abort.signal.reason);
  };
  try {
    try {
      await generate(root, { ...process.env, KILO_FIGMA_DATE: date }, abort.signal);
    } finally {
      // A signal received during synchronous work is delivered on the next turn of the loop.
      await sleep(10);
      stopIfInterrupted();
    }
    const stale = staleness(committed, read());
    if (stale.length) {
      throw new Error(
        `The generated Figma files are stale:\n  ${stale.join('\n  ')}\n${REGENERATE}`,
      );
    }
    return use();
  } finally {
    writeFileSync(join(root, DATA_FILE), committed.json);
    writeFileSync(join(root, PLUGIN_DIR, 'code.js'), committed.code);
    await sleep(10);
    for (const s of SIGNALS) process.off(s, interrupt);
    stopIfInterrupted();
  }
}

/** Writes <outDir>/kilo-figma-plugin-<version>.zip from freshly generated files, returns its path. */
export async function packageFigmaPlugin({ root, outDir, generate }) {
  const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  const zip = resolve(outDir, `${FOLDER}-${version}.zip`);
  return checkGenerated(root, generate, () => {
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
  });
}

async function main() {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const args = process.argv.slice(2);
  const at = args.indexOf('--out');
  const outDir = at >= 0 ? args[at + 1] : join(root, 'dist');
  try {
    if (args.includes('--check')) {
      await checkGenerated(root);
      process.stdout.write('generated Figma files are up to date\n');
    } else {
      process.stdout.write(`${await packageFigmaPlugin({ root, outDir })}\n`);
    }
  } catch (e) {
    process.stderr.write(`${e.message}\n`);
    process.exit(e instanceof Interrupted ? e.exitCode : 1);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
