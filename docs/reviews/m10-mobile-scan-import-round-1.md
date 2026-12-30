# Review: m10-mobile-scan-import, round 1

- Reviewer: reviewer (opus)
- Branch: claude/laughing-maxwell-ba0ilt against origin/main (merge base 49da328)
- Commit reviewed: 90b7f81
- Date: 2026-12-30

## Verdict

CHANGES_REQUESTED

No BLOCKER, five MAJOR. Every suite passes, but an opening lot can be stocked with a date that does not exist, the same
sales file counts twice, goods received on a phone can be missing from stock without a word, an item code can point to
two products on two devices, and the « Décision provisoire » rule was applied to one M10 decision only.

## Verification run by the reviewer

| Command | Result | Notes |
| --- | --- | --- |
| `pnpm install --frozen-lockfile`, `prettier --check .`, `pnpm lint`, `pnpm typecheck` | pass | |
| `pnpm --filter @kilo/<pkg> test` | pass | core 894, db 661 (1 skipped), design-system 732, server with PostgreSQL 547, desktop 729, store 47 |
| `uv run pytest` (analytics) | pass | 213 |
| `node --test scripts/*.test.mjs` | pass | 37 |
| `pnpm build` | pass | |
| Playwright, desktop and store | pass | desktop 47: 46 in the full run, and the guided install of `m5-acceptance` run alone with the PostgreSQL administrator URL (skipped without it); store 28 |
| `cargo check`, Tauri, Android and iOS shells, GitHub CI | not run | see « Not verified » |

## Acceptance criteria

Tasks without a row met their criterion as far as the suites above and the reading of the diff show.

| Task | Criterion | Met | Evidence |
| --- | --- | --- | --- |
| K-PLT-150 | Same winner on every device whatever the arrival order | no | F4 (`itemCode`); supplier codes and GTIN converge in 60 random runs |
| K-PLT-151 | Second run creates no duplicate; interruption resumes | yes | Probe: second run 0 events; 1,200 products resumed after a stop, 1,200 in the end |
| K-PLT-151, K-PLT-153 | Opening stock keeps invariant 9 | no | F1 |
| K-PLT-156, K-PLT-157 | Import shown and idempotent | no | F2 when a file is chosen twice; a second identical import writes nothing |
| K-PLT-156 | Fiscal outputs unchanged | yes | `sales-history.test.ts` « FISCAL: exclusions », assertions read; `salesHistory` is read only by the grid and the history query |
| K-PLT-154 | Phone receipts reach the till | partly | F3 when the delivery is validated elsewhere first |
| K-PLT-162 | Late device recovers refused events | yes | Probe with the code of `origin/main` as the old client, then updated: same lots, stock, references and history, chain valid |
| K-RCV-012, 013, 016, 017, 018, 019, 020 | Receiving on the phone | yes | Desktop unit tests and e2e, fake camera only |

## Invariants

| # | Invariant | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Append-only events with hash chain | ok | New facts are new events; `verify()` true after the old client, update and sync probe; audit tests pass |
| 2 | Sale never waits on the network | ok | e2e: scan, import and receiving with the server cut |
| 3 | Frozen price snapshots | ok | No change to stored tickets or labels in the diff; suites pass |
| 4 | Scale weight unmodified | ok | Not touched by the diff |
| 5 | Rounding up, margin at or above target | ok | Rules not touched; golden vectors pass |
| 6 | FEFO allocation, bulk bin lot | at risk | Rule unchanged, but F1 lets an impossible date enter the order |
| 7 | No grid reorder during open ticket | ok | `sales-history.test.ts` « keeps the open ticket grid », e2e `till-outdated` |
| 8 | No out-of-stock product in a top slot | ok | Rule not touched; suites pass |
| 9 | Lot and expiry required for packaged goods | weakened | A missing lot or date is still refused; F1 accepts a date that does not exist (DLC 2027-02-31) |
| 10 | No deletion path, no customer data | ok | Removal is an event; customer columns are hidden in the mapping, also when chosen by hand |

## Findings

### F1 [MAJOR] Opening stock accepts a DLC that does not exist

- Where: `packages/db/src/kilo/import-commands.ts:143` (format check only), `apps/desktop/src/lib/format.ts:20` (`isoFromFr`), used by `apps/desktop/src/features/import/ToComplete.tsx`
- Reproduction: import a packaged product without lot, « Saisir lot et date », type 31/02/2027, save. Done in Chromium; `2027-13-45` is also accepted by the command.
- Expected: refused, as a delivery is (`validateDelivery` returns `bad_expiry_date`).
- Actual: the lot is created with expiry `2027-02-31` and its stock is recorded. The event cannot be corrected.

### F2 [MAJOR] The same sales file chosen twice counts double

- Where: `apps/desktop/src/features/import/SalesWizard.tsx:145` (`choose` appends), `packages/core/src/import/sales.ts:376` (`aggregateSalesRows`)
- Reproduction: choose `ventes.csv` (15,00 EUR), choose it again, continue, simulate, import. Done in Chromium.
- Expected: the repeated file or rows are reported, as identical stock rows are (K-PLT-161).
- Actual: the report shows 30,00 EUR with no warning and the event stores twice the quantity. Two exports overlapping in time do the same. Statistics and the grid are wrong; fiscal totals are not affected.

### F3 [MAJOR] Phone and till on the same delivery: goods missing from stock, or counted twice, without a warning

- Where: `packages/db/src/kilo/state.ts:473` (`activeLines`), `packages/db/src/kilo/commands.ts:1375`, `apps/desktop/src/features/receiving/model.ts:37`
- Reproduction (db probe, two devices, then sync):
  - a. A validates; B, offline, adds a line of 5 packs. The delivery shows as validated with the 5 packs, but there is no lot, stock or register row for them.
  - b. Both validate offline. Stock is 24 kg instead of 12, with two lots.
  - c. Both add one pack to the same line (1 pack). Two lines of 2 packs stay, so 4 packs instead of 3.
- Expected: at least a warning naming the delivery, as exists for a removed line (`validatedDespiteRemoval`), and the case written in `docs/modules/receiving.md`.
- Actual: nothing on screen or in the docs. In case a, a recall misses the goods.
- Note: `origin/main` gives the same results, so this is not a regression. M10 makes a phone receiving next to the till the normal use, and repeated scans now go through case c.

### F4 [MAJOR] An item code can resolve to different products on different devices, permanently

- Where: `packages/db/src/kilo/state.ts:1152` (`if (!holders.has(productId))` keeps the first claim to arrive, not the earliest)
- Reproduction: three offline devices; A gives code 12 to P, then B gives it to Q, then C gives it to P; all sync through a server. A and B resolve 12 to P, C resolves it to Q. Also 3 divergent runs of 60 in a random test, all on the item code.
- Expected: same winner everywhere (brief K-PLT-150, point 6).
- Actual: the till of C sells Q for the code that is P elsewhere.
- Test gap: replacing the line by an unconditional `set` leaves the whole `src/kilo` suite green.

### F5 [MAJOR] « Décision provisoire » missing on the import screens

- Where: `apps/desktop/src/features/import/` (`CatalogueWizard.tsx`, `Report.tsx`, `ToComplete.tsx`, `SalesWizard.tsx`); only `SalesHistory.tsx:35` has a flag (`m101`)
- Reproduction: count `provisional-*` on the hub, files, report, result, list to complete, lot dialog and sales report: 0 on each.
- Expected (human rule 2026-12-16): a provisional fiscal decision that shows on screen is flagged with the placeholder in force.
- Actual: M10-2 and M10-8 (opening stock, manual prices), M10-7 (label « non renseigné ») and M10-10 (import on a register) are PLACEHOLDER in the checklist and visible on these screens without the flag. The plan and checklist part of the rule is done.

### F6 [MINOR] Two unbalanced quotes hide the rows between them

- Where: `packages/core/src/import/csv.ts:100`
- Reproduction: five products, the first name `"Pates` and the fourth `"Lait"`. Two rows are read, the first with a name of several lines, and no issue is reported.
- Expected: a warning on a cell containing line breaks. Actual: three products silently absent (the file row count is shown).

### F7 [MINOR] One waiting opening stock completed on two offline devices is stocked twice

- Where: `packages/db/src/kilo/import-commands.ts:134`
- Reproduction: db probe, 10 instead of 5 units after sync. « Importez sur un seul appareil » covers the import, not this list.

### F8 [MINOR] Changing the source name leaves the same stock waiting twice

- Where: `packages/db/src/kilo/state.ts:253` (`openingKey` includes the source)
- Reproduction: import under `geskopro`, then the same files under `autre`. A product matched by barcode has two waiting entries of 5. The sales history of both sources is also added (30,00 for 15,00 EUR).

### F9 [MINOR] Reassigning a code reports success when it has no effect

- Where: `packages/db/src/kilo/commands.ts:1163`
- Reproduction: device clock behind the previous claim. The command succeeds and the next scan still gives the old product.

### F10 [MINOR] Codes waiting in a delivery validated elsewhere disappear

- Where: `apps/desktop/src/features/receiving/ReceivingScreen.tsx:98`
- By reading, not run: when a sync brings the validation, the workspace closes and its held codes are no longer shown.

### F11 [MINOR] Update order and licence notices

- `docs/plans/post-mvp-checklist.md` M10-6 says the update order is in the release notes; `CHANGELOG.md` has no M10 entry yet.
- `zxing-wasm` is MIT, but the bundled zxing-cpp is Apache-2.0 (its README). No notice ships with the apps. To settle before the release.

## Open items of the test report

| Item | Judgement |
| --- | --- |
| Sheet without a code, code moved to a new product: two commands | MINOR, acceptable for the pilot; a duplicate product stays visible |
| `ToComplete` outside the write lock | Acceptable on one device by reading: the second write is refused (`not_found`). See F7 for two devices |
| Lots not linked to their line | Cause of the weak detection in F3; solve it there |
| Duplicated supplier line without a choice | MINOR, acceptable |
| `SegmentedControl` without `disabled` | MINOR, acceptable: changes are ignored while saving |
| `01` with a wrong check digit kept as a supplier code | Acceptable: the person sees an unknown code |
| Timed tests on a loaded machine | Acceptable: they passed here (audit of 12,069 events 3.3 s) |

## Other checks

- Design system: no hex, rgb, pixel literal, inline style or raw control added in `apps/desktop/src/`. `INDEX.md` and `RULES.md` updated.
- Boundaries: each task commit stays in its owner's paths.
- Security: the desktop CSP adds `'wasm-unsafe-eval'` only; a mobile token is refused import events by the server (integration test); a cashier is refused the import commands (probe); the CSV report neutralises formulas (probe).
- Speed: a scan with 5,000 references takes 15 to 30 ms in Node (memory store).

## Fix tasks

| ID | Owner | Model | Closes | Acceptance command |
| --- | --- | --- | --- | --- |
| K-PLT-165 | backend-builder | sonnet | F1, F4, F7, F9 | `pnpm --filter @kilo/db test`, with tests for an impossible date and three devices in every arrival order |
| K-PLT-166 | backend-builder | sonnet | F2, F6 (core, db) | `pnpm --filter @kilo/core test && pnpm --filter @kilo/db test`: repeated rows and multi-line cells reported |
| K-RCV-021 | backend-builder | sonnet | F3 (query and docs) | `pnpm --filter @kilo/db test`: late line and double validation listed on every device |
| K-RCV-022 | frontend-builder | sonnet | F3 (warnings), F10 | `pnpm --filter @kilo/desktop test` |
| K-PLT-167 | frontend-builder | sonnet | F1 (field), F2 (screen), F5 | `pnpm --filter @kilo/desktop test`: date error shown, repeated file refused, flags present |

F8 and F11 can go to the checklist.

## Probes run

Scripts and logs: `/tmp/claude-0/s/340638423423/scratchpad/review1/` (`probes/`, `ui/`, copies `old/` and `mut/`).

- Two and three offline devices, codes in random orders, old client then update, import twice, resumed, launched twice at once, under another source, malformed and oversized values, dates, formulas.
- Mutations in a scratch copy: superseded days, removed lines and the code winner are caught by tests. Not caught: the item-code claim (F4), and the rule ignoring a reassignment to a reference of another supplier (`packages/db/src/kilo/codes.ts:57`); add a test for it in K-PLT-165.

## Not verified

- Real phones, parcels and scanners; the camera and WebAssembly inside the Tauri, Android and iOS shells; a real GeskoPro export.
- GitHub CI on this commit.

## Open questions for the human

- None blocking. For F3, a warning is enough for this review; correcting stock automatically would be a product decision.
