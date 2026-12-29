#!/usr/bin/env node
// Builds Kilo-Installer-<v>-windows.exe (K-PLT-162) from the two Tauri NSIS installers and the
// checked VC++ runtime, with makensis. Run first, on Windows:
//   pnpm --filter @kilo/server-launcher tauri build --bundles nsis
//   pnpm --filter @kilo/desktop tauri build --bundles nsis
//   node scripts/fetch-vcredist.mjs
// Usage: node scripts/build-installer.mjs [--out <dir>]   (default dist/installer)
// makensis: $MAKENSIS, the copy Tauri downloads, an NSIS installation, or the PATH.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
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

export function findMakensis(env = process.env, exists = existsSync) {
  if (env.MAKENSIS) return env.MAKENSIS;
  const candidates = [
    env.LOCALAPPDATA && join(env.LOCALAPPDATA, 'tauri', 'NSIS', 'makensis.exe'),
    env['ProgramFiles(x86)'] && join(env['ProgramFiles(x86)'], 'NSIS', 'makensis.exe'),
    env.ProgramFiles && join(env.ProgramFiles, 'NSIS', 'makensis.exe'),
  ];
  return candidates.find((p) => p && exists(p)) ?? 'makensis';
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
  if (argv.length && !(argv.length === 2 && argv[0] === '--out'))
    throw new Error('usage: build-installer.mjs [--out <dir>]');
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
