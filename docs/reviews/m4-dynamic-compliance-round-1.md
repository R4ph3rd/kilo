# Review: m4-dynamic-compliance, round 1

- Reviewer: reviewer (opus)
- Branch: kilo/m4-dynamic-compliance against origin/claude/vibrant-rubin-wv6b4n
- Commit reviewed: 66c7312
- Date: 2026-12-16

## Verdict

CHANGES_REQUESTED

Every suite and the e2e pass, and most of the fiscal work is sound. Two problems remain. An out-of-stock product stays in the dynamic zone until the next recompute, which breaks invariant 8 and the spec (« Stock nul : tuile retirée de la zone dynamique »). The fiscal archive and the audit also have three gaps that need fixing before the compliance audit can count as clean.

## Verification run by the reviewer

All runs are on a fresh worktree at 66c7312. PostgreSQL 16 was already running, with `KILO_TEST_DATABASE_URL` set. Port 4173 was free before the e2e run, and no preview server was left behind.

| Command | Result | Notes |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | pass | |
| `pnpm lint` | pass | |
| `pnpm -r typecheck` | pass | |
| `pnpm exec prettier --check .` | pass | |
| `pnpm --filter @kilo/core test` | pass | 645 passed |
| `pnpm --filter @kilo/design-system test` | pass | 372 passed |
| `pnpm --filter @kilo/db test` | pass | 439 passed, 1 skipped (the known ENV skip `synthetic.test.ts`) |
| `pnpm --filter @kilo/server test` | pass | 241 passed, PostgreSQL included |
| `pnpm --filter @kilo/desktop test` | pass | 277 passed |
| `pnpm -r build` | pass | |
| `cd analytics && uv run pytest -q` | pass | 147 passed |
| `pnpm e2e --trace off` | pass | 25 passed, including `m4-acceptance.spec.ts` (a) to (f) and `compliance.spec.ts` |

## Boundaries

I mapped every non-merge commit to its task and owner. Backend tasks stayed in `packages/core`, `packages/db` and `apps/server`. Frontend tasks stayed in `apps/desktop/src` and `apps/desktop/e2e`; the plan assigns the e2e files to frontend-builder, as in M2 and M3. The design-system tasks stayed in `packages/design-system` and `docs/design-system`. build-agent changed only configs, manifests and CI (K-PLT-042, K-PLT-044). analysis-agent changed only `analytics/`. I found no boundary violation.

## Acceptance criteria

| Task | Criterion | Met | Evidence |
| --- | --- | --- | --- |
| K-ANA-005 | 100+ scoring vectors with the listed kinds; `closing_vectors.json` | yes | 134 scoring and 22 closing vectors; pytest 147 passed |
| K-POS-021, 021b | scoring, `selectDynamic`, `lowStock`, vectors exact, invariant 8 and determinism properties | yes | core `pos/score` tests |
| K-PLT-035, 035b | additive event types with guards, grand totals, closure totals, canonical forms, Signer/Verifier, tamper tests | yes | core `fiscal/*.test.ts`, closing golden test |
| K-DSY-014, 015 | optional `oldPrice`, `marker`, `ean13` without `itemCode`, `AuditCheckRow`, `AuditList`, INDEX | yes | design-system tests; INDEX.md lines 49 to 50 |
| K-POS-022 | grid inputs, params as settings, `grid.computed` replay, `stockFlag`, under 500 ms | yes | `db/kilo/grid.test.ts` |
| K-PLT-036 | Z grand totals, signed month and year closures, refusals, device key, late Z refused | yes | `db/kilo/closures.test.ts`; code read of `closure-commands.ts` and `pos-commands.ts` closeDay |
| K-PLT-037 | audit checks and tamper cases are blocking | partly | tamper, delete, reorder, forge and total tests pass. Stripping signatures and keys still passes the audit (F4) |
| K-PLT-038 | archive at month closure, append-only, download, offline verify, tampered fails | partly | `server/archive.test.ts` passes. A failed build is never retried (F2), and later devices of the month are never archived (F3) |
| K-PLT-039 | `storeSetup()`, empty name refused, no fallback name, `store_not_configured` | yes | `store-setup.test.ts`. There is no db `openRegister`; the UI gate in `App.tsx` `Section` plays that role, as the brief allows |
| K-PRC-015, 017 | reprints queued, outdated label at the current price, M3 follow-ups | yes | `prices-everywhere.test.ts`, `pricing.test.ts`, `labels.test.ts` |
| K-POS-023 | dynamic zone, Rupture, low stock, recompute triggers, invariant 7 property, Retours marker | no | invariant 8 and the spec are broken between recomputes (F1) |
| K-PLT-041 | signed tickets and refunds, fingerprint, DUPLICATA, JET, audit of ticket signatures | yes | `tickets-jet.test.ts`, `audit.test.ts` |
| K-PLT-040, 045 | Conformité screen, closures with confirmation, archives, guided setup, production signer | yes | `features/compliance/*.test.tsx`, `signer.test.ts`, e2e `compliance.spec.ts` and (c), (d) |
| K-POS-025 | Caisse dynamique settings, product threshold, every change in the JET | partly | product threshold changes are not journaled (F7) |
| K-PRC-016, 018 | labels to replace, outdated label warning, « aucun », `ean13` | yes | desktop tests, e2e (e) |
| K-PLT-042, 043, 044, 046, 047 | runnable server dist and smoke, ticket document fields, timeouts, settings at a date, faithful duplicates | yes | build, CI step, core and db tests |
| K-POS-024 | e2e (a) to (f) | yes | 6/6. The archive server is stubbed in (c); the server side is covered by `archive.test.ts` |

## Invariants

| # | Invariant | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Append-only events with hash chain | ok | All new writes are new events (`tech.event`, `ticket.duplicated`, `grid.computed`, `month.closed`, `year.closed`, `device.key_registered`). The server archive tables refuse UPDATE, DELETE and TRUNCATE by trigger (`0003_archives.sql`). Weaknesses of the audit are listed under F4. |
| 2 | Sale never waits on the network | ok | Signing is local WebCrypto. The grid recompute is a local append. The archive is built server side, and its failure never fails a push. |
| 3 | Frozen price snapshots | ok, with a human decision | Tickets keep their snapshots. An outdated weighed label is charged at the current price (plan decision 4, default taken). The ticket itself stays frozen. |
| 4 | Scale weight unmodified | ok | An outdated label uses the printed `netGrams` from the print record, unchanged (`pos-commands.ts` `label_price` branch). |
| 5 | Rounding up, margin at or above target | ok | Pricing tests and the 116 vectors pass. K-PRC-015 added tolerance-edge tests. |
| 6 | FEFO allocation, bulk bin lot | ok | No change to allocation. The grid uses the DLC of the latest bin fill (`grid.test.ts:165`). |
| 7 | No grid reorder during open ticket | ok | `freezeGrid` and `shownGrid` in `model.ts`, the property test in `DynamicZone.test.tsx:191`, e2e (b) |
| 8 | No out-of-stock product in a top slot | violated | F1 |
| 9 | Lot and expiry required for packaged goods | ok | Not touched. Receiving tests still pass. |
| 10 | No deletion path, no customer data | ok | No delete command. The JET records user ids and never PINs. Archives contain no customer data. |

## Findings

### F1 [BLOCKER] An out-of-stock product keeps its dynamic-zone slot until the next recompute

- Where: `apps/desktop/src/features/pos/SaleScreen.tsx:488-490` (the dynamic tiles are filtered on price only); recompute triggers `opening`, `delivery` and `nightly` only (`packages/db/src/kilo/grid.ts` `GRID_TRIGGERS`); the test that locks in the behaviour is `apps/desktop/src/features/pos/DynamicZone.test.tsx:58`.
- Reproduction: run the test at `DynamicZone.test.tsx:58`. No ticket is open. `recordInventory(countedQty: 0)` makes a dynamic product run out, and the test asserts that the tile stays in place (`expect(dynIds(zone)).toEqual(before)`). In use, a best seller that sells out at 11:00 keeps its top dynamic slot, greyed « Rupture », until the next opening, delivery or nightly recompute.
- Expected: spec Module 2 says « Stock nul : tuile retirée de la zone dynamique » and « Un produit en rupture n'occupe jamais une place de tête ». `docs/modules/pos.md:31` says the same, as does CLAUDE.md invariant 8. Invariant 7 only forbids changes while a ticket is open, so the tile must leave the zone at the next moment with no open ticket.
- Actual: the tile stays all day. The K-POS-023 brief asked for this ("stays in place (invariant 7)"), but that reading of invariant 7 goes beyond its wording and contradicts the spec.

### F2 [MAJOR] A failed archive build is never retried

- Where: `apps/server/src/app.ts:332-346`.
- Reproduction: by code reading. The archive is built only for the `month.closed` events in the current push body. The sync engine pushes only unpushed events (`packages/db/src/sync/engine.ts:156`, `ownAfter(pushedSeq)`), so once a push carrying `month.closed` is accepted, that event is never sent again. If `ensureMonthArchive` throws on that push (a transient database error, for example), the error is logged and the month has no archive, permanently. No other path builds one: `ensureMonthArchive` is called only from that loop.
- Expected: the comment says "it is logged and retried on the next push". The archive is a fiscal deliverable, so it must eventually exist.
- Actual: there is no retry. The comment is wrong.

### F3 [MAJOR] With two registers, the second register's month is never fully archived

- Where: `apps/server/src/archive.ts:65-67` (one archive per store and month, and the first one wins); `packages/core/src/fiscal/archive.ts` `selectArchiveEvents`.
- Reproduction: by code reading. Registers A and B belong to one store, and month closures are per device. A closes March first, so the archive is built from what the server holds at that moment. It contains A's chain up to A's closure, and B's events dated in March that were already synced. When B later pushes its own `month.closed`, and any March events it had not yet synced, `findArchive(store, '2026-03')` returns the existing archive. B's closure and late events are never archived.
- Expected: each closed month of each register is in a signed archive. The plan describes one archive per closed month, the store model allows several devices, and the event chains, ticket numbering and closures are all per device.
- Actual: the archive covers the first register to close and whatever else happened to be synced. Fix options are an archive per device and month, or an archive that waits until every device that sold in the month has closed it. A human decision is needed (see the questions).

### F4 [MAJOR] Stripping the signatures and the key registration still passes the chain audit

- Where: `packages/core/src/fiscal/audit.ts` `checkSignature` (an unsigned record is only a warning when the device has no earlier key) and the summary warning at the end of `auditEvents`.
- Reproduction: run a probe outside the repo through vitest on the db sources. Sell three signed tickets and close the Z with `SimulatedSigner`, then remove `device.key_registered`, delete `signature` and `prevSignature` from every ticket and the Z, and renumber and rehash the chain. `auditEvents(...)` then returns `ok: true` with two warnings: "4 record(s) written before a key was registered carry no signature" and a headHash warning. The SHA-256 hash chain uses no secret, so anyone with write access to the local database can rewrite history this way. The signatures are the only protection, and the audit accepts their absence.
- Expected: the audit is the compliance evidence (phase 4 exit criterion). Once signing exists, unsigned fiscal records should be blocking, apart from legacy records the human explicitly accepts.
- Actual: dropping the signatures only lowers the result to a warning. One fix: treat an unsigned ticket, refund or closure as blocking unless it is dated before a fixed signing start date, or comes before the first M4 `software_version` JET entry of its device. The legacy cut-off needs a human decision.

### F5 [MINOR] The till keeps selling unsigned tickets when the signing key cannot be loaded, without saying so at the till

- Where: `apps/desktop/src/app/signer.ts` `loadOrCreateSigner` (returns null on any error); `services.tsx` (`createKilo` without `signer`); `signerState` is only read by the Conformité screen.
- Reproduction: run a probe. A second `createKilo` without a signer on a store whose device key is already registered sells a ticket, and the audit then reports "unsigned although the device key is registered" as blocking.
- Expected: either the till warns and the manager is told, or a new key is generated and registered. This is a human decision.
- Actual: sales continue silently, and every ticket fails the audit afterwards. Month closures are refused (`signer_required`).

### F6 [MINOR] Receipts and the JET carry software version « 0.0.0 »

- Where: `packages/db/src/kilo/version.ts` (`KILO_SOFTWARE_VERSION = '0.0.0'`, tied to `package.json`); the desktop `createKilo` call passes no `softwareVersion`.
- Expected: a real version, because NF525 needs the version on receipts and its changes in the JET to identify the build that was audited.
- Actual: every receipt prints « version 0.0.0 », and the JET never records a version change.

### F7 [MINOR] Product low-stock threshold changes are not in the JET

- Where: `packages/db/src/kilo/commands.ts` `saveLowStockThreshold` emits `product.updated`, which `techFor` does not journal.
- Expected: the K-POS-025 acceptance says "Every change is a settings event recorded in the JET".
- Actual: the dynamic parameters are journaled, the product threshold is not, and no test covers it.

### F8 [MINOR] English audit messages in the French Conformité screen

- Where: `apps/desktop/src/features/compliance/AuditPanel.tsx` `rowOf` shows the core `AuditItem.message` texts (English) as technical detail.
- Expected: UI strings through i18n keys, fr-FR. A French explanation comes first, so the impact is limited, but a manager or inspector sees text such as "ticket number 5 after 3 (expected 4)".
- Actual: mixed languages.

### F9 [MINOR] `verify-archive` without `--key` reports « archive valid » for an archive signed by any key

- Where: `apps/server/src/verify-archive.ts` `main`. Exit code 0 and `ok: true` when the embedded key verifies its own signature.
- Expected: offline verification proves that the server produced the archive. Anyone can generate a key and sign a forged archive that passes without `--key`. The note line helps, but the exit code says valid.
- Actual: integrity is checked, but origin is not, unless `--key` is passed. Exit with a distinct code, or require the key. This needs a human decision for the verification procedure.

### F10 [MINOR] Module docs not updated for M4

- Where: `docs/modules/platform.md`, `docs/modules/pos.md`.
- Expected: the closures, grand totals, signatures, JET, archive format and verification, audit checks and `grid.computed` contracts are documented for the certification file and for future agents.
- Actual: `platform.md:27` still has the single pre-M4 line.

### F11 [NIT] `loadServerSigner` generates a throwaway ECDSA key pair on every call

- Where: `apps/server/src/archive.ts:21-28`, called per archive and per unauthenticated `GET /v1/server-key`. Cache the signer once it is loaded.

## Fix tasks

| ID | Owner | Model | Closes | Acceptance command |
| --- | --- | --- | --- | --- |
| K-POS-026 | backend-builder | sonnet | F1 (data) | `pnpm --filter @kilo/db test`: a sale, inventory or stock correction that takes a product of the current grid to out of stock appends a `grid.computed` (new additive trigger `stock`) that no longer lists it. Test: the product leaves `currentGrid()` right after the event that emptied it. |
| K-POS-027 | frontend-builder | sonnet | F1 (UI) | `pnpm --filter @kilo/desktop test && pnpm e2e --trace off`: replace `DynamicZone.test.tsx:58` with a test where, with no ticket open, a product that runs out leaves the dynamic zone; with a ticket open it stays until the ticket is completed, held or cancelled; the invariant 7 property test still passes. |
| K-PLT-048 | backend-builder | sonnet | F2, F3, F11 | `KILO_TEST_DATABASE_URL=... pnpm --filter @kilo/server test`: on each push, every `month.closed` held by the server without its archive is (re)built, so a failed build is rebuilt on the next push of any event. The archive scope follows the human answer on F3 (per device and month, or after every selling device has closed the month). Tests: a build that throws once is built on the next push; two devices closing the same month are both archived; the signer is cached. |
| K-PLT-049 | backend-builder | sonnet | F4, F7 | `pnpm --filter @kilo/core test && pnpm --filter @kilo/db test`: unsigned tickets, refunds and closures are blocking unless covered by the legacy rule the human picks; the probe scenario (key and signatures stripped, chain rehashed) is a test that fails the audit. `saveLowStockThreshold` writes a JET `settings_changed` entry, with a test. |
| K-PLT-050 | frontend-builder | sonnet | F5, F8 | `pnpm --filter @kilo/desktop test`: when `signerState` is `unavailable`, the till follows the human answer (warning `Banner` at the sale screen for a manager, or a blocked till); audit items show French text through i18n keys per check, with the core message kept only as an expandable technical detail. |
| K-PLT-051 | build-agent | sonnet | F6 | `pnpm -r build && pnpm --filter @kilo/db test`: a real version (for example from the root `package.json` or the release tag) reaches `KILO_SOFTWARE_VERSION` and the desktop `createKilo`; the version test still passes. |
| K-PLT-052 | backend-builder | haiku | F9 | `pnpm --filter @kilo/server test`: without `--key`, `verify-archive` exits with a code different from 0 and 1 (for example 3, "valid but key not trusted"), per the human answer. |
| docs | orchestrator | opus | F10 | Update `docs/modules/platform.md` and `pos.md` with the M4 contracts (or delegate to the owning agent). |

## Probes run

- Signature downgrade (F4): three signed tickets and a signed Z, then the key event and all signature fields removed and the chain renumbered and rehashed. The audit returns `ok: true` with two warnings.
- Tail truncation: removing the last ticket of an open day from the local log gives `ok: true` with no item. This is inherent to an unanchored hash chain; only the server copy or the archive can show it. It goes to the human packet, not to a fix task.
- Sale without signer after key registration (F5): the audit reports one blocking `signature` item.
- Archive retry and multiple registers (F2, F3): by code reading of `app.ts`, `archive.ts`, `selectArchiveEvents` and `sync/engine.ts` `unpushed`.
- Design system: grepped the added lines in `apps/desktop/src` for hex and rgb colours, pixel literals, inline styles and raw `button`, `input`, `select` and `textarea`. The only hit is a raw `button` in `fiscal-wiring.test.tsx`, a test harness, so it is acceptable. `className` uses only type-scale utility classes (`caption`, `heading`, `title`), which RULES R-E2 allows. `AuditCheckRow` and `AuditList` are in INDEX.md, and their CSS uses tokens only.
- Server endpoints: archive and audit routes validate `storeId` and `month` by pattern, and the device routes use `identity.storeId` rather than the path parameter. Archive tables are insert-only by trigger and grant.
- I did not run mutation tests: that would mean editing product code. I spot-read the assertions in `db/kilo/audit.test.ts`, `closures.test.ts` and `DynamicZone.test.tsx`; they assert the blocking items and the exact checks.

## Open questions for the human (fiscal and NF525)

The plan's orchestrator decisions paragraph already lists several of these. I add the ones found in review.

1. Closures (decision 1): the fiscal year is the calendar year. A month closes only once it is over, and only days with activity need a Z. A year closure needs all 12 months closed, empty months included. A late Z after the month closure is refused, with no way out. Confirm.
2. Signatures (decision 2): ECDSA P-256 per register. The key lives in IndexedDB, is non-extractable and cannot be recovered; a lost key means a new registered key. Tickets and refunds form one signature chain, and closures form a second one that signs `headHash`. The receipt fingerprint is 8 hex characters of the SHA-256 of the signature. Confirm these formats with the certification body.
3. Legacy unsigned records (F4): from which date or software version must every ticket, refund and closure be signed for the audit to pass?
4. Key unavailable at the till (F5): block sales, warn and continue, or generate and register a new key automatically?
5. JET entries are hash-chained but not signed, and there is no JET closure or archive of its own. NF525 commonly asks for a secured JET. Is this enough?
6. Archive (decision 3): the server private key is stored in clear in PostgreSQL, with no rotation. Scope is cumulative from seq 1. The archive is a snapshot at the first `month.closed` ingestion and is per store (F3). Retention is still open. Choose one: an archive per register and month, or one per store once every selling register has closed the month.
7. Offline verification (F9): must `verify-archive` require the server public key?
8. Software version (F6): which versioning scheme appears on receipts and in the JET (the certified major version, a build id)?
9. Duplicates (decision 8): every reprint is a numbered duplicate, including the first print of a ticket that was not printed at the sale, and a duplicate reprints the legal mentions in force at sale time. Confirm.
10. Grand totals are per register, not per store. A register's net grand total can go below zero when it refunds sales made at another register. Confirm.
11. Outdated weighed label (decision 4): the till charges the current price, which can be above the price printed on the bag. The default was taken without an answer. Confirm, or choose the lower of the two.
12. Store setup: only the store name blocks. SIRET, address and VAT number are advisory although French receipts require some of them. Confirm.
13. Audit coverage: a missing seq on the server is blocking (an unsynced event looks like a deletion), and truncating the end of a local chain cannot be detected without the server. Confirm this is acceptable for the audit procedure.
14. No training mode in the MVP (decision 8). Confirm.
