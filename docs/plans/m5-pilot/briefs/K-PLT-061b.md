# Task brief: K-PLT-061b Cross-cutting acceptance criteria, end to end in the browser

- Module: platform
- Agent: frontend-builder
- Model: sonnet
- Plan: docs/plans/m5-pilot.md, wave 3
- Branch: kilo/m5-pilot

## Goal

Prove in the real app (Playwright, web build) the two cross-cutting criteria a user sees: no sale lost during a network cut, and a blank workstation restored from the server. Plus the pilot flow: install the server with the guided installer, load a trial dataset, sell.

## Read first (max 5)

1. CLAUDE.md
2. docs/plans/m5-pilot.md (K-PLT-061 note, criteria 1 and 5)
3. apps/desktop/e2e/m4-acceptance.spec.ts, helpers.ts, register.ts and apps/desktop/playwright.config.ts
4. apps/server/src/main.ts, setup.ts (setup mode prints the setup token), README
5. apps/desktop/src/features/installer/, features/restore/, the trial dataset action in Réglages

## Owned paths (may edit)

- apps/desktop/e2e/ (new `m5-acceptance.spec.ts`, helpers)
- apps/desktop/playwright.config.ts (exception granted by this plan: you may add a second webServer entry or a globalSetup that starts the built Kilo server; keep the existing entry unchanged)
- apps/desktop/src/ only for test ids if needed

## Acceptance criteria

1. The e2e starts a real Kilo server (`apps/server/dist/main.js`, built first; in-memory mode is fine, PostgreSQL when `KILO_TEST_DATABASE_URL` is set) on a free port, with `KILO_ADMIN_TOKEN` set so the test can issue pairing codes.
2. Scenario A (AC1 in the browser): pair a register, sell online, set the browser context offline (`context.setOffline(true)`), sell at least 10 tickets (unit and weighed), check each completes under 3 s after the last scan, go back online, wait for sync: the server's store log (admin or v1 route) holds every ticket exactly once.
3. Scenario B (AC5): from that store, run `backup` and `restore` only if PostgreSQL is available (otherwise use the same server), then a fresh browser context (blank storage) uses « Restaurer ce poste depuis la sauvegarde », sees the summary and a clean audit, signs in with the pulled user and sees the same last tickets and stock.
4. Scenario C (pilot): a fresh server in setup mode; the installer runs through to Terminé when PostgreSQL admin access is available (`KILO_TEST_ADMIN_DATABASE_URL`), else the test is skipped with a reason; then pairing with the code shown, « Charger un jeu d'essai » (greengrocer), the « Magasin d'essai » badge, and one sale.
5. `pnpm --filter @kilo/desktop e2e -- --trace off` green for the whole suite (25 existing plus yours); report durations.

## Escalate if

- A scenario fails on a product bug (report with the trace of the failure; do not weaken the test).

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
