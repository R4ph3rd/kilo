// Builds the design-system Storybook into apps/desktop/dist/storybook (served at /storybook/).
// An optional argument overrides the output folder (relative to the cwd), e.g. `dist/storybook`
// from apps/store (K-PLT-120). The base is /storybook/ (store web zip hosted at a site root) unless
// STORYBOOK_BASE is set (GitHub Pages sub-path, K-PLT-137).
// Contract with @kilo/design-system: build-storybook reads STORYBOOK_OUT and STORYBOOK_BASE.
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = process.argv[2]
  ? resolve(process.cwd(), process.argv[2])
  : resolve(root, 'apps/desktop/dist/storybook');
const res = spawnSync('pnpm', ['--filter', '@kilo/design-system', 'build-storybook'], {
  cwd: root,
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: {
    ...process.env,
    STORYBOOK_OUT: out,
    STORYBOOK_BASE: process.env.STORYBOOK_BASE ?? '/storybook/',
  },
});
process.exit(res.status ?? 1);
