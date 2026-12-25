# K-ANA-012 — golden vectors for the AI image prompt

Owner: analysis-agent (analytics/). Depends on K-PLT-139 (merged on kilo/storefront-ai).

Contract: `packages/core/src/storefront/image-prompt.ts` and its tests (inline snapshots with reference hashes). Read both; the Python reference must be written from the rules, not by calling the TypeScript.

Acceptance:
1. A Python reference in `analytics/` (stdlib only: unicodedata, json, hashlib) implementing canonicalisation, `buildImagePrompt`, `sourceHash` and `promptHash` exactly as in the TypeScript.
2. `analytics/fixtures/image_prompts.json`: at least 24 cases covering bulk, produce and packaged products, baskets of 1 to 6 lines with g, kg and piece quantities (999 g, 1000 g, 1250 g, 1000 and 2000 milli-pieces), optional fields absent and present, label words with duplicates and unsorted, NFC and whitespace edge cases (non-breaking spaces, zero-width characters, combining accents), truncation at the length limits, and line order independence. Each case: input, canonical JSON, prompt, sourceHash, promptHash. Also a few inputs that must raise.
3. pytest checks the Python reference against the fixture and the two reference hashes quoted in the core tests.
4. Report the exact test the core side must add to read `analytics/fixtures/image_prompts.json` and assert byte equality (backend-builder adds it; you do not edit packages/core).
5. A review sheet `analytics/reports/image_prompts_review.md`: 30 prompts built from the pilot catalogue (analytics fixtures or synthetic data used by the pilot dataset), products and baskets, for the human to read.
6. `cd analytics && uv run pytest` green.

Working rules, commit format and report: docs/plans/storefront-ai.md. Commit `K-ANA-012: <summary>`.
