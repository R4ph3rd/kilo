# Review: storefront-ai, round 2

- Reviewer: reviewer (opus)
- Branch: kilo/storefront-ai against kilo/ui-feedback (base 9b056c8)
- Commit reviewed: 365e6cf (changes since round 1: `git diff f4d9b8e..365e6cf`, K-DSY-042, K-PLT-153, docs)
- Date: 2026-12-25

## Verdict

CHANGES_REQUESTED

F1 and F6 from round 1 are fixed. I measured the fix, and the new e2e guard fails when I put the old layout back. Every gate is green. One MAJOR finding remains: the « Offres et paniers en cours » row has the same blank band. One AI caption on an `OfferCard` grows the shared picture track of every offer in its row. The demo home shows it, and it breaks R-S2b as this round reworded it (F1 below). The defect was already present at f4d9b8e and I missed it in round 1.

## Verification run by the reviewer

All commands ran in the worktree at 365e6cf. Logs are in `/tmp/claude-0/s/073107486196/scratchpad/review2/`.

| Command | Result | Notes |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | pass | |
| `pnpm lint` | pass | |
| `pnpm typecheck` | pass | |
| `pnpm test` (both PostgreSQL URLs set) | pass | core 812, design-system 717, server-launcher 22, db 531 + 1 skip, server 529, store 80, desktop 574. Matches the re-test section of the test report |
| `pnpm build` | pass | |
| `pnpm --filter @kilo/design-system build-storybook` | pass | `MixedPhotoRow` story builds |
| `uv run pytest` (analytics) | pass | 246 |
| `node --test scripts/*.test.mjs` | pass | |
| `pnpm site:check` | pass | |
| Playwright store (`CI=1`) | pass | 27 passed + 1 skip. The skip is the new F1 case on the mobile project, skipped on purpose |
| Playwright desktop (`CI=1`, both PostgreSQL URLs) | pass | 40 / 40, including the dialog flows after the scrim change |
| `cargo check` | not run | No src-tauri change; the host lacks GTK/WebKit |

## Acceptance criteria

| Task | Criterion | Met | Evidence |
| --- | --- | --- | --- |
| K-DSY-042 | Mixed row of personal and AI images: same picture-to-name gap in every card | yes | Probe on `/?demo=1`, featured row: gap 16 px in all 5 cards at 520, 700, 900, 1280 and 1920 px. In round 1 it was 56 px in the cards without AI |
| K-DSY-042 | AI caption still visible, rows still aligned | yes | Caption is `position:absolute` from 480 px, on a `--surface` strip, `ink-muted` text. Names, prices, weights and buttons line up (screenshot `featured-1280.png`). Below 480 px it stays under the thumbnail (`position: static` at 360 px). CSS test « stays visible » forbids hiding rules |
| K-DSY-042 | Story for the mixed row | yes | `ProductCard.stories.tsx` `MixedPhotoRow`; Storybook build passes |
| K-DSY-042 | R-T4 no longer mentions portals | yes | `RULES.md` R-T4 reworded; `grep portal RULES.md` returns nothing |
| K-DSY-042 | No inline style on the Dialog scrim | yes | `Dialog.tsx` style removed; `kilo.css` `.kl-scrim{…;pointer-events:auto}`; test asserts no `style` attribute |
| K-PLT-153 | At 1280 px the featured-row gap is equal (±2 px) | yes | `apps/store/e2e/store.spec.ts:229`. Mutation: I served a copy of the build with the caption rule set back to `position:static`. The test then fails with gap 64 in all five cards (`Expected: <= 24, Received: 64`) |

## Invariants

The diff since round 1 touches only CSS, a Dialog style, a story, tests and docs. The round 1 evidence for the whole plan still holds.

| # | Invariant | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Append-only events with hash chain | ok | No event, db or server change since f4d9b8e; server and db suites green on PostgreSQL |
| 2 | Sale never waits on the network | ok | No change on the till path; desktop e2e 40/40 |
| 3 | Frozen price snapshots | not applicable | |
| 4 | Scale weight unmodified | not applicable | |
| 5 | Rounding up, margin at or above target | not applicable | Core 812 green, pytest 246 green |
| 6 | FEFO allocation, bulk bin lot | not applicable | |
| 7 | No grid reorder during open ticket | not applicable | No POS grid change |
| 8 | No out-of-stock product in a top slot | not applicable | |
| 9 | Lot and expiry required for packaged goods | not applicable | |
| 10 | No deletion path, no customer data | ok | No data path changed |

## Findings

### F1 [MAJOR] One AI image in the offers row still opens a blank band under the other offer pictures

- Where: `packages/design-system/src/styles/content.css:31-34` (`.kl-offer .kl-aiimg__caption` stays in the flow) together with the offer row tracks `packages/design-system/src/styles/storefront.css:490-505` (`.kl-grid > .kl-offer` subgrid, K-DSY-041, part of this plan). K-DSY-042 moved only the `.kl-pcard` caption out of the flow.
- Reproduction: `pnpm --filter @kilo/store build`, `vite preview`, open `/?demo=1`. The demo basket `o-panier-legumes` has `imageGenerated: true`. For each `[data-testid^="offer-card-"]`, measure the title top minus the `.kl-pimg` bottom.
- Expected: R-S2b as reworded in this round: « What only some cards of a row carry must not grow a shared track ». Each offer should keep the 16 px picture-to-title gap that an offer has when it is alone in its row.
- Actual: at 1280 and 1920 px all three offers share one row and the gap is 38 px in each. The two offers without AI (`o-panier-gouter`, `o-fruits`) show a 22 px empty band under the picture. At 700 and 900 px the two offers of the first row show the same band, while `o-fruits`, alone on the second row, has 16 px. Screenshot: `/tmp/claude-0/s/073107486196/scratchpad/review2/offers-1280.png`. This will be the common case: baskets get generated images automatically (P1, round 1 F4), and shop-made photos sit next to them.
- Not covered by tests: the K-PLT-153 e2e checks only product cards. No story mixes generated and personal `OfferCard` images.

### F2 [MINOR] The caption strip hides about a quarter of the AI photo on narrow cards

- Where: `content.css:39-48`.
- Actual: at 1280 px the caption wraps onto two lines (44 px) over a 167 px picture, so the visible photo of the AI card ends 44 px above its neighbours (`featured-1280.png`). It does not overlap the stock badge or the « Image IA » badge at any width I probed (360 to 1920 px). This is an accepted trade-off of the fix, not a defect. The human should look at it during the visual review. A shorter caption, or one line with an ellipsis and the full text in `title`, would cover less. Any change to the caption wording waits for the legal check (S-1) anyway.

### F3 [NIT] The new ProductCard unit test does not detect the defect it is named after

- Where: `packages/design-system/src/components/ProductCard/ProductCard.test.tsx:129-146`.
- Actual: the test compares the child class names of two cards and checks that the caption lies inside `.kl-pcard__media`. Both were already true before K-DSY-042, so the test passes on the pre-fix code (jsdom has no layout). The real guards are the CSS-text test in `storefront.test.ts` and the e2e, and I confirmed by mutation that the e2e catches the defect. Also, the e2e catches it only through its absolute bound (≤ 24 px). Before the fix every card had the same 64 px gap, so the spread check (±2 px) would have passed.

### F4 [NIT] No brief or agent report for the round-1 fix tasks

- Where: `docs/plans/storefront-ai/briefs/` has no K-DSY-042 or K-PLT-153 file. The fix table in the plan was the only brief. The commits stay inside their owners' paths (c5bde34: `packages/design-system`, `docs/design-system`; d05f97e: `apps/store/e2e`).

### Checked and fine

- Dialog scrim: when I remove `pointer-events:auto` from `.kl-scrim` in a scratch copy, 5 scrim tests fail (« Unable to perform pointer interaction as the element has `pointer-events: none` »), so the test that injects the real CSS rule guards the move. `.kl-scrim` is used only by `Dialog`. Desktop e2e 40/40.
- UI grep on the diff: the only px literal is the `480px` breakpoint in design-system CSS, which follows the existing convention there. The diff adds no hex colour, no inline style and no raw element in app code.
- No horizontal overflow at 360, 520, 700, 900, 1280 or 1920 px.

## Fix tasks

| ID | Owner | Model | Closes | Acceptance command |
| --- | --- | --- | --- | --- |
| K-DSY-043 | design-system-agent | sonnet | F1 | `pnpm --filter @kilo/design-system test && pnpm --filter @kilo/design-system build-storybook`. From `bp-sm`, the AI caption of an `OfferCard` in a `Grid` row adds no height to the shared picture track, using the same approach as K-DSY-042 or an equivalent. The caption stays visible. Add an `OfferCard` story with a row that mixes generated and personal images. Update INDEX (`OfferCard` row) and keep R-S2b true |
| K-PLT-154 | frontend-builder | sonnet | F1 (regression guard), after K-DSY-043 | `CI=1 pnpm --filter @kilo/store e2e`. At 1280 px on `/?demo=1`, in « Offres et paniers en cours », title top minus `.kl-pimg` bottom is equal (±2 px) across the row and at most 24 px. Mutation check: the case fails when the offer caption is back in the flow |

F2 goes to the human packet as a visual check item. F3 and F4 need no task.

## Probes run

- Featured row and offers row measured at 360, 520, 700, 900, 1280 and 1920 px with Playwright against `vite preview` of the build (`probe.mjs`, `home-*.png`). Product cards: 16 px gap everywhere from 520 px, caption `absolute` from 480 px and `static` at 360 px. Offers: see F1.
- Overlap checks per card: caption against stock badge, caption against AI badge, stock badge against AI badge. No overlap at any width.
- K-PLT-153 mutation: served a copy of the build with the caption rule set to `position:static` on port 4310 and ran the case alone. It fails with gap 64 in every card.
- Dialog scrim mutation in a scratch copy of `packages/design-system`: removing `pointer-events:auto` fails 5 tests.
- Worktree left clean (`git status` empty before this file).

## Open questions for the human

- The round 1 questions still stand: P1 to P3, the unsigned `kilo-server` chain for AI events, automatic regeneration of stale baskets, and one real Gemini run before real use.
- F2: is a two-line caption strip over the bottom of the AI photo acceptable on the shop cards, pending the legal wording (S-1)?
