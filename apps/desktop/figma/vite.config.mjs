// Build of the till used by the Figma scenarios: the normal web build with the e2e switch
// (VITE_KILO_SIM=1), unminified so component names survive (coverage test), with a fixed build
// date and commit so Réglages « À propos » is identical on every run.
import { resolve } from 'node:path';
import { defineConfig, mergeConfig } from 'vite';
import base from '../vite.config';

export default defineConfig(
  mergeConfig(base, {
    root: resolve(import.meta.dirname, '..'),
    logLevel: 'warn',
    define: {
      __KILO_BUILD__: JSON.stringify({ date: '2026-06-01T08:00:00.000Z', commit: 'f1g0a00' }),
    },
    build: {
      outDir: resolve(import.meta.dirname, 'dist'),
      emptyOutDir: true,
      minify: false,
      reportCompressedSize: false,
      chunkSizeWarningLimit: 20000,
    },
  }),
);
