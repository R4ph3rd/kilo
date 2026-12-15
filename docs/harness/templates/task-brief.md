# Task brief: <K-MOD-NNN> <short title>

- Module: <receiving | pos | pricing-labels | analytics | design-system | platform>
- Agent: <agent name>
- Model: <haiku | sonnet>
- Plan: docs/plans/<slug>.md, wave <n>
- Branch: kilo/<slug>

## Goal

<One or two sentences. The outcome, written so a fresh agent can act without this conversation.>

## Read first (max 5)

1. CLAUDE.md
2. docs/modules/<module>.md
3. <spec section or file>
4. <contract or fixture the task depends on>
5. <optional>

For any UI task, also read (they do not count toward the five):
- docs/modules/design-system.md
- docs/design-system/RULES.md
- docs/design-system/INDEX.md

## Owned paths (may edit)

- <path>

## Read-only context

- <path>

## Inputs from other tasks

- <task id>: <interface or file this task relies on, with its path>

## Acceptance criteria

1. <criterion> - verify with `<command>` or test `<name>`
2. <criterion> - verify with `<command>`

## Out of scope

- <what to leave alone>

## Escalate if

- <a condition, for example "a component is missing from the design-system index">
- Any change is needed outside the owned paths.
- The spec is ambiguous in a way that changes behavior.

## Report

Return the format in docs/harness/templates/agent-report.md.
