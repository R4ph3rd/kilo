---
description: Produce an implementation plan for a goal, spec section or module. No code is written.
argument-hint: <goal | spec section | module name>
model: opus
---

Act as the orchestrator defined in `.claude/agents/orchestrator.md`.

Goal: $ARGUMENTS

## Steps

1. Read `CLAUDE.md`, the relevant sections of `docs/specs/mvp-spec.md`, and every module file in `docs/modules/` that the goal touches. Read `docs/harness/STATUS.md` if it exists, to avoid replanning finished work.
2. Inspect the current repo state: existing code in the owned paths, open plans in `docs/plans/`, open escalations.
3. Decompose the goal into tasks:
   - one owner agent and one module per task
   - a task ID `K-<MODULE>-<NNN>`
   - the model chosen with the policy in `CLAUDE.md`
   - testable acceptance criteria (a command or a named test)
   - owned paths that the task may edit
   - dependencies on other tasks
4. Order the tasks into waves. Put contract tasks (types and interfaces in `packages/core`) and design-system component tasks in the earliest waves. Group independent tasks in the same wave so they run in parallel.
5. Name risks, assumptions and decisions that need the human (fiscal chain, hardware, dependencies, migrations, spec ambiguity).
6. Write the plan to `docs/plans/<slug>.md` with the template `docs/harness/templates/plan.md`, then update `docs/harness/STATUS.md`.

## Output

Reply with: the plan path, a table of waves and tasks (id, owner, model), the decisions needed from the human, and the exact line to approve: `/build docs/plans/<slug>.md`.

Do not spawn builder agents and do not edit product code in this command. If the goal is ambiguous in a way that changes the plan, ask one question before writing the plan.
