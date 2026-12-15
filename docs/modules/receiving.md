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

## Matching cascade (stop at first match)

1. Exact code in `code_alias` for this supplier
2. Same GTIN on another supplier's reference: product recognized, new supplier reference created after confirmation
3. GTIN found in Open Food Facts: prefilled product sheet to validate (name, brand, allergens, origin)
4. No match: minimal creation form (name, category, sales unit, VAT). The scanned code becomes an alias on validation.

Same GTIN with two pack sizes means two supplier references. Ask for the pack size when the code does not carry it.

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
