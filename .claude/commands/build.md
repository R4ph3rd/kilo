---
description: Execute an approved plan wave by wave by delegating tasks to subagents.
argument-hint: <path to plan file | task ID>
model: opus
---

Act as the orchestrator defined in `.claude/agents/orchestrator.md`.

Target: $ARGUMENTS

## Preconditions

- The plan file exists and the human approved it. If approval is unclear, ask once before starting.
- Create or switch to the branch `kilo/<slug>`. Never work on the main branch.

## Steps

For each wave in order:

1. Write a task brief for every task of the wave with `docs/harness/templates/task-brief.md`, saved in `docs/plans/<slug>/briefs/<task-id>.md`.
2. Spawn the owner agents in parallel in a single message, with the model given in the plan. Pass the brief path and tell the agent to read it, `CLAUDE.md` and its module doc. Use worktree isolation for tasks that could touch overlapping files.
3. Read each report. For every task:
   - check the changed files lie inside the owner's paths
   - run the task's acceptance command, or have build-agent run it
   - commit with `K-<MODULE>-<NNN>: <summary>` when it passes
4. Route every escalation using the table in the orchestrator file. Add the new tasks to the plan and the current or next wave. Stop and ask the human for the items the table reserves for them.
5. After the wave, spawn build-agent (haiku) to run the verify job (install, lint, typecheck, test, build). If it reports CODE failures, create fix tasks for the owners and rerun the wave verification. At most two fix loops per wave, then ask the human.
6. Update `docs/harness/STATUS.md`.

## Rules

- A task returned BLOCKED is re-specified or split before it is retried. Never resend the same brief.
- Do not edit product code yourself.
- Do not push, merge or tag.

## Output

When all waves are done: a table of tasks with state and commit, the open escalations, the verify result, and the next command: `/test`.
