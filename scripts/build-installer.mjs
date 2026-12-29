#!/usr/bin/env node
// Builds Kilo-Installer-<v>-windows.exe (K-PLT-162) from the two Tauri NSIS installers and the
// checked VC++ runtime, with makensis. Run first, on Windows:
//   pnpm --filter @kilo/server-launcher tauri build --bundles nsis
//   pnpm --filter @kilo/desktop tauri build --bundles nsis
//   node scripts/fetch-vcredist.mjs
// Usage: node scripts/build-installer.mjs [--out <dir>]   (default dist/installer)
//        node scripts/build-installer.mjs --print-makensis
// makensis: $KILO_MAKENSIS, the PATH, then on Windows the copy Tauri downloaded.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, posix, resolve, win32 } from 'node:path';
import { fileURLToPath } from 'node:url';

import { DEFAULT_OUT as VCREDIST, PIN_FILE, verifyFile } from './fetch-vcredist.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = join(root, 'scripts', 'installer', 'kilo-installer.nsi');
const APPS = {
  desktop: join(root, 'apps', 'desktop', 'src-tauri'),
  server: join(root, 'apps', 'server-launcher', 'src-tauri'),
};

export const installerName = (version) => `Kilo-Installer-${version}-windows.exe`;

/** The one Tauri NSIS installer of this version (an older one may linger in a cached target/). */
export function findSetup(dir, version) {
  const suffix = `_${version}_x64-setup.exe`;
  const found = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(suffix)) : [];
  if (found.length !== 1)
    throw new Error(`expected one *${suffix} in ${dir}, found ${found.length}: build it first`);
  return join(dir, found[0]);
}

/** The installer, the apps and the release tag must carry the same version. */
export function checkVersions(version, confs) {
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`unusable version ${version}`);
  for (const [file, found] of Object.entries(confs)) {
    if (found !== version)
      throw new Error(`${file} has version ${found}, the root package.json has ${version}`);
  }
}

/**
 * The NSIS folders Tauri may have filled under %LOCALAPPDATA%\\tauri. Its bundler names the folder
 * after the version (`NSIS-3.13` with Tauri 2.13), older ones used `NSIS`. Newest version first.
 */
function tauriNsisDirs(tools, readdir) {
  let names = [];
  try {
    names = readdir(tools);
  } catch {
    // No Tauri cache yet: the fixed name below is still tried and listed.
  }
  const versioned = names
    .filter((name) => /^NSIS-\d/i.test(name))
    .sort((a, b) => b.localeCompare(a, 'en', { numeric: true }));
  return [...versioned, 'NSIS'].map((name) => win32.join(tools, name));
}

/** The path of makensis. Throws, with every place tried, when there is none. */
export function findMakensis({
  env = process.env,
  platform = process.platform,
  exists = existsSync,
  readdir = readdirSync,
} = {}) {
  const windows = platform === 'win32';
  const path = windows ? win32 : posix;
  const exe = windows ? 'makensis.exe' : 'makensis';
  const onPath = String(env.PATH ?? env.Path ?? '')
    .split(path.delimiter)
    .filter(Boolean)
    .map((dir) => path.join(dir, exe));
  const inTauriCache =
    windows && env.LOCALAPPDATA
      ? tauriNsisDirs(win32.join(env.LOCALAPPDATA, 'tauri'), readdir).flatMap((dir) => [
          win32.join(dir, exe),
          win32.join(dir, 'Bin', exe),
        ])
      : [];
  const candidates = [env.KILO_MAKENSIS, ...onPath, ...inTauriCache].filter(Boolean);
  const found = candidates.find((candidate) => exists(candidate));
  if (found) return found;
  throw new Error(
    [
      'makensis not found. Set KILO_MAKENSIS to its full path, or add it to the PATH.',
      `KILO_MAKENSIS: ${env.KILO_MAKENSIS || '(not set)'}`,
      'Places tried:',
      ...(candidates.length ? candidates.map((c) => `  ${c}`) : ['  (none: the PATH is empty)']),
    ].join('\n'),
  );
}

export function makensisArgs(defines, script = SCRIPT) {
  // "-" options work on Windows and elsewhere. -WX: a warning fails the build.
  return [
    '-V2',
    '-WX',
    '-INPUTCHARSET',
    'UTF8',
    ...Object.entries(defines).map(([key, value]) => `-D${key}=${value}`),
    script,
  ];
}

function main(argv) {
  if (argv.length === 1 && argv[0] === '--print-makensis') {
    const found = findMakensis();
    process.stdout.write(`makensis folder: ${dirname(found)}\nmakensis: ${found}\n`);
    return;
  }
  if (argv.length && !(argv.length === 2 && argv[0] === '--out'))
    throw new Error('usage: build-installer.mjs [--out <dir> | --print-makensis]');
  const outDir = resolve(argv[1] ?? join(root, 'dist', 'installer'));
  const read = (path) => JSON.parse(readFileSync(path, 'utf8'));
  const version = read(join(root, 'package.json')).version;
  checkVersions(
    version,
    Object.fromEntries(
      Object.values(APPS).map((dir) => {
        const file = join(dir, 'tauri.conf.json');
        return [file, read(file).version];
      }),
    ),
  );
  const setup = (dir) => findSetup(join(dir, 'target', 'release', 'bundle', 'nsis'), version);
  const desktop = setup(APPS.desktop);
  const server = setup(APPS.server);
  if (!existsSync(VCREDIST))
    throw new Error(`${VCREDIST} is missing: run node scripts/fetch-vcredist.mjs`);
  verifyFile(VCREDIST, read(PIN_FILE));

  mkdirSync(outDir, { recursive: true });
  const out = join(outDir, installerName(version));
  const r = spawnSync(
    findMakensis(),
    makensisArgs({
      VERSION: version,
      DESKTOP_SETUP: desktop,
      SERVER_SETUP: server,
      VCREDIST,
      OUTFILE: out,
      ICON: join(APPS.desktop, 'icons', 'icon.ico'),
    }),
    { stdio: 'inherit' },
  );
  if (r.error) throw new Error(`makensis: ${r.error.message}`);
  if (r.status !== 0) throw new Error(`makensis exited with code ${r.status}`);
  process.stdout.write(`${out} (${(statSync(out).size / 1024 / 1024).toFixed(1)} MiB)\n`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    main(process.argv.slice(2));
  } catch (e) {
    process.stderr.write(`${e.message}\n`);
    process.exit(1);
  }
}
