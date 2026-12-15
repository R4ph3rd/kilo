# Plan: M3 Pricing and labels

- Slug: m3-pricing-labels
- Date: 2026-12-15
- Branch: kilo/m3-pricing-labels (from `main` at caafd07)
- Status: DONE (review round 2 APPROVE, 2026-12-15). Approved by the human 2026-12-15: "Ok for M3", defaults of the decisions table apply.

## Goal

A manager gets a selling price from a supplier parcel in under 10 seconds. The price follows the margin rule hierarchy, respects the floor and is rounded up to the store step, with real margin at or above target. Cost changes found at receiving produce proposals in a "prix à valider" queue; nothing applies a price without the manager. Validated prices and deliveries feed one print queue of shelf, weighed and repackaged labels. Each printed label keeps its price snapshot, and a label whose price is still pending stays blocked until that price is validated.

## Spec references

- `docs/specs/mvp-spec.md`: Module 3 (formulas, golden examples, margin rules, label types, printing); "Conformité réglementaire" (price per unit of measure on every template, allergens on the bin label); transverse acceptance "at least 50 pricing cases, including rounding, zero loss and VAT change".
- `docs/modules/pricing-labels.md` (owners, paths, acceptance), `docs/modules/design-system.md`.
- Invariants 3 (frozen price snapshots) and 5 (round up to the step, real margin at or above target).

## What already exists (do not rebuild)

- `analytics/fixtures/pricing_vectors.json`: 60 vectors from `kilo_analytics/pricing.py` (cost, computed and rounded TTC, real margin, floor price).
- `packages/core/src/money.ts`: `roundUpToStep`, `applyBps`, `mulRatio`, `divRound`.
- Events `price.proposed`, `price.validated`, `price.rejected`, `label.queued`, `label.printed`, and the `PrintJob` entity.
- M1 delivery validation queues a shelf label with `NO_SNAPSHOT` when the product has no price. This is the "pending price" case of the human decision.
- M2 `setManualPrice` writes `price.proposed` then `price.validated` (origin manual), and the Prix screen edits weighed-label settings and item codes.
- Design-system components `PriceBreakdown`, `PriceReviewCard`, `PrintQueueItem`, `ShelfLabel`, `WeighingLabel`, `RepackLabel`, `Barcode`, `QrCode`.
- Device ports in `packages/core/src/devices/ports.ts` (ticket printer, scale, drawer). There is no label printer port yet.

## Modules involved

- **PRC (pricing and labels):** price engine and label documents in `packages/core`; rules, proposals, queue and print jobs in `packages/db`; Prix and Étiquettes screens in `apps/desktop`.
- **ANA:** reference vectors extended to rules, floor, VAT change and threshold.
- **DSY:** label components driven by templates; queue item states; `TicketLine` marker; type tokens.
- **POS and PLT:** M2 follow-ups carried by review round 3.

## Tasks

| ID | Module | Owner | Model | Depends on | Acceptance (command or test) |
| --- | --- | --- | --- | --- | --- |
| K-ANA-004 | analytics | analysis-agent | sonnet | none | `cd analytics && uv run pytest -q` green. `pricing_vectors.json` holds 100 or more cases: the 2 spec golden examples exactly, zero loss, approach costs, piece products, step 0.05 and 0.10, VAT change (5.5, 10, 20 percent), floor hit with minimum price, rule hierarchy (product over category over store), 3 percent threshold just under, at and over. Each case carries a rationale. Real margin is at least the target in every non-floor case. |
| K-PRC-001 | pricing (core) | backend-builder | sonnet | K-ANA-004 (format only; can start on the 60 vectors) | `pnpm --filter @kilo/core test`: `packages/core/src/pricing/` provides cost, selling price excl. and incl. VAT, step rounding up, real margin, floor minimum price, rule resolution (product, then category, then store default) and the threshold check. All `pricing_vectors.json` cases pass exactly, in integer micros, with no float. A property test over random parcels checks that real margin after rounding is at least the target. |
| K-PRC-002 | labels (core) | backend-builder | sonnet | none | `pnpm --filter @kilo/core test`: `packages/core/src/labels/` holds:<br>- a template model: paper size, fonts, logo, visible fields;<br>- the three default templates (shelf or bin, weighed, repackaged);<br>- pure builders from a price snapshot, product and lot to a label document;<br>- EAN-13 with embedded price, using the store's weighed-label pattern and item code;<br>- a required-field check: price per kg or per unit on every template, allergens on the shelf and repack labels, DLC and lot on weighed and repack.<br>Also a `LabelPrinter` port and simulator in `packages/core/src/devices/`. Tests cover each builder, the EAN-13 check digit, and a template missing a mandatory field being refused. |
| K-DSY-012 | design-system | design-system-agent | sonnet | none | `pnpm --filter @kilo/design-system test` and Storybook stories. Changes:<br>- `ShelfLabel`, `WeighingLabel` and `RepackLabel` render a label document and honour the template's visible fields and paper size (no hard-coded size).<br>- `PrintQueueItem` gets a `blocked` state ("prix à valider") with its reason.<br>- `PriceReviewCard` gets accept, adjust and ignore, plus the floor refusal with the minimum price.<br>- `TicketLine` gets an optional `marker` (carried from M2).<br>- Raw type sizes left in `kilo.css` are replaced by tokens (carried from M2).<br>- `INDEX.md` is updated. |
| K-PLT-034 | platform (db) | backend-builder | sonnet | none | `pnpm --filter @kilo/db test`:<br>- R3-F1: `abandonTicket` refuses an id already sold.<br>- R3-F2: a recovered ticket is never dated before the last closed day.<br>- R3-F6: the `openedAt` comparison is on parsed instants, and an empty `openedAt` is handled.<br>Each comes with a test. |
| K-PRC-003 | pricing (db) | backend-builder | sonnet | K-PRC-001 | `pnpm --filter @kilo/db test`:<br>- Margin rules are set by events at product, category and store level, each with a target and a floor; the effective rule is resolved.<br>- Delivery validation proposes a new price when the unit cost changes by more than 3 percent, or when the product has no price.<br>- The review queue projection supports accept, adjust and ignore. Adjust and `setManualPrice` refuse a price under the floor, returning the minimum price.<br>- A lot being sold keeps its price until validation.<br>- Queries cover cost and price history and real margin per product per week.<br>Tests for each, with the spec lentils and tomatoes as end-to-end cases. |
| K-PRC-004 | labels (db) | backend-builder | sonnet | K-PRC-002, K-PRC-003 | `pnpm --filter @kilo/db test`:<br>- One print queue projection. A validated delivery and a validated price queue the labels to redo.<br>- A job whose price is pending is `blocked` and cannot be printed. When the price is validated it is bound to that snapshot and becomes printable (human decision).<br>- `label.printed` keeps the snapshot id and the rendered field values.<br>- A reprint uses the same snapshot.<br>- Templates are stored and editable, and a template without the mandatory fields is refused.<br>- Weighing at the shelf produces a weighed label job.<br>Invariant 3 test: a price change after printing leaves the printed snapshot unchanged. |
| K-PRC-005 | pricing (UI) | frontend-builder | sonnet | K-DSY-012, K-PRC-003 | `pnpm --filter @kilo/desktop test`: in the Prix screen:<br>- a parcel calculator gives the price in a few inputs, showing cost, computed and rounded price and real margin;<br>- a rules editor covers product, category and store default with the floor;<br>- the "prix à valider" queue offers accept, adjust and ignore, with the floor refusal showing the minimum price;<br>- price and cost history and weekly real margin are shown.<br>Uses design-system components only. |
| K-PRC-006 | labels (UI) | frontend-builder | sonnet | K-DSY-012, K-PRC-004 | `pnpm --filter @kilo/desktop test`: Étiquettes screen:<br>- the print queue prints in one tap through the `LabelPrinter` port, with browser print as the default adapter;<br>- blocked items show "prix à valider" and link to the review queue;<br>- templates can be edited (paper size, fonts, logo, fields) with a live preview;<br>- a reprint shows the printed snapshot;<br>- weighing at the shelf produces a weighed label. |
| K-POS-020 | pos (UI) | frontend-builder | sonnet | K-DSY-012 | `pnpm --filter @kilo/desktop test`:<br>- R3-F5: the closing screen recomputes its state when the Paris date changes while it is open.<br>- Sale lines flagged `no_price_snapshot` show the "contrôle de stock" marker through `TicketLine.marker` in Retours and the ticket review. |
| K-PRC-007 | pricing and labels (e2e) | frontend-builder | sonnet | K-PRC-005, K-PRC-006, K-POS-020 | `pnpm e2e --trace off`, with `apps/desktop/e2e/m3-acceptance.spec.ts` covering:<br>- (a) price from a parcel through the UI, timed under 10 s of user steps;<br>- (b) a delivery with a cost rise above 3 percent creates a proposal, the manager validates it, its labels are queued, printed, and keep their snapshot after a later price change;<br>- (c) a delivery of a new product queues a blocked label, which becomes printable once its price is validated, bound to that snapshot;<br>- (d) a price under the floor is refused with the minimum price shown. |

## Added during the build

Merged: K-ANA-004, K-PLT-034, K-PRC-002, K-PRC-001, K-DSY-012, K-PRC-003, K-POS-020, K-PRC-004, K-PRC-005, K-PRC-006, K-PRC-008, K-DSY-013, K-PRC-009, K-PRC-007.

| ID | Source | Owner | Model | Depends on | Acceptance |
| --- | --- | --- | --- | --- | --- |
| K-PRC-008 | K-PRC-005 escalation: the calculator validates through `setManualPrice`, which uses the last reference cost, not the parcel cost | backend-builder | sonnet | K-PRC-004 | `pnpm --filter @kilo/db test`: optional `costMicros` on `setManualPrice`; the snapshot keeps the parcel cost; the floor is checked against it; the two-argument call is unchanged. |
| K-DSY-013 | K-PRC-006 escalations | design-system-agent | sonnet | K-DSY-012 | `pnpm --filter @kilo/design-system test`: `WeighingLabel` renders a given `ean13` exactly (no 999,99 EUR limit); `PrintQueueItem` copies read-only or controlled; `ScaleReadout` action label configurable or hidden. |
| K-PRC-009 | follow-ups of K-PRC-005 and K-PRC-006 | frontend-builder | sonnet | K-PRC-008, K-DSY-013 | `pnpm --filter @kilo/desktop test`: the calculator passes the parcel cost and shows the engine's floor refusal; weighed labels print `document.ean13` unchanged; the queue shows copies read-only; the shelf weighing uses `ScaleReadout`; the blocked-label link opens the "Prix à valider" tab. |

| K-PRC-010 | K-PRC-007 findings: confirmation toast lost on the last accepted proposal; print banner lost after printing | frontend-builder | sonnet | K-PRC-007 | `pnpm --filter @kilo/desktop test` and e2e green with both confirmations shown. |

Wave 3b: K-PRC-008 and K-DSY-013 in parallel, then K-PRC-009. K-PRC-007 follows K-PRC-009.

Deferred (minor, listed for the review): a per-card ignore reason on `PriceReviewCard`; editable label text overrides in `LabelTemplateConfig`; a logo file picker; one browser print dialog per paper size; the "contrôle de stock" marker in Retours (needs `RefundSelector` and `RefundableLine` changes); binding blocked labels when a price is validated on another device; a printer-failure event. Also deferred: `WeighingLabel.itemCode` still required when `ean13` is given. Open for the human: cashiers do not have `label.print`.


## Review round 1 fixes (CHANGES_REQUESTED, 3 MAJOR)

| ID | Findings | Owner | Model | Acceptance |
| --- | --- | --- | --- | --- |
| K-PRC-011 | F1 (cashier `label.print`, per spec `mvp-spec.md:53`), F3 (exact 3 % on rounded costs), F4 (overflow throws), F6 (whole cents) | backend-builder | sonnet | `pnpm --filter @kilo/db test && pnpm --filter @kilo/core test` with the brief's new tests |
| K-PRC-012 | F2 (bin refill queues the bin label, per spec `mvp-spec.md:237`) | backend-builder | sonnet | `pnpm --filter @kilo/db test` with `fillContainer` label tests; e2e green |
| K-PRC-013 | F1 UI, F5 (manual tab shows the minimum), F11 NITs | frontend-builder | sonnet | `pnpm --filter @kilo/desktop test` with cashier and minimum-price tests |
| K-PRC-014 | cashier nav test after F1, test stub removed | frontend-builder | haiku | `pnpm --filter @kilo/desktop test` |

State: K-PRC-011 (d4ce93d), K-PRC-012 (af32b76), K-PRC-013 (6b48663, F11 review-card NIT left open: `PriceReviewCard.oldPrice` is required, needs a DS change), K-PRC-014 (22c840f) DONE.

Orchestrator decisions: F1 and F2 follow the spec, which is explicit. F6 default: whole cents required, off-step manual prices allowed (asked in the human packet). F7 (Retours marker) stays deferred to M4 and goes to the human packet. F8 to F10 go to the packet.

## Waves

1. **Wave 1 (contracts, reference data, components, carried fixes):** K-ANA-004, K-PRC-001, K-PRC-002, K-DSY-012 and K-PLT-034, all in parallel. K-PRC-001 starts on the 60 existing vectors and picks up the new ones when K-ANA-004 lands.
2. **Wave 2 (data layer):** K-PRC-003, then K-PRC-004. Both edit `packages/db`, so they run one after the other.
3. **Wave 3 (screens):** K-PRC-005, K-PRC-006 and K-POS-020 in parallel. Their i18n keys each go in their own block.
4. **Wave 4 (acceptance):** K-PRC-007, then `/test` and `/review`.

## Risks and assumptions

- **Event schema.** Margin rules and template edits need new event types (for example `price_rule.set`, `label_template.saved`). Adding them is additive: old events stay valid, and each new type gets a payload guard (M1 rule).
- **Rounding parity.** TypeScript and Python must agree to the micro-euro. K-PRC-001 runs every reference vector and rounds only at the step, never in between. Python uses Decimal.
- **Printing.** No printer model is chosen. Labels render from HTML and CSS through a `LabelPrinter` port, with browser print as the default adapter and a simulator in tests. Native ZPL and driver work come later.
- **Pending labels.** M1 already writes `label.queued` with `NO_SNAPSHOT`. The projection treats those as blocked, so no event rewrite is needed (invariant 1).
- **Scope.** "Real margin per product per week" is computed from sale and price events, with no new storage. Exports wait for M4.

## Decisions needed from the human

| # | Decision | Default if no answer |
| --- | --- | --- |
| 1 | **Store default margin rule.** | Target 30 percent, floor 20 percent, step 0.05 EUR. All editable in Prix. |
| 2 | **Approach costs (transport, deposit).** | One rate per supplier, 0 percent by default, editable on the supplier. |
| 3 | **Repackaged labels.** The spec does not say which stores repackage. | A "Reconditionner" action on a lot creates repack label jobs. Receiving does not ask about repackaging in M3. |
| 4 | **Bin QR content.** | The bin code as plain text (`kilo:bin:<code>`), with no URL and no personal data. |
| 5 | **Ignored proposals.** | Ignoring writes `price.rejected` with a reason. The next delivery with a further change above 3 percent proposes again. |
| 6 | **Dependencies.** | None. Rendering uses HTML and CSS with browser print. A PDF or ZPL library would be asked for separately. |

## Definition of done

- All tasks DONE and verified.
- `/test` green, including at least 100 pricing vectors and the M3 e2e.
- `/review` APPROVE.
- Human review packet written.
