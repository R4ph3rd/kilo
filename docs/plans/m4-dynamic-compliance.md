# Plan: M4 Dynamic register and compliance

- Slug: m4-dynamic-compliance
- Date: 2026-12-15
- Branch: kilo/m4-dynamic-compliance
- Status: APPROVED (human, 2026-12-15, with amendments: default legal mentions proposed and editable; scoring parameters editable in the software; build to NF525 requirements)

## Goal

The sales screen shows a dynamic zone of 12 to 18 scored tiles, each with its reason, next to the manager's pinned zone. Out-of-stock products never take a top slot, low stock is flagged, and the grid never moves while a ticket is open. The sales data becomes audit-ready: monthly and annual closures with perpetual grand totals, signed closures and archives, a chain audit anyone can run, and a verifiable archive export. The fiscal work is built to the NF525 requirements so that the certification audit can start on it. M4 also carries the human decisions taken after M3: the store name is required at setup, prices are up to date everywhere, and the Retours stock-check marker is added. The remaining M3 follow-ups are closed too.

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
| K-PLT-035 | platform (core, FISCAL) | backend-builder | sonnet | none | `pnpm --filter @kilo/core test`. Additive event types with payload guards:<br>- `month.closed` gets VAT and payment totals plus grand totals;<br>- new `year.closed`;<br>- new `device.key_registered`;<br>- new `archive.created`;<br>- new `ticket.duplicated` (a reprint of a receipt);<br>- new `tech.event` for the technical events journal (JET).<br>Core functions: perpetual grand totals, closure totals from tickets and refunds (reproducing `closing_vectors.json`), canonical serialisation of tickets and closures, and a `Signer`/`Verifier` port with ECDSA P-256 and SHA-256 through WebCrypto (no dependency) plus a simulator. Tests: sign, verify, tamper detection. |
| K-DSY-014 | design-system | design-system-agent | sonnet | none | `pnpm --filter @kilo/design-system test`. `PriceReviewCard.oldPrice` becomes optional and shows « aucun » when absent. `RefundSelector` lines take an optional `marker`. `WeighingLabel.itemCode` becomes optional when `ean13` is given. An audit check row (name, status ok, warning or fail, detail) is added unless an indexed component already covers it. INDEX updated, non-breaking (R-M5). |
| K-POS-022 | pos (db) | backend-builder | sonnet | K-POS-021 | `pnpm --filter @kilo/db test`:<br>- the `dynamicGrid(at)` query computes its inputs from sales, deliveries, lot DLC and stock;<br>- store parameters (weights, zone size, thresholds per category class, product low-stock threshold) are settings;<br>- a `grid.computed` event records each recompute (register opening, validated delivery, nightly) with its result, so the grid shown can be replayed;<br>- `RefundableLine.stockFlag` is added for the Retours marker.<br>Performance: computing on the 1-year synthetic store takes under 500 ms. |
| K-PLT-036 | platform (db, FISCAL) | backend-builder | sonnet | K-PLT-035 | `pnpm --filter @kilo/db test`:<br>- each Z carries the perpetual grand totals;<br>- `closeMonth` (only when every day of the month has its Z) and `closeYear` (only after 12 closed months) write signed closures, and refuse a period already closed or one still open;<br>- totals match `closing_vectors.json`;<br>- a device key is generated at pairing or at the next start, its public key is registered by event, and the private key is never exported;<br>- a late Z after a month closure is refused, with a clear error. |
| K-PLT-037 | platform (db and server, FISCAL) | backend-builder | sonnet | K-PLT-036 | `pnpm --filter @kilo/db test && pnpm --filter @kilo/server test`. `auditChain()` (local) and the server audit report each check:<br>- the hash chain per device;<br>- sequence continuity;<br>- unbroken ticket numbering;<br>- every Z matches its tickets;<br>- month and year totals match their days;<br>- closure signatures verify;<br>- corrections are traced (refunds, stock corrections, price changes are events, never edits).<br>Tests tamper with an event, delete one, reorder, forge a signature and break a total; each is reported as blocking. A clean simulated month passes. |
| K-PLT-038 | platform (server, FISCAL) | backend-builder | sonnet | K-PLT-037 | `pnpm --filter @kilo/server test`:<br>- a month archive (JSON lines of events plus a manifest with counts, totals, first and last hash, and the server signature) is created at month closure and stored append-only;<br>- an admin and API download is available;<br>- `pnpm --filter @kilo/server verify-archive <file>` verifies an archive offline;<br>- a tampered archive fails verification. |
| K-PLT-039 | platform (db) | backend-builder | sonnet | none | `pnpm --filter @kilo/db test`:<br>- `storeSetup()` reports the missing items (store name, address, SIRET, VAT number, legal mentions);<br>- saving an empty store name is refused;<br>- the receipt has no fallback name;<br>- `openRegister` and sale validation refuse with `store_not_configured` while the name is missing (human decision). |
| K-PRC-015 | pricing-labels (db) | backend-builder | sonnet | none | `pnpm --filter @kilo/db test`. Prices up to date everywhere (human decision):<br>- a price validation queues reprints of the printed, unsold weighed and repack labels of the product (unsold = no sale line carries that label's code);<br>- a scanned price-embedded label found in the print records is charged at the current price for its printed net weight, flagged `label_price_outdated` when it differs;<br>- a blocked label binds to a validated snapshot when printed, even if validated on another device.<br>M3 follow-ups:<br>- F9: weekly margin counts weighed-label sales and buckets refunds by business day;<br>- R2-F2: tests on the tolerance edge, and the vectors also run through the rounded rule;<br>- R2-F3: the wrong cost in a test comment is corrected;<br>- R2-F4: role check on `fillContainer`;<br>- the logo size is bounded in templates. |
| K-POS-023 | pos (UI) | frontend-builder | sonnet | K-POS-022, K-DSY-014 | `pnpm --filter @kilo/desktop test`:<br>- the dynamic zone shows 12 to 18 `ProductTile`s with their reason chips; the pinned zone is unchanged;<br>- the catalogue shows out-of-stock tiles greyed « Rupture » with the confirmation dialog, and low-stock badges;<br>- the grid is recomputed at register opening, after a validated delivery and nightly (including when the app stays open over midnight), and applied only when no ticket is open, with a property test: random sequences of sales, deliveries and recomputes never change the grid while a ticket is open (invariant 7);<br>- the Retours marker uses `RefundSelector` `marker`;<br>- a line still adds in under 300 ms. |
| K-PLT-041 | platform (db, FISCAL, NF525) | backend-builder | sonnet | K-PLT-036 | `pnpm --filter @kilo/db test`:<br>- every validated ticket and refund is signed by the register in the chain (signature over the canonical ticket, its grand total and the previous ticket signature);<br>- the receipt carries a short signature fingerprint and the software version;<br>- a reprint writes `ticket.duplicated` and prints « DUPLICATA n° k »; the count is kept;<br>- the technical events journal (JET) records sign-in and sign-out, failed PINs, closures, archives, exports, settings changes, software version changes and register errors, chained and never deleted;<br>- the audit (K-PLT-037) checks ticket signatures and the JET chain. |
| K-PLT-040 | platform (UI) | frontend-builder | sonnet | K-PLT-036, K-PLT-037, K-PLT-038, K-PLT-039, K-DSY-014 | `pnpm --filter @kilo/desktop test`:<br>- a « Conformité » screen (manager) shows the chain audit with blocking and warning items, Z history, month and year closures (close actions with confirmation), and archive download;<br>- the store setup step is required: after pairing, or at the next manager sign-in when items are missing, a guided form asks for the store name and pre-fills default legal mentions (receipt footer, VAT mention, returns notice, NF525 software mention) that the manager can change; until the store name is set a cashier sees « Configuration du magasin incomplète » and the till cannot open. |
| K-POS-025 | pos and platform (UI) | frontend-builder | sonnet | K-POS-022, K-PLT-039 | `pnpm --filter @kilo/desktop test`: Réglages gets a « Caisse dynamique » section (manager) to edit the weights, the zone size (12 to 18), the clearance thresholds per category class and the default low-stock rule, with validation and a reset to the defaults; product low-stock thresholds are editable on the product. Every change is a settings event recorded in the JET. |
| K-PRC-016 | pricing-labels (UI) | frontend-builder | sonnet | K-PRC-015, K-DSY-014 | `pnpm --filter @kilo/desktop test`:<br>- after a price change, Étiquettes shows the labels to replace;<br>- at the till a scanned outdated label shows « Étiquette périmée : prix actuel appliqué » and the line is charged at the current price;<br>- the review card of a new product shows « aucun »;<br>- shelf weighing passes `ean13` without `itemCode`. |
| K-POS-024 | pos and platform (e2e) | frontend-builder | sonnet | K-POS-023, K-PLT-040, K-PRC-016 | `pnpm e2e --trace off`, with `apps/desktop/e2e/m4-acceptance.spec.ts` covering:<br>- (a) the dynamic zone fills from synthetic history with reason chips, and an out-of-stock product never appears in it;<br>- (b) a delivery validated while a ticket is open changes nothing until the ticket closes, then the grid updates;<br>- (c) a simulated month with daily Z, then month closure, archive download and chain audit with no blocking item; a receipt shows its signature fingerprint, and a reprint shows « DUPLICATA »;<br>- (d) a store without a name cannot sell until the manager completes setup;<br>- (e) a price change queues label reprints, and a scanned outdated label is charged at the current price;<br>- (f) lot recall lists the sales in under 30 s. |

## Added during the build

| ID | Source | Owner | Model | Acceptance |
| --- | --- | --- | --- | --- |
| K-POS-021b | K-ANA-005 landed after K-POS-021: wire thresholds, partial weights, low stock and reason kinds | backend-builder | sonnet | `pnpm --filter @kilo/core test` with all 134 scoring cases |
| K-PLT-035b | K-ANA-005 landed after K-PLT-035: closing vectors in core | backend-builder | sonnet | closing golden test, 22 cases |
| K-PLT-039b | store name required and fillContainer role broke desktop tests and e2e | frontend-builder | sonnet | desktop tests and e2e green |
| K-PRC-017 | K-PRC-016 escalation: `printQueue()` lacks `reprintOf`; O(n) printed-label lookup | backend-builder | sonnet | `pnpm --filter @kilo/db test` (DONE) |
| K-PRC-018 | frontend follow-up of K-PRC-017: use `printedLabel` and `reprintOf` | frontend-builder | sonnet | desktop tests and e2e green |
| K-PLT-042 | K-PLT-038 needs the `verify-archive` script; first attempt found the built server cannot import `@kilo/core` at runtime (exports point at TS source) | build-agent | sonnet | server dist runs under Node, `verify-archive` exits 2 without argument, CI smoke step |
| K-DSY-015 | K-PLT-040: `AuditCheckRow` needs a list container | design-system-agent | sonnet | design-system tests |
| K-PLT-043 | K-PLT-040: fiscal fields on `TicketDocument` (fingerprint, version, duplicate, mentions) | backend-builder | sonnet | core tests |
| K-PLT-044 | flaky 5 s timeouts in heavy desktop tests | build-agent | haiku | desktop tests twice green |
| K-PLT-045 | K-PLT-040 follow-ups: use AuditList and the new ticket fields, one store form in Réglages, French audit labels per check, duplicate reprints the mentions of the sale time if available | frontend-builder | sonnet | desktop tests and e2e |
| K-PLT-046 | K-PLT-045: no settings history, so duplicates print current mentions | backend-builder | sonnet | db tests |
| K-PLT-047 | faithful duplicates from `saleSettings`; Retours duplicates to the hardware printer | frontend-builder | sonnet | desktop tests and e2e |
| K-POS-026 | review round 1 F1 (data): out of stock leaves the grid | backend-builder | sonnet | core and db tests |
| K-POS-027 | review round 1 F1 (UI) | frontend-builder | sonnet | desktop tests and e2e |
| K-PLT-048 | review round 1 F2, F3, F11: archive retry, per device and month, cached signer | backend-builder | sonnet | server tests |
| K-PLT-049 | review round 1 F4, F7: unsigned records blocking, threshold changes in the JET | backend-builder | sonnet | core, db, server tests |
| K-PLT-050 | review round 1 F5, F8 (+F6 wiring): till closed without a key, French audit items | frontend-builder | sonnet | desktop tests and e2e |
| K-PLT-051 | review round 1 F6: real software version 0.4.0 | build-agent | sonnet | build and db tests |
| K-PLT-052 | review round 1 F9: verify-archive exit 3 without a key | backend-builder | haiku | server tests |
| K-PLT-053 | review round 1 F6 remainder: db and server version | backend-builder | haiku | db and server tests |
| K-PLT-050b | Retours and Clôture locked without a signing key | frontend-builder | sonnet | desktop tests |
| K-POS-028 | review round 2 R2-F1: synced out-of-stock leaves the zone | frontend-builder | sonnet | desktop tests and e2e |
| K-PLT-054 | review round 2 R2-F2, F4, F5, key replacement journaled | backend-builder | sonnet | db, server, core tests |

Orchestrator decisions: scoring weights need not sum to 1 (reference semantics); K-PLT-040 also wires the production signer (`WebCryptoSigner` with a stored key pair) into the desktop `createKilo`. K-PLT-041 chose a ticket signature chain per device separate from the closure chain (closures sign `headHash`); `recordStart()` is explicit and called by the app (K-PLT-040 wires it with the rest of the JET). K-PLT-037 also fixes the `grid.computed` tiebreak reported by K-POS-023. K-PLT-037: empty-period closures carry grand totals forward; `chain.audit` manager action; JET kind `audit` added in K-PLT-038. K-PLT-038 packet items: server private key stored in clear in PostgreSQL (encryption at rest or KMS?), no key rotation, cumulative archive scope (chains from seq 1), archive is a snapshot at closure ingestion, archive failure never fails a push. K-PLT-040 packet items: signing key in IndexedDB with no recovery (a lost key means a new registered key), the app waits for the key before any command, a duplicate prints current legal mentions. Round 1 decisions (NF525-strict defaults, reversible, see briefs/round-1-fixes.md): D-F3 archive per device and month; D-F4 no legacy unsigned records; D-F5 till closed without a signing key, new key from Conformité; D-F9 verify-archive exit 3 without a key; D-F6 version 0.4.0. For the packet: `period_not_ended` refusal (a month or year closes only once it is over); a year closure needs every month closed, empty months included.

## Waves

1. **Wave 1 (contracts, reference data, components):** K-ANA-005, K-POS-021, K-PLT-035, K-DSY-014, K-PLT-039 and K-PRC-015, in parallel. Three backend tasks touch `packages/db` (K-PLT-039, K-PRC-015) or core: they edit separate files and merge one after the other.
2. **Wave 2 (data layer):** K-POS-022 and K-PLT-036 in parallel, then K-PLT-041, then K-PLT-037, then K-PLT-038.
3. **Wave 3 (screens):** K-POS-023, K-PLT-040, K-POS-025 and K-PRC-016 in parallel, each with its own i18n block.
4. **Wave 4 (acceptance):** K-POS-024, then `/test` and `/review`. The review includes the compliance audit (exit criterion of phase 4).

## Risks and assumptions

- **NF525.** Certification is granted by the accredited body (Infocert) after an audit of the software and its documentation; it is a paid process outside the code. M4 builds to the requirements known publicly: inalterability (chained and signed tickets and closures), security, conservation and archiving (signed periodic archives), perpetual grand totals, daily, monthly and annual closures, duplicate marking, and the technical events journal. The official NF525 reference document must be obtained to check every requirement before the audit; the review will list any gap. M4 does not certify. The route (NF525 or the publisher's attestation) is still open, and a certification body may require formats that differ. Every FISCAL task needs your review at the packet.
- **Signatures without a dependency.** ECDSA P-256 with SHA-256 is available through WebCrypto on every target (browser, Tauri webview, Android and iOS webviews, Node 22) and is an algorithm commonly accepted for certified tills.
- **Event schema.** All new events and fields are additive, with payload guards. Existing paired registers generate their key at the next start. No migration rewrites data.
- **Grid replay.** `grid.computed` events make the dynamic zone auditable and reproducible, and they keep the till from recomputing during a sale.
- **Performance.** Scoring a year of history must stay under 500 ms at register opening. The core works on aggregated daily quantities, not raw lines.
- **Legal display rule.** Charging the current price for a label that shows an older price can break the rule that the displayed price is the price charged. See decision 4.

## Decisions needed from the human

| # | Decision | Default if no answer |
| --- | --- | --- |
| 1 | **FISCAL: closures.** | Monthly and annual closures. The fiscal year is the calendar year. Every Z, month and year carries perpetual grand totals. A month closes only when all its days have a Z, and a year only after 12 closed months. After a month closure, a forgotten Z of that month is refused. |
| 2 | **FISCAL: signatures.** | ECDSA P-256 with SHA-256 through WebCrypto, with no dependency. Each register gets its own key at pairing; the private key never leaves the device and the public key is registered by event. Tickets, refunds and closures are signed by the register. Archives are signed by a server key set at install. |
| 3 | **FISCAL: archive.** | One archive per closed month: JSON lines of every event, plus a signed manifest with counts, totals and first and last hash. Created at month closure, stored on the server, downloadable from Conformité, and verifiable offline with a command. Nothing is deleted; retention stays open until the certification body answers. |
| 4 | **Prices up to date vs the label shown.** You asked for prices up to date everywhere. When a bag carries a label printed before a price change, the till charges the current price and warns the cashier, and the reprints are queued at the price change. Charging more than the label shows may break the rule that the displayed price is charged. | Charge the current price with the warning, as you asked. Alternative: charge the lower of the two until the label is replaced. |
| 5 | **Store setup.** DECIDED (human): default legal mentions are proposed and editable. | The store name is required before the till opens; the legal mentions are pre-filled with defaults the manager can change. |
| 6 | **Scoring parameters.** DECIDED (human): editable in the software (K-POS-025). | Keep the M0 interpretations (README "Rule interpretations" 2 to 11) as the defaults. Weights 0.5, 0.3 and 0.2. Dynamic zone of 18 tiles, configurable from 12 to 18. Clearance thresholds 3 days (fresh) and 10 days (dry). Low stock under the product threshold, or under one day of average sales when no threshold is set. Nightly recompute at the first register opening of the day when the app was closed overnight. |
| 7 | **Dependencies.** | None. |
| 8 | **NF525.** DECIDED (human): build to the NF525 requirements. | No training mode in the MVP (NF525 would require it to be marked and kept out of the totals); a receipt reprint is always a marked duplicate. |

## Definition of done

- All tasks DONE and verified
- `/test` green, including the scoring vectors and the M4 e2e
- `/review` APPROVE, with the compliance audit showing no blocking item
- Human review packet written
