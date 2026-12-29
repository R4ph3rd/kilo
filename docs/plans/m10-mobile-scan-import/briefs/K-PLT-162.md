# K-PLT-162 An updated device recovers the events it did not know, compressed pulls

- Owner: backend-builder, sonnet, wave 3, after K-PLT-154. Paths: `packages/db/`, `apps/server/`, `docs/modules/platform.md`.
- Why: an older client (0.1.1) rejects unknown events and moves its pull cursor past them. After its update it never fetches them again: catalogue, stock and corrections would be missing for good, with a « synchronisé » status.

## Deliver

1. The client stores a fingerprint of the event types and stock reasons it knows (or a schema number raised with them; choose the one that cannot be forgotten, with a test that fails when a type is added without it). When the stored value is absent or differs at start, the pull cursor restarts from zero once. Import is idempotent: no duplicate, own events untouched, nothing deleted.
2. An interrupted restart resumes and is not marked done before the end.
3. From this version on, a pulled event of an unknown type or an invalid payload is not lost silently: the cursor rule and a visible status (« mise à jour nécessaire ») let the device recover after its update. Selling is never blocked (invariant 2).
4. Test with a 0.1.1-like client (without the new types): pull, reject, update, restart, identical projection to a device that was up to date.
5. Pull responses compressed with `node:zlib` (no new dependency) when the client accepts gzip, above a small size, without blocking the event loop. Measure the phone's first download on the volume of K-PLT-154 (51 MB uncompressed).
6. K-PLT-161 edits `packages/db/src/kilo/import-*` in parallel: stay out of these files.

## Acceptance

Db tests, server tests with PostgreSQL, typecheck, lint.
