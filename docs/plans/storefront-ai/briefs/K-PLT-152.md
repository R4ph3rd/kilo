# K-PLT-152 — guide wording after K-PLT-150

Owner: frontend-builder (apps/desktop/src/).
1. In the « Personnaliser mon site » guide (apps/desktop/src/features/customise/, i18n keys `customise.*`): remove the « logo carré » rule; say the logo may have any ratio, ideally no wider than 3:1 so it stays readable on a phone; add the image rule « png, jpg, webp ou avif, jamais de svg, 1 Mo et 2400 px au plus par image ».
2. Tests updated; `pnpm --filter @kilo/desktop test`, typecheck, lint green.

Working rules, commit format and report: docs/plans/storefront-ai.md. Commit `K-PLT-152: <summary>`.
