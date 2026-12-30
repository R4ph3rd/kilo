# Review: m10-mobile-scan-import, round 3

- Reviewer: reviewer (opus)
- Scope: `git diff 3848be2..cd0e14f` (K-RCV-024, K-RCV-025, K-RCV-025b, K-PLT-174)
- Commit reviewed: cd0e14f
- Date: 2026-12-30

## Verdict

APPROVE

No BLOCKER and no MAJOR. N1 to N6 are closed. Three MINOR findings remain; none is a regression.

## Verification run by the reviewer

| Command | Result | Notes |
| --- | --- | --- |
| `prettier --check .`, `pnpm lint`, `pnpm typecheck` | pass | |
| core, db, desktop, server (PostgreSQL) tests | pass | 907, 699 (1 skipped), 856, 635 |
| Playwright desktop: `receiving`, `m1-acceptance`, `mobile-scan`, `import` | pass | 13 |
| `node --test scripts/*.test.mjs`, with a built Storybook present | pass | 56; the Storybook is still there afterwards |
| Full e2e, store, analytics, design system, native shells | not run | Green on cd0e14f according to the orchestrator, not reproduced |

## Findings of round 2

| # | State | Evidence |
| --- | --- | --- |
| N1 every delivery re-checked | closed | The open delivery asks for its own cases; a repeated read of the list takes under 1 ms with 300 deliveries |
| N2 scripts tests and Storybook | closed | See above |
| N3 removed line, validated elsewhere | closed | `line_removed_but_stocked`, listed and closable; one combination left, R1 |
| N4 unasked dialog | closed | By reading, and its two tests |
| N5 M10-15 wording | closed | Checklist and changelog corrected |
| N6 untested date comparison | closed | The mutation now fails a test |

## Kept cases (`readDeliveryIssues`)

- 800 random runs on two deliveries and three devices, with partial and late pulls and reads at the same time: 17,595 reads compared with a full rebuild, no difference (none missing, stale or extra).
- After closing, nothing was left on the closing device, nor on a new device receiving the whole log.
- Changing store or user creates a new `Kilo`, and the cases are kept per `Kilo`: nothing carries over (by reading, `services.tsx`).
- Not covered by the kept facts: product name and pack size. The list and Gestion show neither, and the detail reads afresh. No action needed.

## `line_removed_but_stocked`

- 245 occurrences in the runs. Where every validation names its lines, all were true: the line was stocked and is no longer in the delivery.
- Same list on every current device in all runs; every case could be closed.

## Notice « Réception déjà validée »

| Situation | Notice | Right |
| --- | --- | --- |
| Validation arrives, nothing pending | no | yes |
| Line removed and recorded, then the validation arrives | no | yes |
| Removal refused, undo refused | yes | yes |
| Scan, edit or validation refused | no | no for the scan and the edit, see R2 |
| Editor open with typed values, not sent | no | see R2 |

It is never shown wrongly, but not always shown when it is true.

## Findings

### R1 [MINOR] One removed version among two stocked ones can go unnoticed

- Where: `packages/db/src/kilo/issues.ts`, `removed` in `deliveryIssues`
- Reproduction (1 of 400 runs, seed 229): A and B both change a line, A validates with both versions, B, offline, edits its own version and then removes it. The delivery shows 2 kg, the stock has 6 kg, no case.
- Expected: a stocked version whose later edit was removed counts as removed, even when another version of the line is left.

### R2 [MINOR] A scan or an edit refused by a validation made elsewhere is lost without a word

- Where: `apps/desktop/src/features/receiving/Workspace.tsx:792` (`orStale` wraps only the removal and the undo)
- Reproduction (desktop probe): the validation is in the log, the screen has not redrawn, a parcel is scanned or an edit confirmed. Nothing is recorded, the list of deliveries appears, no notice. The code is not kept waiting either. The window is short.
- Same result, without a short window, for an editor open with typed values when the validation arrives.
- Expected: the notice for every refused write and for an editor left open, and the scanned code kept for the next delivery as in F10. The behaviour was the same before this change.

### R3 [MINOR] Validations by a device not yet updated are matched by guess

- Where: `stockedLots` in `packages/db/src/kilo/issues.ts`
- Reproduction: 6 of 400 runs where one device runs the 0.1.2 code: two lines with the same goods, no lot number, one removed. The surplus or the shortage is not listed.
- The old event does not say which lines it stocked, so this cannot be fully solved. Say so in `docs/modules/receiving.md`. Updating every device first (M10-6) avoids it.
- Related: no test fails when the kept or removed rank of that matching is ignored.

## Follow-up (not blocking)

| Owner | Closes |
| --- | --- |
| backend-builder | R1, R3 |
| frontend-builder | R2 |

## Probes

`/tmp/claude-0/s/340638423423/scratchpad/review1/probes/q.probe.ts` and `q2.probe.ts`; `/tmp/claude-0/s/340638423423/scratchpad/review3/` (logs, `ui/n.probe.tsx`).

## Open questions for the human

- None.
