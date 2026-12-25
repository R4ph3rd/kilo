# K-PLT-149 — prompt vectors test, readable category, invisible characters

Owner: backend-builder (packages/core/, packages/db/). After K-PLT-140 merges. Paired with K-ANA-013 (analysis-agent) for the vector regeneration.

1. Add `packages/core/src/storefront/image-prompt.vectors.test.ts`: it reads `analytics/fixtures/image_prompts.json` (`{cases, errors}`) and, for each case, asserts `canonicalJson(canonicalImageInput(input))`, `buildImagePrompt(input)`, `imageSourceHash(input)` and `imagePromptHash(prompt)` equal the fixture fields byte for byte; each `errors` input throws TypeError; at least 24 cases. (Text proposed by K-ANA-012: import `canonicalJson` from `../events/hash.js`, resolve the file with `new URL('../../../../analytics/fixtures/image_prompts.json', import.meta.url)`.)
2. `productImageInput` and `basketImageInput` send the readable French category label, not the internal slug (`legumineuses_pk`, `epicerie_sucree`).
3. Collapse U+00AD and U+2066–U+2069 in canonicalisation, together with K-ANA-013, which updates the Python reference and regenerates the fixture (the `bidi-isolate-kept` case changes).
4. core and db tests green, typecheck, lint.

Working rules, commit format and report: docs/plans/storefront-ai.md. Commit `K-PLT-149: <summary>`.

Added after K-PLT-140 (merged), also for backend-builder in this task (apps/server allowed):
5. Decision P2: make `saveAiImageSettings` and `recordGeneratedImage` in packages/db unreachable from the app (remove them from the public command surface, keep test-only helpers if tests need them). The desktop uses the server routes `/v1/stores/:storeId/ai-images` only.
6. A server start switch for e2e: `KILO_AI_FAKE_PROVIDER=1` (refused when `NODE_ENV=production`) makes `main.ts` use `fakeImageProvider()`, so K-PLT-141's e2e can run end to end with no real call.
7. Wait for K-ANA-013's fixture before step 3: coordinate through the orchestrator (the regenerated `analytics/fixtures/image_prompts.json` will be merged on kilo/storefront-ai first). If it is not there when you reach step 3, do steps 1, 2, 4–6 against the current fixture, keep the invisible-character change out, and report it.

K-ANA-013 is merged (fixture regenerated). Step 3 is now exact: in `cleanText` of image-prompt.ts, after NFC, delete `/[\u00ad\u2066-\u2069]/gu` (replace with ''), then the unchanged separator collapse, trim, truncate, trim. The case `deleted-bidi-soft-hyphen` gives `Lentilles vertes`. The vectors test from step 1 must pass on all 43 cases and 15 errors.
