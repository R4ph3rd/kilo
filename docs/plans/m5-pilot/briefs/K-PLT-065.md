# Task brief: K-PLT-065 Server CLI fixes found by the runbook

- Module: platform
- Agent: backend-builder
- Model: sonnet
- Plan: docs/plans/m5-pilot.md, added during the build
- Branch: kilo/m5-pilot

## Goal

Running the install guide end to end (K-PLT-062, docs/pilot/) found that the server tools do not fit the recommended install. Fix them so the documented operator path works with no manual workaround.

## Read first (max 5)

1. CLAUDE.md
2. docs/pilot/install.md and docs/pilot/runbook.md (backup and restore sections)
3. apps/server/src/main.ts, config.ts, backup.ts, restore.ts, setup.ts
4. apps/server/README.md, docs/modules/platform.md « Backup and restore », « Server installation »
5. apps/server/migrations/

## Owned paths (may edit)

- apps/server/, docs/modules/platform.md, docs/pilot/ (only to remove the workarounds your fix makes obsolete)

## Acceptance criteria

1. Backup with the recommended install works with no extra variable: `backup` and `restore` read the same configuration as the server (env first, then `kilo-server.json` / `KILO_CONFIG`) and use the owner connection (`KILO_MIGRATION_DATABASE_URL` or the config's owner URL), falling back to `KILO_DATABASE_URL`. Today `backup` with the `kilo_app` URL fails with « permission denied for table schema_migrations ». Do not widen `kilo_app` grants.
2. `restore` on a fresh PostgreSQL where the roles `kilo_owner`/`kilo_app` do not exist: either it creates nothing and prints exactly what to run first (the installer or the documented SQL), refusing before writing anything, or it reports clearly that grants were skipped. Pick the safe option (refuse before writing), test it.
3. The setup-mode console line no longer points to `http://…/setup` (404): it says the installer is in the Kilo app, « Installer le serveur du magasin » on the first screen, with the server address to enter and the token.
4. `npm`/`pnpm start` and the CLIs work without shell `$(...)` (Windows without WSL): the server already falls back to the root package.json version, so drop the env substitution from the scripts or replace it portably; keep the version printed correct.
5. Tests for 1, 2, 3 (unit and PostgreSQL integration, skipped without the test URLs). `pnpm --filter @kilo/server test`, typecheck, lint green; verify-archive smoke exits 2. Update docs/pilot/ where the workaround (passing the owner URL) is no longer needed.

## Escalate if

- A change to scripts/ or CI is needed (K-PLT-063 handles .gitignore and CI).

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
