// The date written into the generated files must not depend on the day they are generated.
import { execFileSync } from 'node:child_process';

/** Everything the generated files are built from, relative to the repository root. */
export const INPUTS = [
  'package.json',
  'docs/design-system/INDEX.md',
  'packages/design-system/src',
  'packages/design-system/.storybook',
  'packages/design-system/figma/generate.mjs',
  'packages/design-system/figma/lib',
  'packages/design-system/figma/plugin/code.src.js',
];

const DAY = /^\d{4}-\d{2}-\d{2}$/;

const lastCommitDate = (repo) =>
  execFileSync('git', ['log', '-1', '--format=%as', '--', ...INPUTS], {
    cwd: repo,
    encoding: 'utf8',
  }).trim();

/** `override` (KILO_FIGMA_DATE) wins, else the author date (kept by a rebase) of the last input commit. */
export function generatedDate(repo, override, fromGit = lastCommitDate) {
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
