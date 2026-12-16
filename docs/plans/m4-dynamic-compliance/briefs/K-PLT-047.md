# Task brief: K-PLT-047 Faithful duplicates (desktop, FISCAL)

- Module: platform. Agent: frontend-builder. Model: sonnet. Plan: docs/plans/m4-dynamic-compliance.md. Branch: kilo/m4-dynamic-compliance. Depends on K-PLT-046.

## Owned paths
`apps/desktop/src/`.

## Requirements
- `withReceiptExtras` for a duplicate uses `kilo.queries.saleSettings(saleId)` for the store header and legal mentions (fall back to current settings only if null, and say so in a comment).
- ReturnsScreen duplicates go to `devices.printer` like SaleScreen tickets (same document), with the browser print as before when no printer.
- Tests for both.

## Acceptance
`pnpm --filter @kilo/desktop test`, `pnpm -r typecheck`, `pnpm lint`, `pnpm exec prettier --check .`, `pnpm e2e --trace off` (port 4173 free first; stop any server you start). Before committing, merge origin/kilo/m4-dynamic-compliance and check `git show --stat`. Do not push.
