# Task brief: K-PLT-044 Desktop test timeout under load (toolchain)

- Module: platform. Agent: build-agent. Model: haiku. Plan: docs/plans/m4-dynamic-compliance.md. Branch: kilo/m4-dynamic-compliance.

## Problem
Heavy desktop UI tests (outdatedLabel, LabelsScreen, weighed label scan) sometimes exceed the 5 s vitest default under CPU load and pass on rerun. Also, right after K-PLT-042 merged, the first db and server runs failed in many files and passed on every rerun; check whether a vitest config cache race explains it (for example the new `vitest.config.ts` files bundled into `node_modules/.vite-temp`), and report.

## Owned paths
`apps/desktop/vite.config.ts` (test section), package vitest configs, root configs.

## Requirements
- Set `testTimeout: 15000` in the desktop test config (do not change any test). Document the reason in a comment.
- Try to reproduce the db/server first-run failure (fresh `node_modules/.vite-temp` removal is not allowed; instead run `pnpm --filter @kilo/db test` and `pnpm --filter @kilo/server test` in parallel twice and report what you see). Fix only if the cause is a config issue in your paths.

## Acceptance
`pnpm --filter @kilo/desktop test` twice green, `pnpm -r typecheck`, `pnpm lint`, `pnpm exec prettier --check .`. Commit `K-PLT-044: ...`. Do not push.
