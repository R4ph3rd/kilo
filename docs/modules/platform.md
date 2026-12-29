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

## Fiscal chain (M4, NF525-oriented; FISCAL)

Built to the publicly known NF525 requirements. Certification itself is done by the certification body after an audit.

- **Device key.** Each register holds a non-extractable ECDSA P-256 key (WebCrypto, kept in the IndexedDB database `kilo-keys`). Its public key is registered by a `device.key_registered` event in the device chain. A lost key cannot be recovered: a new key is created and registered, and old signatures stay valid for the old key. Without a key the till is closed (review decision D-F5).
- **Signatures.** Signing input is `canonical text + "\n" + previous signature` (`packages/core/src/devices/signer.ts`, `fiscal/canonical.ts`). Tickets and refunds form one signature chain per device (`prevSignature`, first is empty). Closures (Z, month, year) form their own chain and sign `headHash`, the hash of the event just before them. Every ticket, refund and closure must be signed; an unsigned one is blocking in the audit (D-F4).
- **Grand totals.** Every ticket and refund carries the perpetual net grand total of its device (`grandTotalMicros`). Every Z, month and year closure carries the perpetual grand totals; an empty month carries them forward, they never reset.
- **Closures.** Z per business day (Europe/Paris), allowed at any hour. `closeMonth` needs a Z for every day with activity and refuses a period not yet over (`period_not_ended`), an already closed one, and a late Z after the month closure. `closeYear` (calendar year) needs the 12 months closed, empty ones included. Manager action `period.close`.
- **Receipts.** Signature fingerprint (first 8 hex characters, upper case, of SHA-256 of the signature) and software version. `TicketDocument` carries `fiscal`, `duplicate` and `legalMentions`; `renderTicketText` prints them. A reprint writes `ticket.duplicated` and prints « DUPLICATA n° k »; it reproduces the store header and mentions in force at the sale (`saleSettings`).
- **Technical events journal (JET).** `tech.event` with `TECH_EVENT_KINDS`: sign-in and sign-out, failed PIN (never the PIN), closures, archives, exports, settings changes, software version changes (`recordStart`), errors (`reportError`), audits and `register.replaced` (`recordRegisterReplaced(replacedDeviceId, reason?)`: payload `replacedDeviceId` and optional `reason`; role-free so usable before sign-in; refuses an empty id and the device's own id; idempotent per replaced id, a second call writes nothing; not a blocking audit item). Chained like every event, never deleted. Query `techJournal`.
- **Chain audit.** `auditEvents` in `packages/core/src/fiscal/audit.ts`, used by `kilo.auditChain()` (manager, action `chain.audit`), by the server (`GET /admin/stores/:storeId/audit`, `GET /v1/stores/:storeId/audit`) and by `verify-archive`. Checks: hash chain, sequence, ticket numbering, ticket and closure signature chains, Z totals, month and year totals, grand totals, signatures, JET, traced corrections, forbidden event types. Each item is blocking or a warning.
- **Archives.** The server builds a signed archive (`kilo-archive/1`: canonical JSON lines, manifest first) per register and month at month closure (D-F3): the closing register's chain from seq 1 to its closure. Stored append-only in PostgreSQL (`device_month_archives`), and any missing archive is built at the next accepted push. Routes: `GET /v1/stores/:storeId/archives` (list with `deviceId`), `GET /v1/stores/:storeId/archives/:month/:deviceId` (download, also `?deviceId=`), admin equivalents. The server key is ECDSA P-256; its public key is served at `GET /v1/server-key`. `pnpm --filter @kilo/server verify-archive <file> --key <server-key.json>` verifies offline: exit 0 valid and trusted, 3 valid but origin not checked (no key given), 1 invalid, 2 usage.
- **Store setup.** The store name is required before any sale (`store_not_configured`); default legal mentions are proposed and editable (guided form in Réglages).
- **Software version.** The root `package.json` version, injected at build time, is printed on receipts and recorded in the JET.

Open fiscal questions are listed in each milestone's human packet.

## Server installation (K-PLT-055)

The server never blocks at startup. With no `KILO_DATABASE_URL` and no `kilo-server.json` it starts in setup mode
(in-memory repository, warning, one-time setup token and the server address printed in the console, pointing to « Installer le serveur du magasin » in the Kilo app, not to a web page). The installer UI
(K-PLT-058) drives `/setup/*`; the typed contract is `packages/core/src/setup/` (`SetupStatus`, `SetupPlan`,
`SetupApplyResult`, i18n keys in `SETUP_MESSAGE_KEYS`).

- `GET /setup/status` (no token), then with the token (`Authorization: Bearer` or `X-Kilo-Setup-Token`):
  `POST /setup/precheck`, `/setup/plan`, `/setup/apply`. 401 without token, 403 once configured, 429 after 5 wrong tokens.
- Recommended plan: database `kilo`, owner role `kilo_owner` (schema, migrations), app role `kilo_app` (only the
  grants of the migrations, append-only on `events`), generated passwords. Custom plan: own URLs, one account allowed (warn).
- Apply is idempotent and never drops or deletes. It verifies the app role cannot UPDATE, DELETE or TRUNCATE `events`,
  writes `kilo-server.json` (mode 0600, `KILO_CONFIG` or next to the server, never the administrator password), and
  switches the running server to PostgreSQL when the in-memory repository holds nothing, else `restartRequired`.
- Env wins over the config file. Admin token and first pairing code are returned once.
- Placeholder M5-2 (post-MVP checklist): config unencrypted, owner-only permissions; passwords shown once.

## Acceptance (module level)

- Simulated 4-hour network cut, then resync, with zero lost sale and zero duplicate event
- Event chain verification passes after a simulated day of sales and after sync
- Backup restored on a clean workstation in a test
- Migration tests on a populated database

## Escalation triggers

Anything FISCAL. A destructive migration. A hardware model decision. A new dependency.

## Backup and restore (K-PLT-056)

Server side, no external tool (`apps/server/src/backup*.ts`, `restore.ts`).

- `pnpm --filter @kilo/server backup <file>` reads the same configuration as the server (env, then `kilo-server.json` / `KILO_CONFIG`) and connects with the owner URL (`KILO_MIGRATION_DATABASE_URL` or the config's `migrationDatabaseUrl`), else `KILO_DATABASE_URL`; `kilo_app` keeps its append-only grants (no read on `schema_migrations`). One REPEATABLE READ read-only transaction exports every Kilo table (`events`, `pairing_codes`, `device_tokens`, `server_keys`, `month_archives`, `device_month_archives`) plus the `schema_migrations` names and checksums. File: a manifest line (format, version, creation time, migrations, per-table counts, `contentSha256`) then one canonical JSON line per row. The file is created with mode 0600 and never overwritten. Exit codes: 0 ok, 1 failure, 2 usage.
- `pnpm --filter @kilo/server restore [--without-app-role] [--app-role <name>] <file>` reads the same configuration and owner URL as `backup`. It verifies format, checksum, row counts and that every migration of the backup is known here with the same checksum (a newer backup is refused), refuses a database that already holds Kilo data (no overwrite, no deletion), runs migrations, inserts everything in one transaction preserving `server_seq` and ids, then runs the chain audit per store. Exit codes: 0 ok, 1 invalid backup or audit failed, 2 usage, 3 database error, 4 target not empty (nothing written), 5 application role missing (nothing written; prints the installer hint and the SQL to run first; `--without-app-role` skips the grants on purpose). The application role is `--app-role <name>`, else the user of the configured `databaseUrl` when it differs from the owner user, else `kilo_app`; for a name other than `kilo_app` the migration grants are replayed for it (same statements as the installer), so the server runs as that role after the restore (K-PLT-068). When the configured application user is not a plain identifier and no `--app-role` is given, restore exits 2 naming `--app-role`, before writing anything, instead of falling back to `kilo_app` (K-PLT-073). `roleRefusals` (guided installer, recommended mode) fails closed: if the role inspection errors, `/setup/plan` and `/setup/apply` answer 400 `role refused (role inspection failed: <error>)`.
- Repartir de zéro (K-PLT-123, provisional): `POST /setup/archive-existing` (same guard as the other setup endpoints: token, 401/403/429; role safety as for plan/apply; 409 while an install runs) body `{adminUrl, database?, ownerRole?, appRole?}`. Never drops anything (invariant 10): connections to the existing database are closed, then database and the two roles are renamed `<name>_archive_<YYYYMMDD_HHMM>` (UTC, name cut to 63 bytes, `_<n>` on collision), roles also `NOLOGIN`, an existing config file becomes `<config>.archive-<YYYYMMDD_HHMM>`. Answers `SetupArchiveResult` (`stamp`, `database`, `roles`, `config`). The installer shows « Repartir de zéro » on the checks step only when the precheck found an existing database or account, behind a confirmation `Dialog`, then re-runs the checks; reusing is still the default. Restoring is a manual rename by support. True deletion would need invariant 10 amended.
- Installer role safety (K-PLT-068): in recommended mode, `/setup/precheck` marks a role name `fail` (keys `setup.check.ownerRoleExists.fail`, `setup.check.appRoleExists.fail`) and `/setup/plan` and `/setup/apply` answer 400 when it is the connecting administrator, a superuser, has CREATEROLE or owns another database. An ordinary existing role is accepted with `warn`; the message says its password is replaced by a new key. `verifyAppendOnly` is tested for failure (extra UPDATE grant) and for unexpected errors, which are never swallowed.
- Device tokens are kept: registers already paired keep syncing against the restored server.
- Blank workstation: it pairs on the restored server and pulls the whole store (existing sync). Per M5-1 (placeholder), it is a new register with its own key and chain; the lost register's chain ends where the server copy ends.
- FISCAL: the backup contains the server archive-signing private key and is restored as is, so archive signatures stay verifiable. Treat the file like the database. Encryption, off-site copy and retention are the operator's responsibility (M5-3, placeholder; runbook).
- Tests: `backup.test.ts` (format, corruption, exit codes), `backup.integration.test.ts` (memory and PostgreSQL: two registers, sales, closures, archive; restore; audit; identical pull; a fresh register's projections equal the source).

- Sync status: `SyncStatus.received` (remote events imported in the last cycle, duplicates and rejects excluded) and `receivedTotal` (since engine start), for the restore progress display.

## CORS (K-PLT-066)

`apps/server/src/cors.ts`: an `onRequest` hook, no dependency. Preflight `OPTIONS` answers 204 on every route; the origin is echoed (never `*`, no credentials header) for the app shells (Tauri, Capacitor, local web on any port) plus `KILO_ALLOWED_ORIGINS` / `allowedOrigins` in `kilo-server.json`. A disallowed origin gets no CORS headers. `Retry-After` and `Content-Disposition` are exposed. Auth stays bearer-only, so CORS does not weaken it.

## Packaged server (K-PLT-072)

`pnpm --filter @kilo/server package` (`apps/server/scripts/package.mjs`, `--out <dir>` to choose the destination, default `apps/server/release/`, to be git-ignored) builds `kilo-server-<version>/`: `dist/`, `migrations/`, `package.json` (name `kilo-server`, root version), a flat `node_modules` from `pnpm deploy --legacy --prod --config.node-linker=hoisted` (real files, no symlinks, includes `@kilo/core` dist; about 17 MB), `README.txt` (French), `start.sh`, `start.cmd`. Runs on Node 22 alone. `version.ts` reads `../package.json` when its name is `kilo-server`, else the repository root (name `kilo`), so the installed version is right outside the repo. `kilo-server.json` is written next to the package unless `KILO_CONFIG` is set. Test: `src/package.test.ts` (about 10 s here, skipped if pnpm is missing): packages into a temp dir, boots `node dist/main.js`, checks `/health`, `/setup/status` version and `verify-archive` exit 2.

Hygiene (K-PLT-079): the output `package.json` does not declare `@kilo/core` (it is bundled in `node_modules`, so npm never resolves it from a registry). The packager refuses, with exit 1 and a message, before any build or deletion, when the target folder holds `kilo-server.json` or any `*.jsonl` (the store's only copy of the secrets, or a backup); nothing is deleted. The README commands match the CLI usage (`verify-archive <archive.jsonl>`, `pair --store` with `KILO_ADMIN_TOKEN`, `backup`, `restore`). `start.cmd` pauses when Node is missing or the server exits non-zero.

`restore --without-app-role` skips the non-plain application-user check (no grants are given, so the role name is not needed; K-PLT-079).

## LAN http policy (K-PLT-083, provisional, checklist M6-6)

- Pairing and sync accept `https://` anywhere and plain `http://` only to the store LAN: `localhost`, 127/8, `::1`, 10/8, 172.16/12, 192.168/16, 169.254/16, IPv6 fc00::/7 and fe80::/10, `.local` names and dotless names. Public IPs and public domain names over http stay refused. `isLanHost(hostname)` (`packages/core/src/network/lan-host.ts`, `@kilo/core`, re-exported by `@kilo/db`) is the pure helper the app can use to show a hint.
- 100.64/10 (carrier-grade NAT, also used by Tailscale) is refused over http: it is shared across ISP customers, so it is not a private network. Use https there.
- The bearer token travels in clear on the LAN: accepted risk until TLS on the store server is decided.
- Setup banner (K-PLT-091): prints `http://localhost:<port>` first (this computer), then only the addresses for which `isLanHost` is true, each as `http://<address>:<port>` on its own line, private ranges first (192.168, 10, 172.16/12, others, link-local), and a line telling other tills to use the store-network address. Any other non-internal address (CGNAT / Tailscale 100.64/10, public) is listed apart as `<address> (https requis)` under a line saying plain http is refused, never as a usable http URL. No LAN line when no address is a LAN host. `isLanHost` now lives in `@kilo/core` (`packages/core/src/network/lan-host.ts`, pure); `@kilo/db` re-exports it.

### Launcher mode (K-PLT-100)

`node dist/main.js --launcher` (or `KILO_LAUNCHER=1`) behaves as usual and also prints, on stdout, one JSON object per line prefixed by `KILO_LAUNCHER ` (`apps/server/src/launcher.ts`), for the desktop launcher (K-PLT-101):

- `{"type":"status","version","state":"setup"|"running","port","localUrl","lanUrls":[…],"otherAddresses":[…],"setupToken":string|null,"configPath"}` at start, and again when the state changes (guided install done: `running`, `setupToken` null; `SetupController.markConfigured()` fires `onStateChange`). `lanUrls` are `http://<ip>:<port>` for store-LAN addresses (`isLanHost`), `otherAddresses` the remaining IPv4 addresses (https required). Identical consecutive lines are not repeated.
- `{"type":"error","message","code"}` on a fatal start error (`EADDRINUSE`, unreadable config…), then exit code 1.

- Stop channel (K-PLT-110, R2-F1): the launcher asks for a graceful stop by writing a `stop` line on the server's stdin (no signal, same on Windows and macOS). The server then closes Fastify and the database pool and exits 0. End of stdin (launcher gone) also stops it, but only when the channel is enabled: the launcher sets `KILO_LAUNCHER_STDIN=1` when it spawns the server with a piped stdin (K-PLT-113: Rust launcher and `scripts/smoke-launcher.mjs`; platform independent, since fstat does not reliably report a FIFO or socket for a Windows pipe), or stdin is detected as a FIFO or socket pair open at start (`isControlPipe`). The server reads stdin through the stream API (`setEncoding`, readline). With `/dev/null`, a TTY, a file or a closed stdin (service manager, container) and no `KILO_LAUNCHER_STDIN=1`, EOF is ignored and the server keeps running; one line `launcher: stdin is not a pipe, no stdin stop channel` is logged at start. Before a stdin-triggered exit one plain log line (no `KILO_LAUNCHER ` prefix, the status protocol and its states are unchanged) gives the reason: `launcher: stop requested on stdin, stopping` or `launcher: stdin closed, stopping`. The launcher waits a grace period (5 s) after `stop` and kills the process if it has not exited.

Startup error diagnosis and reinstall (K-PLT-124): the `error` payload `code` comes from `errorCode` (`launcher.ts`): Node errno, PostgreSQL SQLSTATE, or the first code of an AggregateError or `cause`. The launcher (`model.ts` `describeError`) decides on the code first (message only as fallback when there is no code): `ECONNREFUSED`, `ENOTFOUND`, `ETIMEDOUT`, `EHOSTUNREACH`, `ECONNRESET`, `57P03` give « PostgreSQL est introuvable » (`postgres: true`); `3D000` gives « La base de données Kilo est introuvable » and `28P01`/`28000` « PostgreSQL refuse le compte Kilo », both with a « Réinstaller » action; anything else is generic with the code shown. The server exits once on a startup error (no crash loop). `--reset-config` (launcher `start_server` argument `resetConfig`) makes the server archive its config file by renaming it to `<config>.archive-<YYYYMMDD_HHMM>` (`archiveConfig` in `config.ts`, `-2`, `-3` if the name is taken, never deleted) before starting, so it comes up in setup mode with a setup code.

`scripts/smoke-launcher.mjs` prints the child's last 20 non-status stdout lines and stderr on failure (never the status line, which holds the setup token).

In launcher mode the human banner and the token are not printed in plain text. Config location: `KILO_CONFIG` if set. Tests: `launcher.test.ts` (pure, state change) and `package.test.ts` (packaged server with `--launcher`, busy port).

## Mobile setup QR (K-PLT-094, provisional, checklist M7-1)

- Device tokens and pairing codes carry a `role` (`manager`, `register`, `mobile`; migration 0006, legacy rows are `manager`). Admin `POST /admin/pairing-codes` accepts an optional `role` (default `manager`).
- `POST /v1/stores/:storeId/mobile-pairing-codes` (device bearer token, role `manager` only; static `KILO_DEVICE_TOKENS` entries, register and mobile devices get 403) returns `{ code, storeId, role: 'mobile', expiresAt }`. Single use, lifetime 5 minutes (`mobilePairingTtlMs`), device id `mobile-<uuid>`. The mobile app exchanges it on `POST /pair` and gets a `mobile` token.
- `@kilo/core` `encodeSetupPayload` / `parseSetupPayload`: `kilo-setup:1?url=<server url>&code=<code>&store=<store id>`, URL under the pairing rule (https, or http on the LAN, no credentials). No long-lived token inside.
- K-PLT-105: `POST /pair` body `{ code, deviceId? }`, answer `{ storeId, deviceId, token, role }`. For a `mobile` code, `deviceId` (a `mobile-…` id, e.g. kept by the phone after « Se déconnecter ») is reused when that device has an active (non-revoked) mobile token in the same store: the answer carries the same `deviceId`, all its previous tokens are revoked. Otherwise (unknown, other store, manager/register id, malformed) it is ignored and a fresh `mobile-<uuid>` is issued. `pairDevice(url, code, fetch?, previousDeviceId?)` in `@kilo/db` returns `role` (`manager` when a legacy server omits it).
- Backups made before 0006 restore with role `manager`.

## Boutique en ligne (K-PLT-116, M8)

Domain of the click and collect storefront. Append-only, hash-chained events like any business event (invariants 1 and 10: edits and removals are new events, nothing is deleted).

- Events (`@kilo/core`, `events/types.ts`): `storefront.product_set` `{ settings }` (full online settings of one product: `published`, `description` at most 500 characters, `imageId`, `featured`, `sortRank`; latest write per product wins), `storefront.banner_set` `{ banner }` (id, title, text, imageId, `link` none|category|product|offer, `startsAt`/`endsAt` UTC, `active`, `order`, `removed`), `storefront.offer_set` `{ offer }` (D7: `basket` with items and `priceTtcMicros`, or `percent` with `productIds` and `percentBps` in [1, 9000]; `removed`), `storefront.pickup_set` `{ pickup }` (store name, address, phone, hours text, pickup instructions: business info, no personal data). Last write wins by (event time, event id), so replay order does not matter.
- Pure projection (`packages/core/src/storefront/`): `StorefrontSource` (JSON-safe reducer state), `reduceStorefrontSource(source, event)`, `storefrontSourceFrom(events)`, `buildStorefront(source, now)` returning `Storefront`. The server folds events with core only. Availability is `out` at stock <= 0, `low` at or under the low-stock threshold (product field, else `lowStock:<id>` setting), never the quantity (D5). Only published products with a validated price appear. The price is the unit price (per kg or per piece) of the snapshot in force at `now`. The promo price of an active percent offer is the price minus the percentage, rounded UP to the store step (display price only: the till does not apply offers yet, D7); the lowest promo wins. A basket offer is listed only when all its products are published and priced. Banners show when not removed, active and `startsAt <= now < endsAt`; offers when `validFrom <= now < validTo`.
- Golden vector: `packages/core/src/storefront/vectors.json` (events and expected storefront, includes an expiring offer, a removed banner and offer, an unpublished product, low and out availability, out-of-order and future prices). It lives in core, not `analytics/fixtures/`, because that directory belongs to the analysis agent.
- Commands (`@kilo/db`, manager only, `settings`): `saveProductOnline`, `saveBanner`, `retireBanner`, `saveOffer`, `retireOffer`, `savePickupInfo`. Queries: `storefrontProducts`, `storefrontBanners`, `storefrontOffers` (`includeRemoved` option), `storefrontPickup`, `storefront(at?)`. `storefrontSourceOf(state)` gives the source of a projection.

### API publique et boutique statique (K-PLT-117, M8)

Server side of the storefront. Code: `apps/server/src/storefront.ts` (routes, projection cache, images), `static-store.ts` (`/boutique/`), `image-meta.ts` (magic bytes), migration `0007_storefront_images.sql`.

- `GET /v1/public/storefront` and `GET /v1/public/stores/:storeId/storefront`: no token. Body is exactly the `Storefront` type of `@kilo/core` (D5: nothing else is added, a test walks every key against an allowlist). `Cache-Control: public, max-age=30`, strong `ETag`, `304` on `If-None-Match` (list, `*` and `W/` accepted). `generatedAt` is the instant this exact content was first produced (not the request time), so an unchanged storefront keeps the same bytes and ETag. The default route serves `KILO_STOREFRONT_STORE_ID` (or the `storefrontStoreId` option), else the only store that holds events; `404 store_not_found` when none, `409 store_required` when several and none configured. `400 invalid_store` for a malformed id.
- Projection: one `StorefrontSource` per store in memory, seeded from the repository on the first request and then folded by `serverSeq` cursor (each event applied once, so the stock sum is exact; no de-duplication by id is needed). A push accepted by this process marks the store dirty (visible at once); events written by another process or after a repository switch are seen within 1 s (head check).
- CORS of `/v1/public/*` only: the server's own origin (Origin host equals Host), plus `KILO_STOREFRONT_ORIGINS` (comma-separated, `*` allowed, public read-only data without credentials). `GET, HEAD, OPTIONS`, `ETag` exposed. The device CORS of `cors.ts` is unchanged (it still answers its own origins, including `http://localhost:<any port>`, on every route, which is what the store dev server relies on); no other route is opened.
- Images (D6): `POST /v1/storefront/images`, `Authorization: Bearer <device token>`, role `manager` or `mobile` (provisional decision U-2: the phone uploads product photos; register and static `KILO_DEVICE_TOKENS` get 403, no token 401; checked before the body is read). Body: raw bytes, `Content-Type` `image/jpeg|png|webp`, at most 2 MB (`413 image_too_large`), magic bytes must match the declared type (`415 unsupported_media_type`, also for other types), empty body 400, at most 30 uploads per device per minute (`429`, `Retry-After`). Answers `{ "imageId": "<uuid>" }`, 201 when stored, 200 when the same bytes (SHA-256) already exist. Width and height are read from the header when possible. Table `storefront_images` is append-only (trigger, `SELECT, INSERT` grants): a replaced image is simply no longer referenced. It is part of the backup (`bytes` as base64) and the restore; older backups without the table restore as before.
- `GET /v1/public/images/:id`: no token, `Content-Type` of the stored type, `Cache-Control: public, max-age=31536000, immutable`, `ETag` (SHA-256), `X-Content-Type-Options: nosniff`, `Cross-Origin-Resource-Policy: cross-origin`, 404 for an unknown or malformed id.
- Static store (D4): `GET /boutique/` serves a built store directory, first existing of `KILO_STORE_DIR`, `store/` next to the packaged `dist/`, `apps/store/dist` (dev). SPA fallback to `index.html` for paths without an extension, `404` for a missing file with an extension, no traversal. `index.html` and `config.json` are `no-cache`, `assets/*` immutable, other files one hour, weak ETags. `/boutique/config.json` is the build's own file when it ships one, else `{ "apiBaseUrl": "" }` (same origin). Without a store directory every `/boutique` path answers 404 with « La boutique en ligne n'est pas installée sur ce serveur (dossier « store » absent). ». The console banner (setup mode and normal start, not launcher mode) lists `http://<LAN address>:<port>/boutique/` when a store is installed. `pnpm --filter @kilo/server package` copies `apps/store/dist` to `store/` when it has been built.
- Limits: 2 MB per image, 30 uploads per device per minute, public routes are cacheable and read-only; put a reverse proxy rate limit in front when the server is exposed beyond the store network (phase 2).
- Trial data (bins): a dataset without `containers` (the greengrocer) gets 8 derived bins (`BAC-001`..`BAC-008`, tare 400 g) on its first kg products, each filled once with 5000 g from that product's first delivered lot, so the « Bacs de vrac » sections are not empty. Every product has a validated price after loading and price proposals stay open. Test: `pilot-seed.test.ts` (K-POS-034).
- Trial data: `loadPilotDataset` reads the optional `storefront` section of `analytics/fixtures/pilot_*.json` (K-ANA-010) and writes it through the manager commands: published flag, description, featured and sort rank per product, offers (percent offers on a category list the products of that category), banners linked to categories or offers, pickup info with `hours` rendered from the opening hours (« Lun 14h-19h, Mar-Sam 9h30-19h30, Dim fermé »). Periods are day offsets from the base day in Europe/Paris, the end offset being inclusive (the period ends at the start of the next Paris day). No images are seeded: the store shows the category illustrations.

### Photo produit depuis le mobile (K-PLT-129)

- Event `product.photo_set` `{ productId, imageId }` (append-only, validated like any event, accepted from any paired device on `POST /v1/stores/:id/events`). Command `kilo.setProductPhoto({ productId, imageId })` (`SetProductPhotoInput`), action `product.photo` granted to `manager` and `receiver`. It changes no storefront setting: the online flag is untouched and nothing is published.
- Projection: `StorefrontSource.photos` (latest per product). `effectiveImageId(source, productId)` returns the latest of the settings image and the photo (by event time then id). `buildStorefront`, `queries.storefrontProducts()` (`settings.imageId`) and `queries.productPhoto(id)` use it.

## Application mobile : scanner et photos (K-PLT-128)

The phone app is not a copy of Kilo. Code: `apps/desktop/src/features/mobile/`.

- Shown when `isMobileApp()` (Capacitor shell) or the paired identity is a mobile device (`MobileGate`, rendered by `App` before `AuthGate`). Never the desktop shell, SideNav, installer wizard, till or Gestion.
- Not paired: one pairing screen (`MobileScan`: scan the setup QR of Réglages › Appareil mobile, or type the text). Paired: the mobile session starts by itself (device token) and two DS `Tabs`: « Réception » and « Photos produits », plus « Se déconnecter » (drops the device token, keeps the device id).
- Réception: the existing receiving flow (`ReceivingScreen`, invariant 9 unchanged) fed by `CameraScanner` (BarcodeDetector formats QR, EAN, Code 128, DataMatrix; manual entry fallback). Camera codes reach the open delivery through `features/receiving/cameraScanBus.ts`, handled exactly like a HID scanner burst; with no open delivery the app says so.
- Photos produits: search or scan (camera or HID) a product by GTIN or supplier alias, choose a photo (`FileField`, image accept; the phone offers its camera), `resizeImage` (1200 px, JPEG), preview, `uploadImage` with the mobile token, then `kilo.setProductPhoto`. The resized photo and its image id stay in memory until saved: offline or a refusal show a message and « Réessayer », nothing is lost, an upload is never repeated after a failed save.
- Provisional: the order QR code has no defined payload yet; any scanned code goes through the same `kilo.scan` as at the till. DS gap: `FileField` has no `capture` attribute (component request to design-system-agent).

## Boutique en ligne, site (K-PLT-119, M8)

- App `apps/store` (`@kilo/store`): Vite React TS, `base: './'`, hash routes (`#/`, `#/categorie/<id|all>`, `#/recherche?q=`, `#/produit/<id>`, `#/offre/<id>`, `#/panier`). Scripts `dev`, `build`, `preview` (port 4310), `test`, `typecheck`, `e2e`.
- Data: `config.json` next to `index.html` (`{ "apiBaseUrl": "", "demo"?: true }`, empty = same origin), then `GET {apiBaseUrl}/v1/public/storefront`. Images at `/v1/public/images/:id`. Missing config or unreachable server: French error banner with retry; `404 store_not_found`: « La boutique n’est pas encore configurée » (info banner). The fetch sends `If-None-Match` when it refreshes (tab visible again after 60 s) and keeps the page on failure. Demo: `?demo=1` or `"demo": true` loads the built-in fixture `src/lib/demo.ts`.
- Cart: `localStorage` key `kilo.store.cart.v1`, lines keyed by product or offer id with quantity or weight in grams and the name, never a price; prices and availability are re-read from the latest storefront, lines gone or out of stock are flagged and left out of the total. No personal data.
- Phase 2 placeholder (D2): « Commander » and « Se connecter » open a notice marked « Décision provisoire »; nothing is sent to the server.
- Strings in `src/i18n/fr.ts`. Category illustration slugs map to design-system ids in `src/lib/illustration.ts` (table plus keyword fallback, `autre` by default).

## Boutique en ligne, gestion au comptoir (K-PLT-118, M8)

Desktop editor of what the store site shows. Code: `apps/desktop/src/features/storefront/`. Entry: Gestion, segment « Boutique en ligne » (`#/management/storefront`), manager only (same permission as Gestion and Réglages: `settings`). Five parts in `StorefrontScreen`: Produits, Bannières, Offres, Retrait (segmented control) and Aperçu (button).

- All edits go through the db commands (`saveProductOnline`, `saveBanner`, `retireBanner`, `saveOffer`, `retireOffer`, `savePickupInfo`) and work offline: events sync later. A success is an `ActionFeedback` under the control that triggered it; blocking errors are banners. Nothing is deleted: « Retirer » a banner or an offer appends a `removed` event (confirmation dialog), « Retirer la photo » only clears `imageId`.
- Produits: search, rayon filter, « Publiés seulement », publish switch per row (immediate), « Publier tout le rayon », and a per-product form (featured, sort rank, description with counter, limit 500, photo). The online price, promo and availability are read from `storefront()` (read-only).
- Photos (`imageUpload.ts`): the file is decoded and redrawn in a canvas (longest side 1200 px, JPEG quality 0.85, background from the `--surface` token), then `POST {server}/v1/storefront/images` with the device token (same URL and token as the sync, `serverBase` in `serverLinks.ts`). Failures are results, not exceptions: unpaired, offline (network error or 5xx), 401 and 403 (not a manager device), 413, 415, 429. Preview from `{server}/v1/public/images/:id` through `ProductImage` with the category illustration as fallback. Only the upload needs the network.
- Bannières: list with a « retirées » filter, form (title 80, text 300, link none/rayon/produit/offre with pickers, start and end as Paris date and time stored as UTC by `time.ts`, active, order, photo).
- Offres: basket (items in grams for kg products or pieces stored as milli-units, TTC price, regular price computed like the public projection, saving in whole percent rounded down) or percent (products or a whole rayon, 0,01 to 90 %). `Provisional` hint `m8d7`: displayed online only, the till does not apply offers (D7). Margin warning (`margin.ts`, integer maths, never blocking): a percent promo (price minus the percentage, rounded up to the step, as the storefront shows it) or a basket price below the product target margin (basket: HT weighted by regular price).
- Retrait: store name, address, phone, hours, instructions; prefilled from `store.name` and `store.address` when nothing was saved.
- Aperçu: `{server}/boutique/`, « Copier le lien », « Ouvrir » (`window.open`, new tab on web), explanation of the store network (D4) and of the next version, `Provisional` hint `m8d2` (D2).
- Strings: `storefront.*` and `management.section*` in `i18n/fr.ts`. Tests: `features/storefront/*.test.ts(x)` and `e2e/storefront.spec.ts` (real server: publish, edit, photo, banner, basket, pickup, then `GET /v1/public/storefront` and the public image).

### Landing de la boutique (K-PLT-122, M8)

`apps/store/src/screens/Home.tsx`: `BrandHero` (h1 of the page, CTA scrolls to the offers), `TickerBand`, banners, offers, favourites, rayons (`CategoryTile` with the photo of a product of the aisle), `SectionIntro` and two `StoryBlock`s. Stats are computed from the storefront (count of products sold by the kilo, count of products), nothing invented. No kicker promises online ordering (D2). Demo photos: `apps/store/src/lib/demoPhotos.ts` (the 7 DS placeholders, imageIds `demo:<key>`), the one file to change when the K-ANA-011 manifest lands.

### Registre: tri, groupes, onglets stables (K-PLT-126)

`features/register/RegisterScreen.tsx`: every column is sortable (DS DataTable `sortable`, `sort`, `onSortChange`; click 1 ascending, 2 descending, 3 back to the arrival order). `sortRegisterRows` sorts on underlying values (ISO dates, grams or milli-units, raw text with the fr collator, empty values last); `registerGroupKey` separates groups by day for date and DLC columns (default included), by value for product, supplier and origin, none otherwise. Switching the Registre tabs moves nothing (scrollbar-gutter in the DS shell); `e2e/register-tabs.spec.ts` compares the bounding boxes of the TopBar, the « Magasin d'essai » badge and the tab control across tabs. No DataTable call site in the screens listed by the brief uses `fit` any more (compact is the default).

## Embedded database and local setup (K-PLT-156)

Code: `apps/server/src/embedded.ts`, `local-setup.ts`; contract `packages/core/src/setup/auto.ts`.

- Mode: `--embedded-db` or `KILO_EMBEDDED_DB=1`. Needs `KILO_DATA_DIR` and `KILO_EMBEDDED_SUPERUSER_URL` (a PostgreSQL superuser URL on 127.0.0.1, localhost or `[::1]`, without query string); `KILO_DATABASE_URL` must not be set. Config: `KILO_CONFIG`, else `<data>/kilo-server.json`. The superuser password is never written by the server.
- First start (no config): the recommended two-role plan of the guided installer, with the same precheck, role safety and append-only verification (the application role cannot UPDATE, DELETE or TRUNCATE `events`); the config is written owner-only. Later starts only follow a changed database port. Nothing is dropped or deleted.
- Two secrets, renewed at each start, written owner-only once the server listens, never logged: `<data>/setup-secret` (only while the store is not set up; removed once used) and `<data>/local-pair-secret` (also replaced after each successful local pairing, written owner-only through a temp file then renamed).
- `POST /setup/auto` (Bearer: setup secret; `AutoSetupRequest`: store name, 1 to 4 address lines, manager name, PIN of 6 to 8 digits, dataset `empty`, `trial-vrac` or `trial-primeur`) writes the store settings, default legal mentions and the first manager in one append, and returns `AutoSetupResult` with the till's pairing. `POST /setup/local-pair` (Bearer: local-pair secret) pairs the local till again, once per secret: a replay gets 401, and concurrent calls with the same secret pair only once. The till therefore reads the file again before each call. Both answer 403 unless the socket peer is loopback and no proxy header is present, and are rate limited.
- « Set up » means a manager was created here, or the store already holds events of a till.
- The server does not load the trial dataset: the till does, with its own signer (`trialKind`).
- FISCAL (provisional, checklist I-2): setup writes unsigned `settings.changed` and `user.created` events on the server's own `kilo-server` chain.

## LAN discovery and join codes (K-PLT-160)

Code: `apps/server/src/mdns/`, `join.ts`; pure parts `packages/core/src/mdns/`, `devices/join.ts`.

- Announce: `_kilo._tcp.local` (DNS-SD over mDNS, UDP 5353, node `dgram`, no dependency). On in embedded mode unless `KILO_MDNS=0`, otherwise only with `KILO_MDNS=1`. TXT: `txtvers=1`, `name` (store name setting), `version`, `port`. Announced at start, then every 60 s; a goodbye (TTL 0) on close. It never answers a peer outside the store network, and a failure to bind is only a warning.
- `discoverKiloServers(timeoutMs)` (`mdns/browse.ts`) is for Node clients and tests; a web view cannot open UDP sockets (K-PLT-171 does it in the desktop shell).
- `POST /v1/stores/:storeId/join-codes` (device token, role `manager`), body `{ role: "till" | "back-office" | "phone" }` (device roles `register`, `manager`, `mobile`): a 6-digit code, valid 10 minutes, single use, at most 3 live (a new one retires the oldest). Codes are kept in memory as keyed hashes, so a restart cancels them.
- `POST /join` `{ code, deviceName, deviceId? }`: answers like `/pair`. Store network only (socket peer, no proxy header). 5 wrong tries per peer lock it for 15 minutes; a code also dies after 20 wrong tries from all peers together. The device name is 1 to 60 characters, kept with the device token. No journal event, as for `/pair` (checklist I-5).

## Launcher embedded PostgreSQL (K-PLT-158)

Details and file list: `apps/server-launcher/README.md`. Code: `apps/server-launcher/src-tauri/src/embedded.rs`, `autostart.rs`, `instance.rs`, standard library only.

- Kilo Serveur creates the cluster in its app data folder on first run, starts it on 127.0.0.1 before the server and stops it after. Superuser password: generated, owner-only file, passed to the server through its environment only.
- Only the PostgreSQL port may move (from 5433). The HTTP port is the saved one; a busy port is an error, never another port.
- An installation made with the guided installer (a server config without `pgdata/`) keeps its own PostgreSQL. `KILO_DATABASE_URL` also turns the embedded database off.
- Start at login (default on) with `--minimized`: tray only, and the server starts without the page, so the secret files exist as early as possible.
- Data is never deleted: an unfinished `initdb` folder is renamed aside, upgrades keep the folder, and the NSIS uninstaller cannot remove it.
- Backups: server default `<data>/backups`; `KILO_BACKUP_DIR` is not set (signing key, cloud-synced Documents; checklist I-6, provisional).
