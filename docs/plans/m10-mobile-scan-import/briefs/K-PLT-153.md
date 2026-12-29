# K-PLT-153 Import wizard

- Owner: frontend-builder, sonnet, wave 3, after K-PLT-151 and K-ANA-015. Paths: `apps/desktop/src/`.

## Deliver

1. Gestion, manager only: « Importer depuis GeskoPro ou un autre logiciel ». Steps: files, column mapping, preview, dry-run report, import, result.
2. Files are read locally and never uploaded or kept. An XLSX file gets a message explaining the CSV export and warning about leading zeros.
3. Mapping prefilled by `suggestMapping`, sample values shown, required fields marked. The mapping can be reused for the next file.
4. The report lists create, update, unchanged, conflicts, rejected lines with their line number, exportable as CSV. Conflicts are resolved one by one, never silently. No write before « Importer ».
5. Progress, safe resume, result, and the « à compléter » lists: opening stock without lot or date, allergens not given.
6. Blocked while a ticket is open. A warning recommends a backup and an up-to-date app on every device first.

7. Contracts: `docs/modules/platform.md`, section « Catalogue import and opening stock ». A stale plan or `complete: false`: plan again, then apply.
8. Defaults applied by the import (VAT 5.5 %, category « À classer », type) are shown as such in the report with their number of products; the person confirms them. A default VAT rate is never silent.
9. `allergensUnknown` reads « Allergènes non renseignés » on every desktop screen that shows allergens, never an empty list. The « à compléter » list lets the manager fill them in (command of K-PLT-156, item 10).
10. Before the import, say: update the server and every device first; import on one device only. Re-running an old file puts its old prices back: the report shows these price changes apart.
11. Depends on K-PLT-156 too.

## Acceptance

Desktop tests with the K-ANA-015 fixtures, typecheck, lint.
