# Task brief: K-DSY-017 Blocking dialog, progress bar, copy icon

- Module: design-system · Agent: design-system-agent · Model: sonnet · Plan: docs/plans/m6-release.md, wave 1 · Branch: kilo/m6-release

## Goal

Long operations (trial dataset load, later the server install) need a modal that cannot be dismissed and has no action buttons, with a progress bar; the installer's copy buttons need a « copy » icon. Today the app shows two « Patientez » buttons (one disabled, one inert) and text progress (review M5 round 2, F1).

## Read first

1. CLAUDE.md, docs/modules/design-system.md, docs/design-system/RULES.md, INDEX.md
2. packages/design-system Dialog, Banner, Icon set
3. apps/desktop/src/features/settings/TrialDatasetPanel.tsx (read-only, current use)

## Owned paths

- packages/design-system/, docs/design-system/

## Acceptance criteria

1. `Dialog` gains a blocking mode (e.g. `blocking` prop): no action buttons rendered, Escape and backdrop do nothing, focus trapped on the dialog itself, `aria-busy`. Existing Dialog API and tests unchanged.
2. `ProgressBar`: determinate (value/max) and indeterminate, accessible (`role="progressbar"`, `aria-valuenow`/`max`, label), tokens only, reduced-motion respected.
3. `copy` icon added to the icon set.
4. Stories, tests, INDEX entries. `pnpm --filter @kilo/design-system test`, typecheck, eslint, prettier green.

## Working rules

- Setup: `git fetch origin kilo/m6-release && git switch -C $(git branch --show-current) origin/kilo/m6-release`, confirm HEAD includes "M6 plan", then `pnpm install --frozen-lockfile`.
- No new dependency (escalate instead). No edit outside the owned paths.
- Fiscal and security questions do not block (human rule 2026-12-16): apply the placeholder named in `docs/plans/post-mvp-checklist.md` and say so in the report.
- Commit on your task branch with `K-<MOD>-<NNN>: <summary>` and these trailers, never push:
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`
  `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`
- PostgreSQL for tests: `sudo bash scripts/dev-postgres.sh` (or as root), then `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test`. Playwright: Chromium is preinstalled, never run `playwright install`, pass `--trace off`, set `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium` if needed; check no stale `vite preview` runs before e2e.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash.
- Never write files outside your worktree (no redirects to /, no unset $TMPDIR paths).
