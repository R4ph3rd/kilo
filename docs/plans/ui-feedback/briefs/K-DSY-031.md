# Task brief: K-DSY-031 DataTable: compact columns, sorting, groups, hover, reorderable editable rows

- Module: design-system · Agent: design-system-agent · Model: sonnet
- Plan: docs/plans/ui-feedback.md, wave 1 (items 5 for tables, 6, 12, 14; decisions U4, U5) · Branch: kilo/ui-feedback

## Goal

Make `DataTable` the table the human asked for: compact by default, sortable, grouped, with hover feedback, and able to host a reorderable, inline-editable list. Document it in the design system so every screen follows it.

## Read first

1. CLAUDE.md, and the Working rules in docs/plans/ui-feedback.md
2. docs/modules/design-system.md, docs/design-system/RULES.md, docs/design-system/INDEX.md
3. packages/design-system/src/components/DataTable/ (component, test, stories, README if any)
4. packages/design-system/src/components/Button/ (sizes and variants)

## Owned paths

- packages/design-system/ (DataTable, Button, new components if needed, styles, tokens, stories, tests)
- docs/design-system/ (RULES.md, INDEX.md, component docs)

K-DSY-032 runs in parallel on other components (hover of non-table components, Tabs, Dialog, TicketPanel, PriceReviewCard, RefundSelector, PageLayout). Do not edit those; INDEX.md and RULES.md edits stay additive (new lines/sections).

## Acceptance criteria

1. Item 6, compact by default: columns take their content width (values never truncated or wrapped mid-value, headers included) plus a fixed gap between columns (token), and the table hugs the left. No column stretches to fill the page. `layout="fill"` opts back into full width. Existing `fit` keeps working (now a no-op under compact, documented). Story « Compact (défaut) » and « Fill ».
2. Item 12, sorting: column option `sortable` (+ optional `sortValue` accessor or row sort keys), controlled props `sort={{key, dir: 'asc'|'desc'} | null}` and `onSortChange`. Clicking a sortable header cycles asc → desc → none (back to the caller's default). The header is a real button inside the `th` (keyboard, focus ring), `aria-sort` set on the `th`, a small chevron icon shows the state (up, down, a neutral muted double-chevron or none for unsorted). Test the 3-click cycle and aria-sort.
3. Item 12, groups: a row may carry a group key (e.g. prop `groupBy?: (row) => string` or a `group` field); consecutive rows with the same key are tight, and a small vertical space (token, e.g. `space-3`) separates groups. Optional group caption is not required. Screen readers: groups do not break the table semantics (use spacer rows with `aria-hidden` or a `tbody` per group). Test.
4. Item 5, hover: clickable rows (`onRow`) show a hover state (surface tint per tokens, pointer cursor) and the pressed state; sortable headers show hover. Non-clickable rows show no hover. Reduced motion removes transitions.
5. Item 14, reorderable + inline edit:
   - `reorderable` + `onReorder(fromIndex, toIndex)`: each row starts with a drag handle (Lucide `grip-vertical`, through `Icon`, ≥ 48 px target, `aria-label` given by the caller e.g. `handleLabel(row)`). Pointer drag (Pointer Events, no dependency) moves the row with a visible drop indicator; keyboard path on the handle: Space/Enter to grab, ArrowUp/ArrowDown to move, Space/Enter to drop, Escape to cancel, with an `aria-live` announcement text supplied by the caller (strings come translated). Tests for keyboard reorder and onReorder calls.
   - Cells already accept ReactNode, so inline editing is done by the caller rendering `TextField`/`Select` in cells; make sure compact columns size well with inputs (an `editing` row prop or a `minWidth` per column token, your choice) and that row click does not fire from inputs (already handled by NESTED).
   - Row actions: `Button` gains `size="sm"` (still ≥ 48 px touch target via padding/hit area if needed by R-P1 — document how) and an outlined danger look (`variant="danger-outline"` or a `tone`/`outline` prop; name it in INDEX) for « Supprimer » in stroke, not fill.
6. Docs: RULES.md gets a numbered table rule (e.g. R-F5 « Tables are compact: content-width columns stacked left… sortable headers with chevron… groups separated by space… ») and a hover rule entry for tables (K-DSY-032 writes the general hover rule R-G7; reference it, do not write it). INDEX.md and the DataTable docs list every new prop. Stories for sort, groups, reorder, inline edit.
7. `pnpm --filter @kilo/design-system test`, `typecheck`, `pnpm lint`, prettier, Storybook build (`pnpm --filter @kilo/design-system build-storybook` if present) green. Existing consumers in apps/desktop still typecheck (`pnpm --filter @kilo/desktop typecheck`).

## Out of scope

- App screens (wave 2 tasks adopt these props).

## Escalate if

- Compact-by-default breaks an existing desktop test you cannot fix inside packages/design-system (report the failing test; wave 2 fixes the screen).
- Any need outside the owned paths, or a new dependency.

## Report

docs/harness/templates/agent-report.md, with the commit hash and the new public props.
