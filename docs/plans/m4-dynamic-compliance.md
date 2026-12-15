# Plan: M4 Dynamic register and compliance

- Slug: m4-dynamic-compliance
- Date: 2026-12-15
- Branch: kilo/m4-dynamic-compliance
- Status: DRAFT

## Goal

The sales screen shows a dynamic zone of 12 to 18 scored tiles, each with its reason, next to the manager's pinned zone. Out-of-stock products never take a top slot, low stock is flagged, and the grid never moves while a ticket is open. The sales data becomes audit-ready: monthly and annual closures with perpetual grand totals, signed closures and archives, a chain audit anyone can run, and a verifiable archive export. M4 also carries the human decisions taken after M3: the store name is required at setup, prices are up to date everywhere, and the Retours stock-check marker is added. The remaining M3 follow-ups are closed too.

## Spec references

- `docs/specs/mvp-spec.md` "Module 2 : caisse dynamique" (three zones, score, stock rules, grid stability)
- "Conformité réglementaire" (inalterable, secured, archived, conserved; daily and monthly closures; correction tracing; no deletion)
- "Plan de livraison", phase 4: « Caisse dynamique et conformité ». Exit criterion: « Audit de conformité sans écart bloquant ».
- "Critères d'acceptation transverses": recall in under 30 s; no ticket or stock event modifiable, checked automatically on the hash chain
- `docs/modules/pos.md`, `docs/modules/platform.md`, `docs/modules/pricing-labels.md`
- Human answers to the M3 packet (`docs/reviews/m3-pricing-labels-human-packet.md`, "Human answers")

## What already exists (do not rebuild)

- **Pinned zone.** `pos.pinned` setting, pinned tiles on the sale screen, and a sale-screen freeze of the tile order while a ticket is open (`SaleScreen.tsx` `frozen`). The dynamic zone is a placeholder panel (`pos.zone.dynamic.later`).
- **Scoring reference.** `analytics/src/kilo_analytics/scoring.py` with 50 vectors in `scoring_vectors.json` and documented rule interpretations (README "Rule interpretations" 2 to 11). There is no TypeScript scoring yet.
- **Design system.** `ProductTile` with `reason`, `reasonLabel`, `stock: ok|low|out` (Rupture greyed, still tappable), `pinned`; `ReasonTag`; `Dialog` for the out-of-stock sale confirmation.
- **Fiscal base.** A hash chain per device, the Z (`day.closed` with totals, cash count and gap), ticket numbering unbroken per register, server chain verification (`apps/server/src/verify.ts`) and integrity tests. The `month.closed` event type exists, but no command writes it. There are no signatures and no archive (open FISCAL escalation from K-PLT-002).
- **Traceability.** Registre CSV export and lot recall (M1, under 1 s on a year of data).

## Modules involved

- pos: core scoring and zone selection, grid projection and recompute triggers, sale screen dynamic zone, stock rules, Retours marker
- platform: closures, grand totals, signatures, chain audit, archive export and verification, store setup required (FISCAL tasks)
- pricing-labels: prices up to date everywhere, M3 follow-ups
- design-system: `PriceReviewCard` without a current price, `RefundSelector` marker, audit check rows if missing
- analytics: scoring and zone vectors, closure reference totals

## Tasks

| ID | Module | Owner | Model | Depends on | Acceptance (command or test) |
| --- | --- | --- | --- | --- | --- |
| K-ANA-005 | analytics | analysis-agent | sonnet | none | `cd analytics && uv run pytest -q`. Vectors: `scoring_vectors.json` grows to 100+ cases, with these kinds:<br>- stock rules: out of stock excluded, negative stock, low stock flag at the product threshold and at one day of average sales;<br>- zone selection: n from 12 to 18, fewer eligible than n, ties;<br>- cold start at 13, 14 and 15 days;<br>- weekday factor at 56 and 57 days.<br>New `closing_vectors.json`: month and year totals by VAT rate and payment method, and perpetual grand totals, from `sales_day.json` plus refunds and a late Z. Each case carries a rationale. |
| K-POS-021 | pos (core) | backend-builder | sonnet | K-ANA-005 (format; can start on the 50 vectors) | `pnpm --filter @kilo/core test`: `packages/core/src/pos/score.ts` covers popularity (14 days, recent weight, category normalisation, weekday factor), arrival, clearance, cold start, weights and thresholds as parameters, `selectDynamic` with the stock rules, and `lowStock`. All scoring vectors pass exactly. Property tests: an out-of-stock product is never selected (invariant 8); the selection is deterministic for the same inputs. |
| K-PLT-035 | platform (core, FISCAL) | backend-builder | sonnet | none | `pnpm --filter @kilo/core test`. Additive event types with payload guards:<br>- `month.closed` gets VAT and payment totals plus grand totals;<br>- new `year.closed`;<br>- new `device.key_registered`;<br>- new `archive.created`.<br>Core functions: perpetual grand totals, closure totals from tickets and refunds (reproducing `closing_vectors.json`), canonical closure serialisation, and a `Signer`/`Verifier` port with Ed25519 through WebCrypto (no dependency) plus a simulator. Tests: sign, verify, tamper detection. |
| K-DSY-014 | design-system | design-system-agent | sonnet | none | `pnpm --filter @kilo/design-system test`. `PriceReviewCard.oldPrice` becomes optional and shows « aucun » when absent. `RefundSelector` lines take an optional `marker`. `WeighingLabel.itemCode` becomes optional when `ean13` is given. An audit check row (name, status ok, warning or fail, detail) is added unless an indexed component already covers it. INDEX updated, non-breaking (R-M5). |
| K-POS-022 | pos (db) | backend-builder | sonnet | K-POS-021 | `pnpm --filter @kilo/db test`:<br>- the `dynamicGrid(at)` query computes its inputs from sales, deliveries, lot DLC and stock;<br>- store parameters (weights, zone size, thresholds per category class, product low-stock threshold) are settings;<br>- a `grid.computed` event records each recompute (register opening, validated delivery, nightly) with its result, so the grid shown can be replayed;<br>- `RefundableLine.stockFlag` is added for the Retours marker.<br>Performance: computing on the 1-year synthetic store takes under 500 ms. |
| K-PLT-036 | platform (db, FISCAL) | backend-builder | sonnet | K-PLT-035 | `pnpm --filter @kilo/db test`:<br>- each Z carries the perpetual grand totals;<br>- `closeMonth` (only when every day of the month has its Z) and `closeYear` (only after 12 closed months) write signed closures, and refuse a period already closed or one still open;<br>- totals match `closing_vectors.json`;<br>- a device key is generated at pairing or at the next start, its public key is registered by event, and the private key is never exported;<br>- a late Z after a month closure is refused, with a clear error. |
| K-PLT-037 | platform (db and server, FISCAL) | backend-builder | sonnet | K-PLT-036 | `pnpm --filter @kilo/db test && pnpm --filter @kilo/server test`. `auditChain()` (local) and the server audit report each check:<br>- the hash chain per device;<br>- sequence continuity;<br>- unbroken ticket numbering;<br>- every Z matches its tickets;<br>- month and year totals match their days;<br>- closure signatures verify;<br>- corrections are traced (refunds, stock corrections, price changes are events, never edits).<br>Tests tamper with an event, delete one, reorder, forge a signature and break a total; each is reported as blocking. A clean simulated month passes. |
| K-PLT-038 | platform (server, FISCAL) | backend-builder | sonnet | K-PLT-037 | `pnpm --filter @kilo/server test`:<br>- a month archive (JSON lines of events plus a manifest with counts, totals, first and last hash, and the server signature) is created at month closure and stored append-only;<br>- an admin and API download is available;<br>- `pnpm --filter @kilo/server verify-archive <file>` verifies an archive offline;<br>- a tampered archive fails verification. |
| K-PLT-039 | platform (db) | backend-builder | sonnet | none | `pnpm --filter @kilo/db test`:<br>- `storeSetup()` reports the missing items (store name, address, SIRET, VAT number, legal mentions);<br>- saving an empty store name is refused;<br>- the receipt has no fallback name;<br>- `openRegister` and sale validation refuse with `store_not_configured` while the name is missing (human decision). |
| K-PRC-015 | pricing-labels (db) | backend-builder | sonnet | none | `pnpm --filter @kilo/db test`. Prices up to date everywhere (human decision):<br>- a price validation queues reprints of the printed, unsold weighed and repack labels of the product (unsold = no sale line carries that label's code);<br>- a scanned price-embedded label found in the print records is charged at the current price for its printed net weight, flagged `label_price_outdated` when it differs;<br>- a blocked label binds to a validated snapshot when printed, even if validated on another device.<br>M3 follow-ups:<br>- F9: weekly margin counts weighed-label sales and buckets refunds by business day;<br>- R2-F2: tests on the tolerance edge, and the vectors also run through the rounded rule;<br>- R2-F3: the wrong cost in a test comment is corrected;<br>- R2-F4: role check on `fillContainer`;<br>- the logo size is bounded in templates. |
| K-POS-023 | pos (UI) | frontend-builder | sonnet | K-POS-022, K-DSY-014 | `pnpm --filter @kilo/desktop test`:<br>- the dynamic zone shows 12 to 18 `ProductTile`s with their reason chips; the pinned zone is unchanged;<br>- the catalogue shows out-of-stock tiles greyed « Rupture » with the confirmation dialog, and low-stock badges;<br>- the grid is recomputed at register opening, after a validated delivery and nightly (including when the app stays open over midnight), and applied only when no ticket is open, with a property test: random sequences of sales, deliveries and recomputes never change the grid while a ticket is open (invariant 7);<br>- the Retours marker uses `RefundSelector` `marker`;<br>- a line still adds in under 300 ms. |
| K-PLT-040 | platform (UI) | frontend-builder | sonnet | K-PLT-036, K-PLT-037, K-PLT-038, K-PLT-039, K-DSY-014 | `pnpm --filter @kilo/desktop test`:<br>- a « Conformité » screen (manager) shows the chain audit with blocking and warning items, Z history, month and year closures (close actions with confirmation), and archive download;<br>- the store setup step is required: after pairing, or at the next manager sign-in when items are missing, a guided form asks for the store name and legal mentions; until it is done a cashier sees « Configuration du magasin incomplète » and the till cannot open. |
| K-PRC-016 | pricing-labels (UI) | frontend-builder | sonnet | K-PRC-015, K-DSY-014 | `pnpm --filter @kilo/desktop test`:<br>- after a price change, Étiquettes shows the labels to replace;<br>- at the till a scanned outdated label shows « Étiquette périmée : prix actuel appliqué » and the line is charged at the current price;<br>- the review card of a new product shows « aucun »;<br>- shelf weighing passes `ean13` without `itemCode`. |
| K-POS-024 | pos and platform (e2e) | frontend-builder | sonnet | K-POS-023, K-PLT-040, K-PRC-016 | `pnpm e2e --trace off`, with `apps/desktop/e2e/m4-acceptance.spec.ts` covering:<br>- (a) the dynamic zone fills from synthetic history with reason chips, and an out-of-stock product never appears in it;<br>- (b) a delivery validated while a ticket is open changes nothing until the ticket closes, then the grid updates;<br>- (c) a simulated month with daily Z, then month closure, archive download and chain audit with no blocking item;<br>- (d) a store without a name cannot sell until the manager completes setup;<br>- (e) a price change queues label reprints, and a scanned outdated label is charged at the current price;<br>- (f) lot recall lists the sales in under 30 s. |

## Waves

1. **Wave 1 (contracts, reference data, components):** K-ANA-005, K-POS-021, K-PLT-035, K-DSY-014, K-PLT-039 and K-PRC-015, in parallel. Three backend tasks touch `packages/db` (K-PLT-039, K-PRC-015) or core: they edit separate files and merge one after the other.
2. **Wave 2 (data layer):** K-POS-022 and K-PLT-036 in parallel, then K-PLT-037, then K-PLT-038.
3. **Wave 3 (screens):** K-POS-023, K-PLT-040 and K-PRC-016 in parallel, each with its own i18n block.
4. **Wave 4 (acceptance):** K-POS-024, then `/test` and `/review`. The review includes the compliance audit (exit criterion of phase 4).

## Risks and assumptions

- **Fiscal scope.** M4 builds the technical base for certification (closures, signatures, archive, audit). It does not certify. The route (NF525 or the publisher's attestation) is still open, and a certification body may require formats that differ. Every FISCAL task needs your review at the packet.
- **Signatures without a dependency.** Ed25519 is available through WebCrypto in the browser, in Tauri's webview and in Node 22. If a target platform lacks it (older Android webview), that platform falls back to server-side signing at sync, and the audit flags unsigned local closures as a warning.
- **Event schema.** All new events and fields are additive, with payload guards. Existing paired registers generate their key at the next start. No migration rewrites data.
- **Grid replay.** `grid.computed` events make the dynamic zone auditable and reproducible, and they keep the till from recomputing during a sale.
- **Performance.** Scoring a year of history must stay under 500 ms at register opening. The core works on aggregated daily quantities, not raw lines.
- **Legal display rule.** Charging the current price for a label that shows an older price can break the rule that the displayed price is the price charged. See decision 4.

## Decisions needed from the human

| # | Decision | Default if no answer |
| --- | --- | --- |
| 1 | **FISCAL: closures.** | Monthly and annual closures. The fiscal year is the calendar year. Every Z, month and year carries perpetual grand totals. A month closes only when all its days have a Z, and a year only after 12 closed months. After a month closure, a forgotten Z of that month is refused. |
| 2 | **FISCAL: signatures.** | Ed25519 through WebCrypto, with no dependency. Each register gets its own key at pairing; the private key never leaves the device and the public key is registered by event. Closures are signed by the register. Archives are signed by a server key set at install. |
| 3 | **FISCAL: archive.** | One archive per closed month: JSON lines of every event, plus a signed manifest with counts, totals and first and last hash. Created at month closure, stored on the server, downloadable from Conformité, and verifiable offline with a command. Nothing is deleted; retention stays open until the certification body answers. |
| 4 | **Prices up to date vs the label shown.** You asked for prices up to date everywhere. When a bag carries a label printed before a price change, the till charges the current price and warns the cashier, and the reprints are queued at the price change. Charging more than the label shows may break the rule that the displayed price is charged. | Charge the current price with the warning, as you asked. Alternative: charge the lower of the two until the label is replaced. |
| 5 | **Store setup blocking.** | Until the store name and legal mentions are entered, the till does not open and the cashier is told to call the manager. The manager is guided through setup after pairing or at the next sign-in. |
| 6 | **Scoring parameters.** The interpretations chosen in M0 (README "Rule interpretations" 2 to 11) are still unconfirmed. | Keep them. Weights 0.5, 0.3 and 0.2. Dynamic zone of 18 tiles, configurable from 12 to 18. Clearance thresholds 3 days (fresh) and 10 days (dry). Low stock under the product threshold, or under one day of average sales when no threshold is set. Nightly recompute at the first register opening of the day when the app was closed overnight. |
| 7 | **Dependencies.** | None. |

## Definition of done

- All tasks DONE and verified
- `/test` green, including the scoring vectors and the M4 e2e
- `/review` APPROVE, with the compliance audit showing no blocking item
- Human review packet written
