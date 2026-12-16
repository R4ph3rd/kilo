# Task brief: K-PLT-087 First release numbered 0.0.1

- Module: platform · Agent: build-agent · Model: sonnet · Plan: docs/plans/m6-release.md · Human decision (2026-12-16): the first GitHub Release is `v0.0.1`, not 0.6.0.

## Owned paths (exceptions granted by the orchestrator)

- `CHANGELOG.md`, root `package.json` version, `packages/db/package.json` version, `packages/db/src/kilo/version.ts` (`KILO_SOFTWARE_VERSION` value only), `apps/desktop/src-tauri/tauri.conf.json` `version` only, `docs/pilot/install.md`, `docs/pilot/runbook.md`, `docs/harness/CI.md`, scripts/ tests if one hardcodes a version

## Acceptance criteria

1. Version 0.0.1 in root package.json (`node scripts/version.mjs` prints 0.0.1), packages/db package.json, `KILO_SOFTWARE_VERSION`, tauri.conf.json. Any test that hardcodes the version (db, server, desktop, scripts) is updated; tests that read it from the source stay as they are.
2. `CHANGELOG.md`: earlier numbered sections were never published. Replace them with ONE section `## [0.0.1] - 2026-12-16` (« Première version publique, pilote »), in French, grouped by area (encaissement, réception et traçabilité, prix et étiquettes, caisse dynamique et conformité, serveur et installation, sauvegarde et restauration, jeux d'essai, publication), keeping today's 0.6.0 content (including the M6-6 LAN http note, M6-3, M6-1, M6-2, F1-F16) and a short line per earlier milestone. `node scripts/release-notes.mjs 0.0.1` exits 0; `node scripts/release-notes.mjs 0.6.0` exits 1. Adjust `scripts/release-notes.test.mjs` fixtures only if they read the real CHANGELOG.
3. Docs: every asset name and example with 0.6.0 becomes 0.0.1 (`kilo-0.0.1-windows-setup.exe`, `kilo-server-0.0.1.zip`, version shown in À propos, `/setup/status` example). `git grep -n "0\.6\.0" -- ':!pnpm-lock.yaml' ':!docs/reviews' ':!docs/plans' ':!docs/harness/STATUS.md' ':!**/Cargo.lock'` returns nothing.
4. `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm -r typecheck`, `pnpm exec prettier --check .`, `node --test scripts/*.test.mjs`, `pnpm --filter @kilo/db test`, `pnpm --filter @kilo/server test` (with PostgreSQL), `pnpm --filter @kilo/desktop test` green; `pnpm --filter @kilo/server package` produces `kilo-server-0.0.1` and `node scripts/smoke-server.mjs apps/server/release/kilo-server-0.0.1 0.0.1` prints smoke ok.

## Working rules

- Setup: `git fetch origin kilo/m6-release && git switch -C $(git branch --show-current) origin/kilo/m6-release`, HEAD must include "K-PLT-087 brief", then `pnpm install --frozen-lockfile`.
- K-PLT-086 runs in parallel in apps/desktop/src (lanHttp, LabelsScreen test): do not touch those files.
- No new dependency. No edit outside the owned paths.
- PostgreSQL: `bash scripts/dev-postgres.sh` (as root) if `pg_isready -h localhost` fails; `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test`, `KILO_TEST_ADMIN_DATABASE_URL=postgres://kilo_setup_admin:kilo_setup_admin@localhost:5432/postgres`.
- Commit with `K-PLT-087: <summary>` and trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`, never push, never tag.
- Never write files outside your worktree.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash.
