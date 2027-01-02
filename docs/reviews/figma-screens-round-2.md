# Review: figma-screens, round 2

- Reviewer: reviewer (opus)
- Branch: kilo/figma-screens against origin/main (8c70365)
- Commit reviewed: d146999, plus the K-POS-056 delta d146999..41340ce (3 files in `apps/desktop/figma/`)
- Date: 2027-01-02

## Verdict

CHANGES_REQUESTED

At d146999 the one MAJOR finding is F1: `conformite.z-detail` is not deterministic. It reproduced on the first try, although K-DSY-061 was asked to close it. K-POS-056 (41340ce) fixes the cause, and I verified that with a 46/46 double run. But at 41340ce the committed Figma data is stale and `--check` fails (F2). The only fix task left is the regeneration already in flight as K-DSY-062. Everything else is MINOR or NIT. No product invariant is broken.

## Verification run by the reviewer

All commands ran in a fresh worktree at d146999 unless stated otherwise.

| Command | Result | Notes |
| --- | --- | --- |
| `pnpm install --frozen-lockfile --offline` | pass | no manifest or lockfile change in the diff (no new dependency) |
| `pnpm lint` | pass | |
| `pnpm typecheck` | pass | all workspaces |
| `pnpm exec prettier --check .` | pass | |
| vitest `packages/design-system` (includes `figma/test/*`) | pass | 122 files, 887 tests |
| vitest `packages/core` | pass | 786 |
| vitest `packages/db` (PostgreSQL up) | pass | 548, 1 skipped |
| vitest `apps/desktop` | pass | 588 |
| vitest `apps/store` | pass | 47 |
| vitest `apps/server` | pass | 587, 16 skipped. The first run failed (198) because the local PostgreSQL was down. It passes once the service is started. |
| `node --test apps/*/figma/*.test.mjs` | pass | 10/10 (also at 41340ce) |
| `node --test scripts/package-figma-plugin.test.mjs` | pass | 16/16 |
| `node scripts/package-figma-plugin.mjs --check` at d146999 | pass | "generated Figma files are up to date", 33 min under load, worktree clean afterwards |
| `node scripts/package-figma-plugin.mjs --check` at 41340ce | fail, as expected | "sources changed, regenerate": K-DSY-062 pending (F2) |
| `uv run pytest` (analytics) | pass | 202 |
| `pnpm --filter @kilo/store e2e --trace off` | pass | 28 |
| `pnpm --filter @kilo/desktop e2e --trace off` | 37 pass, 3 fail, 1 skip | The 3 failures (`orders.spec.ts:148`, `storefront.spec.ts:157`, `trial-photos.spec.ts:37`) are all "public storefront of a real server" waits. `storefront.spec.ts:157` fails the same way on origin/main in this environment, with or without the proxy variables, so it is a pre-existing environment issue and not a regression. It must be green in CI before the merge into main. |
| `node packages/design-system/figma/lib/fidelity.mjs --components` | reproduced | 5/23638 boxes, 0 overlaps, 1 overflow (ProductCard tabular digits, RepackLabel) |
| `node packages/design-system/figma/lib/fidelity.mjs` (all) | reproduced | screens 526/76225 (0.69 %), 0 overlaps, 33 overflows, 0 wrong wraps, 0 missing |
| `node packages/design-system/figma/flows.mjs` | reproduced | 464 frame-to-frame links, 0 across pages, 0 main steps without a transition, 0 inventory problems |
| `node apps/desktop/figma/run.mjs --only 'conformite\|reglages' --twice` at d146999 | fail | `DIFF conformite.z-detail@1280x800`, 45/46 (F1) |
| same at 41340ce | pass | 46/46 identical (one double run) |

## The human's round-1 complaints

| Complaint | Addressed | Evidence |
| --- | --- | --- |
| No professional structure: white frames, separator pages, big titles | yes | Emulated build: 34 pages in the contract order, empty `———  X  ———` separators, a header on every page (96 px title, line, version, Storybook), white `surface` cards (64 px padding bound to `space-16`, `line` border, `radius-sm`), 160 px column gap, 0 overlaps among the top-level nodes of every page. Flow pages have a Section per flow with a 96 px band, step labels at 32 px and states at 24 px, steps 200 px apart, and 0 overlapping frames. Tests in `screens.plugin.test.mjs:38-250`. Residuals: F5 (leftover "Page 1"), F6 (fidelity page), NIT N3 (radius 10 px). |
| Missing screens and prototype links for complete flows | yes, for main steps | 665 frames (455 till, 188 store, 22 launcher). Every screen and transition in the inventories has a frame, checked by `checkInventory`, and my mutation probe (an added state transition, an added step) makes it fail. All 243 `Suite`/`Retour` lines of `desktop.md` are parsed. 464 reactions. Residual: F7 (318 state frames are dead ends in presentation mode). |
| 3×3 grids built as 2×5 | yes, in the emulator | `fitWrap` (`lib/layout.mjs:97`) leaves up to 4 px slack between "widest row fits" and "next child comes up". Grids of equal children, where no slack exists, become explicit `Rangée n` frames. 0 wrong row counts. Mutating `SLACK` to 0.01 fails `layout.test.mjs`. This is the right defence against font-metric drift in real Figma. |
| Overlaps and alignment | overlaps yes; alignment partly | 0 sibling overlaps. Alignment: see F3, 295 screens with at least one box off, including OrderStatusTimeline about 900 px off on 8 desktop screens. |
| Variant properties in conflict | yes | `auditVariants` on the committed data: 0 problems (unique combinations, `Prop=Value` names, no duplicate or `default*` twin). The `story` property is gone and `Exemple` is used instead. |
| Props with no effect | mostly | Every value changes the rendering somewhere (audit). 283 variants still render identically to a one-prop neighbour, because the React component masks the prop (Button `variant` when disabled or loading, ProductTile `reason` when out of stock, Dialog `confirmDisabled` with `info`). See NIT N1. |
| Children spilling out of components | yes | Components: 1 overflow of 1 px. Screens: 33 overflows, the largest 24 px (dialog texts on 21.12 and 31.01). |
| Spacing | yes in the emulator | Covered by the box measure. Limits of that measure: see F4. |

## Acceptance criteria

| Task | Criterion | Met | Evidence |
| --- | --- | --- | --- |
| K-DSY-057 | (a) emulator, report per variant and screen, threshold and CI test | yes | `lib/autolayout.mjs`, `lib/fidelity.mjs`, `test/fidelity.test.mjs`; my mutations of SPACE_BETWEEN, wrap and the threshold all fail tests |
| K-DSY-057 | (b) « Vérifier » mode, JSON export | yes (code) | `plugin/verify.src.js`, `ui.html`. Not runnable here without real Figma: open question Q1. |
| K-DSY-057 | (c) variant audit | yes | `lib/audit.mjs`, 0 problems on the committed data |
| K-DSY-058/058b | components 0 boxes over 1 px apart from listed écarts; screens under 1 %; each remaining difference listed as an écart | yes / yes / partly | 5 documented boxes; 0.69 %. The screen differences are described by class in FIGMA.md and the deferred list is in the plan file, but they are not listed as écarts (F3). |
| K-DSY-059 | page tree, separators, headers, cards | yes | emulated build, tests listed above; F5, F6 |
| K-DSY-060 | complete flows, journey pages, starting points, hotspots, NAVIGATE / OVERLAY / BACK, 0 cross-page links | yes | 400 NAVIGATE, 57 OVERLAY, 7 BACK; 247 « Zone cliquable » hotspots; `transition: null` on all 464 (Smart animate off); 40 starting points on 6 pages; 0 cross-page links |
| K-DSY-061 | `parseInventory` reads "Retour" lines and transitions under a state | yes | probe in Probes |
| K-DSY-061 | one click per layer: report or handle | yes | the extra transitions go to hotspots, or are counted as `screen-link` écarts (`code.src.js:1690-1707`) |
| K-DSY-061 | BACK documented or replaced by NAVIGATE | yes | FIGMA.md "Retour, Fermer, Annuler"; BACK is kept only where the target depends on history (7) |
| K-DSY-061 | re-check `conformite.z-detail` determinism in the final `--twice` run | no at d146999 / yes at 41340ce | F1 |
| K-PLT-167/168 | staleness check covers screens, separate job with timeout, release zip carries chunks, CI.md | yes | `ci.yml` job `figma` (`needs: checks`, 60 min), release listing built from `manifest.ui`. The data (5.8 MB `code.js`) is under the chunk threshold, so no chunk files are shipped today. NIT N4. |
| K-PLT-169 | digest covers every transition (target, back, overlay) | yes | `scripts/figma-digest.mjs` `transitions()` |
| K-POS-050/051/055 | inventories, scenarios, coverage test, complete transitions | yes | coverage tests 10/10; flows.mjs clean |
| K-POS-052 | a pin tapped twice before read-back keeps both | yes | `SaleScreen.test.tsx` "keeps both pins…" fires two clicks without an await; `pinTile` chains writes that each read back the stored list |
| K-POS-053 | browser printing keeps the screen mounted, prints only the paper | yes | `PrintView` (`app/print.tsx:43-60`); `RegisterScreen.test.tsx` asserts the rest of the page is `hidden`, the printed rows are the filtered ones, and the search box is the same DOM node |
| K-POS-054 | bin text under QR; explicit screen columns | yes | `ShelfLabel.tsx` `binText`, `.kl-label__bin` uses tokens only |
| K-POS-056 | sync-dependent captures deterministic | yes | 46/46 at 41340ce |
| K-RCV-040 | bin QR prefix printed and scanned the same; tie-safe order (at, deviceId, seq); PROJECTION_VERSION | yes | `bin-code.test.ts` round-trips print → scan and accepts the legacy `KILO-BIN:` and `]Q3` forms; `frozen-clock.test.ts` loads both pilot datasets with every event on one instant and checks `verify()`, live state equal to rebuilt state, and last write winning; `PROJECTION_VERSION` 1→2 invalidates persisted snapshots (`commands.ts:280`), which are rebuilt from events, so nothing is lost |

## Invariants

| # | Invariant | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Append-only events with hash chain | ok | K-RCV-040 changes only how projections order ties; no event is written differently. `store.verify()` is ok after a full pilot dataset on a frozen clock (`frozen-clock.test.ts`). A projection version change rebuilds from the log and deletes nothing. |
| 2 | Sale never waits on the network | ok | `PrintView` is pure DOM; `pinTile` writes locally; no new network call in `apps/desktop/src`. The scenarios' only traffic past the mocks is Chromium's own `accounts.google.com`, refused by the trap proxy. |
| 3 | Frozen price snapshots | ok | TicketPrintView prints the `ReceiptDocument` unchanged, only wrapped in `PrintView`. A tie on snapshot `at` now goes to the later validation (`state.ts` `resolveSnapshot`), with no rewrite. FS-11 is recorded for the human. |
| 4 | Scale weight unmodified | ok | no change to weighing code |
| 5 | Rounding up, margin at or above target | ok | pricing rules untouched; `pricing.ts` changes only proposal ordering; analytics 202 pass |
| 6 | FEFO, bulk bin from latest fill | ok | `placeFill` keeps fill-time order, with the chain position breaking ties; `bin-lot-order.test.ts` gives the same state for every import order |
| 7 | No grid reorder during an open ticket; pinned zone never moves by itself | ok | pinning is a user action only; the grid ordering code is untouched |
| 8 | No out-of-stock product in a top slot | ok | untouched; only the ProductTile watermark CSS changed |
| 9 | Lot and DLC/DDM required for packaged goods | ok | untouched; the decodeScan change is limited to the bin branch |
| 10 | No deletion path, no customer data | ok | `PrintView` hides and restores, it removes nothing; the seed data is fictional |

FISCAL-adjacent: FS-8 (settings history tie order, used for duplicate-ticket mentions) and FS-11 (PrintView for tickets and duplicates) are recorded as OPEN for the human, as the human gate requires. They are not yet confirmed (Q2).

## Findings

### F1 [MAJOR] `conformite.z-detail` is not deterministic at d146999 (fixed by K-POS-056, pending regeneration)

- Where: `apps/desktop/figma/lib/app.mjs:125-150` (d146999), closed by the `openingGrid` wait added in 41340ce
- Reproduction: `cd apps/desktop && node figma/run.mjs --only 'conformite|reglages' --twice`
- Expected: identical captures. The plan says "Screens must be deterministic", and the K-DSY-061 follow-up asked for this re-check.
- Actual: `DIFF conformite.z-detail@1280x800`, 45/46. The signature fingerprint reads `7ZOhKQ1IE3vuaVHx` in one run and `LRO4Hfvt1VXGunyP` in the other. The signer is already stubbed (SHA-256 of the data), so the signed Z content varied. The K-POS-055 claim "not reproduced in two further runs" did not hold, and the K-DSY-061 commit is silent on this item. At 41340ce the same command gives 46/46.

### F2 [MAJOR] At 41340ce the committed Figma data is stale

- Where: `packages/design-system/figma/kilo-ds.json`, `plugin/code.js`
- Reproduction: `node scripts/package-figma-plugin.mjs --check` at 41340ce
- Expected: up to date, as CI's `figma` job requires
- Actual: "sources changed, regenerate". This is expected until K-DSY-062 lands, but the branch cannot go to main before it does.

### F3 [MINOR] The 0.69 % per-box figure understates how many screens are visibly off

- Where: `packages/design-system/figma/plugin/verify.src.js:54-60` (counting); FIGMA.md, the "Mesures" table
- Reproduction: an instrumented copy of `verify.src.js` in scratch records the worst offset per frame
- Expected: a reader of the figures can tell how many screens are clean
- Actual: 295 of 665 screens (44 %) have at least one box more than 1 px off. By worst offset: 82 up to 4 px, 134 from 4 to 16, 66 from 16 to 64, and 13 above 64. The worst are the OrderStatusTimeline times on 8 desktop order-tracking screens (36.01–36.11), at x=230 instead of 1133 (about 900 px). After those come texts that wrap onto extra lines (EmptyState 11.15 and 37.11, Banner 35.09 and 36.14: height 96 instead of 48) and a dialog contact block 149 px too wide (21.14). The timeline is on the deferred list; the wrapped EmptyState and Banner texts are not. Ask for a per-screen count in the report and on the "Rapport de fidélité" page, and list the deferred items there or in Écarts (the K-DSY-058 criterion says "each remaining difference listed as an écart"). Owner: design-system-agent.

### F4 [MINOR] The emulator takes text metrics from the capture it is compared with

- Where: `packages/design-system/figma/lib/autolayout.mjs:313-368` (`textMeasure`), `plugin/code.src.js:358` (0.5 px slack on wrapped text)
- Reproduction: read `textMeasure`. A `HEIGHT` text gets the captured entry whose width is closest to the width asked for, so its line count is Chromium's by construction.
- Expected: the emulator is documented as a structural check
- Actual: it cannot detect a line break that differs because of Figma's own font metrics, which is the most likely cause of the round-1 "overlaps, spilling out, spacing" in real Figma. The 0.5 px slack on wrapped paragraphs always suffices in the emulator, but may not in Figma. FIGMA.md only says "quelques écarts … sont attendus". State this limit next to the figures, so that 0.69 % is not read as a prediction for real Figma. The real measure is « Vérifier » (Q1). Owner: design-system-agent.

Also assessed, and no finding: the layout rules modelled (hug or fill conflict making the parent FIXED, `resize` fixing both axes, FILL and HUG preconditions, wrap by `counterAxisSpacing`, min/max, absolute children, strokes in layout) match the documented plugin API. The verifier compares positions relative to the parent, so one error is not multiplied down the tree.

Two blind spots, minor. Inside an instance only texts and icons are compared, not backgrounds or dividers (`verify.src.js:89-127`). A child that the build did not produce is skipped silently instead of counted as missing (`verify.src.js:137`).

Orchestrator decision 1 ("narrower glyph-sized text not counted"): I concur. It applies to 322 comparisons; the largest narrowing is 15.8 px, none is below half the captured width, and x, y and height are still compared. Suggest a lower bound, for example at least 80 % of the captured width, so that a fallback font or a truncated string cannot hide behind it.

Orchestrator decision 2 ("422 unmatched accepted"): I concur. 135 of the 422 are "largeur de texte multiligne", which matches the 131 excess over the K-DSY-056 tip (291). Screen instances went from 2482 to 2784 across K-DSY-058b.

### F5 [MINOR] On Professional, the new file's empty "Page 1" stays above "Couverture"

- Where: `packages/design-system/figma/plugin/code.src.js:788-797`
- Reproduction: emulated build; the page list starts `Page 1, Couverture, Sommaire, …`
- Expected: the page tree starts with `Couverture` (round-2 structure contract)
- Actual: the blank page is reused only on Starter. Reuse it, or move it after the plugin's pages, on every plan. Owner: design-system-agent.

### F6 [MINOR] "Rapport de fidélité" page does not show the fidelity report

- Where: `packages/design-system/figma/plugin/code.src.js:1777-1796`
- Actual: the page shows refused overrides, fallback fonts and skipped elements. The Vérifier totals and worst boxes go only to the plugin window (copy or download). Write the last Vérifier totals on that page, or rename it. Owner: design-system-agent.

### F7 [MINOR] 318 of 665 frames are unreachable in presentation mode

- Where: `packages/design-system/figma/lib/screens/inventory.mjs:90-92` (`alone` skips `variantOf` steps)
- Reproduction: from `planScreens`, count frames with no incoming and no outgoing link: 318, all state variations (214 till, 94 store, 9 launcher, 1 dark)
- Expected: this matches the contract, which only requires inventory transitions, but the human asked for "complete flows"
- Actual: the "0 steps without a transition" figure covers main steps only. Say so in FIGMA.md and the flow band, or link each state from the step that produces it (Q3). Owner: design-system-agent.

### F8 [MINOR] FIGMA.md still names the removed `story` property

- Where: `docs/design-system/FIGMA.md:86` ("de leur variante `story=Slot`")
- Expected: `Exemple=Slot`. The data has no `story` property left; `Slot` sits under `Exemple` for Dialog, DataTable, Panel, PageLayout and SidebarLayout.
- Also: the breaking change (instances set on `story=…` in a designer's own file) is not in `CHANGELOG.md`, which feeds the "Journal des versions" page. Owner: design-system-agent.

### N1 [NIT] Masked props in the full matrix

283 variants are identical to a neighbour that differs by one prop, for example Button `variant` × `disabled=true` (180) and ProductTile `reason` × `stock=out` (240). These are real component behaviours. A line on the component card ("`variant` has no effect while `disabled`") would head off the round-1 complaint. Owner: design-system-agent.

### N2 [NIT] `verify.src.js` is not a fingerprint input

- Where: `packages/design-system/figma/lib/date.mjs:6-14`
- An edit to it is still caught by `plugin.test.mjs` and by the `code.js` comparison in `--check`, but `meta.sources` and `meta.date` do not move. Owner: design-system-agent.

### N3 [NIT] Card radius 10 px against the contract's 8 px

It is bound to `radius-sm` (10 px), which is better than a literal. Update the contract text. Owner: orchestrator.

### N4 [NIT] CI.md's list of screen fingerprint inputs is incomplete

- Where: `docs/harness/CI.md`, `figma` job paragraph
- It omits `apps/server/src`, `packages/core/src` and `packages/db/src`, which `date.mjs:26-28` and FIGMA.md include. Owner: build-agent.

### N5 [NIT] Boundary: comment-only edit outside the owner's paths

- Where: `scripts/figma-digest.mjs`, commit a46c5c3 (K-DSY-054, design-system-agent, a build-agent path)
- No behaviour change. Every other task commit stays inside its owner's paths; the `docs/plans/` commits are the orchestrator's.

### N6 [NIT] `PrintView` nesting

- Where: `apps/desktop/src/app/print.tsx:48-58`
- If two `PrintView`s were mounted at once, the first to unmount would un-hide the shell under the second. No route shows two today (the ticket prints from Vente, the sheets from Étiquettes and Registre). Worth a comment. Owner: frontend-builder.

Design-system rules: no hex, rgb, inline style, raw control or pixel literal is added in `apps/desktop/src`. The new CSS (`.kl-label__bin`, toast, dialog actions, the `@media (max-width:479px)` top bar) uses tokens. 479 px is `bp-sm` − 1, following the documented convention for breakpoints that CSS cannot read from variables. The ProductTile watermark change only adds `left:0;text-align:right`; its `right:8px`, `top:-8px` and `88px` predate this iteration. ShelfLabel `binText` adds no visual literal. `data-kl` is documented in INDEX.md, and R-N3 was added to RULES.md for the overlay change.

## Fix tasks

| ID | Owner | Model | Closes | Acceptance command |
| --- | --- | --- | --- | --- |
| K-DSY-062 (in flight) | design-system-agent | sonnet | F1, F2 | `node scripts/package-figma-plugin.mjs --check` passes at the new head; `cd apps/desktop && node figma/run.mjs --twice` reports `identical 455/455` (or the current frame count) |
| K-DSY-062 (same task, or K-DSY-063) | design-system-agent | sonnet | F3, F4, F5, F6, F7, F8 | FIGMA.md and the fidelity page give a per-screen count and the measurement limit; emulated build page list starts with `Couverture`; `grep -n "story=" docs/design-system/FIGMA.md` returns nothing; vitest `packages/design-system` green |

F3 to F8 do not block on their own. If the orchestrator prefers to ship K-DSY-062 as regeneration only, they can follow in K-DSY-063.

## Probes run

- Emulated full build (the real plugin on `fakeFigma` with the committed data): the page list, reaction counts by type, hotspots, transitions, starting points, top-level overlaps per page, frame overlaps per section, and generic layer names. The only generic names are TEXT and VECTOR layers, which real Figma names after their content.
- Inventory mutations: an added `Retour` under a state and an added phantom step both make `checkInventory` fail.
- Mutation tests on a scratch copy of `figma/`: SPACE_BETWEEN off (3 tests fail), wrap off (4 fail), verifier threshold 50 px (fidelity test fails), `fitWrap` slack 0.01 (2 layout tests fail).
- Instrumented verifier: the distribution of the narrow-text exemption (322, at most 15.8 px) and per-screen worst offsets (295 screens).
- Variant audit and duplicate-render analysis on the committed data.
- `--twice` on the compliance and settings flows at d146999 (45/46) and at 41340ce (46/46).
- `storefront.spec.ts:157` on origin/main, and on this branch without proxy variables: it fails the same way, so it is environmental.
- The K-POS-056 diff: lint and prettier clean, coverage tests pass, and its waits (`synced`, "0 en attente", `openingGrid` polling `needsNightlyRecompute`) target the causes named in the diff. `openingGrid` throws after 10 s instead of hanging.

## Open questions for the human

- Q1. The emulator cannot see Figma's font metrics (F4). Please run the plugin once in real Figma on the regenerated file and send `kilo-figma-fidelity-<version>.json` from « Vérifier ». That is the only measurement of the round-1 problems in the real product.
- Q2. Please confirm FS-8 (ties ordered by device and chain position in the settings history used for duplicate-ticket mentions) and FS-11 (tickets and duplicates printed through `PrintView`). Both are FISCAL-adjacent and OPEN.
- Q3. Should the state frames (error, empty, offline…) be reachable in presentation mode from the step that produces them? Today 318 are not (F7).
- Q4. Accept the store desktop order-tracking timeline (about 900 px off, 8 screens) as a deferred écart for this round?
