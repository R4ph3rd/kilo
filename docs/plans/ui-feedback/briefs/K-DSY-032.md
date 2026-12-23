# Task brief: K-DSY-032 Hover states, Tabs, expanding Dialog, full-height ticket, stable layout, cards

- Module: design-system · Agent: design-system-agent · Model: sonnet
- Plan: docs/plans/ui-feedback.md, wave 1 (items 2, 3, 4, 5, 7, 9, 11) · Branch: kilo/ui-feedback

## Goal

Give the design system what the till screens need for the human's feedback: hover states on every interactive component (documented), a tabs component with panels, a Dialog that can grow out of the element that opened it, a TicketPanel that fills the full height with totals and payment pinned at the bottom, a layout that never shifts when content height changes, equal-height price cards with truncated names, and a refund selector with one button per refund method.

## Read first

1. CLAUDE.md, and the Working rules in docs/plans/ui-feedback.md
2. docs/modules/design-system.md, docs/design-system/RULES.md, docs/design-system/INDEX.md
3. packages/design-system/src/components/{TicketPanel,Dialog,SegmentedControl,CategoryTabs,PriceReviewCard,RefundSelector,PageLayout,TopBar}/
4. apps/desktop/src/features/pos/SaleScreen.tsx and apps/desktop/src/app/aside.tsx (read-only: how the ticket is placed in the shell aside)

## Owned paths

- packages/design-system/ (all components except DataTable, styles, tokens, stories, tests)
- docs/design-system/ (RULES.md, INDEX.md, component docs)

K-DSY-031 edits DataTable and Button (adds `size="sm"` and an outlined danger look) in parallel: do not edit those two components. INDEX.md and RULES.md edits stay additive.

## Acceptance criteria

1. Item 5, hover everywhere: every interactive component except DataTable/Button-variants-being-added (Button existing variants yes) has a hover state from tokens: Button (each variant), IconButton, Chip, ProductTile, CategoryTabs, SegmentedControl, Toggle, Checkbox, Select, TextField/SearchField border, SideNav items, HeldTicketList items, PriceReviewCard if clickable, PrintQueueItem, BinCard if clickable, Dialog close, RefundSelector rows, TicketLine. Only under `@media (hover: hover)` so touch screens never keep a stuck hover; pointer cursor on clickable things; no hover on disabled. Reduced motion removes transitions. Add tokens if needed (e.g. `--hover-tint`, `--surface-hover`) in both themes with contrast kept (R-D7). Document as a new rule R-G7 in RULES.md (what hover looks like per family, `hover: hover` media, never the only cue) and a « États » line per component doc. A test or story per family is enough (CSS hover is not unit-testable: add a Storybook story « Survol » with `pseudo` classes or a forced `.is-hover` class used only in stories).
2. Item 2, Tabs: an accessible `Tabs` component (`role="tablist"`/`tab`/`tabpanel`, arrow-key navigation, `aria-controls`, controlled `value`/`onChange`, optional icon and count per tab), with the sliding active pill of R-G1b. Panels keep their DOM mounted or not via a prop (`keepMounted`) so switching tabs does not lose scroll/search state. Update R-F4 (till layout: tabs « Zone dynamique », « Épinglés », « Catalogue » in the centre instead of stacked headed sections). Tests for keyboard nav and aria. Story.
3. Item 7, expanding Dialog: `Dialog` gains an optional `origin` (a DOMRect or element ref): it opens by animating from the origin rectangle to its final box (FLIP with transform/opacity, ~200–250 ms, token durations) and closes back to it if the origin is still in the DOM; no origin = current animation. Reduced motion = no transform animation. Test that it renders and that origin does not break focus trap/close. Story with a table row opening it.
4. Item 7, RefundSelector: the method SegmentedControl and the single « Rembourser » button are replaced by one action per method passed by the caller (e.g. `actions: {method, label}[]` or `onRefund(method)` with labels « Rembourser en espèces 12,40 € », « Rembourser par carte 12,40 € », amount per R-C2); the restock checkbox defaults to checked (`defaultRestock` true or controlled). Every row is a grid with fixed columns so product, quantity stepper, amount and controls line up vertically, footer actions aligned to the amount column. Update tests and stories.
5. Item 3, TicketPanel: the panel fills the full height of its container (the shell aside), the lines area scrolls, and the totals + action footer (hold, discount, pay) stay pinned at the bottom of the viewport. If the shell aside does not give a full height, add what is needed in PageLayout/the aside slot component (in packages/design-system) and tell the orchestrator exactly what the app must do in your report.
6. Items 4 and 11, no layout shift: switching content of different heights (Registre tabs, sale Montant libre ↔ Catalogue) must not move the page or the TopBar badges. Fix in the shell layer you own (e.g. `scrollbar-gutter: stable` on the scrolling main region of PageLayout, fixed TopBar height, badges not depending on content width, SegmentedControl width stable). Verify with a Playwright or vitest+jsdom-free check of your choice (a Storybook story « Contenu variable » plus a short note is acceptable), and describe the root cause in the report.
7. Item 9, PriceReviewCard: the product name is one line with ellipsis (full name in `title` attribute and accessible name), the cost badge never wraps under it, and cards in a Grid all have the same height (fixed or stretch rows). Test that a long name keeps the badge on the first line (class/structure check).
8. Item 8 support: a documented two-column form layout pattern (values left, `Numpad` right) using existing primitives (`Grid`/`Inline`) — doc/story only unless a primitive is missing.
9. `pnpm --filter @kilo/design-system test`, `typecheck`, `pnpm lint`, prettier, Storybook build green; `pnpm --filter @kilo/desktop typecheck` still green (if RefundSelector's API change breaks ReturnsScreen typecheck, keep a deprecated compatible prop so the app compiles until K-POS-036 adopts the new one, and say so).

## Out of scope

- App screens (wave 2). DataTable and the new Button size/variant (K-DSY-031).

## Escalate if

- A need outside the owned paths, or a new dependency.

## Report

docs/harness/templates/agent-report.md, with the commit hash, new props/components and what the app must do for items 3, 4 and 11.
