# Task brief: K-DSY-031 Transparent produce cut-outs and image-less product cards

- Module: design system · Agent: design-system-agent · Model: sonnet · Wave 4 · Depends on K-ANA-012 (merged into kilo/m8-wave4)
- Human feedback 2026-12-23: « Les images c'est trop pourri. Génère des images simples des fruits et légumes en background transparent et pour les produits spécifiques ne mets pas d'image. »

## Owned paths

`packages/design-system/`, `docs/design-system/`.

## Changes

1. **ProductImage presents transparent cut-outs.** Mode `cutout` (prop, or the default when the photo is a PNG/WebP with alpha is not detectable, so make it a prop `fit="contain"` + a soft tinted surface): the picture is `object-fit: contain` with inner padding (about 12 %), centred on a soft tinted background from tokens (category tint or a neutral warm/green tint), with an optional soft ground shadow drawn in CSS (radial gradient ellipse under the subject). No crop, no hard edges. The loading skeleton must not show through the transparent pixels once loaded.
2. **No image for specific products.** When there is no `src` (or it fails), **show no picture and no illustration**: a calm text-first placeholder (tinted surface with the category label in small caps, or nothing but the tint) that keeps the grid aligned. `CategoryIllustration` is no longer used as a fallback in storefront cards (keep the component exported if other code uses it). Apply consistently in ProductCard, ProductDetail, CartLine, OfferCard. In CartLine a missing image may simply collapse to a small tinted square.
3. **PlateCluster, StoryBlock, BrandHero** use the cut-outs on soft round plates/tinted discs: a transparent fruit sits on the plate with a gentle shadow. They must look good with 3 to 5 produce cut-outs.
4. **Replace the placeholder photos** in `packages/design-system/src/storefront/photos/` (the sphere jpgs) by 6 to 8 transparent produce images copied from `analytics/fixtures/product-photos/` (K-ANA-012), e.g. pomme rouge, poire, citron, carotte, tomate, salade, fraise, poireau. `git rm` the old jpgs; update stories and any import (`apps/store/src/lib/demoPhotos.ts` imports them: do not edit apps/store, list the new file names in your report so the store follow-up switches its imports; keep the old file names only if you cannot avoid breaking the store build, and say so).
5. Stories: ProductCard grid mixing produce with cut-outs and épicerie/vrac products without image; ProductDetail with and without image; Home story updated. Tests for the no-image path (no `<img>`, no illustration svg) and the contain mode.
6. INDEX.md and component READMEs updated.

## Acceptance

- `pnpm --filter @kilo/design-system test`, typecheck, lint and `pnpm exec prettier --check packages/design-system docs/design-system` green.
- Screenshots at deviceScaleFactor 1 of the ProductCard grid story and the Home story (desktop 1280 and mobile 390) that you look at yourself and judge: clean, calm, no empty-looking broken boxes. Save them outside git (`/tmp`), do not commit them.

## Working rules

- Setup: `git fetch origin kilo/m8-wave4 && git switch -C $(git branch --show-current) origin/kilo/m8-wave4`. HEAD must include "M8: brief K-DSY-031" and K-ANA-012. Then `pnpm install --frozen-lockfile`.
- Tokens only, no hardcoded visual values, DS rules in docs/design-system/RULES.md. No new dependency.
- Commit `K-DSY-031: <summary>` with trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`. Add files by name, never `git add -f`, never push.

## Report

Standard format (docs/harness/templates/agent-report.md), with the commit hash and the new photo file names.

## Extra item (from the K-POS-033 report)

7. TicketLine swipe: in the open state the round « Remise » and « Supprimer » bubbles stick out slightly past the right edge of the TicketPanel. Keep them inside the panel (clip or inset), without losing the stretch and bounce.
