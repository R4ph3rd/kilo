# Task brief: K-RCV-002 Open Food Facts lookup adapter

- Module: receiving
- Agent: backend-builder
- Model: sonnet
- Plan: docs/plans/m1-receiving.md, wave 2

## Goal

Step 3 of the matching cascade: look up a GTIN in Open Food Facts, validate the response, and return a prefilled product proposal — without ever blocking receiving offline.

## Read first

1. CLAUDE.md
2. docs/modules/receiving.md
3. packages/core/src/receiving/match.ts (the `lookup` step)

## Owned paths

`packages/db/src/integrations/**` (new) and its export line in `packages/db/src/index.ts`. Do not touch other db files (K-PLT-005 runs in parallel there).

## Deliverables

- Port in core terms: `ProductLookup { lookup(gtin14): Promise<LookupResult> }` with `LookupResult = {status:'found', proposal:{name, brand?, allergens: string[], origin?, categoryHint?, quantityLabel?}} | {status:'not_found'} | {status:'unavailable', reason}`.
- `OpenFoodFactsLookup({ fetch, baseUrl='https://world.openfoodfacts.org', timeoutMs=3000, userAgent })`: GET `/api/v2/product/{gtin}.json?fields=product_name,product_name_fr,brands,allergens_tags,origins,categories_tags,quantity` with AbortController timeout; strict hand-written validation of the JSON (types, lengths ≤ 200 chars, tags `en:xxx` mapped to French allergen labels for the 14 EU allergens; unknown tags kept raw); any network error, non-200 other than 404, invalid JSON or timeout → `unavailable` (never throws). `status: 0` → not_found. The `fetch` is injected (no global use) so tests never hit the network. The user agent must be a generic string `Kilo/0.1 (caisse vrac)` — no personal contact.
- `CachedLookup(inner, cacheStore)`: in-memory LRU 500 entries + optional persistence callback.
- Tests with recorded fixture JSONs (hand-made realistic samples: found with allergens, found without French name, not found, malformed, oversized strings, HTML error page, timeout via fake fetch that never resolves + fake timers).

## Acceptance criteria

1. `pnpm --filter @kilo/db test` and typecheck green; `pnpm lint`, prettier check green.
2. No test performs real network I/O.

## Escalate if

OFF terms of use or rate limits require something beyond a User-Agent (human decision).

## Report

Commit `K-RCV-002: Open Food Facts lookup adapter` (no push). Agent-report format.
