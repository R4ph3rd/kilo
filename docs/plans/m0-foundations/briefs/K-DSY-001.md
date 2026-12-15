# Task brief: K-DSY-001 Port the Kilo design system to a maintained package with Storybook

- Module: design-system
- Agent: design-system-agent
- Model: sonnet
- Plan: docs/plans/m0-foundations.md, wave 2

## Goal

Turn the design-system hand-off archived in `docs/design-system/source/` (compiled `components/bundle.js` + `bundle.css`, `tokens.json`, `tokens.css`, fonts, per-component README and preview.html, `api/`) into the maintained React + TypeScript package `@kilo/design-system` in `packages/design-system/`, browsable in Storybook. Visual output must be identical to the source: same CSS class names, same tokens, same markup.

## Read first

1. CLAUDE.md
2. docs/modules/design-system.md
3. docs/design-system/source/README.md (principles, content, colour, type rules)
4. docs/design-system/source/components/index.d.ts (the public API to preserve)
5. docs/design-system/source/components/bundle.js from line ~2290 (the component implementations; the earlier part is the vendored qrcode-generator 1.4.4 MIT)

## Owned paths

`packages/design-system/**` (including its package.json, scripts and devDependencies for Storybook), `docs/design-system/RULES.md`, `docs/design-system/INDEX.md`. Do not edit `docs/design-system/source/` (read-only archive).

## Deliverables

- `packages/design-system/src/tokens/`: `tokens.json` and `tokens.css` copied from source (fix the font `url()` paths so they resolve to `../fonts/`), plus a typed `tokens.ts` export of token names.
- `packages/design-system/src/fonts/`: the two woff2 files.
- `packages/design-system/src/styles/kilo.css`: bundle.css, split per component if you like, BUT the global `body{padding:16px...}` rule from the preview harness must not leak into apps: move preview-only rules (body padding, `.kl-row`, `.kl-stack` helpers are fine to keep as utilities) into `.storybook/preview.css`. `src/index.css` imports tokens + fonts + styles; apps do `import '@kilo/design-system/styles.css'` (add an `exports` entry).
- One folder per component `src/components/<Name>/<Name>.tsx` + `<Name>.stories.tsx` + `<Name>.test.tsx`, for all 43 components: Icon, Button, IconButton, SegmentedControl, Chip, TextField, SearchField, Select, QuantityStepper, Toggle, Checkbox, Numpad, Badge, ReasonTag, Banner, Toast, Dialog, EmptyState, SyncStatus, TopBar, SideNav, CategoryTabs, StepIndicator, ProductTile, TicketLine, TicketPanel, ScaleReadout, TarePicker, PaymentPanel, DayClose, ScanField, ReceptionLine, BinCard, DataTable, DlcBadge, LotTrace, StatCard, PriceBreakdown, PriceReviewCard, ShelfLabel, WeighingLabel, RepackLabel, PrintQueueItem, plus the `eur()` formatter and the internal `ean13`, `Barcode`, `QrCode` helpers. Props typed exactly as `index.d.ts` (tighten `any`/untyped `e` to proper React event types; extra optional props such as `className`, `id`, `data-testid` passthrough are allowed and are not breaking).
- Additive, non-breaking API extensions the app will need (document them in INDEX.md): `SideNav` must accept `items` with i18n labels (it already does); `TicketPanel` lines should accept an optional `key`/`id`; `ProductTile` accepts `data-testid`. Do not change token values.
- Vendor qrcode-generator as `src/vendor/qrcode.js` with its MIT header (no new npm dependency).
- `src/index.ts` exports every component, prop type, `eur`, and `IconName`.
- Storybook 8 with `@storybook/react-vite`, addon-essentials, addon-a11y, light and dark theme toolbar switch (sets `data-theme` on the root), fonts loaded offline. Stories derived from each `preview.html` (same example data). A "Foundations" section with Colours, Typography, Spacing/Radius/Size stories generated from `tokens.json`, and an "Introduction" MDX page from the source README.
- Scripts: `storybook` (dev, port 6006), `build-storybook` with output dir overridable by env `STORYBOOK_OUT` (default `storybook-static`), plus `test`, `typecheck`, `build`. Storybook `viteFinal` must allow a base path via env `STORYBOOK_BASE` (e.g. `/storybook/`) so it can be served under a sub-route of the web app.
- Tests (Vitest + Testing Library): every component renders; interactive ones fire callbacks (Button onClick, Chip toggle, SegmentedControl change, Numpad keys incl. French comma and decimals limit, QuantityStepper min/max, PaymentPanel validate disabled while cash missing, Dialog confirm/cancel, ProductTile out-of-stock state, DlcBadge escalation, ean13 checksum on known vectors). Accessibility: IconButton has accessible name, Toggle has role switch.
- `docs/design-system/RULES.md`: the rules from the source README (principles, content, colour roles, type, shape, motion, iconography) as numbered, checkable rules, plus the app rules: import only from `@kilo/design-system`, no hex/rgb/px in app code, no raw button/input/select in app code, layout helpers allowed in app code are only token-based CSS custom properties (`var(--space-*)` etc.).
- `docs/design-system/INDEX.md`: one row per component: import, props, states, usage notes (from each component README), grouped like the manifest (Foundations, Actions, Forms, Feedback, Navigation, Checkout, Receiving, Stock and traceability, Pricing and labels). Also a section "App layout primitives" — if apps need layout containers (Stack, Row, Grid, Page, Panel) using only tokens, ADD them as small components (`Stack`, `Inline`, `Grid`, `Panel`, `PageLayout` with SideNav/TopBar slots) so that app code never needs raw CSS values. Give them stories and tests.

## Acceptance criteria

1. `pnpm --filter @kilo/design-system typecheck` and `test` exit 0.
2. `STORYBOOK_OUT=/tmp/sb pnpm --filter @kilo/design-system build-storybook` exits 0 and `/tmp/sb/index.html` exists.
3. `pnpm lint` at root exits 0.
4. INDEX.md lists every exported component; a test `index.test.ts` asserts the export list matches the INDEX (parse the markdown table) so they never drift.

## Out of scope

App code. Changing token values or visual style.

## Escalate if

A dependency beyond Storybook 8 packages is needed. A source component's behaviour is ambiguous.

## Report

Commit on your branch as `K-DSY-001: design system package and Storybook` (no push). Return the agent-report format.
