# K-PLT-139 — AI image contract (core and db)

Owner: backend-builder (packages/core/, packages/db/).

Acceptance: the K-PLT-139 row of docs/plans/storefront-ai.md, plus:
1. Events (append-only, hash-chained like every business write): `product.image_generated`, `offer.image_generated` with `{targetId, imageId, provider, model, promptHash, sourceHash}`; `storefront.ai_settings_set` with `{enabled, provider, model, dailyCap}`. Never a key, in any event or projection.
2. Precedence (decision 4, approved): a personal image (manager storefront image or `product.photo_set`) always beats a generated one, whatever the dates. A generated image shows only when there is no personal image, including after the explicit `imageRemoved` marker. A new generated image never replaces a personal one. `effectiveImage` returns `{imageId, generated: boolean}`; keep `effectiveImageId` working for existing callers.
3. Pure `buildImagePrompt(input)` in packages/core for a product sheet (name, category, unit kind: bulk, weighed produce or packaged; origin, variety, label words when present) and for a basket (its product lines). Photorealistic, store-shelf or wooden-crate setting, no text, no logo, no people, no brand. Deterministic: same input, same string. `sourceHash` is a hash of the canonical input; `isGeneratedImageStale(sourceHash, currentInput)` is true when the sheet or the basket contents changed.
4. Document the input type, the template and the hash canonicalisation in the report: K-ANA-012 builds golden vectors from them.
5. Old event logs replay unchanged (existing tests and golden vectors stay byte-identical).
6. `pnpm --filter @kilo/core test`, `pnpm --filter @kilo/db test` (with both PostgreSQL URLs), typecheck, lint.

Working rules, commit format and report: docs/plans/storefront-ai.md. Commit `K-PLT-139: <summary>`.
