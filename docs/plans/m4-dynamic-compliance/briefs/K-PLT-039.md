# Task brief: K-PLT-039 Store setup required, default legal mentions (db)

- Module: platform. Agent: backend-builder. Model: sonnet. Plan: docs/plans/m4-dynamic-compliance.md, wave 1. Branch: kilo/m4-dynamic-compliance.

## Read first
CLAUDE.md, the plan (K-PLT-039 row, decision 5: default legal mentions proposed and editable; store name required), `packages/db/src/kilo/` settings commands and the receipt data (where « Épicerie du Marché » is the current fallback), `packages/core/src/pos/` receipt types.

## Owned paths
`packages/db/`, `packages/core/` (receipt and settings types only). K-PRC-015 edits pricing and label files in `packages/db` in parallel: keep to settings, store and receipt files.

## Requirements
- `storeSetup()` query: `{ complete: boolean, missing: ('storeName'|'address'|'siret'|'vatNumber'|'legalMentions')[] }`. Only a missing store name blocks.
- `defaultLegalMentions()` returns French defaults the UI pre-fills: receipt footer (« Merci de votre visite »), VAT mention (« TVA acquittée sur les encaissements » only if relevant, otherwise prices TTC mention), returns notice, and the software mention placeholder (« Logiciel de caisse Kilo, version {version} »). Editable; saving them is a settings event.
- Saving an empty or blank store name is refused (`invalid_input`).
- Remove the demo fallback name from receipts: a receipt is never built without the store name.
- `openRegister` (or the equivalent first sale step) and sale validation refuse with a new error code `store_not_configured` while the store name is missing. Existing stores with a name are unaffected.

## Acceptance
`pnpm --filter @kilo/db test` with tests for each point, and existing sale tests updated only where they relied on the fallback name. Plus `pnpm --filter @kilo/server test` (with `KILO_TEST_DATABASE_URL`), `pnpm -r typecheck`, `pnpm lint`, `pnpm exec prettier --check .`. Before committing, merge origin/kilo/m4-dynamic-compliance and check `git show --stat` lists only your files. Do not push.

## Report
docs/harness/templates/agent-report.md with the contract (query, defaults, error code).
