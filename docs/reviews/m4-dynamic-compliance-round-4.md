# Review: m4-dynamic-compliance, round 4

- Reviewer: reviewer (opus)
- Branch: kilo/m4-dynamic-compliance against origin/claude/vibrant-rubin-wv6b4n
- Commit reviewed: e619101 (fix delta reviewed: 35635da..e619101)
- Date: 2026-12-16

## Verdict

APPROVE

R3-F1 and R3-F2 are resolved. The stock filter now runs on the live grid before it is frozen, so a product emptied by synced events stays out of the dynamic zone when the next ticket opens. The new tests fail when the fix is removed. No BLOCKER or MAJOR finding is left. R3-F3 (MINOR), R3-F4 (NIT) and R2-F3 (NIT) stay open and do not block.

## Verification run by the reviewer

Worktree at e619101. PostgreSQL 16 was already running (I did not start it), with `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test`. Before the e2e run, no `vite.js preview` process was running. Afterwards none was left.

| Command | Result | Notes |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | pass | |
| `pnpm lint` | pass | |
| `pnpm typecheck` | pass | |
| `pnpm exec prettier --check .` | pass | |
| `pnpm test` (core) | pass | 645 passed |
| `pnpm test` (design-system) | pass | 372 passed |
| `pnpm test` (db) | pass | 447 passed, 1 skipped (the known ENV skip) |
| `pnpm test` (server) | pass | 262 passed, PostgreSQL included |
| `pnpm test` (desktop) | pass | 292 passed (289 in round 3, plus 3 new tests). The full suite passed again in a second worktree, and `DynamicZone.test.tsx` passed three runs in a row (15/15). |
| `pnpm build` | pass | |
| `uv run pytest` (analytics) | pass | 147 passed |
| `pnpm e2e --trace off` | pass | 25 passed |

## Finding status

| Finding | Status | Evidence |
| --- | --- | --- |
| R3-F1 [BLOCKER] out tile comes back in its top slot when a ticket opens | resolved | `SaleScreen.tsx:178-185`: `liveGrid` drops tiles whose `stockState` is `out` before `freezeGrid` and `shownGrid` see it. The `open \|\|` filter at the render step is gone (`:497`). I re-ran my round 3 probe (`R3Probe2.test.tsx`) on e619101. Probe A: the tile leaves the zone. Probe B: after a tap on lentilles opens a ticket, tomates is still absent and the zone order equals the order before the tap (`ORDER CHANGED AT TICKET OPEN: false`). In round 3 it came back at index 0. |
| R3-F2 [MAJOR] K-POS-028 tests do not exercise the fix | resolved | New `describe('Zone dynamique, split depletion (R3-F1, R3-F2)')` in `DynamicZone.test.tsx:285-349`. `splitDeplete` takes half of the stock on each of two registers. It asserts that the imported events contain no `grid.computed` and that `currentGrid()` still lists the product. Mutation results are below. |
| R3-F3 [MINOR] key replacement attributed to the next command's user | open (MINOR, waits for question 4) | No change |
| R3-F4 [NIT] migration 0005 without `CONCURRENTLY` | open (NIT) | No change. It matters only after release. |
| R2-F3 [NIT] archives copied by 0004 keep the old scope | open (NIT) | No change. It still needs a comment in `platform.md` before the first release. |
| R2-F1, R2-F2, R2-F4, R2-F5, key journal | resolved, no regression | The delta touches only `SaleScreen.tsx` and `DynamicZone.test.tsx` in product code. Since 35635da, `packages/` and `apps/server/` are unchanged. Their suites pass (counts above). |
| Round 1 F1 to F11 | resolved, no regression | Same reasoning. The archive, till-lock, version and verify-archive tests all pass in the runs above. |

## Mutation check (scratch worktree outside the repo, removed afterwards)

| Mutation in `SaleScreen.tsx` | Result |
| --- | --- |
| `liveGrid` returns the unfiltered tiles (fix removed) | (a), (b) and (c) fail. 12 others pass. |
| File restored to the round 3 version (unfiltered freeze, `open \|\|` render filter) | (b) fails. This is the R3-F1 regression test. |
| Out tiles also dropped while a ticket is open (breaks invariant 7) | (c) and the two K-POS-028 tests fail |

The brief required that (a) and (b) fail when the filter is removed. Both do. The invariant 7 property test (`Property: grid view and recompute`) passes on the unmutated code.

## Acceptance criteria (round 3 fix task)

| Task | Criterion | Met | Evidence |
| --- | --- | --- | --- |
| K-POS-029 | split depletion, synced events have no `grid.computed` (asserted) | yes | `splitDeplete`, `DynamicZone.test.tsx:286-307` |
| K-POS-029 | (a) no ticket open: the tile leaves and the others keep their order | yes | test (a); mutation 1 |
| K-POS-029 | (b) a tap that opens a ticket leaves the tile absent and the order unchanged | yes | test (b); mutations 1 and 2; probe B |
| K-POS-029 | (c) with a ticket already open, the tile stays in place, greyed, until the ticket ends | yes | test (c) covers the hold path. Completion is covered by the existing K-POS-028 test, and cancellation by the earlier dynamic zone tests. |
| K-POS-029 | invariant 7 property test passes; `pnpm --filter @kilo/desktop test && pnpm e2e --trace off` | yes | runs above |

## Invariants

| # | Invariant | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Append-only events with hash chain | ok | Not touched by the delta. The db and server suites pass. |
| 2 | Sale never waits on the network | ok | The filter is local and synchronous. The e2e offline paths pass. |
| 3 | Frozen price snapshots | ok | Not touched |
| 4 | Scale weight unmodified | ok | Not touched |
| 5 | Rounding up, margin at or above target | ok | Not touched. Golden vectors pass (core 645, pytest 147). |
| 6 | FEFO allocation, bulk bin lot | ok | Not touched |
| 7 | No grid reorder during open ticket | ok | The frozen grid is now taken from the filtered live grid, which is the grid the cashier sees. Probe B and test (b) show no shift at ticket open. Test (c) and the property test show no shift during the ticket. |
| 8 | No out-of-stock product in a top slot | ok | The split depletion case is now covered with no ticket open, at ticket open, and after the ticket ends. A product that runs out during an open ticket keeps its slot, greyed « Rupture », until the ticket ends. The orchestrator chose this trade-off with invariant 7 in round 2, and I accept it. |
| 9 | Lot and expiry required for packaged goods | ok | Not touched |
| 10 | No deletion path, no customer data | ok | Not touched |

## Findings

No new findings. The delta adds no UI element, only a filter in a `useMemo`, so there are no visual values or design-system components to check.

## Fix tasks

None. R3-F3 waits for the answer to question 4. R3-F4 and R2-F3 can be handled when convenient.

## Probes run

- Round 3 probe `R3Probe2.test.tsx`, re-run in a scratch worktree on e619101. A passes. B shows no out tile and no order change at ticket open.
- The three mutations listed above, in the same scratch worktree.
- Edge cases checked by reading the code. A product missing from `items` is not dropped by the stock filter. The later `item?.price` filter drops it, as before. A product hidden at ticket open and restocked during the ticket stays hidden until the ticket ends, so nothing moves (invariant 7). It reappears with the next live view.

## Open questions for the human (fiscal and NF525)

Round 1 items 3, 4, 6, 7 and 8 have orchestrator defaults built into the code (D-F3 to D-F9). Please confirm or change them.

1. Closures (plan decision 1): calendar fiscal year. A month closes only once it is over and needs a Z for every day with activity. A year needs all 12 months, empty ones included. A late Z after the month closure is refused, with no way out.
2. Signatures (plan decision 2): ECDSA P-256 per register, non-extractable key in IndexedDB, no recovery. One chain for tickets and refunds, one for closures (which sign `headHash`). Fingerprints are 8 hex characters for signatures and for keys (SHA-256 of the canonical public JWK). Confirm the formats with the certification body.
3. D-F4: no legacy exception. Every ticket, refund and closure must be signed, and an unsigned one fails the audit. Confirm (correct for a pre-release product with no production data).
4. D-F5 and key replacement: the till is closed when the key cannot be loaded, and any manager can create a new key from Conformité after one confirmation. The replacement is journaled in the JET with the old and new fingerprints, but it is attributed to whoever runs the next command (R3-F3). Should the manager who confirmed be recorded, and does a replacement need a second approval?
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
15. Product trade-off between invariants 7 and 8: a product that runs out while a ticket is open keeps its slot, greyed « Rupture », until the ticket ends, then leaves. Confirm this reading of « tuile retirée de la zone dynamique ».
