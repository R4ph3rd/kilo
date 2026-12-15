# Task brief: K-PLT-012 importRemote: own-event echoes, id reuse, genesis test

- Module: platform. Agent: backend-builder. Model: sonnet. Plan: m0-foundations, review round 2.
- Closes: round 2 F3, F7.

## Read first
CLAUDE.md, docs/reviews/m0-foundations-round-2.md (F3, F7), packages/db/src/event-store.ts, packages/db/src/event-store.test.ts.

## Owned paths
`packages/db/src/**`, `packages/core/src/events/**`.

## Requirements
- Re-importing the device's own events that are byte-identical to stored ones counts them as duplicates (`rejected: []`); a local-device event that is NOT identical stays rejected.
- A different event reusing a stored id (same id, different content/hash) is rejected with reason « id reused with different content », never counted as duplicate.
- A test for the genesis rule with a correctly re-hashed seq-1 event whose prevHash is non-genesis; prove the test fails when the genesis check is removed (mutate in a scratch copy, revert).
- Both Memory and IndexedDB stores.

## Acceptance
`pnpm --filter @kilo/db test`, `pnpm --filter @kilo/db typecheck`, `pnpm lint`, `pnpm exec prettier --check .` exit 0 (separately).

## Report
Commit `K-PLT-012: importRemote echo, id reuse, genesis test` (no push). Agent-report format.
