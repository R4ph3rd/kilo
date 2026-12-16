# Task brief: K-PLT-059b Restore screen follow-up

- Module: platform
- Agent: frontend-builder
- Model: sonnet
- Plan: docs/plans/m5-pilot.md, added during the build
- Branch: kilo/m5-pilot

## Goal

Finish the restore flow of K-PLT-059 (apps/desktop/src/features/restore/) with the data-layer support added by K-PLT-064, and close the reload gap.

## Read first (max 5)

1. CLAUDE.md
2. apps/desktop/src/features/restore/ (RestoreScreen, restoreSession, summary, restore.test.tsx), app/services.tsx, features/auth/AuthGate.tsx
3. docs/modules/platform.md (JET `register.replaced`, `SyncStatus.received`/`receivedTotal`)
4. packages/db/src/kilo/fiscal-commands.ts `recordRegisterReplaced` and packages/db/src/sync/engine.ts (read-only)
5. docs/plans/post-mvp-checklist.md (M5-1)

## Owned paths (may edit)

- apps/desktop/src/

## Acceptance criteria

1. « Ce poste remplace la caisse … » is journaled with `kilo.recordRegisterReplaced(id)` (no more `reportError('restore', ...)`); the technical journal screen shows the kind with a French label and the replaced register id.
2. Progress shows « N événements reçus » from `SyncStatus.receivedTotal` (pass it through `SyncInfo`).
3. The restore-in-progress state persists locally (device-local setting or the store's local key-value, not a business event) from pairing until « Passer à la connexion »: a reload during the restore returns to the restore screen, so a blocking audit cannot be skipped by reloading. Cleared only by a clean finish.
4. Tests in restore.test.tsx for the three points (including a remount simulating a reload with a blocking audit). `pnpm --filter @kilo/desktop test`, typecheck, eslint, prettier green.

## Escalate if

- Persisting the flag needs a data-layer change.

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
