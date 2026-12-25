# Review: m9-click-collect, round 1

- Reviewer: reviewer (opus)
- Branch: kilo/m9-click-collect against origin/main (merge base 3230ac1)
- Commit reviewed: 2c63c1b
- Date: 2026-12-25

## Verdict

REQUEST_CHANGES

One MAJOR finding. A ready order's bulk line can be served by scanning a pre-weighed price or weight label. That clears the « à peser » requirement, but the line is charged at the label or current price, and the frozen order price promised by D3 and D11 is silently dropped. Everything else holds: security of the public routes, personal-data isolation (D1), the server hash chain, migrations, the design system and i18n. Every suite is green.

## Verification run by the reviewer

| Command | Result | Notes |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | pass | |
| `pnpm lint` | pass | exit 0 |
| `pnpm -r typecheck` | pass | exit 0 |
| `pnpm exec prettier --check .` | pass | all files formatted |
| `pnpm -r test` (with KILO_TEST_DATABASE_URL and KILO_TEST_ADMIN_DATABASE_URL) | pass | core 768, design-system 681, db 534 (+1 skipped), server 492 (+2 skipped), store 47, desktop 577, server-launcher 22 |
| `vitest run src/ordering.integration.test.ts` (server, verbose) | pass | 20/20; the `[postgres]` variants really ran (not skipped) |
| `uv run pytest` (analytics) | pass | 202 passed |
| store Playwright (`PW_CHROMIUM_PATH`, `--trace off`, port 4310) | pass | 28 passed, desktop and mobile projects, ordering.spec included |
| desktop Playwright (`PW_CHROMIUM_PATH`, `--trace off`, port 4173) | pass | 40 passed, 1 skipped (m5-acceptance C, pre-existing); orders.spec both cases passed |
| `docker compose -f deploy/compose.yaml config --quiet` (throwaway env) | pass | the image build was not run locally (CI job `deploy-kit` does it) |
| actionlint on release.yml and ci.yml | pass for the diff | the one warning (`macos-15-intel` label) is on a line this milestone did not touch |

## Acceptance criteria

| Task | Criterion | Met | Evidence |
| --- | --- | --- | --- |
| K-PLT-131 | Order types, events with closed payloads, validation, pricing, slots, state machine, till draft, vectors | yes | core tests; mutations (D3 `<=` to `<`, dropping the whole-piece check, slot earliest bound) each fail tests |
| K-ANA-014 | ≥ 40 golden cases consumed by core, synthetic trial orders, no realistic PII | yes | `vectors.test.ts` green; fixtures use « Client essai n » and « 00 00 00 00 0n » |
| K-PLT-132 | PII tables, server chain, public routes, device routes, db commands, till `orderPrice` | yes | ordering.integration (memory + postgres): PII scan, audit, verify, CSRF, idempotency |
| K-PLT-133 | Checkout, guest and account orders, status, account, erasure, e2e | yes | store e2e 28/28 |
| K-POS-039 / K-POS-040 | Commandes screen, order to ticket, settings, e2e with a weighed line | partly | e2e green, but F1 (label scan path) is not covered |
| K-PLT-134 / 135 | Hosting kit, publish input, version 0.1.0 | yes, with remarks | F3 |
| K-PLT-136 | DST-safe slots | yes | vectors with DST cases; M9-14 |
| K-PLT-137 | Password change, retention purge, guest erasure, proxy trust | yes | integration tests with a fake clock |
| K-PLT-138 / 139 / 140, K-DSY-036 / 037 | Follow-ups | yes | tests green; see F6 (not in the plan table, no briefs) |

## Invariants

| # | Invariant | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Append-only events with hash chain | ok | Order life cycle is new events only (`order-commands.ts`). Server events go through `withServerChain` (`server-events.ts`): seq, prevHash and hash, ingested by the same `ingestEvents` checks. Audit and verify pass in integration. `customer.erased` is exempted from the destructive-name rule for that exact type only (`fiscal/audit.ts`, M9-10). |
| 2 | Sale never waits on the network | ok | « Encaisser » builds the draft from local `orderTillDraft` (`OrdersScreen.tsx:61-84`). `collectOrder` runs after `completeSale` and its failure is only a notice (`SaleScreen.tsx` validate). Contacts offline show a banner. |
| 3 | Frozen price snapshots | ok | `order.placed` lines carry `priceSnapshot` (closed guard). The sale line records `orderPrice` and is never changed. Old sale events replay (db test). |
| 4 | Scale weight unmodified | ok | Weighed order lines are never prefilled (`pickupDraft` adds unit lines only). `requestedGrams` is display-only (`PickupPanel.tsx:34`). The weight line takes `w.grossGrams` as read. |
| 5 | Rounding up, margin at or above target | not affected | No change to price proposals. Order estimates reuse `priceLine` (half-up to the cent), integer and BigInt sums. |
| 6 | FEFO, bulk bin lot | not affected | Pickup tickets go through the normal `completeSale` path. |
| 7 | No grid reorder during an open ticket | ok | `open` now includes `draft.order` (SaleScreen). The order queue keeps first-seen rank (`OrdersScreen.tsx:40-46`, R-O2). |
| 8 | No out-of-stock product in a top slot | not affected | |
| 9 | Lot and expiry for packaged goods | not affected | |
| 10 (amended D1) | No deletion path; PII only in the server personal-data tables | ok | Migration 0008 is additive with no-delete and no-truncate triggers. The UPDATE paths are erasure blanking, password hash and session revocation; the last two were asked for by K-PLT-132/137. Order and customer payloads are `strict` (unknown keys refused, ids opaque). Probe P3 (extra `note` and `email` fields in the request) leaked nothing into events. The desktop keeps contacts in memory only (`useContacts.ts`). No logger is configured, and the error handlers log codes only. Fixtures use placeholders. Backups hold PII by design (M9-12). |

## Findings

### F1 [MAJOR] A pickup bulk line served by a scanned label loses the frozen order price

- Where: `apps/desktop/src/features/orders/model.ts:58-76` (`WEIGHED_KINDS` includes `label_weight` and `label_price`); `apps/desktop/src/features/pos/SaleScreen.tsx:326-341` (the scan adds `label_weight` or `label_price` with no `orderPrice`); `packages/db/src/kilo/pos-commands.ts` (`linePrice` handles `orderPrice` for `unit` and `weight` only).
- Scenario: a vrac order is accepted. During « En préparation » the staff weigh the bag on the label scale and stick the label on it, which is the usual workflow in a bulk shop. At pickup the cashier scans the label. `pendingWeigh` now counts the line as weighed, so the « à peser » item disappears and validation is allowed. The line is a `label_weight` line pinned to the current snapshot, or a `label_price` line at the label amount, with no `orderPrice`.
- Expected (D3, D11, M9-9): when the frozen order price is lower than the current price (for example a promo seen online), the customer pays the frozen price, as on a till-weighed `weight` line.
- Actual: the customer is charged the current or label price. Nothing warns the cashier, the order is then marked collected, and no test covers this path (`model.test.ts` and `orders.test.tsx` only use `weight` lines).
- Owner: frontend-builder (desktop). Add backend-builder if `label_weight` gains `orderPrice` support.
- Suggested fix: either (a) let a `label_weight` line of a pending ordered product carry the pending `orderPrice`, with `priceDraft` accepting `orderPrice` on `label_weight` under the same `assertOrderLine` checks, priced per kg from the label's grams; or (b) the minimum: count only `weight` lines as satisfying `pendingWeigh`, and when a label of a pending ordered product is scanned, show a notice that it is charged at the label price and the order line is still to weigh or skip. Add a test either way. Option (a) touches the fiscal line, so it stays under M9-9.

### F2 [MINOR] Sign-up writes the account row before its event; a failed append leaves an account without `customer.registered`

- Where: `apps/server/src/ordering.ts:357-372`.
- Scenario: `repo.createCustomer` succeeds and then `append([customer.registered])` throws (ingest refusal or a database error). The handler answers 500, but the `customer_pii` row, with its password hash, stays. Signing up again answers 409. Signing in works, yet the server chain has no registration event for that customer.
- Expected: either both or neither, or a retry path that writes the missing event (as `POST /v1/public/orders` does with its idempotency record).
- Owner: backend-builder. Suggested fix: write the event first and then the row (as erasure does), or on 409 check whether a `customer.registered` exists for the row and append it if missing.

### F3 [MINOR] Release `publish` path: not idempotent end to end, and nothing stops publishing placeholder notes

- Where: `.github/workflows/release.yml:58-71` (meta tag check), `:283-302` (create); `CHANGELOG.md:8-10`.
- Checked and correct: the `publish` input defaults to true. The tag must be free or already on `GITHUB_SHA`, and this is checked in `meta` before the long builds. The tag is created through the API on `GITHUB_SHA`, which does not retrigger the workflow. `gh release create --verify-tag --latest` makes it non-draft. `publish: false` keeps the draft behaviour. `contents: write` is set on the publish job only.
- Gaps: (1) re-running after a successful publish rebuilds every artefact and only then fails in `gh release create` (release exists), because `meta` does not check for an existing release. (2) `## [0.1.0] - unreleased` with « (en cours) » passes `release-notes.mjs`, so a dispatch now would publish placeholder notes as the first real release.
- Owner: build-agent. Suggested fix: in `meta`, when `publish` is true, fail early if `gh release view "$TAG"` exists (or skip to success), and refuse an `unreleased` heading. Before dispatching, the orchestrator must fill the 0.1.0 CHANGELOG section and date (plan, wave 4).

### F4 [MINOR] Status tokens are an HMAC keyed with the archive-signing private scalar

- Where: `apps/server/src/ordering.ts:173-184` (`String(k.privateKeyJwk.d)`).
- Scenario: the same secret serves two purposes. A future rotation of the archive signing key would silently invalidate every guest status link, including the cancel and erase paths.
- Owner: backend-builder. Suggested fix: derive a dedicated subkey (`hkdf` from node `crypto`, info `kilo-order-status`), or store a separate random secret with the server key. Tokens stay stateless.

### F5 [MINOR] `WindowLimiter` scans the whole map on every request once it holds more than 10 000 live keys

- Where: `apps/server/src/ordering.ts:72-73`.
- Scenario: a flood from many addresses (IPv6 rotation) keeps more than 10k keys alive inside one window. Each request then iterates every entry before answering, which is CPU amplification on public routes.
- Owner: backend-builder. Suggested fix: sweep at most once per window (remember the last sweep time), or cap the map and refuse new keys when it is full.

### F6 [MINOR] Plan task table and briefs do not cover seven of the merged tasks

- Where: `docs/plans/m9-click-collect.md:33-44`; `docs/plans/m9-click-collect/briefs/`.
- Scenario: K-PLT-138, K-PLT-139, K-PLT-140, K-POS-040, K-DSY-036 and K-DSY-037 are merged, with no row in the task table and no brief, so their acceptance criteria cannot be traced. K-PLT-136 has a row but no brief. K-PLT-136 (backend-builder) also edited `analytics/`, which belongs to analysis-agent. The plan row assigns it, so this is not an unapproved boundary breach, but it should be stated.
- Owner: orchestrator. Suggested fix: add the rows (owner, paths, acceptance) and the briefs, or link the report that served as the brief.

### F7 [NIT] State updates during render in `SaleScreen`

- Where: `apps/desktop/src/features/pos/SaleScreen.tsx` (the block after `referencedOrderId`: `setDraft(withoutOrder)` and `setNotice` in the render body). The same pattern appears in `OrdersScreen.tsx:42-43` and `arrivals.ts:33-42`.
- The guard ends the loop and React tolerates same-component updates in render, but an effect would be clearer and safer under StrictMode double render.
- Owner: frontend-builder.

## Fix tasks (when CHANGES_REQUESTED)

| ID | Owner | Model | Closes | Acceptance command |
| --- | --- | --- | --- | --- |
| K-POS-041 | frontend-builder (+ backend-builder if option a) | sonnet | F1 | `pnpm --filter @kilo/desktop test` and `pnpm --filter @kilo/db test` with a new test: ready order, bulk line frozen lower than current, scan a weight label of that product: either the sale line carries `orderPrice` and the frozen per-kg price (a), or the pickup still lists the line as « à peser » and a notice is shown (b) |
| K-PLT-141 | backend-builder | sonnet | F2, F4, F5 | `pnpm --filter @kilo/server test` with PostgreSQL: a sign-up whose event append fails leaves no orphan (or is repaired on retry); status tokens come from a derived key; limiter sweep bounded |
| K-PLT-142 | build-agent | haiku | F3 | actionlint plus a dry reading: a `publish` dispatch for an existing release or an `unreleased` heading fails in `meta` |
| (orchestrator) | orchestrator | opus | F6 | plan table rows and briefs for K-PLT-138/139/140, K-POS-040, K-DSY-036/037 and a brief for K-PLT-136 |

## Probes run

Probes ran outside the repo (`/tmp/claude-0/s/018977975287/scratchpad/m9r1/probe`) against `buildApp` with the memory repository and a real till synced into it:

- POST order with no content-type and a body: 415. With `text/plain`: 415 (no simple-request CSRF path).
- Extra fields carrying personal-looking values in an order line and the body (`note`, `email`): 201, and the event log does not contain them.
- Fractional and huge quantities: `invalid_quantity`. A slot before the preparation delay: `slot_unavailable`.
- Slot given as `+00:00` instead of `Z`: accepted, and the event stores the canonical slot from `availableSlots`, not the client string.
- Cookie session read from another allowed origin (`http://localhost:5555`): answers, but without `access-control-allow-credentials`, so the browser does not expose it. Cookie writes from that origin, or with `Origin: null`: 403 `csrf`.
- Erasure, then sign-in with the old password: 401. Re-sign-up with the same email after erasure: allowed (email blanked).
- Basket offer id as a line: `offer_not_orderable`. `__proto__` and `toString` product ids: `unknown_product`.
- Status route with `K-1234%00`: 404.
- Mutations in a scratch copy of `packages/core`: D3 `<=` to `<` in `till.ts`, removing the whole-piece check in `validate.ts`, and shifting the earliest-slot bound in `slots.ts` each make tests fail.
- `docker compose config` with throwaway values: valid. Caddy blocks `/admin*` and `/setup*`; the server port is not published; `KILO_TRUST_PROXY=1` is consistent with a single proxy hop.

## Open questions for the human

- F1: with a label scanned at pickup, should the till honour the frozen order price on the label line (fiscal M9-9 scope, option a), or require weighing at the till (option b)?
