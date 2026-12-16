# Task brief: K-PLT-042 Make the built server runnable with Node, and the verify-archive script (toolchain)

- Module: platform. Agent: build-agent. Model: sonnet (toolchain change). Plan: docs/plans/m4-dynamic-compliance.md. Branch: kilo/m4-dynamic-compliance.

## Problem (found by the first K-PLT-042 attempt)
`packages/core/package.json` exports `"."` as `./src/index.ts`. The server's built `dist/*.js` (main.js, verify-archive.js) import `@kilo/core` at runtime, so Node loads TypeScript source whose re-exports use `./x.js` specifiers, and fails with `ERR_MODULE_NOT_FOUND .../packages/core/src/brand.js`. So `node apps/server/dist/main.js` cannot start either: CI only compiles the server and never runs it. This is a real defect, not only the script.

## Owned paths
Root configs, package manifests (`packages/core/package.json`, `apps/server/package.json`, and other workspace manifests only if needed), tsconfig files, vite/vitest configs, `.github/workflows/ci.yml`, `scripts/`. No product source code.

## Requirements
- No new dependency (human gate). A suggested approach: core builds to `packages/core/dist` (tsc emit), and its `exports` uses a custom condition so dev tools keep the source while Node gets the build, for example `{ ".": { "types": "./src/index.ts", "source": "./src/index.ts", "default": "./dist/index.js" } }` with `customConditions: ["source"]` in tsconfig and `resolve.conditions` in the vite and vitest configs. Choose and justify; any equivalent that keeps vitest, vite, typecheck and the desktop build on source is fine.
- The server `build` builds core first (or the workspace build order does it). `dist` stays git-ignored.
- `apps/server/package.json` gains `"verify-archive"` (build then `node dist/verify-archive.js`).
- CI: add a smoke step after the server build that runs `node apps/server/dist/verify-archive.js` and expects exit 2 (usage), so a runtime import break is caught.

## Acceptance
- `pnpm --filter @kilo/server verify-archive` with no argument exits 2 with a usage message.
- `node apps/server/dist/main.js` starts far enough to fail only on missing database configuration (or answers `/health` if you give it the test database), not on module resolution. Stop it afterwards.
- `pnpm -r typecheck`, `pnpm lint`, `pnpm exec prettier --check .`, `pnpm --filter @kilo/core test`, `pnpm --filter @kilo/db test`, `pnpm --filter @kilo/server test` (with KILO_TEST_DATABASE_URL), `pnpm --filter @kilo/desktop test`, `pnpm --filter @kilo/desktop build`, and `pnpm e2e --trace off` all green.
- Write temporary logs only inside your worktree or the system temp dir, never at `/`.
