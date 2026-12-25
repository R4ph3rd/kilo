# M9 review round 1 fixes

Read `docs/reviews/m9-click-collect-round-1.md` (findings F1 to F7) and `briefs/common.md`. Decision D12 in the plan settles F1: option (a).

## K-PLT-141 (backend-builder, sonnet): core, db, server

- **F1, db and core part.** A label-weight line (a scanned weight or price label, GS1 310x or a store weighed label) built for an ordered bulk product may carry `orderPrice`.
  - `priceDraft` and the sale validation accept it under the existing rules: order ready, lower than the current price, quantity within the order (the weight on the label is read and never modified), not already used.
  - When the label carries a price instead of a weight, derive the weight exactly as the existing label path does. Apply the order unit price only when it is lower.
  - Write a golden test for the ticket total.
  - Expose what the till needs: a helper, or the draft line shape.
- **F2.** Sign-up must not leave an account without its `customer.registered` event. Use one transaction, or write the event first and make the operation idempotent on retry.
- **F4.** Use a dedicated status-token secret, `KILO_ORDER_TOKEN_SECRET`.
  - If it is absent, derive it from the signing key with HKDF and a fixed label, so existing links keep working.
  - Document key rotation.
  - Add it to `deploy/compose.yaml`; do not touch `.env.example`.
- **F5.** The rate limiter must not scan everything on each request. Use periodic or bounded eviction.
- **Checks.** Tests for each item. Run core, db and server tests (with PostgreSQL), typecheck and lint.
- Commit `K-PLT-141: review round 1 fixes (order price on labels, sign-up atomicity, token secret, limiter)`.

## K-PLT-142 (build-agent, sonnet): release workflow

- **F3.** Make the release workflow fail before building:
  - when the release `v<version>` is already published (not draft);
  - when the CHANGELOG section for the version contains « unreleased », « (en cours) » or « TODO ».

  Keep re-running a failed publish possible: a tag on the same commit with no published release.
- Test this with the scripts test harness.
- Commit `K-PLT-142: release workflow refuses republish and placeholder notes`.

## K-POS-041 (frontend-builder, sonnet): desktop. Starts after K-PLT-141 is merged.

- **F1, till part.** At pickup, a scanned weight or price label for an ordered bulk line fills the weighing and carries the line's `orderPrice`, using the K-PLT-141 contract.
  - The total uses the lower price.
  - Add vitest coverage, plus an e2e step scanning a label at pickup.
- **F7.** Move state updates out of render, into effects or event handlers, in `SaleScreen`, `OrdersScreen` and `arrivals.ts`.
- **Checks.** Desktop tests, typecheck, lint, desktop e2e.
- Commit `K-POS-041: label weighing keeps order price, no state updates in render`.
