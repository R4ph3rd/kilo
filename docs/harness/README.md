# Kilo agent harness

## Run it

```
cd kilo
claude --agent orchestrator        # main session becomes the orchestrator (Opus)
> /plan receiving: scan to lot flow
> (read docs/plans/<slug>.md, adjust, approve)
> /build docs/plans/<slug>.md
> /test
> /review
```

If your Claude Code version has no `--agent` flag, start `claude --model opus --append-system-prompt-file .claude/agents/orchestrator.md`. The slash commands work the same way.

Subagents cannot spawn subagents. Only the orchestrator delegates, which is why every agent ends with an escalation report.

## Flow

```
/plan  -> plan file + approval request          (orchestrator, no code)
/build -> waves of tasks, commit per task        (builders in parallel, build-agent verifies)
/test  -> full suites, golden vectors, gaps      (build-agent, analysis-agent, owners fix)
/review-> independent verdict, up to 3 rounds    (reviewer, opus)
human  -> reads the packet, merges or rejects
```

## Roles

| Agent | Model | Scope |
| --- | --- | --- |
| orchestrator | opus | plans, briefs, routing, integration, status |
| frontend-builder | sonnet | `apps/desktop/src/` |
| backend-builder | sonnet | `packages/core`, `packages/db`, `apps/server`, `src-tauri` |
| build-agent | haiku or sonnet | configs, CI, packaging, verification runs |
| analysis-agent | sonnet | `analytics/` Python, golden vectors, simulations |
| design-system-agent | sonnet | `packages/design-system`, `docs/design-system` |
| reviewer | opus | read-only review, writes `docs/reviews/` |

## Module context

Agents are spawned per module. A module file in `docs/modules/` gives purpose, owned paths, rules from the spec, interfaces and escalation triggers. Modules: `receiving`, `pos`, `pricing-labels`, `analytics`, `design-system`, `platform`.

The Kilo design system is already built and is mandatory for all UI work. Agents read `docs/design-system/RULES.md` and `INDEX.md` before building. Missing pieces become component requests handled by design-system-agent, never local copies. The reviewer audits every UI diff for compliance.

Cross-module needs go through the orchestrator. The usual order of a feature is: contract (backend), component (design system), screen (frontend), verification (build), review.

## Escalation protocol

An agent stops a task part and escalates when it needs something outside its owned paths, finds a spec gap, or hits a rule conflict. The report lists each item with: what, why, suggested owner, blocking or not. The orchestrator routes it (see the table in `.claude/agents/orchestrator.md`).

## Files

- `templates/task-brief.md`: what the orchestrator gives an agent
- `templates/agent-report.md`: what an agent returns
- `templates/plan.md`: plan structure
- `templates/review.md`: reviewer output
- `STATUS.md`: created and maintained by the orchestrator

## Spec

Export the Claude Doc to `docs/specs/mvp-spec.md` before the first `/plan`. The agents treat it as the source of truth.
