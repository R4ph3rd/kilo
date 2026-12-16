# Task brief: K-PLT-078 Trial progress values tested, app-busy key block

- Module: platform · Agent: frontend-builder · Model: sonnet · Plan: docs/plans/m6-release.md, review round 1 fixes · Closes: F2, N1, N3 (test comment, build date)

## Owned paths

- apps/desktop/src/

## Acceptance criteria

1. F2: `pilotDataset.test.tsx` asserts the progressbar has no `aria-valuenow` before the first count, then `aria-valuenow`/`aria-valuemax` follow `onProgress` (e.g. 3 of 10). Replacing the value spread in `TrialDatasetPanel.tsx` with `{...{}}` makes it fail (say so in the report).
2. N1: a shared « app busy » flag (small module in apps/desktop/src, e.g. `app/busy.ts`) set by the trial blocker for the whole load; `useScanner` ignores input while it is set, whatever the listener order. Test: a scanner registered BEFORE the blocker receives nothing during the load and works after it.
3. N3: fix the wrong comment in `AboutPanel.test.tsx:15`; the À propos build date is shown in Europe/Paris (CLAUDE.md convention), test included.
4. `pnpm --filter @kilo/desktop test`, typecheck, lint, prettier green.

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
