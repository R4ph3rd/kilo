# Review: ui-feedback, round 1

- Reviewer: reviewer (opus)
- Branch: kilo/ui-feedback against 6380570 (origin/kilo/m8-wave4 at cut time)
- Commit reviewed: cead7bb
- Date: 2026-12-23

## Verdict

CHANGES_REQUESTED

The build is green and I reproduced it: lint, typecheck, unit, server with PostgreSQL, build, pytest, and 37 e2e passed. Most of the 15 items are delivered. Five MAJOR findings remain:

- F1: a photo taken on the phone can no longer be removed from the public storefront.
- F2: the Clôture Z screen is a local copy of the indexed `DayClose`.
- F3: errors in Retours show behind the modal dialog.
- F4: the Registre scrolls sideways at 1280 px.
- F5: the pin-edit mode stays on but out of sight after a tab switch, so a tap at the till pins the product instead of selling it.

## Verification run by the reviewer

| Command | Result | Notes |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | pass | |
| `pnpm lint` | pass | |
| `pnpm typecheck` | pass | |
| `pnpm test` (with `KILO_TEST_DATABASE_URL`) | pass | core 726, design-system 642, server-launcher 22, db 512 + 1 skip (pre-existing `synthetic.test.ts` skip), server 448 + 11 skip, store 32, desktop 545 |
| `pnpm --filter @kilo/server test` with `KILO_TEST_DATABASE_URL` and `KILO_TEST_ADMIN_DATABASE_URL` | pass | 459/459, 0 skip. The 0-skip figure in the /test report needs the admin URL too; the report does not say so |
| `pnpm build` | pass | chunk-size warning only |
| `cd analytics && uv run pytest` | pass | 180 passed |
| Desktop e2e, full suite (`VITE_KILO_SIM=1`, port 4517, config copy outside the repo, `reuseExistingServer: false`, `--trace off`) | pass | 37 passed, 1 skipped (m5 C, env skip) |
| `cargo check` | not run | no Rust changed in this iteration |

## Acceptance criteria (per human item)

| Item | Task(s) | Met | Evidence |
| --- | --- | --- | --- |
| 1 No reason pin on dynamic tiles | K-POS-035, K-DSY-035 | yes | `SaleScreen.tsx` no longer passes `reason`; DynamicZone.test, e2e m4 (a) |
| 2 Sale tabs, default Zone dynamique, kept while a ticket is open (U3) | K-DSY-032, K-POS-035 | partly | Tabs component accessible (Tabs.test); SaleScreen tests pass. See F5: the pin-edit mode is not reachable from two of the three tabs |
| 3 Full-height ticket, footer at the bottom | K-DSY-032/035, K-POS-035/037 | yes | e2e pos-layout at 1280x800 and 1920x1080 with 0, 3 and 30 lines (reproduced) |
| 4 No layout shift Montant libre / Catalogue | K-DSY-032, K-POS-035 | yes | e2e pos-layout bounding boxes (reproduced); root cause handled by `scrollbar-gutter` (R-F6) |
| 5 Hover everywhere, documented | K-DSY-031/032 | partly | R-G7 and Foundations/Survol exist. See F7: the new table and button hovers are not scoped to `hover: hover` |
| 6 Compact tables | K-DSY-031, K-PLT-126, K-POS-036 | partly | Compact default is in place. See F4: the Registre overflows at 1280 px, and K-PLT-126 AC4 (wrap a long text column when needed) is not met |
| 7 Retours dialog from the row, aligned columns, two refund buttons, restock checked | K-DSY-032/033, K-POS-036 | partly | PosScreens.test (both methods, restock default, close returns to the list); e2e m2 refunds go through the dialog. See F3 for errors hidden behind the dialog |
| 8 Clôture Z in two columns | K-POS-036 | behaviour yes, implementation no | Screenshot at 1280x800 shows tables on the left and the Numpad on the right. See F2: built as a local copy of `DayClose` |
| 9 Prix cards: truncated name, equal height | K-DSY-032 | yes | PriceReviewCard.test (title, structure) |
| 10 Reconditionner form | K-PLT-127/130 | yes | `Stack maxWidth="size-form-w"` + `Grid min="size-field-w"` (R-F7) |
| 11 Registre tabs do not shift | K-PLT-126 | yes | e2e register-tabs with trial badge (reproduced) |
| 12 Registre sort cycle, chevron, groups | K-DSY-031, K-PLT-126 | yes | RegisterScreen.test (sortRegisterRows on underlying values, registerGroupKey on the Paris day via `frDate`), DataTable.test (3-click cycle, aria-sort, `aria-hidden` gap rows) |
| 13 Caisse dynamique descriptions | K-PLT-127/130 | yes, with F8 | Fields use `description`; the two buttons still use `aria-description` |
| 14 Remises table | K-DSY-031, K-PLT-127/130 | yes, with F6 | management.test (keyboard reorder, inline edit, validation, new row, danger-outline) |
| 15 Mobile app = scan for receiving + product photos | K-PLT-128/129/131 | yes, with F1 | mobile.test, e2e mobile (390x844), server storefront.test (mobile 201, register 403, photo_set push), db storefront.test |

## Invariants

| # | Invariant | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Append-only events with hash chain | ok | `product.photo_set` is a new appended event, history kept (db test « latest wins, history is kept »). Remises reorder and delete only change the local list, then save a new presets event as before. Refund and Z events are unchanged (`kilo.refund` call identical, `computeRefund` untouched) |
| 2 | Sale never waits on the network | ok | No network call added to the sale, Retours or Z paths. The mobile photo upload needs the server, keeps the photo in memory and offers a retry (mobile.test) |
| 3 | Frozen price snapshots | not affected | No price or ticket code changed |
| 4 | Scale weight unmodified | not affected | |
| 5 | Rounding up, margin at or above target | not affected | Golden vectors unchanged (pytest green, /test fixture regen byte-identical) |
| 6 | FEFO allocation, bulk bin lot | not affected | |
| 7 | No grid reorder during open ticket | ok | Tabs only switch visibility (`keepMounted`, no reorder). The dynamic list is still the frozen grid. DynamicZone.test « switches tabs … dynamic order is unchanged while a ticket is open ». Pinned zone unchanged |
| 8 | No out-of-stock product in a top slot | ok | Scoring and filtering code untouched; e2e m4 (a) green |
| 9 | Lot and expiry required for packaged goods | ok | The mobile Réception tab embeds the existing `ReceivingScreen`; the camera feeds the same `onScan` handler (`cameraScanBus`) |
| 10 | No deletion path, no customer data | ok | No delete path added. Phone photos are product pictures; orphan images are never deleted (U-2 lists cleanup as open) |

## Findings

### F1 [MAJOR] A phone photo cannot be removed from the storefront and overrides the manager's removal

- Where: `packages/core/src/storefront/source.ts` (`effectiveImageId`, `if (!onlineImage || !online) return photo.value;`), `packages/db/src/kilo/storefront-queries.ts` (`withImage`).
- Reproduction (probe run with vitest against `packages/db` test-util):
  1. Manager: `saveProductOnline({productId:'tom', published:true})`.
  2. Phone (receiver): `setProductPhoto({productId:'tom', imageId:'bad-photo'})`.
  3. Manager opens Boutique en ligne > Produits > Tomates, clicks « Retirer l'image », then « Enregistrer ». The editor sends `saveProductOnline` without `imageId` (`ProductsTab.tsx` `save`).
- Expected: the later manager save, with no image, wins and the product shows no image. That is the stated « latest write wins » rule.
- Actual: `storefront(NOW).products` → `[['tom','bad-photo']]`. The editor reopens with `imageId: 'bad-photo'`. A settings save with no image never wins over a photo, whatever their order in time. A wrong or unsuitable phone photo stays public on the published storefront, and nothing in the app can take it down. The upload route is now open to mobile tokens (U-2), which makes this worse.

### F2 [MAJOR] Clôture Z is a local reimplementation of the indexed `DayClose`

- Where: `apps/desktop/src/features/pos/ClosingScreen.tsx` (new `GAP_DANGER_MICROS`, gap and tone computation, payments, VAT and cash tables, `Numpad` with `clampInput`/`parseCents`, gap banner, close button).
- Reproduction: compare with `packages/design-system/src/components/DayClose/DayClose.tsx`, lines 60 to 175. The same logic is copied line for line: cent-rounded gap, 5,00 € threshold, three-level tone, totals rows, keypad bounding.
- Expected: per CLAUDE.md and the reviewer checklist, no local copies of indexed components. The two-column layout (K-DSY-032 AC8, « doc/story only unless a primitive is missing ») should be a `DayClose` option requested from design-system-agent.
- Actual: no escalation is recorded in any commit or in STATUS. `DayClose`'s `gapDangerAt` and its future fixes no longer reach the till. This screen is close to the fiscal chain (Z display).

### F3 [MAJOR] Retours errors render behind the modal dialog

- Where: `apps/desktop/src/features/pos/ReturnsScreen.tsx`, `{error && <Banner …/>}` is outside the `<Dialog>`. Both `duplicate()` and `confirm()` set `error` while the dialog stays open.
- Reproduction (probe, vitest + `renderPos`): sell 2 lentilles, then `rig.printer.print = async () => 'unavailable'`. Open ticket 1 in Retours and press « Réimprimer ». Result: `ERROR INSIDE DIALOG: false | dialog still open: true`.
- Expected: « Imprimante indisponible » and refund failures (for example `kilo.refund` refusing) are shown inside the dialog, where the cashier is working.
- Actual: the banner sits under the scrim, outside the `aria-modal` dialog. It cannot be reached by assistive technology and is easy to miss on screen. Before this iteration the error showed on the same page as the action.

### F4 [MAJOR] The Registre table scrolls sideways at 1280 px

- Where: `packages/design-system/src/styles/kilo.css` (`.kl-table td{…white-space:nowrap}`, no per-column opt-out), `apps/desktop/src/features/register/RegisterScreen.tsx`.
- Reproduction: Playwright at 1280x800 with the `sales_day` seed, `#/register`. `.kl-table` `scrollWidth 1170 > clientWidth 1096`. Column widths are Réception 124, Fournisseur 127, Bon 77, Produit 278, Lot 192, Date limite 164, Origine 100, Quantité 109. The Quantité column is cut off (screenshot taken).
- Expected: K-PLT-126 AC4 says that where a screen relied on full width for a long text column, the table stays compact and that column wraps at word boundaries when needed. The traceability register is readable without sideways scrolling at the reference 1280 px width, like K-RCV-010 requires for the delivery detail.
- Actual: R-F5 forbids wrapping and `DataTable` has no wrap option, so long product names (« Barquette de fruits (etiquette prix) ») push the table past the page. No screen-by-screen report was delivered. The other tables I measured do not overflow: closing, stock, prices, compliance, management, settings.

### F5 [MAJOR] Pin-edit mode stays active but out of sight after a tab switch; a tap pins instead of selling

- Where: `apps/desktop/src/features/pos/SaleScreen.tsx`. The `pin-edit` IconButton is only inside the Catalogue tab, while `pinEdit` changes `onAdd` for every tile (`if (pinEdit) void pinTile(...) else pick(...)`).
- Reproduction (probe, vitest + `renderPos`, manager):
  1. Open Catalogue and press the pin-edit button.
  2. Switch to Zone dynamique.
  3. Tap the first dynamic tile.
  4. Result: `PINEDIT button visible on dynamic tab: false | ticket lines after tap: 0`, and `pos.pinned` now contains the product.
- Expected: no hidden mode. The toggle is visible wherever it applies, or pin editing ends when the user leaves the Catalogue tab.
- Actual: the manager taps a tile in Zone dynamique or Épinglés, no line is added, and the pinned zone changes silently. Tapping a pinned tile unpins it.

### F6 [MINOR] Remises: the drag handle of the edited row is named « Déplacer la remise [object Object] »

- Where: `apps/desktop/src/features/management/DiscountPresets.tsx`, `handleLabel={(r) => t('management.presets.handle', { name: String(r.label) })}` and the same pattern in `reorderAnnounce`. When a row is in edit mode, `r.label` is a `<TextField>` element.
- Reproduction (probe): open Gestion and click « Modifier » on Anti-gaspi. The handle labels are `["Déplacer la remise [object Object]","Déplacer la remise Offre de la semaine"]`.
- Expected: the preset label (or the draft label) is used.

### F7 [MINOR] New table and button hovers break R-G7 (`hover: hover` only; table rows use `surface-hover`)

- Where: `packages/design-system/src/styles/kilo.css`: `.kl-table__sort:hover`, `.kl-table__handle:hover`, `.kl-table tr.is-clickable:hover>td{background:var(--surface-sunken)}`, `.kl-btn--danger-outline:hover`. None of these is inside `@media (hover: hover)` or reset in the `(hover: none)` block of `interaction.css`.
- Expected (R-G7): hover only under `hover: hover`, so the touch till never keeps a stuck hover. Clickable table rows take `surface-hover`.
- Actual: after a tap on the touch till, a Retours row, a sort header or a handle keeps its hover fill. The design system breaks its own rule.

### F8 [MINOR] Caisse dynamique buttons still use `aria-description`

- Where: `apps/desktop/src/features/settings/DynamicSettings.tsx`, the « Réinitialiser » and « Enregistrer » buttons.
- Expected: K-PLT-130 AC2 replaced `aria-description`, a non-standard ARIA 1.3 draft attribute with uneven screen-reader support. Use `aria-describedby` on a visually hidden text, or a DS-supported prop.

### F9 [MINOR] K-PLT-128 code landed in an orchestrator STATUS commit

- Where: commit e7a1f17 « STATUS: K-DSY-033 done, K-POS-036 started » changes `apps/desktop/src/App.tsx` (MobileGate), `features/receiving/Workspace.tsx` (camera bus) and `i18n/fr.ts` (33 lines).
- Expected: one commit per task (`K-PLT-128: …`); the orchestrator commits no product code. STATUS discloses it. Reverting or bisecting K-PLT-128 alone is now incomplete. No functional impact.

### F10 [NIT] Small items

- Mobile « Se déconnecter » is a full-width ghost button under the tabs, not « in a menu » as K-PLT-128 AC1 says.
- PhotosTab offers « Réessayer » after `too_large`; the retry cannot succeed.
- `apps/desktop/e2e/register.ts` `refundTicket` silently maps a `cheque` refund to card. Today's fixture has none, but a future cheque fixture would pass while testing the wrong method.
- After a keyboard reorder, focus stays on the handle at the old index (now another row) because DataTable rows are keyed by index.
- `RefundSelector` falls back to the hard-coded DS default « Mode de remboursement » for the group name; Retours does not pass `refundWith` through i18n.

## Fix tasks

| ID | Owner | Model | Closes | Acceptance command |
| --- | --- | --- | --- | --- |
| K-PLT-132 | backend-builder | sonnet | F1 | `pnpm --filter @kilo/core test && pnpm --filter @kilo/db test && pnpm --filter @kilo/desktop test -- storefront`, with new tests: (a) photo, then a later `saveProductOnline` without `imageId` gives no image in `storefront()` and in `storefrontProducts()`; (b) a later photo still replaces an earlier settings image; (c) desktop: after a phone photo, « Retirer l'image » + « Enregistrer » leaves `settings.imageId` undefined. If « latest write wins, removal included » is not the intended rule, escalate to the human (open question 1) |
| K-DSY-036 | design-system-agent | sonnet | F2 (DS part), F4 (DS part), F7 | `pnpm --filter @kilo/design-system test && pnpm --filter @kilo/design-system typecheck && pnpm lint && pnpm --filter @kilo/design-system build-storybook`. Scope: `DayClose` gains a two-column layout (values left, Numpad right, stacks when narrow) with a story and test; `DataTable` column option `wrap` (word-boundary wrap, never mid-word), documented in R-F5 and INDEX; every new table and button hover moved under `@media (hover: hover)`, rows on `surface-hover`, with an `interaction.test.ts` assertion |
| K-POS-038 | frontend-builder | sonnet | F2 (app part), F3, F5 | `pnpm --filter @kilo/desktop test && pnpm --filter @kilo/desktop typecheck && pnpm lint`, plus e2e `pos.spec.ts`, `m2-acceptance.spec.ts`, `pos-layout.spec.ts`. Scope: ClosingScreen uses `DayClose` (no local gap logic: grep `GAP_DANGER_MICROS` returns nothing); Retours shows `error` inside the open dialog (test: printer unavailable on « Réimprimer » shows the banner within `getByRole('dialog')`); pin edit cannot stay active out of sight (test: enable in Catalogue, switch to Zone dynamique, tap a tile, a ticket line is added or the toggle is visible and pressed) |
| K-PLT-133 | frontend-builder | sonnet | F4 (app part), F6, F8 | `pnpm --filter @kilo/desktop test && pnpm --filter @kilo/desktop typecheck && pnpm lint`, plus a Playwright check in `register-tabs.spec.ts` or a new spec: at 1280x800 with the `sales_day` seed, `#/register` `.kl-table` has `scrollWidth <= clientWidth`; management.test asserts the edited row's handle name has no `[object Object]`; DynamicSettings.test asserts no `aria-description` attribute |

F9 and F10 are for the orchestrator's notes. They need no fix task before APPROVE.

## Probes run

- Phone photo then manager image removal (vitest probe on `@kilo/db` test-util): the photo stays public. This is F1.
- Retours with the printer unavailable on « Réimprimer » (vitest + `renderPos`): the error is outside the open dialog. This is F3.
- Pin edit enabled in Catalogue, then a tile tap in Zone dynamique (vitest + `renderPos`): the product is pinned, no line is added. This is F5.
- Remises handle names during inline edit (vitest + `renderApp`): `[object Object]`. This is F6.
- Sideways overflow of every `.kl-table` at 1280x800 on 10 screens with the `sales_day` seed (Playwright): only `#/register` overflows (1170 > 1096). This is F4.
- Clôture Z at 1280x800 (screenshot): tables on the left and Numpad on the right as asked.
- Mobile shell `Tabs` without `keepMounted`: only one `CameraScanner` and one HID `useScanner` are mounted at a time, so a code scanned in Photos cannot leak into an open delivery in Réception.
- Server upload role check: `storefront.ts` accepts `manager` and `mobile`. Register and static tokens get 403 (server test, reproduced in the 459/459 run). Size, type, rate limit and sha256 paths are unchanged in the diff.
- New desktop code grepped for hex/rgb colours, px literals, inline `style=`, raw `<button>/<input>/<select>/<table>`: no hits in `apps/desktop/src` (only DS utility classes `caption`/`heading`).
- i18n: every literal `t('…')` key added in `apps/desktop/src` exists in `fr.ts`. Dynamic keys `mobile.photos.err.*` cover every `UploadFailure` plus `bad_file` and `save`. `management.presets.reorder.*` covers grab, move, drop and cancel. Removed keys (`management.presets.up/down…`, `pos.zone.pinned` reworded) have no remaining callers (typecheck and tests green).
- Commit-to-owner map: every `K-*` commit stays inside its brief's owned paths. The one exception is e2e helpers shared under `apps/desktop/e2e/`, which is allowed. F9 is the only boundary irregularity.

## Open questions for the human

1. Product image precedence (F1): when the phone photo and the storefront image disagree, should the latest write always win, including a manager's explicit « Retirer l'image »? Or should a phone photo never show on the public storefront until a manager confirms it? U-2 already lists « modération avant publication » as open; this decides whether K-PLT-132 is a precedence fix or a moderation step.
