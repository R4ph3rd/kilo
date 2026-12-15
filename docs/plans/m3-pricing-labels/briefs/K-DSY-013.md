# Task brief: K-DSY-013 Label and scale component follow-ups from K-PRC-006

- Module: design-system. Agent: design-system-agent. Model: sonnet. Plan: docs/plans/m3-pricing-labels.md, wave 3b. Branch: kilo/m3-pricing-labels.

## Goal
Three component gaps found while building the Étiquettes screen. The first is a correctness issue: the printed barcode must be exactly the code the till parses.

## Read first
1. CLAUDE.md, docs/modules/design-system.md, docs/design-system/RULES.md (R-M5 breaking changes), INDEX.md
2. packages/core/src/labels/ (`encodeEmbeddedEan13`, `LabelDocument.ean13`, layout `2IIIIIPPPPPPC`, and the weight layout)
3. packages/design-system/src/components/WeighingLabel, PrintQueueItem, ScaleReadout

## Owned paths
`packages/design-system/`, `docs/design-system/`.

## Requirements
1. **WeighingLabel:** add an optional `ean13?: string` prop. When given (13 digits, valid check digit), render exactly that code and do not build one; no upper price limit applies. Keep the current behaviour when absent (non-breaking). Story and test with a 6-digit-price code from core and a price above 999,99 EUR.
2. **PrintQueueItem:** the copies stepper is editable but has no callback. Add `copiesReadOnly?: boolean` (shows the count, no stepper) and a controlled `copies` + `onCopiesChange`. Default stays as today unless you judge the uncontrolled stepper a bug; say so in the report.
3. **ScaleReadout:** make the action label configurable (`actionLabel?: string`) and allow no action (`onAction` absent hides the button). Default stays « Ajouter au ticket ».
- Update INDEX.md and the component READMEs. Tokens only; touch targets 48 px.

## Acceptance
`pnpm --filter @kilo/design-system test`, `pnpm -r typecheck`, `pnpm lint`, `pnpm exec prettier --check .`, desktop tests still pass (`pnpm --filter @kilo/desktop test`). Before committing, merge origin/kilo/m3-pricing-labels and check `git show --stat`.

## Report
docs/harness/templates/agent-report.md with the new props per component.
