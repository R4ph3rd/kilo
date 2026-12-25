# storefront-ai — test report

Branch `kilo/storefront-ai`, head 60d68c2, 2026-12-25. Verify by build-agent (haiku), golden vectors by analysis-agent (sonnet).

## Stage table

| # | Command | Exit | Result |
| --- | --- | --- | --- |
| 1 | `pnpm install --frozen-lockfile` | 0 | PASS |
| 2 | `pnpm lint` | 0 | PASS |
| 3 | `pnpm typecheck` | 0 | PASS |
| 4 | `pnpm test` (both PostgreSQL URLs) | 0 | PASS: core 812, design-system 714, server-launcher 22, db 531 + 1 pre-existing skip, server 529, store 80, desktop 574 (3,262) |
| 5 | `pnpm build` | 0 | PASS (chunk-size warnings) |
| 6 | `uv run pytest` (analytics) | 0 | PASS, 246 |
| 7 | `node --test scripts/*.test.mjs`, `pnpm site:check` | 0 | PASS, 42 / site valid |
| 8 | `cargo check` (src-tauri) | 101 | ENV: GTK3 / WebKit2GTK dev packages missing on this host (same as previous iterations); no src-tauri change in this plan |
| 9 | Playwright desktop / store | 0 | PASS, 40 / 26 |
| GV | Regenerate all golden vectors | 0 | Byte-identical (pricing, scoring, checkout, sales_day, closing, synthetic, pilot, image_prompts); core reproduces them |

## Criteria to tests

| Task | Tests |
| --- | --- |
| K-PLT-147 | frozen install, typecheck |
| K-DSY-040 | design-system stories and tests (Card, Button, Badge, Sheet, Dialog focus cases, ProductCard parts, empty cart); desktop e2e dialogs |
| K-PLT-148 | `App.test.tsx` no ticker; store e2e |
| K-PLT-139 | `image-prompt.test.ts`, `storefront-ai.test.ts` (db), precedence and replay tests |
| K-ANA-012 / 013 | `test_image_prompts.py`, `image-prompt.vectors.test.ts` (43 cases, 15 errors) |
| K-DSY-038 | ProductImage, SecretField, GuideSteps, PromptBlock tests and stories |
| K-DSY-039 | `theme.test.ts` (validator, contrast, presets), Home theme stories |
| K-PLT-140 | `ai-images.test.ts` (24 cases: manager only, key never in clear nor logged, secret unset, ingest refusal and reserved device id, publish trigger, unpublished, cap per Paris day, retry/backoff, personal image wins, stale basket P1, migration additive), `ai-gemini.test.ts` |
| K-PLT-149 | vectors test, `category-label.test.ts`, `ai-env.test.ts` |
| K-PLT-141 | `aiImages.test.tsx`, e2e `storefront-ai.spec.ts` (real server, fake provider) |
| K-PLT-142 | `App.images.test.tsx` (P3 slots), `images.test.ts`, store e2e label case |
| K-PLT-143 | `validate.test.ts`, `App.site.test.tsx` (default equals no config), store e2e |
| K-PLT-144 / 146 / 151 | `export-boutique.test.mjs` (allowed vs forbidden changes, guard, image headers, prompts), CI `site:check` |
| K-DSY-041 | StoreHeader logo, OfferCard rows, LongWords stories, `storefront.test.ts` |
| K-PLT-145 / 152 | `customise.test.tsx` (every prompt once, copy, rules, manager only) |
| K-PLT-150 | `App.site.test.tsx` logo, `validate.test.ts` formats, category labels |

No criterion without a test, so no test task was created.

## Fixed items

None needed in this run. During the build: K-DSY-040 broke 2 store e2e (fixed in K-PLT-148); one desktop unit test (`MobileScan.test.tsx` « logout keeps the device id… ») failed once in a full run and passed 3 times alone and in the next full run: FLAKY, also seen before.

## Open items

- ENV: `cargo check` needs GTK3 / WebKit2GTK on the host.
- CONFIG (non-blocking): the desktop and store `preview` scripts hardcode their ports (4173, 4310), so parallel e2e runs cannot pick a free port.
- Human items are listed in docs/plans/storefront-ai.md (« For the human review packet ») and post-MVP checklist S-1 to S-8.

## Re-test after review round 1 (head d77e973)

K-DSY-042 and K-PLT-153 merged. install, lint, typecheck, build: PASS. `pnpm test`: core 812, design-system 717, server-launcher 22, db 531 + 1 pre-existing skip, server 529, store 80, desktop 574 (3,265). pytest 246, scripts 42, site:check PASS. Playwright desktop 40/40, store 27 + 1 intentional skip (the new 1280-px-only F1 case on the mobile project). cargo check not rerun (ENV, no src-tauri change). No failure, no rerun needed.

## Re-test after review round 2 (head 2609461)

K-DSY-043 and K-PLT-154 merged. install, lint, typecheck, build: PASS. `pnpm test`: core 812, design-system 718, server-launcher 22, db 531 + 1 pre-existing skip, server 529, store 80, desktop 574 (3,266). pytest 246, scripts 42, site:check PASS. Playwright desktop 40/40, store 28 + 2 intentional skips (the two 1280-px-only row cases on the mobile project). cargo check not rerun (ENV). No failure.
