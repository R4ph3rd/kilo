# Task brief: K-PLT-069 Trial dataset load: blocking progress and accounts (review R1-F6, checklist M5-8)

- Module: platform · Agent: frontend-builder · Model: sonnet · Plan: docs/plans/m5-pilot.md, review fixes round 1 · Branch: kilo/m5-pilot

## Goal

Read docs/reviews/m5-pilot-round-1.md (F5, F6) and docs/plans/post-mvp-checklist.md (M5-8). While the trial dataset loads (minutes), the clock override applies to the whole app and nothing blocks the screen, so any action is stamped with a past date. Block the app during the load, and show the trial accounts afterwards.

## Read first

1. CLAUDE.md, the review file, docs/design-system/INDEX.md (Dialog, progress)
2. apps/desktop/src/features/settings/TrialDatasetPanel.tsx, pilotFixtures.ts, pilotDataset.test.tsx, app/services.tsx (setClockOverride)
3. analytics/fixtures/pilot_*.json `users` (names, roles, demo PINs)

## Owned paths

- apps/desktop/src/

## Acceptance criteria

1. A modal, non-dismissable progress dialog covers the app for the whole load (navigation, scanner input and the till unreachable until it ends), showing progress from `onProgress`; the clock override is set only inside it and cleared in `finally`.
2. After success, the panel lists the trial accounts created (name, role, PIN) with a compact `ProvisionalNotice` (M5-8: demo PINs are public, change them before real use).
3. Tests: dialog present and blocking during load (other navigation not possible), clock restored after success and after failure, accounts listed. Desktop test, typecheck, eslint, prettier green.

## Working rules

- Setup: `git fetch origin kilo/m5-pilot && git switch -C $(git branch --show-current) origin/kilo/m5-pilot`, confirm HEAD includes "M5 plan and post-MVP checklist", then `pnpm install --frozen-lockfile`.
- No new dependency (escalate instead). No edit outside the owned paths.
- Fiscal and security questions do not block (human rule 2026-12-16): apply the placeholder named in `docs/plans/post-mvp-checklist.md` and say so in the report.
- Commit on your task branch with `K-<MOD>-<NNN>: <summary>` and these trailers, never push:
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`
  `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`
- PostgreSQL for tests: `sudo bash scripts/dev-postgres.sh` (or as root), then `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test`. Playwright: Chromium is preinstalled, never run `playwright install`, pass `--trace off`, set `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium` if needed; check no stale `vite preview` runs before e2e.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash.
- Never write files outside your worktree.
