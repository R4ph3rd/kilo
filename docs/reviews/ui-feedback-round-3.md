# Review: ui-feedback, round 3

- Reviewer: reviewer (opus)
- Branch: kilo/ui-feedback against 6380570 (origin/kilo/m8-wave4)
- Commit reviewed: aa14dde (round-2 fixes K-DSY-037 eac5df6, K-PLT-134 0ba1fdb, K-POS-039 300ac46, K-PLT-135 8abafab, merged after 14cb046)
- Date: 2026-12-23

## Verdict

CHANGES_REQUESTED

F12, F13, F14 and the F15 doc nits are fixed. The `imageRemoved` contract (K-PLT-134) is sound: I checked validation, replay order, duplicates, sync push, the read side and the no-op save. But the editor fix (K-PLT-135) leaves part of F11 open, so I raise F16 [MAJOR]. The editor stays open after « Enregistrer » and keeps `imageEdit`. A second press of « Enregistrer » in the same session sends the earlier pick or removal again. That drops a phone photo the manager never saw, even when nothing else was edited. I reproduced this for both the « removed » and the « picked » paths. The fix is one line plus a test.

This is the last review round the harness allows (`docs/harness/README.md`: up to 3 rounds). The orchestrator therefore takes F16 to the human: either fix it with K-PLT-136 and re-check, or accept it in the human packet.

## Verification run by the reviewer

| Command | Result | Notes |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | pass | |
| `pnpm lint` | pass | |
| `pnpm typecheck` | pass | |
| `pnpm test` (with `KILO_TEST_DATABASE_URL` and `KILO_TEST_ADMIN_DATABASE_URL`) | pass | core 730, design-system 654, server-launcher 22, db 514 + 1 skip (pre-existing `synthetic.test.ts:67`), server 461, store 32, desktop 552 |
| `pnpm build` | pass | |
| `cd analytics && uv run pytest` | pass | 180 passed |
| Desktop e2e, full suite (`VITE_KILO_SIM=1`, port 4731, config copy outside the repo, `reuseExistingServer: false`, `--trace off`, both PostgreSQL URLs, `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`) | pass | 39 passed (5.8 min) |
| `cargo check` | not run | no Rust changed |

These figures match the f46165c re-test section of `docs/reviews/ui-feedback-test.md`.

## Round-2 findings

| Finding | Fix | Resolved? | Evidence |
| --- | --- | --- | --- |
| F11 a save that never touched the image removes a phone photo | K-PLT-134 (contract), K-PLT-135 (editor) | partly | Contract: a settings write counts for the image only with `imageId` or `imageRemoved: true` (`packages/core/src/storefront/source.ts:136-141`, the new `settingsImages` map). Editor: `imageEdit` is `picked`, `removed` or untouched, and the publish switch and « publier le rayon » (`ProductsTab.write`) no longer send the image. The two cases from round 2 now pass: a photo arrives while the editor is open, then a save; and a publish after a newer photo. Still open: a second save in the same editor session (F16) |
| F12 Retours error outlives the dialog | K-POS-039 | yes | `setError(null)` on `onCancel`, on row open and on a scanned ticket (`ReturnsScreen.tsx:89,209,226`). The new test fails if I remove the `onCancel` clear (mutation in a scratch copy). The row-open and scan clears have no test of their own: see F17 |
| F13 hover beats `:active` and `aria-pressed` | K-DSY-037 | yes | Built app, Playwright, Desktop Chrome (`hover: hover`), with an injected `.kl-table` row and handles. Hover plus mouse down on a cell gives `rgb(228, 222, 209)`, which is `--line` (#e4ded1). A pressed handle under the pointer stays `rgb(11, 5, 29)` on `rgb(250, 248, 243)`, which is `--ink` with `--ink-inverse`. A handle that is not pressed still hovers to `--surface-sunken-hover`. `interaction.test.ts` asserts the order and the values |
| F14 next day's Z starts with the previous count | K-POS-039 | yes | `setCounted(0)` after `closeDay`, and `DayClose` is keyed by `data.day` (or `closed-<day>`) (`ClosingScreen.tsx:109,145`). The late-Z test now asserts « Écart de caisse », that « 100,00 » is absent and that « Aucun écart » is absent. Mutations in a scratch copy: removing the key alone, or removing `setCounted(0)` alone, each fails that test |
| F15 nits | K-DSY-037 | mostly | R-F5 and the INDEX `wrap` note now say « columns marked `wrap` ». The INDEX note says the `storefront.css` hovers are not scoped yet. `pos.z.tickets` is still `'{count} tickets'` (`fr.ts:1216`), which gives « 1 tickets » (F17) |

## Acceptance criteria (round-2 fix tasks)

| Task | Criterion | Met | Evidence |
| --- | --- | --- | --- |
| K-PLT-134 | explicit marker, additive and append-only, validated in `payload.ts` | yes | `validateProductSettings` (shared by `payload.ts:512` and the command) rejects a non-boolean marker and a marker together with `imageId` (probe below, and the db test « refuses a removal marker together with an image ») |
| K-PLT-134 | core `[settings T1, photo T2, settings T3 without image or marker]` gives the photo; with the marker gives undefined | yes | `effective-image.test.ts` « a settings write without image and without marker leaves the image alone », in both orders |
| K-PLT-134 | db and server push variants; U6 tests still pass | yes | db « a plain save does not touch the phone photo; an explicit removal does… ». Server « a pushed settings event with the removal marker… without it the photo stays » runs on both the memory and the PostgreSQL repos |
| K-PLT-134 | no golden vector change | yes | `analytics/fixtures` untouched, and no fixture holds `photo_set` or `imageId` |
| K-PLT-135 | marker only after « Retirer l'image », `imageId` only when picked, otherwise the image is left alone | partly | true for the first save of a session. After a save, `imageEdit` is not reset, so later saves send the pick or the marker again (F16) |
| K-PLT-135 | test: phone photo arrives while the editor is open, plain save keeps it; « Retirer l'image » test still passes | yes | `storefront.test.tsx` « keeps a phone photo that arrives after the editor opened… » and « does not overwrite a newer phone photo when publishing » |
| K-POS-039 | Retours: no stale banner after close or on the next ticket | yes | PosScreens « a Réimprimer error is cleared when the dialog closes… » |
| K-POS-039 | late Z then the next day shows counted 0,00 € and a gap banner | yes | PosScreens late-Z test; e2e `pos.spec.ts` and `m2-acceptance.spec.ts` green in the full run |
| K-DSY-037 | `:active` rows and pressed handles win over hover; `interaction.test.ts` assertion | yes | see F13 above |

## The 15 items

The round-2 fixes touch only items 7 (Retours), 8 (Clôture Z), 5 and 6 (hover and table CSS) and 15 (photos on the storefront). For those items I re-checked the behavior through the tests above, the CSS probe and the full e2e run. Items 1 to 4 and 9 to 14 have no code change since round 2, which verified them. Their tests and e2e specs are still green. Item 15 still holds: the phone sets `product.photo_set` with the `product.photo` permission and never calls `saveProductOnline`. With F16 open, a phone photo can still be dropped in one narrow desktop sequence.

## Invariants

| # | Invariant | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Append-only events with hash chain | ok | The marker is an extra optional field on `storefront.product_set`. Nothing is rewritten. The no-op save writes nothing: in the probe below, remove, then plain, then remove gives 1 event. The Z still emits one `day.closed` (PosScreens Z tests, e2e m2) |
| 2 | Sale never waits on the network | ok | No network call added on the sale, Retours or Z paths |
| 3 | Frozen price snapshots | not affected | No price or ticket code changed |
| 4 | Scale weight unmodified | not affected | |
| 5 | Rounding up, margin at or above target | not affected | Golden vectors unchanged, pytest green |
| 6 | FEFO allocation, bulk bin lot | not affected | |
| 7 | No grid reorder during open ticket | ok | No till grid code changed since round 2 |
| 8 | No out-of-stock product in a top slot | ok | Scoring untouched; e2e m4 green |
| 9 | Lot and expiry required for packaged goods | not affected | |
| 10 | No deletion path, no customer data | ok | An image removal is a new event, and the photo stays in the log. No delete path |

## Findings

### F16 [MAJOR] A second « Enregistrer » in the same editor session drops a newer phone photo

- Where: `apps/desktop/src/features/storefront/ProductsTab.tsx:150-169` (`save`). After a successful save, `editing.draft.imageEdit` keeps `picked` or `removed`, and the editor stays open (only « Fermer » closes it). Lines `:161-162` then send `imageId` or `imageRemoved: true` again on every later save. `storefront-commands.ts:120-129` writes them, because the image shown (the newer photo) differs.
- Reproduction (vitest probe with `App`, `makeRig` and a paired grant, on a scratch copy of the tree):
  1. Removed path: a phone photo `phone-1` exists. Open Tomates grappe, press « Retirer l'image », then « Enregistrer ». The image is gone, as intended. `setProductPhoto(phone-2)` then lands, as a sync pull would deliver it, and `storefrontProducts()` gives `phone-2`. Type « bio » in the description and press « Enregistrer ». Result: `imageId` is `undefined`. The second event is `{…,"description":"bio","imageRemoved":true,…}`.
  2. Picked path: pick an image (`desk-1`) and save. `setProductPhoto(phone-9)` lands. Press « Enregistrer » again without editing anything. Result: the image is `desk-1` again, so `phone-9` is dropped.
- Expected: the image choice is written once, by the save that follows it. A later save in the same session touches only what changed. U6 as refined in round 2 says that only the explicit `imageRemoved` marker removes an image, and the K-PLT-135 brief says that otherwise the editor leaves the image alone.
- Actual: the manager's earlier choice is replayed with a new timestamp and beats a photo they never saw. A realistic sequence: the manager removes an outdated image because a colleague will photograph the shelf. They save, keep the editor open to finish the description, and save again. The new photo disappears from the storefront without a message. This is the F11 symptom, now limited to one editor session.
- Fix: after a successful save, set `draft.imageEdit` back to `undefined` and keep `draft.imageId`. Alternatively, close the editor after a save. Add a desktop test for both paths.

### F17 [MINOR] Small items that can stay open for the human packet

- `pos.z.tickets` is still `'{count} tickets'` (`apps/desktop/src/i18n/fr.ts:1216`), so the Z shows « 1 tickets » for one sale (carried from F15).
- The Retours error clears on row open (`ReturnsScreen.tsx:209`) and on a scanned ticket (`:89`), but no test covers either. With the row-open clear removed in a scratch copy, the new test still passes, because `onCancel` already clears.
- In the probe, `saveProductOnline` returns the stored `cur` on a no-op, and that value can contain `imageRemoved: true` or an `imageId` that is no longer shown. No caller reads the return value today. `storefrontProducts()` and `storefront()` never expose the marker (probe).
- `StorefrontSource.settingsImages` is optional, and `effectiveImageId` (`source.ts:40-42`) falls back to `online.value.imageId` when it is missing. A source built without the map ignores removals: in the probe, deleting `settingsImages` from a folded source made a removed photo show again. No path persists or hand-builds a source today: db and server both fold events through `reduceStorefrontSource`. But the type comment says the source « can be cached or persisted ».
- The `storefront.css` hovers are still unscoped. This was there before the iteration and is now recorded in INDEX.

### F18 [NIT]

- `ClosingScreen` keeps `float` (« Fond de caisse ») after a Z, so the next day starts with the same float. This was already the case at the base and is probably intended. I mention it only because `counted` now resets and `float` does not.
- The `stamp0` helper in `source.ts:50` duplicates `stamp` with a different argument shape. A comment, or reuse of the stamped `online` entry, would read better.

## Fix tasks

| ID | Owner | Model | Closes | Acceptance command |
| --- | --- | --- | --- | --- |
| K-PLT-136 | frontend-builder | sonnet | F16 | `pnpm --filter @kilo/desktop test -- storefront && pnpm --filter @kilo/desktop typecheck && pnpm lint`. Scope: after a successful save, the editor resets `imageEdit` (or closes). New tests: (a) « Retirer l'image », Enregistrer, a phone photo arrives (`setProductPhoto`), Enregistrer again, and the photo is still the product image; (b) the same with a picked image instead of a removal. The existing Photos tests still pass |

F17 and F18 can stay open for the human packet.

## Probes run

- Desktop, removed path, second save in one editor session (vitest, `App` + `makeRig`, scratch copy): the newer phone photo is removed and the second event carries `imageRemoved: true`. This is F16.
- Desktop, picked path, second save with nothing edited (stubbed upload and resize seams): `phone-9` is replaced by `desk-1`. This is F16.
- Read side: after removals and saves, `JSON.stringify(storefrontProducts())` and `storefront()` contain no `imageRemoved`.
- Idempotent no-op: `remove`, then `plain`, then `remove` on a product without image gives 1 `storefront.product_set`.
- Core replay: events `settings(img-s) T1, photo T2, settings(imageRemoved:false) T3, settings(description) T4` in 4 orders and duplicated all give the photo. A removal at T5 followed by a late-arriving older photo (T4+12h) gives undefined, because the latest write wins. A JSON round-trip of the source gives the same result. Without `settingsImages` the result changes (F17).
- Payload validation through `validateEventPayload` (the sync ingest path): `imageRemoved: 'yes'` is rejected, `imageRemoved: true` with `imageId` is rejected, `imageRemoved: false` is accepted (no effect), and `imageRemoved: true` with `imageId: null` is accepted (removal).
- Every `saveProductOnline` caller: `ProductsTab.write` (publish switch, « publier le rayon ») sends no image field. `ProductsTab.save` is covered in F16. `pilot-seed.ts:363` runs at setup and sends no image. The phone has no `settings` permission.
- CSS cascade on the built app (vite preview of `build:web:full`, Chromium): see F13 above. In the stylesheet order, the `interaction.css` press and pressed rules come after the hover rules in the same `@media (hover: hover)` block.
- Mutations in a scratch copy: Z key removed fails the late-Z test, and `setCounted(0)` removed fails it too. Retours `onCancel` clear removed fails the new test. The `onRow` clear removed does not (F17).
- Z flow: `day.closed` is unchanged (`closeDay(counted, float, day)`). `useKiloQuery` refetches in an effect after the version bump, so the new day's `data` arrives after `setCounted(0)`, and the remounted DayClose starts from 0.
- Desktop lines added since 6380570, grepped for hex and rgb colors, px literals, inline `style=`, raw `<button>`, `<input>`, `<select>` and `<table>`, and `aria-description`: one hit only, a test assertion that `[aria-description]` is absent.
- Commit-to-owner map: eac5df6 touches only `packages/design-system` and `docs/design-system`. 0ba1fdb touches only core, db and server. 300ac46 and 8abafab touch only `apps/desktop/src`. No boundary issue.

## Open questions for the human

1. Review round 3 is the last allowed round. Do you want F16 fixed (K-PLT-136, one line plus tests) before the merge, or accepted as known behavior in the human packet?
2. U6, as refined in round 2 (« latest write wins; only the explicit `imageRemoved` marker removes an image »), still needs your confirmation. Moderation of phone photos before publication is still open as U-2.
