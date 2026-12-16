# Task brief: K-PLT-068 Installer and restore hardening (review R1-F2, F3, F4)

- Module: platform · Agent: backend-builder · Model: sonnet · Plan: docs/plans/m5-pilot.md, review fixes round 1 · Branch: kilo/m5-pilot

## Goal

Read docs/reviews/m5-pilot-round-1.md, findings F2, F3, F4, and fix them.

## Read first

1. CLAUDE.md, the review file
2. apps/server/src/setup.ts (append-only check around lines 350-364, recommended plan, existing-role handling), restore.ts, config.ts
3. packages/core/src/setup/index.ts (message keys; add keys if needed, additive)

## Owned paths

- apps/server/, packages/core/src/setup/, docs/modules/platform.md, apps/server/README.md
- apps/desktop/src/i18n/fr.ts and features/installer/ only to translate any new message key (one line each)

## Acceptance criteria

1. F2: a test where the app role CAN update or delete `events` (e.g. extra grant given in the test) makes apply fail at the verification step with `failedStep` set; and a test that unexpected errors in that check are not swallowed.
2. F3: in recommended mode (API, not only UI), a target role name equal to the administrator's own role, or naming a role that is superuser, has CREATEROLE, or owns other databases, is refused with a `fail` precheck and a 400 from plan/apply; an existing ordinary role is accepted but the precheck message says its password will be replaced (new or updated key, translated in fr.ts).
3. F4: `restore` replays the grants for the configured app account (from config `databaseUrl` user, or a `--app-role <name>` flag), not only the literal `kilo_app`; integration test with a custom app role name, then the server runs as that role and syncs.
4. `pnpm --filter @kilo/server test` (with both PostgreSQL URLs), core and desktop tests, typecheck, lint, prettier green.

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
