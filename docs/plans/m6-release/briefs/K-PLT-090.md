# Task brief: K-PLT-090 LabelsScreen flake, root cause

- Module: platform · Agent: frontend-builder · Model: sonnet · Closes: round 4 F3

## Owned paths

- apps/desktop/src/features/labels/, apps/desktop/src/test helpers if needed (no other screen)

## Acceptance criteria

1. The reviewer showed K-PLT-086's 8 s timeout was already the effective default (asyncUtilTimeout 8000), so the cause is elsewhere. Reproduce: run `pnpm --filter @kilo/desktop test` repeatedly, also with CPU load (e.g. two suites concurrently), saving each failing run's full output inside your worktree; up to ~20 runs.
2. If it reproduces: name the failing test and the cause from the saved output, fix it (test or screen), and revert the ineffective K-PLT-086 change if it is pointless. If it never reproduces in 20 runs: say so with the counts, keep the code as is, and add nothing speculative.
3. Suite, typecheck, eslint, prettier green.

## Working rules

- Setup: `git fetch origin kilo/m6-release && git switch -C $(git branch --show-current) origin/kilo/m6-release`, HEAD must include "round 4 fix briefs", then `pnpm install --frozen-lockfile`.
- Read CLAUDE.md, your module doc and the named findings in `docs/reviews/m6-release-round-4.md`.
- M6-6 rule (orchestrator decision, unchanged): http allowed only to LAN hosts as defined by `isLanHost` in `@kilo/db` (localhost/loopback, private IPv4, 169.254/16, IPv6 ULA and link-local, `.local` names and dotless names); public http refused everywhere secrets or tokens are sent.
- No new dependency. No edit outside the owned paths.
- Commit with `K-PLT-090: <summary>` and trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`, never push.
- PostgreSQL if needed: `bash scripts/dev-postgres.sh` (as root) if `pg_isready -h localhost` fails.
- Never write files outside your worktree.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash.
