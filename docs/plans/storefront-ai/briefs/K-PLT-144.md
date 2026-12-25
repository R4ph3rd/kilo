# K-PLT-144 — site:check and the exported customisation template

Owner: build-agent (root configs, scripts/, package manifests, .github/). Depends on K-PLT-143 (merged). Acceptance: the K-PLT-144 row of docs/plans/storefront-ai.md, plus:
1. `pnpm site:check [dir]` (default `apps/store/site`): loads the validator `checkSiteConfigText` from `apps/store/src/site/validate.ts` through Vite `ssrLoadModule` (see the K-PLT-143 recipe: `createServer({ root: 'apps/store', configFile: 'apps/store/vite.config.ts', appType: 'custom', server: { middlewareMode: true }, ssr: { noExternal: [/@kilo\//] } })`). Colour contrast comes from that validator. site:check adds: image files exist, are png/jpg/webp/avif/svg-free (no svg: script risk), each at most 1 MB and 2400 px on the long side (read the header bytes, no dependency), total `site/` under 15 MB; the allowed file list (`site.config.json`, `images/**`, `texts/**` if used); then `vite build` of the store succeeds. French error messages with the file and JSON path.
2. `node scripts/export-boutique.mjs <outDir>` writes a standalone template:
   - the prebuilt store (`dist/`, built with a relative base so it works under any GitHub Pages path) and `site/` (config, `site.config.schema.json` copied in and `$schema` rewritten to `./site.config.schema.json`, images);
   - a self-contained checker (`tools/site-check.mjs`) that runs without the monorepo: bundle the validator into one ESM file at export time (Vite library build into the template), no npm install needed beyond Node 20+;
   - `AGENTS.md` and `CLAUDE.md` in French with the guardrails: edit only `site/`; never touch `dist/`, `tools/`, `.github/`; run `node tools/site-check.mjs` before every commit; the word limits and square logo (K-PLT-143); how to undo (git revert);
   - `.github/workflows/check.yml` (on PR and push: site-check, then a guard that fails if files outside `site/` changed compared with the base) and `.github/workflows/pages.yml` (deploy `dist/` with `site/` copied into it to GitHub Pages);
   - `README.md` in French for a novice.
3. `node --test scripts/*.test.mjs`: a test exports the template into a temp dir, edits `site/site.config.json` with an allowed change (reorder sections, switch preset) and the checker passes; a forbidden change (unknown section, low-contrast colour, file outside `site/`, oversized image) fails with the expected message.
4. Root `package.json` script `site:check`. No new dependency.
5. Run `pnpm lint`, `node scripts/check-workflows.mjs` if it exists, and the store tests.

Working rules, commit format and report: docs/plans/storefront-ai.md. Commit `K-PLT-144: <summary>`.
