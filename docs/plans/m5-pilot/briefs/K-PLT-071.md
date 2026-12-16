# Task brief: K-PLT-071 Stabilise flaky desktop tests

- Module: platform · Agent: frontend-builder · Model: sonnet · Plan: docs/plans/m5-pilot.md, added during review round 1 · Branch: kilo/m5-pilot

## Goal

Desktop tests fail intermittently under load, locally and in CI, so CI on kilo/m5-pilot went red with no product change. Make them deterministic without weakening any assertion.

Observed:
- CI run 49841338162 (checks job): `src/features/pos/outdatedLabel.test.tsx` > « warns on the line and charges the current price, as the register does »: `Unable to find an element with the text: Étiquette périmée : prix actuel appliqué`; the ticket panel still shows 0 lines, so the scan had not been processed when the query timed out. This test also flaked in M4.
- Locally, full suite: `src/features/labels/LabelsScreen.test.tsx` > « shows why a label is blocked, links to the prices and never prints it » and `src/features/pos/SaleScreen.test.tsx` > « weighed label scan with the weight layout »; both pass when run alone.

## Read first

1. CLAUDE.md
2. The three test files, apps/desktop/src/test/helpers.tsx and pos.tsx, apps/desktop/vitest config (testTimeout 15000)
3. apps/desktop/src/lib/useScanner.ts (scanner input timing)

## Owned paths

- apps/desktop/src/ (tests and test helpers; product code only if a real race is found, then say so)

## Acceptance criteria

1. Find the cause (e.g. `findBy` default 1000 ms too short when the store or projections are slow, scanner key timing, an un-awaited async step) and fix it at the root: await the state the test depends on (line count, store ready) instead of a fixed delay; raise `findBy` timeouts in the shared helpers only where the wait is legitimate. Same audit for every other test that scans and then queries.
2. Prove stability: run the full desktop suite 5 times in a row, and the three files 10 times in parallel with CPU load (e.g. `npx vitest run --pool=forks --poolOptions.forks.maxForks=8` while another suite runs); report the results. No retries config, no skipped tests, no loosened assertions.
3. `pnpm --filter @kilo/desktop test`, typecheck, eslint, prettier green.

## Escalate if

- The cause is a product race (report with evidence before changing product code beyond a minimal fix).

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
