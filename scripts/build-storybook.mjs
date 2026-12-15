// Builds the design-system Storybook into apps/desktop/dist/storybook (served at /storybook/).
// Contract with @kilo/design-system: build-storybook reads STORYBOOK_OUT and STORYBOOK_BASE.
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(root, 'apps/desktop/dist/storybook');
const res = spawnSync('pnpm', ['--filter', '@kilo/design-system', 'build-storybook'], {
  cwd: root,
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: { ...process.env, STORYBOOK_OUT: out, STORYBOOK_BASE: '/storybook/' },
});
process.exit(res.status ?? 1);
