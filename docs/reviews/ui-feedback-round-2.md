# Review: ui-feedback, round 2

- Reviewer: reviewer (opus)
- Branch: kilo/ui-feedback against 6380570 (origin/kilo/m8-wave4)
- Commit reviewed: 9b8e78b (round-1 fixes K-PLT-132 ca91c3a, K-DSY-036 f807ba8, K-PLT-133 2e3b333, K-POS-038 db0bb6b)
- Date: 2026-12-23

## Verdict

CHANGES_REQUESTED

All eight round-1 findings are fixed, and I reproduced a green build. But the F1 fix brings in a new MAJOR (F11): any storefront save that does not carry the image now counts as a removal. A phone photo that arrives while the product editor is open, or before the desktop has synced, is dropped by a save that never touched the image. One more MAJOR, F14, was there before this iteration and sits in a screen this round rewrote: after a late Z, the next day's Z opens with the previous day's counted cash already filled in.

## Verification run by the reviewer

| Command | Result | Notes |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | pass | |
| `pnpm lint` | pass | |
| `pnpm typecheck` | pass | |
| `pnpm test` (with `KILO_TEST_DATABASE_URL` and `KILO_TEST_ADMIN_DATABASE_URL`) | pass | core 729, design-system 653, server-launcher 22, db 513 + 1 skip (pre-existing `synthetic.test.ts`), server 461/461, store 32, desktop 549 |
| `pnpm build` | pass | |
| `cd analytics && uv run pytest` | pass | 180 passed |
| Desktop e2e, full suite (`VITE_KILO_SIM=1`, port 4627, config copy outside the repo, `reuseExistingServer: false`, `--trace off`, both PostgreSQL URLs) | pass | 39 passed, 0 skipped, including the new `K-PLT-133: the Registre table does not overflow sideways at 1280x800` |
| `cargo check` | not run | no Rust changed |

These figures match the re-test section of `docs/reviews/ui-feedback-test.md` (3f47fee).

## Round-1 findings

| Finding | Fix | Real? | Evidence |
| --- | --- | --- | --- |
| F1 phone photo cannot be removed | K-PLT-132, K-PLT-133 (desktop test) | yes, for the case reported | `effectiveImageId` now returns `online.value.imageId` (possibly undefined) when settings are newer (`packages/core/src/storefront/source.ts:37-44`). `saveProductOnline` no longer skips a save that removes the shown image (`storefront-commands.ts:113-119`). Tests cover core, db, server push and desktop (« Retirer l'image » + Enregistrer leaves no image; a plain save keeps the photo). The fix goes further than the brief allows: see F11 |
| F2 Clôture Z local copy of DayClose | K-DSY-036 `layout="split"` + `labels`; K-POS-038 adoption | yes | `ClosingScreen.tsx` renders `<DayClose layout="split" …>`. `GAP_DANGER_MICROS`, `clampInput` and gap computation are gone from `apps/desktop/src`. Z tests (zero gap close, late Z, closed state, no button after Z) pass. The gap threshold is the DS default of 5,00 €, the same value as before |
| F3 Retours errors behind the dialog | K-POS-038 | yes | Banner inside `<Dialog>` (`ReturnsScreen.tsx:228`), page banner hidden while the dialog is open (`:166`). New PosScreens test fails if the banner is outside the dialog. Leftover: F12 |
| F4 Registre scrolls sideways at 1280 px | K-DSY-036 `wrap`, K-PLT-133 | yes | `.kl-table td.is-wrap{white-space:normal;overflow-wrap:normal;word-break:normal}` (wrap at word boundaries only, never on `num` columns). Fournisseur and Produit are marked `wrap`. The e2e test checks `scrollWidth <= clientWidth` for the table and its parent with the `sales_day` seed; I reproduced it |
| F5 hidden pin-edit mode | K-POS-038 | yes | `Tabs onChange` sets `pinEdit` to false on leaving Catalogue (`SaleScreen.tsx:692-696`). `setZoneTab` has no other caller, so the mode cannot outlive the tab. The test switches tabs, sees `aria-pressed=false`, taps a dynamic tile, a line is added and `pos.pinned` stays undefined |
| F6 `[object Object]` handle name | K-PLT-133 | yes | `rowName` reads the label from `list` by row identity; the test asserts the edited row is named « Anti-gaspi » |
| F7 hovers not under `hover: hover` | K-DSY-036 | yes, with F13 | No `:hover` left in `kilo.css`; `interaction.test.ts` asserts it. Rows take `surface-hover`. The move changed the cascade order: see F13 |
| F8 `aria-description` | K-PLT-133 | yes | `aria-describedby` on visible caption texts. The test asserts the accessible description and that no `[aria-description]` remains |

F9 (code in a STATUS commit) and F10 (nits) were orchestrator notes. They are unchanged and need no fix.

## Acceptance criteria (round-1 fix tasks)

| Task | Criterion | Met | Evidence |
| --- | --- | --- | --- |
| K-PLT-132 | (a) photo, then a later save without image: no image in `storefront()` and `storefrontProducts()` | yes | db test « a later save without image removes the phone photo… (U6) » |
| K-PLT-132 | (b) a later photo still replaces an earlier settings image | yes | core test « a later photo replaces the image after a removal » |
| K-PLT-132 | (c) « make the representation of "explicitly removed" unambiguous (e.g. settings event records that it carries the image field) » | no | Not done. Every `storefront.product_set` without `imageId` counts as a removal, so the event cannot tell a removal from a save made by a device that never saw the photo. F11 |
| K-PLT-132 | server push of a settings event without image removes it | yes | `storefront.test.ts` « a pushed settings event without image after a photo removes it » (memory and PostgreSQL) |
| K-DSY-036 | DayClose two-column layout with story and test; `DataTable` `wrap` in R-F5 and INDEX; hovers under `hover: hover`, rows on `surface-hover`, `interaction.test.ts` assertion | yes | DayClose.test « split layout and labels », DataTable.test wrap, styles.test, interaction.test, INDEX and R-F5 updated |
| K-POS-038 | no local gap logic; Retours error inside the dialog; pin edit cannot stay active out of sight | yes | see F2, F3, F5 above |
| K-PLT-133 | Registre does not overflow at 1280x800; handle name; no `aria-description` | yes | see F4, F6, F8 above |

## Invariants

| # | Invariant | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Append-only events with hash chain | ok | K-PLT-132 appends a new `storefront.product_set`; nothing is rewritten. db test counts `n + 1` events. Z close still emits one `day.closed` (PosScreens Z tests) |
| 2 | Sale never waits on the network | ok | No network call added on the sale, Retours or Z paths |
| 3 | Frozen price snapshots | not affected | No price or ticket code changed |
| 4 | Scale weight unmodified | not affected | `.kl-scale` change is only a hover rule moved to `interaction.css` |
| 5 | Rounding up, margin at or above target | not affected | Golden vectors unchanged, pytest green |
| 6 | FEFO allocation, bulk bin lot | not affected | |
| 7 | No grid reorder during open ticket | ok | Ending pin edit on tab change only flips the mode. Pinning stays a manual action; no tab switch reorders the dynamic or pinned zone (`DynamicZone.test` and SaleScreen tests green) |
| 8 | No out-of-stock product in a top slot | ok | Scoring untouched; e2e m4 green |
| 9 | Lot and expiry required for packaged goods | not affected | |
| 10 | No deletion path, no customer data | ok | No delete path. The image « removal » is a new settings event, history kept |

## Findings

### F11 [MAJOR] A save that never touched the image now removes a phone photo

- Where: `packages/core/src/storefront/source.ts:37-44` (any newer `storefront.product_set` without `imageId` wins over a photo), `apps/desktop/src/features/storefront/ProductsTab.tsx:46-53` (`draftOf` copies `imageId` once, when the editor opens) and `:154-160` (`save` sends `imageId` only from that draft).
- Reproduction 1 (desktop UI, vitest probe with `makeRig` + `App`): open Gestion > Boutique en ligne > Produits > Tomates grappe (no image). While the editor is open, `kilo.setProductPhoto({ productId: tomates, imageId: 'phone-1' })`, which is what a sync pull of the phone's event does. `storefrontProducts()` now gives `phone-1`. Press « Enregistrer » without touching the image. Result: `before save: phone-1 | after a save that never touched the image: undefined`.
- Reproduction 2 (core, merge of two devices): events `settings T1 published` (desktop), `photo_set T2 phone-photo` (phone, not yet pulled by the desktop), `settings T3 published + description` (desktop, its view had no image). `effectiveImageId` gives `phone-photo` on the first two events and `undefined` after the third.
- Expected: U6 says an explicit manager removal (« Retirer l'image ») counts as a write. A save that only changes the description, the rank, « mise en avant » or the publish switch is not a removal. The K-PLT-132 brief, AC1(c), asked for an unambiguous representation of « explicitly removed ».
- Actual: the event cannot tell a removal from a save made by someone who never saw the photo. The usual workflow loses the photo: the manager writes the description at the desk while a colleague photographs the shelf with the phone. So do a desktop that is offline or has not yet synced (15 s interval, longer offline) and the bulk « publier le rayon ». The photo stays in history, but it disappears from the storefront and from the editor with no message. The caller's question, « does any UI path now drop a phone photo by accident », gets a yes.

### F12 [MINOR] A Retours error stays after the dialog closes and shows in the next ticket's dialog

- Where: `apps/desktop/src/features/pos/ReturnsScreen.tsx:222` (`onCancel` does not clear `error`), `:166`, `:228`.
- Reproduction (vitest probe): two sales. Printer returns `unavailable`. Open ticket 1 and press « Réimprimer »: the banner is in the dialog. Press « Fermer ». Result: `after close, page error shown: true`. Open ticket 2. Result: `ticket 2 dialog opens with old error: true`.
- Expected: an error belongs to the action that caused it. Closing the dialog or opening another ticket clears it.

### F13 [MINOR] Moving the hovers changed the cascade: press fill of clickable rows and pressed handle cue are lost under the pointer

- Where: `interaction.css:78` `.kl-table tr.is-clickable:hover > td` and `:84` `.kl-table__handle:hover` now come after `kilo.css:249` `.kl-table tr.is-clickable:active>td{background:var(--line)}` and `kilo.css:255` `.kl-table__handle[aria-pressed=true]{background:var(--ink);color:var(--ink-inverse)}`, at the same specificity. Before, the hover rules came first in `kilo.css`.
- Reproduction (Playwright on the built app, Desktop Chrome, `hover: hover`): on a clickable row, hover then mouse down. The cell background moves toward `--surface-hover` (`rgba(247, 244, 236, …)`), not `--line` (`#e4ded1`). A handle with `aria-pressed=true` shows `rgb(11, 5, 29)` on `rgb(250, 248, 243)` (ink background) without the pointer, and `rgb(232, 226, 212)` with `--ink` text under the pointer. The « grabbed » cue of the keyboard reorder disappears.
- Expected: `:active` and pressed states win over hover, as before the move. Add `:not(:active)` or `:not([aria-pressed='true'])` to the hover selectors, or repeat the active and pressed rules after them. Add an `interaction.test.ts` assertion.

### F14 [MAJOR, pre-existing] After a late Z, the next day's Z opens with the previous day's counted cash and « Aucun écart de caisse »

- Where: `apps/desktop/src/features/pos/ClosingScreen.tsx:30` (`counted` state) and `:103-108` (`close` does not reset it). `packages/design-system/src/components/DayClose/DayClose.tsx:139` (`entry` is set from `counted` only at mount, and DayClose stays mounted when the day changes).
- Reproduction (vitest probe, the « late Z » setup of PosScreens.test): one cash sale of 5,00 € on 10/03 and one on 11/03, clock on 11/03. Type 5,00 on the keypad, close the Z of 10/03, confirm. The screen then proposes 11/03 with the row `Espèces comptées 5,00 €`, the keypad showing 5,00, and the banner « Aucun écart de caisse ».
- Expected: each day's Z starts with nothing counted, so the cashier has to count. The `day.closed` event is append-only and records `countedCashMicros` and the gap. A Z closed on the carried-over figure cannot be corrected.
- Actual: the count of the previous day is offered as this day's count, and a matching amount even shows as no gap. This was already the case at base 6380570, which used DayClose the same way. It is not a regression of this round, but this round rewrote the screen, the fix is small and the Z is close to the fiscal chain. So I list it here.

### F15 [NIT] Small items

- R-F5 now reads « the one long text column of a screen may wrap », and the Registre marks two columns `wrap` (Fournisseur and Produit). Either the rule or the screen should change.
- The INDEX note for K-DSY-036 says « All package `:hover` rules … moved under `@media (hover: hover)` ». `storefront.css` still has 5 unscoped `:hover` rules (`.kl-pcard`, `.kl-catnav__item` twice, `.kl-ctile`, `.kl-ticker`). They were there before this iteration and the public storefront is used on phones.
- `pos.z.tickets` gives « 1 tickets » for a single sale (seen in the Z probe).

## Fix tasks

| ID | Owner | Model | Closes | Acceptance command |
| --- | --- | --- | --- | --- |
| K-PLT-134 | backend-builder | sonnet | F11 (contract) | `pnpm --filter @kilo/core test && pnpm --filter @kilo/db test && pnpm --filter @kilo/server test` (both PostgreSQL URLs), typecheck, lint. Scope: an explicit removal marker, additive and append-only. For example `storefront.product_set` with `imageRemoved: true` validated in `payload.ts`, or a dedicated event. `effectiveImageId` treats a newer settings event without `imageId` and without the marker as « no change to the image ». New tests: core `[settings T1, photo T2, settings T3 without image or marker]` gives the photo; the same with the marker gives undefined; db and server push variants; existing U6 tests still pass. Escalate if a golden vector in `analytics/fixtures` changes |
| K-PLT-135 | frontend-builder | sonnet | F11 (UI) | `pnpm --filter @kilo/desktop test -- storefront && pnpm --filter @kilo/desktop typecheck && pnpm lint`. Scope: `ProductsTab` sends the removal marker only after « Retirer l'image », sends `imageId` only when the user picked one, and otherwise leaves the image alone. New test: open the editor, a phone photo arrives (`setProductPhoto`), « Enregistrer » without touching the image, and the photo is still the product image. The existing « Retirer l'image » test still passes. Depends on K-PLT-134 |
| K-POS-039 | frontend-builder | sonnet | F12, F14 | `pnpm --filter @kilo/desktop test && pnpm --filter @kilo/desktop typecheck && pnpm lint`, plus e2e `pos.spec.ts` and `m2-acceptance.spec.ts`. Scope: Retours clears `error` when the dialog closes and when another ticket opens (test: the probe sequence above shows no stale banner). After a Z closes, the counted amount resets and DayClose is remounted for the new day, for example keyed by `data.day` (test: late Z of 10/03 with 5,00 counted, then the 11/03 proposal shows counted 0,00 € and a gap banner, not « Aucun écart ») |
| K-DSY-037 | design-system-agent | sonnet | F13 | `pnpm --filter @kilo/design-system test && pnpm lint`. Scope: under `hover: hover`, `:active` on clickable rows and `[aria-pressed=true]` on handles win over hover again; add an `interaction.test.ts` assertion for both |

F15 is for the orchestrator's notes.

## Probes run

- Phone photo arriving while the product editor is open, then « Enregistrer » without touching the image (vitest probe, `App` + `makeRig`): the photo is removed. This is F11.
- Two-device merge `settings, photo, stale settings` on the built `@kilo/core` (node): the image is `undefined`. This is F11.
- Every caller of `saveProductOnline`: `ProductsTab.write` (publish switch, « publier le rayon ») and `ProductsTab.save` both rebuild from `row.settings`, which `withImage` fills with the effective image. They keep a photo that is already synced and drop one that is not. `pilot-seed` only runs at setup. The phone never calls it: `saveProductOnline` is manager only, and the receiver role has only `receive`, `label.print` and `product.photo`.
- Retours: printer unavailable on « Réimprimer », close, open another ticket. The error persists. This is F12.
- CSS cascade on the built app (Playwright, injected `.kl-table` row and pressed handle). The hover overrides `:active` and `aria-pressed`. This is F13.
- Late Z then the next day's Z (vitest probe). The counted cash carries over. This is F14.
- Clôture Z on DayClose split: the gap uses the cent-rounded amounts and the DS default threshold of 5,00 €, the same as the removed `GAP_DANGER_MICROS`. The title, the « tickets » total, the VAT rows (`fmtBps`) and the gap texts go through i18n placeholders that DayClose fills. A closed day shows no keypad and no button. The confirm dialog still closes with `counted` from the screen state.
- Pin edit: `setPinEdit(true)` is only reachable from the Catalogue tab button, and the only `setZoneTab` caller resets it. No reorder of the dynamic or pinned zone on a tab change (invariant 7).
- `DataTable` `wrap`: the class is never applied to `num` columns. The CSS keeps `overflow-wrap:normal` and `word-break:normal`, so a word is never split.
- Changed desktop lines grepped for hex and rgb colours, px literals, inline `style=`, and raw `<button>`, `<input>`, `<select>` and `<table>`: no hits. No `aria-description` left in `apps/desktop/src`.
- Commit-to-owner map for the four fix commits. K-PLT-132 touches only core, db and server. K-DSY-036 touches only `packages/design-system` and `docs/design-system`. K-PLT-133 and K-POS-038 touch only `apps/desktop/src` and the shared `apps/desktop/e2e`. No boundary issue.

## Open questions for the human

1. U6 (« latest write wins, an explicit removal counts ») was set by the orchestrator from the K-PLT-129 brief, in answer to the round-1 question I had addressed to you. Please confirm it in the human review. K-PLT-134 keeps U6 and only makes « explicit » mean explicit. Moderation of phone photos before publication stays open as U-2.
