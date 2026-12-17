# Task brief: K-PLT-099 Version 0.0.2, CHANGELOG, install guide (Kilo Serveur)

- Module: platform · Agent: build-agent · Model: haiku · Wave 3

## Owned paths

- package.json (root version), packages/db/package.json version, packages/db/src/kilo/version.ts (`KILO_SOFTWARE_VERSION`), apps/desktop/src-tauri/tauri.conf.json and apps/server-launcher/src-tauri/tauri.conf.json `version`, apps/server-launcher/src/mock.ts version string, the tests that assert the version string, CHANGELOG.md, docs/pilot/install.md, .github/workflows/release.yml release-notes text only if it hardcodes 0.0.1.

## Acceptance criteria

1. Every place that says 0.0.1 as the app version says 0.0.2 (grep for `0.0.1` outside lockfiles, node_modules, target/, test fixtures that are about IP addresses or unrelated numbers; do not change LAN-address tests such as `10.0.0.1`). Version tests updated.
2. CHANGELOG.md: new section `## [0.0.2] - 2026-12-17` above 0.0.1, in French, user-facing, grouped: Caisse (items 1, 3–8, 17, 19), Gestion (8, 9), Réception et stock (10–13), Prix et conformité (10, 15, 18), Application mobile (14: QR de configuration, scan, session jusqu'à la déconnexion), Données d'essai (2), Serveur (20: application « Kilo Serveur » pour Windows et macOS, sans ligne de commande), Corrections (adresse `http:hôte` normalisée). Decisions provisoires: M7-1 (QR), M7-2 (poids saisi en magasin d'essai), M7-3 (libellé de remise). Read docs/plans/m7-pilot-feedback.md for the item list.
3. docs/pilot/install.md: a new first-choice section « Installer le serveur avec Kilo Serveur (recommandé) »: download `kilo-serveur-<version>-windows-setup.exe` (or `.msi`) / `kilo-serveur-<version>-macos-arm64.dmg` (Apple Silicon) or `-macos-x64.dmg` (Intel), unsigned warnings (Windows SmartScreen « Informations complémentaires → Exécuter quand même », macOS clic droit → Ouvrir), install PostgreSQL first (link), open Kilo Serveur, « Démarrer », copy the address and the installation code into the Kilo app installer. Keep the zip/tar.gz command-line section as « Installation manuelle (avancé) ». Also fix the round-6 nit: where it says the console shows « only the localhost line » when there is no store-network address, say the « https requis » block can also appear (VPN addresses). Add a short « Application mobile » section (Réglages → Application mobile → Afficher le QR, scan from the phone; paste the text if the camera scan is unavailable, e.g. on iOS).
4. `pnpm -r typecheck`, `pnpm lint`, the tests that assert versions (core, db, desktop, server-launcher), `node --test scripts/*.test.mjs`, `node scripts/check-workflows.mjs` pass.

## Working rules

- Setup: `git fetch origin kilo/m7-pilot-feedback && git switch -C $(git branch --show-current) origin/kilo/m7-pilot-feedback`, HEAD must include "K-PLT-099 brief", then `pnpm install --frozen-lockfile`.
- Read CLAUDE.md, docs/plans/m7-pilot-feedback.md (the human feedback items are numbered there) and your module doc. UI work: docs/modules/design-system.md, docs/design-system/RULES.md and INDEX.md first; use only indexed components and tokens (new in K-DSY-019: `ActionFeedback {message, tone, duration=2500, triggerKey, onDismiss, overlay}`, exported `QrCode {value,size,label}`, `SearchField fullWidth`, `TicketLine quantity?: string`, TicketPanel « 1 ligne », `DiscountDialog presets?: {id,label,mode,value:string}[]` with `onConfirm(preset?)`, icons `trend-down` and `settings`). A missing component is an escalation, never a local copy.
- Item 17 everywhere you touch: a success confirmation is an `ActionFeedback` next to / under the button that triggered it, disappearing after its duration; blocking errors stay as banners.
- Strings through i18n keys (`apps/desktop/src/i18n/fr.ts`), additive: other tasks add keys in parallel, never rename or delete keys you do not own.
- No new dependency (escalate instead). No edit outside the owned paths.
- Keep `pnpm --filter @kilo/desktop e2e` green: you may update the e2e specs in `apps/desktop/e2e/` that your change breaks (run with `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`, `--trace off`; never `playwright install`).
- Fiscal and security questions do not block (human rule 2026-12-16): apply a placeholder, list it in the report for docs/plans/post-mvp-checklist.md, and show a « Décision provisoire » hint (`features/Provisional.tsx`) where the UI is affected.
- Commit with `K-PLT-099: <summary>` (your own task ID) and trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`, never push. Add files by name, never `git add -A`.
- PostgreSQL for server tests: `bash scripts/dev-postgres.sh` (as root) if `pg_isready -h localhost` fails; `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test`, `KILO_TEST_ADMIN_DATABASE_URL=postgres://kilo_setup_admin:kilo_setup_admin@localhost:5432/postgres`.
- Never write files outside your worktree; do not try to delete files outside it.
- Acceptance for every UI task also includes: `pnpm --filter @kilo/desktop test`, `pnpm --filter @kilo/desktop typecheck`, `pnpm lint` (design-system ESLint rules), prettier on touched files.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash and the list of i18n keys and e2e specs you changed.
