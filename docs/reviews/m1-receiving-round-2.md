# Review: m1-receiving, round 2

- Reviewer: reviewer (opus)
- Branch: kilo/m1-receiving against claude/vibrant-rubin-wv6b4n. The round 2 delta is `fa458ca..10b482d`: 18 commits, 76 files.
- Commit reviewed: 10b482d
- Date: 2026-12-15

## Verdict

APPROVE

All seven MAJOR findings of round 1 (F1 to F7) are closed. Each one was confirmed by a reviewer probe, and a mutation of each fix is caught by the tests. All checks pass locally and in CI. The probes found six new MINOR issues and some NITs; none of them breaks an M1 criterion or an invariant. Two of them (R2-1 bin-fill ordering and R2-2 IndexedDB costs) must be fixed before M2 relies on bin lots and the 300 ms sale-line budget.

## Verification run by the reviewer

Run in a detached worktree at 10b482d (`/tmp/claude-0/s/018977975287/scratchpad/wt2`, removed after the review). `uv run pytest` ran in a second temporary worktree (`wt3`), also removed.

| Command | Result | Notes |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | pass | lockfile unchanged in the delta |
| `pnpm lint` | pass | exit 0 |
| `pnpm typecheck` | pass | all 5 packages |
| `pnpm test` | pass | core 138, design-system 249, db 174 + 1 skipped, server 66, desktop 96 |
| `pnpm exec prettier --check .` | pass | exit 0 |
| `pnpm e2e --trace off --repeat-each 5` | pass | 40/40 |
| `playwright test e2e/m1-acceptance.spec.ts --trace off --repeat-each 8` | pass | 24/24. That makes 64 e2e runs with no failure, including 13 runs of M1 (b), the test that was flaky in round 1 (F8). |
| `vitest run src/kilo/year-perf.test.ts` (db) | pass | Runs in CI and is never skipped. 92 964 events: build 969 ms, traceLot 1 ms, scan max 1 ms, addLine max 0 ms, state 0 ms, import of 5 000 events 653 ms (memory backend). |
| `uv run pytest` (analytics) | pass | 27 passed. analytics/ is unchanged in the delta. |
| CI `workflow_dispatch` run 49537973239 on 10b482d | success | checks, e2e, build-web, build-windows, build-android and build-ios all succeeded (REST API). Push run 49537976974 also succeeded: checks and e2e ran, the build jobs were skipped because the push was not to main. |

The skipped db test is the optional 207k-event file test in `synthetic.test.ts`. It is still skipped unless the dataset is generated, but CI now covers that criterion through `year-perf.test.ts`.

## Round 1 findings

| Round 1 | Status | Evidence |
| --- | --- | --- |
| F1 non-atomic validation | closed | `EventBackend.addMany` is all-or-nothing. In memory it rolls back on refusal or throw, and IndexedDB uses one transaction with an explicit abort. `ChainedEventStore.appendMany` builds the chain first, then makes one write. `integrity.test.ts` repeats the round 1 probe: a failure at the 5th add leaves the log unchanged, and the retry gives 3 lots and stock 36 000. Mutations: removing either rollback path makes 1 or 2 db tests fail. |
| F2 imports missed by the live projection | closed (see R2-1) | `sync()` reads `since(cursor)` and skips events whose ids were already applied. The reviewer's probe (an import landing inside `append`) now shows the remote event in the next `state()`. Mutation: making the cursor skip imports makes 2 tests fail. |
| F3 poison payload | closed | `validateEventPayload` checks every event type and is called from `validateEventShape` (server ingest and `importRemote`) and from the local `build`. `KiloState.apply` never throws and records skipped events in `invalidEvents`. Probe: `lot.created {payload:{}}` pushed to `buildApp` gets 400 `invalid_event`. Probe: 8 events that pass the guards but break the data (dangling ids, non-date strings, negative stock, a user credential with iterations 1) are imported. `register`, `registerCsv`, `dlcAlerts`, `stockByProduct`, `traceLot`, `traceSale`, a later command and a rebuild all succeed. Mutations: removing the guard makes 27 tests fail, removing the apply catch makes 28 fail. |
| F4 desktop sync cannot reach a provisioned server | closed | One-time pairing code (`/admin/pairing-codes`, `/pair`). The server issues a 32-byte token, scoped to one store and one device, and stores only its hash. The desktop shows the store and device ids read-only and refuses pairing (`foreign`) when its events carry another identity. Server probe: a code issued without a device id pairs; the token gets 403 on another store; a reused code gets 400. `pairing.test.tsx` pairs the desktop against an in-process `buildApp`, then pushes and pulls with a second register. Mutation: removing the `foreign` check makes 1 desktop test fail. |
| F5 price mis-parsed | closed | `parsePriceMicros` refuses empty, invalid, negative and over-4-decimal input with a field error. It uses integer arithmetic within the safe-integer range (at most 9 integer digits). A price confirmed unchanged keeps its exact micros. Tests check that `3,4567` is stored as 3 456 700 and that an unchanged price emits no `price_updated`. Mutation: allowing 5 decimals makes 9 tests fail. |
| F6 O(N) per action | closed for memory; residual on IndexedDB (R2-2) | `since` with a backend cursor, `ownAfter` through the device_seq index, and indexed `byId` and `atSeq` lookups on import. The year test meets every budget in memory. |
| F7 no search by name | closed | `NameSearch` (accent and case insensitive) is reachable from the scan screen and from the rejected-code banner, and offers direct creation. A test checks that picking a product records no alias for the bad code. |
| F8 flaky M1 (b) | closed | Focus is set in a layout effect, and `useScanner` puts the head and tail of a split burst back together. 64 e2e runs had no failure. |
| F9 copy outside i18n | closed | Error codes map to `error.<code>` and `scan.err.<code>`, and every `KiloErrorCode` has a key. The Numpad, ReceptionLine and BinCard labels are props, and their INDEX rows are updated. A grep finds no `e.message` in UI text except the storage error (NIT N2). |
| F10 CSV injection | closed | A leading `= + - @ \t \r` gets a `'` prefix. The probe exported the lot number `=1+1` as `'=1+1`. Mutation: removing the prefix makes 1 test fail. |
| F11 PIN iterations | closed | `verifyPin` refuses any credential whose iteration count differs from `PIN_ITERATIONS`. Mutation: removing the check makes 1 test fail. |
| F12 token scope, http | closed | `assertSecureServerUrl` allows only https, or http on localhost and 127.0.0.1, in both `HttpTransport` and `pairDevice`. The token scope is stated in Réglages. Mutation: allowing any http makes 2 db tests and 1 desktop test fail. |
| F13 test gaps | closed | The year test is generated inside the test and runs in CI. The IndexedDB v1 to v2 upgrade on a populated database is tested (`event-store.test.ts:370`). The timing-safe test now catches an early-exit compare (mutation makes 1 test fail). e2e (e) pairs with a mock server, cuts the network, checks the pending count, then checks that every (device, seq) reaches the server exactly once. |
| F14 process | partly open (R2-6) | Briefs for K-DSY-005 and K-RCV-005 are added, the plan tables are updated, and the K-RCV-002 cache deviation is recorded. STATUS.md is still stale, and the round 2 fix tasks have no briefs. |
| F15 same-name sign-in | closed | `signInById` is used by `SignInScreen`. `signInWith` refuses an ambiguous name. Mutation: going back to lookup by name makes 1 test fail. |
| F16 NITs | not addressed | Still NITs: same internal lot number for two lines, no « calibre », bulk flow order. |

Human decisions applied: purchase prices take up to 4 decimals (F5), provisioning uses a pairing code (F4), search by name is in M1 (F7), and new or changed PINs need 6 to 8 digits. `isValidNewPinFormat` is enforced in `hashPin`, `createUser`, `changePin`, `ensureBootstrapManager` and the UI. Existing 4-digit credentials still verify. Mutation: allowing 4 digits makes 2 tests fail.

## Acceptance criteria (fix tasks)

| Task | Criterion | Met | Evidence |
| --- | --- | --- | --- |
| K-PLT-018 | F1, F2, F3 with the tests requested in round 1 | yes | `integrity.test.ts`, `payload.test.ts`, `ingest.test.ts`, plus the mutations above |
| K-PLT-019 | incremental reads, year test in CI, IndexedDB upgrade test | yes | `year-perf.test.ts` budgets (300 ms scan and addLine, 1 s traceLot) met in memory; upgrade test present |
| K-PLT-020 | CSV, iterations, sign-in by id | yes | tests and mutations above |
| K-PLT-021 | pairing codes, scoped tokens, https-only | yes | `pairing.test.ts` (server, 345 lines) and the reviewer's server probe |
| K-PLT-022 | 6-digit minimum for new PINs, `bin_code_taken` | yes | users and commands tests, mutation |
| K-DSY-007 | Numpad, ReceptionLine and BinCard labels as props, INDEX rows | yes | DS tests 249 pass; INDEX rows for `Numpad` and `BinCard` updated |
| K-RCV-007 | F5, F7, F8, F9 app part, 6-digit PIN UI | yes | `ReceivingScreen.test.tsx`, `format.test.ts`, `useScanner.test.tsx`, `auth.test.tsx`, e2e |
| K-RCV-006 (+b) | pairing UI, paired identity, first run, sign-in by id, offline sync e2e | yes | `pairing.test.tsx` (including the run against `buildApp`), e2e M1 (e) |
| M1 | sync to the server when the network is back | yes | e2e (e) uses a mock server. The integration tests use the real `buildApp` in process. The server store is in memory until M5 (see questions). |

## Invariants

| # | Invariant | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Append-only events with hash chain | ok | Multi-event writes are now atomic (F1). The only removal in the delta is `MemoryBackend.rollback`, which undoes a batch that failed inside the same `addMany` before it returns, so the batch was never committed. A refused local or remote payload is never stored. The server stores only add-only records: code hashes, token hashes and events. Consuming a pairing code deletes a server credential record, which is not business data. |
| 2 | Sale never waits on the network | ok | Receiving validates offline in e2e (e) with the network cut. Pairing is the only network wait on the UI path, and it is an explicit settings action. |
| 3 | Frozen price snapshots | not applicable (M3) | The `label.queued` 'pending' snapshot question from round 1 is still open for M3. |
| 4 | Scale weight unmodified | not applicable | No change |
| 5 | Rounding up, margin at or above target | not applicable (M3) | Purchase cost is now stored exactly, to 4 decimals (F5), which M3 needs. |
| 6 | FEFO, bulk bin lot | not applicable for sales (M2); risk recorded | R2-1: the current lot of a bin depends on the order events arrived, not on `filledAt`. |
| 7 | No grid reorder during open ticket | not applicable | No change under the sale feature |
| 8 | No out-of-stock product in a top slot | not applicable | No change under the sale feature |
| 9 | Lot and expiry required for packaged goods | ok | M1 (b) passes 13 times in a row. `validateLine` is unchanged. A line picked by name goes through the same line editor and validation. |
| 10 | No deletion path, no customer data | ok | `unpair` only removes `kilo.sync` from localStorage, and events and identity stay (tested). A `foreign` refusal deletes nothing (tested). The pairing registry holds a device label, not personal data. |

## Findings

### R2-1 [MINOR] A bin's current lot depends on the order events arrived, so the live projection and a rebuild can disagree

- Where: `packages/db/src/kilo/state.ts:224-235` (`container.filled` makes the last applied fill current), together with `packages/db/src/kilo/commands.ts:200-221` (`emit` applies local events at once, and remote events imported during the command are applied later by `sync()`)
- Reproduction (reviewer probe): devices A and B share a bin. B fills it with lot LB. A fills it with lot LA, and B's fill is imported inside A's `append`.
- Expected: every device and every rebuild names the same current lot, chosen by fill time.
- Actual: A's live state says LB, a rebuild of A's store says LA, and B's rebuild says LA. In general, two devices that fill the same bin offline each end up with the other's lot as current, because the order is arrival order, not `filledAt`. `lotClosedAt` diverges the same way. In M1 this needs concurrent fills of the same bin from two devices, which is rare. In M2, invariant 6 ("sales draw from the lot of the latest bin fill") would allocate sales to different lots on different registers.

### R2-2 [MINOR] On IndexedDB, each read after new events and each sign-in still costs time proportional to the log

- Where: `packages/db/src/indexeddb-store.ts:91-104` (`since` calls `advance(cursor)`, which walks every earlier record), `apps/desktop/src/app/services.tsx:241` (a new `createKilo` and a full projection build at each sign-in), `packages/db/src/users/users.ts:38` (`listUsers` calls `all()` each time the sign-in screen opens)
- Reproduction (reviewer probe in Playwright Chromium, raw IndexedDB with the same object store and indexes, 200 000 events): `since(N-2)` takes 92 to 109 ms, `since(0)` takes 7.7 s, `getAll` takes 6.0 to 7.3 s, and a no-op `since` takes 4 to 10 ms.
- Expected: the cost of a command does not grow with history (round 1 F6), and the M2 sale line stays under 300 ms.
- Actual: after a year of data, each command or query that follows a write pays about 0.1 s before doing any work. Each sign-out followed by a sign-in pays a full log scan for the user list and another for the projection, about 6 to 8 s each in this probe. The memory-backed `year-perf.test.ts` does not cover this. Fix before M2: use a primary-key range (`IDBKeyRange.lowerBound(lastKey, true)`) instead of `advance`, keep the projection when the user changes, and read users through a type index.

### R2-3 [MINOR] Pairing lockout is keyed by `req.ip` without `trustProxy`, so one client can lock out every other

- Where: `apps/server/src/app.ts:118`, `apps/server/src/app.ts:34` (no `trustProxy`)
- Reproduction (reviewer probe against `buildApp`): send 5 wrong codes, then a freshly issued valid code from the same address. The valid code gets 429.
- Expected: one shop's typo, or one attacker, cannot block pairing for every store.
- Actual: behind a reverse proxy or a shared NAT, every client has the same `req.ip`. Five wrong codes lock pairing for everyone for 15 minutes. A brute-force attack on the code is not realistic: 31^8 codes with a 15-minute TTL. Related gaps to plan for M5: issued tokens never expire and cannot be revoked (a lost tablet), and the registry is in memory (note e), so after a restart every device gets 401. The UI shows that only as « Hors ligne ».

### R2-4 [MINOR] Identity recovery can adopt another device's id and fork its chain

- Where: `apps/desktop/src/app/services.tsx:214-223`
- Scenario: when localStorage is lost but IndexedDB is kept, the device adopts the identity of `all()[0]`. A device paired to an existing store pulls before it writes anything, so its first stored event usually belongs to another register. It would then append under that register's device id, continuing that chain from this device's copy. That forks the chain, and the server rejects the fork as a conflict. Prefer an identity stored in the IndexedDB `meta` store next to the events. Failing that, refuse to adopt automatically and send the user to pairing.

### R2-5 [MINOR] Ownership edges: a manifest edited by backend-builder, and a desktop test that reaches into server source

- Where: commit 28093c9 adds the `pair` script to `apps/server/package.json`. `apps/desktop/src/features/sync/pairing.test.tsx:11` has `import { buildApp } from '../../../../server/src/app'`.
- CLAUDE.md gives `apps/server/` to backend-builder and package manifests to build-agent, so the file falls under both rows. In round 1 the orchestrator sent the same file to build-agent (K-PLT-006b). No dependency was added and the lockfile is unchanged, so this is recorded as MINOR rather than as a MAJOR boundary violation. The relative import makes the desktop tests depend on `apps/server` source and on fastify, and `apps/desktop/package.json` declares neither. Round 1 asked for a desktop-side test against `buildApp`, which explains this import. Fix it with a build-agent task that adds `@kilo/server` as a workspace devDependency of the desktop, or a package export, and record whose table row owns workspace manifests.

### R2-6 [MINOR] Process remainder of F14

- `docs/harness/STATUS.md` (on the branch and on kilo/m0-foundations) still shows K-PLT-006 IN_PROGRESS, K-RCV-003 IN_PROGRESS and K-RCV-004 TODO. It does not list K-DSY-004 to 007, K-PLT-013 or K-PLT-018 to 022, or K-RCV-005 to 007.
- The round 2 fix tasks (K-PLT-018 to 022, K-DSY-007, K-RCV-006, K-RCV-006b, K-RCV-007) have no brief under `docs/plans/m1-receiving/briefs/`. K-RCV-006b and K-PLT-022 are not in the plan's fix-task table.
- No agent reports were available. Every claim above was reproduced by the reviewer.

### R2-7 [MINOR] A product picked by name for a new supplier copies another supplier's pack size and price without asking

- Where: `apps/desktop/src/features/receiving/Workspace.tsx:405-436`
- When the delivery's supplier has no reference for the product, picking it creates a `supplier_product` at once, before the line is confirmed. It copies the first other supplier's pack size and purchase price, and price 0 when there is none. The line editor shows the price, which can be edited, but the pack size appears only in the header and cannot be changed there. If the two suppliers' pack sizes differ, received stock is wrong by that ratio. The match badge says `gtin` although no code was read. The GTIN path (`Workspace.tsx:354`) copies the same way, so this follows the round 1 design. Ask for the pack size, or show it in the form, when the reference is new.

### NITs

- N1: `settings.sync.pair.error.foreign` has no final period (`fr.ts:306`). The URL placeholder `"https://"` is a literal (`PairingForm.tsx:39`).
- N2: `StorageError` shows the browser's raw reason inside a translated sentence (`services.tsx:229`).
- N3: the pair CLI defaults to `http://localhost` and accepts any `KILO_SERVER_URL`, so the admin token can be sent over plain http to a remote host (`apps/server/src/pair.ts:24`). Apply the same https rule as the transport.
- N4: `assertSecureServerUrl` does not treat `[::1]` as local.
- N5: the `product.updated` guard refuses unknown fields, while the other guards ignore them. A newer client that adds a product field would have those events refused by older peers, which leaves gaps in the remote chain.
- N6: date strings in payloads (`receivedAt`, `expiry`, `at`) are only checked to be non-empty. A synced garbage value prints as garbage in the CSV (probe: `te/-d/not-`), but nothing crashes.
- Builder notes (b), (c) and (d) are accepted. (b) A refused pairing burns the code and leaves an unused token behind. Revocation (R2-3) would cover it. (c) The status reaches « Hors ligne » only at the next attempt, at most 15 s later. Listening to the browser `offline` event would make it immediate. (d) Rounding to the cent is display only. `eur()` rounds half away from zero with integers, and the editor shows the exact 4 decimals.

## Follow-up tasks (not blocking this verdict)

| ID | Owner | Model | Closes | Acceptance command |
| --- | --- | --- | --- | --- |
| (M2 prerequisite) | backend-builder | sonnet | R2-1 | `pnpm --filter @kilo/db test`. The new test applies two devices' fills of one bin in both arrival orders and expects the same current lot and the same `lotClosedAt` (order by `filledAt`, then deviceId and seq). |
| (M2 prerequisite) | backend-builder | sonnet | R2-2 | `pnpm --filter @kilo/db test`. `IndexedDbBackend.since` uses a key range. A fake-indexeddb test with at least 50 000 events checks that `since` near the end reads only the new records (count the reads, do not time them). Users come from a type index. The projection survives a change of user. |
| (M5) | backend-builder | sonnet | R2-3 | `pnpm --filter @kilo/server test`. The lockout key is per code prefix, or uses `trustProxy` configured explicitly. Tokens can be revoked. |
| (next desktop task) | frontend-builder | sonnet | R2-4, R2-7 | `pnpm --filter @kilo/desktop test`. The identity is persisted next to the events, or adoption is refused when the first event is not from the local chain. Pack size is confirmed for a new supplier reference. |
| (process) | orchestrator + build-agent | opus / haiku | R2-5, R2-6 | STATUS.md and the briefs updated. `@kilo/server` declared as a desktop devDependency, or the test moved. |

## Probes run

- Round 1 probes run again: F1 (the integration test repeats the reviewer's probe, and mutations prove it), F2 (import inside `append`, now visible), F3 (malformed payload refused by the server with 400 and by `importRemote`), F4 (pairing against `buildApp`, cross-store 403, code reuse 400), F5 (parser through tests and mutation), F6 (year test in memory, plus a real Chromium IndexedDB probe, R2-2).
- Events that pass the guards but break the data (dangling ids, bad dates, negative stock, iterations 1, a supplier id reused by a remote `supplier.created`): no crash in any query, command or rebuild. The remote `supplier.created` with an existing id renames that supplier. A remote create acting as an update is within the store's device trust model.
- Concurrent bin fills from two devices: live state and rebuild disagree (R2-1).
- Pairing lockout from a shared address (R2-3).
- 15 mutations: 14 were caught by the tests. The survivor (`v.price === init.price` replaced by a re-parse) is equivalent for every stored value with at most 4 decimals, so it reveals no gap.
- Design-system greps on `apps/desktop/src`: no hex, rgb or hsl colours, no px or rem values, no `style=`, no raw `button`, `input`, `select`, `textarea`, `table` or `dialog`, and no CSS files. No `toFixed`, `toLocaleString` or `parseFloat`. New screens (`NameSearch`, `PairingForm`, `SyncPanel`, `FirstRunScreen`) use DS components only (`Panel`, `SearchField`, `TextField`, `Button`, `Banner`, `Stack`, `Inline`). Size `lg` and `xl` buttons are used for touch targets.
- Ownership per commit: core, db and server changes are from backend tasks; `apps/desktop/src` and `apps/desktop/e2e` from frontend tasks; `packages/design-system` and `docs/design-system/INDEX.md` from K-DSY-007; plan and briefs from the orchestrator. The exception is R2-5. No third-party dependency was added.

## Open questions for the human

- Offline-first devices (builder note a): a register that starts with « Utiliser hors ligne seulement » keeps the store id `local-xxxxxxxx` permanently. It can later be paired only as that store, so it can never join an existing store's data on the server. Is that acceptable, or should the first register's local store id be adoptable as the server store id when the store is created on the server?
- Server durability: M1 proves sync against an in-memory server (events, codes and tokens). A server restart loses everything, and every paired device then has to be paired again. Confirm that this is acceptable until M5, and that no pilot runs on the M1 server.
- Carried over: should a `label.queued` job with `priceSnapshotId: 'pending'` be bound to a snapshot at validation, or blocked until one exists (invariant 3, M3)?
