# Plan: M0 Foundations

- Slug: m0-foundations
- Date: 2026-12-15
- Branch: kilo/m0-foundations
- Status: IN_PROGRESS

## Goal

A green monorepo where every later milestone can plug in: the Kilo design system ported to a maintained React + TypeScript package with Storybook, the pure-TS contracts for money, quantities and the hash-chained event log, the Python reference for pricing and scoring with golden vectors, an app shell built only from the design system, and CI/CD that tests every push and builds Windows, web, Android and iOS on `main`.

## Spec references

- « Architecture technique recommandée » (principles 1 to 4)
- « Modèle de données »
- « Module 3 : formules » (golden examples) and « Module 2 : score »
- « Utilisateurs, matériel et contraintes terrain »

## Modules involved

- platform: toolchain, CI, packaging, core contracts, event store
- design-system: port of `docs/design-system/source/` into `packages/design-system/`, Storybook, RULES and INDEX
- analytics: reference implementations and golden vectors
- app shell (frontend, platform)

## Dependencies approved for M0 (baseline stack)

typescript, react, react-dom, vite, @vitejs/plugin-react, vitest, @testing-library/react, @testing-library/user-event, @testing-library/jest-dom, jsdom, @playwright/test, eslint (+ typescript-eslint, eslint-plugin-react-hooks), prettier, storybook 8 (+ @storybook/react-vite, addon-essentials, addon-a11y), @tauri-apps/cli and @tauri-apps/api 2, @capacitor/core, @capacitor/cli, @capacitor/android, @capacitor/ios, fastify, idb, qrcode-generator (already vendored in the DS bundle). Python: pytest. Anything else is an escalation.

## Tasks

| ID | Module | Owner | Model | Depends on | Acceptance (command or test) |
| --- | --- | --- | --- | --- | --- |
| K-PLT-001 | platform | build-agent | sonnet | none | `pnpm install && pnpm lint && pnpm typecheck && pnpm test && pnpm build` green; `cd analytics && uv run pytest` green |
| K-DSY-001 | design-system | design-system-agent | sonnet | K-PLT-001 | `pnpm --filter @kilo/design-system test typecheck build build-storybook` green; 43 components exported with stories; INDEX.md and RULES.md present |
| K-PLT-002 | platform | backend-builder | sonnet | K-PLT-001 | `pnpm --filter @kilo/core test` and `pnpm --filter @kilo/db test` green, including chain tamper tests |
| K-ANA-001 | analytics | analysis-agent | sonnet | K-PLT-001 | `cd analytics && uv run pytest` green; `fixtures/pricing_vectors.json` ≥ 50 cases incl. lentils and tomatoes; `fixtures/scoring_vectors.json` ≥ 30 cases |
| K-PLT-003 | platform | build-agent | sonnet | K-PLT-001 | `.github/workflows/ci.yml` valid (actionlint), `pnpm --filter @kilo/desktop build:web` emits `dist/` with `dist/storybook/index.html`; `cargo check` in `apps/desktop/src-tauri` |
| K-PLT-004 | platform (app shell) | frontend-builder | sonnet | K-DSY-001 | `pnpm --filter @kilo/desktop test typecheck` and `pnpm e2e` (smoke: shell renders, navigation works, /storybook/ reachable in the web build) |

## Waves

1. Wave 1: K-PLT-001
2. Wave 2 (parallel, worktrees): K-DSY-001, K-PLT-002, K-ANA-001, K-PLT-003
3. Wave 3: K-PLT-004

## Risks and assumptions

- Mobile builds in CI: iOS builds for the simulator without signing; Android builds an unsigned debug APK. Store distribution needs signing secrets later.
- Windows build uses Tauri on `windows-latest`; unsigned installer.
- The DS bundle is compiled JS; the port rewrites it as typed TSX and keeps CSS class names and tokens unchanged, so visuals stay identical.

## Decisions needed from the human

- Code-signing certificates and store accounts (Windows, Apple, Google) when distribution starts.

## Definition of done

- All tasks DONE and verified
- `/test` green
- `/review` APPROVE
- Human review packet written
