# Task brief: K-PLT-046 Settings in force at a date (db, FISCAL)

- Module: platform. Agent: backend-builder. Model: sonnet. Plan: docs/plans/m4-dynamic-compliance.md (escalation from K-PLT-045). Branch: kilo/m4-dynamic-compliance.

## Problem
A duplicate receipt must reproduce the original: the legal mentions and store header in force at the sale. The db exposes only current settings.

## Owned paths
`packages/db/`.

## Requirements
- Keep, in the projection, the history of `settings.changed` values per key (append-only, ordered by event order).
- Query `settingsAt(at: string): Record<string, string>` (or typed to `STORE_SETTING_KEYS`) on `kilo.queries`, returning the value of each key in force at that instant (the last change at or before `at`; keys never set are absent). O(keys × log changes) or better; no event-log scan per call.
- Convenience: `saleSettings(saleId)` returning the settings in force at the sale's `at`, or null for an unknown sale.
- Tests: a mention changed after a sale; `saleSettings` returns the old value and the current settings the new one; keys never set; a change at exactly the sale instant (document the rule).

## Acceptance
`pnpm --filter @kilo/db test`, `pnpm -r typecheck`, `pnpm lint`, `pnpm exec prettier --check .`. Before committing, merge origin/kilo/m4-dynamic-compliance and check `git show --stat`. Do not push. Report the exact signatures and a FISCAL note.
