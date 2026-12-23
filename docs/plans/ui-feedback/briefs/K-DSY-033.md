# Task brief: K-DSY-033 DataTable onRow passes the row element

- Module: design-system · Agent: design-system-agent · Model: haiku
- Plan: docs/plans/ui-feedback.md, wave 2 (item 7 support) · Branch: kilo/ui-feedback

## Goal

`DataTable` calls `onRow(row, element)` where `element` is the clicked/activated `HTMLTableRowElement`, so an app can pass it as `origin` to `Dialog` (R-G8) without DOM queries.

## Owned paths

packages/design-system/src/components/DataTable/, docs/design-system/INDEX.md (DataTable row only), the DataTable/Dialog story that uses `document.activeElement.closest('tr')` (switch it to the new argument).

## Acceptance criteria

1. Signature `onRow?: (row: DataTableRow, element: HTMLTableRowElement) => void`, for click and Enter/Space. Backward compatible for one-argument callers.
2. Test asserting the second argument is the `tr`. INDEX.md updated.
3. `pnpm --filter @kilo/design-system test`, `typecheck`, `pnpm lint`, prettier green.

Working rules, commit format and report: see docs/plans/ui-feedback.md. Commit `K-DSY-033: <summary>`.
