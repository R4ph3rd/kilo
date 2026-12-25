# UI feedback (15 items): human review packet

Branch: `kilo/ui-feedback`. It was cut from `kilo/m8-wave4` (6380570) and must reach `main` only after M8 does.

- Plan: `docs/plans/ui-feedback.md`
- Briefs: `docs/plans/ui-feedback/briefs/`
- Tests: `docs/reviews/ui-feedback-test.md`
- Reviews: `docs/reviews/ui-feedback-round-1.md`, `-round-2.md` and `-round-3.md`

## Review status

There were three review rounds, the maximum. Round 3 returned **CHANGES_REQUESTED** with a single MAJOR finding, F16. F16 is fixed in K-PLT-136, but no reviewer has checked that fix yet (see "Decisions" below).

What happened in each round:
- Round 1 had 5 MAJOR findings, all fixed.
- Round 2 had 2 MAJOR findings, both fixed.
- In round 3 every earlier finding was confirmed fixed by mutation probes: undoing the fix makes the test fail.

The findings kept coming back to one area: **who wins between a phone photo and the manager's storefront image**. It took three passes:
1. Removing an image did not work.
2. Then any save removed the image.
3. Then the editor resent an old choice after saving.

Everything else converged in one pass.

## What changed, in plain language

**Sale screen (POS)**
- Three tabs (Zone dynamique, Épinglés, Catalogue) replace the stacked panels. The chosen tab is kept while a ticket is open.
- The « Nouvel arrivage » and « Top vente » labels are gone from the dynamic tiles.
- The ticket fills the full height of the screen, with the totals and the pay button pinned at the bottom. This holds at 1920×1080 and at 1280×800.
- Switching between Montant libre and Catalogue no longer moves anything on the screen.
- « Modifier les épingles » turns off when you leave the Catalogue tab.

**Retours**
- Clicking a ticket opens it in a window that grows out of the clicked row.
- Two buttons, « Rembourser en espèces » and « Rembourser par carte », replace the method toggle. There is no cheque refund any more (decision U1).
- « Remettre en stock » is ticked by default.
- Errors show inside the ticket window and are cleared when the window closes.

**Clôture Z**
- The screen has two columns: the figures on the left and the keypad on the right. It is built on the design-system `DayClose` component, so the gap rule and the 5,00 € threshold live in one place.
- The counted cash resets for the next day. Before, the previous day's count carried over and the screen showed « Aucun écart ». This bug already existed before this work.

**Prix**
- All cards are the same size. A long product name is cut with an ellipsis on one line.

**Registre**
- Click a column header to sort: ascending, then descending, then back to the default (arrival date). A chevron shows the current sort.
- Rows are grouped by day, or by value for columns with few distinct values, with a small gap between groups.
- Switching tabs no longer moves the top bar or the « Magasin d'essai » badge.
- There is no sideways scrolling at 1280 px: the Produit and Fournisseur columns wrap at word boundaries.

**Gestion**
- **Remises** is a compact table:
  - Rows can be reordered by dragging a dot handle, or with the keyboard.
  - « Modifier » turns the row into inputs in place, and the button becomes « Valider ».
  - « Supprimer » is small and outlined.
  - « Nouvelle remise » adds an editable row.
- **Caisse dynamique**: every control has a French accessible description. The help for Réinitialiser and Enregistrer is shown as visible captions.
- **Étiquettes › Reconditionner**: the form has a capped width and two columns.

**Everywhere**
- Hover states come from design-system tokens, only on devices that can hover. Pressed states still show while the pointer is over the element.
- Tables are compact by default: columns are as wide as their content and packed to the left.

**Mobile app** (Capacitor)
- It is its own small app, not a copy of the desktop.
- Before pairing, there is only a pairing screen. After pairing, there are two tabs:
  - **Réception**: scan order QR codes and product barcodes with the camera.
  - **Photos produits**: find or scan a product, take a photo, and it becomes the product's storefront image.
- **Server**: the storefront image upload now accepts mobile device tokens.
- **Contract**: a new event, `product.photo_set`, records the photo. The storefront event `storefront.product_set` gains an explicit `imageRemoved` marker.

## How to try it

```bash
pnpm install --frozen-lockfile
```

```bash
VITE_KILO_SIM=1 pnpm --filter @kilo/desktop dev
```

The simulator flag gives you a trial store with sample data. Seeds `sales_day` and `pilot_*` are in `analytics/fixtures/`.

For the mobile shell, open the desktop build with `window.Capacitor` stubbed, or pair a device from Réglages › Appareil mobile. The e2e spec `apps/desktop/e2e/mobile.spec.ts` shows both paths.

Storybook shows the new and changed components:

```bash
pnpm --filter @kilo/design-system storybook
```

The components to look at are Tabs, Dialog `origin`, DataTable (sort, groups, reorder, wrap), DayClose `layout="split"` and RefundSelector.

Full verify, with PostgreSQL running (see `scripts/dev-postgres.sh`):

```bash
pnpm lint && pnpm typecheck && pnpm test && pnpm build
```

## Invariants checked (evidence in the round 3 review, "Invariants")

1. **Append-only events.** `product.photo_set` and the `imageRemoved` marker are new events or fields. Nothing is updated in place, and `storefront_images` stays append-only on PostgreSQL.
2. **Offline sale.** Unchanged. Tabs and layout are client-side only.
3–6. **Price snapshots, scale weight, rounding, FEFO.** Not touched. The golden vectors are byte-identical.
7. **Grid never reorders while a ticket is open.** Tabs only switch visibility, and a test checks that the order stays the same while a ticket is open. Pin edit turning off is not a reorder.
8. **Out-of-stock never on top.** Unchanged.
9. **Receiving lot and DLC/DDM block.** Unchanged. The mobile Réception feeds the same flow.
10. **No deletion paths.** Removing an image is a new event. Remises « Supprimer » keeps its previous event semantics.

## Residual risks and open MINOR / NIT findings

- **F17 (MINOR)**:
  - Clearing the Retours error when a row opens or a ticket is scanned has no test. Only clearing on dialog close is tested.
  - A no-op `saveProductOnline` returns the stored settings, which may include the marker. No caller reads it today.
  - A storefront source built without the `settingsImages` map would ignore removals. No such path exists today.
  - The `storefront.css` hovers are not yet limited to hover-capable devices.
  - « 1 tickets »: fixed in K-PLT-136.
- **F18 (NIT)**:
  - The « Fond de caisse » amount is kept after a Z. It was already like this before this work.
  - A duplicate `stamp0` test helper.
- **Round-1 NITs (F9, F10)**:
  - K-PLT-128 code landed inside an orchestrator status commit (e7a1f17).
  - Mobile logout is a button, not a menu.
  - A retry is offered after a "too large" photo error.
  - The e2e helper `refundTicket` maps a cheque refund to card.
  - After a keyboard reorder, focus stays on the old handle position.
  - The refund group name falls back to a hardcoded French default.
- **Caisse dynamique**: the Réinitialiser and Enregistrer help is visible text, because `Button` has no hidden-description prop. Tell us if you prefer it hidden; that would be a design-system request.
- **Not run here**:
  - `cargo check`: the container has no GTK3. No Rust changed in this work.
  - The m5 C e2e test needs the admin PostgreSQL URL. It passed in the last two runs.
- **Timing-sensitive tests** can fail when the machine is loaded: the db audit budget test, the server sync « 4 h cut » test and the desktop `pilotDataset` test. They passed in the final runs.
- **e2e M2 (a)** takes about 43 s but has a 900 s timeout, so a regression would look like a 15-minute hang.
- **Merge with M8**: the parallel M8 session (K-POS-033) also edits `SaleScreen.tsx`. Expect conflicts when M8 lands.

## Decisions for you

1. **F16 after the last round.**
   - Option (a): approve K-PLT-136 on the test evidence (the fix and its tests are on the branch).
   - Option (b): allow a fourth review round, limited to K-PLT-136.
2. **U6, product image precedence.**
   - The latest write wins between the phone photo and the manager's storefront image. Only an explicit « Retirer la photo » (the `imageRemoved` marker) removes it. An ordinary save leaves the image alone.
   - Confirm, or choose moderation instead: phone photos wait for the manager before going public (post-MVP checklist U-2).
3. **U1, cheque refunds removed from Retours.** Confirm (checklist U-1).
4. **U-2, mobile tokens can upload storefront images.** Quota, scope and moderation are still to be defined. Security placeholder in `docs/plans/post-mvp-checklist.md`.
5. **U-3, the order QR code has no defined payload yet.** The mobile Réception reads GTIN and GS1-128 today.
6. **Fiscal.** The Z screen only changed in layout and in resetting the count: the `day.closed` payload is unchanged.
   - **K-PLT-138 (storage only, to confirm).** The trial dataset is now written in a few grouped IndexedDB writes instead of one per command, and IndexedDB `addMany` (used by every grouped append, real sales included) queues its adds in one transaction. Signing, hashing and the chain are unchanged. A test proves the event log is identical, field by field, to the old path. Load time in the web build: about 6 s instead of 24 to 28 min.
   - Side effect: closing the tab during a trial load loses the last unflushed events (fewer than about 2,000); what is stored stays a valid prefix of the chain.
   - Not reviewed by the reviewer yet. Confirm, or ask for a review round on it.
7. **Dependencies.** None added.
