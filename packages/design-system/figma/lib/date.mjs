// The date written into the generated files must not depend on the day they are generated.
import { execFileSync } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { SOURCES } from './bundle.mjs';

/**
 * Everything the generated files are built from, relative to the repository root. The plugin
 * sources come from the list bundle.mjs concatenates, so that a file added there is an input too.
 */
export const INPUTS = [
  'package.json',
  'docs/design-system/INDEX.md',
  'packages/design-system/src',
  'packages/design-system/.storybook',
  'packages/design-system/figma/generate.mjs',
  'packages/design-system/figma/lib',
  ...SOURCES.map((name) => `packages/design-system/figma/plugin/${name}`),
];

/**
 * What the screens are drawn from: the scenarios and sources of the apps, and the server and
 * packages behind the seeded data they show.
 */
export const APP_INPUTS = [
  ...['desktop', 'store', 'server-launcher'].flatMap((app) => [
    `apps/${app}/figma`,
    `apps/${app}/src`,
  ]),
  'apps/server/src',
  'packages/core/src',
  'packages/db/src',
];

/** The inputs of a checkout: an app directory may not exist yet. */
export const inputsOf = (root) =>
  INPUTS.concat(APP_INPUTS.filter((path) => existsSync(join(root, path))));

const DAY = /^\d{4}-\d{2}-\d{2}$/;

const git = (repo, args) =>
  execFileSync('git', [...args, '--', ...inputsOf(repo)], { cwd: repo, encoding: 'utf8' });

/** The local calendar day, which is what git records as the author date of a commit made then. */
const day = (time) => {
  const d = new Date(time);
  const two = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
};

/**
 * The newest of the author date (kept by a rebase) of the last commit of the inputs and of the
 * modification days of the tracked inputs changed since. On a clean tree, as in CI, only the
 * history counts.
 */
function inputsDate(repo) {
  const committed = git(repo, ['log', '-1', '--format=%as']).trim();
  const changed = git(repo, [
    'diff',
    '--name-only',
    '-z',
    '--no-renames',
    '--diff-filter=d',
    'HEAD',
  ])
    .split('\0')
    .filter(Boolean)
    .map((path) => day(statSync(join(repo, path)).mtimeMs));
  return [committed, ...changed].sort().at(-1);
}

/** `override` (KILO_FIGMA_DATE) wins, else the date of the inputs. */
export function generatedDate(repo, override, fromGit = inputsDate) {
  if (override) {
    if (!DAY.test(override))
      throw new Error(`KILO_FIGMA_DATE: AAAA-MM-JJ attendu, reçu ${override}`);
    return override;
  }
  let date;
  try {
    date = fromGit(repo);
  } catch {
    date = '';
  }
  if (!DAY.test(date)) {
    throw new Error('Pas d’historique git : donnez la date avec KILO_FIGMA_DATE=AAAA-MM-JJ.');
  }
  return date;
}
