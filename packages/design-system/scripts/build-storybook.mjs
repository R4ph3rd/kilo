// Cross-platform wrapper around `storybook build`.
// Reads STORYBOOK_OUT (default: storybook-static). STORYBOOK_BASE is read by .storybook/main.ts.
import { spawnSync } from 'node:child_process';

const out = process.env.STORYBOOK_OUT || 'storybook-static';
const res = spawnSync('storybook', ['build', '-o', out], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: process.env,
});
if (res.error) {
  console.error(res.error);
  process.exit(1);
}
process.exit(res.status ?? 1);
