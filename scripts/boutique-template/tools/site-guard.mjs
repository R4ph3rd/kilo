// Fails when something outside site/ changed. Node built-ins only.
// Usage: node tools/site-guard.mjs [base commit]   (without base: the changes not yet committed)
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const git = (...args) =>
  execFileSync('git', args, { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean);

const base = process.argv[2];
const changed = base
  ? git('diff', '--no-renames', '--name-only', '-z', base, 'HEAD', '--')
  : git('status', '--porcelain', '--no-renames', '--untracked-files=all', '-z').map((l) =>
      l.slice(3),
    );
const outside = changed.filter((path) => !path.startsWith('site/'));

if (outside.length) {
  console.error('Modification interdite en dehors du dossier site/ :');
  for (const path of outside) console.error(`- ${path}`);
  process.exitCode = 1;
} else {
  console.log('Seul le dossier site/ a changé.');
}
