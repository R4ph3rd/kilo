import react from '@vitejs/plugin-react';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/**
 * Copies `site/` (the shop's configuration and images) next to the built page, unhashed: it is read at
 * run time and can be replaced without a rebuild. The dev server already serves it from the root.
 */
function siteFolder(): Plugin {
  const root = fileURLToPath(new URL('./site/', import.meta.url));
  return {
    name: 'kilo-site-folder',
    generateBundle() {
      for (const entry of readdirSync(root, { recursive: true, withFileTypes: true })) {
        if (!entry.isFile() || entry.name.startsWith('.')) continue;
        const file = join(entry.parentPath, entry.name);
        const fileName = `site/${relative(root, file).split(sep).join('/')}`;
        this.emitFile({ type: 'asset', fileName, source: readFileSync(file) });
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), siteFolder()],
  // Relative base: the same build works at /boutique/ on the server and at the root of the web zip.
  base: './',
  // Workspace packages expose their TypeScript source under the "source" condition.
  resolve: { conditions: ['source'] },
  server: { port: 5174, strictPort: true },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./vitest.setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    testTimeout: 15000,
    // @kilo/server imports its sibling workspace packages from source: transform them with the source condition.
    server: { deps: { inline: [/@kilo\//] } },
  },
});
