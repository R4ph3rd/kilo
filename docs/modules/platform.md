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

## Hosted mode and admin throttle (K-PLT-146)

- Startup environment checks (K-PLT-153, K-PLT-159, `startup-env.ts`): an invalid value stops the server with one French line naming the variable and the expected format, never quoting the value, in whole or in part (a single `KILO_LAUNCHER` error line in launcher mode). `KILO_DEVICE_TOKENS`: unset, empty, or a JSON object `{"<token>": {"storeId": "...", "deviceId": "..."}}`. `KILO_TRUST_PROXY`: unset, empty, `true`, `false`, a hop count, or a comma-separated list of IP addresses, CIDR ranges, `loopback`, `linklocal`, `uniquelocal`. `PORT`: a whole number from 0 to 65535; unset means the config file's `port`, else 3000. `PORT=0` and `PORT=` (set but empty) both pick a random free port, so a hosting panel that leaves the field empty gives a server whose address changes at each start: remove the variable instead. `KILO_DATABASE_URL` and `KILO_MIGRATION_DATABASE_URL`: unset, empty, or a connection string the `pg` client can parse. A `kilo-server.json` with invalid JSON is reported by path only. A database that cannot be used at startup (unparsable URL, or the first connection of the migrations fails) gives one French line with the `pg` error code, wording that matches it (28P01/28000 refused user or password, 3D000 missing database, ECONNREFUSED/ENOTFOUND unreachable server) and the variable or file key to check (`database-startup.ts`, K-PLT-163, K-PLT-164). `host:port` is added only when it cannot come from the password: it is read from the URL with everything up to the last `@` removed, and shown only if `pg` connects to that same address. No address for a URL without `@` (a Unix socket path excepted), or with an `@`, `/`, `?` or `#` that is not percent-encoded and changes where `pg` connects. `node dist/pair.js` rejects an unusable `KILO_ADMIN_TOKEN` or server URL the same way.
- `KILO_HOSTED=1` (or `true`), for a server reachable from the internet: without a database (`KILO_DATABASE_URL`, or a config file) it exits with status 1 and a message in English and French instead of starting in setup mode, and `/setup/*` is not registered (404, `/setup/status` included). Unset, empty, `0` or `false` is off; any other value stops the server. `/admin/*` stays reachable.
- `/admin/*`: after 10 wrong tokens from one address within 15 minutes, that address gets 429 `too_many_attempts` with `retry-after` until the window ends, the right token included (provisional). Requests without a bearer token get 401 and are not counted. In memory, at most 10 000 addresses. Behind a reverse proxy set `KILO_TRUST_PROXY`, else all clients share one address and can lock each other out.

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
- Repartir de zéro (K-PLT-126, replaces the K-PLT-123 archive; TRUE deletion): `POST /setup/delete-existing` (same guard as the other setup endpoints: token, 401/403/429; 403 once configured; role safety as for plan/apply; 409 while an install runs) body `{adminUrl, database?, ownerRole?, appRole?, confirm: "SUPPRIMER"}`; any other `confirm` is 400 (`reason: confirmation required`), as are `postgres`/`template0`/`template1` as database, and any existing database that is not Kilo (K-POS-036, `reason: this is not a Kilo database, nothing was deleted`: it must have the recommended name `kilo` or the name in the config file, or carry the event table and the `0001_events.sql` migration record; a database that cannot be inspected is refused, so a half-created install under a custom name is removed by hand). Closes the connections (`pg_terminate_backend`), `DROP DATABASE ... WITH (FORCE)`, then `DROP OWNED BY` and `DROP ROLE` for the owner and app roles (names validated by the Kilo naming rules and quoted with `%I`), then deletes the config file. Answers `SetupDeleteResult` (`database`, `roles`, `config`, each with `deleted: false` when it was absent); idempotent. SCOPED EXCEPTION to invariant 10, human decision 2026-12-23 (plan D9 revised, M8-14): only this installer path, only in setup mode, only after the typed confirmation; the running app keeps no delete path. FISCAL-adjacent: it destroys tickets, stock and the fiscal archive of that database (not recoverable; legal retention is a provisional decision, M8-18). The installer shows « Repartir de zéro » on the checks step only when the precheck found an existing database or account, opens a danger `Dialog` (no scrim dismiss) listing the database, the two roles and the config file, warning of the permanent loss, recommending exporting the fiscal archives first, with the « Décision provisoire » notice, and enables « Supprimer définitivement » only once `SUPPRIMER` is typed; success lists what was deleted and re-runs the checks. `--reset-config` (`archiveConfig`) is unrelated and still only renames.
- Installer role safety (K-PLT-068): in recommended mode, `/setup/precheck` marks a role name `fail` (keys `setup.check.ownerRoleExists.fail`, `setup.check.appRoleExists.fail`) and `/setup/plan` and `/setup/apply` answer 400 when it is the connecting administrator, a superuser, has CREATEROLE or owns another database. An ordinary existing role is accepted with `warn`; the message says its password is replaced by a new key. `verifyAppendOnly` is tested for failure (extra UPDATE grant) and for unexpected errors, which are never swallowed.
- Device tokens are kept: registers already paired keep syncing against the restored server.
- Blank workstation: it pairs on the restored server and pulls the whole store (existing sync). Per M5-1 (placeholder), it is a new register with its own key and chain; the lost register's chain ends where the server copy ends.
- FISCAL: the backup contains the server archive-signing private key and is restored as is, so archive signatures stay verifiable. Treat the file like the database. Encryption, off-site copy and retention are the operator's responsibility (M5-3, placeholder; runbook).
- Tests: `backup.test.ts` (format, corruption, exit codes), `backup.integration.test.ts` (memory and PostgreSQL: two registers, sales, closures, archive; restore; audit; identical pull; a fresh register's projections equal the source).

- Sync status: `SyncStatus.received` (remote events imported in the last cycle, duplicates and rejects excluded) and `receivedTotal` (since engine start), for the restore progress display.

## CORS (K-PLT-066)

`apps/server/src/cors.ts`: an `onRequest` hook, no dependency. Preflight `OPTIONS` answers 204 on every route; the origin is echoed (never `*`, no credentials header) for the app shells (Tauri, Capacitor, local web on any port) plus `KILO_ALLOWED_ORIGINS` / `allowedOrigins` in `kilo-server.json`. A disallowed origin gets no CORS headers. `Retry-After` and `Content-Disposition` are exposed. Auth stays bearer-only, so CORS does not weaken it.

## Packaged server (K-PLT-072)

`pnpm --filter @kilo/server package` (`apps/server/scripts/package.mjs`, `--out <dir>` to choose the destination, default `apps/server/release/`, to be git-ignored) builds `kilo-server-<version>/`: `dist/`, `migrations/`, `package.json` (name `kilo-server`, root version), a flat `node_modules` with exactly the versions of `pnpm-lock.yaml` (K-PLT-149: the server and its workspace dependencies are installed in a staging workspace with `pnpm install --frozen-lockfile --prod --config.node-linker=hoisted` on a lockfile reduced by `scripts/pnpm-lockfile.mjs`; a version not locked for the server fails the build, and `scripts/package-server.test.mjs` compares the shipped tree with the lockfile; real files, no symlinks, includes `@kilo/core` dist), `README.txt` (French), `start.sh`, `start.cmd`. Runs on Node 22 alone. `version.ts` reads `../package.json` when its name is `kilo-server`, else the repository root (name `kilo`), so the installed version is right outside the repo. `kilo-server.json` is written next to the package unless `KILO_CONFIG` is set. Test: `src/package.test.ts` (about 10 s here, skipped if pnpm is missing): packages into a temp dir, boots `node dist/main.js`, checks `/health`, `/setup/status` version and `verify-archive` exit 2.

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
- Images (D6): `POST /v1/storefront/images`, `Authorization: Bearer <device token>`, role `manager` only (the role that edits settings; register, mobile and static `KILO_DEVICE_TOKENS` get 403, no token 401; checked before the body is read). Body: raw bytes, `Content-Type` `image/jpeg|png|webp`, at most 2 MB (`413 image_too_large`), magic bytes must match the declared type (`415 unsupported_media_type`, also for other types), empty body 400, at most 30 uploads per device per minute (`429`, `Retry-After`). Answers `{ "imageId": "<uuid>" }`, 201 when stored, 200 when the same bytes (SHA-256) already exist. Width and height are read from the header when possible. Table `storefront_images` is append-only (trigger, `SELECT, INSERT` grants): a replaced image is simply no longer referenced. It is part of the backup (`bytes` as base64) and the restore; older backups without the table restore as before.
- `GET /v1/public/images/:id`: no token, `Content-Type` of the stored type, `Cache-Control: public, max-age=31536000, immutable`, `ETag` (SHA-256), `X-Content-Type-Options: nosniff`, `Cross-Origin-Resource-Policy: cross-origin`, 404 for an unknown or malformed id.
- Static store (D4): `GET /boutique/` serves a built store directory, first existing of `KILO_STORE_DIR`, `store/` next to the packaged `dist/`, `apps/store/dist` (dev). SPA fallback to `index.html` for paths without an extension, `404` for a missing file with an extension, no traversal. `index.html` and `config.json` are `no-cache`, `assets/*` immutable, other files one hour, weak ETags. `/boutique/config.json` is the build's own file when it ships one, else `{ "apiBaseUrl": "" }` (same origin). Without a store directory every `/boutique` path answers 404 with « La boutique en ligne n'est pas installée sur ce serveur (dossier « store » absent). ». The console banner (setup mode and normal start, not launcher mode) lists `http://<LAN address>:<port>/boutique/` when a store is installed. `pnpm --filter @kilo/server package` copies `apps/store/dist` to `store/` when it has been built.
- Limits: 2 MB per image, 30 uploads per device per minute, public routes are cacheable and read-only; put a reverse proxy rate limit in front when the server is exposed beyond the store network (phase 2).
- Trial data (bins): a dataset without `containers` (the greengrocer) gets 8 derived bins (`BAC-001`..`BAC-008`, tare 400 g) on its first kg products, each filled once with 5000 g from that product's first delivered lot, so the « Bacs de vrac » sections are not empty. Every product has a validated price after loading and price proposals stay open. Test: `pilot-seed.test.ts` (K-POS-034).
- Trial data: `loadPilotDataset` reads the optional `storefront` section of `analytics/fixtures/pilot_*.json` (K-ANA-010) and writes it through the manager commands: published flag, description, featured and sort rank per product, offers (percent offers on a category list the products of that category), banners linked to categories or offers, pickup info with `hours` rendered from the opening hours (« Lun 14h-19h, Mar-Sam 9h30-19h30, Dim fermé »). Periods are day offsets from the base day in Europe/Paris, the end offset being inclusive (the period ends at the start of the next Paris day). No images are seeded: the store shows the category illustrations.

### Design system à `/storybook/` (K-PLT-150)

- `GET /storybook/` serves the built Storybook (manager `index.html`, preview `iframe.html`, assets). Same static code as `/boutique/` (`static-store.ts` `registerStaticSite`, `static-storybook.ts`): no traversal, no listing, `nosniff`, weak ETags, `/storybook` redirects to `/storybook/`. No generated `config.json`.
- Directory: first existing of `KILO_STORYBOOK_DIR`, `storybook/` next to the packaged `dist/`, `apps/desktop/dist/storybook` (dev, `node scripts/build-storybook.mjs`; the build must use base `/storybook/`, so not `pnpm --filter @kilo/design-system build-storybook` alone). Without it every `/storybook` path answers 404 « Le design system n'est pas disponible sur ce serveur. ».
- Caching: `assets/*` immutable; everything else is `no-cache` (pages, manager bundles and `index.json` keep their names across releases).
- Public, also on a hosted server (**Décision provisoire**). `KILO_STORYBOOK` (case-insensitive, trimmed): `0`, `false`, `off`, `non` or `no` hides it (404); unset, empty, `1`, `true`, `on`, `oui` or `yes` serves it; any other value stops the server at startup with one French message, no stack trace.
- CSP: the server sends none, for the store or for Storybook (which needs inline scripts and `eval`). A CSP added later for the store must be scoped so that `/storybook/*` keeps its own. Storybook shares the store's origin.
- Packaging: `package.mjs` copies the build to `storybook/` when present; the release `build-server` job and `deploy/Dockerfile` build it first; `scripts/smoke-server.mjs` requires it.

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
- Photos (`imageUpload.ts`): the file is decoded and redrawn in a canvas (longest side 1200 px). An opaque picture is sent as JPEG (quality 0.85); a picture with transparency (any alpha below 255, read from the canvas) keeps it and is sent as WebP (quality 0.85), or PNG when the browser cannot encode WebP, redrawn smaller if it exceeds 2 MB. Nothing is flattened. Then `POST {server}/v1/storefront/images` with the device token (same URL and token as the sync, `serverBase` in `serverLinks.ts`). Failures are results, not exceptions: unpaired, offline (network error or 5xx), 401 and 403 (not a manager device), 413, 415, 429. Preview from `{server}/v1/public/images/:id` through `ProductImage` with `fit="contain"` (D10) and, for a product, its aisle name on the placeholder. Only the upload needs the network.
- Bannières: list with a « retirées » filter, form (title 80, text 300, link none/rayon/produit/offre with pickers, start and end as Paris date and time stored as UTC by `time.ts`, active, order, photo).
- Offres: basket (items in grams for kg products or pieces stored as milli-units, TTC price, regular price computed like the public projection, saving in whole percent rounded down) or percent (products or a whole rayon, 0,01 to 90 %). `Provisional` hint `m8d7`: displayed online only, the till does not apply offers (D7). Margin warning (`margin.ts`, integer maths, never blocking): a percent promo (price minus the percentage, rounded up to the step, as the storefront shows it) or a basket price below the product target margin (basket: HT weighted by regular price).
- Retrait: store name, address, phone, hours, instructions; prefilled from `store.name` and `store.address` when nothing was saved.
- Aperçu: `{server}/boutique/`, « Copier le lien », « Ouvrir » (`window.open`, new tab on web), explanation of the store network (D4) and of the next version, `Provisional` hint `m8d2` (D2).
- Strings: `storefront.*` and `management.section*` in `i18n/fr.ts`. Tests: `features/storefront/*.test.ts(x)` and `e2e/storefront.spec.ts` (real server: publish, edit, photo, banner, basket, pickup, then `GET /v1/public/storefront` and the public image).

### Landing de la boutique (K-PLT-122, M8)

`apps/store/src/screens/Home.tsx`: `BrandHero` (h1 of the page, CTA scrolls to the offers), `TickerBand`, banners, offers, favourites, rayons (`CategoryTile` with the photo of a product of the aisle), `SectionIntro` and two `StoryBlock`s. Stats are computed from the storefront (count of products sold by the kilo, count of products), nothing invented. No kicker promises online ordering (D2). Demo photos: `apps/store/src/lib/demoPhotos.ts`, the produce cut-outs of `analytics/fixtures/product-photos/` (thumb for cards, tiles and cart lines, full file for the product page, hero and banners), loaded before the demo storefront is shown. Only fresh produce has a photo; other products show the tinted placeholder with their aisle name. The demo key list is repeated in the `import.meta.glob` patterns, so a new demo photo is added in both places.

### Photos du jeu d'essai (K-PLT-125, M8)

Code: `apps/desktop/src/features/settings/trialPhotos.ts` and `TrialPhotosSender.tsx`. The 53 produce illustrations of `analytics/fixtures/product-photos/` (K-ANA-012, 600x600 WebP) are bundled lazily by `import.meta.glob(..., { query: '?url' })` (separate asset files, about 0,9 Mo added to `dist`, nothing inlined in the JS).

- Which products: published products of a trial store whose name matches a product of the greengrocer fixture carrying `storefront.products[].photo`, and without `imageId`. The bulk fixture has no photos: the panel says « Aucune photo d'essai à envoyer pour ce magasin. » Nothing is invented for other products.
- `runPhotoUpload`: one upload per distinct key (reuses `uploadImage`; the server is idempotent by sha256), then `saveProductOnline` with `imageId` and the other settings kept. Throttle one upload every 2 s (30/min), on 429 waits `Retry-After` (60 s without header, 5 retries then the product counts as failed). Cancellable (`AbortSignal`); resumable because products that already have an `imageId` are not in the job list. Stops with a reason on offline, unpaired or 403.
- UI: after « Charger un jeu d'essai » (Réglages) the upload starts on its own when the device is paired, with `ProgressBar` « Photos envoyées : 34 / 85 » and « Annuler l'envoi »; the end is an `ActionFeedback`. Otherwise (and in Gestion › Boutique en ligne › Produits, trial store only) a banner says the photos will be sent later and « Envoyer les photos d'essai » starts the same run.
- Tests: `trialPhotos.test.ts` (dedup, throttle, Retry-After, resume, errors, writes), `pilotDataset.test.tsx` (unpaired, paired, bulk), `e2e/trial-photos.spec.ts` (real server, full run about 4,6 min, public storefront and `image/webp`).
- Strings: `trial.photos.*`.

## Orders (M9)

Click and collect domain, pure, in `packages/core/src/orders/` (K-PLT-131). No personal data anywhere in it (D1): a customer is an opaque `customerId`.

- Lines: `unit` (quantity in milli-units, whole pieces, 1 to 50) or `weight` (requested grams, 100 g to 10 kg), 50 lines at most, one line per product. Limits are provisional.
- Each line freezes `priceSnapshot { id, unitPriceTtcMicros, listPriceTtcMicros, vatBps, label }` (invariant 3). `unitPriceTtcMicros` is what the customer saw (the promo price when there is one); `listPriceTtcMicros` is the price of the till snapshot `id`. Estimates use the till line rounding (half up to the cent).
- `buildOrderingStorefront(source, now)` is the public storefront plus `vatBps` and `priceSnapshotId` per product and `ordering` (settings). `validateOrderRequest` returns a clean copy of the request or error codes: `orders_disabled`, `invalid_request`, `empty_order`, `too_many_lines`, `duplicate_product`, `unknown_product`, `out_of_stock`, `wrong_kind`, `invalid_quantity`, `slot_unavailable`.
- Settings: `settings.changed` with key `orders.settings` and a JSON value `{ enabled, slotMinutes, minPrepMinutes, maxDaysAhead, openingHours }`. `openingHours` days are `"0"` (Monday) to `"6"` (Sunday), `["HH:MM","HH:MM"]` in Europe/Paris or null. Defaults (provisional): off, 30 min, 120 min, 3 days, no hours.
- Slots: from today to `maxDaysAhead` days later, every `slotMinutes` from opening, ending by closing, starting at least `minPrepMinutes` after now. Returned in UTC.
- Numbers: `K-4821`; `randomOrderNumber(randomInt, isTaken)` or `formatOrderNumber(counter)`.

### Events

| Type | Payload | Written by |
| --- | --- | --- |
| `order.placed` | orderId, number, customerId, slot, lines, estimatedTotalMicros | server |
| `order.accepted`, `order.ready` | orderId | till |
| `order.line_unavailable` | orderId, lineIndex | till |
| `order.collected` | orderId, ticketId | till |
| `order.cancelled` | orderId, by (`store` or `customer`), reason (`customer_request`, `out_of_stock`, `store_closed`, `not_collected`, `other`) | till or server |
| `customer.registered`, `customer.erased` | customerId | server |

Their guards reject any unknown field, and ids must match `[A-Za-z0-9_-]{1,64}`.

### State machine and projection

`placed` (`accept`) `accepted` (`ready`) `ready` (`collect`) `collected`. `line_unavailable` only while `accepted`. `cancel`: from `placed` by either side, from `accepted` or `ready` by the store. `orderStateMachine` guards commands; `reduceOrders(events)` is independent of event order and repetitions, waits for `order.placed`, and settles concurrent events by rank: collected, cancelled, ready, accepted, placed.

`orderToTillDraft(order, currentPrices)` skips unavailable lines, takes the lower of the frozen and current price (D3), and gives weight lines no weight (`toWeigh`, invariant 4). `priceOverride: true` marks a frozen promo price that pinning the snapshot alone would not charge.

### Golden vectors

`analytics/fixtures/golden/orders.json` (optional; also `src/orders/vectors.json` in core):

`{ "cases": [ { "name", "storefront", "request": { "lines": [{ "productId", "kind", "quantity" }], "slot": { "start", "end" } }, "now", "expected": { "ok", "estimatedTotal", "errors", "slots" } } ] }`

`storefront` is an `OrderingStorefront`: the public storefront shape, each product with `vatBps` and `priceSnapshotId`, plus `ordering` (the settings above). `estimatedTotal` is micro-euros, null when not ok; `errors` lists codes in line order, `slot_unavailable` last; `slots` is every slot available at `now`.

### Server, accounts and sync (K-PLT-132)

FISCAL (events and audit). Code: `apps/server/src/{ordering,server-events,customer-store,passwords}.ts`, `packages/db/src/kilo/order-{commands,queries}.ts`.

**Server chain.** `order.placed`, `customer.registered`, `customer.erased` and a cancellation by the customer are written by the server under the reserved device id `kilo-server` (its own hash chain, appended under that device's lock and checked by the normal ingest rules, never signed: they are not tickets or closures). A push may not use that id or carry those events (400 `server only event type`), and no pairing code may be issued for it. The chain audit exempts exactly `customer.erased` from the destructive-name rule: it edits no event. The server chain is in the backup but in no register's monthly archive.

**Routes.** Public routes take JSON only (415), at most 16 KiB (413), and are rate limited per client address (provisional, M9-8: orders 10 per 10 min, sign-up 5 per hour, sign-in 20 per 15 min, reads and cancel 120 per min; 5 failed sign-ins lock an email for 15 min). Set `KILO_TRUST_PROXY` behind a reverse proxy, else every client shares one address. CORS: `KILO_STOREFRONT_ORIGINS`. Contracts: `@kilo/core` `orders/api.ts`.

**Status tokens (K-PLT-141).** Stateless HMAC of store and order id (`status-token.ts`), keyed with `KILO_ORDER_TOKEN_SECRET` (at least 32 characters, else the server refuses to start). Without it the key is derived from the server signing key (HKDF-SHA256, label `kilo-order-status`) and only that one key is accepted: a token signed with the signing key itself, or with a previous secret, is refused. Rotation: docs/pilot/hosting.md, section 6.

**Sign-up (K-PLT-141).** `customer.registered` is written before the account row, under the server chain lock. A failed row write leaves an event that names no one; the retry uses a new id.

**Order price on labels (K-PLT-141, D12, FISCAL).** `label_weight` and `label_price` draft lines accept `orderPrice` under the rules of a weighed line (ready order, frozen price and snapshot, one weighing per order line, not already charged); it applies only when lower than the current price. A price label not found in the print records is then recorded as `label_weight`, `quantityDerived`, with `labelAmountMicros`, grams derived from the current price and no `grossGrams`; it stays a `label_price` line at its amount when the order price would charge more than the label. Till helpers: `withOrderPrice`, `orderLabelCharge` (`@kilo/core`).

| Route | Auth | Answers |
| --- | --- | --- |
| `GET /v1/public/ordering` | none | `{ enabled, slots, settings, retentionMonths }` |
| `POST /v1/public/customers` `{email, password (10 to 200), displayName, phone?, consent: true}` | none | 201 session; 400 `invalid_fields`; 409 `signup_failed` |
| `POST /v1/public/sessions` `{email, password}` | none | session; 401 `invalid_credentials`; 429 |
| `DELETE /v1/public/sessions/current` | session | 204 |
| `GET /v1/public/me`, `GET /v1/public/me/orders` | session | profile; `{ orders }` newest first |
| `POST /v1/public/me/erase` | session | 204 |
| `POST /v1/public/me/password` `{currentPassword, newPassword (10 to 200)}` | session | 204, other sessions revoked; 400 `invalid_fields`; 403 `invalid_credentials`; 429 |
| `POST /v1/public/orders/:orderNumber/erase?token=` | status token | 204 (again on repeat); 404; 409 `order_open` or `not_guest_order` |
| `POST /v1/public/orders` `{lines, slot}` plus `{name, phone, consent}` for a guest; optional `Idempotency-Key` (16 to 128 `[A-Za-z0-9_-]`) | session or none | 201 `{orderId, orderNumber, statusToken}` (200 on replay); 400 `invalid_order` with codes; 409 `idempotency_conflict` |
| `GET /v1/public/orders/:orderNumber?token=` | status token | `PublicOrder`; 404 |
| `POST /v1/public/orders/:id/cancel` `{token?}` | owner session or status token | `PublicOrder`; 409 `not_cancellable` (only while placed) |
| `GET /v1/orders/contacts?ids=` (100 at most) | paired manager or register | `{ contacts }`, never stored on the device |
| `POST /v1/customers/:id/password-reset` | paired manager (see « Password reset role ») | `{ temporaryPassword }` (shown once, M9-5) |

**Customer view (K-PLT-138).** `PublicOrder` (status, cancel and `me/orders` answers) carries `times: { placed, accepted?, ready?, collected?, cancelled? }`, UTC ISO 8601 from the order events (`cancelled` only when the status is `cancelled`; a step whose event has not reached the server is absent), and `guest`, true for an order placed without an account. `placedAt` stays and equals `times.placed`.

**Sessions.** 30 days, only the SHA-256 of the token is stored. From the store's own origin over https or localhost: `kilo_session` cookie (`HttpOnly; Secure; SameSite=Lax; Path=/v1/public`) and no token in the body; cookie writes require an `Origin` equal to the host (403 `csrf`). Elsewhere (other origin, plain http on the LAN): `token` for `Authorization: Bearer`. Passwords: scrypt (N 2^15, r 8, p 1), constant time, same answer for an unknown email.

**Status token.** HMAC-SHA256 of store and order id with a key derived from the server key, or `KILO_ORDER_TOKEN_SECRET` (see K-PLT-141 above): nothing to store, kept by backup and restore.

**Basket offers** are not orderable in M9: `offer_not_orderable` (an `offerId`/`offers` field, or an offer id as `productId`).

**Data model** (migration 0008, additive). `customer_pii` (customer_id, store_id, display_name, phone, email unique per store, password_hash, consent_at, created_at, erased_at), `customer_sessions` (token_hash, customer_id, expires_at, revoked_at), `order_contacts` (order_id, customer_id or guest_name and guest_phone, consent_at, idempotency and request hashes). Rows are never deleted (triggers). A guest's `customerId` in events is `guest-<orderId>`.

**Privacy notes (D1, D7; provisional M9-6).** Personal data is only in those three tables: not in events, logs, the desktop database or the status answers (a test scans the event log). Erasure by the customer appends `customer.erased` and blanks name, phone, email and password hash, revokes sessions, and keeps the anonymised orders; open orders are not cancelled. Password reset and password change are the other updates of personal data. Backups contain these tables: protect the file, and note that restoring an older backup brings erased data back (erasures must be replayed by hand). A guest erases their own order contact with the status token once the order is collected or cancelled.

**Retention (K-PLT-137, D7, provisional M9-6).** `apps/server/src/erasure.ts`. At start and every 24 h the server erases the accounts whose last order (account creation when they never ordered) is older than `KILO_PII_RETENTION_MONTHS` (default 24; a whole number from 1 to 600, else the server refuses to start), and the guest contacts of orders older than that. `GET /v1/public/ordering` publishes the value in use as `retentionMonths`, for the store's privacy text (K-PLT-138). The customer's request, the guest's request and the purge share one path: a `customer.erased` event on the server chain (for a guest, `customerId` is `guest-<orderId>`), then the personal fields are blanked.

**Till.** Orders arrive with the normal pull. `kilo.queries.orders({status})`, `order(id)`, `orderSettings()`, `orderTillDraft(id)`; commands `acceptOrder`, `markLineUnavailable`, `markOrderReady`, `cancelOrder`, `collectOrder(orderId, ticketId)` (role `sell`), `saveOrderSettings` (manager). All work offline. A customer's cancellation that has not reached an offline till wins over its acceptance.


### Trial orders, pickup recovery, reset role (K-PLT-140)

FISCAL (additive event field, ingest rule).

**Password reset role.** Kept at `manager`. Every in-product pairing gives the till that role: the guided installer's first code, `pnpm --filter @kilo/server pair` and `POST /admin/pairing-codes` without `role` all default to `manager`. Only a code explicitly asked with `role: register` gives a `register` till, which gets 403. The server validates no staff session or PIN (PINs are local to the till), so there is nothing to widen it with. On the till the button is also shown to a signed-in manager only.

**Sample orders of the trial data.** `loadPilotDataset` reads the `orders` section: it saves `orders.settings`, then writes the sample orders on the register's own chain (`placeTrialOrder`, `cancelTrialOrderByCustomer`: trial store and manager only), with `trial-` order and customer ids. Accept and ready use the normal commands. A slot moves to the first following day whose opening hours contain it. Events are dated at the load instant (`placed_day` and `placed_time` only order them). The `customer` placeholders are never read: these orders have no contact on the till (D1), and the store site cannot show them a status page. An order with a product that has no validated price is left out (only a cut-down dataset has one); a price that differs from the dataset stops the load. `PilotLoadResult.orders` counts the orders written.

**Ingest exception.** A register push may carry `order.placed`, or a cancellation by the customer, only when `isTrialOrderEvent` (`trial-` ids) and the batch or the device's stored chain holds `store.trial = pilot:…`. Everything else server-only, `customer.*` included, is still refused.

**Pickup recovery contract (till).**

- `sale.abandoned.orderId?` comes from `TicketDraft.order.orderId`, else from a line's `orderPrice`. Older events have none and replay unchanged.
- `TicketDraft.order?: PickupContext` (`@kilo/core`, `pickupContext(tillDraft)`): kept by the draft store with open and held drafts, never in an event.
- `queries.recoverableAbandonedTicket()` adds `orderId?` and `orderNumber?` (to name the order in the recovery prompt).
- `recoverAbandonedTicket()` adds `orderId?`, and while the order is still `ready` sets `draft.order` (also in the saved open slot), so the sale screen shows the pickup panel and collects the order as usual. Weighed products left out before the interruption are listed again (skip them again). An order cancelled or collected meanwhile gives no `draft.order`.
- A pickup ticket with no line yet (only products still to weigh) records nothing, as any empty ticket: collect the order again from « Commandes ».

### Store site: ordering and accounts (K-PLT-133)

Code: `apps/store/src/` (`lib/orders.ts` API client, `lib/checkout.ts` rules, `screens/{Checkout,Order,Account,Privacy}.tsx`).

- **When.** The store asks `GET /v1/public/ordering` with the storefront. `enabled` opens « Commander » (`#/commande`) and the « Commandez en ligne » wording; otherwise, and in demo mode, the M8 wording and the « Bientôt » notice stay. Accounts (`#/compte`) work whenever the server answers that route, ordering on or off, so that customers can still erase their data.
- **Routes.** `#/commande`, `#/commande/<number>?token=…` (status, cancel, guest erasure once collected or cancelled; polled every 30 s while open), `#/compte` (profile, orders, password change, erasure), `#/confidentialite` (placeholder notice, M9-6).
- **Device storage.** Cart; order links `{number, token}` (`kilo.store.orders.v1`, localStorage); the bearer token when the store is on another origin (`kilo.store.session`, sessionStorage). Never a name, phone, e-mail or password.
- **Baskets** are not orderable (D11): shown with « Panier à composer en magasin » and left out of the request.
- **Retry.** One `Idempotency-Key` per order content, kept in memory until the content changes.

## Code claims: convergence after offline work (K-PLT-150)

Two offline devices can give the same alias, reference GTIN or item code to two products. No event is rewritten or removed; the projection picks one owner from data carried by the events: earliest event time, then smallest event id. Arrival order never counts.

- Aliases and reference GTINs share one namespace per supplier, compared by key (`codeIdentity`). The matching cascade resolves to the owner and asks for confirmation.
- `productByItemCode` follows the same rule.
- `settle()` (after each batch of events, and in `rebuild`) keeps the till's code map in agreement: losing aliases move to `shadowedAliases` (still used in receiving) and the winning reference is iterated after the losing ones. Across suppliers, the till takes the earliest claim too.
- `queries.duplicateCodes()` lists the conflicts, per supplier and for item codes.
- Corrections (`code_alias.reassigned`, K-PLT-160): a reassignment beats every claim of another product on that code at that supplier, whatever their times; a reassignment made after seeing another one replaces it, whatever the clocks say (`supersedes` lists the events that claimed the code and were known when it was written, so a device whose clock is behind still corrects); between reassignments that did not see each other, the latest event time, then event id, wins (`effectiveHolds`). The corrected aliases and GTINs stay in the log but are no longer matched. The till, with one map for all suppliers, follows the latest reassignment; other suppliers are offered its product for the same GTIN. A conflict is settled by it and listed again only if another product claims the code at a later time (and was not already listed in `supersedes`).
- An item code goes to the product that claimed it first: each product is ranked by its earliest claim, whatever order the events arrive in. Not covered: two devices changing the item code of one product at the same time still apply in arrival order, as other product fields do.
- A device or server without this event type refuses it (`unknown type`): update the server before the registers.

## Catalogue import and opening stock (K-PLT-151)

No vendor layout is assumed: CSV only, and the user chooses the column of each field.

- Core (`packages/core/src/import/`): `parseCsv`, `suggestMapping`, `buildSupplierRows`, `buildProductRows`, `buildReferenceRows`, `buildStockRows`. Cells stay text. Columns that look like customer data are never suggested.
- A quoted field may run over several lines. When it also holds separators (a whole row of them, or enough to leave a wrong number of columns), `parseCsv` adds the warning `swallowed_rows` with the first `line` and `hiddenRows`, the file lines it took in, which are not read. The row is kept. `unterminated_quote` carries `hiddenRows` too.
- `planImport(input, options)` writes nothing. Products match by `externalRef`, then GTIN, then item code; a name is only a proposed conflict, resolved through `options.resolutions`. Suppliers have no code, so a same-name supplier is a conflict unless its `externalRef` is known.
- `applyImport(plan)` refuses a plan computed before a catalogue change (`stale_plan`), appends in atomic batches and can be run again after an interruption.
- A barcode whose supplier is unknown is held by a reference of « Fournisseur non renseigné » (`externalRef kilo/unknown-supplier`), so that a scan at a real supplier proposes the product.
- `allergensUnknown` on a product means « non renseigné »; shelf and repack labels print that text.
- Imported selling prices are `price.validated` with origin `manual`; shelf labels are queued only with `queueLabels`.
- Opening stock is `stock.moved` with reason `opening` and `refId` `opening:<source>`. A packaged product without lot and DLC/DDM gets `stock.opening_pending` instead, listed by `openingStockToComplete()` (invariant 9).
- Every expiry date given to `recordOpeningStock` or in the stock rows of `planImport` and `applyImport` must exist in the calendar, else `bad_expiry_date` and nothing is written (`isCalendarDate` in core).
- Two devices completing the same waiting entry, or entering the same opening stock, offline: both stay in stock (a sale may already have drawn from one). `queries.openingConflicts()` lists each case with its product, lots and quantities on every device. The person counts the goods, corrects the stock by inventory or loss and closes it with `closeIssue`.
- New events `external_ref.linked` and `stock.opening_pending`. **Every device and the server must run this version before an import**: older ones reject the new events and reason.
- Stock lines (K-PLT-161): a line identical to an earlier one of the same import (article, quantity compared as a number, unit, lot, expiry) is a conflict `duplicate_in_file`, recorded only if resolved with `create`; a different lot, expiry or quantity is a legitimate line. A date that was not read is compared as written (`StockRow.expiryText`).
- Expiry dates (K-PLT-161): when a stock file shows a month-first date, a date readable both ways is `ambiguous_date` (warning) and is dropped, the quantity is kept. A packaged product goes to the opening stock to complete; bulk and produce get a lot without that date.
- `packages/db/src/kilo/import-golden.test.ts` checks the import against `analytics/fixtures/import/expected.json`.
- Run an import on one device and let it sync: two offline devices importing the same file create the catalogue twice.
- FISCAL: no ticket, signature, closure or grand total is read or written.

## Delivery line removal (K-RCV-015)

New event `delivery.line_cancelled` (closed payload; rules in `receiving.md`, « Removing a line »). Sync converges in any order: the projection keeps the removed line ids apart from the deliveries. Update the server and every device together, since older versions reject the event. It is named « cancelled » because the chain audit blocks any type name that claims to remove history; the audit is unchanged.

## Sales history import (K-PLT-156)

FISCAL: imported sales are never Kilo tickets. They do not enter ticket numbering, signatures, `netByDevice`, X, Z, monthly or yearly closures, grand totals, refunds, stock or FEFO. The NF525 archives of the former till stay with the store.

- Event `sales_history.imported`, one per (source, day): `{ source, importId, day, ticketCount?, rows: [{ productId | null, externalId?, label, quantity, unit, totalTtcMicros, vatBps? }], withKiloSales? }`. Closed payload guard: no customer, cashier or payment field. At most 10,000 rows a day.
- Rules (`packages/core/src/import/sales.ts`): ticket lines or day totals are aggregated per Europe/Paris day; refunds are negative and net out; unmatched articles are kept with `productId: null` and their label. Columns that look like customer, cashier or payment data are never proposed and are ignored if mapped. When a file shows month-first dates, dates readable both ways are `ambiguous_date`. A bad line is rejected and reported with its amount.
- Matching: `externalRef` of the source, then GTIN, then item code. Import the catalogue first: an unmatched row stays unmatched until the files are imported again.
- Commands (manager only): `planSalesImport(input, options)` (dry run), `applySalesImport(plan)` (refused `stale_plan` if the catalogue changed). Sales history never makes a catalogue plan stale.
- A day is replaced as a whole: give all the files covering a day in one call. Identical content writes nothing; changed content writes a new event and the latest by (at, event id) wins on every device.
- A day that does not exist is rejected when the file is read (`invalid_date`) and refused by the commands (`invalid_input`, nothing written).
- A day with Kilo sales is excluded unless listed in `includeKiloDays` (`withKiloSales: true`). Without that flag, a Kilo sale synced later hides the imported day, so nothing counts twice.
### Nothing is added up twice without a choice (K-PLT-171)

`input.sales` is the concatenation of the `buildSalesRows` results, one per chosen file, never sorted or filtered: the first row of each carries `fileStart`, which tells apart two files of the same name. A file with no data row has no index.

The plan reports:

| Field | Content | Default, nothing chosen |
| --- | --- | --- |
| `files` | names, in order; the indexes used below | |
| `repeatedFiles` `{ file, sameAs }` | a file with the same lines as an earlier one, in any order | counted once |
| `fileConflicts` `{ day, kind: 'identical', files: [{ file, lines, totalTtcMicros }], sharedArticles, counted }` | the same lines for that day in several files | counted once |
| `fileConflicts`, `kind: 'overlap'` | several files have that day and differ, even with no article in common | day status `file_overlap`, not written |
| `storedConflicts` `{ day, source, sameSource: true, kind, storedTotalTtcMicros }` | the source already holds the day | `identical`: `unchanged`; `overlap`: `changed`, the stored day is replaced, not added |
| `storedConflicts`, `sameSource: false` | another source holds the day, and the query adds all sources | day status `other_source`, not written (unless this source already holds it) |
| `swallowedRows` `{ file, line, rows }` | lines hidden by a quoted field | |

The person's choice goes into the options of a new `planSalesImport` call, always with all the choices made so far (`{ ...plan.options, ... }`):

- `dayFiles: { '2024-03-05': [0, 1] }`: the files to count that day. All of them adds up, one keeps that version, `[]` leaves the day out. An index that is not a file of the day is `invalid_input`.
- `addToOtherSourceDays: ['2024-03-05']`: write the day although another source holds it.
- `includeKiloDays`, as above.

`applySalesImport(plan)` follows `plan.options`. A held day (`file_overlap`) still appears in `days`, `months.fileTotalTtcMicros` and `totalTtcMicros` with one version, the fullest, never the sum; it is left out of `keptTotalTtcMicros`. Choose the files again for each new set of files: the indexes change.

Not covered: two devices importing the same days under two sources while offline both write.

- Query `importedSalesHistory({ from, to })`: totals per month and per product, and `supersededDays`.
- Sync: a push is capped by count and by 2 MiB of JSON (`SyncEngine.maxBatchBytes`). All devices and the server must run a version that knows the event before importing.
- Z and closure events record the head hash of the log, which includes the import events when the import is done on the register itself.

### Allergens after an import

`saveProductAllergens(productId, { allergens: [...] } | { none: true })` (manager only, append-only `product.updated`) clears `allergensUnknown`. `productsWithoutAllergens()` lists what remains.

## Import and phone receipts through the server (K-PLT-154)

- Pull pages are capped at 500 events **and** 2 MiB of event JSON (`MAX_PULL_BYTES`); a single larger event is sent alone. The answer is unchanged (`events`, `cursor`, `more`): clients, older ones included, already loop while `more`. `ServerEventRepository.page(storeId, after, limit, maxBytes?)`.
- Push: a token of role `mobile` cannot write imports (403 `forbidden`, the whole batch): `sales_history.imported`, `external_ref.linked`, `stock.opening_pending`, `stock.moved` with reason `opening`, and suppliers, products or references carrying an `externalRef`. The phone's own commands already refuse them (user role `receiver`).
- Measured once on PostgreSQL 16 (4 shared cores, in-process HTTP, no network): 3,000 products plus 900 days of 300 rows make 18,604 events, 51.0 MB (sales history 41.1 MB). Till push 17 s (109 batches, server 13.8 s); a phone's first pull 5.9 s (57 pages, largest 1.9 MB, server 2.2 s) and replay 0.8 s with in-memory storage; month archive 51.1 MB, built in 2.2 s; audit 2.2 s; backup and restore 9 s.
- Open proposal, not built: a paired phone downloads the whole log (51 MB). To spare it, the server could leave `sales_history.imported` out of pulls made with a `mobile` token (the cursor still advances; about 10 MB would remain). The phone must then stop writing `grid.computed` at delivery validation, or the till must ignore the phone's: a grid computed without the history must not replace the till's.
- Older clients (release 0.1.1) receiving the new events keep syncing and stay usable, but refuse `external_ref.linked`, `stock.opening_pending`, `stock.moved` `opening`, `sales_history.imported`, `code_alias.reassigned`, `delivery.line_cancelled` and `issue.settled` (counted in `SyncStatus.rejected`). Their pull cursor moves past them; updating to a version with K-PLT-162 (below) fetches them again. Until then they are missing on that device: update every device before using these features. An older server refuses the whole push batch (400), which then stays pending until the server is updated.

## Updated devices and compressed pulls (K-PLT-162)

Code: `packages/db/src/sync/{schema,engine}.ts`, `apps/server/src/compress.ts`. All device metadata is local (`getMeta`/`saveMeta`), never synced.

- **Fingerprint.** `syncSchema()` lists the event types (`KILO_EVENT_TYPES`) and stock reasons the build knows. It is derived, not maintained: a new type changes it, and a new `StockReason` does not typecheck until it is listed. When `sync.knownSchema` is absent or differs, the next pull restarts from cursor 0, once (every device does so after its first update to this version, and after any update that adds a type or reason). Import is idempotent: duplicates are skipped, own events are filtered out, nothing is deleted.
- **Interrupted restart.** `sync.catchUp` marks a restart under way, so it resumes from its cursor; `sync.knownSchema` is written only when a pull reaches the end.
- **Events this build cannot read** (unknown type or refused payload, `needsNewerVersion`). The cursor still moves, so later events arrive; `sync.needsUpdate` keeps the position before the first of them. Each new engine (app start) pulls again from there until they are read, which covers changes the fingerprint does not see (new fields or values). `SyncStatus.needsUpdate` is true meanwhile, offline included (UI text « mise à jour nécessaire »). Selling is never blocked. A wrong hash or a chain contradiction is not retried.
- A device whose push is refused (conflict, or a server older than the device) does not pull, so it recovers only once the push passes.
- Recovered events are stored after the ones already there. For the events added since 0.1.1 the projection equals that of a device that was up to date (tested). A future change to a payload whose projection depends on log order (`product.updated`) must check this again.
- **Compression.** Pull answers of 1 KiB or more are gzipped (`node:zlib`, asynchronous, level 6) when `Accept-Encoding` allows it; `fetch` asks and decompresses by itself. Other routes are unchanged.
- Measured once on PostgreSQL 16 (4 cores shared with other work, load about 9; client and server in one process over loopback): 18,502 events, 46.4 MB of event JSON; a phone's first pull is 55 pages, 9.0 MB on the wire instead of 46.4 MB (largest page 375 KB instead of 1.94 MB). Loopback time goes from 5.9-6.7 s to 8.1-8.4 s (compression costs about 0.5 s of CPU at level 6, 0.3 s at level 1 for 9.7 MB; decompression is on the client), so the gain is on the network only.
