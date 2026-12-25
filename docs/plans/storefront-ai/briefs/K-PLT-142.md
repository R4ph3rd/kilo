# K-PLT-142 — AI images and their label on the store

Owner: frontend-builder (apps/store/). Depends on K-PLT-139 and K-DSY-038 (both merged). Acceptance: the K-PLT-142 row of docs/plans/storefront-ai.md, plus:
1. Public views carry `imageGenerated?: true` (K-PLT-139). Product page, product cards, offer and basket pages and cards pass it to `ProductImage` / `ProductCard` / `OfferCard` (`imageGenerated`), which show the badge « Image IA » and the caption « Image générée par IA, non contractuelle » (strings through i18n keys, passed as props).
2. Decision P3: the home plates (`PlateCluster`), `CategoryTile`, hero banners and cart lines use personal photos only; a generated image is never fed into them (fall back to the illustration).
3. Decision P1 (provisional): a stale generated basket image is not exposed by the API (K-PLT-140); the store just renders what it receives.
4. Demo data (`apps/store/src/lib/demo.ts`): mark one product and one basket as generated so the label shows in demo mode and on GitHub Pages.
5. `pnpm --filter @kilo/store test`, typecheck, lint, store e2e green with a new e2e case for the label; screenshots at 390 and 1280 px in /tmp/claude-0/s/073107486196/scratchpad/k-plt-142/.

Working rules, commit format and report: docs/plans/storefront-ai.md. Commit `K-PLT-142: <summary>`.
