# Task brief: K-PLT-126 « Repartir de zéro » really deletes existing data

- Module: platform (server setup, desktop installer) · Agent: backend-builder · Model: sonnet · Wave 4 · Follows K-PLT-123
- Human decision 2026-12-23, answer to « Archiver suffit ou vraie suppression ? »: « Suppression ».
- Scoped exception to invariant 10 (plan D9 revised, checklist M8-14): only the installer, only in setup mode, only after a typed confirmation. The running app keeps no delete path.

## Owned paths (orchestrator-approved for this task, as for K-PLT-123)

`apps/server/src/setup*.ts`, `apps/server/src/config.ts` if needed, `packages/core/src/setup/`, `apps/desktop/src/features/installer/`, `apps/desktop/src/i18n/fr.ts`, `docs/modules/platform.md`, `docs/pilot/install.md`.

## Changes

1. Server: replace `POST /setup/archive-existing` with `POST /setup/delete-existing` (setup mode only, same admin-credential checks as K-PLT-123, refused once the server is configured and running normally). It terminates open connections to the Kilo database (`pg_terminate_backend`), runs `DROP DATABASE IF EXISTS` and then `DROP ROLE IF EXISTS` for the app and owner roles (quote identifiers, and only names that match the Kilo naming rules validated by the existing code), and deletes the Kilo config file. Body requires `confirm: "SUPPRIMER"`, otherwise 400. The response lists what was deleted and what was absent. Idempotent: a second call reports everything absent. Remove the archive code path and its naming helpers if nothing else uses them; keep `archiveConfig` from config.ts only if `--reset-config` still uses it (it may stay: that flag is a launcher recovery, not this flow).
2. Contract types in `packages/core/src/setup` updated.
3. Desktop installer: the « Repartir de zéro » button opens a danger Dialog (no scrim dismiss): it names exactly what will be deleted (database, the two roles, the config file), warns that tickets, stock and the fiscal archive will be lost permanently and cannot be recovered, recommends exporting the fiscal archives first, carries the « Décision provisoire » hint (M8-18, legal retention), and enables the danger button « Supprimer définitivement » only after the user types SUPPRIMER. Success shows what was deleted, then the normal fresh install continues. Errors in plain French. i18n keys only.
4. Docs: platform.md and install.md (troubleshooting row: how to start over, what is lost).

## Acceptance

- Server unit tests and the PG integration test: deletion drops the database and roles (they no longer exist in `pg_database`/`pg_roles`), deletes the config, refuses without the confirmation word, refuses outside setup mode, is idempotent, then a fresh install works. Env: `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test`, `KILO_TEST_ADMIN_DATABASE_URL=postgres://kilo_setup_admin:kilo_setup_admin@localhost:5432/postgres`; if `pg_isready -h localhost` fails run `bash scripts/dev-postgres.sh`.
- Desktop test: the button stays disabled until SUPPRIMER is typed, the dialog lists the targets and the warning, the call carries the confirmation.
- `pnpm --filter @kilo/server test`, `pnpm --filter @kilo/desktop test` (the 2 known SaleScreen typecheck errors from K-DSY-028 belong to K-POS-033; do not touch SaleScreen), `pnpm --filter @kilo/core test`, lint and `pnpm exec prettier --check` on changed files green.

## Working rules

- Setup: `git fetch origin kilo/m8-wave4 && git switch -C $(git branch --show-current) origin/kilo/m8-wave4`. HEAD must include "M8: brief K-PLT-126". Then `pnpm install --frozen-lockfile`.
- No new dependency. Commit `K-PLT-126: <summary>` with trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`. Add files by name, never push.

## Report

Standard format (docs/harness/templates/agent-report.md) with the commit hash.
