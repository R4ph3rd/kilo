# Test report: m0-foundations

- Branch: kilo/m0-foundations
- Date: 2026-12-15
- Run by: orchestrator (reproduced locally after the last merge)

| Stage | Command | Result |
| --- | --- | --- |
| install | `pnpm install --frozen-lockfile` | pass |
| lint | `pnpm lint` | pass |
| format | `pnpm exec prettier --check .` | pass |
| typecheck | `pnpm typecheck` | pass |
| unit | `pnpm test` | pass (core 12, db 19, design-system 192, desktop 7, server 1) |
| build | `pnpm build`, `pnpm --filter @kilo/desktop build:web:full` | pass, `dist/storybook/index.html` present |
| e2e | `pnpm e2e --trace off` | pass, 4/4, none skipped |
| analytics | `cd analytics && uv run pytest` | pass, 15 |
| cargo | `cargo check` in `apps/desktop/src-tauri` | pass (K-PLT-003, after installing webkit2gtk dev libs) |
| CI | GitHub Actions `CI` on `kilo/m0-foundations` | pass on 55e4eb7 |

## Criteria to tests

| Task | Criterion | Test |
| --- | --- | --- |
| K-PLT-001 | toolchain commands green | stage table |
| K-DSY-001 | 43 components, stories, INDEX in sync | `packages/design-system/src/index.test.ts`, per-component tests, build-storybook |
| K-PLT-002 | chain verification, tamper, no update/delete, remote import | `packages/db/src/event-store.test.ts` |
| K-ANA-001 | ≥ 50 pricing, ≥ 30 scoring vectors, lentils and tomatoes | `analytics/tests/test_vectors.py` |
| K-PLT-003 | CI valid, web build, cargo check | actionlint, build:web, cargo check |
| K-PLT-004 | shell navigation, theme, offline, storybook route | `apps/desktop/src/App.test.tsx`, `apps/desktop/e2e/shell.spec.ts` |

## Open items

- Release jobs (Windows, web, Android, iOS) only run on `main`; first run after merge.
- Golden vectors are not consumed by TypeScript yet (pricing engine lands in M3).
