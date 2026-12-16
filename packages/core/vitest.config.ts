import { defineConfig } from 'vitest/config';

// Workspace packages export their TypeScript source under the "source" condition (their built
// output is for plain Node). Tests run on source.
export default defineConfig({
  resolve: { conditions: ['source'] },
});
