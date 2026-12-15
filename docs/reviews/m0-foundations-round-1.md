# Review: m0-foundations, round 1

- Reviewer: reviewer (opus)
- Branch: `claude/vibrant-rubin-wv6b4n` at c6c546f (merge of `kilo/m0-foundations` at f082f7d; same tree) against d3a3349
- Commit reviewed: c6c546f
- Date: 2026-12-15

## Verdict

CHANGES_REQUESTED

Every command in the plan passed when I reran it, and the core money code, the golden vectors and the Storybook route all hold up when probed. Three MAJOR findings remain. First, `importRemote` lets one bad sync batch permanently break chain verification. Second, the design system does float money arithmetic that already makes a weighing label's barcode price differ from its printed price. Third, the app shell uses a raw layout element, which breaks R-A6.

## Verification run by the reviewer

All of this ran in a separate worktree at c6c546f: `pnpm install --frozen-lockfile`, then each command below.

| Command | Result | Notes |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | pass | |
| `pnpm lint` | pass | |
| `pnpm exec prettier --check .` | pass | |
| `pnpm typecheck` | pass | |
| `pnpm test` | pass | core 12, db 19, design-system 192 (54 files), desktop 7, server 1 |
| `pnpm build` | pass | |
| `pnpm --filter @kilo/desktop build:web:full` | pass | `dist/storybook/index.html` present |
| `pnpm e2e --trace off` | pass | 4/4, none skipped (storybook test ran) |
| `cd analytics && uv run pytest` | pass | 15 passed |
| `actionlint .github/workflows/ci.yml` (1.7.7) | pass | |
| `cargo check --locked` in `apps/desktop/src-tauri` | pass | 59 s, separate target dir |
| Release jobs (Windows, web, Android, iOS) | not run | they run only on push to `main` and have never run (see F6) |

## Acceptance criteria

| Task | Criterion | Met | Evidence |
| --- | --- | --- | --- |
| K-PLT-001 | install, lint, typecheck, test, build green | yes | table above |
| K-PLT-001 | `pnpm e2e` green | yes | 4/4 |
| K-PLT-001 | `uv run pytest` green | yes | 15 passed |
| K-PLT-001 | DS-compliance ESLint rules (hex, px, raw button/input/select) on `apps/desktop/src` | yes, narrow | Probe file: hex, px, button, input and select are flagged. rgb(), inline `style`, template px, textarea and table are not (F5) |
| K-DSY-001 | DS typecheck and test | yes | 192 tests |
| K-DSY-001 | build-storybook with `STORYBOOK_OUT` | yes | built to `apps/desktop/dist/storybook` through `build:web:full` |
| K-DSY-001 | 43 components plus stories, INDEX.md and RULES.md | yes | `src/index.test.ts` asserts 43 + eur + 5 layout primitives and an exact INDEX match; 50 story folders |
| K-DSY-001 | Visual identity with the source | yes (CSS) | Normalised diff of `bundle.css` against `kilo.css` + `preview.css`: additions only (layout primitives); `tokens.json` identical; `tokens.css` differs only in font `url()` paths; `body{padding:16px}` moved to Storybook preview |
| K-DSY-001 | ean13 checksum on known vectors | yes | `Barcode.test.tsx` |
| K-PLT-002 | core and db test, typecheck | yes | 12 + 19 |
| K-PLT-002 | No update or delete methods; tamper fails `verify()` at that index | yes | test plus mutation: removing the prevHash check fails 2 tests |
| K-PLT-002 | importRemote: duplicates, delays, reordering | yes, partial | tested; but it accepts events that break the chain permanently (F1) and malformed events (F2) |
| K-ANA-001 | pytest green, ≥ 50 pricing and ≥ 30 scoring vectors, lentils and tomatoes | yes | 60 and 50 vectors; lentils 6.293564 → 6.30, margin 0.350664; tomatoes 3.931677 → 3.95, 0.303247; cost 3.877551 and 2.608696 match the spec's 3,88 and 2,61 |
| K-ANA-001 | Deterministic regeneration | yes | `test_regeneration_deterministic` |
| K-ANA-001 | 10 000-case property loop, margin ≥ target | yes | `test_property_margin_at_least_target` |
| K-PLT-003 | actionlint, build:web, cargo check | yes | reproduced |
| K-PLT-003 | Release jobs on main for Windows, web, Android and iOS | configured, unverified | F6 |
| K-PLT-004 | desktop test and typecheck, lint | yes | |
| K-PLT-004 | e2e: title, navigation, /storybook/ 200 | yes | also probed: `/storybook/?path=/story/actions-button--primary` renders `button.kl-btn` in the preview iframe; `index.json` has 169 entries including Introduction and Foundations; no 4xx and no page errors |
| K-PLT-004 | Only indexed components, no raw layout | no | F4 |
| Human scope | DS maintained in repo, Storybook at `/storybook/` in the web build | yes | probe above |
| Human scope | CI checks and e2e on every push; main builds 4 targets | partial | checks and e2e verified (the test report also cites a green CI run on 55e4eb7, which I did not reproduce); release jobs never executed (F6) |

## Invariants

| # | Invariant | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Append-only events with hash chain | ok, with F1 | `EventStore` has no update or delete method (tested). SHA-256 chain with genesis `0`×64. Verified after a simulated day (400 sales + 400 stock moves on IndexedDB: verify ok in 56 ms). Weak point: `importRemote` can append events that break the chain permanently (F1) |
| 2 | Sale never waits on the network | not applicable | No sale path at M0. `SyncStatus` shows offline (probed with Playwright offline). The web build has no service worker, so it cannot cold-start offline; the desktop bundle carries its assets |
| 3 | Frozen price snapshots | not applicable | Types ready: `SaleLine.unitPriceMicros` + `priceSnapshotId`, `PrintJob.priceSnapshotId` |
| 4 | Scale weight unmodified | not applicable | Quantities are integer grams; `ScaleReadout` takes the weight as a string |
| 5 | Rounding up, margin at or above target | ok (reference) | My independent Decimal recomputation of all 60 pricing vectors gives 0 diffs and 0 margins below target. `roundUpToStep` is BigInt ceiling; the up→down mutation fails the core tests. Not consumed by TS yet (M3) |
| 6 | FEFO allocation, bulk bin lot | not applicable | |
| 7 | No grid reorder during open ticket | not applicable | RULES R-G5 records it |
| 8 | No out-of-stock product in a top slot | ok (reference) | Python oracle excludes `stock_qty <= 0`. Independent recomputation of the 50 scoring vectors: 0 diffs, no ineligible id in any `dynamic` list |
| 9 | Lot and expiry required for packaged goods | not applicable | |
| 10 | No deletion path, no customer data | ok | No delete or update API in db; the app shell writes nothing. Entities hold no customer personal data (`User` is staff, `Supplier.siret` is business data) |

Money without floats in `packages/core`: ok. The only non-BigInt conversion is `Number(n)` after a safe-integer range check (`money.ts:29`). Float money exists in `packages/design-system` (F3).

## Findings

### F1 [MAJOR] `importRemote` accepts events that permanently break the chain, including events claiming the local device

- Where: `packages/db/src/event-store.ts:134-160`
- Reproduction: probes P1 and P2 (vitest, outside the repo).
  - P1: local store `dev-A` appends seq 1. A second `dev-A` store produces seq 1-3. `local.importRemote([seq2, seq3])` returns `{"imported":2}`.
  - P2: import seq 1 from chain X and seq 2 from chain Y of `dev-B`; both are accepted.
- Expected: the import refuses any event whose `deviceId` is the local device. It also refuses an event whose `prevHash` contradicts a stored predecessor, or whose `hash` contradicts a stored successor's `prevHash`. `verify()` stays `ok` after any import.
- Actual: only the event's own hash is checked.
  - P1: `verify()` now returns `{"ok":false,"brokenAt":1,"reason":"prevHash does not match event seq 1"}`, `head()` reports seq 3 from the foreign chain, and the next local append gets seq 4 chained onto it.
  - P2: `verify()` fails, and keeps failing after later local appends.
  - In both cases, nothing can repair it, because the log is append-only (invariants 1 and 10).
- Realistic trigger: a reinstalled device reusing its id, or a server echoing a corrupted event. The test "detects a broken remote link" asserts this behaviour as correct.

### F2 [MINOR] `importRemote` does no structural validation of external events

- Where: `packages/db/src/event-store.ts:134`
- Reproduction: probe P6 imports one event with `seq: 1.5` and one with `seq: "1"` and `payload: "not-an-object"`, both re-hashed. Result: `{"imported":2}` and `verify()` returns ok.
- Expected: reject events with a non-integer or non-positive `seq`, an unknown `type`, a non-object `payload`, malformed hashes or a non-ISO `at` (security checklist: validate input from external APIs).
- Actual: they are stored. MINOR only because no sync transport exists yet. Fix it together with F1.

### F3 [MAJOR] Design-system components do float money arithmetic; a weighing label can print one price and encode another

- Where:
  - `packages/design-system/src/components/WeighingLabel/WeighingLabel.tsx:28` (barcode cents) against `:43` (printed `eur(total)`)
  - `TicketPanel/TicketPanel.tsx:34`
  - `PaymentPanel/PaymentPanel.tsx:29-30,56`
  - `DayClose/DayClose.tsx:26`
  - All are ported verbatim from `docs/design-system/source/components/bundle.js`.
- Reproduction (Node 22, same ICU as the app):
  - `eur(1.005)` gives `1,01 €` while `Math.round(1.005*100)` gives `100`. `WeighingLabel` with `total=1.005` prints 1,01 € and encodes 1,00 € in the price-embedded EAN-13 (`'21'+itemCode+'00100'`).
  - `TicketPanel` lines `[1.005, 2.675, 0.145]` display 1,01 + 2,68 + 0,15 = 3,84, but the total and the « Encaisser » button show 3,82.
- Expected: money crosses the component boundary as integer micro-euros (CLAUDE.md conventions: never floats), or as caller-computed values. Components render; they do not sum, round or encode amounts from floats. The barcode price and the printed price come from the same integer.
- Actual: floats in, a rounding path different from `eur()`, and disagreement on half-cent inputs. Nothing consumes these components yet, so an API change costs nothing now. Once M2 (till) or M3 (labels) uses them, this would be a BLOCKER on invariant 3 and on label correctness. The change affects the API (R-M5); there are no current consumers.

### F4 [MAJOR] Raw layout element in app code (R-A6), no escalation

- Where: `apps/desktop/src/App.tsx:43` (`<div>` wrapping the « Ouvrir le design system » Button inside `Stack`)
- Reproduction: `grep -rnE "<(div|span|p|section)\b" apps/desktop/src`
- Expected: R-A6 allows only `Stack`, `Inline`, `Grid`, `Panel` and `PageLayout` as layout in app code. `Inline` already keeps a single Button at its natural width. If neither fits, a COMPONENT REQUEST is filed.
- Actual: a raw `div`, and no report records a component request. CLAUDE.md classes design-system violations as MAJOR.

### F5 [MINOR] DS-compliance lint is narrower than RULES R-A2 to R-A4

- Where: `eslint.config.js:9-22`
- Reproduction: a probe file in `apps/desktop/src` (created in the scratch worktree, then deleted). ESLint flags only `'#ff0000'`, `'12px'`, `<button>`, `<input>` and `<select>`. It accepts `'rgb(1,2,3)'`, `` `${3}px` `` (TemplateLiteral), `style={{ color: 'red', width: 12 }}`, `className="foo"`, `<textarea>` and `<table>`.
- Expected: lint covers rgb/hsl, template-literal px, the JSX `style` attribute and the other raw elements listed in R-A4 (`textarea`, `table`, `dialog`), so the reviewer's grep is not the only safeguard.
- Actual: the gaps above. RULES.md honestly says ESLint enforces only part of R-A4.

### F6 [MINOR] The four release builds have never run; the first run will be on `main` after merge

- Where: `.github/workflows/ci.yml:56-166`
- Expected: a way to run `build-web`, `build-windows`, `build-android` and `build-ios` before merging to `main`, for example a `workflow_dispatch` trigger with `if: ... || github.event_name == 'workflow_dispatch'`. Then the human-requested delivery is shown to work rather than just configured.
- Actual: they are gated on `refs/heads/main` push only. The Capacitor 9 / Node 24 / Java 21 combination and the iOS workspace-or-project switch are untested anywhere.

### F7 [MINOR] « Ouvrir le design system » points to a route absent from desktop and mobile bundles

- Where: `apps/desktop/src/App.tsx:30`; `apps/desktop/src-tauri/tauri.conf.json:10` (`beforeBuildCommand: pnpm build:web`, no Storybook); CI Android and iOS jobs run `build:web`
- Expected: the button appears only where `/storybook/` exists (web build), or the bundles include it.
- Actual: in the Tauri, Android and iOS builds the button opens a missing path.

### F8 [MINOR] Tauri CSP disabled

- Where: `apps/desktop/src-tauri/tauri.conf.json:23` (`"csp": null`)
- Expected: a restrictive CSP (`default-src 'self'`, plus the font and style needs), since the app will handle fiscal data and print labels.
- Actual: no CSP.

### F9 [MINOR] Local database open failures are swallowed

- Where: `apps/desktop/src/app/services.tsx:46` (`.catch(() => undefined)`)
- Expected: when the IndexedDB open fails (quota, private mode, blocked upgrade), the failure is surfaced, for example as an error state in `Services` and a `Banner`. This is the offline-first store sales will depend on.
- Actual: `store` stays `null` forever and nothing signals it.

### F10 [MINOR] Two store instances with the same device id make appends fail

- Where: `packages/db/src/event-store.ts:94-113` with `indexeddb-store.ts:34-47`
- Reproduction: probe P7. Two `IndexedDbEventStore`s on one database with the same `deviceId` (two tabs of the web build) and 10 concurrent appends: 5 reject with `Append refused by backend: conflict`. `verify()` stays ok.
- Expected (by M2): a cross-context lock (Web Locks API) or a retry that recomputes seq and prevHash, so a sale write never fails for this reason.
- Actual: the chain is safe (the unique index works), but the writes are lost to the caller.

### F11 [MINOR] `MemoryEventStore` hands out live references to stored events

- Where: `packages/db/src/memory-store.ts:21,26`
- Reproduction: probe P3. Mutating `(await s.append(d)).payload`, or an element of `await s.all()`, makes `verify()` fail at index 0.
- Expected: stored events are isolated from callers (clone on add or on read, or freeze), like the IndexedDB backend.
- Actual: shared objects. This is the store the app tests inject.

### F12 [MINOR] Boundary and traceability of follow-up commits

- Where: commit 6a94572 (K-PLT-001c, build-agent task) edits `packages/design-system/scripts/build-storybook.mjs`, which is design-system-agent territory. The edit is harmless and matches the K-DSY-001 contract, but no escalation is recorded.
- Expected: owner paths are respected, or the escalation is recorded.
- Actual: commits 6a94572, 6f208ed, 51449a9, 438662c and 65a1c6d do not name the executing agent, and no agent reports are stored. I could not verify ownership for these follow-ups.

### F13 [NIT] `canonicalJson` hashes non-plain objects as `{}`

- Where: `packages/core/src/events/hash.ts:5-22`
- Reproduction: probe P4. `canonicalJson({ d: new Date(0) })` returns `{"d":{}}`.
- Expected: throw on non-plain objects, the same way it already throws on BigInt and NaN. Payload types make this unlikely today.

### F14 [NIT] Small leftovers in the shell

- `App.tsx:76`: `key={route}` on `SideNav` remounts it on every route change. It is redundant now that `SideNav` follows `active`.
- `Button iconEnd` and the `external` icon were added in K-DSY-001b for this link but are unused.
- `App.test.tsx:70`: the test "fills params" does not pass params.
- `useTheme()` keeps two independent states (Shell and Settings).
- `apps/desktop/android` and `ios` are not in `.gitignore`, although `docs/harness/CI.md` says they are not committed.
- `hatchling` (Python build backend) is not in the approved dependency list. It is a standard uv default.

## Fix tasks (when CHANGES_REQUESTED)

| ID | Owner | Model | Closes | Acceptance command |
| --- | --- | --- | --- | --- |
| K-PLT-005 | backend-builder | sonnet | F1, F2 (F11 optional) | `pnpm --filter @kilo/db test typecheck` with new tests. `importRemote` rejects an event whose `deviceId` is the local device. It rejects an event whose prevHash or hash contradicts a stored neighbour. It rejects malformed events (non-integer seq, unknown type, non-object payload, bad hash format). After each rejected batch, `verify()` returns `{ok:true}`. |
| K-DSY-002 | design-system-agent | sonnet | F3 | `pnpm --filter @kilo/design-system test typecheck build-storybook`, plus `grep -nE "Math\.round\|parseFloat\|toFixed" packages/design-system/src/components/{TicketPanel,PaymentPanel,DayClose,WeighingLabel}/*.tsx` returns nothing. New tests: `WeighingLabel` barcode price digits equal the printed price for an input that is a half-cent case in float form; `TicketPanel` total equals the sum of its displayed lines. INDEX.md rows updated (money props as integer micros or caller-computed). |
| K-PLT-006 | frontend-builder | sonnet | F4 (F7, F9 optional) | `pnpm --filter @kilo/desktop test typecheck && pnpm lint && pnpm e2e --trace off`, and `grep -rnE "<(div\|span\|p\|section)\b" apps/desktop/src --include=*.tsx \| grep -v test` returns nothing |
| K-PLT-007 | build-agent | sonnet | F5, F6, F8 (optional this round) | `pnpm lint` green. A probe file containing `rgb(`, a template-literal px, `style=` and `<textarea>` fails lint. `actionlint` passes and `workflow_dispatch` is present. A manual dispatch run of the release jobs on the working branch is green. |

## Probes run

All probes live in `/tmp/claude-0/s/018977975287/scratchpad/probes`, outside the repo.

- P1, P2 (importRemote with a foreign chain on the local device, and with a non-linking remote event): accepted, `verify()` broken permanently (F1).
- P3 (mutating returned events in `MemoryEventStore`): breaks `verify()` (F11).
- P4 (canonicalJson on Date, -0, sparse undefined, NaN): Date gives `{}`, -0 gives `0`, undefined gives `null`, NaN throws (F13).
- P5 (simulated day: 800 events on IndexedDB): `verify()` ok in 56 ms, append 0.3 ms on average, 0.9 ms at 801 events. Well inside the 300 ms per-line budget at the storage layer.
- P6 (malformed remote events): imported (F2).
- P7 (two store instances, same device): 5 of 10 appends rejected, chain intact (F10).
- Independent Decimal recomputation of the 60 pricing vectors: 0 diffs, no margin below target.
- Independent float recomputation of the 50 scoring vectors (scores within 2e-6, ranks, eligibility): 0 diffs.
- Mutations in the scratch worktree, each caught by the existing tests:
  - `roundUpToStep` up→down fails 1 core test.
  - Removing the prevHash check in `verifyEvents` fails 2 db tests.
  - `StockProjection` overwrite instead of sum fails 2 db tests.
  - Floor `>=`→`>` fails 3 pytest tests.
- Storybook at `/storybook/` on `vite preview` of the full build: manager and preview iframe load, the Button story renders, 169 index entries, no 4xx, no page errors.
- Shell in Chromium: offline event shows « hors ligne ». Touch targets: nav items 87×74, toggle 48 high, button 202×48.
- Float money in the DS: `eur(1.005)` gives `1,01`; `Math.round(1.005*100)` gives `100` (F3).
- Secrets grep over tracked sources: none. Core float grep: none.

## Open questions for the human

- Commit 59439b8 removes `Bash(git push*)` from the deny list in `.claude/settings.json`. Its message says you approved this on 2026-12-15. Please confirm; I cannot verify approvals.
- Floor rule (brief K-ANA-001): a proposal is refused if it is below the floor rounded up to the step. A non-step proposal whose margin is above the floor but below that rounded value is therefore refused. Is that the intended reading of « un prix inférieur au plancher est refusé » ?
- Arrival score: the spec says « 1 le jour de la réception ». The reference uses `1 - h/72` from the delivery time, so it is not 1 for the whole delivery day. Keep it?
- FISCAL: `verify()` cannot detect truncation of the tail of the local chain (no external anchor). When should the head be anchored (server, `day.closed.headHash`, signature)?
- DS money API for F3: integer micro-euros in props (my recommendation, consistent with the conventions) or caller-formatted strings?


## Orchestrator routing (round 1)

- Human question 1 answered: the human approved removing the `git push` deny rule in this session (AskUserQuestion answer « Remove the deny », 2026-12-15).
- Fix task IDs renumbered to avoid clashes with M1 tasks: K-PLT-005 → K-PLT-008 (F1, F2, F11), K-DSY-002 → K-DSY-002 (F3), K-PLT-006 → K-PLT-009 (F4, F7, F9, F14), K-PLT-007 → K-PLT-010 (F5, F6, F8, F12 note).
- Decision (orchestrator default, to confirm by the human, question 5): money props of design-system components become integer micro-euros; `eur()` takes micros. The app shell has no money usage yet, so the break has no consumer.
- Questions 2, 3 and 4 are forwarded to the human; defaults kept as implemented.
