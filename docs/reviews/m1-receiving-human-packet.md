# M1 Platform and receiving: human review packet

The automated review gave **APPROVE** in round 2 (`docs/reviews/m1-receiving-round-2.md`). Round 1 (`m1-receiving-round-1.md`) asked for changes: 7 MAJOR findings, all closed.

## What M1 delivers

- **Receiving.** Scanning reads GS1 and EAN codes and matches them to products (alias, then supplier GTIN, then Open Food Facts lookup, then search by name, then direct creation). A packaged parcel cannot be validated without a lot and a DLC or DDM. Lots, bin fills and stock events are recorded, and purchase prices keep 4 decimals.
- **Registre.** The traceability register traces a lot down to its sales and a product up to its lots, exports to CSV, and shows DLC alerts.
- **Users.** Sign-in uses a PIN. New PINs need 6 to 8 digits; existing 4-digit PINs keep working. There are three roles: cashier, receiver and manager.
- **Sync.** Sync works offline first. A register is paired with a one-time code. The server checks each register's hash chain, and each access token is limited to its own store and register.
- **Performance.** Measured on a year of synthetic data: a scan or added line takes 1 ms or less, and tracing a lot takes 1 ms.

## Acceptance

| Criterion | Result |
| --- | --- |
| 20-line delivery under 5 min | 6.6 to 9.7 s in e2e |
| Packaged parcel without a lot or DLC/DDM is blocked | e2e (b), 13 runs, no flake |
| Recall under 30 s | traceLot takes 1 ms on 93k events |
| Offline receiving, then sync | e2e (e): pending events reach 0 and each event reaches the server exactly once |

CI run 49537973239 on 10b482d passed every job, including the Windows, web, Android and iOS builds.

## Your decisions applied (2026-12-15)

- Purchase prices keep up to 4 decimals.
- Registers are provisioned with a pairing code.
- Search by name is part of M1.
- New PINs need at least 6 digits.

## Questions open for you

1. A register started "offline only" keeps its own store id, so it can never join an existing store's data on a server. Is that acceptable, or should a store be chosen at first run?
2. The server keeps events, codes and tokens in memory until the PostgreSQL adapter lands in M5, so a restart loses them. Please confirm that no pilot runs on it before then.
3. Invariant 3, for M3: a label job queued with a `pending` price snapshot should be either bound to the snapshot once it is validated, or blocked until one exists. Which one?

## Follow-ups (MINOR, carried)

- **R2-1:** a bin's current lot depends on the order events arrive. Fix in M2.
- **R2-2:** IndexedDB sign-in rebuild and user list are slow on 200k events. Fix in M2.
- **R2-3:** the pairing lockout is keyed by IP, and tokens cannot be revoked. Fix in M5.
- **R2-4:** if localStorage is lost, the register may adopt another register's identity. Fix in M2.
- **R2-5:** the server package manifest is claimed by two owners, and a test imports server code by relative path.
- **R2-6:** process items: STATUS.md, briefs for the fix tasks.
- **R2-7:** picking a product for a new supplier copies the other supplier's pack size and price without asking.
