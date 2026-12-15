# Task brief: K-PLT-001 Monorepo toolchain

- Module: platform
- Agent: build-agent
- Model: sonnet
- Plan: docs/plans/m0-foundations.md, wave 1
- Branch: kilo/m0-foundations

## Goal

Create the pnpm monorepo skeleton so every later task has working `lint`, `typecheck`, `test`, `build` and `e2e` commands, with empty-but-valid packages.

## Read first

1. CLAUDE.md
2. docs/modules/platform.md
3. docs/plans/m0-foundations.md (dependency list)

## Owned paths

Root configs (`package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `tsconfig.json`, `eslint.config.js`, `.prettierrc`, `.npmrc`, `.nvmrc`, `vitest.workspace.ts` if used), `scripts/`, per-package manifests and configs (`package.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`) of: `packages/core`, `packages/db`, `packages/design-system`, `apps/desktop`, `apps/server`; `analytics/pyproject.toml`. You may add ONE placeholder source file and ONE placeholder test per package (e.g. `src/index.ts` exporting `VERSION`) so the commands are green; owners will replace them.

## Requirements

- Node 22, pnpm 10 (`packageManager` field). Package names: `@kilo/core`, `@kilo/db`, `@kilo/design-system`, `@kilo/desktop`, `@kilo/server`. Workspace deps via `workspace:*`.
- TypeScript strict, `moduleResolution: bundler`, ESM everywhere. Packages consumed from source (exports point to `src/index.ts`) so no prebuild is needed for tests or the Vite app.
- Root scripts: `lint` (eslint flat config, typescript-eslint, react-hooks), `format`, `typecheck` (`pnpm -r typecheck`), `test` (`pnpm -r test`, Vitest, `--passWithNoTests` not allowed: each package has a real placeholder test), `build` (`pnpm -r build`), `e2e` (Playwright in `apps/desktop/e2e`, chromium only, starts `vite preview` of the web build; config with `webServer`; one placeholder test asserting the page title "Kilo").
- ESLint: add a rule for `apps/desktop/src/**` that flags hex colour literals and `px` literals in string literals (`no-restricted-syntax` with Literal regex), and raw `<button>`, `<input>`, `<select>` JSX elements (`no-restricted-syntax` JSXOpeningElement name) — design-system compliance. Not applied to `packages/design-system`.
- `apps/desktop`: Vite + React 18 app, `index.html` title "Kilo", `src/main.tsx` placeholder, scripts `dev`, `build` (alias of `build:web`), `build:web`, `preview`, `test`, `typecheck`, `e2e`. Vitest with jsdom.
- `apps/server`: Fastify placeholder with `GET /health` and a test using `app.inject`. Scripts `dev`, `build` (tsc), `test`, `typecheck`.
- `packages/design-system`: React peer deps, Vitest jsdom, scripts `test`, `typecheck`, `build` (tsc --noEmit is acceptable as build for a source package), leave `storybook`/`build-storybook` to K-DSY-001.
- `analytics/`: uv project `kilo-analytics`, Python >=3.12, `src/kilo_analytics/__init__.py`, `tests/test_smoke.py`, pytest dev dependency. `cd analytics && uv run pytest` green.
- Commit the `pnpm-lock.yaml` and `analytics/uv.lock`.
- Playwright: browsers are preinstalled at `/opt/pw-browsers`; do NOT run `playwright install`. Use the `@playwright/test` version matching the preinstalled one (check `node -e "console.log(require('playwright/package.json').version)"` from any dir) or set `executablePath: '/opt/pw-browsers/chromium'` only when env `PW_CHROMIUM_PATH` is set, so CI (which runs `playwright install`) still works.

## Acceptance criteria

1. `pnpm install && pnpm lint && pnpm typecheck && pnpm test && pnpm build` all exit 0.
2. `pnpm e2e` exits 0 (run with `--trace off`).
3. `cd analytics && uv run pytest` exits 0.

## Out of scope

CI workflows, Tauri, Capacitor, Storybook (later tasks). Product code.

## Escalate if

A dependency outside the approved list in the plan is needed. Any change outside owned paths.

## Report

Commit your work on the current branch as `K-PLT-001: monorepo toolchain` (no push). Return the format in docs/harness/templates/agent-report.md.
