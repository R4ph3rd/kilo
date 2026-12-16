# Task brief: K-PLT-062 Install guide and pilot runbook

- Module: platform
- Agent: build-agent
- Model: sonnet
- Plan: docs/plans/m5-pilot.md, wave 3 (read the K-PLT-062 note)
- Branch: kilo/m5-pilot

## Goal

Write what a store and the person accompanying the pilot need, in French (the users are French grocers; technical commands stay as is): `docs/pilot/install.md` and `docs/pilot/runbook.md`. This plan assigns `docs/pilot/` to build-agent.

## Read first (max 5)

1. CLAUDE.md and docs/specs/mvp-spec.md « Contexte et objectifs » (pilot objectives) and « Plan de livraison » (phase 5)
2. apps/server/README.md and docs/modules/platform.md (installation, backup and restore, fiscal chain, pairing, revoke)
3. docs/plans/post-mvp-checklist.md
4. apps/desktop/src/features/installer/, restore/, settings/ (screen names and wording, to quote them exactly)
5. docs/harness/CI.md (where the builds are)

## Owned paths (may edit)

- docs/pilot/

## Acceptance criteria

1. install.md: prerequisites (machine, PostgreSQL 14+, Node 22), getting the server build, starting it, where the setup token appears, the guided installer step by step (quote the screen names), why two accounts, custom install, reverse proxy and `KILO_TRUST_PROXY`, environment versus `kilo-server.json`, a manual fallback (SQL for the two roles), checks after install, pairing the first register.
2. runbook.md: before opening (sync state, scale, printers), daily routine (sales, receiving with lot and DLC/DDM, labels, Z at any hour), month closure, offline behaviour, backup (command, frequency recommendation, where to keep it; mark as provisional per M5-3) and a restore drill on a blank workstation (server restore plus « Restaurer ce poste »), lot recall procedure, lost or replaced register and signing key (D-F5 flow, provisional), trial dataset (when and why, cannot be undone), revoking a device, daily pilot follow-up sheet (metrics from the spec objectives: queue time, receiving time, label errors, margin, stock gaps; a table to fill), how to report a problem (what to collect: version, technical journal export, screenshots), known limits and the link to the post-MVP checklist.
3. Every command in the docs is run once in this environment (server build, start in setup mode and see the token, backup and restore with PostgreSQL via `scripts/dev-postgres.sh`); fix the doc where reality differs; list in the report what was run.

## Escalate if

- A documented behaviour does not match the code (report; do not edit code).

## Working rules

- Setup: `git fetch origin kilo/m5-pilot && git switch -C $(git branch --show-current) origin/kilo/m5-pilot`, confirm HEAD includes "M5 plan and post-MVP checklist", then `pnpm install --frozen-lockfile`.
- No new dependency (escalate instead). No edit outside the owned paths.
- Fiscal and security questions do not block (human rule 2026-12-16): apply the placeholder named in `docs/plans/post-mvp-checklist.md` and say so in the report.
- Commit on your task branch with `K-<MOD>-<NNN>: <summary>` and these trailers, never push:
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`
  `Claude-Session: https://claude.ai/code/session_01L4vZEWGqTnFgy7ARtbKT54`
- PostgreSQL for tests: `sudo bash scripts/dev-postgres.sh` (or as root), then `KILO_TEST_DATABASE_URL=postgres://kilo_test:kilo_test@localhost:5432/kilo_test`. Playwright: Chromium is preinstalled, never run `playwright install`, pass `--trace off`, set `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium` if needed; check no stale `vite preview` runs before e2e.

## Report

Return the format in docs/harness/templates/agent-report.md, with the commit hash.
