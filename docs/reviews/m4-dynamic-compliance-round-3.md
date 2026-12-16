# Review: m4-dynamic-compliance, round 3

- Reviewer: reviewer (opus)
- Branch: kilo/m4-dynamic-compliance against origin/claude/vibrant-rubin-wv6b4n
- Commit reviewed: 68c4a62 (fix delta reviewed: 5ae6411..68c4a62)
- Date: 2026-12-16

## Verdict

CHANGES_REQUESTED

R2-F2, R2-F4 and R2-F5 are resolved, and the key replacement is now journaled. R2-F1 is still only partly fixed, and invariant 8 is still broken. With no ticket open, the new UI filter hides a product that another register's sync left out of stock. When the next ticket opens, the tile comes back, greyed, in its old top slot, and the tiles after it shift by one between the cashier's first and second tap. The two new desktop tests still pass when the filter is removed, so they do not test the fix. The code change is about three lines. This was the last review round allowed, so the orchestrator must take this to the human (see question 15).

## Verification run by the reviewer

Fresh worktree at 68c4a62. PostgreSQL 16 was already running, and `KILO_TEST_DATABASE_URL` pointed at the `kilo_test` database. Before the e2e run, no `vite.js preview` process was running. Afterwards none was left.

| Command | Result | Notes |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | pass | |
| `pnpm lint` | pass | |
| `pnpm -r typecheck` | pass | |
| `pnpm exec prettier --check .` | pass | |
| `pnpm --filter @kilo/core test` | pass | 645 passed |
| `pnpm --filter @kilo/design-system test` | pass | 372 passed |
| `pnpm --filter @kilo/db test` | pass | 447 passed, 1 skipped (the known ENV skip) |
| `pnpm --filter @kilo/server test` | pass | 262 passed, PostgreSQL included (migrations 0004 and 0005 on a populated schema) |
| `pnpm --filter @kilo/desktop test` | pass | 289 passed |
| `pnpm -r build` | pass | the desktop bundle contains `softwareVersion??\`0.4.0\`` |
| `node apps/server/dist/verify-archive.js` | exit 2 | usage, as expected |
| `cd analytics && uv run pytest -q` | pass | 147 passed |
| `pnpm e2e --trace off` | pass | 25 passed |

The counts match the test report rerun (`docs/reviews/m4-dynamic-compliance-test.md`).

## Boundaries

There are four non-merge commits in 5ae6411..68c4a62. K-POS-028 (687fa83) changed only `apps/desktop/src/features/pos/`. K-PLT-054 (916d1de) changed only `apps/server/` and `packages/db/`. The orchestrator commits changed only `docs/plans/` (06e9df9) and the test report (68c4a62). No migration that was already applied was modified, so the checksum guard in `migrate.ts` is not affected. I found no boundary violation.

## Round 2 findings

| Finding | Status | Evidence |
| --- | --- | --- |
| R2-F1 [BLOCKER] synced out-of-stock product keeps its slot | partly resolved, see R3-F1 and R3-F2 | `SaleScreen.tsx:493` filters out tiles whose stock is `out` when no ticket is open. Probe A below: with no ticket open, the tile leaves the zone. Probe B: it comes back when the next ticket opens. |
| R2-F2 [MINOR] full scan per push, whole-store reload | resolved | Migration `0005_month_closed_index.sql` adds a partial index on `(store_id, server_seq) WHERE (event ->> 'type') = 'month.closed'`. I ran EXPLAIN ANALYZE on a scratch schema with 300,000 rows. The `monthClosures` query, both literal and as a generic prepared plan, uses `Index Scan using events_month_closed_idx` (0.03 to 0.05 ms, against about 50 ms in round 2). `ensureMonthArchive` now calls `deviceEvents(storeId, deviceId)`. That query is served by the existing `UNIQUE (store_id, device_id, seq)` index. Tests: the repository contract `returns the events of one device only` (memory and PostgreSQL), `builds an archive from the closing device events only` (asserts that `byDevice` is not called), and the PostgreSQL migration test (0004 and 0005 applied, index present). |
| R2-F3 [NIT] archives copied by 0004 keep the old scope | open (NIT, not assigned) | No change. It still deserves a comment in `platform.md` before the first release. |
| R2-F4 [NIT] version held in three places | resolved | `tickets-jet.test.ts` `the root manifest version equals the software version` |
| R2-F5 [NIT] silent failure of the stock recompute | resolved | `commands.ts:373-386` appends a `tech.event` `error` entry (`grid stock recompute failed: <msg>`, cut to 200 characters), and a failure of that write is swallowed. The business event is never undone. Test `a failed stock recompute keeps the loss and writes a JET error (R2-F5)`. |
| Key replacement journal (round 2 question 4) | done | `ensureKey` (`commands.ts:389-430`) writes `device.key_registered` and a `settings_changed` `tech.event`, `device key replaced <old> -> <new>`, in the same `appendMany`. A first key gets no entry, and the same key again adds nothing. Test in `tickets-jet.test.ts`. See question 4 about who is recorded as the actor. |

## Round 1 findings (regression check)

F1 to F11 are unchanged by this delta except for the R2-F1 area. I re-ran my F4 probe from round 2 on 68c4a62, outside the repo, on the db and core sources. After the key and all signatures are stripped and the chain is rehashed, the audit still returns `ok: false` with 4 blocking `signature` items. The F2 and F3 archive tests (retry, per-device archive, legacy route 409), the F5 till-lock tests, F6 (0.4.0 in the bundle and in the db test), F7, F8 and F9 (verify-archive exit codes) all pass in the runs above. Nothing has regressed.

## Acceptance criteria (round 2 fix tasks)

| Task | Criterion | Met | Evidence |
| --- | --- | --- | --- |
| K-POS-028 | with no ticket open, `importRemote` of another device's `stock.moved` that empties a dynamic product removes its tile | behaviour yes, test no | The behaviour holds (probe A). The two new tests in `DynamicZone.test.tsx` (lines 70 and 100) empty the product with `recordInventory(countedQty: 0)` on the other register. That register then writes its own `grid.computed` `stock` event, which arrives with the sync. With the filter removed, all 12 `DynamicZone` tests still pass (R3-F2). |
| K-POS-028 | with a ticket open, the tile stays in place until the ticket is completed, held or cancelled | yes | test line 70 and the existing tests |
| K-POS-028 | invariant 7 property test still passes | yes | the desktop suite |
| K-PLT-054 | closures found without a full scan; archive loads only the closing device | yes | EXPLAIN, contract and archive tests |
| K-PLT-054 | failed `stock` recompute writes a JET `error` | yes | `grid.test.ts` |
| K-PLT-054 | key replacement journaled with both fingerprints | yes | `tickets-jet.test.ts` |
| K-PLT-054 | root version equals `KILO_SOFTWARE_VERSION` | yes | `tickets-jet.test.ts` |

## Invariants

| # | Invariant | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Append-only events with hash chain | ok | The new writes are `tech.event` entries appended through the store. Migration 0005 only creates an index and leaves the triggers and grants on `events` untouched. |
| 2 | Sale never waits on the network | ok | The UI filter is local. The JET error write sits after the business write, and its own failure is swallowed. |
| 3 | Frozen price snapshots | ok | No change in this delta |
| 4 | Scale weight unmodified | ok | No change in this delta |
| 5 | Rounding up, margin at or above target | ok | No change. The golden vectors pass (core and pytest). |
| 6 | FEFO allocation, bulk bin lot | ok | No change in this delta |
| 7 | No grid reorder during open ticket | ok while a ticket is open; see R3-F1 for the shift when it opens | While a ticket is open, the frozen grid does not move (property test and probe B). The shift happens at the moment the ticket opens. |
| 8 | No out-of-stock product in a top slot | violated (two registers, during every ticket) | R3-F1 |
| 9 | Lot and expiry required for packaged goods | ok | Not touched |
| 10 | No deletion path, no customer data | ok | No delete. The migration is additive. |

## Findings

### R3-F1 [BLOCKER] After a sync, the out-of-stock tile comes back in its top slot when a ticket opens

- Where: `apps/desktop/src/features/pos/SaleScreen.tsx:177-180` and `:492-495`. The stock filter is applied only to the rendered list when no ticket is open. `freezeGrid(frozenGrid, open && !!data, liveGrid)` freezes the unfiltered `liveGrid` when a ticket opens, and the filter is skipped (`open ||`) for as long as the ticket stays open.
- Reproduction: a vitest probe in a scratch copy of the repo (saved as `/tmp/claude-0/s/018977975287/scratchpad/m4r3/R3Probe2.test.tsx`), on the standard `makeRig` with a `delivery` grid `[lentilles, tomates]`. Register d2 imports the log and counts tomates at half of its stock. The local register counts tomates at the other half. Each register still has stock, so neither one writes a `grid.computed`. The local register then imports d2's `stock.moved`. Tomates is now at 0, and `currentGrid()` (trigger `delivery`) still lists it.
  - Probe A, no ticket open: the zone shows `[lentilles]`. This is correct.
  - Probe B, same setup, then the cashier taps the lentilles tile (index 0). The ticket opens and the zone becomes `[tomates (data-stock=out), lentilles]`. Tomates is back at index 0, and lentilles moved to index 1 under the cashier's finger.
- Expected: invariant 8 and the spec (« Stock nul : tuile retirée de la zone dynamique », never in a top slot). Also no tile shift between two taps of the same ticket.
- Actual: the out-of-stock product takes a top slot again in every ticket until the next grid recompute (next opening, delivery or nightly run), and each ticket starts with a visible shift of the grid.
- Suggested fix: filter before freezing. Compute `const liveShown = liveGrid.filter((g) => byId.get(g.productId)?.stockState !== 'out')` (memoised on `data`), pass `liveShown` to `freezeGrid` and to `shownGrid`, and drop the `open ||` filter at line 493. The frozen grid then starts from what the cashier saw. A product that runs out during the ticket stays in place, greyed, as it does today.

### R3-F2 [MAJOR] The K-POS-028 tests do not exercise the fix

- Where: `apps/desktop/src/features/pos/DynamicZone.test.tsx:70-116`.
- Reproduction: in a scratch copy, delete the line `.filter((g) => open || byId.get(g.productId)?.stockState !== 'out')` from `SaleScreen.tsx` and run `vitest run src/features/pos/DynamicZone.test.tsx`. All 12 tests pass. My split-depletion probes A and B both fail.
- Cause: the tests empty the product with `recordInventory({ countedQty: 0 })` on the other register. That register's `emit` runs `dropOutOfStockTiles`, which appends a `grid.computed` `stock` event without the product, and that event is imported with the `stock.moved`. The data side removes the tile, not the UI filter. R2-F1 is about a split depletion, where no register writes a grid event.
- Expected: a test where the synced events contain no `grid.computed` (assert this, or assert that `currentGrid()` still lists the product), and the tile leaves the zone with no ticket open. A second test then opens a ticket and asserts that the tile stays absent and the order does not change (this covers R3-F1). Both must fail when the filter is removed.

### R3-F3 [MINOR] The key replacement entry is attributed to the next command's user, not to the manager who replaced the key

- Where: `apps/desktop/src/app/services.tsx:366-371` creates the key. `packages/db/src/kilo/commands.ts:389-430` (`ensureKey`) journals it with `actor` at the next command (« enregistrée au prochain ticket », `fr.ts:872`).
- Detail: a manager confirms the new key in Conformité, but the `device.key_registered` event and the `device key replaced` JET entry carry the actor of the next command, often a cashier ringing up a sale. The JET therefore does not show who authorised a key change. This does not change behaviour, but it matters for the fiscal trail. Registering the key at once, as the manager, from the Conformité confirmation would close it. This depends on the answer to question 4.

### R3-F4 [NIT] Migration 0005 builds the index without `CONCURRENTLY`

- Where: `apps/server/migrations/0005_month_closed_index.sql`. The runner wraps each file in a transaction, so `CONCURRENTLY` is not available, and the build blocks writes to `events` for its duration. This does not matter before the release. Later index migrations on a large log need a non-transactional path.

## Fix tasks

| ID | Owner | Model | Closes | Acceptance command |
| --- | --- | --- | --- | --- |
| K-POS-029 | frontend-builder | sonnet | R3-F1, R3-F2 | `pnpm --filter @kilo/desktop test && pnpm e2e --trace off`. New `DynamicZone.test.tsx` cases built by split depletion: two registers each remove half of a grid product's stock, and the test asserts that the imported events contain no `grid.computed`. (a) With no ticket open, the tile leaves the zone. (b) After that, tapping another dynamic tile opens a ticket, the out tile stays absent and the zone order equals the order before the tap. (c) With a ticket already open, the tile stays in place, greyed, until the ticket is completed, held or cancelled. Removing the stock filter must make (a) and (b) fail. The invariant 7 property test still passes. |

R3-F3 waits for the answer to question 4. R3-F4 and R2-F3 can be handled when convenient.

## Probes run

- Two registers, split depletion, UI (R3-F1): probes A and B above, run in a scratch `git worktree` outside the repo tree, removed afterwards. A passes. B shows the out tile back at index 0 once a ticket opens.
- Mutation (R3-F2): with the filter removed in the scratch copy, the 12 `DynamicZone` tests pass and probes A and B fail.
- Round 2 data probe re-run on 68c4a62: after the split sync, `stockFlags().lent === 'out'` and `currentGrid()` is still `opening` with `lent`. This is expected, because the fix is on the UI side. The F4 probe still returns `ok: false` with 4 blocking signature items.
- Migration 0005: applied 0001 and 0005 to a scratch schema with 300,000 events, then EXPLAIN ANALYZE as above. The schema was dropped afterwards.
- Key replacement: read `ensureKey` and `techFor`. No duplicate journal entry is written: `techFor` has no case for `device.key_registered`. The fingerprint is the first 8 hex characters of the SHA-256 of the canonical public JWK (`crv`, `kty`, `x`, `y`). No other screen shows this fingerprint today.
- Design system: the delta adds no UI element. It only adds a filter in `SaleScreen.tsx`, so it has no visual values to check.

## Open questions for the human (fiscal, NF525 and process)

Round 1 items 3, 4, 6, 7 and 8 have orchestrator defaults built into the code (D-F3 to D-F9). Please confirm or change them.

1. Closures (plan decision 1): calendar fiscal year. A month closes only once it is over and needs a Z for every day with activity. A year needs all 12 months, empty ones included. A late Z after the month closure is refused, with no way out.
2. Signatures (plan decision 2): ECDSA P-256 per register, non-extractable key in IndexedDB, no recovery. One chain for tickets and refunds, one for closures (which sign `headHash`). Fingerprints are 8 hex characters for signatures and for keys (the key fingerprint is new in K-PLT-054: SHA-256 of the canonical public JWK). Confirm the formats with the certification body.
3. D-F4: no legacy exception. Every ticket, refund and closure must be signed, and an unsigned one fails the audit. Confirm (correct for a pre-release product with no production data).
4. D-F5 and key replacement: the till is closed when the key cannot be loaded, and any manager can create a new key from Conformité after one confirmation. The replacement is now journaled in the JET with the old and new fingerprints, but it is attributed to whoever runs the next command (R3-F3). Should the manager who confirmed be recorded, and does a replacement need a second approval?
5. JET entries are hash-chained but not signed, and the JET has no closure or archive of its own. Is this enough for NF525?
6. D-F3: one archive per register and month, cumulative from seq 1, built when the closure reaches the server. The server private key is stored in clear in PostgreSQL with no rotation (encryption at rest or a KMS?). The retention period is still open.
7. D-F9: `verify-archive` exits 3 (« origine non vérifiée ») without the server public key. Confirm this verification procedure.
8. D-F6: the root `package.json` version (0.4.0) is printed on receipts and recorded in the JET. Which scheme does certification need (certified major version, build id)?
9. Duplicates (plan decision 8): every reprint is a numbered duplicate and reprints the legal mentions in force at the time of the sale.
10. Grand totals are per register. A register's net total can go below zero after it refunds another register's sales.
11. Outdated weighed label (plan decision 4): the current price is charged, which can be above the printed price. Confirm, or charge the lower of the two.
12. Store setup: only the store name blocks. SIRET, address and VAT number are advisory.
13. Audit coverage: a missing seq on the server is blocking. Two things cannot be detected locally: truncating the end of a local chain, and replacing a register's key and re-signing its local history (a key registration is self-asserted in the chain). Only the server copy and the signed archives anchor the history. Confirm this is acceptable for the audit procedure.
14. No training mode in the MVP (plan decision 8).
15. Process: this was the last review round allowed, and one BLOCKER is left (R3-F1, with its test gap R3-F2). The fix is small and well bounded. Do you authorise a fourth fix-and-review round for K-POS-029, or do you want to review the fix yourself during the final human review?
