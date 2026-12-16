# Kilo MVP milestones

- Date: 2026-12-15
- Source: `docs/specs/mvp-spec.md`, section « Plan de livraison et critères d'acceptation »
- Status: APPROVED (the human asked on 2026-12-15 to build milestone by milestone and start building)

The spec's six phases map to six milestones. Phase 0 is partly field work (store visits, parcel scans, hardware choice, certification start): those items stay with the human and are listed as open decisions. Every milestone runs the full pipeline: plan, build (subagents on `kilo/<slug>`), test, review, merge into the working branch, merge to `main` after APPROVE.

| # | Milestone | Spec phase | Plan | Exit criterion (from the spec, adapted to what software can prove) | Status |
| --- | --- | --- | --- | --- | --- |
| M0 | Foundations: monorepo, design system package and Storybook, core contracts, CI/CD, app shell | 0 | `docs/plans/m0-foundations.md` | `pnpm lint typecheck test build` green, Storybook at `/storybook/`, CI builds Windows, web, Android, iOS on `main` | IN_PROGRESS |
| M1 | Platform and receiving: event store with hash chain, projections, sync server, users, GS1 decoding, matching cascade, lots, bins, register, recall search | 1 | `docs/plans/m1-receiving.md` | Simulator scenario: 20-line delivery under 5 min; lot recall lists sales | TODO |
| M2 | Checkout: unit, weight, tare, free amount, weighed-label scan, ticket, payments, FEFO, offline, hold, return, discount, Z closing | 2 | `docs/plans/m2-checkout.md` | A replayed day of sales with zero cash gap; 4 h offline loses no sale | TODO |
| M3 | Pricing and labels: price engine, rule hierarchy, floor, price review queue, three label templates, print queue, snapshots | 3 | `docs/plans/m3-pricing-labels.md` | Real margin ≥ target after rounding on 50+ golden vectors | DONE |
| M4 | Dynamic register and compliance: scores, zones, stock rules, grid stability, closures, archive, chain audit, register export, NF525 requirements | 4 | `docs/plans/m4-dynamic-compliance.md` | Property test: grid never changes during an open ticket; chain audit passes | DONE |
| M5 | Pilot readiness: synthetic store data, acceptance scenarios end to end, backup restore, pilot runbook, guided server installer (two-account database setup recommended, custom install possible) | 5 | `docs/plans/m5-pilot.md` | Cross-cutting acceptance criteria of the spec automated | DONE |
| M6 | First release: release workflow on a version tag publishing a GitHub Release with the Windows, web, Android and iOS builds and a packaged server, changelog, version and channel shown in the app, download links in the install guide, M5 review leftovers and design-system polish | 6 | `docs/plans/m6-release.md` | A published GitHub Release whose assets install and pair with a server installed from the same release | IN_PROGRESS |

## Decisions taken to unblock the build (to confirm by the human)

- Stack: pnpm workspaces, TypeScript, React 18, Vite, Vitest, Playwright, Storybook, Tauri 2 (desktop), Capacitor (iOS and Android shells around the web build), Fastify (server), Python with uv (analytics). The human's request to build the app is taken as approval of this baseline dependency set; any dependency beyond it is listed in the milestone plan.
- Local storage: the event log is behind a `EventStore` interface. The client ships an IndexedDB-backed store so the same code runs in Tauri, the browser and Capacitor; a SQLite (WAL) adapter for Tauri is a later task once the hardware and client choice is fixed in phase 0.
- Hardware: scanner (HID keyboard), scale, ticket printer, label printer and drawer are interfaces with simulators. No model is chosen.
- Fiscal: the hash chain, closures and archives are built as technical foundations and flagged FISCAL. Certification route (NF525 or attestation) stays a human decision.

## Open human decisions (from the spec)

See « Questions ouvertes » in the spec. Tracked in `docs/harness/STATUS.md`.
