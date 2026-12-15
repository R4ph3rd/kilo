# M3 Pricing and labels: human review packet

The automated review gave **APPROVE** in round 2 (`docs/reviews/m3-pricing-labels-round-2.md`). Round 1 asked for changes (3 MAJOR, no BLOCKER: cashiers could not print labels, a bin refill queued no bin label, an exact 3 % rise proposed a new price). All three are closed with tests, and the reviewer checked each fix by breaking it again (mutation) and by probes.

## What M3 delivers

- **Price engine.** Cost from a supplier parcel (price excl. VAT, net quantity, loss, approach rate of the supplier), selling price excl. and incl. VAT, rounded **up** to the store step (0,05 or 0,10 €), real margin after rounding, and the floor minimum price. Rules resolve product, then category, then store default. Exact integer arithmetic throughout, checked against 116 reference cases computed independently in Python.
- **Prix screen (manager).** A parcel calculator: choose the product, type the parcel price and quantity, validate. Supplier, approach rate, loss and rule are prefilled; the price is checked against the floor computed from that parcel. A « Prix à valider » queue (count badge in the menu) to accept, adjust or ignore proposals. A rules editor for store, category and product, approach rate per supplier and loss per product. Cost and price history and weekly real margin per product. The old manual price form is kept in a « Saisie manuelle » tab.
- **Proposals, never automatic prices.** A delivery whose unit cost moves by more than 3 % (strictly), or a product without a price, creates a proposal. Nothing changes the selling price until the manager validates. A price under the floor is refused everywhere with the minimum price shown. Prices must be in whole cents.
- **Étiquettes screen (manager, receiver, cashier).** One print queue for shelf or bin labels, weighed labels and repack labels. « Tout imprimer » prints every ready label in one tap through the browser print dialog. A label whose price is still pending is blocked with « Prix à valider » and a link to the review queue; once the price is validated it becomes printable at that price. Template editor (paper size, font scale, logo reference, visible fields) with a live preview; mandatory fields can't be removed. Weighing at the shelf prints a weighed label with the scale weight unchanged and the barcode the till reads. « Reconditionner » prints repack labels for a lot.
- **Frozen labels.** Each print records the price, template and full label as printed. A reprint gives exactly the same label even after a price change (invariant 3).
- **Triggers.** A validated price queues the shelf label to redo; a delivery queues its labels; a bin refill queues the bin label of the new lot.
- **Carried from M2.** `abandonTicket` refuses an id already sold; a recovered ticket is never dated before the last closed day; `openedAt` is compared as a time; the closing screen updates when Paris midnight passes; sale lines with no price per kilo show the « contrôle de stock » marker at the till; the remaining raw type sizes are tokens.

## Acceptance

| Criterion | Result |
| --- | --- |
| Price from a parcel in under 10 s | 4 user steps (3 for the first product); e2e M3 (a) runs them in under 0.1 s. Not yet timed with a person on a device. |
| Real margin ≥ target after rounding | 116 reference cases exact to the micro-euro, a random property test, and a 119 812-pair sweep by the reviewer |
| Cost rise above 3 % → proposal → validate → labels printed and frozen | e2e M3 (b) |
| New product: blocked label, printable once its price is validated | e2e M3 (c) |
| Price under the floor refused with the minimum shown | e2e M3 (d), and component tests on the three save paths |

Local run on the reviewed commit: lint, typecheck, format and build clean. Unit tests: core 422, design system 362, db 330 (+1 skipped, needs a generated year file), server 191 with PostgreSQL, desktop 216. Python 136. e2e 18. `cargo check` clean. Details in `docs/reviews/m3-pricing-labels-test.md`.

## How to try it

1. Start PostgreSQL and the server, pair a register and create the manager as in the M2 packet (`scripts/dev-postgres.sh`, `pnpm --filter @kilo/server dev`, `pnpm --filter @kilo/server pair --store demo`, `pnpm --filter @kilo/desktop dev` with `?sim=1`).
2. **Prix → Calculateur:** pick lentils, type a parcel of 25 kg at 38,00 € HT, validate. Default rule: 30 % target, 20 % floor, 0,05 € step.
3. **Réception:** receive the same product at a higher price. **Prix → Prix à valider** shows the proposal; accept, adjust (try a price under the floor), or ignore.
4. **Étiquettes:** « Tout imprimer » opens the print dialog. Reprint a printed label after changing the price: it is unchanged. Weigh at the shelf with the simulated scale. Edit a template and watch the preview.
5. **Stock:** refill a bin; its new label appears in the queue.

## Defaults applied from the plan (you said « Ok for M3 »)

1. Store rule 30 % target, 20 % floor, step 0,05 €, editable in Prix.
2. One approach rate per supplier, 0 % by default.
3. A « Reconditionner » action on a lot creates repack labels; receiving does not ask about repackaging.
4. Bin QR content `kilo:bin:<code>`, no URL, no personal data.
5. Ignoring a proposal records it with an optional reason; only a further change above 3 % proposes again.
6. No new dependency: labels print from HTML and CSS through the browser.

## Decisions taken by the orchestrator, from the spec

- **Cashiers print labels** (spec: « Employé de caisse : encaissement, pesée, impression d'étiquettes »). They can print, reprint, weigh at the shelf and repack. Only the manager saves templates.
- **A bin refill queues the bin label** (spec: label trigger « remplissage de bac »).
- **The 3 % rule tolerates rounding.** A rise of exactly 3 % never proposes. A rise above 3 % by only one or two millionths of a euro per unit (very cheap products in 100 kg parcels) does not propose either.

## Questions open for you

1. **Manual and adjusted prices off the step.** Today a manager can set 6,31 € with a 0,05 € step; only whole cents are required. Keep, or force a multiple of the step?
2. **« Contrôle de stock » marker in Retours.** It shows at the till but not on the returns screen (needs a design-system and a db change). Defer to M4?
3. **Refill from the same lot.** Each refill of a bin from the same sack queues a new identical label (R2-F1). Skip the label when the lot and price are unchanged?
4. **Weighed labels with the weight in the barcode (F8).** With the default layout (price in the barcode) the till charges what the label says. With the weight layout, the till charges the current price, so a label printed before a price change can disagree with the till. Price those lines at the label's price, or require a reprint after a price change?
5. Still open from M2: Z of the current day at any hour (R3-F3); the receipt fallback store name (R3-F4); the `kilo_app` PostgreSQL role before deployment.

## Follow-ups (MINOR, proposed for M4)

- **Margin report (F9).** The weekly real margin skips weighed-label sales, and sales and refunds are bucketed by different dates.
- **Labels and printing.**
  - A blocked label stays blocked when its price is validated on another register, until the next validation here.
  - A label is recorded as printed when it is sent to the print dialog, with no failure event; a cancelled dialog needs a reprint.
  - Logos are free text with no size bound.
  - One print dialog opens per paper size.
- **Price review card.** It shows 0,00 € as the current price of a new product (needs `PriceReviewCard.oldPrice` to be optional).
- **3 % rule tests.** No test pins the upper edge of the tolerance, and the reference cases run through the strict rule only (R2-F2, R2-F3).
- **Bin refill role.** `fillContainer` has no role check (R2-F4; every role may print today).
- **Other gaps.**
  - Delivery into a bin then a fill from that lot queues two identical labels.
  - Per-card ignore reason, label text overrides and a logo file picker are not built.
- **Housekeeping.** A temporary branch `kilo/m3-r1-integration` is left on GitHub (deleting it from the session was refused); it can be deleted.

## Human answers (2026-12-15)

- **Manual and adjusted prices:** stay free in whole cents; no step constraint.
- **Refill from the same lot (R2-F1):** keep queuing the bin label at every refill.
- **Weighed labels (F8):** prices must always be up to date everywhere: the till charges the current price, and a price change must leave no label or screen showing an old price. Planned in M4 (check the price-in-barcode layout against this rule).
- **Retours marker (F7):** deferred to M4.
- **Z of the current day (R3-F3):** can be closed at any hour (current behaviour kept).
- **Store name (R3-F4):** always required. The manager must enter the store name (and the receipt's legal mentions) to set up the store; no demo fallback name. Planned in M4.
- **`kilo_app` role (server installation):** the server does not refuse to start when its database account could disable the append-only protection. Instead, installation is a guided flow, not a written guide: it explains the two-account setup (owner for migrations, limited `kilo_app` for the running server), pre-checks the database, proposes and pre-fills the recommended two-account choice, and still allows a custom install. Planned in M5 (pilot readiness).
