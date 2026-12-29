# K-PLT-153 Import wizard

- Owner: frontend-builder, sonnet, wave 3, after K-PLT-151 and K-ANA-015. Paths: `apps/desktop/src/`.

## Deliver

1. Gestion, manager only: « Importer depuis GeskoPro ou un autre logiciel ». Steps: files, column mapping, preview, dry-run report, import, result.
2. Files are read locally and never uploaded or kept. An XLSX file gets a message explaining the CSV export and warning about leading zeros.
3. Mapping prefilled by `suggestMapping`, sample values shown, required fields marked. The mapping can be reused for the next file.
4. The report lists create, update, unchanged, conflicts, rejected lines with their line number, exportable as CSV. Conflicts are resolved one by one, never silently. No write before « Importer ».
5. Progress, safe resume, result, and the « à compléter » lists: opening stock without lot or date, allergens not given.
6. Blocked while a ticket is open. A warning recommends a backup and an up-to-date app on every device first.

## Acceptance

Desktop tests with the K-ANA-015 fixtures, typecheck, lint.
