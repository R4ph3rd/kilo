# K-PLT-145 — « Personnaliser mon site » guide in the desktop app

Owner: frontend-builder (apps/desktop/src/). Depends on K-DSY-038, K-PLT-144, K-PLT-146 (merged). Acceptance: the K-PLT-145 row of docs/plans/storefront-ai.md, plus:
1. Réglages › Boutique › « Personnaliser mon site », manager only, built with `GuideSteps` and `PromptBlock` (K-DSY-038). Steps in French for a novice: 1) get the template (`node scripts/export-boutique.mjs <dossier>` for now; say that a downloadable template comes later), 2) put it on GitHub and open it with an LLM coding tool (any: the guide names none as required), 3) first deployment on GitHub Pages, 4) connect the site to the Kilo server (`KILO_API_URL`, https only; say that public hosting of the server is part of M9 and show « Décision provisoire »), 5) change the look with the prompts, 6) always check before publishing.
2. Prompt library: import `scripts/boutique-template/prompts.fr.json` (`import library from '../../../../../scripts/boutique-template/prompts.fr.json'` from `src/features/<x>/`, per K-PLT-146) and render every prompt with `PromptBlock` (title, `when` as description, `text` with line breaks kept). No copy of the prompts in the desktop code: the JSON is the single source.
3. What can and cannot be changed: a short list generated from the same sources where possible (sections from the site catalogue if importable, the font allowlist and presets from `@kilo/design-system/theme`), and the rules: only `site/`, square logo, word limits.
4. i18n keys additive in `apps/desktop/src/i18n/fr.ts` for the guide chrome (prompt texts stay in the JSON).
5. Unit tests (all prompts rendered, copy works, manager only); `pnpm --filter @kilo/desktop test`, typecheck, lint; screenshots at 1280 px into /tmp/claude-0/s/073107486196/scratchpad/k-plt-145/.

Working rules, commit format and report: docs/plans/storefront-ai.md. Commit `K-PLT-145: <summary>`.
