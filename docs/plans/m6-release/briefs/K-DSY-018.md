# Task brief: K-DSY-018 KeyValueList component

- Module: design-system · Agent: design-system-agent · Model: sonnet · Plan: docs/plans/m6-release.md, review round 1 fixes · Closes: F5 (component part)

## Owned paths

- packages/design-system/, docs/design-system/

## Acceptance criteria

1. An indexed `KeyValueList` component (semantic `dl`/`dt`/`dd`), built on the existing `.kl-kv` styling (see `PriceBreakdown`, `DayClose`), tokens only: labels visually distinct from values, items `{ key, label, value: ReactNode }`, optional compact density. Exported from the package entry.
2. README, story, INDEX.md entry, tests (renders the pairs, label/value roles, a11y) like the other components.
3. `pnpm --filter @kilo/design-system test`, typecheck, lint, prettier green.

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
