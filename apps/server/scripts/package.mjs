// Builds the self-contained server folder `kilo-server-<version>/` (K-PLT-072).
// Usage: node scripts/package.mjs [--out <dir>]   (default: apps/server/release)
// Needs pnpm and the repository checkout; the produced folder needs only Node 22.
import { spawnSync } from 'node:child_process';
import { chmodSync, cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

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
// Hoisted node_modules: a flat tree of real files (no symlinks), safe to zip on any system.
run(
  'pnpm',
  [
    '--filter',
    '@kilo/server',
    'deploy',
    '--legacy',
    '--prod',
    '--config.node-linker=hoisted',
    staging,
  ],
  repoRoot,
);

mkdirSync(target, { recursive: true });
cpSync(join(staging, 'dist'), join(target, 'dist'), { recursive: true });
cpSync(join(staging, 'migrations'), join(target, 'migrations'), { recursive: true });
cpSync(join(staging, 'node_modules'), join(target, 'node_modules'), { recursive: true });
// .bin holds symlinks to dev tools; nothing in the package uses them.
rmSync(join(target, 'node_modules', '.bin'), { recursive: true, force: true });
rmSync(join(target, 'node_modules', '.pnpm'), { recursive: true, force: true });
rmSync(join(target, 'node_modules', '.modules.yaml'), { force: true });
rmSync(join(target, 'node_modules', '@kilo', 'core', 'src'), { recursive: true, force: true });

const source = JSON.parse(readFileSync(join(serverDir, 'package.json'), 'utf8'));
const dependencies = { ...source.dependencies };
delete dependencies['@kilo/core']; // shipped inside node_modules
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
      dependencies: { '@kilo/core': version, ...dependencies },
    },
    null,
    2,
  )}\n`,
);

const readme = `Serveur Kilo ${version}
=======================

Ce dossier est complet : il suffit de Node.js 22 ou plus recent (https://nodejs.org). Rien d'autre a installer,
pas de depot a cloner.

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
   Appairage :      node dist/pair.js
   Verifier une archive mensuelle (hors ligne) : node dist/verify-archive.js archive.json [--key cle.json]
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
writeFileSync(join(target, 'start.cmd'), '@echo off\r\ncd /d "%~dp0"\r\nnode dist\\main.js %*\r\n');

rmSync(staging, { recursive: true, force: true });
console.log(`Server package written to ${target}`);
