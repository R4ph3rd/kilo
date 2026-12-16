# Task briefs: M4 review round 1 fixes

Source: `docs/reviews/m4-dynamic-compliance-round-1.md` (read the finding of your task in full). Branch: kilo/m4-dynamic-compliance. Every task: read CLAUDE.md and your module doc; edit only your owned paths; tests ship with the fix; `pnpm -r typecheck`, `pnpm lint`, `pnpm exec prettier --check .` clean; before committing, merge origin/kilo/m4-dynamic-compliance and check `git show --stat`; one commit `K-XXX-NNN: <summary>`; do not push.

## Orchestrator decisions taken for these fixes (NF525-strict defaults, listed in the human packet as reversible)

- D-F3: one archive per register (device) and month. Each register's chain, numbering and closures are per device.
- D-F4: no legacy exception. The product is pre-release with no production data, so every ticket, refund and closure must be signed; an unsigned one is blocking. A device with fiscal records but no registered key is blocking.
- D-F5: no unsigned sale. If the signing key cannot be loaded, the till is closed with a clear message; a manager can create a new key from the Conformité screen (it is registered by `device.key_registered` at the next command; old signatures stay valid for the old key).
- D-F9: `verify-archive` without `--key` exits 3, « archive intègre, origine non vérifiée (clé serveur non fournie) »; 0 only with a trusted key.
- D-F6: the version shown on receipts and in the JET is the root `package.json` version, set to `0.4.0` for M4, injected at build time.

## K-POS-026 (backend-builder, sonnet) — F1 data side
Owned: `packages/db/`, `packages/core/` (grid trigger type only). A sale, inventory count or stock correction that takes a product listed in the current grid to out of stock appends a `grid.computed` with the new additive trigger `stock` that no longer lists it (recompute, or the current grid minus that product, documented). Payload guard accepts the new trigger; old events stay valid. Tests: the product leaves `currentGrid()` right after the event that emptied it; a product that is not in the grid causes no extra event; replay gives the same grid. Acceptance: `pnpm --filter @kilo/core test && pnpm --filter @kilo/db test`.

## K-PLT-048 (backend-builder, sonnet) — F2, F3, F11
Owned: `apps/server/`, `packages/core/` (archive helpers). Per D-F3, archives are keyed by store, device and month (additive migration; the existing table stays append-only; keep the HTTP routes, adding the device: `GET /v1/stores/:storeId/archives` lists `{ month, deviceId, ... }`, download `GET /v1/stores/:storeId/archives/:month?deviceId=` or `/:month/:deviceId` — document it; keep the old route working when a single device exists). On each accepted push, every `month.closed` held by the server without its archive is (re)built. Cache the server signer (F11). Tests: a build that throws once is built at the next push; two devices closing the same month are both archived; the signer is loaded once. Acceptance: `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test pnpm --filter @kilo/server test`.

## K-PLT-049 (backend-builder, sonnet) — F4, F7
Owned: `packages/core/` (fiscal audit), `packages/db/`. Per D-F4, unsigned tickets, refunds and closures are blocking; a device with fiscal records and no key is blocking. The reviewer's probe (key registration and signatures stripped, chain renumbered and rehashed) becomes a test that fails the audit. Existing tests that relied on unsigned records passing must be updated to sign (use `SimulatedSigner`) or to expect blocking; do not weaken the check. `saveLowStockThreshold` writes a JET `settings_changed` entry (detail names the product), with a test. Acceptance: `pnpm --filter @kilo/core test && pnpm --filter @kilo/db test && pnpm --filter @kilo/server test` (with KILO_TEST_DATABASE_URL) and `pnpm --filter @kilo/desktop test` still green — if desktop tests break because they sell without a signer and then audit, report them rather than editing apps/desktop.

## K-PLT-051 (build-agent, sonnet) — F6
Owned: root and package manifests, build configs, `packages/db/src/kilo/version.ts` is NOT yours (ask in the report if the constant must change; prefer injecting via config). Per D-F6: root `package.json` version `0.4.0`; the desktop build injects it (vite `define`, e.g. `__KILO_VERSION__`) and the server reads it at build; document how the desktop passes it to `createKilo` (`softwareVersion`) — the one-line wiring in apps/desktop/src goes to K-PLT-050. Acceptance: `pnpm -r build && pnpm --filter @kilo/db test`, and a check that the built desktop bundle contains `0.4.0`.

## K-PLT-052 (backend-builder, haiku) — F9
Owned: `apps/server/src/verify-archive.ts` and its tests. Per D-F9: exit 3 without `--key` when the archive is otherwise valid, with the French message; 0 only when the key is given and trusted; 1 invalid; 2 usage. Acceptance: `pnpm --filter @kilo/server test` (with KILO_TEST_DATABASE_URL).

## K-PLT-050 (frontend-builder, sonnet) — F5, F8, F6 wiring
Owned: `apps/desktop/src/`. Per D-F5: when `signerState` is `unavailable`, the till is closed (cashier: « Caisse bloquée : clé de signature indisponible. Prévenez un responsable. »; manager: same plus a link to Conformité), and Conformité offers « Créer une nouvelle clé de signature » with a confirmation, which generates and stores a new key and reloads the services. F8: each audit item shows French text through i18n keys (title and explanation per check already exist; add per-item French messages for the common cases or a French summary per item with counts), the core English message only inside an expandable « Détail technique ». F6 wiring: pass the build-injected version (from K-PLT-051, `__KILO_VERSION__`; if not merged yet, read it through a tiny `app/version.ts` with a fallback) as `softwareVersion` to `createKilo`. Acceptance: `pnpm --filter @kilo/desktop test`, `pnpm e2e --trace off` (port 4173 free first; stop any server you start).

## K-POS-027 (frontend-builder, sonnet) — F1 UI side, after K-POS-026
Owned: `apps/desktop/src/`, `apps/desktop/e2e/`. Replace `DynamicZone.test.tsx:58`: with no ticket open, a product that runs out leaves the dynamic zone at once; with a ticket open it stays (greyed « Rupture ») until the ticket is completed, held or cancelled. The invariant 7 property test still passes; add the out-of-stock-leaves case to the e2e (a) or a new scenario. Acceptance: `pnpm --filter @kilo/desktop test && pnpm e2e --trace off`.

## docs (orchestrator) — F10
Update `docs/modules/platform.md` and `docs/modules/pos.md` with the M4 contracts.

### K-POS-027 addendum (from K-PLT-048): per-device archive routes in the desktop
`apps/desktop/src/features/compliance/archives.ts`: the list `GET /v1/stores/:storeId/archives` now returns `{ archives: [{ month, deviceId, eventCount, createdAt, manifestSignature }] }` (one row per month and register, ordered by month then device). Add `deviceId` to `ArchiveInfo` and its guard; `download(month, deviceId)` calls `GET /v1/stores/:storeId/archives/:month/:deviceId`; filename `kilo-<store>-<month>-<device>.jsonl`. The Archives panel shows the register next to the month. The old route without device returns 409 `device_required` when several registers have an archive. Update the stubbed archive server in the e2e (c) and `compliance.spec.ts` if it stubs archives.

## K-PLT-053 (backend-builder, haiku) — F6 remainder
Owned: `packages/db/` (version.ts, its package.json version), `apps/server/src/main.ts`. `KILO_SOFTWARE_VERSION` in `packages/db/src/kilo/version.ts` becomes `0.4.0` and `packages/db/package.json` version `0.4.0` together (the test comparing them stays). The server falls back to the root `package.json` version when `KILO_SOFTWARE_VERSION` is unset (read it at start from the repository root relative to `dist/`, or from `apps/server/package.json` bumped to 0.4.0 — choose the simpler, no dependency), so archive manifests never say `dev` in a normal start. Acceptance: `pnpm --filter @kilo/db test`, `pnpm --filter @kilo/server test` (with KILO_TEST_DATABASE_URL), typecheck, lint, prettier.

# Round 2 fixes (from docs/reviews/m4-dynamic-compliance-round-2.md)

## K-POS-028 (frontend-builder, sonnet) — R2-F1 BLOCKER
Owned: `apps/desktop/src/`, `apps/desktop/e2e/`. With two registers, a product emptied by events synced from the other register keeps its dynamic slot, because `dropOutOfStockTiles` runs only on own writes. Fix in the UI: when no ticket is open, the sale screen drops live dynamic tiles whose stock flag is `out` (keep the frozen grid unchanged while a ticket is open; out tiles there stay greyed « Rupture »). The remaining tiles keep their order. Test in `DynamicZone.test.tsx` with `importRemote` of another device's `stock.moved` that empties a grid product. Acceptance: `pnpm --filter @kilo/desktop test && pnpm e2e --trace off`.

## K-PLT-054 (backend-builder, sonnet) — R2-F2, R2-F4, R2-F5, key replacement journal
Owned: `apps/server/`, `packages/db/`, `packages/core/` (tech event kinds only if needed).
- R2-F2: find month closures without scanning every event of the store (an indexed query on type, or an additive index via a new migration; append-only rules unchanged), and when building one device's archive load only that device's events. Test with the existing suites; keep behaviour.
- R2-F4: a test that the root `package.json` version equals `KILO_SOFTWARE_VERSION` (db).
- R2-F5: when the `stock` grid recompute fails, append a JET `error` entry (via the existing reportError path or equivalent), never failing the business write. Test.
- Key replacement: when a device registers a key while it already has one, append a JET entry (kind `settings_changed` or a fitting existing kind, detail `device key replaced <old fingerprint> -> <new fingerprint>`). Test.
Acceptance: `pnpm --filter @kilo/db test`, `pnpm --filter @kilo/server test` (KILO_TEST_DATABASE_URL), core test, typecheck, lint, prettier.

# Round 3 fix (from docs/reviews/m4-dynamic-compliance-round-3.md)

## K-POS-029 (frontend-builder, sonnet) — R3-F1 BLOCKER, R3-F2
Owned: `apps/desktop/src/`, `apps/desktop/e2e/`. Apply the out-of-stock filter to the live grid before freezing it (so the grid frozen at ticket open never brings back an out tile), and drop the `open ||` exception; a product that runs out while a ticket is open stays in its slot greyed « Rupture » until the ticket ends. Tests use the split-stock scenario (two registers each remove half, synced events contain no `grid.computed` — assert it), covering: no ticket open, the tile leaves; then a tap that opens a ticket leaves the tile absent and the order unchanged; with a ticket already open, the tile stays greyed in place until the ticket ends. The first two must fail when the filter is removed (check it and say so). The reviewer's probe is at /tmp/claude-0/s/018977975287/scratchpad/m4r3/R3Probe2.test.tsx. Invariant 7 property test still passes. Acceptance: `pnpm --filter @kilo/desktop test && pnpm e2e --trace off`.
