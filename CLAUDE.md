# Kilo (working name)

Point-of-sale, stock, traceability and pricing software for French bulk grocers (epiceries de vrac) and greengrocers (primeurs). Single store, offline-first, desktop app with cloud sync.

Spec of record: `docs/specs/mvp-spec.md` (export of the Claude Doc "Kilo : specs MVP"). When the spec and this file disagree, stop and escalate to the human.

## How work happens here

Main session = orchestrator (Opus). It plans, delegates to subagents, integrates, and never writes product code itself. Subagents cannot spawn subagents, so every escalation goes back to the orchestrator through the report format in `docs/harness/templates/agent-report.md`.

Pipeline: `/plan` -> human approves plan -> `/build` -> `/test` -> `/review` (Opus reviewer) -> human review. Details in `docs/harness/README.md`.

## Stack (assumed, confirm in phase 0)

- Desktop client: Tauri (Electron as fallback), React + TypeScript, Vitest, Playwright
- Local data: SQLite (WAL). Server: Node.js + Fastify + PostgreSQL
- Analytics and reference scoring: Python 3.12 with uv, pandas or polars, pytest
- Monorepo with pnpm workspaces

## Design system (mandatory)

The original hand-off of the system (tokens, bundle, per-component READMEs and previews) is archived read-only in `docs/design-system/source/`. The maintained code lives in `packages/design-system/` and is browsable in Storybook (`pnpm --filter @kilo/design-system storybook`, and at the `/storybook/` route of the web build).


The Kilo design system is built and is the only source of UI. Every UI task starts by reading `docs/modules/design-system.md`, `docs/design-system/RULES.md` and `docs/design-system/INDEX.md`. Screens use indexed components and tokens from `packages/design-system/`. Missing pieces go through a component request to design-system-agent. No hardcoded visual values, no local copies of indexed components. The reviewer treats violations as MAJOR.

## Repo layout

```
apps/desktop/            Tauri + React client (src/ UI, src-tauri/ device I/O)
apps/server/             Fastify sync and back-office API
packages/core/           Pure TypeScript rules: pricing, scoring, GS1 parsing, matching
packages/db/             Schema, migrations, event log, projections
packages/design-system/  Tokens, primitives, composite components
analytics/               Python scripts, fixtures, golden vectors, synthetic data
docs/specs/ docs/modules/ docs/plans/ docs/reviews/ docs/design-system/ docs/harness/
```

## Agent roster and ownership

| Agent | Default model | Owns (may edit) |
| --- | --- | --- |
| orchestrator | opus | docs/plans/, docs/harness/STATUS.md |
| frontend-builder | sonnet | apps/desktop/src/ |
| backend-builder | sonnet | packages/core/, packages/db/, apps/server/, apps/desktop/src-tauri/ |
| build-agent | haiku (sonnet for toolchain changes) | root configs, .github/, scripts/, package manifests |
| analysis-agent | sonnet | analytics/ |
| design-system-agent | sonnet | packages/design-system/, docs/design-system/ (extends the existing system) |
| reviewer | opus | docs/reviews/ (read-only on everything else) |

An agent edits only the paths it owns. Anything else is an escalation.

## Model policy

The orchestrator passes `model` when spawning, which overrides the default above.

- haiku: run commands and summarize output, scaffolding from a given template, renames, formatting, fixture generation, changelog, simple lint fixes
- sonnet: feature implementation, test design, design-system components, Python analysis, toolchain changes
- opus: orchestrator and reviewer only. A builder on opus needs human approval.
- A task that comes back BLOCKED twice is decomposed by the orchestrator before any third attempt.

## Product invariants (the reviewer checks every one)

1. Business writes are append-only events with a hash chain. Tickets and stock events are never updated or deleted. Corrections are new events.
2. A sale never waits on the network. Sale, receiving and label printing work offline.
3. Prices on printed labels and tickets are frozen snapshots. A price change never rewrites history.
4. The scale weight is read and never modified or rounded by software.
5. Price rounding goes up to the store step (0.05 or 0.10 EUR) and the real margin after rounding is at least the target margin.
6. Sales allocate stock to lots by FEFO (earliest expiry first). For bulk bins, sales draw from the lot of the latest bin fill.
7. The dynamic POS grid never reorders while a ticket is open. The pinned zone never moves automatically.
8. Out-of-stock products never take a top slot in the dynamic zone.
9. Packaged-product receiving blocks validation without lot and DLC or DDM.
10. No application path deletes data. No personal customer data in the MVP.

## Conventions

- Money: integer micro-euros (1e-6 EUR) in storage, Decimal types in code. Never floats. Quantities: integer grams or integer milli-units.
- VAT rates as basis points. Food default 5.5 percent.
- UI language fr-FR by default, strings through i18n keys. Currency EUR.
- Timestamps UTC ISO 8601 in storage, Europe/Paris in display.
- Branch per plan: `kilo/<slug>`. One commit per task: `K-<MODULE>-<NNN>: <summary>`.
- Git flow (see `docs/harness/GIT-FLOW.md`): subagents commit on task branches; the orchestrator merges them into the milestone feature branch `kilo/<slug>` and pushes it; feature branches merge into the working branch `claude/vibrant-rubin-wv6b4n`; the working branch is merged into `main` only after the reviewer returns APPROVE. Only the orchestrator pushes or merges.
- Task IDs: `K-<MODULE>-<NNN>` with MODULE in RCV, POS, PRC, ANA, DSY, PLT.
- Every code task ships with tests. Pure rules live in `packages/core` and have golden vectors in `analytics/fixtures/`.
- Performance budgets: add a sale line under 300 ms, ticket validated under 3 s after the last scan.
- Touch targets at least 48 px. Colors and spacing come from design tokens only.

## Glossary

lot (batch), DLC (use-by date), DDM (best-before date), freinte (expected loss), taux de marque (margin divided by selling price excl. VAT), tare (container weight), tremie or bac (bulk bin), FEFO (first expired, first out), GTIN, GS1-128 application identifiers (01 GTIN, 10 lot, 15 and 17 dates, 310x net weight).

## Definition of done

Acceptance criteria of the task met, tests green, typecheck and lint clean, no invariant broken, report delivered in the standard format, reviewer verdict APPROVE, human review requested.

## CI and delivery

`.github/workflows/ci.yml` runs lint, typecheck, unit tests, Python tests and Playwright e2e on every push and pull request. On push to `main` it then builds the Windows desktop app (Tauri), the web app (with Storybook at `/storybook/`), and the Android and iOS apps (Capacitor shell around the web build). See `docs/harness/CI.md`.

## Human gates (the orchestrator stops and asks)

Plan approval. Final review approval. Anything touching the fiscal chain or certification scope. New dependencies. Destructive or irreversible migrations. Hardware model choices. Spec ambiguity that changes behavior.
