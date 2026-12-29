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

### When a text is GS1

A leading GS, or a GS1 symbology identifier (`]C1`, `]d2`, `]Q3`) before a known AI, is enough. Without them the text must start with one of:

- `01` or `02` and 14 digits, `00` and 18 digits, `310x` and 6 digits
- `11`, `13`, `15`, `16` or `17` and a valid YYMMDD date
- `10` and a lot of 1 to 20 characters that begins with a letter or digit and has no space
- a known AI, with a real GS or `<GS>` further on

Anything else is a proprietary code (`10-ABC` is not lot `-ABC`).

### Alias key (`aliasKey`)

The identity remembered for a scan; a lot or a date is never part of it.

| Scan | Key |
| --- | --- |
| GTIN (barcode, GS1, Digital Link) | GTIN-14 |
| In-store EAN-13 beginning with 2 | its exact 13 digits; with a weighed layout, a separate `weighedKey` |
| QR or proprietary text | the raw text |
| GS1 without GTIN | AIs 240, 241, 91 to 99 as `(ai)value`, in AI order; none: no key |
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

### Correcting a wrong link

`reassignCode({ raw, supplierId, productId, supplierProductId? | newReference?, reason? })` appends `code_alias.reassigned` `{ supplierId, key, fromSupplierProductId, toSupplierProductId, reason }`. It covers aliases and reference GTINs; receipts, lots and stock already recorded stay on their product. Errors: `code_unknown`, `code_same_owner` (unless the code is in conflict), `ambiguous_reference`, `code_not_rememberable`. Item codes are not concerned (`updateProduct`). Convergence: see `platform.md`, « Code claims ».

### Adding a line without confirmation

`scan` returns `complete: true` only when the match is certain (no `requiresConfirmation`) and lot, date (invariant 9), quantity and purchase price are known. Otherwise `missing` lists the fields (`product` when nothing is identified). `proposal.priceFromLastReceipt` marks a price taken from an earlier validated receipt.

A fruit or vegetable (`produce`) with no origin is not complete: `missing` gains `origin`. The origin is the one of the last lot of the product, else `product.defaultOrigin`. No origin is read from codes (AI 422 drives nothing).

### Removing a line

`removeLine({ deliveryId, lineId, reason? })` appends `delivery.line_cancelled` `{ deliveryId, lineId, reason }` and returns `{ removed }`. The earlier events stay in the log.

- Open deliveries only: `delivery_not_open` once validated (correct the stock instead), `line_not_found` for an unknown or replaced line. A second removal writes nothing (`removed: false`).
- A removed line creates no lot, stock, price, alias or label at validation and does not block it. A delivery with every line removed cannot be validated (`no_lines`).
- Removal wins whatever the arrival order: a late `delivery.line_added` for the same line id, or an edit of the removed line made on another device (`replaces`), stays hidden.
- Removal never undoes a validation. If another device validated the delivery before receiving the removal, the lots, stock, prices, aliases and labels it wrote stand; the line is no longer listed, and the stock is corrected by inventory or loss.
- Every device and the server must run this version: older ones reject the new event.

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
