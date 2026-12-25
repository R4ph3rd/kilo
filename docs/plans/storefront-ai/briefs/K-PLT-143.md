# K-PLT-143 — site.config.json: the store renders from one guarded config

Owner: frontend-builder (apps/store/). Depends on K-DSY-039 and K-PLT-142 (merged). Acceptance: the K-PLT-143 row of docs/plans/storefront-ai.md, plus:
1. `apps/store/site/site.config.json` (the only file a customiser edits, with `apps/store/site/images/`) and `apps/store/src/site/`: TypeScript types, a JSON Schema file (`site.config.schema.json`, for editors and LLMs) and a hand-written validator (no ajv) that returns French errors with the JSON path. Theme validation calls `validateTheme` from `@kilo/design-system/theme`; CSS comes from `themeCss`, injected in a `<style>` after the design-system stylesheet. Presets usable by name (`"theme": {"preset": "primeur", ...overrides}`).
2. Section catalogue (fixed): `hero`, `banners`, `offers`, `categories`, `featured`, `text`, `hours`, `story`, `footer`. Each has `id`, `type`, `visible`, and its own small option set (titles and texts with length limits, counts with bounds). Order is the array order. Unknown types or keys are errors.
3. The default config reproduces today's home exactly (BrandHero, banners, offers, featured, categories, intro, story blocks; no ticker). A test renders the home with the default config and with no config and compares.
4. Invalid config: the store renders the default and, in dev only, shows a clear error panel listing the errors. In production, log once to the console.
5. Texts in the config are plain text (no HTML). Image paths must stay under `site/images/` (no `..`, no URL schemes other than relative paths).
6. Check the header with a long shop name at 360 px under each preset (K-DSY-039 follow-up), and screenshot each preset at 390 and 1280 px into /tmp/claude-0/s/073107486196/scratchpad/k-plt-143/.
7. `pnpm --filter @kilo/store test`, typecheck, lint, store e2e green. Export the validator from a module that plain Node can load through Vite or Vitest: K-PLT-144's `site:check` calls it; document the entry point in your report.

Working rules, commit format and report: docs/plans/storefront-ai.md. Commit `K-PLT-143: <summary>`.
