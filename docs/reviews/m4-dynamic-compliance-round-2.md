# Review: m4-dynamic-compliance, round 2

- Reviewer: reviewer (opus)
- Branch: kilo/m4-dynamic-compliance against origin/claude/vibrant-rubin-wv6b4n
- Commit reviewed: 3e68fb3 (fix delta reviewed: c50b50a..3e68fb3)
- Date: 2026-12-16

## Verdict

CHANGES_REQUESTED

All eleven round 1 findings are fixed in the code, and I reproduced every suite, the e2e and my round 1 probes. One gap is left in the F1 fix, and it still breaks invariant 8. A product that runs out through events synced from another register keeps its top dynamic slot until the next recompute. I reproduced this with two registers. The fix is small and on the UI side.

## Verification run by the reviewer

Fresh worktree at 3e68fb3. PostgreSQL 16 was already running and `KILO_TEST_DATABASE_URL` pointed at it. Before the e2e run, port 4173 was free and no preview server was running. Afterwards no preview server was left behind.

| Command | Result | Notes |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | pass | |
| `pnpm lint` | pass | |
| `pnpm -r typecheck` | pass | |
| `pnpm exec prettier --check .` | pass | |
| `pnpm --filter @kilo/core test` | pass | 645 passed |
| `pnpm --filter @kilo/design-system test` | pass | 372 passed |
| `pnpm --filter @kilo/db test` | pass | 444 passed, 1 skipped (the known ENV skip) |
| `pnpm --filter @kilo/server test` | pass | 258 passed, PostgreSQL included (migration 0004 on a populated schema, append-only triggers) |
| `pnpm --filter @kilo/desktop test` | pass | 287 passed |
| `pnpm -r build` | pass | the desktop bundle contains `0.4.0` (`index-*.js`: `softwareVersion??\`0.4.0\``) |
| `node apps/server/dist/verify-archive.js` | exit 2 | usage, as expected |
| `cd analytics && uv run pytest -q` | pass | 147 passed |
| `pnpm e2e --trace off` | pass | 25 passed, including (a) with the new step where an out-of-stock product leaves the zone, and (c) with per-register archives |

## Boundaries

I mapped each of the 13 non-merge commits in c50b50a..3e68fb3 to its task. K-POS-026, K-PLT-049 and K-PLT-053 changed only `packages/core`, `packages/db` and `apps/server/src/main.ts`. K-PLT-048 and K-PLT-052 changed only `apps/server`. K-PLT-050, K-PLT-050b and K-POS-027 changed only `apps/desktop/src` and `apps/desktop/e2e`. K-PLT-051 (build-agent) changed only manifests, `scripts/version.mjs` and desktop build config (`vite.config.ts`, `tsconfig.json`, `globals.d.ts`), as its brief says. The orchestrator commits touched only `docs/plans`, `docs/modules` (F10, assigned to the orchestrator in round 1) and the test report. I found no violation.

## Round 1 findings

| Finding | Status | Evidence |
| --- | --- | --- |
| F1 [BLOCKER] out-of-stock tile stays in the dynamic zone | partly resolved, see R2-F1 | `commands.ts` `dropOutOfStockTiles` appends `grid.computed` with trigger `stock` when a local `stock.moved` empties a grid product. Tests: `grid.test.ts` (inventory, loss, no extra event, forward and reversed replay), `DynamicZone.test.tsx` (leaves at once with no ticket open, stays « Rupture » with a ticket open, then leaves after « En attente »), e2e (a). Stock emptied through events synced from another register does not trigger it. |
| F2 [MAJOR] failed archive build never retried | resolved | `app.ts` calls `ensureMissingArchives` on every accepted push. It builds every `month.closed` held without an archive. Test `rebuilds a missing archive at the next push, whatever the event pushed` (memory and PostgreSQL). |
| F3 [MAJOR] second register's month never archived | resolved per D-F3 | Archives are keyed by store, device and month (`0004_device_archives.sql`, append-only by trigger, no UPDATE or DELETE grant). Each file holds only the closing register's chain. Test `archives the closure of each register` checks both files, `manifest.devices` and `verifyArchive` ok, 409 `device_required` without a device, 404 and 400 cases. |
| F4 [MAJOR] stripping signatures passes the audit | resolved per D-F4 | `audit.ts` `checkSignature` blocks every unsigned ticket, refund and closure. I re-ran my round 1 probe independently: 3 signed tickets and a signed Z, then the key event and all signatures removed and the chain renumbered and rehashed. Result: `ok: false` with 4 blocking `signature` items (« unsigned and no key is registered for the device »). The repository now has the same scenario as a test (`audit.test.ts`, "F4 probe"), plus an unsigned Z and refund. |
| F5 [MINOR] unsigned sales when the key cannot be loaded | resolved per D-F5 | `services.tsx` `tillLocked`. `SaleScreen`, `ReturnsScreen` and `ClosingScreen` render `TillLocked`, and every `completeSale`, `refund` and `closeDay` call in `apps/desktop/src` sits behind one of them. Month and year closures are still refused by the db without a signer. Conformité « Créer une nouvelle clé de signature » asks for confirmation, stores a non-extractable key and registers it at the next command. Tests: `till-locked.test.tsx` (cashier without the link, no sale written; manager link; new key reopens the till and `device.key_registered` is written; Retours and Clôture locked). |
| F6 [MINOR] version 0.0.0 | resolved per D-F6 | Root `package.json` 0.4.0 is injected by vite `define`. `KILO_SOFTWARE_VERSION` is 0.4.0. The desktop passes `softwareVersion` to `createKilo`. The server falls back to the root version (`main.ts`) and `start` and `dev` set it. The bundle contains 0.4.0. |
| F7 [MINOR] threshold changes not in the JET | resolved | `saveLowStockThreshold` appends a `settings_changed` `tech.event` that names the product. The test checks two entries and none for an unchanged value. |
| F8 [MINOR] English audit messages | resolved | `AuditPanel.tsx` `itemText` maps every check (and the sequence and signature sub-cases) to `compliance.found.*` keys. The core messages appear only behind « Détail technique ». Tests in `compliance.test.tsx`. |
| F9 [MINOR] verify-archive valid without a key | resolved per D-F9 | Exit 3 and the French message without `--key`, 0 only with a trusted key, 1 on mismatch or tampering, 2 on usage. All four have tests. |
| F10 [MINOR] module docs | resolved | `platform.md` « Fiscal chain » and `pos.md` grid stability with the `stock` trigger match the code I read. |
| F11 [NIT] signer regenerated per call | resolved | `loadServerSigner` is cached per repository in a `WeakMap`, and a failed load is not cached. Test `loads the server signer once`. |

## Acceptance criteria (fix tasks)

| Task | Criterion | Met | Evidence |
| --- | --- | --- | --- |
| K-POS-026 | a sale, inventory or correction that empties a grid product appends `grid.computed` `stock` without it; no extra event otherwise; replay equal | yes (local writes) | `grid.test.ts` 3 new tests. Sales go through the same `emit` path (`pos-commands.ts` `stock.moved` per allocation). |
| K-POS-027 | leaves at once with no ticket open; stays while a ticket is open; invariant 7 property; e2e | yes for one register | `DynamicZone.test.tsx`, e2e (a). Two registers: R2-F1. |
| K-PLT-048 | retry, per device and month, cached signer, old route kept for one device | yes | `archive.test.ts` (memory and PostgreSQL) |
| K-PLT-049 | unsigned blocking, probe as a test, threshold in the JET | yes | `audit.test.ts`, `grid.test.ts` |
| K-PLT-050, 050b | till closed without a key, new key from Conformité, French audit items, version wiring | yes | `till-locked.test.tsx`, `compliance.test.tsx` |
| K-PLT-051, 053 | version 0.4.0 in the build, db and server | yes | build output, `tickets-jet.test.ts` version test |
| K-PLT-052 | exit 3 without `--key` | yes | `archive.test.ts` CLI exit codes |

## Invariants

| # | Invariant | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Append-only events with hash chain | ok | The new writes are events: `grid.computed` `stock`, a `settings_changed` `tech.event`, and `device.key_registered` for a new key. `device_month_archives` refuses UPDATE, DELETE and TRUNCATE (server test). Migration 0004 only adds a table and copies rows into it. |
| 2 | Sale never waits on the network | ok | The `stock` recompute is local and its failure is swallowed after the sale is stored. Archive builds stay out of the push result. The key is local WebCrypto. |
| 3 | Frozen price snapshots | ok | No change in this delta |
| 4 | Scale weight unmodified | ok | No change in this delta |
| 5 | Rounding up, margin at or above target | ok | No change; vectors pass |
| 6 | FEFO allocation, bulk bin lot | ok | No change in this delta |
| 7 | No grid reorder during open ticket | ok | `freezeGrid` holds the grid while a ticket is open, even though the db appends a `stock` grid mid-ticket. `DynamicZone.test.tsx` asserts the order is unchanged with a ticket open. The property test still passes. |
| 8 | No out-of-stock product in a top slot | violated (two registers) | R2-F1 |
| 9 | Lot and expiry required for packaged goods | ok | Not touched |
| 10 | No deletion path, no customer data | ok | No delete. A new key replaces the stored key pair in IndexedDB, but the old public key stays in the event log, so old signatures still verify. |

## Findings

### R2-F1 [BLOCKER] With two registers, a product emptied by synced events keeps its dynamic slot

- Where: `packages/db/src/kilo/commands.ts:357-375` (`dropOutOfStockTiles` runs only inside `emit`, so only for this register's own drafts; `sync()` at line 293 applies imported events without the check). `apps/desktop/src/features/pos/SaleScreen.tsx:176-180` shows the stored grid tiles as they are, with no stock filter.
- Reproduction: a vitest probe outside the repo, on the db sources. Registers A and B share a catalogue with `lent` at 2 kg, and A computes the `opening` grid (`lent` is in it). A sells 1 kg and B sells 1 kg before they sync. Each register still sees 1 kg left, so neither appends a `stock` grid. After B's events are imported into A: `stockFlags().lent === 'out'`, and `currentGrid()` is still the `opening` grid listing `lent`. The same happens when two registers sell offline (invariant 2 makes this a normal case), or within the 15 s sync interval (`services.tsx:198`).
- Expected: CLAUDE.md invariant 8 and the spec (« Stock nul : tuile retirée de la zone dynamique », « n'occupe jamais une place de tête »). D-F3 treats several registers per store as a real configuration.
- Actual: the tile stays in its top slot, greyed « Rupture », until the next opening, delivery or nightly recompute, possibly the next day.
- Suggested fix: when no ticket is open, the sale screen drops the live tiles whose stock flag is `out` (the frozen grid of an open ticket stays unchanged). This covers every source of stock change. A data-side `stock` recompute after import is optional.

### R2-F2 [MINOR] The archive check on every push scans the whole store, and a persistent failure reloads the whole log on every push

- Where: `apps/server/src/archive.ts` `ensureMissingArchives` and `ensureMonthArchive`; `postgres-repository.ts` `monthClosures` and `byDevice`.
- Detail: `monthClosures` filters `event->>'type'` over every event of the store, and no index supports it. I measured about 50 ms per call on a 300,000-row scratch table (dropped afterwards). That cost is paid on every push of every register and grows with history. If a build keeps failing (bad data, key load), each push also calls `byDevice(storeId)`, which loads every event of every device to keep one device, and logs the same error again. This does not affect sales (pushes are asynchronous), so it is MINOR.
- Expected: load only the closing device's events (a per-device query already exists for ingest), and find closures without a full scan (an expression index or a small closures table).

### R2-F3 [NIT] Archives carried over by migration 0004 keep the pre-D-F3 scope

- Where: `apps/server/migrations/0004_device_archives.sql`. A row copied from `month_archives` is labelled with its closing register, but its file holds every register's events. That differs from the D-F3 scope that `platform.md` documents. The product is pre-release with no production archives, so this has no impact today. A comment in the migration or in `platform.md` would avoid confusion later.

### R2-F4 [NIT] The version is held in three places

- Root `package.json`, `packages/db/package.json` and `KILO_SOFTWARE_VERSION`. A test ties the constant to the db manifest, but no test ties either one to the root manifest that the desktop build and the server use. A one-line test comparing them would catch a release that bumps only one.

### R2-F5 [NIT] `dropOutOfStockTiles` swallows its error silently

- Where: `commands.ts:371-373`. This is correct for the sale, but a failure leaves invariant 8 broken until the next recompute with no trace. A JET `error` entry (`reportError` already exists) would make it visible to the audit.

## Fix tasks

| ID | Owner | Model | Closes | Acceptance command |
| --- | --- | --- | --- | --- |
| K-POS-028 | frontend-builder | sonnet | R2-F1 | `pnpm --filter @kilo/desktop test && pnpm e2e --trace off`. New test in `DynamicZone.test.tsx`: with no ticket open, `store.importRemote` of another device's `stock.moved` that empties a dynamic product removes its tile from the zone. With a ticket open, the tile stays in place until the ticket is completed, held or cancelled. The invariant 7 property test still passes. |
| K-PLT-054 (optional, can wait for M5) | backend-builder | haiku | R2-F2, R2-F5 | `KILO_TEST_DATABASE_URL=... pnpm --filter @kilo/server test && pnpm --filter @kilo/db test`: `ensureMonthArchive` reads only the closing device's events; closures are found without scanning every event; a failed `stock` recompute writes a JET `error`. |

R2-F3 and R2-F4 can be handled when convenient.

## Probes run

- F4 probe, re-run independently (vitest outside the repo on the db and core sources). After stripping the key and signatures and rehashing the chain: `ok: false`, with 4 blocking `signature` items and 1 `chain` warning (`headHash`).
- Two registers and out of stock (R2-F1): reproduced as described above. With one register, the `stock` trigger works (repository tests and my reading of the sale path through `emit`).
- Till lock: every `completeSale`, `refund` and `closeDay` call site in `apps/desktop/src` (3 screens) is behind `tillLocked`. `closeMonth` and `closeYear` are refused by the db without a signer. Kilo is not created while the key is loading (`signerResolved`), so no command can run unsigned in a race.
- Server archives: reviewed the retry loop, per-device scope, legacy route (409 with several registers) and the PostgreSQL migration test on a populated schema. Timed the `month.closed` scan on a 300,000-row scratch schema in `kilo_test`, dropped afterwards.
- verify-archive: read the exit code paths. A key mismatch gives 1, no key gives 3, and a trusted key gives 0.
- Design system: grepped the added lines in `apps/desktop/src` for hex and rgb colours, pixel literals, inline styles and raw `button`, `input`, `select` and `textarea`. The only hit is `<small className="caption">` in `AuditPanel.tsx`, a type-scale utility that R-E2 allows. `TillLocked` uses `Banner`, `Stack` and `Button`. The new-key flow uses `Dialog`, `Toast` and `Banner`. All visible strings go through `fr.ts` keys.
- Test quality: the new tests assert the exact behaviour (blocking items by message, archive device lists and verification, till-lock testids and the absence of a `sale.completed` event, grid membership and replay). I did not run mutation tests: that would mean editing product code.

## Open questions for the human (fiscal and NF525)

Items 1 to 14 from round 1 are still open, except that round 1 items 3, 4, 6 (archive scope), 7 and 8 now have orchestrator defaults built into the code. Please confirm or change those defaults (D-F3 to D-F9 below).

1. Closures (plan decision 1): calendar fiscal year; a month closes only once it is over and needs a Z for every day with activity; a year needs all 12 months, empty ones included; a late Z after the month closure is refused with no way out.
2. Signatures (plan decision 2): ECDSA P-256 per register, non-extractable key in IndexedDB, no recovery; one chain for tickets and refunds and one for closures (which sign `headHash`); fingerprint of 8 hex characters. Confirm the formats with the certification body.
3. D-F4: no legacy exception. Every ticket, refund and closure must be signed, and an unsigned one fails the audit. Confirm (correct for a pre-release product with no production data).
4. D-F5: the till is closed when the key cannot be loaded, and any manager can create a new key from Conformité after one confirmation. Should a key replacement also be journaled in the JET (today it is only a `device.key_registered` event), or need a second approval?
5. JET entries are hash-chained but not signed, and the JET has no closure or archive of its own. Is this enough for NF525?
6. D-F3: one archive per register and month, cumulative from seq 1, built when the closure reaches the server. The server private key is in clear in PostgreSQL with no rotation. Retention is still open.
7. D-F9: `verify-archive` exits 3 (« origine non vérifiée ») without the server public key. Confirm this verification procedure.
8. D-F6: the root `package.json` version (0.4.0) is printed on receipts and recorded in the JET. Which scheme does certification need (certified major version, build id)?
9. Duplicates (plan decision 8): every reprint is a numbered duplicate and reprints the mentions in force at the sale.
10. Grand totals are per register; a register's net total can go below zero after refunding another register's sales.
11. Outdated weighed label (plan decision 4): the current price is charged, which can be above the printed price. Confirm, or charge the lower of the two.
12. Store setup: only the store name blocks; SIRET, address and VAT number are advisory.
13. Audit coverage: a missing seq on the server is blocking; truncating the end of a local chain, or replacing a register's key and re-signing its local history, cannot be detected locally (a key registration is self-asserted in the chain). Only the server copy and the signed archives anchor the history. Confirm this is acceptable for the audit procedure.
14. No training mode in the MVP (plan decision 8).
