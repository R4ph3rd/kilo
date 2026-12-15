# @kilo/server

Fastify sync server: devices push hash-chained events, pull the store log after a cursor.

## Storage

| Env                           | Effect                                                                                                                   |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `KILO_DATABASE_URL`           | PostgreSQL connection string. Set: events, pairing codes and tokens are stored in PostgreSQL and migrations run at boot. |
| `KILO_MIGRATION_DATABASE_URL` | Optional. Connection used only for migrations (owner role). Defaults to `KILO_DATABASE_URL`.                             |
| _(none of the above)_         | In-memory repository, with a warning in the log. Everything is lost on restart. Dev and tests only.                      |

Other env: `PORT` (3000), `KILO_ADMIN_TOKEN` (enables `/admin/*`), `KILO_DEVICE_TOKENS` (static tokens, JSON),
`KILO_TRUST_PROXY` (`true`, a hop count such as `1`, or a comma-separated list of proxy addresses/CIDRs; default off).
Set it behind a reverse proxy, otherwise the pairing lockout keys on the proxy address. Leave it off when the
server is reachable directly: with it on, a client can forge `X-Forwarded-For`.

## PostgreSQL

- Migrations are plain SQL in `migrations/NNNN_name.sql`, applied in order, each in a transaction, and recorded
  with a checksum in `schema_migrations`. Forward-only: they only add. An applied file must never be edited.
  Concurrent boots are serialised with an advisory lock.
- `events` is append-only (invariants 1 and 10): a trigger raises on UPDATE, DELETE and TRUNCATE, and the code only
  issues INSERT and SELECT. Run the server with a role that has just that: create a role `kilo_app` before the
  first boot and the migrations grant it `SELECT, INSERT` on `events` (and `SELECT, INSERT, UPDATE` on the
  device tables, where codes are consumed and tokens revoked by stamping a column, never by deleting). Use another
  owner role through `KILO_MIGRATION_DATABASE_URL` so the app role cannot alter the schema.
- Uniqueness: `(store_id, event_id)` and `(store_id, device_id, seq)`. `server_seq` is a gapless per-store
  sequence assigned under a per-store advisory lock, so a pull cursor never skips a committed event.
- Pushes are serialised per device (in process, then an advisory lock across processes), so the chain checks and
  the append are atomic.

## Devices

- `POST /admin/pairing-codes` issues a single-use code; `POST /pair` exchanges it for a token (only hashes stored).
- `POST /admin/devices/:deviceId/revoke` (admin bearer, optional body `{ "storeId": "..." }`) revokes the device's
  issued tokens: they are refused from then on (401). Answers `{ "revoked": n }`, or 404 when no live token
  matches. Tokens from `KILO_DEVICE_TOKENS` are configuration and are not revocable through the API.

## Tests

`pnpm --filter @kilo/server test`. PostgreSQL tests need `KILO_TEST_DATABASE_URL` (see `docs/harness/CI.md`) and
are skipped with a warning when it is unset. Each repository is created in its own fresh schema.
