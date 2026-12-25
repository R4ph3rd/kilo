# @kilo/server

Fastify sync server: devices push hash-chained events, pull the store log after a cursor.

## Storage

| Env                           | Effect                                                                                                                   |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `KILO_DATABASE_URL`           | PostgreSQL connection string. Set: events, pairing codes and tokens are stored in PostgreSQL and migrations run at boot. |
| `KILO_MIGRATION_DATABASE_URL` | Optional. Owner connection used for migrations, `backup` and `restore`. Defaults to `KILO_DATABASE_URL`.                  |
| _(none of the above)_         | In-memory repository, with a warning in the log. Everything is lost on restart. Dev and tests only.                      |

Other env: `PORT` (3000), `KILO_ADMIN_TOKEN` (enables `/admin/*`), `KILO_DEVICE_TOKENS` (static tokens, JSON),
`KILO_TRUST_PROXY` (`true`, a hop count such as `1`, or a comma-separated list of proxy addresses/CIDRs; default off).
Set it behind a reverse proxy, otherwise the pairing lockout keys on the proxy address. Leave it off when the
server is reachable directly: with it on, a client can forge `X-Forwarded-For`.

CORS: the app shells (`tauri://localhost`, `http(s)://tauri.localhost`, `capacitor://localhost`, `http(s)://localhost`, and
`http://localhost:<port>` / `http://127.0.0.1:<port>` for a locally served web build) may call the server from their
webview. Add other origins with `KILO_ALLOWED_ORIGINS` (comma-separated) or `allowedOrigins` in `kilo-server.json`; `*`
only when written explicitly. A disallowed origin gets no CORS headers, so the browser blocks it. Auth is by bearer token
in `Authorization` only, never by cookie, and the server never sends `Access-Control-Allow-Credentials`, so CORS does not
weaken it: a page from an allowed origin still needs a valid token.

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

## Guided installer and config file

Without `KILO_DATABASE_URL` and without `kilo-server.json` the server starts in **setup mode**: in-memory repository
(warning kept), plus a one-time setup token and the server address in the console (the installer is a screen of the Kilo app, « Installer le serveur du magasin »). `/setup/*` (see
`docs/modules/platform.md` and the contract in `packages/core/src/setup/`) creates the roles and database, runs the
migrations as the owner, checks `kilo_app` cannot UPDATE/DELETE `events`, writes the config file and switches to
PostgreSQL live (or reports `restartRequired` when the in-memory repository already holds data).

`kilo-server.json` (`KILO_CONFIG`, else next to the server package, mode 0600): `databaseUrl`,
`migrationDatabaseUrl`, `adminToken`, `storeId`, `port`. **Env wins**: `KILO_DATABASE_URL`, `KILO_MIGRATION_DATABASE_URL`,
`KILO_ADMIN_TOKEN`, `PORT` override the file. Note: PostgreSQL with `log_statement=ddl` logs the role passwords of
`CREATE ROLE`; keep that setting off during installation.

Installer integration test: needs a throwaway cluster superuser in `KILO_TEST_ADMIN_DATABASE_URL`
(skipped with a warning when unset). Locally, after `scripts/dev-postgres.sh`:
`sudo -u postgres psql -c "CREATE ROLE kilo_setup_admin SUPERUSER LOGIN PASSWORD 'kilo_setup_admin'"` and
`export KILO_TEST_ADMIN_DATABASE_URL=postgres://kilo_setup_admin:kilo_setup_admin@localhost:5432/postgres`.
The test creates suffixed roles and a database and drops them afterwards.

## Devices

- `POST /admin/pairing-codes` issues a single-use code; `POST /pair` exchanges it for a token (only hashes stored).
- `POST /admin/devices/:deviceId/revoke` (admin bearer, optional body `{ "storeId": "..." }`) revokes the device's
  issued tokens: they are refused from then on (401). Answers `{ "revoked": n }`, or 404 when no live token
  matches. Tokens from `KILO_DEVICE_TOKENS` are configuration and are not revocable through the API.

## Tests

`pnpm --filter @kilo/server test`. PostgreSQL tests need `KILO_TEST_DATABASE_URL` (see `docs/harness/CI.md`) and
are skipped with a warning when it is unset. Each repository is created in its own fresh schema.

## Boutique en ligne (M8)

Public, read-only routes for the click and collect store: `GET /v1/public/storefront`, `GET /v1/public/stores/:storeId/storefront`, `GET /v1/public/images/:id`; image upload `POST /v1/storefront/images` (manager device token). The built store is served at `/boutique/`. Environment: `KILO_STOREFRONT_ORIGINS` (comma-separated origins allowed to read the public routes, `*` for all; the server's own origin is always allowed), `KILO_STOREFRONT_STORE_ID` (store served by `/v1/public/storefront` when the server holds several), `KILO_STORE_DIR` (directory of the built store, default `store/` next to `dist/`). See `docs/modules/platform.md`.

## Images IA (K-PLT-140)

`KILO_SECRET_KEY` (at least 16 characters) encrypts the image provider API key at rest
(AES-256-GCM). Without it no key can be saved. Changing it makes the saved key unreadable: enter it
again. The key is not in the backup, so enter it again after a restore too.

`KILO_AI_FAKE_PROVIDER=1` (end to end tests only) replaces Gemini with a fake provider that makes
no network call. Its id is `fake`: save the settings with `provider: "fake"`. A key (any value)
and `KILO_SECRET_KEY` are still needed. The server refuses to start with it when
`NODE_ENV=production`.

Manager device token only, under `/v1/stores/:storeId/ai-images`:

| Route | Body | Answer |
| --- | --- | --- |
| `GET ''` | | `AiImagesStatus` |
| `PUT /settings` | `{ enabled, provider, model, dailyCap }` | the settings |
| `PUT /key`, `DELETE /key` | `{ apiKey }`, none | `{ keySaved }` |
| `POST /key/test` | | `{ ok, error? }` |
| `POST /generate` | `{ target, id }` or `{ all: "missing" }` | 202 `{ queued, skippedForCap }` |

Refusals are `{ error }` with 409, 404 (`not_found`), 429 (`daily_cap_reached`) or 503
(`secret_unset`). The queue is in memory: a restart drops waiting jobs.
