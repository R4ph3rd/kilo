# Task brief: K-PLT-056 Server backup and restore

- Module: platform
- Agent: backend-builder
- Model: sonnet
- Plan: docs/plans/m5-pilot.md, wave 1 (read the K-PLT-056 note)
- Branch: kilo/m5-pilot

## Goal

Spec acceptance: « Sauvegarde cloud restaurée avec succès lors d'un test sur un poste vierge ». Provide a server backup and restore with no external tool, and prove a blank workstation recovers a store from the server.

## Read first (max 5)

1. CLAUDE.md
2. docs/plans/m5-pilot.md (K-PLT-056 note), docs/plans/post-mvp-checklist.md (M5-1, M5-3)
3. apps/server/src/postgres-repository.ts, repository.ts, archive.ts, migrate.ts, apps/server/migrations
4. packages/db/src/sync/engine.ts (pull) and the server sync integration tests
5. docs/modules/platform.md

## Owned paths (may edit)

- apps/server/
- packages/db/ (only if the restore test or pull needs a fix; say why)
- docs/modules/platform.md (« Backup and restore » section)

## Acceptance criteria

1. `pnpm --filter @kilo/server backup <file>` (built CLI `dist/backup.js`, reading the same env/config as the server; coordinate with K-PLT-055 only through `KILO_DATABASE_URL`/`KILO_MIGRATION_DATABASE_URL` env, the config-file reading lands separately): a consistent snapshot (one REPEATABLE READ transaction) of every Kilo table (schema_migrations version, events, pairing and token tables, server keys, archives), as a manifest line then canonical JSON lines, with per-table counts and a SHA-256 of the content. Also works with the in-memory repository for tests.
2. `restore <file>`: verifies the checksum and schema version, refuses a database that already holds Kilo data (no overwrite, no deletion: invariant 10), runs migrations, inserts in order preserving `server_seq` and ids, then runs the chain audit per store and prints a summary; exit codes documented (0 ok, 1 invalid backup, 2 usage, 4 target not empty).
3. `backup.integration.test.ts` (PostgreSQL, skipped without `KILO_TEST_DATABASE_URL`): a store with two registers, sales, closures and a month archive; backup; restore into a fresh schema; audit clean; pulling the store from the restored server returns exactly the same events; a fresh device (new memory store in `@kilo/db`) pairs on the restored server, pulls, and its projections (catalog, stock, lots, prices, closures) equal the source device's.
4. Server tests, typecheck, lint clean; verify-archive smoke still exits 2.

## Out of scope

- Restore UI (K-PLT-059), scheduling backups, encryption (placeholder M5-3, documented as operator responsibility).

## Escalate if

- A restored server cannot serve the existing device tokens without a fiscal or security decision (then keep tokens and note it).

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
