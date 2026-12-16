# Task brief: K-PLT-039b Desktop follow-up of the store-setup and role changes

- Module: platform. Agent: frontend-builder. Model: sonnet. Plan: docs/plans/m4-dynamic-compliance.md, wave 1 follow-up. Branch: kilo/m4-dynamic-compliance.

## Context
Wave 1 changed two db rules that the desktop tests and e2e did not expect:
- K-PLT-039: `completeSale` throws `store_not_configured` until `store.name` is set (`kilo.queries.storeSetup()`, `defaultLegalMentions()`, keys in `packages/core/src/pos/store-setup.ts`). A blank store name is refused.
- K-PRC-015: `fillContainer` requires the `receive` action (receiver or manager).
Today `pnpm --filter @kilo/desktop test` has 22 failures (sales without a store name, one « unknown role cannot receive » in RegisterScreen.test.tsx) and `pnpm e2e --trace off` has 5.

## Owned paths
`apps/desktop/src/`, `apps/desktop/e2e/`.

## Requirements
- Test rigs and e2e helpers set a store name where a store is set up (the realistic path: the manager saves it in Settings during setup in e2e; a seeded setting in unit rigs). Do not weaken any assertion.
- Remove the receipt fallback name (`apps/desktop/src/features/pos/model.ts` `t('app.store')` fallback and its « Épicerie du Marché » i18n use for receipts). A receipt is never built without the store name.
- At the till, a `store_not_configured` error shows a clear message (« Configuration du magasin incomplète : le gérant doit saisir le nom du magasin dans Réglages. ») instead of a generic error. The full guided setup is K-PLT-040 (wave 3); keep this minimal.
- RegisterScreen test: run the bin fill as a role allowed to receive.

## Acceptance
`pnpm --filter @kilo/desktop test` and `pnpm e2e --trace off` all green (check no other preview server holds port 4173 first; stop any you start), `pnpm -r typecheck`, `pnpm lint`, `pnpm exec prettier --check .`. Before committing, merge origin/kilo/m4-dynamic-compliance and check `git show --stat` lists only your files. Do not push.

## Report
docs/harness/templates/agent-report.md.
