# Task brief: K-DSY-015 AuditList (design system)

- Module: design-system. Agent: design-system-agent. Model: sonnet. Plan: docs/plans/m4-dynamic-compliance.md (follow-up of K-PLT-040). Branch: kilo/m4-dynamic-compliance.

## Problem
`AuditCheckRow` renders an `li`, but app code may not write a raw `ul` (rule R-A6), so the Conformité screen puts the rows in a `Stack`: invalid list semantics.

## Owned paths
`packages/design-system/`, `docs/design-system/`.

## Requirements
- Add `AuditList` (a `ul` wrapper with list semantics, spacing from tokens, optional accessible label) that takes `AuditCheckRow` children. Or, if the system already has a list primitive pattern, extend it consistently; justify the choice.
- Story, test (axe or role check: `list` with `listitem` children), README, INDEX entry, RULES unchanged unless needed. Additive only (R-M5).

## Acceptance
`pnpm --filter @kilo/design-system test`, its storybook build if the package has a build check, `pnpm -r typecheck`, `pnpm lint`, `pnpm exec prettier --check .`. Before committing, merge origin/kilo/m4-dynamic-compliance and check `git show --stat`. Do not push.
