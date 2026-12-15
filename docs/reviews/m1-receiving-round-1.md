# Review: m1-receiving, round 1

- Reviewer: reviewer (opus)
- Branch: kilo/m1-receiving against claude/vibrant-rubin-wv6b4n (three-dot diff, 121 files)
- Commit reviewed: fa458ca
- Date: 2026-12-15

## Verdict

CHANGES_REQUESTED

The build is green and the M1 acceptance scenarios pass, but probes found data-integrity defects in the command and sync layers: a non-atomic delivery validation duplicates lots and stock on retry, remote events can be missed by the live projection, and one malformed synced event disables every device. The desktop sync wiring also cannot reach a provisioned server, and purchase prices are silently mis-parsed. These are MAJOR findings, so the verdict cannot be APPROVE.

## Verification run by the reviewer

Run in a detached worktree at fa458ca (`/tmp/claude-0/s/018977975287/scratchpad/wt`, removed after the review).

| Command | Result | Notes |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | pass | |
| `pnpm lint` | pass | exit 0 |
| `pnpm typecheck` | pass | all 5 packages |
| `pnpm test` | pass | core 109, design-system 245, db 125 + 1 skipped, server 20, desktop 60 |
| `pnpm exec prettier --check .` | pass on product files | The only warning was the reviewer's own probe file. |
| `pnpm e2e --trace off` | 7 passed, 1 failed (first run); 36/36 on 3 later runs of `--repeat-each 3` | Failed test: `m1-acceptance.spec.ts:61` (M1 b). The scan was garbled into `bad_check_digit`. Flaky, see F8. |
| `uv run pytest` (analytics) | pass | 27 passed |
| year recall (`synthetic.test.ts`, skipped by default) | pass | Generated `out/store_year_bulk.jsonl.gz` (207 896 events), then ran the test: 4/4 passed |
| CI `workflow_dispatch` run 49511575893 on fa458ca | success | checks, e2e, build-web, build-windows, build-android, build-ios all success (REST API). Push run 49511535858 also success. |
| `pnpm build` | not run | covered by CI build jobs above |

## Acceptance criteria

| Task | Criterion | Met | Evidence |
| --- | --- | --- | --- |
| K-RCV-001 | GS1 decoder (EAN-8/13, GTIN-14, symbology prefixes, GS, AIs 01 10 15 17 310x), cascade, pack-size ambiguity, internal lot, lot rules | yes | core tests 109 pass. Mutating `lot.ts:94` (lot_required removed) fails 2 core, 1 db and 1 desktop test. 310x with more than 3 decimals raises an error and is never rounded. AI 15 maps to DDM and AI 17 to DLC. Day 00 is handled. |
| K-ANA-002 | `uv run pytest`; parcels sample ≥ 100 across types; year generator | yes | 27 passed. `parcels_sample.json` has 120 entries (ean13, gs1_128, gs1_datamatrix, proprietary, unreadable). The generator writes `out/store_year_bulk.jsonl.gz` in 1.6 s. |
| K-RCV-002 | OFF adapter: 3 s timeout, schema validation, offline gives `unavailable`, cache in events, no live network in tests | partial | Adapter and tests are present. "Cache in events" from the plan became an in-memory LRU in the brief. The app wires no persistence, so OFF results are lost on reload (F14). |
| K-PLT-005 | commands, projections, queries, CSV; recall on 1 year < 30 s (target < 1 s) | partial | db tests pass. On year data `traceLot` takes 1.9–2.3 s, which meets 30 s but misses the 1 s target (F6). The year test is skipped in CI (F13). Validation is not atomic (F1). |
| K-PLT-006 | push/pull, idempotent, order tolerant, server chain verification, 4 h offline sim, users with PBKDF2 and roles | partial | Server and db tests pass. Mutations removing the fork check and the hash check are each caught. Defects found: projection race (F2) and poison payload (F3). |
| K-PLT-013 | store `subscribe`, browser-safe OFF client | yes | db tests pass. `ChainedEventStore.notify` isolates listener errors. |
| K-DSY-004 (+b) | controlled ReceptionLine, ScanField focus, Select values, Dialog a11y; INDEX rows | yes | DS tests 245 pass, and the INDEX rows were updated in the same commits. |
| K-DSY-005 | Numpad mask, integer mode, keyboard | yes | DS tests pass, INDEX row updated. No brief on the branch (F14). The mask label is hardcoded French (F9). |
| K-RCV-003 | receiving, stock and register screens, Vitest + e2e | partial | desktop tests pass, `receiving.spec.ts` passes. Search by name for unreadable codes is missing (F7). Price entry is unvalidated (F5). |
| K-RCV-004 | sign-in, sync wiring, roles, M1 e2e (a)–(e) | partial | All e2e scenarios pass. Sync wiring cannot work against a provisioned server (F4). The (e) offline assertion is vacuous (F13). |
| K-RCV-005 | PIN on masked Numpad | yes | `auth.test.tsx` passes, and the e2e sign-in goes through the masked pad. No brief on the branch (F14). |
| M1 | 20-line delivery in under 5 min | yes | e2e (a) logged 9 684 ms on an empty database. On a year of history, each scan costs about 2.4 s (F6). |
| M1 | packaged line without lot/DLC blocks validation | yes | e2e (b) (flaky, F8), core and db unit tests, mutation check |
| M1 | recall under 30 s | yes | year data probe: traceLot 1 885 ms, 1 655 sales listed |
| M1 | offline receiving | yes | e2e (e): validation succeeds with `context.setOffline(true)` |
| M1 | sync to server when network is back | no | F4: a desktop install cannot sync with a server configured as the K-PLT-006 brief specifies |

## Invariants

| # | Invariant | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Append-only events with hash chain | ok, with an integrity defect | No update or delete API exists in db, the server or the app. The only `put` is device-local sync cursor metadata (`indexeddb-store.ts:62`). Line edits are new `delivery.line_added` events with `replaces`. The server repository is add-only. Chains verify after the synthetic month and the 4 h sync simulation. A multi-event business write is not atomic, though (F1). |
| 2 | Sale never waits on the network | ok | No sales in M1. Receiving validates offline (e2e e). The SyncEngine only reads the store and imports. OFF returns `unavailable` offline and waits at most 3 s. |
| 3 | Frozen price snapshots | not applicable (M3) | `label.queued` carries `priceSnapshotId: 'pending'` (`commands.ts:34`). See the open question on how M3 resolves it. |
| 4 | Scale weight unmodified | not applicable | No scale in M1. GS1 310x weights are never rounded (`decode.ts:214-216` errors on sub-gram values). |
| 5 | Rounding up, margin at or above target | not applicable (M3) | F5 matters for M3: purchase costs are truncated or zeroed at entry. |
| 6 | FEFO allocation, bulk bin lot | not applicable for sales (M2) | Bin refill closes the previous lot (`state.ts:203-205`). `recordInventory` shortfall follows FEFO. |
| 7 | No grid reorder during open ticket | not applicable | No change under the sale feature. |
| 8 | No out-of-stock product in a top slot | not applicable | No change under the sale feature. |
| 9 | Lot and expiry required for packaged goods | ok | `validateLine` (`lot.ts:92-99`) is enforced in `validateDelivery` before any write and surfaced in the UI. Mutation is caught in 3 packages. e2e (b) passes. `expiryKind: 'none'` on a packaged line is still blocked (`expiry_kind_required`). |
| 10 | No deletion path, no customer data | ok | Grep for `delete`, `clear`, `put`, `removeItem` and `deleteDatabase` finds no business-data path. The IndexedDB v1 to v2 upgrade is additive: a probe on a populated v1 database kept 50 events, the chain verified, and append continued at seq 51. Users are store staff names and roles only. Sign-out keeps all data. |

## Findings

### F1 [MAJOR] Delivery validation is not atomic: a retry after a mid-write failure duplicates lots and stock

- Where: `packages/db/src/event-store.ts:130-140` (`appendMany` appends one by one), `packages/db/src/indexeddb-store.ts:37-51` (one IndexedDB transaction per event), `packages/db/src/kilo/commands.ts:468-640`
- Reproduction: a backend whose `add` throws after 5 events (tab closed, quota, or a second tab on the same device id getting `conflict`). Validate a 3-line packaged delivery, then validate again with a fresh `createKilo`.
- Expected: either nothing is written, or the retry sees the delivery as validated. 3 lots, stock 36 000.
- Actual: after the failure the delivery is still `open` with 2 lots and stock 24 000. The retry succeeds and leaves 5 lots with stock 60 000. The traceability register shows duplicate lots with wrong quantities, and the append-only log means each one needs a correction event. The spec asks for atomic transactions (« transactions atomiques »), and the K-PLT-005 brief says the effects are emitted "in one appendMany".

### F2 [MAJOR] Remote events imported during a command are never applied to the live projection

- Where: `packages/db/src/kilo/commands.ts:212-218` (`cursor += out.length`) with `event-store.ts:167-170` (`since` = `all().slice(cursor)`)
- Reproduction: the sync engine's `importRemote` lands between a command's `sync()` and its `append`. The probe imports a remote `supplier.created` inside `store.append`.
- Expected: the next `state()` contains the remote supplier.
- Actual: the live projection has 3 suppliers and no remote one. A fresh `createKilo` on the same store has 4. The cursor skips the imported positions, and the slice re-reads already-seen local events. Until sign-out and sign-in, other devices' products, aliases, bins and stock stay invisible. Commands also validate against stale state: duplicate bin codes, alias matching, stock checks. With a 15 s sync cycle in a multi-device store, this is realistic.

### F3 [MAJOR] One well-hashed event with a malformed payload permanently disables every device

- Where: `packages/core/src/events/validate.ts` (shape only, not payload), `apps/server/src/ingest.ts:43-55`, `packages/db/src/event-store.ts:203-230`, `packages/db/src/kilo/state.ts:185-187`
- Reproduction: import `{type:'lot.created', payload:{}}` from device B with a correct hash.
- Expected: the server and `importRemote` reject the payload, or `apply` ignores it.
- Actual: the import succeeds. Every command and every rebuild then throws `Cannot read properties of undefined (reading 'id')`. The event is persisted and syncs to all devices, and invariant 10 forbids deleting it. Any device token, or a buggy client version, can brick the store. External input is not validated per event type.

### F4 [MAJOR] Desktop sync wiring cannot work with a server provisioned as specified, and every install shares one store id

- Where: `apps/desktop/src/app/services.tsx:96` (`STORE_ID = 'store-local'`), `:186` (local store always uses it), `:99-110` (random device id, never shown), `:233-236` (engine uses `settings.storeId`), `apps/desktop/src/features/settings/SettingsScreen.tsx:185-189`
- Reproduction (probe against `buildApp` with `InProcessTransport`, mirroring services.tsx):
  - token `{store-1, register-1}`, settings storeId `store-1`: `offline`, HTTP 403.
  - token `{store-1, <device uuid>}`: `offline`, HTTP 400 (foreign store).
  - Only a token bound to `{store-local, <hidden random uuid>}` syncs.
- Expected: an operator issues a token for a store and a device, enters it in Réglages, and the device syncs.
- Actual: the operator cannot learn the device id from the UI. Changing the store id field breaks push permanently, because local events carry `store-local`. Because every install uses `store-local`, two shops on one server, as in the two-store pilot, would pull each other's events. K-RCV-004 tests use a fake transport, so nothing exercises the real server contract.

### F5 [MAJOR] Purchase price entry silently becomes 0 € or is truncated, and the wrong cost is written as an event

- Where: `apps/desktop/src/lib/format.ts:53` (`inputToMicros` = `centsToMicros(parseCents(text))`), `features/receiving/Workspace.tsx:278,295,380`, `ProductForm.tsx:78-98` (price never validated)
- Reproduction (probe on `inputToMicros`): `""`, `"abc"`, `"12,3x"`, `"-4"` and `"1 234,50"` all give 0. `"3,456"` and `"3,459"` give 3 450 000. A stored 2 345 000 is shown as `2,35` and saved back as 2 350 000.
- Expected: invalid input shows a field error (R-C3), and a price shown and confirmed unchanged stays unchanged.
- Actual: no error is shown. The line is confirmed with a price of 0 or a truncated price, and at validation `supplier_product.price_updated` records the wrong purchase cost. M3 margin computation (invariant 5) will start from that cost.

### F6 [MAJOR] Every command and query reads and clones the whole event log, so latency grows with history

- Where: `packages/db/src/event-store.ts:167-170`, `memory-store.ts:39-41`, `indexeddb-store.ts:53-55` (`getAll`), `commands.ts:198-203`
- Reproduction: year probe (207 896 events, in memory). Projection build takes 2.0 s. `kilo.scan` takes 1.1–1.4 s, plus 1.2–1.5 s for the `state()` call the UI makes on each scan. `traceLot` takes 1.9–2.3 s. `store.verify` takes 12.9 s.
- Expected: a near-constant cost per action. The plan targets recall under 1 s, and the same `createKilo` path will carry M2's 300 ms per sale line.
- Actual: the cost is O(N) per action. On IndexedDB it will be worse. A receiver with a scanner waits about 2.5 s per parcel after one year of data.

### F7 [MAJOR] Spec gap: no search by name for unreadable or rejected codes

- Where: `apps/desktop/src/features/receiving/Workspace.tsx:236-240, 522-527`. Spec « Module 1 », « Décodage »: « Colis sans code lisible : recherche par nom, ou création directe d'une fiche ».
- Reproduction: scan a code with a bad check digit.
- Expected: a way to find the existing product by name, or to create the product directly.
- Actual: the screen shows a warning banner listing raw error codes and offers no action. The only way forward is to type arbitrary text into the scan field. That creates a new product whose alias is the typed text, so a known product with a damaged label gets duplicated. The plan and brief omitted this spec point.

### F8 [MINOR] Flaky invariant-9 e2e, consistent with a scan split between the global hook and the ScanField

- Where: `apps/desktop/e2e/m1-acceptance.spec.ts:61-77`, `apps/desktop/src/lib/useScanner.ts:33-59`, ScanField autofocus
- Reproduction: the first full `pnpm e2e --trace off` run failed M1 (b) with « Code refusé bad_check_digit » for the valid EAN `3763859260595`. The next 36 runs passed.
- Expected: a deterministic test. The same race can drop a real scanner's first characters when focus moves mid-burst.
- Actual: about 1 failure in 45 runs.

### F9 [MINOR] Copy outside i18n

- Where: `Workspace.tsx:525` (raw decoder codes such as `bad_check_digit` shown to users), `Workspace.tsx:125-131` and `SettingsScreen.tsx:71` (English `KiloError` and `Error` messages shown in banners), `lib/format.ts:49` and `receiving/model.ts:73` (`kg`, `pièce`, `pièces` literals), `ProductForm.tsx:177` (`suffix="€"`), `packages/design-system/src/components/Numpad/Numpad.tsx` mask label (`caractères saisis` hardcoded inside a DS component, against R-A8)
- Expected: every string comes from an i18n key, and DS components receive translated strings.

### F10 [MINOR] CSV export is open to formula injection

- Where: `packages/db/src/kilo/queries.ts:320-322`
- Product names (from OFF or typed), lot numbers from GS1 AI 10 and origins are written as-is. A field starting with `=`, `+`, `-` or `@` becomes a formula when an inspector opens the register in Excel. Prefix such fields with `'`, or quote them and neutralise.

### F11 [MINOR] PIN verification trusts the iteration count carried by synced events

- Where: `packages/db/src/users/pin.ts:51-57`
- `credential.iterations` comes from any event, including remote ones. A value of 1 makes a PIN trivially weak, and a huge value freezes sign-in. Bound the value to `PIN_ITERATIONS`, or reject anything else. Note: 4-digit PIN hashes replicated to every device and to the server can be brute-forced offline in minutes. That is inherent to offline PINs and is listed as a question below.

### F12 [MINOR] Device token scope

- Where: `apps/desktop/src/app/services.tsx:255-262`, `packages/db/src/sync/transport.ts:84-99`
- The localStorage trade-off is accepted for the MVP. However, the token is readable by any script on the web build's origin, including the `/storybook/` route on that origin. It grants push of any event type for the store. `HttpTransport` also accepts `http://` URLs, which sends the bearer token in cleartext. Require `https:` except for localhost, and document the token's scope next to the setting.

### F13 [MINOR] Test gaps

- `packages/db/src/kilo/synthetic.test.ts:66-67`: the year recall test is skipped unless the file is generated by hand, so CI never checks the 30 s criterion.
- No committed test for the IndexedDB v1 to v2 upgrade on a populated database. The reviewer's probe passed.
- `users.test.ts:58`: the timing-safe test does not detect an early-exit compare. Replacing the loop with an early `return false` keeps all 130 db tests green.
- `m1-acceptance.spec.ts:88-89`: the "offline" assertion would pass with the network on, because sync is unconfigured in e2e and the status always reads « Hors ligne ».

### F14 [MINOR] Process and traceability of the iteration

- K-DSY-005 and K-RCV-005 have no brief under `docs/plans/m1-receiving/briefs/` and are not in the plan's task table.
- The plan's K-DSY-002 (LoginPin, FilterBar, ProductForm blocks) was not delivered as planned; K-DSY-004/005 replaced it.
- `docs/harness/STATUS.md` on the branch still shows K-PLT-006 IN_PROGRESS and K-RCV-004 TODO.
- The agent reports were not available to the reviewer, so every claim above was reproduced independently.
- K-RCV-002 changed "cache in events" to an in-memory cache without recording the deviation.

### F15 [MINOR] Users with the same name sign in against the wrong credential

- Where: `packages/db/src/users/users.ts:148-150`, `apps/desktop/src/features/auth/SignInScreen.tsx:39`
- Scenario: a new device must bootstrap a local manager before it can reach Réglages to set up sync. If that manager's name matches an existing user, after the first pull the list shows two entries. Selecting the second one verifies the PIN against the first user's credential, because `signInWith` looks users up by name. Sign in by user id instead.

### F16 [NIT] Small spec and model deviations

- Two lines of the same produce in one delivery get the same internal lot number (`internalLotId` is date, supplier and product), so they can only be told apart by lot id.
- Produce « calibre » (spec « Règles de lot ») is not captured.
- The bulk flow runs line first and bin scan second. The spec says bin QR first, then the parcel.

## Fix tasks

| ID | Owner | Model | Closes | Acceptance command |
| --- | --- | --- | --- | --- |
| K-PLT-015 | backend-builder | sonnet | F1, F2, F3 | `pnpm --filter @kilo/db test && pnpm --filter @kilo/server test`. New tests required: a backend failing mid-`appendMany` leaves no partial validation, and the retry gives 3 lots and stock 36 000. An import landing during a command appears in the next `state()`. A malformed payload for each event type is rejected by `ingestEvents` and `importRemote`, and `KiloState.apply` never throws. |
| K-PLT-016 | backend-builder | sonnet | F6, F13 (year test, migration test, timing-safe test) | `pnpm --filter @kilo/db test` with the year dataset generated inside the test or by CI, not skipped. Asserts on year data: `scan`/`addLine` under 300 ms, `traceLot` under 1 s. Also an IndexedDB v1 to v2 populated-upgrade test. |
| K-RCV-006 | frontend-builder (with backend-builder if a provisioning endpoint is needed) | sonnet | F4, F12 | `pnpm --filter @kilo/desktop test && pnpm --filter @kilo/server test`. Required: an integration test where a desktop-configured engine (local store id equal to the settings store id, device id taken from provisioning and shown in Réglages) syncs against `buildApp` with a token for `{store-1, register-1}`. The store id is locked once events exist. Sync refuses `http:` except for localhost. |
| K-RCV-007 | frontend-builder | sonnet | F5, F7, F8, F9 (app part), F13 (offline e2e) | `pnpm --filter @kilo/desktop test && pnpm e2e --trace off --repeat-each 5`. Required: invalid, empty or over-precise prices are refused with a field error, and an unchanged price emits no `price_updated`. Search by name and direct creation are reachable from a rejected or unreadable scan. No raw codes or English messages appear on screen. The e2e for (e) configures a sync URL and asserts the pending count clears after going back online. |
| K-DSY-006 | design-system-agent | haiku | F9 (Numpad mask label) | `pnpm --filter @kilo/design-system test`. The masked count label comes from a prop and the INDEX row is updated. |
| K-PLT-017 | backend-builder | haiku | F10, F11, F15 | `pnpm --filter @kilo/db test`. Required: CSV cells starting with `= + - @` are neutralised. `verifyPin` rejects credentials whose iterations differ from `PIN_ITERATIONS`. Sign-in works by user id, with a test for two users sharing a name. |
| (process) | orchestrator | opus | F14 | Briefs for K-DSY-005 and K-RCV-005 added. Plan task table and STATUS.md updated. The K-RCV-002 cache deviation recorded. |

## Probes run

- Year dataset (207 896 events): load 26.7 s, projection 2.0 s, `traceLot` 1.9–2.3 s (1 655 sales), `verify` 12.9 s ok; per scan 1.1–1.4 s plus 1.2–1.5 s `state()` (F6).
- Mid-validation backend failure, then retry: 5 lots and stock 60 000 instead of 3 lots and 36 000 (F1).
- Remote import between `sync()` and `append`: missing from the live projection, present after a rebuild (F2).
- Hashed `lot.created` with `payload:{}`: imported, then every command and rebuild throws (F3).
- Desktop-style SyncEngine against `buildApp` with three token configurations: 403, 400, and success only for `store-local` with the hidden UUID (F4).
- `inputToMicros` on 8 inputs and a round trip (F5).
- IndexedDB v1 populated with 50 events, upgraded to v2: events intact, chain ok, meta works, next seq 51.
- Mutations:
  - `lot_required` removed: caught in core, db and desktop.
  - `validateDelivery` error gate removed: caught (4 db tests, 1 desktop test).
  - Server fork check removed: caught.
  - Server hash check removed: caught.
  - Early-exit timing-safe compare: not caught (F13).
- Design-system greps on `apps/desktop/src`: no hex, rgb or hsl colours, no px, rem or em values, no `style=`, no raw `button`, `input`, `select`, `textarea`, `table` or `dialog`, no CSS files. The class names used are type-scale utilities (`caption`, `heading`, `title`, `display-lg`, `body-lg`), which R-E2 allows. `PinPad` wraps the DS `Numpad` rather than reimplementing it. `toFixed` and `toLocaleString` are absent, and money is displayed with `eur()`. The `€` suffix literal is covered in F9.
- Ownership: every non-merge commit stays inside its owner's paths. Backend tasks touched `packages/core`, `packages/db` and `apps/server`. Frontend tasks touched `apps/desktop/src` and `apps/desktop/e2e`. Design-system tasks touched `packages/design-system` and `docs/design-system`. The build-agent task (K-PLT-006b) touched `apps/server/package.json` and the lockfile. Briefs were committed by the orchestrator. The only new dependency is the internal workspace devDependency `@kilo/db` in `apps/server`; no third-party dependency was added.

## Open questions for the human

- Purchase prices: should entry keep sub-cent precision (invoices often show 3–4 decimals per kg), or must the UI refuse more than 2 decimals? This decides F5's fix.
- Search by name for unreadable codes is in spec Module 1 but missing from the M1 plan. Confirm it belongs to M1 (F7).
- Provisioning model: who issues device tokens, and how do the store id and device id reach the device (QR, pairing code, server-issued identity)? This decides F4's fix.
- 4-digit PIN hashes are replicated to every device and the server and can be brute-forced offline. Accept this for the MVP, or require 6+ digits or a server-side secret?
- Invariant 3: `label.queued` stores `priceSnapshotId: 'pending'`. M3 must define whether such a job is bound to a snapshot when the snapshot is validated, or blocked until then. It must never resolve to the current price at print time.
