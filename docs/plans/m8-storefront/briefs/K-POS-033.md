# Task brief: K-POS-033 Till feedback (items 1-5, 7-12): wire the new design-system pieces

- Module: pos (desktop) · Agent: frontend-builder · Model: sonnet · Wave 4 · Depends on K-DSY-028, K-DSY-029, K-POS-034 (all merged on `kilo/m8-wave4`)

## Owned paths

apps/desktop/src/, apps/desktop/e2e/, docs/modules/pos.md.

## Base

Work from `origin/kilo/m8-wave4`, not kilo/m8-storefront. It contains the design-system changes, which break the desktop typecheck in SaleScreen.tsx until you adapt it. Read the INDEX.md rows of TicketLine, TicketPanel, ProductTile, PageLayout, Dialog, TarePicker, ScaleReadout, BinCard, DataTable, SegmentedControl, and RULES R-G1b and R-G6.

## Human feedback, items

1. Ticket lines show **only the product name**. No « 3,000 kg × 12,00 €/kg » detail, no « Tare · Net · Origine » line on the ticket. Pass `compact` on the panel lines. Quantity pill and total stay.
2. Ticket line selection is gone:
   - Remove the `selectedLine` state, `selectedLineId`/`onSelectLine`, the per-line `actions` node, the « Annuler la ligne » button and the trash button.
   - Pass `onRemove={(index) => cancel line}` (swipe « Supprimer ») and `onDiscountLine={(index) => open the line discount dialog}` (swipe « Remise »). Pass `lineLabels` from i18n.
   - Update `SaleScreen.test.tsx` and the e2e helpers and specs that used « Annuler la ligne » or `pos.line.cancel` (`e2e/register.ts`, `m2-acceptance.spec.ts`, others found by grep). Drive the swipe through the keyboard path: focus the line group, ArrowLeft, click « Supprimer : {name} ». Also add one mouse-drag e2e.
3. Order and ticket detail windows (Registre and anywhere a detail dialog is opened): use `Dialog` with `onCancel`. Scroll inside, Escape, scrim click and the top-right cross are built in. Check that every existing `Dialog` usage still behaves: danger confirms do not close on scrim by default. Fix tests that count buttons.
4. The « Nouveau produit » button (catalogue/stock list with filter chips): `variant="primary"`, aligned to the **right end** of that row, clearly separated from the filters.
5. Bins section (`features/stock/StockScreen.tsx`, around line 349): replace the `<Panel title={b.code}>` used for unfilled bins with `<BinCard code={…} empty onRefill={…} labels={{…, empty: t('stock.bins.emptyBin')}} />`, keeping `Grid min="size-ticket-w"`.
7. Manual price entry (`features/pos/PricesScreen.tsx`):
   - Columns: `{ key:'name', fit:true }` then price, with no `num: true`.
   - Render the price cell as plain text (`eur(...)` or the « none » text), not a ghost `Button`.
   - `onRow` → `startEdit(id, price)` with an `aria-label` from `pos.prices.edit`. Remove `e.stopPropagation()`.
   - Put the `ActionFeedback` beside the value in an `Inline`. The price is then left-aligned after the name, vertically centred, and hovering anywhere on the row highlights it.
8. Tabs: no change needed: the sliding pill comes with `SegmentedControl`/`CategoryTabs`. Check that every tab-like control in the app uses them. A hand-rolled one is replaced.
9. Abandoned ticket banner « Un ticket ouvert a été interrompu et enregistré comme abandonné. »:
   - Replace « Compris » with **« Récupérer le ticket »**: `kilo.recoverAbandonedTicket(ticketId, drafts)`. The ticket reopens as the open ticket. Lines in `priceChangedProductIds` get a marker « Prix modifié depuis ».
   - Add **« Ignorer »**, which dismisses in the UI only.
   - Use `queries.recoverableAbandonedTicket()` to show it.
   - Errors (`open_ticket_conflict`, `already_recovered`, `not_recoverable`) show as French banners.
   - Add a Décision provisoire hint (recovery keeps the old price snapshots; NF525 treatment to confirm, M8-15).
10. Weighing (`features/pos/WeighPanel.tsx`):
   - Remove the separate « Saisir le poids » button row. Pass `onManualEntry` (only where manual entry was allowed before) and `manualEntryLabel` to `ScaleReadout`.
   - Pass `bags={{ kraftGrams, plasticGrams }}` from `queries.bagTares()` and `labels` to `TarePicker`. Ids `TARE_BAG_KRAFT`/`TARE_BAG_PLASTIC` map to the bag grams as `tareGrams`: these ids are not container ids.
   - Move the typed tare into `typedTare`. Put `ScaleReadout`, `TarePicker` and the Banner in one `Stack` with no width wrapper.
   - In **Gestion** (store rules section), add « Sac kraft » and « Sac plastique » tare inputs in grams: `kilo.saveBagTares`, manager only, 0..200, `ActionFeedback` on save, Décision provisoire hint about the default values (M8-16).
11. Catalogue pin edit:
   - Icon `pin-edit` instead of the gear.
   - **Bug:** after turning pin-edit mode on then off, tapping a tile still does not add to the ticket. Fix the state, and add a test: on, off, tap → line added.
   - Do not pass `selected` for the tapped or weighed product. The tile flash is built in. `selected` is only for pin-edit mode.
12. The ticket never exceeds the screen: the till uses `PageLayout` with `aside`, so total and CTAs stay visible and the lines scroll. Check at 1280×800 and 1024×768 with 30 lines, and add an e2e assertion that the Encaisser button is in the viewport with a long ticket.

## Acceptance

- `pnpm --filter @kilo/desktop test`, `typecheck`, e2e on a free port, `pnpm lint` and prettier all green.
- New and updated tests for each item.
- Screenshots of the till (ticket with 30 lines, mid-swipe, open swipe), weighing with bags, prices list hover, bins section, detail dialog scrolled, and Gestion bag tares, under `apps/desktop/test-results/k-pos-033/`. Look at them and list them.
- i18n keys additive.

## Working rules

- Setup: `git fetch origin kilo/m8-wave4 && git switch -C $(git branch --show-current) origin/kilo/m8-wave4`, HEAD must include "M8: briefs K-POS-033, K-PLT-122", then `pnpm install --frozen-lockfile`.
- Read CLAUDE.md, docs/plans/m8-storefront.md (goal and decisions D1-D8) and your module doc. UI work: docs/modules/design-system.md, docs/design-system/RULES.md and INDEX.md first; use only indexed components and tokens. A missing component is an escalation, never a local copy.
- Item 17 everywhere you touch: a success confirmation is an `ActionFeedback` next to / under the button that triggered it, disappearing after its duration; blocking errors stay as banners.
- Strings through i18n keys (`apps/desktop/src/i18n/fr.ts`), additive: other tasks add keys in parallel, never rename or delete keys you do not own.
- No new dependency (escalate instead). No edit outside the owned paths.
- Keep `pnpm --filter @kilo/desktop e2e` green (port 4173 may be held by a stale preview from another worktree: then run with a config copy outside the repo on a free port): you may update the e2e specs in `apps/desktop/e2e/` that your change breaks (run with `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`, `--trace off`; never `playwright install`).
- Fiscal and security questions do not block (human rule 2026-12-16): apply a placeholder, list it in the report for docs/plans/post-mvp-checklist.md, and show a « Décision provisoire » hint (`features/Provisional.tsx`) where the UI is affected.
- Commit with `K-POS-033: <summary>` (your own task ID) and trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`, never push. Add files by name, never `git add -A`.
- PostgreSQL for server tests: `bash scripts/dev-postgres.sh` (as root) if `pg_isready -h localhost` fails; `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test`, `KILO_TEST_ADMIN_DATABASE_URL=postgres://kilo_setup_admin:kilo_setup_admin@localhost:5432/postgres`.
- Never write files outside your worktree; do not try to delete files outside it.
- Acceptance for every UI task also includes: `pnpm --filter @kilo/desktop test`, `pnpm --filter @kilo/desktop typecheck`, `pnpm lint` (design-system ESLint rules), prettier on touched files.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash and the list of i18n keys and e2e specs you changed.
