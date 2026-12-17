# Task brief: K-POS-031 Register screen pilot fixes

- Module: pos · Agent: frontend-builder · Model: sonnet · Wave 2 · Items 1, 3, 4, 5, 6, 7, 8 (pins), 17, 19

## Owned paths

- apps/desktop/src/features/pos/ (SaleScreen, WeighPanel, DynamicZone, ticket, discount wiring), apps/desktop/src/features/register/, i18n keys `pos.*`, e2e specs it breaks.

## Input

K-POS-030 (merged): `@kilo/core` `DiscountPreset {id,label,mode:'percent'|'amount',value}` (bps / micro-euros), `presetToDiscount`, `DEFAULT_DISCOUNT_PRESETS`; `SaleDiscount.label?`; db `kilo.queries.discountPresets()`, `kilo.queries.isTrialStore()`; draft line `weightSource?: 'scale'|'manual'`, a manual weight outside a trial store is refused with `manual_weight_refused`. K-DSY-019 components listed below.

## Acceptance criteria

1. Item 1: the « Modifier les produits épinglés » toggle is replaced by an icon button (`settings` icon, accessible label) at the right end of the catalogue title row; it enters/exits pinned edit mode as before. Invariant 7 unchanged.
2. Item 3: in a trial store only (`isTrialStore()`), double-clicking the weight value (and a keyboard-accessible alternative, e.g. Enter on focus) opens an input to type the weight in grams/kg; the line is added with `weightSource: 'manual'` and shows a visible « poids saisi » marker plus a « Décision provisoire » hint. Outside a trial store, double-click does nothing. Scale readings are never modified (invariant 4).
3. Item 4: the catalogue search uses `SearchField fullWidth`; the placeholder « Rechercher un produit » is fully visible at 1280 px and 1024 px widths.
4. Item 5: the unit-count selector next to the search bar is removed (quantities still adjustable on the ticket line).
5. Items 6, 7: ticket lines pass `quantity` to `TicketLine` so it stands out; line count reads « 1 ligne » / « N lignes ».
6. Item 8 (pins): the discount dialog shows the store presets (`discountPresets()`) between the input and the %/amount tab; choosing one applies `presetToDiscount` and the discount carries the preset label on the ticket.
7. Item 19: the catalogue uses the free space on its right: lay out the catalogue/dynamic grid to fill the available width (more columns or wider tiles from tokens) at 1280 px and wider; no hardcoded sizes.
8. Item 17: register success confirmations use `ActionFeedback` near the trigger.
9. Tests cover 1–6 (trial vs non-trial for 2). Screenshots at 1280×800 of the register (before ticket, with a manual-weight line, discount dialog with presets) saved in your worktree under `apps/desktop/test-results/k-pos-031/` (git-ignored) and listed in the report.

## Working rules

- Setup: `git fetch origin kilo/m7-pilot-feedback && git switch -C $(git branch --show-current) origin/kilo/m7-pilot-feedback`, HEAD must include "Merge K-PLT-101", then `pnpm install --frozen-lockfile`.
- Read CLAUDE.md, docs/plans/m7-pilot-feedback.md (the human feedback items are numbered there) and your module doc. UI work: docs/modules/design-system.md, docs/design-system/RULES.md and INDEX.md first; use only indexed components and tokens (new in K-DSY-019: `ActionFeedback {message, tone, duration=2500, triggerKey, onDismiss, overlay}`, exported `QrCode {value,size,label}`, `SearchField fullWidth`, `TicketLine quantity?: string`, TicketPanel « 1 ligne », `DiscountDialog presets?: {id,label,mode,value:string}[]` with `onConfirm(preset?)`, icons `trend-down` and `settings`). A missing component is an escalation, never a local copy.
- Item 17 everywhere you touch: a success confirmation is an `ActionFeedback` next to / under the button that triggered it, disappearing after its duration; blocking errors stay as banners.
- Strings through i18n keys (`apps/desktop/src/i18n/fr.ts`), additive: other tasks add keys in parallel, never rename or delete keys you do not own.
- No new dependency (escalate instead). No edit outside the owned paths.
- Keep `pnpm --filter @kilo/desktop e2e` green: you may update the e2e specs in `apps/desktop/e2e/` that your change breaks (run with `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`, `--trace off`; never `playwright install`).
- Fiscal and security questions do not block (human rule 2026-12-16): apply a placeholder, list it in the report for docs/plans/post-mvp-checklist.md, and show a « Décision provisoire » hint (`features/Provisional.tsx`) where the UI is affected.
- Commit with `K-POS-031: <summary>` (your own task ID) and trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`, never push. Add files by name, never `git add -A`.
- PostgreSQL for server tests: `bash scripts/dev-postgres.sh` (as root) if `pg_isready -h localhost` fails; `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test`, `KILO_TEST_ADMIN_DATABASE_URL=postgres://kilo_setup_admin:kilo_setup_admin@localhost:5432/postgres`.
- Never write files outside your worktree; do not try to delete files outside it.
- Acceptance for every UI task also includes: `pnpm --filter @kilo/desktop test`, `pnpm --filter @kilo/desktop typecheck`, `pnpm lint` (design-system ESLint rules), prettier on touched files.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash and the list of i18n keys and e2e specs you changed.
