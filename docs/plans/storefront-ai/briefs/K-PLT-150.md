# K-PLT-150 — store follow-ups: logo slot, image formats, category names

Owner: frontend-builder (apps/store/). Depends on K-DSY-041 and K-PLT-149 (merged).
1. Logo: in `apps/store/src/App.tsx`, replace the `Stack maxWidth="size-touch"` + `ProductImage` logo wrapper with `logo={site.logo ? { src: siteAsset(site.logo), alt: '' } : undefined}` on `StoreHeader` (K-DSY-041). Update `App.site.test.tsx`.
2. Image formats: `IMAGE_PATTERN` in `apps/store/src/site/catalogue.ts`, the message in `validate.ts` and `site.config.schema.json` allow png, jpg/jpeg, webp, avif and refuse svg (K-PLT-144 report). Tests for both.
3. Category names: wherever the store shows a category name (category tiles, category page title, breadcrumbs, filters, product page), show `categoryLabel(name)` from `@kilo/core` so pilot slugs such as `legumineuses_pk` read « Légumineuses ». Keep ids and URLs unchanged, and the illustration mapping on the id.
4. `pnpm --filter @kilo/store test`, typecheck, lint, store e2e green; `pnpm site:check` green; screenshots of the home and a category page at 390 px into /tmp/claude-0/s/073107486196/scratchpad/k-plt-150/.

Working rules, commit format and report: docs/plans/storefront-ai.md. Commit `K-PLT-150: <summary>`.
