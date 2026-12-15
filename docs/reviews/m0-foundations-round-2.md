# Review: m0-foundations, round 2

- Reviewer: reviewer (opus)
- Branch: `claude/vibrant-rubin-wv6b4n` at 96585d1, against d3a3349. Round 1 reviewed c6c546f; this round focuses on c6c546f..96585d1.
- Commit reviewed: 96585d1
- Date: 2026-12-15

## Verdict

CHANGES_REQUESTED

All four round-1 fix tasks hold up. Every local command passed when I reran it, and the round-1 probes P1, P2, P3, P4 and P6 now give the expected results. But the release job `build-android` fails in the workflow_dispatch run, so one of the four delivery targets the human asked for does not build (F1, BLOCKER). The Windows, web and iOS release jobs are green.

## Verification run by the reviewer

Everything ran in a separate worktree at 96585d1 after `pnpm install --frozen-lockfile`.

| Command | Result | Notes |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | pass | |
| `pnpm exec prettier --check .` | pass | |
| `pnpm lint` | pass | exit 0 |
| `pnpm typecheck` | pass | exit 0 |
| `pnpm test` | pass | core 13, db 31, design-system 217 (55 files), desktop 11, server 1 |
| `pnpm build` | pass | |
| `pnpm --filter @kilo/desktop build:web:full` | pass | `dist/storybook/index.html` present |
| `pnpm e2e --trace off` | pass | 4/4, the Storybook test included |
| `cd analytics && uv run pytest` | pass | 15 passed (analytics is unchanged in this round) |
| CI run 49449361328 (workflow_dispatch) | cancelled | cancelled by the push run 49449363765 one second later (F2) |
| CI run 49449363765 (push) | cancelled | cancelled in turn by the re-dispatch 49449607889 (F2) |
| CI run 49449607889 (workflow_dispatch, 96585d1) | failure | `checks` success, `e2e` success, `build-web` success, `build-windows` success (MSI 2.79 MiB and NSIS 1.90 MiB produced, artifact uploaded), `build-ios` success (`** BUILD SUCCEEDED **`, artifact uploaded), `build-android` **failure** (F1) |

## Round-1 findings: status

| Round-1 finding | Fix task | Status | Evidence |
| --- | --- | --- | --- |
| F1 importRemote breaks the chain | K-PLT-008 | closed | P1: both foreign `dev-A` events are rejected ("event claims the local device"), `verify()` ok, the next local seq is 2. P2: the non-linking event is rejected ("prevHash contradicts stored predecessor"), `verify()` ok after a local append. New P8 and P8c (fork order variants): rejected with "hash contradicts stored successor", `verify()` ok. Mutations that remove the local-device, predecessor or successor checks each fail 2 tests. |
| F2 no structural validation | K-PLT-008 | closed | P6: `seq: 1.5` and `seq: "1"` are rejected. The test covers 12 malformed shapes, including `type: '__proto__'`. Removing the validation call fails 4 tests. Remaining gaps: F6. |
| F3 float money in the DS | K-DSY-002 | closed, residue in F5 | `eur()` takes integer micros and throws on floats. Rounding is integer half away from zero. WeighingLabel at 1 005 000 micros prints `1,01 €` and encodes `2112345001012` (P18). `money-sources.test.ts` bans float rounding, parsing and formatting in 12 money components. Mutating `>=` to `>` in `microsToCents` fails 4 tests, and truncating in WeighingLabel fails 2. All 118 Storybook stories render without a page error or error display (Playwright on the full build). |
| F4 raw `div` in the shell | K-PLT-009 | closed | The grep for raw elements, `style=`, hex, rgb and px in `apps/desktop/src` returns nothing. ESLint now enforces R-A6. |
| F5 narrow DS lint | K-PLT-010 | closed per acceptance | A probe file flags rgb, hsla, template-literal px (two forms), `style=`, `div`, `span`, `textarea` and `table`. Remaining gaps: F8. |
| F6 release jobs never ran | K-PLT-010 | partly closed | `workflow_dispatch` is present and the jobs ran. Android fails (F1 of this round). |
| F7 Storybook link in native builds | K-PLT-009 | closed | `storybookUrl()` returns null under `__TAURI_INTERNALS__` or `Capacitor` unless `VITE_STORYBOOK_URL` is set. Three tests cover this. In the web build the button is present (Playwright). |
| F8 CSP null | K-PLT-010 | closed (build-verified only) | `default-src 'self'`; the Windows Tauri build accepts the config. I could not check the CSP at runtime in a Tauri webview. |
| F9 DB open failure swallowed | K-PLT-009 | closed | A danger `Banner` with the reason and a « Réessayer » button; the test injects a rejecting `openKiloDb` and checks that retry clears it. |
| F10 two tabs, same device | none (targeted by M2) | open | P7 again: 4 of 10 concurrent appends rejected with `conflict`, chain intact. Carried forward. |
| F11 live references in MemoryEventStore | K-PLT-008 | closed | P3 and P3b: `verify()` ok after mutating returned events. Removing the clone on add fails 1 test. |
| F12 traceability and boundaries | n/a | partly open | Commits now name their task ID. There are no briefs or agent reports for K-PLT-008, K-PLT-009, K-PLT-010 or K-DSY-002 in `docs/plans/m0-foundations/briefs/`. See F9. |
| F13 canonicalJson on non-plain objects | K-PLT-008 | closed | P4 now throws `TypeError: Non-plain object in event`. The test covers Date, Map, Set, class instances, functions, symbols, non-finite numbers and undefined. |
| F14 shell leftovers | K-PLT-009 / K-PLT-010 | closed | `key={route}` removed; `iconEnd="external"` used; the "fills params" test passes real params; `useTheme` is a shared `useSyncExternalStore` (Playwright: theme stays dark after navigating); `android/` and `ios/` are gitignored. `hatchling` is still a question for the human. |

## Acceptance criteria (fix tasks of round 1)

| Task | Criterion | Met | Evidence |
| --- | --- | --- | --- |
| K-PLT-008 | db test and typecheck green with new tests | yes | 31 tests |
| K-PLT-008 | rejects events on the local device | yes | P1, P12, mutation M1 |
| K-PLT-008 | rejects prevHash or hash contradicting a neighbour | yes | P2, P8, P8c, mutations M2 and M3 |
| K-PLT-008 | rejects malformed events | yes | P6, P10 (partial, F6), mutation M5 |
| K-PLT-008 | `verify()` ok after each rejected batch | yes | all probes; the genesis branch itself is untested (F7) |
| K-DSY-002 | test, typecheck, build-storybook | yes | 217 tests; full web build |
| K-DSY-002 | no `Math.round`, `parseFloat` or `toFixed` in TicketPanel, PaymentPanel, DayClose or WeighingLabel | yes | grep empty; enforced by `money-sources.test.ts` |
| K-DSY-002 | WeighingLabel barcode digits equal the printed price on a half-cent case | yes | test plus P18 |
| K-DSY-002 | TicketPanel total equals the sum of the displayed lines | yes in dev, no in production builds for unaligned input | F5 |
| K-DSY-002 | INDEX.md rows updated | yes | every money prop says micro-euros; RULES R-I4 added |
| K-PLT-009 | desktop test, typecheck, lint, e2e | yes | 11 tests, e2e 4/4 |
| K-PLT-009 | no raw layout element grep | yes | empty |
| K-PLT-010 | lint green, probe file fails lint | yes | probe above |
| K-PLT-010 | actionlint and `workflow_dispatch` present | yes | trigger present; the run executed |
| K-PLT-010 | manual dispatch run of the release jobs green | **no** | `build-android` fails (F1) |

## Invariants

| # | Invariant | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Append-only events with hash chain | ok | Still no update or delete API. Simulated day on IndexedDB (P5: 400 sales and 400 stock moves): `verify()` ok in 59 ms. `importRemote` no longer lets a batch break `verify()`: P1, P2, P6, P8, P8c, P10 and P12 all end in `{ok:true}`. |
| 2 | Sale never waits on the network | not applicable (no sale path) | The shell stays offline-capable: the storage banner covers a failed IndexedDB open. Note for M2: `importRemote` reads the whole log inside the same serial queue as `append` (F4). |
| 3 | Frozen price snapshots | not applicable | Types unchanged. |
| 4 | Scale weight unmodified | ok (DS) | `ScaleReadout`, `WeighingLabel` and `RepackLabel` keep weights as strings (R-I4). |
| 5 | Rounding up, margin at or above target | ok (reference) | Analytics and `roundUpToStep` are unchanged since round 1 (60 and 50 vectors reproduced then; pytest green now). |
| 6 | FEFO allocation, bulk bin lot | not applicable | |
| 7 | No grid reorder during open ticket | not applicable | |
| 8 | No out-of-stock product in a top slot | ok (reference) | Unchanged. |
| 9 | Lot and expiry required for packaged goods | not applicable | |
| 10 | No deletion path, no customer data | ok | No new storage path. The new banner says sales are not recorded while storage is unavailable; there is no fallback that drops data. |

Money without floats: `packages/core` unchanged and clean. `packages/design-system` now uses integer micros only. The only `Math.` call left in a money component is `Math.abs` on integer cents (`PaymentPanel.tsx:74`).

## Findings

### F1 [BLOCKER] `build-android` fails at `android-actions/setup-android@v3`

- Where: `.github/workflows/ci.yml:118` (`- uses: android-actions/setup-android@v3`, no `with:`)
- Reproduction: run 49449607889, job 152220442201, step "Run android-actions/setup-android@v3". Log excerpt:

  ```
  [command]/usr/local/lib/android/sdk/cmdline-tools/16.0/bin/sdkmanager tools
  Warning: Failed to find package 'tools'
  Error: The process '/usr/local/lib/android/sdk/cmdline-tools/16.0/bin/sdkmanager' failed with exit code 1
  ```

- Expected: the Android debug APK builds and uploads, as the human's M0 scope requires (main builds four targets).
- Actual: the action's default package list (`tools platform-tools`) asks for the legacy `tools` package, which is gone from the current SDK repository, so the job stops before `cap add android` and `gradlew assembleDebug`. Those later steps have still never run anywhere, so more failures may be hiding behind this one. The same failure would hit the first push to `main`.
- Hint (not prescriptive): pass `with: { packages: 'platform-tools' }` (plus the platform and build-tools that Capacitor 9 needs), or drop the step and use the preinstalled SDK (`ANDROID_HOME` on `ubuntu-latest`).

### F2 [MINOR] Dispatch and push runs cancel each other

- Where: `.github/workflows/ci.yml:8-10` (`group: ci-${{ github.ref }}`, `cancel-in-progress` true off main)
- Reproduction: run 49449361328 (dispatch, 02:45:11) was cancelled by push run 49449363765 (02:45:12). That push run was then cancelled by the re-dispatch 49449607889 (02:46:55). Commit 96585d1 has no completed push run.
- Expected: a manual release run and the push checks on the same ref do not cancel each other, for example `group: ci-${{ github.ref }}-${{ github.event_name }}`.
- Actual: whichever starts last wins. A dispatch made right after a push is silently cancelled.

### F3 [MINOR] `importRemote` reports a server echo of the device's own events as rejections

- Where: `packages/db/src/event-store.ts:155-158`, which runs before the duplicate check at `:170`
- Reproduction: probe P12. A store appends 2 events, then `importRemote` receives the same 2 events. Result: `{"imported":0,"duplicates":0,"rejected":[…"event claims the local device" ×2]}`.
- Expected: a byte-identical copy of a stored event (same id and same hash) counts as a duplicate, whatever its device. A sync pull that includes the device's own events (the usual "since cursor" shape) then reports no errors.
- Actual: every own event comes back as a rejection. The chain is safe. MINOR because no sync transport exists yet. Related: probe P9 shows that a *different* valid event reusing a stored id is counted as a duplicate and silently dropped. The duplicate check should compare the hash too, and report a mismatch as a rejection.

### F4 [MINOR] `importRemote` loads the whole log on every call, inside the append queue

- Where: `packages/db/src/event-store.ts:138` (`await this.backend.all()` inside `enqueue`)
- Reproduction: probe P11. Importing 1 event into an IndexedDB store with 5 000 events takes 16.5 ms (fake-indexeddb), against 0.4 ms for an append. That is linear in log size: at a year of activity (around 300 000 events) it extrapolates to about 1 s per import batch, and every local `append` (a sale line) waits behind it in the same queue.
- Expected (before the sync milestone): look up neighbours by `(deviceId, seq)` and by id through the backend indexes (`lastOf` style), not a full scan, so the 300 ms per-line budget holds while syncing.
- Actual: full scan per call. Not a problem at M0 volumes.

### F5 [MINOR] TicketPanel and DayClose can still show a total that differs from the sum of their lines

- Where: `packages/design-system/src/components/TicketPanel/TicketPanel.tsx:38`, `DayClose/DayClose.tsx:43`, `eur/eur.ts:43-45` (`isProd()` disables the check)
- Reproduction: probe P15. `DayClose` with lines `1 005 000`, `2 675 000` and `145 000` micros displays `1,01 €`, `2,68 €` and `0,15 €` (sum 3,84) and a total of `3,83 €`. `DayClose` has no cent-alignment assertion at all. `TicketPanel` throws a RangeError in dev for the same input (P14), which is the documented contract. In a production build `assertCentAligned` is a no-op, so it sums raw micros and rounds once: the same 3,83 against 3,84.
- Expected: INDEX.md says "the total always equals the sum of the displayed lines". That should hold in every build. Summing `microsToCents(line)` per line (then `centsToMicros`) makes it unconditional and changes nothing for aligned input. The dev assertion can stay as an early warning.
- Actual: it holds only when the caller respects the contract, and in DayClose (the Z report) nothing checks that. MINOR because there are no consumers yet; it would become MAJOR once M2 or the Z closing uses these components.

### F6 [MINOR] Remote event validation stops at the envelope

- Where: `packages/db/src/event-store.ts` (`validateEventShape`)
- Reproduction: probe P10. All of these are imported:
  - a `sale.completed` with `payload: {}`;
  - an event with an extra top-level field `evil`;
  - `at: '2026-02-30T00:00:00Z'`.
- Expected (by the sync milestone): per-type payload validation and rejection of unknown top-level keys, so projections never see a structurally invalid sale.
- Actual: only the envelope is checked. This is acceptable for M0 and is listed so it is not forgotten.

### F7 [MINOR] The genesis rule of `importRemote` is not tested

- Where: `packages/db/src/event-store.test.ts:166` ("F1: rejects a first event that does not link to genesis")
- Reproduction: replace `if (event.seq === 1 && event.prevHash !== GENESIS_HASH) {` at `event-store.ts:178` with `if (false) {`. All 31 db tests still pass.
- Expected: the test re-hashes the forged event, so that only the genesis rule can reject it. Without the rule, `verify()` would fail permanently ("first event does not link to genesis"), which is the round-1 F1 failure mode.
- Actual: the test changes `prevHash` without re-hashing. The event is rejected for "hash mismatch", so the test passes for the wrong reason.

### F8 [MINOR] DS lint still misses parts of R-A2, R-A3 and R-A4; RULES.md describes the old coverage

- Where: `eslint.config.js:9-42`; `docs/design-system/RULES.md:10`
- Reproduction: same probe file. None of these is flagged:
  - `<dialog>` (listed in R-A4);
  - `12 + 'px'`;
  - `rem` and `em` literals (R-A3);
  - named colours and `oklch()` (R-A2);
  - `<img>`, `<a>`, `<h1>`, `<form>`, `<label>`, `<nav>`, `<main>`.
- Expected: at least `dialog` and `rem`/`em` are covered. The R-A4 parenthetical ("ESLint enforces the button, input and select part") is updated, and the lint message names the indexed components (`TextField`, `DataTable`, `Dialog`) rather than `Textarea` and `Table`, which do not exist.
- Actual: as above. The reviewer's grep remains the backstop.

### F9 [MINOR] Boundaries: build-agent edited `src-tauri`; no briefs or reports for the round-1 fix tasks

- Where: commit d9183c4 (K-PLT-010, build-agent) edits `apps/desktop/src-tauri/tauri.conf.json`, which belongs to backend-builder in the roster. Commit 490aa29 appends an "Orchestrator routing" section to `docs/reviews/m0-foundations-round-1.md`, which belongs to the reviewer.
- Expected: owner paths are respected, or an escalation is recorded, and the fix tasks have briefs and agent reports in the plan folder.
- Actual: the routing came from my own round-1 fix table, which put F8 in the build-agent task, so this is a routing error rather than agent overreach. No briefs and no agent reports exist for K-PLT-008, K-PLT-009, K-PLT-010 or K-DSY-002, so I could check their claims only against the code.

### F10 [MINOR] Money input edge cases: oversized Numpad entry crashes PaymentPanel; WeighingLabel accepts a wrong-length item code

- Where:
  - `packages/design-system/src/components/eur/eur.ts:62-68` (`parseCents`);
  - `PaymentPanel/PaymentPanel.tsx:74`;
  - `WeighingLabel/WeighingLabel.tsx:55` with `Barcode/Barcode.tsx:28` (pre-existing, missed in round 1).
- Reproduction:
  - P17: `PaymentPanel total={3_000_000} defaultReceived="999999999999"` throws `TypeError: amount must be an integer number of micro-euros, got 999999999996000000` during render. P16: 11 digits already throw. The `Numpad` has no length limit, so key-mashing reaches this. `parseCents('99999999999999999')` returns `1e19`, which is not a safe integer.
  - P18c: `WeighingLabel itemCode="123"` renders a barcode from 10 digits: `ean13` computes a check digit over a short array and indexes undefined patterns. The result is an unreadable or wrong EAN on a price label.
- Expected:
  - `parseCents` caps the input (or the PaymentPanel `Numpad` gets a maximum length) and never returns an unsafe integer.
  - `WeighingLabel` or `ean13` throws unless `itemCode` is exactly 5 digits (`/^\d{5}$/`) and the 12-digit payload is all digits.
- Actual: as above. MINOR because there are no consumers yet.

### F11 [NIT] `VITE_STORYBOOK_URL` is undocumented

- Where: `apps/desktop/src/app/storybook.ts:6`
- Native builds hide the design-system button unless this variable is set. No doc or CI step mentions it. Add one line to `docs/harness/CI.md` or the desktop module doc.

## Fix tasks (when CHANGES_REQUESTED)

| ID | Owner | Model | Closes | Acceptance command |
| --- | --- | --- | --- | --- |
| (new) | build-agent | sonnet | F1, F2 | `actionlint .github/workflows/ci.yml` passes. A single `workflow_dispatch` run on the working branch, not cancelled by a push, has `build-android` green with the APK artifact uploaded, and `build-web`, `build-windows` and `build-ios` still green. |
| (new, optional this round) | backend-builder | sonnet | F3, F7 (F4, F6 can wait for the sync milestone) | `pnpm --filter @kilo/db test typecheck`. Re-importing the device's own stored events gives `duplicates: n, rejected: []`. A different event that reuses a stored id is rejected. A re-hashed seq-1 event with a non-genesis prevHash is rejected, and the test fails when the genesis check is removed. |
| (new, optional this round) | design-system-agent | sonnet | F5, F10, F8 (RULES and lint message wording) | `pnpm --filter @kilo/design-system test typecheck`. New tests: `DayClose` and `TicketPanel` show a total equal to the sum of the displayed lines for unaligned input with `PROD` stubbed. `PaymentPanel` with a 17-digit received string renders without throwing. `WeighingLabel` with `itemCode="123"` throws. |

Only the first row is required for APPROVE. The other rows are MINOR and can be scheduled by the orchestrator.

## Probes run

Probes live in `/tmp/claude-0/s/018977975287/scratchpad/probes2` (event store, run against the round-2 worktree) and were run once inside the scratch worktree for the DS (then deleted).

- Round-1 P1, P2, P3, P6: all now rejected or isolated, `verify()` ok (see the status table).
- P4: `canonicalJson({d: new Date(0)})` throws (F13 closed).
- P5: simulated day on IndexedDB, 800 events. `verify()` ok in 59 ms, append 0.34 ms on average, 0.65 ms at 801 events.
- P7: two store instances on one device, 4 of 10 appends rejected, chain intact (round-1 F10, still open).
- P8, P8c: forked remote chain in several arrival orders, rejected, `verify()` ok.
- P9: a different valid event reusing a stored id is counted as a duplicate (F3).
- P10: extra field, empty `sale.completed` payload and `2026-02-30` timestamp imported; uppercase prevHash, `null` and `42` rejected (F6).
- P11: import cost at 5 000 events is 16.5 ms against 0.4 ms for an append (F4).
- P12: an echo of own events is rejected rather than deduplicated (F3).
- P13 to P18 (DS, jsdom): TicketPanel throws in dev on unaligned lines; DayClose shows 3,83 for lines summing to 3,84 (F5); `parseCents` of `19,275` gives 1927, of `1.5` gives 150, of 17 digits gives 1e19; PaymentPanel throws at 11 and 12 digits (F10); WeighingLabel prints 1,01 € and encodes `2112345001012`; it throws above 999,99 €; it accepts a 3-digit item code (F10).
- Mutations in the scratch worktree:
  - Each caught: removing the local-device check (2 tests fail), the predecessor check (2), the successor check (2) or the shape validation (4); removing the clone in MemoryBackend (1); half-up to strict in `microsToCents` (4); truncating in WeighingLabel (2).
  - Not caught: removing the importRemote genesis check (F7).
  - Equivalent: printing `eur(total)` instead of `eur(totalCents * MICROS_PER_CENT)` in WeighingLabel survives because it is the same value.
- Storybook (Playwright on `vite preview` of the full build): 118 stories each rendered in `iframe.html`; no page error, no error display.
- Shell (Playwright): Storybook button present on the web build. Touch targets: nav items 87×74, toggle 1128×48, button 230×48. The theme toggle persists across navigation. No console errors.
- DS-compliance lint probe and grep of `apps/desktop/src`: see F8; the app itself has no hits.

## Open questions for the human

- Still open from round 1: the floor rule reading (question 2), the arrival score shape (question 3), when to anchor the chain head (question 4), and confirmation of the orchestrator default "DS money props are integer micro-euros" (question 5, now implemented).
- `hatchling` as the analytics build backend is not on the approved dependency list. Approve or replace?
