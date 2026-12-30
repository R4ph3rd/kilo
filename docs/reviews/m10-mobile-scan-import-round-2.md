# Review: m10-mobile-scan-import, round 2

- Reviewer: reviewer (opus)
- Branch: claude/laughing-maxwell-ba0ilt against origin/main (8c70365, version 0.1.2, merged in)
- Commit reviewed: 3848be2 (round 1: 90b7f81)
- Date: 2026-12-30

## Verdict

APPROVE

No BLOCKER and no MAJOR. The five MAJOR findings of round 1 are closed, each checked again with my own probes. Six MINOR
and two NIT remain; none loses data.

## Verification run by the reviewer

| Command | Result | Notes |
| --- | --- | --- |
| `pnpm install --frozen-lockfile`, `prettier --check .`, `pnpm lint`, `pnpm typecheck`, `pnpm build` | pass | |
| `pnpm -r test`, with PostgreSQL | pass | core 907, design-system 833, launcher 22, db 694 (1 skipped), server 635, desktop 843, store 47 |
| `uv run pytest` (analytics) | pass | 213 |
| `node --test scripts/*.test.mjs` | pass, with a condition | 56 without a built Storybook in `apps/desktop/dist` (the CI case); 7 failures when one is there, see N2 |
| Playwright, desktop and store | pass | 49 and 28, none skipped |
| `cargo check`, Tauri, Android and iOS shells, GitHub CI | not run | |

## Findings of round 1

| # | State | Evidence |
| --- | --- | --- |
| F1 impossible date | closed | The command refuses `2027-13-45` (`bad_expiry_date`); in Chromium 31/02/2027 shows « Cette date n’existe pas. » and cannot be saved, 29/02/2028 can |
| F2 sales file twice | closed | Same file twice: 15 EUR, not 30, also with the lines in another order. A day that differs between two files is not written without a choice |
| F3 two devices, one delivery | closed | 150 random runs on two devices: no stock difference without a warning, except a line removed on one device (N3); same list on both devices |
| F4 item code | closed | Three-device case gives P everywhere; 0 divergent run of 60 (3 in round 1); the mutation is now caught |
| F5 « Décision provisoire » | closed | Flags counted on the hub, files, report, result, lot dialog and sales screens |
| F6 quotes | closed | `swallowed_rows` reported, number of lines shown |
| F7 opening stock twice | closed | Listed on both devices with both lots, closed by the manager only |
| F8 other source name | partly closed, accepted | The sales history is no longer added without a choice. The waiting stock still doubles: checklist M10-15 |
| F9 late clock | closed | The next scan gives the chosen product |
| F10 waiting codes | closed | By reading and its unit test: they move to the next delivery |
| F11 changelog, licences | closed | M10 entry present; `THIRD-PARTY-NOTICES.txt` is in the web build that the shells package |

## New code

- `issue.settled`: hides a warning, changes no stock. Refused without a note, with an unknown id or, for opening stock, from a cashier (probe) and from a mobile token (server test). Chain valid and audit empty after sync.
- Optional fields: the code of `origin/main` accepts a `delivery.validated` carrying `lines` (probe). `code_alias.reassigned` is not in any released version.
- False alarms: none on 60 deliveries made with the old code, 60 with the new one (edits, repeated lots, removals) nor on the two trial datasets (32 and 48 deliveries).
- Closing: every case of the 150 runs could be closed, and stayed closed on the other device. A case closed while the delivery is open is listed again after validation, which is right.
- Sales days: repeated, reordered, overlapping, split and partly invalid files, a second source, and a partial file replacing a stored day. Every day left out or replaced is counted on the report.
- Write lock: released in a `finally`; each dialog shows its error and can be closed again. If a write never ended, the dialog would stay locked until a reload (by reading).
- Mutations: 8 of 9 caught. Not caught: matching old lots to lines by date (`packages/db/src/kilo/issues.ts`, `l.expiry === lot.expiry`).
- Merge of 0.1.2: no conflict leftover found; server, launcher and design-system suites pass.
- Design system and boundaries: no raw value or control added in `apps/desktop/src/`; each commit stays in the paths its brief gives.

## Invariants

| # | Invariant | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Append-only events with hash chain | ok | Settling is a new event; `verify()` true after two-device sync |
| 2 | Sale never waits on the network | ok | e2e offline scenarios |
| 3 | Frozen price snapshots | ok | Not touched by the fixes; suites pass |
| 4 | Scale weight unmodified | ok | Not touched |
| 5 | Rounding up, margin at or above target | ok | Not touched; golden vectors pass |
| 6 | FEFO allocation, bulk bin lot | ok | Rule not touched; impossible dates can no longer enter |
| 7 | No grid reorder during open ticket | ok | e2e `till-outdated`, grid tests |
| 8 | No out-of-stock product in a top slot | ok | Not touched; suites pass |
| 9 | Lot and expiry required for packaged goods | ok | F1 closed |
| 10 | No deletion path, no customer data | ok | Kilo removes and merges nothing by itself |

## Findings

### N1 [MINOR] Each write on an open delivery checks every delivery of the store

- Where: `apps/desktop/src/features/issues/DeliveryIssues.tsx:19` reads all cases, then filters; `queries.deliveryIssues(deliveryId)` exists.
- Reproduction: 1,500 deliveries of 20 lines, measured in Node on this machine: 58 ms with one version per line, 262 ms with four, 1,180 ms for 4,500 deliveries. One delivery alone: 0 ms. A phone will be slower.
- Expected: the open delivery asks for its own cases. The list and Gestion need all of them, but could skip settled years.

### N2 [MINOR] The scripts tests fail, and delete the built Storybook, after a full web build

- Where: `scripts/third-party-notice.test.mjs:128` runs `build:web`, which empties `apps/desktop/dist` while `scripts/package-server.test.mjs` reads it.
- Reproduction: `pnpm --filter @kilo/desktop build:web:full`, then `node --test scripts/*.test.mjs`: 7 failures. Run again: 56 pass, and `dist/storybook` is gone.
- CI is not affected: no Storybook is built at that step. Build into a temporary folder instead.

### N3 [MINOR] A line removed on one device and validated on another is not in the list of cases

- Where: `packages/db/src/kilo/issues.ts`, `apps/desktop/src/features/receiving/ReceivingScreen.tsx`
- Reproduction: 5 of the 150 random runs: stock higher than the lines shown, `deliveryIssues` empty.
- The device that removed the line warns until the screen is left; the delivery detail warns for ever, with no « C’est réglé ». Nothing in Gestion.

### N4 [MINOR] Leaving a delivery opened from a warning shows its detail, unasked

- Where: `apps/desktop/src/features/receiving/ReceivingScreen.tsx:140` (`initialDetail={linked}` at every return)
- Reproduction (Chromium): open delivery with two versions of a line, Gestion, « Voir la réception », then « Retour aux réceptions »: the detail dialog opens and offers « C’est réglé » on a delivery still open.

### N5 [MINOR] M10-15 is out of date

- `docs/plans/post-mvp-checklist.md` M10-15 and the import entry of `CHANGELOG.md` still say another source name doubles the sales history. It now needs a choice; only the waiting stock doubles.

### N6 [MINOR] The date part of the old-lot matching has no test

- Where: `packages/db/src/kilo/issues.ts` (`stockedLots`). Removing the comparison leaves the five related test files green.

### N7 [NIT] Two registers with the same sales on one day count once, without a choice

- Where: `packages/core/src/import/sales-files.ts`, kind `identical`. The report says so, but offers no way to add them.

### N8 [NIT] A quote that takes in lines from the header row is not reported

- Where: `packages/core/src/import/csv.ts` (`endRow`), by reading.

## Follow-up tasks (not blocking)

| ID | Owner | Closes |
| --- | --- | --- |
| to number | frontend-builder | N1, N4 |
| to number | build-agent | N2, changelog part of N5 |
| to number | backend-builder | N3, N6, N7, N8 |
| orchestrator | orchestrator | checklist part of N5 |

N1 and N2 are the ones worth doing before the release.

## Probes run

Scripts: `/tmp/claude-0/s/340638423423/scratchpad/review1/probes/`; logs, interface probes and mutations: `/tmp/claude-0/s/340638423423/scratchpad/review2/`.

## Not verified

- Real phones, parcels and hand scanners; camera and WebAssembly inside the Tauri, Android and iOS shells; a real GeskoPro export.
- GitHub CI on this commit.

## Open questions for the human

- None that blocks. M10-18 (a surplus recorded as a loss) and M10-19 (`issue.settled` in the signed log) wait for the fiscal opinion, like the other provisional rows.
