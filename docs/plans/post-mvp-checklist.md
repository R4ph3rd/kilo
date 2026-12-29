# Post-MVP checklist (deferred fiscal, security and certification items)

Human rule (2026-12-16): the MVP is built first to test with real users. Fiscal, NF525 and security questions
do not block a milestone. Each one is written into the milestone plan, listed here, and, when it shows on
screen, flagged in the UI as « Décision provisoire » with the placeholder behaviour in force.

Status values: OPEN (to decide after the MVP), PLACEHOLDER-UI (open, and shown as provisional in the app).

## Fiscal chain and NF525 (from the M4 human packet)

| # | Item | Placeholder in force | Status |
| --- | --- | --- | --- |
| F1 | Closure rules: calendar fiscal year; a month closes once over and needs a Z per day with sales; a year needs 12 closed months, empty ones included; a late Z after the month closure is refused | As described | PLACEHOLDER-UI (Conformité, Clôtures) |
| F2 | Signature formats: one ECDSA P-256 key per register, no recovery; one chain for tickets and refunds, one for closures; 8-character codes on receipts. To confirm with the certification body (NF525 reference document not available yet) | As described | OPEN |
| F3 | D-F4: no unsigned record ever accepted, no legacy exception | Every record must be signed | OPEN |
| F4 | Key replacement: record the confirming manager by name? second approval? (also review item R3-F3: the replacement is journaled under the next user who acts) | Any manager, one confirmation, journaled | PLACEHOLDER-UI (Conformité, key replacement) |
| F5 | Technical journal (JET): chained, not signed, no own closure or archive. Sign and archive it? | Chained only | OPEN |
| F6 | Archives: one per register and month (D-F3); server private key stored unencrypted in PostgreSQL, no rotation; retention period unknown | As described; nothing is ever deleted | PLACEHOLDER-UI (Conformité, Archives) |
| F7 | D-F9: offline verification, exit 3 « origine non vérifiée » without the server key | As described | OPEN |
| F8 | Version scheme printed on receipts (`0.x.0` per milestone today) | Root `package.json` version | OPEN |
| F9 | Duplicates: numbered « DUPLICATA n° k » with the mentions in force at the sale | As described | OPEN |
| F10 | Per-register grand totals can go below zero after refunding another register's sale | Allowed | OPEN |
| F11 | Outdated weighed label: charge the current price (can be higher than printed) or the lower of the two | Current price, with a warning | PLACEHOLDER-UI (sale screen warning) |
| F12 | Store setup: only the store name blocks sales; SIRET, address, VAT number advisory | As described | PLACEHOLDER-UI (Réglages, store setup) |
| F13 | Limits of local detection: truncating a register's history or re-signing it with a new key is only caught by the server copy and the signed archives | Accepted | OPEN |
| F14 | No training mode in the MVP | None | OPEN |
| F15 | Out-of-stock during an open ticket: the tile keeps its slot greyed until the ticket ends (invariant 7 versus 8) | As described | OPEN |
| F16 | Certification route: NF525 versus individual attestation, cost and delay (spec open question) | Built to NF525 requirements as far as known | OPEN |

## Review leftovers (non-blocking)

| # | Item | Status |
| --- | --- | --- |
| R1 | R3-F4: migration 0005 index blocks writes while it builds on a large history (use `CREATE INDEX CONCURRENTLY` outside a transaction if needed) | OPEN |
| R2 | R2-F3: archives copied by migration 0004 keep the old scope (no production archives exist) | OPEN |
| R3 | Audit speed: a month of 6,000 tickets audits in about 3.3 s alone against a 5 s budget, slower under parallel load. Watch in CI | OPEN |

## Added by M5 (pilot readiness)

| # | Item | Placeholder in force | Status |
| --- | --- | --- | --- |
| M5-1 | Restored workstation and the fiscal identity of the lost register: the restored workstation starts as a new register with its own key and chain; the old register's chain ends where the server copy ends | New register, old one marked replaced in the journal | PLACEHOLDER-UI (restore screen) |
| M5-2 | Server install security: one-time setup token printed in the server console; generated passwords and admin token shown once; config file stored with owner-only permissions, unencrypted | As described | PLACEHOLDER-UI (installer) |
| M5-3 | Backup encryption, off-site copy and retention of server backups (the backup holds the server archive-signing private key and device token hashes; a restore whose audit fails keeps the inserted data) | Kilo backup file (canonical JSON lines with a manifest and checksum, `pnpm --filter @kilo/server backup`), not encrypted; operator's responsibility (runbook) | PLACEHOLDER-UI (installer last step, runbook) |
| M5-4 | Trial (pilot) dataset in a real store chain: allowed only on an empty store, journaled, store flagged « magasin d'essai » | As described | PLACEHOLDER-UI (header badge) |
| M5-5 | Retention period of the traceability register and fiscal archives (spec: to confirm with the certification body) | No deletion path | OPEN |
| M5-8 | Trial dataset accounts: loading a trial dataset creates a manager and two cashiers whose demo PINs are published in the repository (analytics/fixtures/pilot_*.json) | Trial stores only; listed in the runbook; change the PINs before real use | PLACEHOLDER-UI (trial panel, runbook) |
| M5-6 | Export of the technical journal (JET) from the app for the administration or a certifier; today display and filter only | Screenshots in a problem report | OPEN |
| M5-7 | Packaged server build (CI builds desktop, web and mobile only); the server is built from the repository | Packaged server `kilo-server-<v>` shipped in the GitHub Release from 0.6.0 (K-PLT-072, K-PLT-074); build from source stays documented | DONE |

## Added by M6 (first release)

| # | Item | Placeholder in force | Status |
| --- | --- | --- | --- |
| M6-1 | Code signing: Windows certificate, Tauri updater keys, Android release keystore and AAB, iOS signing, provisioning and TestFlight | Unsigned pilot builds (Windows SmartScreen warning, Android debug APK, iOS simulator only), stated in the release notes and the app | PLACEHOLDER-UI (Réglages, À propos) |
| M6-2 | Automatic updates of the desktop app and the server | Manual download from the release page | OPEN |
| M6-3 | Web app served to other machines needs HTTPS (browser cryptography only on HTTPS or localhost); no HTTPS server bundled | Use the Windows desktop app for tills, or serve the web build behind an HTTPS reverse proxy (install guide) | OPEN |
| M6-4 | « À propos » (version) reachable only from Réglages, i.e. by the manager role | Cashiers ask the manager for the version | OPEN |
| M6-5 | CI and release builds fail on transient download errors (Docker Hub 429, Gradle wrapper 10 s timeout, Tauri bundler HTTP 504) | Rerun the failed jobs (`rerun-failed-jobs`); a rerun keeps the other jobs green | OPEN |
| M6-6 | Tills pair and sync with the store server over plain HTTP on the LAN (tokens and data unencrypted on the network) | Provisional (round 3, option A): http allowed only to LAN hosts (`isLanHost`: loopback, private IPv4, 169.254/16, IPv6 ULA and link-local, `.local` and dotless names), public http refused everywhere including the installer; « Décision provisoire (M6-6) » shown in the app; HTTPS via reverse proxy recommended (install guide §11) | PLACEHOLDER-UI (installer, pairing) |
| M7-1 | Mobile setup QR (server address + one-time pairing code): code lifetime, who may display it, screen exposure | Manager only, single-use short-lived code, never a long-lived token; « Décision provisoire » next to the QR | PLACEHOLDER-UI (Réglages) |
| M7-2 | Weight typed by hand (trial stores only) on a fiscal ticket line, flagged `weightSource: 'manual'`; how it prints and whether it is acceptable for certification | Trial stores only, refused otherwise; « Décision provisoire » at the register | PLACEHOLDER-UI (Vente) |
| M7-3 | Signed sale payload gains optional `discounts[].label` and `lines[].weightSource`; canonical form for signatures to be re-checked | Optional fields, older events still valid | OPEN |
| M7-4 | Mobile device session: no PIN, the device token in local storage is the credential; no device revocation screen; re-pairing reuses a known `mobile-<id>` with a fresh manager-issued code | Réception only for mobile devices, one-time 5-minute codes, previous tokens revoked on re-pairing | OPEN |
| M7-5 | Kilo Serveur launcher: unsigned Windows/macOS installers (SmartScreen, Gatekeeper), `kilo-server.json` holds secrets unencrypted in the app data folder, setup token shown in the window and sent over LAN http | Same as the command-line install (M6-1, M6-6); « Décision provisoire » in the launcher setup panel | PLACEHOLDER-UI (Kilo Serveur) |
| M7-6 | Camera scan on iOS: WKWebView has no `BarcodeDetector`, so the setup QR is pasted as text there; a native scanner plugin would be a new dependency | Paste fallback on every platform | OPEN (human gate: dependency) |
| M7-7 | Kilo Serveur does not start at login (needs the Tauri autostart plugin, a new dependency); it starts the server when its window opens and stops it when the window closes | Start on open; guide says to open Kilo Serveur after each restart | OPEN (human gate: dependency) |
| M8-1 | Web release asset becomes the storefront; the POS is no longer published as a web build (D1) | Desktop, Android and iOS POS unchanged | DECIDED (orchestrator, provisional) |
| M8-2 | Storefront phase 1 collects no personal data; « Commander » shows a « Bientôt » notice (D2). Phase 2 accounts and guest orders need invariant 10 changed and RGPD items (consent, retention, deletion, export, legal notices) | Human confirmation at M9 planning | OPEN (human gate: invariant) |
| M8-3 | Public exposure of the catalogue: only published products, TTC price, availability level, image, description (D5); public endpoints unauthenticated, rate limiting and abuse protection to review | Read-only, no costs or quantities | PLACEHOLDER-UI (Boutique) |
| M8-4 | Offers shown online are not applied at the till yet (D7); applying baskets and percent offers to fiscal tickets is a pricing and fiscal decision; whether an offer may take the real margin below the floor margin (e.g. −20 % on a 30 % target) is undecided | Display only, « Décision provisoire » on offers | OPEN |
| M8-5 | Store served at `/boutique/` on the LAN only; internet hosting (domain, https, reverse proxy or tunnel) is phase 2 (D4) | LAN only | OPEN |
| M8-6 | Product images stored in PostgreSQL, size and type limits, no moderation; image rights are the store's responsibility (D6) | ≤ 2 MB, JPEG/PNG/WebP | OPEN |
| M8-7 | Promo display price is the price minus the percentage rounded UP to the store step, so the shown discount can be slightly below the percentage (K-PLT-116) | Store-level step only | PLACEHOLDER |
| M8-8 | Only manager devices may upload images; register, mobile and static `KILO_DEVICE_TOKENS` are refused (K-PLT-117) | Manager only | PLACEHOLDER |
| M8-9 | Upload limits (30 per minute per device, 2 MB) are provisional; no rate limit on public GET routes; `KILO_STOREFRONT_ORIGINS` may be `*` for read-only data; production origins and a reverse-proxy limit to decide before internet exposure (M9) | LAN only | OPEN |
| M8-10 | Images are never deleted (invariant 10): unreferenced images accumulate, retention rule to decide | Append-only table | OPEN |
| M8-11 | Weighed items in the online cart are estimates (« ≈ », « Prix au poids réel »); a basket is one cart line at the displayed price, the final price is confirmed in store; pricing rule at pickup is a legal and commercial decision | Display only | PLACEHOLDER-UI (Boutique) |
| M8-12 | Store opening hours are free text parsed heuristically for the site footer; a structured hours field would be cleaner | Heuristic parse | OPEN |
| M8-13 | No real product photography is shipped; original SVG category illustrations are the fallback | Illustrations | OPEN |
| M8-14 | Installer « Repartir de zéro » archives (renames) the existing database, roles and config; true deletion would need invariant 10 amended; archived databases use disk space (D9) | Archive, never delete | OPEN (human gate: invariant) |
| M8-15 | Recovering an interrupted (abandoned) ticket: fiscal treatment of abandoned and recovered tickets (NF525) to confirm | New ticket linked to the abandoned one | PLACEHOLDER |
| M8-16 | Default bag tares « Sac kraft » and « Sac plastique » are placeholders until weighed by the store | Set in Gestion | PLACEHOLDER |
| M8-17 | « Ouvrir » on the shop link uses window.open; in the Tauri desktop app opening the system browser may need the opener plugin (new dependency, human gate); « Copier le lien » works everywhere | Copy link | OPEN |

## UI feedback (2026-12-23)

- U-1 Remboursement par chèque retiré de l'écran Retours (espèces et carte seulement, demande du 2026-12-23). Décider si le remboursement par chèque revient après le MVP.
- U-2 `POST /v1/storefront/images` ouvert aux jetons d'appareil `mobile` (photos des fiches produits depuis le téléphone, 30 images/min de 2 Mo max). À revoir : portée `photo` dédiée sur le jeton, quota par magasin, modération avant publication, nettoyage des images orphelines.
- U-3 Le QR code de commande n'a pas de format défini : l'app mobile envoie tout code scanné au même `kilo.scan` que la caisse.

## Storefront AI (2026-12-25)

- **S-1** AI caption « Image générée par IA, non contractuelle » and badge « Image IA »: legal check (consumer law, EU AI Act transparency).
- **S-2** `aiModel` « Décision provisoire »: the default image model `gemini-2.5-flash-image` was never run against the real API. Set the model and run one real generation with a key (JPEG output, 2 MB limit).
- **S-3** `KILO_SECRET_KEY` is env-only: the installer could generate it. The AI key is not in backups.
- **S-4** Server-side AI event chain (`kilo-server`, unsigned): fiscal confirmation.
- **S-5** Stale basket image (P1) still reachable by direct image id; retention of superseded generated images (M8-10); rate limit on `/key/test` before internet exposure.
- **S-6** `siteHosting` « Décision provisoire »: customised sites reach the Kilo server only once public hosting lands (M9).
- **S-7** Template distribution: a novice cannot export the template alone (needs the source, Node and pnpm). Offer a download from the app or a public template repository (decision 6).
- **S-8** The desktop guide imports `apps/store/src/site/catalogue.ts` across apps: move the catalogue to a shared package.

## Installation simple (2026-12-29, plan install-simple)

- I-1 SECURITY: local automatic setup without a setup code on the same machine (secret files in the Kilo Serveur app data folder, loopback only). Decision 7, accepted by default; confirm with a security review.
- I-2 FISCAL: the server's `kilo-server` chain now also carries the setup events (`settings.changed`, `user.created`), unsigned. Confirm with the certification route.
- I-3 SECURITY: on Windows, owner-only secret and config files rely on the AppData folder ACL (file mode ignored). Check on a real PC.
- I-4 PostgreSQL binary source: Maven Central repackaging (zonky) by default, EnterpriseDB as the alternative; confirm.
- I-5 FISCAL/AUDIT: device pairing (`/pair`, `/join`, local pairing) writes no journal event, only the device token record. Decide whether pairing needs an audit event.
- I-6 FISCAL/SECURITY: automatic local backups are not encrypted and hold the server signing private key and the device token hashes. Provisional: they are kept in the app data folder, not Documents (OneDrive sync). Decide on encryption and its recovery key, or accept the risk.
- I-7 Retention: backups beyond the 30 newest move to `anciennes/` and are never deleted (invariant 10). Keep them all, or amend invariant 10 to allow pruning old backup files.
- I-8 Off-machine copy and a restore screen for owners (« J'ai déjà une sauvegarde » in the wizard). Today restoring needs the CLI.
- I-9 Network profile: the installer's firewall rules are private-profile only. A network Windows marks as public blocks the other tills until the owner sets it to « Privé ». Keep this, or widen the rules.
- I-10 Trial data: a trial load interrupted after its first write chunk stays partial (the loader needs an empty store, nothing is deleted). Accept for trial data, or make the loader resumable or all-or-nothing in packages/db.
- I-11 FISCAL: ticket numbers count per till. A second till's first sale is « Ticket n° 1 », and Retours can show two tickets with the same number without naming the till. Confirm the numbering rule (certification) and whether Retours should show the till.
- I-12 SECURITY (provisional): the VC++ runtime is downloaded from aka.ms, which always serves Microsoft's latest build. CI checks its Microsoft Authenticode signature and a SHA-256 pinned on 2026-12-29 (`cc0ff0eb…713b`). Each new Microsoft release turns `windows-install` red until someone checks the printed signature and re-pins. Decide whether to switch to a versioned URL.
- I-13 SECURITY: the local-pair secret (loopback only, in the Kilo Serveur data folder) works once and is replaced after each successful pairing (K-PLT-179). Still open: a process of the same Windows user can read the new file (I-1). A reuse of a used secret counts as a failed try, so a burst of reuses locks loopback out for 15 minutes, the local till included (round 2 R2-2). Decide whether to keep one shared lock-out, or not to count a reuse of the previous secret.
