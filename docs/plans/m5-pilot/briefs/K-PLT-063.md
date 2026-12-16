# Task brief: K-PLT-063 Version 0.5.0, CI and repo hygiene for M5

- Module: platform
- Agent: build-agent
- Model: haiku
- Plan: docs/plans/m5-pilot.md, wave 4
- Branch: kilo/m5-pilot

## Goal

Ship the M5 toolchain changes: version 0.5.0, CI running the new tests, the installer secret file kept out of git, formatting clean.

## Read first (max 5)

1. CLAUDE.md
2. docs/harness/CI.md, .github/workflows/ci.yml
3. scripts/dev-postgres.sh, scripts/version.mjs
4. package.json (root), packages/db KILO_SOFTWARE_VERSION constant (read-only: report its location, backend owns it)
5. apps/server/README.md (KILO_TEST_ADMIN_DATABASE_URL, kilo-server.json)

## Owned paths (may edit)

- package.json (root), .gitignore, .github/, scripts/, docs/harness/CI.md
- packages/core/src/events/payload.ts: formatting only (`prettier --write`), no content change

## Acceptance criteria

1. Root version 0.5.0; `node scripts/version.mjs` prints 0.5.0. List any other place that hardcodes 0.4.0 (e.g. `KILO_SOFTWARE_VERSION` in packages/db) in the report, without editing files you do not own.
2. `.gitignore` ignores `kilo-server.json` anywhere and backup files written by the runbook example (`kilo-backup-*.jsonl` or the name used in docs/pilot/runbook.md).
3. `scripts/dev-postgres.sh` also creates (idempotently) a superuser `kilo_setup_admin` and prints `KILO_TEST_ADMIN_DATABASE_URL`; CI sets `KILO_TEST_ADMIN_DATABASE_URL` from the postgres service superuser so the installer integration test runs; CI.md documents it.
4. `npx prettier --check .` clean, `pnpm lint` clean, `pnpm -r typecheck` clean.

## Escalate if

- CI needs anything beyond env variables and the existing service.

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
