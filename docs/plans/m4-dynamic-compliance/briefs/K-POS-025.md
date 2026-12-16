# Task brief: K-POS-025 « Caisse dynamique » settings (UI)

- Module: pos. Agent: frontend-builder. Model: sonnet. Plan: docs/plans/m4-dynamic-compliance.md, wave 3. Branch: kilo/m4-dynamic-compliance.

## Read first
CLAUDE.md, the plan (K-POS-025 row, decision 6: editable in the software), `packages/core/src/pos/score.ts` (`DynamicParams`, `DEFAULT_DYNAMIC_PARAMS`, `validateDynamicParams`), K-POS-022 db contracts (`saveDynamicParams` with `error.data.problems`, `saveLowStockThreshold`, `dynamicParamsOf`, `recomputeGrid`), `apps/desktop/src/features/settings/`, the product editing screen (Stock or Réception product form), docs/design-system/INDEX.md (settings form recipe from K-DSY-014).

## Owned paths
`apps/desktop/src/` (features/settings and the product form). K-POS-023 and K-PRC-016 run in parallel elsewhere in the desktop.

## Requirements
- Réglages → « Caisse dynamique » section (manager only): weights (ventes, arrivages, à écouler) as percentages, zone size (12 to 18), clearance thresholds in days (frais, sec), low-stock cover in days, arrival window in hours. Inline validation from `validateDynamicParams`; a warning (not a refusal) when the weights do not add up to 100 % or are all zero. « Rétablir les valeurs par défaut » restores `DEFAULT_DYNAMIC_PARAMS` (with confirmation). Saving calls `saveDynamicParams` and then `recomputeGrid('opening')` so the change shows at the next idle moment.
- Product form: an optional « Seuil de stock bas » field (grams for kg products, units otherwise) calling `saveLowStockThreshold`; empty clears it.
- Non-managers do not see the section.

## Acceptance
`pnpm --filter @kilo/desktop test` with tests: save valid params, refusal shows the problems, the weights warning, reset to defaults, threshold saved and cleared, cashier cannot see the section. Plus `pnpm -r typecheck`, `pnpm lint`, `pnpm exec prettier --check .`. i18n keys in one contiguous block of your own. Design-system components only (read docs/modules/design-system.md, docs/design-system/RULES.md, INDEX.md). Before committing, merge origin/kilo/m4-dynamic-compliance and check `git show --stat` lists only your files. Do not push.

## Report
docs/harness/templates/agent-report.md with components used.
