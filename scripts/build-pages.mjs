#!/usr/bin/env node
// Builds the GitHub Pages test site into dist/pages (K-PLT-137):
//   /            apps/desktop web build, simulator mode, no server
//   /install/    download page of the Windows installer (scripts/pages/build-install.mjs)
//   /storybook/  design-system Storybook
//   /store/      storefront in demo mode (built-in catalogue, no server)
//   /store-theme/  the same with the sample customised site/ of scripts/pages/sample-site
// The sub-path is PAGES_BASE (default /kilo/). Only this build uses it: the default `vite build`
// keeps base '/' for Tauri and Capacitor. Usage: node scripts/build-pages.mjs
import { spawnSync } from 'node:child_process';
import { copyFileSync, cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildInstallPage } from './pages/build-install.mjs';

/** `kilo`, `/kilo` and `/kilo/` all give `/kilo/`. */
export function normalizeBase(raw) {
  const inner = raw.replace(/^\/+|\/+$/g, '');
  return inner ? `/${inner}/` : '/';
}

/** Adds the boot script as a classic script in <head>: it runs before the deferred module bundle. */
export function injectBoot(html, base) {
  if (!html.includes('</title>')) throw new Error('index.html has no </title> to inject after');
  return html.replace('</title>', `</title>\n    <script src="${base}pages-boot.js"></script>`);
}

function main() {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const out = resolve(root, 'dist/pages');
  const base = normalizeBase(process.env.PAGES_BASE ?? '/kilo/');

  const run = (cmd, args, env = {}) => {
    const res = spawnSync(cmd, args, {
      cwd: root,
      stdio: 'inherit',
      shell: process.platform === 'win32',
      env: { ...process.env, ...env },
    });
    if (res.status !== 0) process.exit(res.status ?? 1);
  };
  const vite = (pkg, args, env) =>
    run('pnpm', ['--filter', pkg, 'exec', 'vite', 'build', ...args], env);

  rmSync(out, { recursive: true, force: true });

  vite('@kilo/desktop', ['--base', base, '--outDir', out], { VITE_KILO_SIM: '1' });
  copyFileSync(resolve(root, 'scripts/pages/pages-boot.js'), resolve(out, 'pages-boot.js'));
  const index = resolve(out, 'index.html');
  writeFileSync(index, injectBoot(readFileSync(index, 'utf8'), base));

  buildInstallPage(root, out);

  run('node', ['scripts/build-storybook.mjs', resolve(out, 'storybook')], {
    STORYBOOK_BASE: `${base}storybook/`,
  });

  // The store already builds with a relative base. Demo mode is set on the output only.
  const store = resolve(out, 'store');
  vite('@kilo/store', ['--outDir', store]);
  writeFileSync(resolve(store, 'config.json'), '{ "apiBaseUrl": "", "demo": true }\n');

  // Same build, other site/: the store reads it at run time.
  const themed = resolve(out, 'store-theme');
  cpSync(store, themed, { recursive: true });
  rmSync(resolve(themed, 'site'), { recursive: true, force: true });
  cpSync(resolve(root, 'scripts/pages/sample-site'), resolve(themed, 'site'), { recursive: true });
  // An invalid file would silently show the default look: check the published copy.
  run('node', ['scripts/site-check.mjs', resolve(themed, 'site')]);

  // Without it, GitHub Pages runs Jekyll, which drops files starting with an underscore.
  writeFileSync(resolve(out, '.nojekyll'), '');
  console.log(`Pages site built in ${out} with base ${base}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
