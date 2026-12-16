# Task brief: K-PLT-064 Journal and sync support for workstation restore

- Module: platform
- Agent: backend-builder
- Model: sonnet
- Plan: docs/plans/m5-pilot.md, added during the build
- Branch: kilo/m5-pilot

## Goal

The restore screen (K-PLT-059, merged: apps/desktop/src/features/restore/) needs two things from the data layer: (1) a proper JET kind to record « ce poste remplace la caisse X » (today it misuses `reportError('restore', ...)`, kind `error`); (2) progress counts from the sync engine.

## Read first (max 5)

1. CLAUDE.md
2. docs/modules/platform.md (JET, sync)
3. packages/core TECH_EVENT_KINDS and the tech.event payload guard; packages/db/src/kilo (recordStart, reportError, techJournal)
4. packages/db/src/sync/engine.ts (SyncStatus, pull)
5. apps/desktop/src/features/restore/RestoreScreen.tsx (read-only: how it uses them)

## Owned paths (may edit)

- packages/core/, packages/db/, docs/modules/platform.md

## Acceptance criteria

1. New additive JET kind `register.replaced` (payload: `replacedDeviceId`, optional `reason`), guard updated, shown by `techJournal`; a role-free command `kilo.recordRegisterReplaced(replacedDeviceId)` usable before any sign-in (like `reportError`), refusing the device's own id and an empty id, idempotent per replaced id (a second call for the same id writes nothing). The auditor treats it like other JET kinds (no new blocking rule).
2. `SyncStatus` gains `received` (events imported in the last cycle) and `receivedTotal` (since engine start); unit tests in engine.test.ts.
3. `pnpm --filter @kilo/core test`, `pnpm --filter @kilo/db test`, typecheck, lint green; desktop typecheck still clean (`pnpm --filter @kilo/desktop typecheck`).

## Escalate if

- A projection version bump would invalidate snapshots in a way that matters.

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
