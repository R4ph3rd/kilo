# Task brief: K-PLT-004 App shell built from the design system

- Module: platform (app shell; later modules add features under apps/desktop/src/features/<module>/)
- Agent: frontend-builder
- Model: sonnet
- Plan: docs/plans/m0-foundations.md, wave 3

## Goal

The desktop/web client shell: layout, navigation, routing, i18n, theme, sync indicator, data-access context — all from `@kilo/design-system` — with empty states per section, ready for feature modules.

## Read first

1. CLAUDE.md
2. docs/modules/platform.md
3. packages/core/src/index.ts and packages/db/src/index.ts (contracts from K-PLT-002)

UI reads (mandatory): docs/modules/design-system.md, docs/design-system/RULES.md, docs/design-system/INDEX.md

## Owned paths

`apps/desktop/src/**`, `apps/desktop/e2e/**`, `apps/desktop/index.html`.

## Requirements

- Import styles once: `import '@kilo/design-system/styles.css'`. Use only indexed components and the layout primitives (PageLayout, Stack, Inline, Grid, Panel). No CSS files with raw values in app code; if you need a style, it must be expressed with indexed components or escalated.
- Routing: hash router (works under Tauri, Capacitor and static web). No new router dependency: write a tiny typed hash router in `src/app/router.ts` (useRoute hook + navigate). Sections (SideNav ids): `sale` Vente, `reception` Réception, `stock` Stock, `prices` Prix, `labels` Étiquettes, `register` Registre, `settings` Réglages — match the SideNav default items in the DS if they exist, otherwise pass items. Each section renders an EmptyState placeholder with its French copy.
- TopBar with screen title, store name « Épicerie du Marché » (from settings, placeholder), user, SyncStatus fed by a `SyncContext` (online/offline from `navigator.onLine` + pending count placeholder 0).
- i18n: `src/i18n/fr.ts` dictionary + `t(key, params)` helper + `useT()`; every visible string through it. fr-FR only for now.
- Theme: light default, toggle in Réglages (Toggle component) persisted in localStorage, sets `data-theme` on `<html>`.
- Réglages also shows a link button « Ouvrir le design system » to `/storybook/` (opens in new window/tab; in Tauri use window.open).
- `src/app/services.tsx`: `ServicesProvider` creating an `IndexedDbEventStore` (from `@kilo/db`) once, exposed via `useServices()`; tests use `MemoryEventStore`.
- Tests: Vitest + Testing Library: navigation switches sections, theme toggle persists, offline event updates SyncStatus, `t()` returns keys for missing entries.
- e2e (Playwright, `apps/desktop/e2e/shell.spec.ts`): app loads with title Kilo, clicking each nav item shows its section heading, `/storybook/index.html` responds 200 when the full web build is served (skip that assertion with a clear message if `dist/storybook` is absent).

## Acceptance criteria

1. `pnpm --filter @kilo/desktop test typecheck` exit 0.
2. `pnpm lint` exit 0 (the DS-compliance lint rules apply to app code).
3. `pnpm --filter @kilo/desktop build:web:full && pnpm e2e` exit 0.

## Escalate if

A component, variant or layout primitive is missing from INDEX.md: file a COMPONENT REQUEST in the report and use the closest indexed option meanwhile.

## Report

Commit as `K-PLT-004: app shell` (no push). Agent-report format with the DS components used per screen.
