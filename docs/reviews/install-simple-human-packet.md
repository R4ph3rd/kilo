# install-simple: human review packet

- **Branch:** `kilo/install-simple`, head 0724b1a.
- **Base:** `kilo/storefront-ai` 4575100.
- **Plan:** `docs/plans/install-simple.md`, approved on 2026-12-29 with the 9 default decisions.
- **Reviews:**
  - round 1: CHANGES_REQUESTED, in `install-simple-round-1.md`;
  - round 2: **APPROVE**, in `install-simple-round-2.md`.
- **Tests:** `install-simple-test.md`.

## What changed, in plain words

- **One installer for Windows:** `Kilo-Installer-<version>-windows.exe`. It installs:
  - the till (« Kilo »);
  - « Kilo Serveur », which runs in the notification area and starts at login;
  - PostgreSQL 16 and the Microsoft runtime.

  The installer also opens the firewall on the private network only. Uninstalling never deletes the data.
- **First start with no technical step:**
  - On the server's computer, the till finds the local server, sets up the store and pairs itself without a code.
  - The setup wizard asks for the store name, the manager and how to start: an empty store, or a trial store.
- **Other tills:** the till finds the server on the network by itself. The manager shows a 6-digit code in Réglages; it is valid 10 minutes, works once and only on the local network. The new till types it.
- **Daily backup** on the server's computer, with its state shown in Réglages.
- **Updates:** a daily check against the GitHub Releases. A banner appears, never on the sale screen. The download is checked by SHA-256, then the update installs silently.
- **AI path:**
  - a PowerShell script `install/windows.ps1`;
  - a prompt to paste into an assistant, in `install/PROMPT.md`;
  - a download page at `/install/` on the GitHub Pages site.
- **User guide:** `docs/guide/installation.md`, plus a new root README.

## How to try it

- **Installer:** the CI artifact `kilo-installer` from run 52550191549 or, better, from the final run 52615845441 (green). Install it on a Windows PC, then follow `docs/guide/installation.md`.
- **Without Windows:** `pnpm --filter @kilo/desktop e2e` with `VITE_KILO_SIM=1` and the two test PostgreSQL URLs. The specs `first-run`, `join-device` and `install-journey` cover the whole path.

## Invariants (evidence)

- 1 and 10: append-only; no deletion by the installer, uninstaller, launcher, backup or update. See round 1, « Invariants », and the Windows CI lines « the database folder is still there » and « the server configuration is still there ».
- 2: a sale on the second till with the network cut takes 9 to 24 ms per line and under 300 ms per ticket (install-journey).
- 7: no change to the grid.
- 3 to 6, 8 and 9: not touched.

## Open findings (not blocking)

- R2-1: after a trial load cut short, the « chargé en partie » screen does not show the public-PIN warning.
- R2-2: a burst of reuses of the local pairing secret locks the local till out for 15 minutes. The real UI cannot trigger it (I-13).
- R2-3: closed. The final Windows CI run 52615845441 at 0724b1a is green on every job, `windows-install` included.
- R2-4: guide wording:
  - the dialog titles should be « Épicerie de vrac » / « Primeur »;
  - the `{minutes}` placeholder is shown raw.
- R2-6: commit eb20351 carries the label K-PLT-162; it is K-PLT-176.
- F7: an interrupted trial load can block about 20 s at the next start if the server is down.
- F8: the two update checks disagree on `+build` version tags.
- F9: log rotation overwrites `postgres.log.1`.
- A Vite warning on the size of the desktop pilot chunks.
- The 6 PowerShell tests do not run on Linux; they run in CI.

## Decisions for you

1. **Trial store:** add « Repartir de zéro », which archives the trial database without deleting it? Or does a trial store stay a demo for good? This touches invariant 10 and the fiscal chain.
2. **Disabling or renaming users:** it needs a new user event, which is a gate on the event model. Until then, the advice is to change the PIN of each trial account.
3. **Checklist `post-mvp-checklist.md`, I-1 to I-13:** decide or accept the provisional choices.
   - I-1, I-13: setup and pairing with no code on the same computer. Should a reuse of the secret count as a failed try?
   - I-2 (FISCAL): setup events on the server chain.
   - I-3: Windows permissions on the secret files.
   - I-4: PostgreSQL source (Maven zonky 16.16.0, pinned SHA). Compare its licence with EDB's.
   - I-5: no audit event for pairing.
   - I-6 (FISCAL/SECURITY): backups are not encrypted and hold the signing key. They are kept in the app data folder, not Documents, so OneDrive does not sync them.
   - I-7: unbounded retention in `anciennes/`.
   - I-8: off-machine copy and a restore screen.
   - I-9: firewall on the private profile only.
   - I-10: interrupted trial load.
   - I-11 (FISCAL): ticket numbers counted per till.
   - I-12: the Microsoft runtime is pinned, and each new Microsoft release needs a check and a re-pin. Should it use a versioned URL?
4. **Pilot without code-signing certificates** (decision 4): Windows SmartScreen will warn at install. The AI path checks only the SHA-256. Each update shows a Windows administrator (UAC) prompt.
5. **`release.yml` needs `contents: write`** to publish the installer and `SHA256SUMS`. No release exists yet, so the AI path and the download page have nothing to fetch until the first release.
6. **Version:** this branch is at 0.0.3 and `main` at 0.1.1. Reconcile before the merge.
7. **Root README:** a new one was created. Keep it?
8. **Guide screenshots:** none yet; they need a real Windows PC.
9. **Checks on a real PC** (CI cannot do them):
   - icon in the notification area, and start at login;
   - a user folder with accents;
   - an administrator account;
   - upgrade, and uninstall that keeps the data;
   - discovery between two computers;
   - first sync over Wi-Fi (about 20 s);
   - a real update with its UAC prompt;
   - the PowerShell 5.1 script.
10. **The « Poste de gestion » device** created in the wizard gets the manager role. Keep it?
11. **Merge order:** `kilo/ui-feedback`, then `kilo/storefront-ai`, then `kilo/install-simple`, into `claude/eager-keller-1pi265`. Then `main`, after your approval.
