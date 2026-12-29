# K-PLT-151 Catalogue import and opening stock

- Owner: backend-builder, sonnet, wave 2, after K-PLT-150. Paths: `packages/core/`, `packages/db/`, `docs/modules/platform.md`.
- The GeskoPro export format is unknown. Do not invent its columns or claim support for it: the mapping is chosen by the user. No new dependency (CSV only).

## Deliver

1. Core, pure, `packages/core/src/import/`:
   - `parseCsv(bytes)`: UTF-8 with or without BOM, then Windows-1252; separator detected among `;`, `,`, tab; quoted fields and newlines. Every cell stays text: leading zeros are never lost. A barcode in scientific notation (`3,01762E+12`) is an issue, never a guess.
   - `suggestMapping(headers, target)`: suggestions from plain French words, always editable.
   - Row builders for products, suppliers, supplier references with codes, and stock. Decimal comma and point, thousands spaces, prices to micro-euros without floats, VAT 5,5 / 20 / 0,055 to basis points, kg and piece units, French dates. Issues carry file, line, column, code.
   - Missing allergen data is « non renseigné », never « aucun allergène ». If `Product` cannot express it, add an additive field and say so.
   - Unmapped columns are ignored. Columns that look like customer data are never proposed for mapping.
2. Additive `externalRef { source, id }` on supplier, product and supplier reference.
3. Db: `planImport(rows)` dry run, no write: create, update, unchanged, conflict, rejected, each with a reason. Match by `externalRef`, then GTIN, then `itemCode`. A name match is only a proposed conflict, never automatic.
4. `applyImport(plan)`: refuses a plan computed on an older state; batched appends with progress; safe to resume after an interruption by running it again. Updates touch only mapped fields. Current selling prices are recorded as manual prices, without queuing thousands of labels unless asked.
5. `recordOpeningStock`: `stock.moved` with the additive reason `opening`. Bulk and produce get an internal lot. A packaged product without lot and DLC/DDM is not stocked: it goes to `openingStockToComplete()` (invariant 9). Refused when the product already has opening stock from the same source. Negative or zero stock is reported and not written.
6. FISCAL: no ticket, signature, Z or grand total is touched. Verify that audit, monthly archives, backup and restore accept the new reason and fields.

7. Performance: `settleCodes` (`packages/db/src/kilo/codes.ts`, from K-PLT-150) recomputes every claim at each check. Import and event replay of 3,000 products must not become quadratic: measure, then index or settle once per batch, with identical results.
8. K-PLT-160 edits the same packages in parallel (new event `code_alias.reassigned`): additive edits only, no reformatting or moves.

## Acceptance

Core and db tests, typecheck, lint. Tests: second run writes zero events; 3,000 products planned and applied, time reported; interruption then resume without duplicates.
