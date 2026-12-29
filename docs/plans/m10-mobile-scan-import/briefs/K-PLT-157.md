# K-PLT-157 Sales history in the wizard

- Owner: frontend-builder, sonnet, wave 3, after K-PLT-153 and K-PLT-156. Paths: `apps/desktop/src/`.

## Deliver

1. A sales history step (after the products): file, mapping, dry-run with period, revenue per month and unmatched articles, then import. Usable alone later on.
2. Read-only view « Historique importé », manager only: revenue per month, top products, source and period. Notice: « Ventes de l'ancien logiciel, hors tickets et clôtures Kilo. Conservez vos archives fiscales d'origine. » with the « Décision provisoire » flag used elsewhere.
3. These figures are never added to X, Z or closure screens.

## Acceptance

Desktop tests with the K-ANA-015 fixtures, typecheck, lint.
