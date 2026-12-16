# Task brief: K-PLT-036 Monthly and annual closures, grand totals, device keys (db, FISCAL)

- Module: platform. Agent: backend-builder. Model: sonnet. Plan: docs/plans/m4-dynamic-compliance.md, wave 2. Branch: kilo/m4-dynamic-compliance.

FISCAL: flag every choice in the report.

## Read first
CLAUDE.md, docs/modules/platform.md, the plan (K-PLT-036 row, decisions 1, 2, 8), `packages/core/src/fiscal/` (totals.ts, period.ts: `closePeriod`, `grandTotalsAfterEachZ`, `lateZAllowed`, canonical.ts), `packages/core/src/devices/signer.ts` (`Signer`, `WebCryptoSigner`, `SimulatedSigner`, `signRecord`, `verifyRecord`), the new event types (`year.closed`, `device.key_registered`, extended `day.closed` and `month.closed`), `packages/db/src/kilo/day.ts` and the Z command, `analytics/fixtures/closing_vectors.json`.

## Owned paths
`packages/db/`, `apps/server/` (only if pairing must accept the key), `packages/core/` (fiscal helpers only). K-POS-022 runs in parallel on the grid: keep to closures, Z, keys and signing.

## Requirements
- **Device key.** `createKilo` accepts a `Signer` (injected; tests use `SimulatedSigner`). At first start without a registered key, append `device.key_registered` with the public JWK. Expose `deviceKey()` for the server and the audit.
- **Z.** Each new `day.closed` carries `totals`, `grand` (perpetual grand totals after this Z, via the core functions) and a signature chained to the previous closure signature of the device.
- **Month and year.** `closeMonth(period)` and `closeYear(year)`, manager only, use `closePeriod`: refuse `missing_z` (with dates), `already_closed`, `months_not_closed`; write signed `month.closed` / `year.closed` with totals and grand totals. Queries `closures()` (all Z, months, years with their status) and `openPeriods()`.
- **Late Z.** Closing a Z whose business month is already closed is refused (`month_already_closed`, via `lateZAllowed`).
- Results match `closing_vectors.json` when replayed through the db commands for at least the month and year cases (a test building the events from the vector inputs).
- All new data is additive; old `day.closed` events without signatures stay valid and are reported as unsigned by the audit later (K-PLT-037).

## Acceptance
`pnpm --filter @kilo/db test` with tests for each point; `pnpm --filter @kilo/server test` with `KILO_TEST_DATABASE_URL` (start PostgreSQL with `scripts/dev-postgres.sh` if needed); `pnpm --filter @kilo/core test`, `pnpm -r typecheck`, `pnpm lint`, `pnpm exec prettier --check .`. Before committing, merge origin/kilo/m4-dynamic-compliance and check `git show --stat` lists only your files. Do not push.

## Report
docs/harness/templates/agent-report.md with a FISCAL section.
