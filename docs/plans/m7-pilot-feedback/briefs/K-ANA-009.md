# Task brief: K-ANA-009 Richer trial datasets

- Module: analytics · Agent: analysis-agent · Model: sonnet · Wave 1 · Item 2

## Owned paths

- analytics/

## Goal

After loading a trial dataset (Réglages, « Charger un jeu d'essai »), the store must look alive: the dynamic zone of the register shows products, « Clôture journalière » has today's tickets, there are one or two returns, and some prices are waiting for validation.

## Acceptance criteria

1. Read how the fixtures `analytics/fixtures/pilot_bulk.json` and `pilot_primeur.json` are generated (`analytics/src/*/pilot.py`) and how they are loaded (`packages/db/src/kilo/` pilot seed / `loadPilotDataset`, read only) to understand dates, days and Z.
2. Extend the generator so each dataset also contains: tickets dated on the load day (a day offset of 0 relative to load, no Z for that day) so the daily close shows them; 1 or 2 refunds of earlier tickets (one today); pending price reviews (cost changes that leave some products' prices to validate); enough recent sales and stock for the dynamic-zone scoring to fill its slots (read `packages/core` scoring and the register's slot rules, read only; out-of-stock products cannot take a top slot, invariant 8).
3. Document the fixture schema changes in `analytics/README.md` precisely (field names, meaning, day offsets) — K-PLT-095 implements the loader from it. If the current loader already supports a feature, say so.
4. Regenerate both fixtures, deterministic (fixed seed); `uv run pytest` green, with new tests for the added parts.

## Working rules

- Setup: `git fetch origin kilo/m7-pilot-feedback && git switch -C $(git branch --show-current) origin/kilo/m7-pilot-feedback`, HEAD must include "M7 plan", then `pnpm install --frozen-lockfile`.
- Read CLAUDE.md, docs/plans/m7-pilot-feedback.md (the human feedback items are numbered there) and your module doc. UI work: docs/modules/design-system.md, docs/design-system/RULES.md and INDEX.md first.
- No new dependency (escalate instead). No edit outside the owned paths.
- Fiscal and security questions do not block (human rule 2026-12-16): apply a placeholder, list it in the report for docs/plans/post-mvp-checklist.md, and show a « Décision provisoire » hint where the UI is affected.
- Commit with `K-ANA-009: <summary>` and trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`, never push. Add files by name, never `git add -A`.
- PostgreSQL for server tests: `bash scripts/dev-postgres.sh` (as root) if `pg_isready -h localhost` fails; `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test`, `KILO_TEST_ADMIN_DATABASE_URL=postgres://kilo_setup_admin:kilo_setup_admin@localhost:5432/postgres`. Playwright: never `playwright install`, `--trace off`, `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`.
- Never write files outside your worktree; do not try to delete files outside it.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash. For a contract task, list the exported API precisely (names, props, types): the next wave is briefed from it.
