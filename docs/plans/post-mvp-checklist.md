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
| M8-13 | No real product photography is shipped: fresh produce uses synthetic transparent cut-outs (K-ANA-012), every other product shows the aisle tint and name, no image (D10, D11) | Synthetic produce cut-outs only | OPEN |
| M8-14 | Installer « Repartir de zéro »: human decided true deletion on 2026-12-23 (DROP DATABASE, DROP ROLE, config deleted), scoped exception to invariant 10 limited to the installer in setup mode with typed confirmation (K-PLT-126) | Deletion, installer only | DECIDED |
| M8-15 | Recovering an interrupted (abandoned) ticket: fiscal treatment of abandoned and recovered tickets (NF525) to confirm. K-POS-036 adds the optional `sale.abandoned` fields `cancelledLineIndexes`, `lineDiscounts` and `ticketDiscount` to restore a ticket exactly; their fiscal treatment is part of this review. | New ticket linked to the abandoned one | PLACEHOLDER |
| M8-16 | Default bag tares « Sac kraft » and « Sac plastique » are placeholders until weighed by the store | Set in Gestion | PLACEHOLDER |
| M8-17 | « Ouvrir » on the shop link uses window.open; in the Tauri desktop app opening the system browser may need the opener plugin (new dependency, human gate); « Copier le lien » works everywhere | Copy link | OPEN |
| M8-18 | Deleting the database from the installer destroys tickets and fiscal records that French law may require keeping (6 years, NF525 archives); the dialog warns and suggests exporting the archives first, but nothing enforces it | Warning in the confirm dialog, « Décision provisoire » hint | OPEN (fiscal) |
| M9-1 | Invariant 10 amended for click & collect: customer personal data on the server only, in `customer_pii` outside the event log; RGPD erasure blanks it (D1). CLAUDE.md invariant text to update by the human | Amended in the M9 plan | PLACEHOLDER (human gate) |
| M9-2 | No online payment; pay at pickup (D2). Payment provider is a new dependency and contract | Pay at pickup | OPEN |
| M9-3 | Frozen web price vs current till price at pickup: the customer pays the lower (D3) | Lower price | PLACEHOLDER |
| M9-4 | Orders do not reserve stock; unavailable lines marked by the cashier (D4) | No reservation | PLACEHOLDER |
| M9-5 | No email sending: password reset done at the till (D6) | Reset at the till | PLACEHOLDER |
| M9-6 | Privacy notice, legal text, data controller, retention (24 months after last order) (D7) | Placeholder notice, « Décision provisoire » | PLACEHOLDER (legal) |
| M9-7 | Hosting kit uses container images (PostgreSQL, reverse proxy) and a domain chosen by the store (D8) | Kit and guide, not deployed | OPEN |
| M9-8 | Rate limits, body limits, CSRF and CORS values for public routes (D9) | Provisional values | PLACEHOLDER (security) |
| M9-9 | A till line converted from an order may charge the order's frozen unit price when lower than the current price (additive `orderPrice` field on the sale line, D3, D11): fiscal treatment to confirm | Frozen order price honoured | PLACEHOLDER (fiscal) |
| M9-10 | The chain audit accepts `customer.erased` (payload: customer id only) although its name matches the destructive-event rule (K-PLT-132) | Exempted for this exact type | PLACEHOLDER (fiscal) |
| M9-11 | Server-written events (`kilo-server` chain: orders placed, customers registered or erased) are hash-chained but unsigned, kept in the server backup and in no register's monthly archive | Unsigned server chain | PLACEHOLDER (fiscal) |
| M9-12 | Restoring a backup taken before an erasure brings the erased personal data back; erasures must be replayed by hand | Manual replay | OPEN (RGPD) |
| M9-13 | Sign-up with an existing email returns 409, which reveals that the account exists (rate limited); five failed sign-ins lock an email 15 minutes | Provisional | PLACEHOLDER (security) |
| M9-14 | Pickup slots on DST change days: opening uses the first occurrence of a repeated hour, closing the last; a time in the spring gap moves forward (K-PLT-136) | Convention | OPEN |
| M9-15 | Trial registers push sample orders (`order.placed`, customer cancellations) that are normally server-only; the server accepts them only with `trial-` ids and a `store.trial` setting, which a paired device could set itself (K-PLT-140) | Ingest exception | PLACEHOLDER (security) |
| M9-16 | `DateTimeField` (offer and banner periods) and native date inputs follow the browser locale (AM/PM possible); a fr-FR 24 h date-time field is to build | Native inputs | OPEN |
| M9-17 | A recovered or held pickup ticket whose order stopped being ready loses its order prices and is charged at the current price with a warning; the M8-15 recovery notice (« prix d'origine conservés ») is then not exact (K-POS-040) | Current price + warning | PLACEHOLDER (fiscal) |
| M9-18 | Pre-weighed label scanned at pickup for an ordered bulk product keeps the frozen order unit price when lower (D12, option a) rather than requiring the till scale (option b) | Option a | PLACEHOLDER (fiscal) |
| M9-19 | A price label charged at the order price is recorded as `label_weight` with grams derived from the current price per kg and `labelAmountMicros` (no `grossGrams`); the receipt shows the weight as « poids d'après l'étiquette » (D13) | Derived weight, labelled | PLACEHOLDER (fiscal) |
| M9-20 | Status-token secret `KILO_ORDER_TOKEN_SECRET`: setting or rotating it invalidates earlier guest links; to add to `deploy/.env.example` by the human (agents cannot read `.env*` files) | Compose variable only | OPEN |
| M9-21 | Sign-in failure limiter (`FailureLimiter`) has no size cap | Not capped | OPEN (security) |
| M9-22 | Hostinger + Neon hosting: customer name, phone, email and password hash are stored at Neon (EU region) and pass through Hostinger; declare both as subprocessors (processing register, DPA, customer notice). Path not tested end to end; Neon free plan limits (1 GB, 100 CU-hours: a till syncing all day keeps the compute awake) | Documented option | OPEN (legal) |
| M10-1 | Sales history of the former till imported as `sales_history.imported` (daily totals per product), outside tickets, signatures, Z, closures and grand totals; the store keeps the former till's NF525 archives | Separate, read-only history | PLACEHOLDER (fiscal) |
| M10-2 | Opening stock recorded as `stock.moved` with reason `opening`; packaged goods without lot and date wait in a list | Invariant 9 kept | PLACEHOLDER (fiscal) |
| M10-3 | GeskoPro export format unknown: columns mapped by the user until a real sample is provided | Manual mapping | OPEN |
| M10-4 | Camera reading to test on real phones with real parcels; iOS needs an Apple Developer account, signed Android a key | Android debug APK | OPEN |
| M10-5 | Merging products already duplicated | Conflicts listed only | OPEN |
| M10-6 | New event types (`code_alias.reassigned`, `sales_history.imported`, `issue.settled`, `delivery.line_cancelled`, `external_ref.linked`, `stock.opening_pending`, stock reason `opening`) and new optional fields (`lines` on `delivery.validated`, `supersedes` on `code_alias.reassigned`) are rejected by an older server or device: update the server first, then every device, before using them | Update order documented in the release notes | PLACEHOLDER (fiscal: event log extended, tickets and closures untouched) |
| M10-7 | Imported product with no allergen data: shelf and repack labels print « non renseigné ». To confirm, or block these labels until the allergens are given (legal information) | Label printed with « non renseigné » | PLACEHOLDER (legal) |
| M10-8 | Opening lots appear in the receiving register without a delivery note; imported selling prices enter the chain as manual prices | Recorded as such | PLACEHOLDER (fiscal, traceability) |
| M10-9 | Design rule R-G6 (line removal behind a swipe) covers sale tickets; receiving cards show a visible « Supprimer » text button, because a wrong automatic scan must be easy to undo | Visible button in receiving only | OPEN |
| M10-10 | Sales history imported on a register: Z and closure totals are unchanged, but their signature covers the log head, which includes the import, and the monthly archive of that month grows (about 48 MB for 3 years). Import from a back-office device recommended | Recommended in the wizard, not enforced | PLACEHOLDER (fiscal) |
| M10-11 | Validation does not block produce without an origin (the line editor does) | Asked in the editor | OPEN (legal) |
| M10-12 | A phone downloads the whole log, sales history included (51 MB uncompressed for 3 years, once). Leaving the history out for phones needs a rule for `grid.computed` written by a phone | Everything downloaded, compressed (K-PLT-162) | OPEN |
| M10-13 | Hand scanners on Android, Bluetooth above all, may send keys the WebView reports as « Unidentified »: a burst would not be detected. To test with the store's scanner | Camera or USB scanner | OPEN (hardware) |
| M10-14 | A hand scanner that does not send the symbology identifier (AIM) gets no lot or date from a barcode carrying neither GTIN nor separator: it is kept whole as a supplier code. Turn the AIM identifier on when the scanner is chosen | Setting on the scanner | OPEN (hardware) |
| M10-16 | Two offline devices changing the item code of the same product at once: arrival order decides, so devices can differ | Change item codes from one device | OPEN |
| M10-17 | A retry after a partly failed write (product sheet without a code, or code moved to a new product) can create a second product: needs one atomic command | Rare, local write | OPEN |
| M10-18 | After a delivery validated twice, the surplus is removed with « Enregistrer une perte »: it counts as a loss in the statistics. A separate inventory correction may be needed | Recorded as a loss, with the note of « C'est réglé » | PLACEHOLDER (fiscal, traceability) |
| M10-19 | `issue.settled`: a signed event that hides a warning and keeps the person's note; no stock or ticket change | Kept in the log | PLACEHOLDER (fiscal) |
| M10-15 | Importing the same GeskoPro files again under another source name doubles the waiting stock (review F8). Sales days already held under another source are left out until a choice is made | Always keep the default source name | OPEN |
| M10-20 | Two registers with exactly the same sales lines on one day, in two files: counted once, with no way to add them (review N7) | Counted once, shown in the report | OPEN |
| M10-21 | An unbalanced quote in the header row of a CSV hides lines without a warning (review N8) | Check the line count in the preview | OPEN |
| FS-1 | Figma plugin never run in real Figma (only against the in-repo fake API); per-field typography binding is the residual risk. Human runs it once in Figma Desktop on a drafts file | Fake API only | OPEN |
| FS-2 | `/storybook/` is public and shares the store's origin (customer session cookie); `KILO_STORYBOOK=0` hides it, a subdomain would isolate it | Public, same origin | OPEN (security) |
| FS-3 | Figma plugin address: `kilo.local` gets `https://`; port 0 and dotted numbers above 255 are accepted | Accepted | OPEN |
| FS-4 | Database startup error: a URL whose real `@host` is forgotten while the password contains `@` (`postgres://kilo:pa@ssword`) prints the part after `@` as the host; docs/modules/platform.md:68 should name this exception (backend-builder) | Undecidable case | OPEN (security) |
| FS-5 | Typography écarts: buttons and chips inherit a 24 px line height instead of the label role's 20 px; no border-width token (stroke écarts) | Unchanged (visual change) | OPEN |
| FS-6 | `deploy/.env.example` should list `KILO_STORYBOOK=1` (agents cannot read `.env*` files) | Human to add | OPEN |
| FS-7 | Owners of `docs/modules/`, `docs/pilot/` and `docs/harness/CI.md` are not in the roster; assigned per task so far | Per task | OPEN (human) |
| M10-22 | Two devices both change a line, both versions are stocked, then one version is removed offline: the surplus is not listed (review R1, 1 random run in 400) | Validate a delivery from one device | OPEN |
| M10-23 | A device still on 0.1.2 validates without naming its lines: with the same goods and no lot number, a surplus or shortage may not be listed (review R3) | Update every device first | OPEN |
| M10-24 | The till shows no notice when a read of its data fails (it retries), so that tiles never move | Silent retry on the till | OPEN |
| M10-25 | Another device validates while a line is being typed (review round 3, addendum): a line hidden behind the product search is lost without a notice (A1); codes are kept for parcels the person had taken off (A2); the notice and the kept codes go when leaving Réception (A3). To fix first in the next iteration | Validate a delivery from one device | OPEN |
| M10-26 | When a read fails after a change of filter, the previous result stays shown under the new filter, with a notice (A4); wording and markup of the notice (A5, A6) | Notice and automatic retry | OPEN |
