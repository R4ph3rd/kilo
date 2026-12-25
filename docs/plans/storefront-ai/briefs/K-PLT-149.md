# K-PLT-149 — prompt vectors test, readable category, invisible characters

Owner: backend-builder (packages/core/, packages/db/). After K-PLT-140 merges. Paired with K-ANA-013 (analysis-agent) for the vector regeneration.

1. Add `packages/core/src/storefront/image-prompt.vectors.test.ts`: it reads `analytics/fixtures/image_prompts.json` (`{cases, errors}`) and, for each case, asserts `canonicalJson(canonicalImageInput(input))`, `buildImagePrompt(input)`, `imageSourceHash(input)` and `imagePromptHash(prompt)` equal the fixture fields byte for byte; each `errors` input throws TypeError; at least 24 cases. (Text proposed by K-ANA-012: import `canonicalJson` from `../events/hash.js`, resolve the file with `new URL('../../../../analytics/fixtures/image_prompts.json', import.meta.url)`.)
2. `productImageInput` and `basketImageInput` send the readable French category label, not the internal slug (`legumineuses_pk`, `epicerie_sucree`).
3. Collapse U+00AD and U+2066–U+2069 in canonicalisation, together with K-ANA-013, which updates the Python reference and regenerates the fixture (the `bidi-isolate-kept` case changes).
4. core and db tests green, typecheck, lint.

Working rules, commit format and report: docs/plans/storefront-ai.md. Commit `K-PLT-149: <summary>`.
