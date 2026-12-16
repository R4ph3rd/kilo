# Task brief: K-POS-024 M4 acceptance e2e (desktop e2e)

- Module: pos and platform. Agent: frontend-builder. Model: sonnet. Plan: docs/plans/m4-dynamic-compliance.md, wave 4. Branch: kilo/m4-dynamic-compliance.

## Read first
CLAUDE.md, the plan (K-POS-024 row and exit criteria), the existing e2e suite `apps/desktop/e2e/` (helpers such as `setStoreName`, the M2 and M3 acceptance specs), and the M4 screens: dynamic zone (K-POS-023), Réglages « Caisse dynamique » (K-POS-025), labels to replace and outdated label (K-PRC-016, K-PRC-018), Conformité and guided store setup (K-PLT-040), receipt fingerprint and « DUPLICATA n° k » (K-PLT-041/040).

## Owned paths
`apps/desktop/e2e/` only. If a scenario reveals an app bug, report it with the failing step; do not fix product code.

## Requirements
`apps/desktop/e2e/m4-acceptance.spec.ts` covering:
- (a) the dynamic zone fills from synthetic history with reason chips; an out-of-stock product never appears in it;
- (b) a delivery validated while a ticket is open changes nothing in the grid until the ticket closes, then the grid updates;
- (c) a simulated month with daily Z (seeded through the app's own commands or the test hooks the suite already uses), then month closure, chain audit with no blocking item, archive list or download (server stubbed per the fixed HTTP contract in the K-PLT-038 brief, or an offline notice); a receipt shows its signature fingerprint, and a reprint shows « DUPLICATA n° 1 »;
- (d) a store without a name cannot sell until the manager completes the guided setup (legal mentions pre-filled);
- (e) a price change queues label reprints in « Étiquettes à remplacer », and a scanned outdated label is charged at the current price with the warning;
- (f) lot recall lists the sales in under 30 s.

## Acceptance
`pnpm e2e --trace off` green, the whole suite (check no stale preview server first with `ps -eo args | grep "[v]ite.js preview"`; stop any server you start). `pnpm lint`, `pnpm exec prettier --check .`. Before committing, merge origin/kilo/m4-dynamic-compliance and check `git show --stat`. Do not push.

## Report
docs/harness/templates/agent-report.md, with the scenario-to-test mapping and any app bug found.
