# Task brief: K-PLT-086 Shared isLanHost, LabelsScreen flake

- Module: platform · Agent: frontend-builder · Model: sonnet · Plan: docs/plans/m6-release.md, round 3 follow-ups

## Owned paths

- apps/desktop/src/

## Acceptance criteria

1. `app/lanHttp.ts`: drop the local range list and use `isLanHost` from `@kilo/db` (K-PLT-083, merged; exported through the sync index), keeping « plain http and not localhost/127.x/::1 » for showing the M6-6 notice. Remove the TODO. `lanHttp.test.ts` still passes, and add cases for 172.31 (shown), 172.32 and 100.64 (hidden).
2. Flake: `src/features/labels/LabelsScreen.test.tsx` › « shows why a label is blocked, links to the prices and never prints it » fails about 1 run in 2 of `pnpm --filter @kilo/desktop test` on 48d1b24. Find the root cause (earlier flakes in this repo came from async timing, scanner callbacks, `Date.now`; see K-PLT-071 in docs/plans/m5-pilot.md) and fix it in the test or the screen, not by raising retries. Run the full desktop suite 5 times in a row: 5/5 green; say so in the report with the cause.
3. `pnpm --filter @kilo/desktop test`, typecheck, eslint, prettier green.

## Working rules

- Setup: `git fetch origin kilo/m6-release && git switch -C $(git branch --show-current) origin/kilo/m6-release`, HEAD must include "Merge K-PLT-084", then `pnpm install --frozen-lockfile`.
- No new dependency. No edit outside the owned paths.
- Commit with `K-PLT-086: <summary>` and trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`, never push.
- Never write files outside your worktree.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash.
