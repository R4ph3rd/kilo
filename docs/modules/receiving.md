# Module: receiving and traceability (RCV)

Scanning a supplier parcel identifies the product, creates the lot and feeds the traceability register. Manual entry covers only what the code does not carry.

## Owners and paths

- backend-builder: `packages/core/src/receiving/`, `packages/db/` (lot, delivery, container tables and projections)
- frontend-builder: `apps/desktop/src/features/receiving/`
- analysis-agent: matching-rate fixtures from real parcel samples in `analytics/`

## Entities

supplier, product, supplier_product, code_alias, delivery, delivery_line, lot, container, container_fill, stock_event.

## Scan decoding (packages/core)

- EAN-13 or GTIN: product id only
- GS1-128 and GS1 DataMatrix: application identifiers 01 (GTIN), 10 (lot), 15 or 17 (dates), 310x (net weight) prefill lot, expiry and weight
- Proprietary supplier code, QR or internal code: stored as alias after the first manual association
- No readable code: search by name, or direct product creation

- GS1 Digital Link URL (`http(s)://<host>/01/<gtin>[/10/<lot>][?17=...&3103=...]`): read like GS1. `/01/` follows the host directly. A wrong check digit, or any other URL, is a proprietary QR
- AIs 240, 241, 250, 251, 400 to 427, 710 to 716 and 90 to 99 are read and drive nothing. An unknown AI after a valid GTIN stops the reading with a warning: the GTIN is kept, no lot or date is invented
- A code holds up to 512 characters. Accents are allowed in QR and proprietary text; control characters are refused (GS excepted)

### When a text is GS1: evidence first

A GS1 field is read only with proof that the text is GS1. `DecodedScan.gs1Evidence` is true with:

- a GS1 symbology identifier (`]C1`, `]d2`, `]Q3`, `]e0` to `]e2`)
- a separator: a leading GS (FNC1), or GS or `<GS>` further on after a known AI; `|` or `~` when the text also starts like an element string (`01`, `02`, `00`, `310x`, a dated `11`, `13`, `15` to `17`, or `10` and a lot)
- the parenthesised form (`(10)245`)
- a GS1 Digital Link
- AI 01 or 02 carrying a GTIN with a valid check digit in the element string

Without it, a text that begins like an AI (10, 11, 13, 15, 17, 21, 30, 37, 310x...) is a proprietary code: kept whole, no lot, date or weight, and its alias key is the raw text, remembered like any supplier code. `10245` is the code `10245`, not lot `245`. This includes `01` followed by a wrong check digit. An alias stored raw by an earlier version still matches.

A text of exactly 8, 12, 13 or 14 digits is a GTIN before anything else (check digit refused if wrong). The camera decoder prefixes the symbology identifier; a hand scanner should be set to send it (AIM identifier), else a barcode carrying only a lot or a date is not read as such.

### Alias key (`aliasKey`)

The identity remembered for a scan; a lot or a date is never part of it.

| Scan | Key |
| --- | --- |
| GTIN (barcode, GS1, Digital Link) | GTIN-14 |
| In-store EAN-13 beginning with 2 | its exact 13 digits; with a weighed layout, a separate `weighedKey` |
| QR or proprietary text | the raw text |
| GS1 (with evidence) without GTIN | AIs 240, 241, 91 to 99 as `(ai)value`, in AI order; none: no key |
| Rejected scan, bin or ticket QR | no key |

`weighedKey` is the 13 digits with the amount zeroed and the check digit recomputed. It is never the identity: `2000000000015`, `2000000000022` and `2000000000039` share one `weighedKey` and are three codes. A code with no key is never remembered (`rememberable: false`).

## Matching cascade (stop at first match)

1. The exact code for this supplier: a `code_alias` with the same key (or stored raw by an older version), or a reference of this supplier whose GTIN has that key
2. This supplier's article code (`supplierCode`), equal to the scanned text or to AI 240 or 241. Several references: a choice
3. In-store weighed code unknown as such: references of this supplier, sold by weight, whose stored code has the same `weighedKey`. Always a suggestion (`requiresConfirmation`), a choice when several fit
4. Same GTIN on another supplier's reference: product recognized, new supplier reference created after confirmation
5. GTIN found in Open Food Facts: prefilled product sheet to validate (name, brand, allergens, origin)
6. No match: minimal creation form (name, category, sales unit, VAT). The scanned code becomes an alias on validation.

Same GTIN with two pack sizes means two supplier references. Ask for the pack size when the code does not carry it.

### One owner per code

A code or GTIN belongs to one product per supplier. `createSupplierProduct`, `addCodeAlias`, `linkCode` and `createFromScan` refuse another product's code (`code_taken`, naming the owner); `validateDelivery` does not remember it and lists it in `codesNotRemembered`. The same GTIN at another supplier and two pack sizes of one product are allowed. Conflicts made by two offline devices: see `platform.md`, « Code claims ».

### Codes claimed twice (`duplicateCodes()`)

`queries.duplicateCodes()` lists `{ kind: 'code' | 'item_code', code, supplierId, winner, others }`; it reads only and writes nothing.

- `code`: one code held at one supplier by different products, or by two references of one product with the same pack size (two pack sizes are not a conflict). `winner` is the earliest claim, the same on every device.
- A reassignment settles the conflict; only a later claim by another product reopens it.
- `item_code`: one item code claimed by several products (`supplierId` and `supplierProductId` are null).

A `code` conflict is settled with `reassignCode`, which then accepts the current owner as target.

### Correcting a wrong link

`reassignCode({ raw, supplierId, productId, supplierProductId? | newReference?, reason? })` appends `code_alias.reassigned` `{ supplierId, key, fromSupplierProductId, toSupplierProductId, reason, supersedes }`. It takes effect even when this device's clock is behind the link it corrects. It covers aliases and reference GTINs; receipts, lots and stock already recorded stay on their product. Errors: `code_unknown`, `code_same_owner` (unless the code is in conflict), `ambiguous_reference`, `code_not_rememberable`. Item codes are not concerned (`updateProduct`). Convergence: see `platform.md`, « Code claims ».

### Adding a line without confirmation

`scan` returns `complete: true` only when the match is certain (no `requiresConfirmation`) and lot, date (invariant 9), quantity and purchase price are known. Otherwise `missing` lists the fields (`product` when nothing is identified). `proposal.priceFromLastReceipt` marks a price taken from an earlier validated receipt.

A fruit or vegetable (`produce`) with no origin is not complete: `missing` gains `origin`. The origin is the one of the last lot of the product, else `product.defaultOrigin`. No origin is read from codes (AI 422 drives nothing).

An origin typed on a line of the open delivery counts for the next scan of the same goods, so that it adds one pack (D1): same supplier reference, lot and expiry (none equals none), the comparison the desktop uses to pick the line. Lines of another delivery, cancelled or replaced lines do not count. If the matching lines disagree, or one of them has no origin, they give none. Nothing else is relaxed: lot and date stay required (invariant 9) and a suggestion is never complete.

### Removing a line

`removeLine({ deliveryId, lineId, reason? })` appends `delivery.line_cancelled` `{ deliveryId, lineId, reason }` and returns `{ removed }`. The earlier events stay in the log.

- Open deliveries only: `delivery_not_open` once validated (correct the stock instead), `line_not_found` for an unknown or replaced line. A second removal writes nothing (`removed: false`).
- A removed line creates no lot, stock, price, alias or label at validation and does not block it. A delivery with every line removed cannot be validated (`no_lines`).
- Removal wins whatever the arrival order: a late `delivery.line_added` for the same line id, or an edit of the removed line made on another device (`replaces`), stays hidden.
- Removal never undoes a validation. If another device validated the delivery before receiving the removal, the lots, stock, prices, aliases and labels it wrote stand; the line is no longer listed, and the stock is corrected by inventory or loss.
- Every device and the server must run this version: older ones reject the new event.

### A scan while something waits (desktop)

While a line editor, a pack choice or a product form is open, a code is never applied silently nor lost (`Workspace.tsx`, `HeldCodes.tsx`). A code is « unknown » when it has no GTIN, is not a weighed label and matches no reference or bin. In this order:

1. Unknown, one line editor targeted (the focused one, else the only one), proven GS1 with a lot or a date: fills the lot and date of that line.
2. Unknown, not proven GS1, read in the « N° de lot » field: that text is the lot number, exactly as read, nothing cut off (not if it has invalid characters or is too long).
3. The same raw text as the code of an open line: one pack more on that line.
4. Otherwise the code is held: refusal sound, nothing recorded, a banner names it.

Held codes are handled one at a time, oldest first, and never by themselves: « Continuer avec ce code » (once nothing else is open) processes it as a new scan, « Ignorer ce code » drops it, « Utiliser comme n° de lot » (when it was read in that field and the line is still on screen) makes it the lot number as read. A held code blocks validation of the delivery. Held codes are screen state, not events.

### Two devices on one delivery (`deliveryIssues`)

Kilo never removes or merges stock by itself: a sale may already have drawn from it. `queries.deliveryIssues(deliveryId?)` lists the cases on every device, with stable ids, until the goods are put right or a person closes them.

| Code | What happened | What the person does |
| --- | --- | --- |
| `line_not_stocked` | A line of a validated delivery was stocked by no validation (added on another device). No lot, stock or register row: a recall would miss the goods | Check the goods, receive them in a new delivery with the same lot and date, then close |
| `line_changed_not_stocked` | A version of a line was stocked, a change made elsewhere was not | Count the goods; receive the difference in a new delivery, or correct the stock down by inventory or loss, then close |
| `validated_twice` | The delivery was validated on two devices: two sets of lots | Count the goods and set the extra lots right by inventory, then close |
| `line_changed_twice` | Two devices changed one line: both versions are kept | Delivery open: remove the wrong version (the warning goes). Already validated: count, correct the stock, then close |
| `line_removed_but_stocked` | A line removed on one device was stocked by the validation of another, which had not seen the removal. A removal the validating device knew of raises nothing | Check the goods: if they are not there, take the lots shown out by inventory or loss, then close |

`closeIssue({ issueId, note })` appends `issue.settled` `{ issueId, note }`: the author is the event's actor, the note is required (1 to 500 characters). It changes no stock. A delivery warning needs the right to receive, an opening stock one (`openingConflicts`) the manager; a mobile token cannot push the latter. A new fact (another validation, another version) gives a new id, so it is listed again. Errors: `forbidden`, `not_found`, `invalid_input`.

`delivery.validated` records `lines` (line and lot ids). For validations written without it, lots are matched to lines on reference, lot number and date, preferring the same quantity; a removed line only takes a lot no other line can.

## Lot rules

- Packaged goods: lot and DLC or DDM required, blocking at validation (invariant 9).
- Produce without lot number: internal lot from date, supplier and product. Origin, grade and size taken from the last delivery.
- Bulk: scan the bin QR then the parcel to create a bin fill linked to the lot. A new fill closes the previous lot on that bin at the fill date.

## Validation effects

Create lots, stock events, update purchase price, recompute proposed selling price, queue labels.

## Register and recalls

- Query by product, supplier, lot, period. Export PDF and CSV.
- Downward search: from a lot, the sales and dates concerned, remaining quantity in stock and in bins.
- Upward search: from a product sold on a day, the lot and supplier.
- Daily alert for lots reaching DLC minus 3 days (configurable).

## Acceptance (module level)

- A 20-line delivery is entered in under 5 minutes in the simulator scenario.
- 80 percent of lines match automatically on the sample set of real parcels.
- A recalled lot returns its sales list in under 30 seconds on a year of synthetic data.

## Escalation triggers

Any change to the lot or event schema that affects the fiscal chain. Open Food Facts terms or rate limits. A parcel type the decoder cannot handle.
