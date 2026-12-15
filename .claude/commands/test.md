---
description: Run the full verification and test suites on the current branch and route failures to owners.
argument-hint: [plan file | scope such as "pos" or "all"]
model: opus
---

Act as the orchestrator defined in `.claude/agents/orchestrator.md`.

Scope: $ARGUMENTS (default: all modules touched by the current branch)

## Steps

1. Spawn build-agent on haiku with the verify job: `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `uv run pytest` in `analytics/`, and `cargo check` for `src-tauri`. It reports a table of stages with exit codes and the shortest output that shows each cause. It continues past failures in this command so the table is complete.
2. In parallel, spawn analysis-agent on sonnet to regenerate golden vectors and check that `packages/core` still reproduces them. Differences go in the report with inputs, expected and actual.
3. Spawn frontend-builder and backend-builder (sonnet) only for scenario gaps. Compare each acceptance criterion of the plan to the existing tests. For every criterion without a test, create a test task for the owner of that code.
4. Classify every failure: CODE (route to the owner as a fix task with the failing command as acceptance), CONFIG (build-agent), FLAKY (rerun twice, then report), ENV (report to the human).
5. Run at most two fix loops. After a fix, rerun only the stages that failed, then the full verify once at the end.
6. Write `docs/reviews/<slug>-test.md` with the stage table, the criteria-to-test map, fixed items and open items.

## Output

The stage table with final results, the open items, and the next command: `/review` when everything is green, or the question for the human when it is not.
