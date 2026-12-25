# Review: storefront-ai, round 3

- Reviewer: reviewer (opus)
- Branch: kilo/storefront-ai against kilo/ui-feedback (base 9b056c8)
- Commit reviewed: 67ced0f (changes since round 2: `git diff 365e6cf..67ced0f`, K-DSY-043, K-PLT-154, docs)
- Date: 2026-12-25

## Verdict

APPROVE

Round 2's F1 is fixed. I measured the offers row and the featured row at eight widths. Every offer and every product card keeps a 16 px picture-to-title gap from 480 px, with no regression and no horizontal overflow. The new e2e guard fails when I put the offer caption back in the flow. I found no other component that shows the AI caption in a shared row. Every gate passed on my run. One desktop unit test failed once under full monorepo load, then passed four times in a row; it is in a file this plan does not touch (F2). No BLOCKER or MAJOR finding is left.

## Verification run by the reviewer

All commands ran in the worktree at 67ced0f with both PostgreSQL URLs set. Logs are in `/tmp/claude-0/s/073107486196/scratchpad/review3/`.

| Command | Result | Notes |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | pass | |
| `pnpm lint` | pass | |
| `pnpm typecheck` | pass | |
| `pnpm test` | pass after rerun | core 812, design-system 718, server-launcher 22, db 531 + 1 skip, server 529, store 80. On the first run desktop had 573 passed and 1 failed: `LabelsScreen.test.tsx` « shows why a label is blocked… » (8.1 s, `Unable to find role="button" and name "Prix à valider (1)"`). The file passed 3 times on its own (18/18), and a desktop rerun passed 574/574. See F2 |
| `pnpm build` | pass | |
| `pnpm --filter @kilo/design-system build-storybook` | pass | new `OfferCard` `MixedPhotoRow` story builds |
| `uv run pytest` (analytics) | pass | 246 |
| `node --test scripts/*.test.mjs` | pass | 42 |
| `pnpm site:check` | pass | |
| Playwright store (`CI=1`) | pass | 28 passed, 2 skipped. The skips are the two row cases on the mobile project, and they skip on purpose |
| Playwright desktop (`CI=1`) | pass | 40 / 40 |
| `cargo check` | not run | no src-tauri change; the host lacks GTK/WebKit |

These counts match the « Re-test after review round 2 » section of `docs/reviews/storefront-ai-test.md`.

## Acceptance criteria

| Task | Criterion | Met | Evidence |
| --- | --- | --- | --- |
| K-DSY-043 | From `bp-sm`, the AI caption of an `OfferCard` adds no height to the picture track of its row | yes | `content.css:39-50` adds `.kl-offer .kl-aiimg__caption` to the `position:absolute` rule. Its positioning parent is `.kl-offer__media {position:relative}` (`storefront.css:426`). Probe on `/?demo=1`: the gap is 16 px in all three offers at 480, 520, 700, 900, 1280 and 1920 px. In round 2 it was 38 px. The bottom of the caption equals the bottom of the picture and of `.kl-offer__media` at every width |
| K-DSY-043 | The caption stays visible | yes | It is one 26 px line on a `--surface` strip with `ink-muted` text (rgb 85,81,95 on white). It does not overlap the « Image IA » badge or the offer badge at any width. Screenshot `offers-light-1280.png`. The CSS test « stays visible » still forbids hiding rules |
| K-DSY-043 | `OfferCard` story that mixes AI and personal photos | yes | `OfferCard.stories.tsx` `MixedPhotoRow`; Storybook build passes |
| K-DSY-043 | INDEX `OfferCard` row updated; R-S2b stays true | yes | INDEX `OfferCard` and `ProductImage` rows name K-DSY-043. R-S2b now covers `OfferCard`, and the measurements above show it holds |
| K-DSY-043 | Audit the other components that can show the caption in a shared row, and report it | met in substance, not reported | My own audit is under « Probes run »: no other component is affected. Neither the commit messages nor the plan records the audit (F3) |
| K-PLT-154 | At 1280 px, the gap is equal (±2 px) across the offers row and at most 24 px | yes | `apps/store/e2e/store.spec.ts:265`, which passes. The test checks that the measured row holds both an AI offer and an offer without AI |
| K-PLT-154 | The case fails when the caption is back in the flow | yes | Mutation: I served a scratch copy of the build with `.kl-offer` removed from the `(width>=480px)` caption rule. The case fails with `Expected: <= 24, Received: 38`, and the featured-row case still passes. As in round 2 F3, the absolute bound catches the defect and the spread check does not, because all three gaps grow together |

## Invariants

The diff since round 2 touches only one CSS selector, a story, doc comments, tests and docs. The round 1 evidence for the whole plan still holds.

| # | Invariant | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Append-only events with hash chain | ok | No event, db or server change since round 1. db and server suites pass on PostgreSQL |
| 2 | Sale never waits on the network | ok | No change on the till path. Desktop e2e 40/40 |
| 3 | Frozen price snapshots | not applicable | |
| 4 | Scale weight unmodified | not applicable | |
| 5 | Rounding up, margin at or above target | not applicable | core 812 and pytest 246 pass |
| 6 | FEFO allocation, bulk bin lot | not applicable | |
| 7 | No grid reorder during open ticket | not applicable | no POS grid change |
| 8 | No out-of-stock product in a top slot | not applicable | |
| 9 | Lot and expiry required for packaged goods | not applicable | |
| 10 | No deletion path, no customer data | ok | no data path changed |

## Findings

### F1 [MINOR] On the offer detail page the caption now covers the bottom of the photo

- Where: `packages/design-system/src/styles/content.css:41`. The selector `.kl-offer .kl-aiimg__caption` applies to every `OfferCard`, including the single card on `#/offre/<id>` (`apps/store/src/screens/Offer.tsx`), which has no shared row.
- Reproduction: open `/?demo=1#/offre/o-panier-legumes` at 480 px or wider.
- Actual: the caption sits on a 26 px strip over the bottom of the photo, for example 26 of 665 px at 1280 px. On the product detail page (`Product.tsx`) the caption stays under the picture, because that page uses `ProductImage` directly. The two detail pages now place the caption differently. Nothing overlaps and the text stays readable, so this has no functional impact. The `ProductCard` rule from K-DSY-042 works the same way. A human can choose during visual review whether the strip on the detail page is acceptable.

### F2 [MINOR] A desktop label test fails under full monorepo load

- Where: `apps/desktop/src/features/labels/LabelsScreen.test.tsx`, « Étiquettes: print queue > shows why a label is blocked, links to the prices and never prints it ». This plan does not touch the file: `git log 9b056c8..67ced0f -- apps/desktop/src/features/labels` is empty.
- Reproduction: `pnpm test` at the root, with all workspaces running in parallel.
- Actual: in one run of four it took 8.1 s and could not find the button « Prix à valider (1) ». It passed alone three times and in a desktop-only rerun. This looks like a timing flake under CPU load. The orchestrator's test runs did not see it. It is not caused by this plan, but it can turn CI red at random. Suggest a separate PLT task to make the wait explicit or raise the timeout of that case.

### F3 [NIT] The audit asked for by K-DSY-043 is not written down

- Where: the plan's « Review round 2 fixes » asks to « audit every other component that can show the AI caption in a shared-row grid and report it ». The commits fda6188 and 0f2638d carry only a one-line subject, and there is no brief or report file. My own audit, below, finds no other affected component, so nothing is missing in the code.

### F4 [NIT] The spread check in both row e2e cases cannot fail on its own

- Where: `apps/store/e2e/store.spec.ts:259` and `:296`. My mutation confirms round 2 F3: when the caption takes height, every card of the row grows by the same amount, so the ±2 px spread stays at 0. Only the ≤ 24 px bound catches the regression. The guard works. The spread line only documents intent.

## Fix tasks

None required for approval. F2 can become a separate PLT task outside this plan.

## Probes run

- Layout probe (`probe.mjs`) against `vite preview` of the store build, light and dark scheme, at 360, 479, 480, 520, 700, 900, 1280 and 1920 px:
  - Offers row: 16 px gap in all three offers from 480 px. Below 480 px each offer has its own row. The AI offer then shows its caption under the picture (`position: static`, 38 px gap), and the others show 16 px. There is no shared track there, so this is expected.
  - Featured row: 16 px in all five cards from 480 px, so K-DSY-042 has not regressed. Below 480 px the compact card layout is unchanged.
  - Overlaps: no overlap between the caption and the « Image IA » badge, the offer badge or the stock badge at any width.
  - No horizontal overflow at any width.
  - Offer detail page: see F1.
- Caption colours: `ink-muted` on `--surface`. The store does not follow `prefers-color-scheme`, so the dark run shows the same colours.
- Mutation of K-PLT-154: done on a scratch copy of `dist`, served on port 4310. Result is in the criteria table.
- Audit of every path that can render the AI caption (`grep` for `generated=` and `imageGenerated` in `packages/design-system/src`, `apps/store/src` and `apps/desktop/src`):
  - `ProductCard`: in `Grid` rows, covered by K-DSY-042.
  - `OfferCard`: in `Grid` rows (`OfferCards.tsx`) and on the detail page, covered by K-DSY-043.
  - Store `Product.tsx`: a single image on the detail page, not in a row.
  - Desktop `ImagePicker`: a single image in the edit dialogs of products, offers and banners, not in a row.
  - Desktop `ProductsTab` and `OffersTab`: the image column shows status cells (`ImageStatusCell`), not `ProductImage generated`.
  - No other consumer of `.kl-aiimg__caption`.
- UI grep on the diff: no hex colour, rgb, px literal, inline style or raw element. The only CSS change is a selector added to an existing rule.
- Boundaries: fda6188 touches only `packages/design-system/` and `docs/design-system/` (design-system-agent). 17d17b1 touches only `apps/store/e2e/` (frontend-builder, as in rounds 1 and 2). The docs commits touch `docs/plans/` and `docs/reviews/` (orchestrator).
- Worktree left clean (`git status` empty before this file). I stopped the preview servers I had started.

## Open questions for the human

- The questions from rounds 1 and 2 still stand: P1 to P3, the unsigned `kilo-server` chain for AI events, automatic regeneration of stale baskets, one real Gemini run before real use, and round 2 F2 (a two-line caption strip over the AI photo on narrow product cards, pending the legal wording S-1).
- F1: should the caption on the offer detail page sit on the photo, as it does now, or under it, as on the product detail page?
