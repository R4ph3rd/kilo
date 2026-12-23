# Task brief: K-PLT-129 Product photo from the mobile app (contract and server)

- Module: platform (core, db, server) · Agent: backend-builder · Model: sonnet
- Plan: docs/plans/ui-feedback.md, wave 2 (item 15; decision U2) · Branch: kilo/ui-feedback

## Goal

A paired mobile device (role `mobile`, user role `receiver`) can upload a product photo and attach it to a product sheet, so the phone app can « prendre des photos pour remplir les fiches produits ».

## Read first

1. CLAUDE.md, and the Working rules in docs/plans/ui-feedback.md
2. docs/modules/platform.md (pairing roles, storefront M8 sections)
3. apps/server/src/storefront.ts (`POST /v1/storefront/images`, manager-only today)
4. packages/db/src/kilo/storefront-commands.ts (`saveProductOnline`), packages/core/src/storefront/types.ts, packages/db/src/users/roles.ts

## Owned paths

- packages/core/, packages/db/, apps/server/ (and their tests), docs/modules/platform.md

## Acceptance criteria

1. Server: `POST /v1/storefront/images` also accepts device tokens with role `mobile` of the same store (rate limit, size, type and sha256 idempotency unchanged; register role still 403; static tokens still refused). Tests for mobile 200, register 403.
2. Contract: a new append-only event and command `kilo.setProductPhoto({ productId, imageId })` that sets the product photo (the storefront `imageId` of that product) **without** changing its online flag or any other storefront setting, and without creating storefront settings that would publish it. New action `product.photo` in `Action`, granted to `manager` and `receiver`. Projection: the storefront product settings and the product views expose `imageId` (latest event wins); history kept (invariant 1). Export the input type from `@kilo/db`. Tests: receiver allowed, cashier refused, online flag untouched, latest wins.
3. If the photo event must reach the server through sync like other events, check the sync allowlist/validation on the server accepts it from a mobile device; test it.
4. Additive migration only if needed. `pnpm --filter @kilo/core test`, `@kilo/db test`, `@kilo/server test` (PostgreSQL: see plan rules / `bash scripts/dev-postgres.sh`, `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test`, `KILO_TEST_ADMIN_DATABASE_URL=postgres://kilo_setup_admin:kilo_setup_admin@localhost:5432/postgres`), typecheck, lint green.
5. Security note (non-blocking rule): opening uploads to mobile tokens is a provisional decision: write it as « U-2 » in your report for docs/plans/post-mvp-checklist.md.

## Escalate if

- The mobile device has no local event store or cannot sync product events (then describe what exists and propose the smallest contract), any change outside the owned paths, any destructive migration.

## Report

docs/harness/templates/agent-report.md with the commit hash and the exact exported API for K-PLT-128.
