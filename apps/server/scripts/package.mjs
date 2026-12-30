// Builds the self-contained server folder `kilo-server-<version>/` (K-PLT-072).
// Usage: node scripts/package.mjs [--out <dir>]   (default: apps/server/release)
// Needs pnpm and the repository checkout; the produced folder needs only Node 22.
import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { productionClosure, productionLockfile } from '../../../scripts/pnpm-lockfile.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const serverDir = resolve(here, '..');
const repoRoot = resolve(serverDir, '../..');
const argv = process.argv.slice(2);
const outIdx = argv.indexOf('--out');
const outRoot = resolve(outIdx >= 0 ? (argv[outIdx + 1] ?? '') : join(serverDir, 'release'));
if (outIdx >= 0 && !argv[outIdx + 1]) throw new Error('--out needs a directory');

const version = JSON.parse(readFileSync(join(repoRoot, 'package.json'), 'utf8')).version;
if (typeof version !== 'string' || version.length === 0) throw new Error('root version missing');
const target = join(outRoot, `kilo-server-${version}`);
const staging = join(outRoot, `.staging-${version}`);

// F4: the target folder may hold the store's only copy of the server secrets (kilo-server.json,
// written by the installer) or backups (*.jsonl). Refuse before anything is deleted or built.
function keptFiles(dir) {
  if (!existsSync(dir) || !statSync(dir).isDirectory()) return [];
  return readdirSync(dir).filter(
    (name) => name === 'kilo-server.json' || name.toLowerCase().endsWith('.jsonl'),
  );
}

const kept = keptFiles(target);
if (kept.length > 0) {
  console.error(
    `Refus : le dossier ${target} contient ${kept.join(', ')}.\n` +
      "Rien n'a ete supprime. Deplacez ces fichiers ailleurs (ou choisissez un autre --out) puis relancez.\n" +
      `Refusing: ${target} contains ${kept.join(', ')}. Nothing was deleted. Move these files away (or pass another --out) and run again.`,
  );
  process.exit(1);
}

function run(cmd, args, cwd) {
  const r = spawnSync(cmd, args, {
    cwd,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} failed (${r.status ?? r.signal})`);
}

rmSync(target, { recursive: true, force: true });
rmSync(staging, { recursive: true, force: true });
mkdirSync(outRoot, { recursive: true });

run('pnpm', ['--filter', '@kilo/server', 'build'], repoRoot);
// `pnpm deploy --legacy` resolves the semver ranges again and ships versions the tests never ran.
// Instead, the server and the workspace packages it needs are copied to a staging workspace with
// pnpm-lock.yaml reduced to their production dependencies, and installed with --frozen-lockfile.
// Hoisted node_modules: a flat tree of real files (no symlinks), safe to zip on any system.
const pnpmLock = readFileSync(join(repoRoot, 'pnpm-lock.yaml'), 'utf8');
const closure = productionClosure(pnpmLock, 'apps/server');
for (const project of ['.', ...closure.projects]) {
  const manifest = JSON.parse(readFileSync(join(repoRoot, project, 'package.json'), 'utf8'));
  delete manifest.devDependencies;
  mkdirSync(join(staging, project), { recursive: true });
  writeFileSync(join(staging, project, 'package.json'), JSON.stringify(manifest));
}
for (const file of ['pnpm-workspace.yaml', '.npmrc']) {
  cpSync(join(repoRoot, file), join(staging, file));
}
writeFileSync(join(staging, 'pnpm-lock.yaml'), productionLockfile(pnpmLock, closure.projects));
run(
  'pnpm',
  ['install', '--frozen-lockfile', '--prod', '--ignore-scripts', '--config.node-linker=hoisted'],
  staging,
);

mkdirSync(target, { recursive: true });
cpSync(join(serverDir, 'dist'), join(target, 'dist'), { recursive: true });
cpSync(join(serverDir, 'migrations'), join(target, 'migrations'), { recursive: true });
cpSync(join(staging, 'node_modules'), join(target, 'node_modules'), { recursive: true });
// M8: the built online store (apps/store/dist, when it has been built) is served at /boutique/.
const storeDist = join(repoRoot, 'apps', 'store', 'dist');
if (existsSync(join(storeDist, 'index.html'))) {
  // A Storybook copy made by the store web build (K-PLT-120) is left out: the server has its own.
  const nested = join(storeDist, 'storybook');
  cpSync(storeDist, join(target, 'store'), { recursive: true, filter: (src) => src !== nested });
}
// K-PLT-150: the design-system Storybook (node scripts/build-storybook.mjs, when it has been built)
// is served at /storybook/.
const storybookDist = join(repoRoot, 'apps', 'desktop', 'dist', 'storybook');
if (existsSync(join(storybookDist, 'index.html'))) {
  cpSync(storybookDist, join(target, 'storybook'), { recursive: true });
}
// .bin holds symlinks to dev tools; nothing in the package uses them.
rmSync(join(target, 'node_modules', '.bin'), { recursive: true, force: true });
rmSync(join(target, 'node_modules', '.pnpm'), { recursive: true, force: true });
rmSync(join(target, 'node_modules', '.modules.yaml'), { force: true });
rmSync(join(target, 'node_modules', '.pnpm-workspace-state-v1.json'), { force: true });

// @kilo/core is a workspace package, unknown to any registry. It is shipped in vendor/kilo-core and
// declared as a `file:` dependency, so that `npm install` / `npm ci` / `pnpm install` run on the
// folder (hosting platforms do it at every deploy) keep it instead of pruning it, and never look it
// up in a registry (F3, dependency confusion). node_modules/@kilo/core stays a real copy (no
// symlink) so the folder also runs as unzipped, on any system.
const CORE_SPEC = 'file:./vendor/kilo-core';
const installedCore = join(target, 'node_modules', '@kilo', 'core');
const coreSource = JSON.parse(readFileSync(join(repoRoot, 'packages/core/package.json'), 'utf8'));
const coreManifest = `${JSON.stringify(
  {
    name: '@kilo/core',
    version,
    private: true,
    type: 'module',
    exports: { '.': { types: './dist/index.d.ts', default: './dist/index.js' } },
    ...(coreSource.dependencies ? { dependencies: coreSource.dependencies } : {}),
  },
  null,
  2,
)}\n`;
const vendorCore = join(target, 'vendor', 'kilo-core');
mkdirSync(vendorCore, { recursive: true });
rmSync(installedCore, { recursive: true, force: true });
for (const dir of [vendorCore, installedCore]) {
  cpSync(join(repoRoot, 'packages/core/dist'), join(dir, 'dist'), { recursive: true });
}
writeFileSync(join(vendorCore, 'package.json'), coreManifest);
writeFileSync(join(installedCore, 'package.json'), coreManifest);

const source = JSON.parse(readFileSync(join(serverDir, 'package.json'), 'utf8'));
const dependencies = { ...source.dependencies, '@kilo/core': CORE_SPEC };
writeFileSync(
  join(target, 'package.json'),
  `${JSON.stringify(
    {
      name: 'kilo-server',
      version,
      private: true,
      type: 'module',
      description: 'Kilo store server (packaged)',
      engines: { node: '>=22' },
      scripts: { start: 'node dist/main.js' },
      dependencies,
    },
    null,
    2,
  )}\n`,
);

// package-lock.json for `npm ci`: npm reads the versions from the node_modules installed above, so
// the host installs what was shipped. pnpm's tree carries no tarball URL or checksum: the checksum
// comes from pnpm-lock.yaml, and a version that is not locked for the server fails the build.
run(
  'npm',
  ['install', '--package-lock-only', '--omit=dev', '--ignore-scripts', '--no-audit', '--no-fund'],
  target,
);
const integrity = new Map();
for (const m of pnpmLock.matchAll(
  /^ {2}'?((?:@[^/@\s']+\/)?[^@\s'/]+)@([^('\s:]+)'?:\r?\n {4}resolution: \{integrity: (sha512-[^,}]+)/gm,
)) {
  integrity.set(`${m[1]}@${m[2]}`, m[3]);
}
const lockPath = join(target, 'package-lock.json');
const lock = JSON.parse(readFileSync(lockPath, 'utf8'));
for (const [path, entry] of Object.entries(lock.packages)) {
  if (!path.startsWith('node_modules/') || entry.link) continue;
  const name = path.slice(path.lastIndexOf('node_modules/') + 'node_modules/'.length);
  const manifest = join(target, path, 'package.json');
  if (existsSync(manifest)) {
    const installed = JSON.parse(readFileSync(manifest, 'utf8')).version;
    if (installed !== entry.version) {
      throw new Error(`package-lock.json: ${path} is ${entry.version}, installed ${installed}`);
    }
  }
  const id = `${name}@${entry.version}`;
  const sum = integrity.get(id);
  if (!closure.packages.has(id) || !sum) {
    throw new Error(`package-lock.json: ${id} is not a locked dependency of the server`);
  }
  entry.resolved = `https://registry.npmjs.org/${name}/-/${name.split('/').pop()}-${entry.version}.tgz`;
  entry.integrity = sum;
}
writeFileSync(lockPath, `${JSON.stringify(lock, null, 2)}\n`);

const readme = `Serveur Kilo ${version}
=======================

Ce dossier est complet : il suffit de Node.js 22 ou plus recent (https://nodejs.org). Rien d'autre a installer,
pas de depot a cloner. Un hebergeur peut aussi le reinstaller avec npm (npm ci --omit=dev) : le dossier
vendor/ doit rester en place.

1. Demarrer
   Linux / macOS :  ./start.sh
   Windows       :  double-clic sur start.cmd (ou "start.cmd" dans un terminal)
   Le port par defaut est 3000 (variable PORT pour en changer).

2. Jeton de configuration
   Au premier demarrage, le serveur affiche dans la console un jeton de configuration a usage unique et les
   adresses a ouvrir. Copiez ce jeton : il n'est conserve nulle part.

3. Installateur dans l'application
   Dans l'application Kilo (caisse), ouvrez l'installateur du serveur, saisissez l'adresse du serveur et le
   jeton. L'installateur prepare la base PostgreSQL et ecrit kilo-server.json dans ce dossier (ou a
   l'emplacement donne par KILO_CONFIG). Ce fichier contient des mots de passe : ne le partagez pas.
   Les migrations de la base s'appliquent seules au demarrage.

4. Sauvegarde et restauration
   Sauvegarde :     node dist/backup.js sauvegarde.jsonl
   Restauration :   node dist/restore.js sauvegarde.jsonl   (base vide uniquement)
   Appairage d'un poste (usage unique, admin requis) :
     Linux / macOS :  KILO_ADMIN_TOKEN=<jeton admin> node dist/pair.js --store <identifiant du magasin>
     Windows       :  set KILO_ADMIN_TOKEN=<jeton admin>, puis node dist/pair.js --store <identifiant du magasin>
     Option --url <adresse> si le serveur n'est pas sur cette machine.
   Verifier une archive mensuelle (hors ligne) : node dist/verify-archive.js archive.jsonl [--key cle.json]
   Le fichier de sauvegarde contient toutes les donnees et la cle de signature des archives : protegez-le
   comme la base. Copie hors site et duree de conservation : a la charge du magasin.

5. Mise a jour
   Arretez le serveur, extrayez la nouvelle version a cote, copiez-y kilo-server.json, demarrez.

Guide complet : docs/pilot/install.md du depot Kilo.
`;
writeFileSync(join(target, 'README.txt'), readme);
writeFileSync(
  join(target, 'start.sh'),
  '#!/bin/sh\ncd "$(dirname "$0")" || exit 1\nexec node dist/main.js "$@"\n',
);
chmodSync(join(target, 'start.sh'), 0o755);
// Some hosts load the entry file with require(), which Node refuses for dist/main.js (ES module with
// top-level await, ERR_REQUIRE_ASYNC_MODULE). This CommonJS file is the fallback entry for them.
writeFileSync(
  join(target, 'app.cjs'),
  "import('./dist/main.js').catch((err) => {\n  console.error(err);\n  process.exit(1);\n});\n",
);
// The window stays open (pause) when Node is missing or the server exits with an error, so the message can be read.
writeFileSync(
  join(target, 'start.cmd'),
  [
    '@echo off',
    'cd /d "%~dp0"',
    'where node >nul 2>nul',
    'if errorlevel 1 goto nonode',
    'node dist\\main.js %*',
    'if errorlevel 1 goto failed',
    'goto end',
    ':nonode',
    'echo Node.js 22 ou plus recent est introuvable. Installez-le depuis https://nodejs.org puis relancez ce fichier.',
    'pause',
    'exit /b 1',
    ':failed',
    "echo Le serveur s'est arrete avec une erreur. Lisez le message ci-dessus.",
    'pause',
    'exit /b 1',
    ':end',
    '',
  ].join('\r\n'),
);

rmSync(staging, { recursive: true, force: true });
console.log(`Server package written to ${target}`);
