# Task brief: K-PLT-079 Packaged server hygiene

- Module: platform · Agent: backend-builder · Model: haiku · Plan: docs/plans/m6-release.md, review round 1 fixes · Closes: F3, F4, N2 (README, start.cmd), N3 (restore --without-app-role)

## Owned paths

- apps/server/, docs/modules/platform.md

## Acceptance criteria

1. F3: the output `package.json` of `pnpm --filter @kilo/server package` has no `@kilo/core` in `dependencies` (it is bundled in node_modules; list it in `bundleDependencies` or drop it). The packaged server still starts.
2. F4: `package.mjs` exits non-zero with a clear French or English message, deleting nothing, when the target folder contains `kilo-server.json` or any `*.jsonl`. Test in `package.test.ts`.
3. N2: the generated README.txt commands match each CLI's usage text (`verify-archive <archive.jsonl>`, `pair` with `--store` and `KILO_ADMIN_TOKEN`, backup, restore); `start.cmd` runs `pause` when node is missing or the server exits non-zero.
4. N3: `restore --without-app-role` is not refused because of a non-plain configured app user (that check only applies when grants will be given). Test.
5. `pnpm --filter @kilo/server test` (with PostgreSQL), typecheck, lint, prettier green.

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
