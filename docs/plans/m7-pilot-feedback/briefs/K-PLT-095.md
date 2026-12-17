# Task brief: K-PLT-095 Trial loader: load day, daily close, dynamic zone

- Module: platform · Agent: backend-builder · Model: sonnet · Wave 2 · Item 2 (loader)

## Owned paths (exception granted by the orchestrator)

- packages/db/ (pilot seed, `loadPilotDataset`), packages/core/ if a pure helper is needed, and in `apps/desktop/src/features/settings/` only the day-anchor call in `TrialDatasetPanel.tsx` / `pilotFixtures.ts` and their tests.

## Input

K-ANA-009 (merged) extended the fixtures: read `analytics/README.md` sections « Load day, offset 0 (K-ANA-009) » and « Loader requirements ».

## Acceptance criteria

1. Offset 0 is anchored on today's Europe/Paris date (not the Monday of the week); remove the Monday requirement in `loadPilotDataset` and in the panel.
2. Each day-0 event time is clamped to `min(time, now)` keeping file order; nothing dated in the future.
3. Day 0 is not closed (no Z), day-0 price proposals stay pending (not accepted).
4. After the replay, the dynamic grid is computed once (trigger `opening`, `computeGrid`) so the register's dynamic zone is filled on first opening; invariant 8 holds (no out-of-stock top slot).
5. Tests: after loading each dataset with a fixed "now" (e.g. a Wednesday 10:00 Paris and a Monday 08:00 Paris): today's tickets are listed for the daily close, 2 refunds exist (one today), pending price reviews count matches `pending_price_reviews`, the dynamic grid has tiles and no out-of-stock top slot. `pnpm --filter @kilo/db test`, `pnpm --filter @kilo/desktop test` (trial tests), typecheck, eslint, prettier green.

## Working rules

- Setup: `git fetch origin kilo/m7-pilot-feedback && git switch -C $(git branch --show-current) origin/kilo/m7-pilot-feedback`, HEAD must include "M7 plan", then `pnpm install --frozen-lockfile`.
- Read CLAUDE.md, docs/plans/m7-pilot-feedback.md (the human feedback items are numbered there) and your module doc. UI work: docs/modules/design-system.md, docs/design-system/RULES.md and INDEX.md first.
- No new dependency (escalate instead). No edit outside the owned paths.
- Fiscal and security questions do not block (human rule 2026-12-16): apply a placeholder, list it in the report for docs/plans/post-mvp-checklist.md, and show a « Décision provisoire » hint where the UI is affected.
- Commit with `K-PLT-094: <summary>` and trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`, never push. Add files by name, never `git add -A`.
- PostgreSQL for server tests: `bash scripts/dev-postgres.sh` (as root) if `pg_isready -h localhost` fails; `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test`, `KILO_TEST_ADMIN_DATABASE_URL=postgres://kilo_setup_admin:kilo_setup_admin@localhost:5432/postgres`. Playwright: never `playwright install`, `--trace off`, `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`.
- Never write files outside your worktree; do not try to delete files outside it.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash. For a contract task, list the exported API precisely (names, props, types): the next wave is briefed from it.
