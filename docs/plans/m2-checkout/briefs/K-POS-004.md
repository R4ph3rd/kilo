# Task brief: K-POS-004 M2 acceptance e2e

- Module: pos. Agent: frontend-builder. Model: sonnet. Plan: docs/plans/m2-checkout.md, wave 4.

## Read first
docs/plans/m2-checkout.md (exit criteria), apps/desktop/e2e/** (helpers, m1-acceptance.spec.ts), analytics/fixtures/sales_day.json, the K-POS-003 report.

## Owned paths
`apps/desktop/e2e/**`, `apps/desktop/src/**` (test hooks only).

## Requirements
- `e2e/m2-acceptance.spec.ts`:
  - **(a) Replayed day.** Seed the catalogue, prices and lots from `sales_day.json` through the UI or a dev-only seed hook. Replay at least 30 of its tickets through the Vente screen: every sales mode, 2 refunds, 1 hold/resume, 1 cancelled line. Then run the Z with the expected counted cash, and assert a gap of 0,00 € and the expected totals for the replayed subset. The subset is computed by the test from the fixture, not hard-coded.
  - **(b) Offline.** Use `page.clock` and `context.setOffline(true)` for 4 simulated hours with sales during them. Every sale validates, and SyncStatus shows offline with pending growing. Back online with a configured server: either a test Fastify server started by the spec, or route mocking of the sync endpoints that records the pushed events. Pending returns to 0, and the server holds every event exactly once.
  - **(c) Budgets.** Measure add-line latency (scan to line visible) on 20 lines, p95 < 300 ms. Measure validate (last scan to « Ticket validé ») < 3 s. Log the numbers.
- The specs that already pass stay green, with none skipped.

## Acceptance
`pnpm e2e --trace off` exit 0, all specs, none skipped; `pnpm --filter @kilo/desktop test`, lint and prettier exit 0.

## Report
Commit `K-POS-004: M2 acceptance e2e` (no push). Agent-report format, with the measured numbers.
