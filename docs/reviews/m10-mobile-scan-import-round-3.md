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

## Addendum: check of 8e49f57

Scope: `git diff cd0e14f..8e49f57` (K-PLT-175, K-RCV-026, K-RCV-026b). R1 and R3 are in the checklist as M10-22 and M10-23.

**Verdict on 8e49f57: APPROVE.** 0 BLOCKER, 0 MAJOR, 4 MINOR, 2 NIT. No regression found in receiving. R2 is closed for the cases it described (refused scan, refused edit, editor left open); A1 is a path that is still silent.

### Verification

| Check | Result |
| --- | --- |
| prettier (changed files), lint, typecheck | pass |
| desktop unit | 874 passed |
| Playwright desktop: receiving, m1-acceptance, mobile-scan, import | 14 passed |

Not rerun: core, db, server, store, analytics, design system, scripts and the other desktop e2e (no change in this diff outside `apps/desktop` and `docs`).

### `useKiloQuery` (K-PLT-175)

| Question | Result |
| --- | --- |
| Piled-up or endless retries | One timer per read, 250 ms doubled up to 5 s, with no end while the read fails. No read after a success, an unmount or a change of store (6 s watched each) |
| Load while storage keeps failing | At the ceiling, one attempt per read every 5 s: 2 reads on stock, receiving and prices, 3 on settings, 6 on management. Each attempt logs one console line |
| Notice | Shown from the second failure, gone after a success, a change of screen or of parameters that work |
| Reads that always throw for a valid screen | None found by reading: unknown tickets and lots return null |
| Till | No notice during 21 failed calls. A till that has read nothing yet stays blank without a word (M10-24) |
| Changed parameters or store while failing | The previous value stays on screen, see A4 |

### Receiving (K-RCV-026)

Refused scans (one, three in a row, a second parcel), refused and open edits, new lines, product and reference forms, a removal with a scan: all named, one code kept per refused scan. No notice for an edit saved before the sync, an edit cancelled, or an untouched editor. A kept code continued in the next delivery makes one line. A « Valider » tap refused because the other device validated first returns to the list without a notice; nothing is lost.

### Findings

#### A1 [MINOR] A line hidden behind the product search is lost without a word

- Where: `apps/desktop/src/features/receiving/Workspace.tsx:1335` (`collect` reads `p.code` and not `p.back`); `codeOf` returns null for a pending line.
- Reproduction (probe 1): scan a known product, type its lot, tap the product search button, then the validation arrives. No notice, no code kept.
- Expected: the line in `back` is reported like an open line.
- Same cause (probe 2): three parcels scanned on a new line, then « Ce n’est pas le bon produit »: one code is kept out of three, and the quantity is not said.
- Owner: frontend-builder.

#### A2 [MINOR] Codes are kept for parcels the person had taken off

- Where: `Workspace.tsx:1277` and `:1288`: the count is the number of scans, not the number of packs left in the form.
- Reproduction (probes 3, 4, 18): three scans on a new line, corrected to one pack with the minus button. The notice says « quantité 12 pièces » and « Les 3 codes sont gardés »; the next delivery offers three. On a recorded line, one scan taken back gives « modification non enregistrée () » and keeps a code although nothing changed.
- The person is told, but continuing the codes offered receives goods that are not there. Expected: no more codes than packs left, and for a recorded line no more than the packs added.
- Owner: frontend-builder.

#### A3 [MINOR] The notice and the kept codes disappear on leaving the screen

- Where: `apps/desktop/src/features/receiving/ReceivingScreen.tsx:20` and `:31`, state of the screen only.
- Reproduction (probe 17): refused scan, notice shown, open Stock, come back: neither notice nor code. The text promises « Le code est gardé pour la prochaine réception ».
- Kept codes already had this limit before this change; the promise is new.
- Owner: frontend-builder.

#### A4 [MINOR] A read that fails after a change of filter leaves the previous result under the new filter

- Where: `apps/desktop/src/app/services.tsx`, `useKiloQuery`: the value does not carry the parameters it was read for.
- Reproduction (hook probe): value of « ok » on screen, parameter changed to « b » whose read fails: « ok » stays. The same after a change of store on a component that stays mounted.
- The register, for example, would show and print the previous rows. It did so before without any notice; now the notice appears from the second failure and the read is retried.
- Owner: frontend-builder.

#### A5 [NIT] « quantité effacé », « date effacé »

`receiving.validatedElsewhere.cleared` does not agree with feminine fields.

#### A6 [NIT] Blocks inside a paragraph

`LostText` puts a `Stack` (div) in the `Banner` body (p): React logs a nesting warning. The text is visible in the e2e run.

### Probes

`/tmp/claude-0/s/340638423423/scratchpad/review4/` (logs, `ui/r.probe.tsx`, `ui/t.probe.tsx`, `ui/q.probe.tsx`, `ui/w.probe.tsx`, `ui/s.probe.tsx`).
