# Task brief: K-PLT-070 Runbook trial section (review R1-F5, F7)

- Module: platform · Agent: build-agent · Model: haiku · Plan: docs/plans/m5-pilot.md, review fixes round 1 · Branch: kilo/m5-pilot

## Goal

Read docs/reviews/m5-pilot-round-1.md (F5, F7). Rewrite docs/pilot/runbook.md section 9 (trial dataset) from the merged screen: quote the real labels from apps/desktop/src/i18n/fr.ts (`trial.*` keys) and apps/desktop/src/features/settings/TrialDatasetPanel.tsx, remove the « À vérifier sur l'écran » paragraph, and add the trial accounts (names, roles and demo PINs from analytics/fixtures/pilot_bulk.json and pilot_greengrocer.json `users`) with a « Décision provisoire » note: demo PINs are public, change them before real use (checklist M5-8). Also add M5-8 to the runbook's summary table of provisional decisions.

## Owned paths

- docs/pilot/

## Acceptance criteria

1. Section 9 matches the screen wording; no « À vérifier » left in the file. 2. `npx prettier --check docs/pilot` clean.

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
