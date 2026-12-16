import { defineConfig } from 'vitest/config';

// Workspace packages export their TypeScript source under the "source" condition (their built
// output is for plain Node). Tests run on source. The `ssr` resolver is the one vitest uses for
// Node-side tests, so the condition must be set there too; otherwise a fresh checkout without
// built packages fails with "Failed to resolve entry for package" (K-PLT-044).
export default defineConfig({
  resolve: { conditions: ['source'] },
  ssr: { resolve: { conditions: ['source'] } },
});
