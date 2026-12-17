import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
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
