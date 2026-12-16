# Task brief: K-PLT-067 PostgreSQL in the CI e2e job (review R1-F1, MAJOR)

- Module: platform · Agent: build-agent · Model: sonnet · Plan: docs/plans/m5-pilot.md, review fixes round 1 · Branch: kilo/m5-pilot

## Goal

Read docs/reviews/m5-pilot-round-1.md (F1). The CI `e2e` job has no PostgreSQL, so M5 browser test C (guided install, trial dataset, sale) is skipped and test B does no real backup and restore. Give the e2e job what the tests need so CI proves the M5 end-to-end flow.

## Read first

1. CLAUDE.md, docs/harness/CI.md, .github/workflows/ci.yml (checks job's postgres service as the model)
2. apps/desktop/e2e/server.ts and m5-acceptance.spec.ts (env they read, `psql` or `pg` use, fixed names `kilo`, `kilo_owner`, `kilo_app` that test C needs absent)

## Owned paths

- .github/, docs/harness/CI.md, scripts/

## Acceptance criteria

1. e2e job: a `postgres:17` service (healthcheck), `KILO_TEST_DATABASE_URL` and `KILO_TEST_ADMIN_DATABASE_URL` (service superuser), any client tool the tests use available on the runner.
2. Locally reproduce the CI conditions as far as possible (run m5-acceptance.spec.ts with the same env against the local cluster: C passes, B runs backup and restore), and say in the report that the CI log check (C passed, not skipped) is for the orchestrator after push.
3. CI.md updated. lint and prettier clean.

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
