# K-PLT-157 Sales history in the wizard

- Owner: frontend-builder, sonnet, wave 3, after K-PLT-153 and K-PLT-156. Paths: `apps/desktop/src/`.

## Deliver

1. A sales history step (after the products): file, mapping, dry-run with period, revenue per month and unmatched articles, then import. Usable alone later on.
2. Read-only view « Historique importé », manager only: revenue per month, top products, source and period. Notice: « Ventes de l'ancien logiciel, hors tickets et clôtures Kilo. Conservez vos archives fiscales d'origine. » with the « Décision provisoire » flag used elsewhere.
3. These figures are never added to X, Z or closure screens.

4. Contracts: `docs/modules/platform.md`, section « Sales history import ». Several files in one call (30 MB limit each; explain how to split by period). `stale_plan`: plan again.
5. Order: the wizard proposes the catalogue first, and explains that unmatched sales are linked only by importing the sales files again after the catalogue.
6. Recommend running the import on a back-office device rather than on a register, with the reason in one sentence. A progress bar and a responsive screen while parsing large files.

## Acceptance

Desktop tests with the K-ANA-015 fixtures, typecheck, lint.
