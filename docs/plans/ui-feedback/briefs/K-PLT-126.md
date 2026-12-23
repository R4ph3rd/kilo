# Task brief: K-PLT-126 Registre sorting and groups, no tab shift, compact tables app-wide

- Module: platform (desktop screens) · Agent: frontend-builder · Model: sonnet
- Plan: docs/plans/ui-feedback.md, wave 2 (items 6, 11, 12; decisions U4, U5) · Branch: kilo/ui-feedback

## Goal

Registre gets sortable columns and grouped rows, switching its tabs no longer shifts the layout, and every DataTable of the screens listed below follows the compact table rule.

## Read first

1. CLAUDE.md, and the Working rules in docs/plans/ui-feedback.md (setup, tests, commit format)
2. docs/modules/design-system.md, docs/design-system/RULES.md, docs/design-system/INDEX.md (updated by K-DSY-031 and K-DSY-032: read the new DataTable, Tabs, Dialog, TicketPanel, RefundSelector, PriceReviewCard and hover sections)
3. docs/modules/pos.md or docs/modules/platform.md (your module)
4. apps/desktop/src/features/register/RegisterScreen.tsx and RegisterScreen.test.tsx

## Owned paths

- apps/desktop/src/features/register/
- DataTable call sites (column options and layout props only, no other change) in: features/compliance/*, features/labels/PrintHistory.tsx, features/receiving/{DeliveryStart,DeliveryDetail,Workspace}.tsx, features/settings/{TrialDatasetPanel,SettingsScreen}.tsx, features/pricing/{Rules,History}.tsx, features/stock/StockScreen.tsx, features/pos/TicketPrintView.tsx
- apps/desktop/src/i18n/fr.ts (additive)
- apps/desktop/e2e/ specs your change breaks
- docs/modules/platform.md (additive)

Not yours: features/pos/{SaleScreen,ReturnsScreen,ClosingScreen,PricesScreen} (K-POS-035/036), features/management and features/settings/DynamicSettings (K-PLT-127), features/storefront (M8 session), mobile (K-PLT-128).

## Acceptance criteria

1. Item 12 sort: every Registre column is sortable through the DS DataTable `sortable`/`sort`/`onSortChange`. Default order: arrival date (newest first, as today). Click 1 = ascending by that column, click 2 = descending, click 3 = back to default; chevron shows the state (DS). Sorting is on the underlying values (dates, micro-euro amounts, grams), never on formatted strings. Tests for the 3-click cycle on a date, an amount and a text column.
2. Item 12 groups: rows are separated into groups by small spaces according to the active filter/sort (decision U5): by day for a date sort (default), by value for low-cardinality columns (type, product), none otherwise. Test that rows of 19/11 and 18/11 fall in two groups.
3. Item 11: switching Registre tabs does not move anything: TopBar (including the « Magasin d'essai » badge), tab control, filters keep their positions. Playwright check of bounding boxes across tabs (with a trial store loaded or the badge forced). Fix the root cause in your screen if K-DSY-032's shell fix does not cover it; if the cause is in the shell outside your paths, escalate with the evidence.
4. Item 6: in the listed screens no DataTable stretches columns across the page any more (compact default from K-DSY-031). Remove now-useless `fit` flags. Where a screen relied on full width for a long text column, keep compact and let that column wrap at word boundaries only if needed; list each screen you checked in the report.
5. `pnpm --filter @kilo/desktop test`, `typecheck`, `pnpm lint`, prettier, desktop e2e green.

## Escalate if

- DS sort/group API does not fit the register data, any need outside the owned paths.

## Report

docs/harness/templates/agent-report.md with commit hash, i18n keys added, e2e specs changed.
