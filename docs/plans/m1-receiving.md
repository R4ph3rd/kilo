# Plan: M1 Platform and receiving

- Slug: m1-receiving
- Date: 2026-12-15
- Branch: kilo/m1-receiving
- Status: APPROVED (milestone plan approved by the human; detailed plan written by the orchestrator)

## Goal

A receiver scans supplier parcels, the system decodes and matches them, creates lots, bins fills and stock events offline, and the manager can query the traceability register, export it and trace a lot down to its sales (sales come in M2; the query is built and tested on synthetic sale events). Events sync to the server when the network is back. Users sign in with a PIN and a role.

## Spec references

- « Module 1 : réception et traçabilité » (all)
- « Architecture technique recommandée », « Modèle de données »
- « Contraintes » (offline), « Conformité » (traçabilité alimentaire, allergènes)

## Tasks

| ID | Module | Owner | Model | Depends on | Acceptance |
| --- | --- | --- | --- | --- | --- |
| K-RCV-001 | receiving | backend-builder | sonnet | M0 | `pnpm --filter @kilo/core test`: GS1 decoder (EAN-8/13, GTIN-14 check digits, GS1-128 / DataMatrix with symbology prefixes `]C1` `]d2` `]Q3`, GS separator, AIs 01 10 15 17 310x), matching cascade (alias → other supplier GTIN → OFF → create), pack-size ambiguity, internal lot id, lot rule validation (invariant 9) |
| K-PLT-005 | platform | backend-builder | sonnet | K-RCV-001 | `pnpm --filter @kilo/db test`: command layer (validate then append events), projections (catalogue, lots, stock per lot, bins and fills with previous-lot closing, deliveries), traceability queries (downward from lot, upward from product+day), DLC alerts J-n, CSV export; recall on 1 year synthetic data < 30 s (target < 1 s) |
| K-PLT-006 | platform | backend-builder | sonnet | K-PLT-005 | `pnpm --filter @kilo/server test` and `@kilo/db` sync tests: push/pull endpoints, idempotent, order tolerant, per-device chain verification server side, 4 h offline simulation with zero lost / duplicated event; users with PIN (PBKDF2 via WebCrypto) and roles |
| K-RCV-002 | receiving | backend-builder | sonnet | K-RCV-001 | Open Food Facts adapter behind `ProductLookup` port: timeout 3 s, schema validation of the response, offline returns `unavailable`, cache in events; contract test with recorded fixtures (no live network in tests) |
| K-ANA-002 | analytics | analysis-agent | sonnet | M0 | `uv run pytest`; `fixtures/parcels_sample.json` (≥ 100 synthetic parcel codes across EAN-13, GS1-128, proprietary, unreadable, documented mix) and `fixtures/store_year_bulk.json` generator (deliveries, lots, sales) consumed by db perf test |
| K-DSY-002 | design-system | design-system-agent | sonnet | M0 | Component requests from the receiving screens (decided after K-RCV-003 brief check against INDEX): at least `ProductForm` building blocks if missing, `LoginPin` (PIN pad using Numpad), `FilterBar`; stories, tests, INDEX rows |
| K-RCV-003 | receiving | frontend-builder | sonnet | K-PLT-005, K-DSY-002 | Screens: sign-in, Réception (open delivery, scan loop with HID scanner hook, ReceptionLine confirm/correct, creation form per cascade step, pack-size choice, bin fill flow, validation with blocking lot/DLC errors), Stock (lots per product with DlcBadge, BinCard list), Registre (filters, DataTable, CSV export, LotTrace, upward search), DLC alert banner. Vitest + `pnpm e2e` |
| K-RCV-004 | receiving | frontend-builder | sonnet | K-RCV-003 | Playwright: 20-line delivery through the simulated scanner completes; packaged line without lot is blocked; second scan of a new code is recognised; recall lists events |

## Waves

1. K-RCV-001, K-ANA-002, K-DSY-002 (requests derived from INDEX check)
2. K-PLT-005, K-RCV-002
3. K-PLT-006, K-RCV-003
4. K-RCV-004, verify

## Risks and assumptions

- PDF export of the register: rendered by the print pipeline of M3; M1 ships CSV and a printable HTML view (browser print to PDF).
- Real parcel samples (phase 0) are not available: matching rate is measured on synthetic samples and must be re-measured in the field.
- `pg` for the server's PostgreSQL adapter is a new dependency: the server is built behind a repository interface with an in-memory implementation in M1; the PostgreSQL adapter is planned for M5 after confirmation.

## Decisions needed from the human

- Open Food Facts usage terms (rate limits, User-Agent with contact) before pilot.

## Definition of done

All tasks DONE and verified, `/test` green, `/review` APPROVE, human packet written.

## Added during the build

| ID | Owner | Model | State | Notes |
| --- | --- | --- | --- | --- |
| K-DSY-004 | design-system-agent | sonnet | DONE | ReceptionLine controlled, ScanField, Select, Dialog a11y |
| K-PLT-013 | backend-builder | sonnet | DONE | store subscribe, browser-safe OFF client |
| K-DSY-005 | design-system-agent | sonnet | DONE | Numpad mask |
| K-RCV-005 | frontend-builder | sonnet | DONE | PIN on masked Numpad |

The K-DSY-002 placeholder in the table above became K-DSY-004/005. K-RCV-002 deviation: the Open Food Facts cache is in memory with events as the durable record (review F14), not a separate cache store.

## Review round 1 fix tasks (CHANGES_REQUESTED, docs/reviews/m1-receiving-round-1.md)

Reviewer ids were renamed because they collided with M2 ids.

| ID (review id) | Owner | Model | Closes |
| --- | --- | --- | --- |
| K-PLT-018 (K-PLT-015) | backend-builder | sonnet | F1 F2 F3 |
| K-PLT-019 (K-PLT-016) | backend-builder | sonnet | F6 F13 backend |
| K-PLT-020 (K-PLT-017) | backend-builder | haiku | F10 F11 F15 |
| K-DSY-007 (K-DSY-006) | design-system-agent | haiku | F9 DS part |
| K-PLT-021 | backend-builder | sonnet | F4 F12 server: pairing codes, scoped tokens |
| K-RCV-006 | frontend-builder | sonnet | F4 F12 app: pairing in Réglages, offline sync e2e (after K-PLT-021) |
| K-RCV-007 | frontend-builder | sonnet | F5 F7 F8 F9 app, 6-digit PIN |

Human decisions (2026-12-15): purchase prices up to 4 decimals; provisioning by one-time pairing code; search by name is in M1; PIN minimum 6 digits for new and changed PINs.
