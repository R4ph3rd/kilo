# Task brief: K-PLT-081 Install guide: checksum and web zip corrections

- Module: platform · Agent: build-agent · Model: haiku · Plan: docs/plans/m6-release.md, review round 2 follow-ups · Closes: R2-F1, R2-F2 (docs/reviews/m6-release-round-2.md)

## Owned paths

- docs/pilot/install.md only

## Acceptance criteria

1. R2-F1 (`install.md` around lines 56-64): the macOS check of a single downloaded file is `grep ' <fichier>$' SHA256SUMS | shasum -a 256 -c -` (show it with the real Windows installer name `kilo-0.6.0-windows-setup.exe` as an example and say to repeat per file). Linux keeps `sha256sum -c SHA256SUMS --ignore-missing`. Remove any sentence implying `shasum -a 256 -c SHA256SUMS` works with a partial download.
2. R2-F2 (around lines 65-67): the web zip paragraph says that a till opening the web app from ANOTHER machine needs HTTPS (the app uses the browser's cryptography to chain and sign events, which browsers only allow over HTTPS or on `localhost`); over plain `http://<adresse IP>` the till cannot record a sale. Options: open it on the serving machine via `http://localhost:<port>`, or serve it behind HTTPS (point to §11 « Reverse proxy »). Prefer the Windows desktop app for tills. Mark the absence of a bundled HTTPS server as « Décision provisoire ».
3. `pnpm exec prettier --check .` green.

## Working rules

- Setup: `git fetch origin kilo/m6-release && git switch -C $(git branch --show-current) origin/kilo/m6-release`, confirm HEAD includes "Merge M6 review round 2", then `pnpm install --frozen-lockfile`.
- French, same tone as the guide. No edit outside install.md.
- Commit with `K-PLT-081: <summary>` and trailers `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`, never push.
- Never write files outside your worktree.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash.
