# K-PLT-146 — CI for site:check, the prompt library source, Pages sample theme

Owner: build-agent (sonnet: content plus CI). Depends on K-PLT-144 (merged). Acceptance: the K-PLT-146 row of docs/plans/storefront-ai.md, plus:
1. CI: `.github/workflows/ci.yml` runs `pnpm site:check` on the default config; `node scripts/check-workflows.mjs` passes.
2. Prompt library, one source file: `scripts/boutique-template/prompts.fr.json` (`version`, `prompts: [{id, title, when, text}]`), French, for a novice using an LLM coding tool in the exported template. Prompts: install (clone, open in the tool), first deploy on GitHub Pages (Settings › Pages, the `KILO_API_URL` variable), change colours (preset then overrides, contrast), change fonts (allowlist only), add / move / remove a section (catalogue only), change texts and logo (word limits, square logo), preview locally, undo the last change (git revert), and « vérifier avant de publier » (`node tools/site-check.mjs`). Every prompt reminds the tool to edit only `site/` and to run the checker. The export writes it into the template as `PROMPTS.md` (generated) plus the JSON. A test checks every prompt id is unique and mentions `site/` and the checker.
3. Desktop import (for K-PLT-145, done by frontend-builder): document how `apps/desktop` imports the JSON (a relative import resolved by Vite is acceptable; if a path alias or tsconfig change is needed, make it in the desktop tsconfig/vite config, which you own as build config, and say so).
4. Pages test build (`scripts/build-pages.mjs`): `/store/` keeps the default site; add `/store-theme/` built with a sample customised `site/` (preset « primeur », sections reordered, a text section). Link it from the Pages index.
5. `node --test scripts/*.test.mjs`, `pnpm lint`, prettier, `node scripts/build-pages.mjs` green.

Working rules, commit format and report: docs/plans/storefront-ai.md. Commit `K-PLT-146: <summary>`.
