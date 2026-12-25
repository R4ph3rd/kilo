# K-PLT-151 — template guidance after K-PLT-150

Owner: build-agent (scripts/, docs/harness/CI.md).
1. `scripts/boutique-template/AGENTS.md` / `CLAUDE.md` / `README.md` and `prompts.fr.json`: image formats are png, jpg, webp or avif, never svg. The logo may have any ratio (the header no longer crops it); recommend a logo no wider than 3:1 so it stays readable on a phone. Remove « square logo » wording everywhere, including any generated limits table.
2. docs/harness/CI.md: the `checks` job runs `pnpm site:check`; the Pages build publishes `/store/` (default site) and `/store-theme/` (sample « primeur » site) and a link pill on `/`; `scripts/export-boutique.mjs` and the template layout in one short section.
3. `node --test scripts/*.test.mjs`, `pnpm lint`, prettier green.

Working rules, commit format and report: docs/plans/storefront-ai.md. Commit `K-PLT-151: <summary>`.
