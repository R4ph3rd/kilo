# Task brief: K-PLT-073 M5 review round 2 leftovers, server side

- Module: platform · Agent: backend-builder · Model: sonnet · Plan: docs/plans/m6-release.md, wave 1 · Branch: kilo/m6-release

## Goal

Close findings F2 and F4 of docs/reviews/m5-pilot-round-2.md.

## Read first

1. CLAUDE.md, docs/reviews/m5-pilot-round-2.md
2. apps/server/src/restore.ts (around lines 155-200), setup.ts (`roleRefusals`)

## Owned paths

- apps/server/, docs/modules/platform.md

## Acceptance criteria

1. F2: when the configured app user is not a plain identifier, restore no longer falls back to `kilo_app` silently: it refuses with a clear message naming `--app-role` (exit 2), before writing anything. Test.
2. F4: `roleRefusals` fails closed: if the role inspection errors, plan and apply refuse with a 400 naming the error (the precheck already reports connection failures). Test with an unreachable or failing inspection.
3. Server tests (both PostgreSQL URLs), typecheck, lint, prettier green.

## Working rules

- Setup: `git fetch origin kilo/m6-release && git switch -C $(git branch --show-current) origin/kilo/m6-release`, confirm HEAD includes "M6 plan", then `pnpm install --frozen-lockfile`.
- No new dependency (escalate instead). No edit outside the owned paths.
- Fiscal and security questions do not block (human rule 2026-12-16): apply the placeholder named in `docs/plans/post-mvp-checklist.md` and say so in the report.
- Commit on your task branch with `K-<MOD>-<NNN>: <summary>` and these trailers, never push:
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`
  `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`
- PostgreSQL for tests: `sudo bash scripts/dev-postgres.sh` (or as root), then `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test`. Playwright: Chromium is preinstalled, never run `playwright install`, pass `--trace off`, set `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium` if needed; check no stale `vite preview` runs before e2e.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash.
- Never write files outside your worktree (no redirects to /, no unset $TMPDIR paths).
