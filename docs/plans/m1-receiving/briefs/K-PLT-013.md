# Task brief: K-PLT-013 Store change notifications and browser-safe OFF client

- Module: platform. Agent: backend-builder. Model: sonnet. Plan: m1-receiving, wave 4.

## Read first
CLAUDE.md, packages/db/src/event-store.ts, packages/db/src/sync/engine.ts, packages/db/src/integrations/open-food-facts.ts, apps/desktop/src/app/services.tsx (how the UI polls today).

## Owned paths
`packages/db/src/**`.

## Requirements
- `EventStore.subscribe(listener: (change: {kind:'append'|'import'; count:number}) => void): () => void` on both implementations, fired after successful `append`, `appendMany` and `importRemote` (only when at least one event was imported). Listener errors never break writes. Tests.
- `createKilo` exposes `subscribe` passthrough (or document that the UI subscribes to the store).
- `SyncEngine` status already exists; ensure a pull that imports events triggers the store notification (covered by the above).
- OFF client: `userAgent` optional; when running in a browser context (`typeof window !== 'undefined' && !('__TAURI_INTERNALS__' in window)`), do not set a `User-Agent` header (forbidden in browser fetch); pass the identification as the `app_name`/`app_version` query parameters Open Food Facts accepts instead. Tests for both modes.

## Acceptance
`pnpm --filter @kilo/db test`, `... typecheck`, `pnpm lint`, prettier check exit 0 (separately).

## Report
Commit `K-PLT-013: store subscribe API, browser-safe OFF client` (no push). Agent-report format.
