# K-ANA-013 — collapse invisible characters in the prompt reference

Owner: analysis-agent (analytics/). Pairs with K-PLT-149.
1. In the Python reference, add U+00AD (soft hyphen) and U+2066–U+2069 (bidi isolates) to the separator class that collapses to one space (same rule as the other invisible characters). Exact class to use in both languages, to quote in your report: the existing class plus `\u00ad\u2066-\u2069`.
2. Regenerate `analytics/fixtures/image_prompts.json` and the review sheet; the `bidi-isolate-kept` case becomes a collapsing case (rename it). Every other case must stay byte-identical: report the diff of changed case ids.
3. `cd analytics && uv run pytest` green.

Working rules, commit format and report: docs/plans/storefront-ai.md. Commit `K-ANA-013: <summary>`.
