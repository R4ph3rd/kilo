# Task brief: K-DSY-014 Component follow-ups for M4

- Module: design-system. Agent: design-system-agent. Model: sonnet. Plan: docs/plans/m4-dynamic-compliance.md, wave 1. Branch: kilo/m4-dynamic-compliance.

## Read first
CLAUDE.md, docs/modules/design-system.md, docs/design-system/RULES.md (R-M5), INDEX.md, the components below.

## Owned paths
`packages/design-system/`, `docs/design-system/`.

## Requirements (all non-breaking)
1. `PriceReviewCard`: `oldPrice` optional; when absent show `labels.none` (default « aucun »).
2. `RefundSelector`: lines take an optional `marker` (same look and semantics as `TicketLine.marker`, e.g. « contrôle de stock »).
3. `WeighingLabel`: `itemCode` optional when `ean13` is given (typed so one of the two is required).
4. An audit check row for the Conformité screen (name, status ok, warning or fail, detail, optional action), unless an indexed component already covers it; say which you used or added.
5. A parameter editor need: check that `TextField`, `Select`, `Toggle` and `Panel` cover a settings form with numeric inputs and inline validation; add nothing if they do.
- Stories and tests for each change; INDEX.md updated.

## Acceptance
`pnpm --filter @kilo/design-system test`, `pnpm --filter @kilo/desktop test` still green, `pnpm -r typecheck`, `pnpm lint`, `pnpm exec prettier --check .`. Before committing, merge origin/kilo/m4-dynamic-compliance and check `git show --stat` lists only your files. Do not push.

## Report
docs/harness/templates/agent-report.md with the new props per component.
