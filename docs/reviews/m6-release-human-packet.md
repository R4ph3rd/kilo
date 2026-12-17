# M6 First release: human review packet

- Branch: `kilo/m6-release`, approved at review round 2 (`docs/reviews/m6-release-round-2.md`), round 1 in `docs/reviews/m6-release-round-1.md`.
- Plan: `docs/plans/m6-release.md`. Deferred items: `docs/plans/post-mvp-checklist.md` (M6-1 to M6-4 added).
- Version: 0.0.1, tag `v0.0.1`, release title « Kilo 0.0.1 (pilote) ».

## What M6 delivers

### A GitHub Release on every version tag
- Pushing a tag `vX.Y.Z` that matches the version in `package.json` runs `.github/workflows/release.yml`: full CI with the four app builds, then the packaged server, a start test of that package on Linux and Windows, then one release with:
  `kilo-<v>-windows-setup.exe`, `kilo-<v>-windows.msi`, `kilo-<v>-web.zip`, `kilo-<v>-android-debug.apk`, `kilo-<v>-ios-simulator.zip`, `kilo-server-<v>.tar.gz`, `kilo-server-<v>.zip`, `SHA256SUMS`.
- Release notes come from `CHANGELOG.md` with a French footer on unsigned builds.
- A manual run (« Run workflow » on Release) produces a draft only, to try the pipeline; delete the draft before tagging.

### Packaged server
- `kilo-server-<v>`: unpack, Node 22, `start.sh` or `start.cmd`, then the guided installer in the app as before. No repository clone, no pnpm. Re-packaging refuses to overwrite a folder that holds `kilo-server.json` or a backup.

### In the app
- Réglages, « À propos »: version, channel « pilote », build date and commit, the release page address with a copy button, and a « Décision provisoire » notice (unsigned builds, manual updates).
- Trial dataset load: a blocking window without buttons, with a progress bar; scans and keys are ignored until the load ends.

### Fixes from the M5 review
- Restore stops with a clear message instead of granting rights to the wrong account; the installer refuses when it cannot check an account's rights.

### CI
- PostgreSQL image pulled from the Amazon public mirror (Docker Hub rate limits broke `main`).

## Placeholders in force (« Décision provisoire »)
- M6-1 unsigned builds: Windows SmartScreen warning (« Informations complémentaires » then « Exécuter quand même »), Android debug APK (unknown sources), iOS simulator build only.
- M6-2 updates are manual from the release page.
- M6-3 the web build used on another machine needs HTTPS; tills should use the Windows app.
- M6-4 « À propos » is in Réglages (manager only).
- Fiscal items F1 to F16 unchanged: not certified.

## What to try
1. Open the release page, download the Windows installer and `SHA256SUMS`, check it (`certutil -hashfile kilo-0.0.1-windows-setup.exe SHA256`), install.
2. Download `kilo-server-0.0.1.zip`, unpack, run `start.cmd`, enter the setup token in the app, run the guided installer, pair the till.
3. Réglages, « À propos »: version 0.0.1, channel pilote, copy the releases address.
4. Optional: load a trial dataset on an empty store and watch the progress bar.

## Known limits
- The Release workflow's server, smoke and publish jobs first run on the tag (or a draft dry run); CI and the app builds are already proven on `main`.
