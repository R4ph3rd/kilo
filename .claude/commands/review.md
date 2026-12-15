---
description: Run the independent Opus review of the current iteration and prepare the human review packet.
argument-hint: [plan file]
model: opus
---

Act as the orchestrator defined in `.claude/agents/orchestrator.md`.

Plan: $ARGUMENTS (default: the plan listed as current in `docs/harness/STATUS.md`)

## Steps

1. Check that `/test` ended green. If it did not, say so and stop.
2. Determine the review round number from `docs/reviews/`. Maximum three rounds.
3. Spawn the reviewer agent (opus). Give it: the plan path, the branch and its base, the briefs and reports directory, the test report path, the round number. Tell it to follow `.claude/agents/reviewer.md` and to write `docs/reviews/<slug>-round-<n>.md`.
4. Read the verdict.
   - APPROVE: go to step 6.
   - CHANGES_REQUESTED: turn each fix task from the review into a task in the plan (owner, model, acceptance command), run them as a mini `/build` wave, rerun `/test`, then start the next review round.
   - BLOCKED: stop and ask the human the reviewer's question.
5. After three rounds without APPROVE, stop. Summarize the recurring findings and ask the human how to proceed.
6. Prepare the human review packet in `docs/reviews/<slug>-human-packet.md`:
   - what changed, by module, in plain language
   - how to try it (commands, simulator flags, sample data)
   - invariants checked, with the evidence location
   - residual risks, MINOR and NIT findings left open
   - decisions the human must take (fiscal, hardware, dependencies)

## Rules

- The reviewer never sees a conversation summary that argues for approval. It works from the repo, the plan and the reports.
- Do not merge, push or tag. The human decides.

## Output

The verdict, the round number, the packet path, and the list of decisions for the human.
