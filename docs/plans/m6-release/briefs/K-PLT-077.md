# Task brief: K-PLT-077 CI runs on branch pushes again, release docs

- Module: platform · Agent: build-agent · Model: sonnet · Plan: docs/plans/m6-release.md, review round 1 fixes · Closes: F1, F6, N2 (macOS line), N3 (CI.md draft line)

## Owned paths

- .github/workflows/, scripts/, docs/harness/CI.md, docs/pilot/install.md

## Acceptance criteria

1. F1: `ci.yml` push filter is `branches: ['**']` (tags then go only to release.yml). `node scripts/check-workflows.mjs` fails on a `push` filter with only `tags`/`tags-ignore` (add a node:test case in `scripts/`), and passes on the repo. CI.md sentence updated.
2. N3: CI.md « Release process » says to delete a dry-run draft release (and that a dry run uses `workflow_dispatch` of Release on the branch) before pushing the real tag.
3. F6: install.md says the web zip must be served at the root of an HTTP server (any static server), not opened by double-click.
4. N2: install.md checksum on macOS uses `shasum -a 256 -c SHA256SUMS` (keep `sha256sum` for Linux).
5. `node --test scripts/*.test.mjs`, `pnpm exec prettier --check .`, `pnpm lint` green. The orchestrator will push and confirm the CI run on GitHub.

## Working rules

- Setup: `git fetch origin kilo/m6-release && git switch -C $(git branch --show-current) origin/kilo/m6-release`, confirm HEAD includes "M6 review round 1 fix briefs", then `pnpm install --frozen-lockfile`.
- Read CLAUDE.md, docs/plans/m6-release.md and the findings named above in `docs/reviews/m6-release-round-1.md` (each has location, reproduction and expected behaviour).
- No new dependency (escalate instead). No edit outside the owned paths.
- Fiscal and security questions do not block (human rule 2026-12-16): apply the placeholder named in `docs/plans/post-mvp-checklist.md` and say so.
- Commit on your task branch with `the task ID: <summary>` and these trailers, never push, never tag:
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`
  `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`
- PostgreSQL for server tests: `bash scripts/dev-postgres.sh` (as root) if `pg_isready -h localhost` fails, then `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test` and `KILO_TEST_ADMIN_DATABASE_URL=postgres://kilo_setup_admin:kilo_setup_admin@localhost:5432/postgres`. Playwright: never `playwright install`, pass `--trace off`.
- Never write files outside your worktree (no redirects to / or /tmp). Do not try to delete files outside it.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash.
