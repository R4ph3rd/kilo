# Task brief: K-PLT-055 Guided server installer, server side

- Module: platform
- Agent: backend-builder
- Model: sonnet
- Plan: docs/plans/m5-pilot.md, wave 1 (read the K-PLT-055 note)
- Branch: kilo/m5-pilot

## Goal

Human decision: the server never blocks at startup; a guided installer (explanations, database pre-checks, the recommended two-account setup pre-filled, custom install possible) sets up PostgreSQL. Build the server side: setup mode, `/setup/*` API, config file, live switch from the in-memory repository to PostgreSQL. The UI (K-PLT-058) consumes this API, so publish a typed contract.

## Read first (max 5)

1. CLAUDE.md
2. docs/plans/m5-pilot.md (K-PLT-055 note) and docs/plans/post-mvp-checklist.md (M5-2)
3. apps/server/README.md, apps/server/src/main.ts, app.ts, migrate.ts
4. apps/server/migrations/*.sql (grants to `kilo_app`)
5. docs/modules/platform.md

## Owned paths (may edit)

- apps/server/
- packages/core/ (only to add the shared setup contract types, e.g. `packages/core/src/setup/` exported from the index, if the desktop needs them)
- docs/modules/platform.md (a short « Server installation » section)

## Acceptance criteria

1. Setup mode when neither env (`KILO_DATABASE_URL`) nor config file configures a database: server starts, logs a one-time setup token (random, 128 bits+) and the URL of the installer; existing in-memory warning kept.
2. Routes (token in `Authorization: Bearer` or `X-Kilo-Setup-Token`, constant-time compare, refused 403 once configured, 401 without token, rate-limited like pairing): `GET /setup/status` (no token needed for a minimal `{configured, version, setupTokenRequired}`), `POST /setup/precheck`, `POST /setup/plan`, `POST /setup/apply`. Each precheck item: `{id, level: ok|warn|fail, messageKey, details}` with i18n keys the UI translates (list them in the contract). Checks: connection with the admin account, PostgreSQL major version (≥ 14 ok), can create roles and databases, target database exists or not, roles `kilo_owner`/`kilo_app` exist or not, port free.
3. Recommended plan: database `kilo`, owner role `kilo_owner` (owns schema, runs migrations), app role `kilo_app` (only the grants of the migrations), generated passwords (crypto random, URL-safe), admin token generated. Custom plan: given URLs, single account allowed with a `warn`. Apply is idempotent-safe (re-running after a partial failure resumes or reports clearly; never drops or deletes anything), verifies `kilo_app` cannot UPDATE/DELETE `events`, writes `kilo-server.json` (path `KILO_CONFIG` or next to the server, mode 0600, never the admin password), then switches the running app to PostgreSQL when the in-memory repository has no events/devices (else returns `restartRequired: true`), and returns the admin token and a first pairing code once.
4. `main.ts` reads env first, then `kilo-server.json`; env wins. README updated.
5. Tests: unit tests for routes and token handling (`setup.test.ts`), PostgreSQL integration test performing the recommended install on a throwaway database and roles (names suffixed so tests do not collide; the test cluster superuser via `KILO_TEST_ADMIN_DATABASE_URL`, skipped with a warning when unset; document how to get it locally, e.g. a superuser role created by scripts/dev-postgres.sh is out of your paths: escalate if you need that script changed). `pnpm --filter @kilo/server test`, typecheck, lint clean; `node apps/server/dist/verify-archive.js` still exits 2 after build.

## Out of scope

- The installer UI (K-PLT-058), backup (K-PLT-056).

## Escalate if

- You need a new dependency, or a change to scripts/ or CI.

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
