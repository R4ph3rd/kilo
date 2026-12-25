# K-PLT-140 — server image generation service

Owner: backend-builder (apps/server/, and packages/core or packages/db if a contract gap appears; report it). Depends on K-PLT-139 (merged).

Acceptance: the K-PLT-140 row of docs/plans/storefront-ai.md, plus:
1. Provider adapter interface `{ id, generate({prompt, model, apiKey, signal}) -> {bytes, mimeType} }`. A Gemini adapter over `fetch` (Google Generative Language API, image output), with the model a setting. The default model id is a placeholder constant marked « Décision provisoire » for the human to set; report the exact model ids the adapter supports per the API documentation you can read. A fake provider (deterministic PNG) is used by every test: CI makes no real call and never needs a key.
2. Inputs come only from `productImageInput` and `basketImageInput` in `@kilo/core`, so hashes agree with the desktop.
3. Queue with retry and exponential backoff on 429 and 5xx, no retry on 4xx; the daily cap (`dailyCap`, default 50) counted per Europe/Paris day; a refusal when the cap is reached.
4. The result is stored as a storefront image through the existing image path (image-meta, size limits), then an append-only `product.image_generated` or `offer.image_generated` event is written by the server. A generated image never replaces a personal image (decision 4).
5. Key: manager-only routes to save, test and remove it. Encrypted at rest with AES-256-GCM from node:crypto using a server secret (an env var; refuse to save a key when it is unset, with a clear error). Never returned by any route, never logged (add a test that greps captured logs), never in an event.
6. Triggers: a manager request (one product or offer, or « all missing »), and a product published online without a personal image. Never for unpublished products.
7. Security (from the K-PLT-139 report): ingest refuses `product.image_generated`, `offer.image_generated` and `storefront.ai_settings_set` pushed by a device; only the server writes the first two, and the third comes from a manager route. Test it.
8. Stale basket images (orchestrator provisional decision, to be confirmed by the human): when `staleGeneratedImages()` lists a basket, the public API stops exposing its generated image until it is regenerated (the store falls back to its illustration), and the stale basket is queued for regeneration if AI images are enabled. Mark it « Décision provisoire » in code comments and the report.
9. `pnpm --filter @kilo/server test` with both PostgreSQL URLs, typecheck, lint. Core and db suites stay green.

Working rules, commit format and report: docs/plans/storefront-ai.md. Commit `K-PLT-140: <summary>`.
