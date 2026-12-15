# Module: platform (PLT)

Event log, local database, synchronization, hardware access and compliance foundations shared by all modules.

## Owners and paths

- backend-builder: `packages/db/`, `apps/server/`, `apps/desktop/src-tauri/`, shared types in `packages/core/`
- build-agent: monorepo configuration, CI, packaging

## Architecture

- Local-first: the register reads and writes SQLite (WAL) on the workstation. A cloud server (Fastify and PostgreSQL) handles backup, sync and remote back office.
- Every business write is a timestamped event, chained by hash. Stock, lots and prices are projections.
- Sync replays the event log in both directions. It is idempotent and tolerant to duplicates, delays and reordering.
- Printed prices are frozen snapshots.

## Hardware (behind interfaces, each with a simulator)

- Barcode scanner: HID keyboard mode, USB or Bluetooth
- Scale: approved scale over USB or serial. The software receives the stabilized weight and never alters it (invariant 4).
- Ticket printer ESC/POS, drawer
- Label printer through the system driver (native ZPL later)
- Standalone card terminal: no integration in the MVP

## Compliance foundations (flag FISCAL, ask the human)

- Inalterable, secured, archived and conserved sales data, with daily and monthly closures, to support certification (NF525 or the publisher's individual attestation).
- Corrections as new events, never edits.
- No data deletion path in the application.
- Retention durations are to be confirmed with the certification body. Until then nothing is deleted.

## Acceptance (module level)

- Simulated 4-hour network cut, then resync, with zero lost sale and zero duplicate event
- Event chain verification passes after a simulated day of sales and after sync
- Backup restored on a clean workstation in a test
- Migration tests on a populated database

## Escalation triggers

Anything FISCAL. A destructive migration. A hardware model decision. A new dependency.
