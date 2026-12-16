import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  // Absolute base: Tauri and Capacitor both serve the bundle from the root.
  base: '/',
  // Workspace packages expose their TypeScript source under the "source" condition.
  resolve: { conditions: ['source'] },
  server: { port: 5173, strictPort: true },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./vitest.setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    // Heavy UI tests (outdatedLabel, LabelsScreen, weighed label scan) can exceed the
    // 5 s vitest default when the CPU is loaded and then pass on rerun. 15 s removes that
    // flake without touching any test body. See K-PLT-044.
    testTimeout: 15000,
  },
});
