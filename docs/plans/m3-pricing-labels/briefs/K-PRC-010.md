# Task brief: K-PRC-010 Lost confirmations in Prix à valider and the print queue

- Module: pricing-labels. Agent: frontend-builder. Model: sonnet. Plan: docs/plans/m3-pricing-labels.md, wave 4. Branch: kilo/m3-pricing-labels.

## Goal
Two confirmations found missing by the M3 e2e (K-PRC-007).

## Requirements
1. `apps/desktop/src/features/pricing/ReviewQueue.tsx`: when the last pending proposal is accepted (or adjusted or ignored), the component returns its EmptyState early and the "Prix de … validé" toast never shows. Render the toast in both branches.
2. `apps/desktop/src/features/labels/` (PrintQueue, LabelsScreen): the "étiquette(s) envoyée(s)" confirmation is lost after printing because `LabelsScreen` swaps to `LabelSheet` during the print and unmounts the queue's state. Keep the confirmation across the print (lift the state to `LabelsScreen`, or keep the queue mounted and hide it), without changing what is printed.
- Component tests for both. Do not edit `apps/desktop/e2e/` except, if useful, to replace the e2e's workaround assertions in `m3-acceptance.spec.ts` with the toast and banner (keep the existing ones).

## Owned paths
`apps/desktop/src/`, `apps/desktop/e2e/m3-acceptance.spec.ts`.

## Acceptance
`pnpm --filter @kilo/desktop test`, `pnpm -r typecheck`, `pnpm lint`, `pnpm exec prettier --check .`, `pnpm e2e --trace off` green. Before running e2e, make sure no other preview server holds port 4173 (`ps -eo pid,args | grep "vite.js preview"`); stop only one you started. Before committing, merge origin/kilo/m3-pricing-labels and check `git show --stat`.

## Report
docs/harness/templates/agent-report.md.
