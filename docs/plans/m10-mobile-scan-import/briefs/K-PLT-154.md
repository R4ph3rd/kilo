# K-PLT-154 Import and phone receipts through the server

- Owner: backend-builder, sonnet, wave 3, after K-PLT-156. Paths: `apps/server/`, `packages/db/`, `docs/modules/platform.md`.

## Deliver

1. PostgreSQL integration tests: a 3,000-product import and 3 years of sales history sync to the server and to a second device with identical state; push batches respect body limits, a cut connection resumes.
2. A receipt made by a device paired as mobile (new sheet, alias, stock) reaches the till's state, and the till recognises the code.
3. Role check: a mobile or receiver identity can create products and receipts but cannot import a catalogue, sales history or opening stock.
4. An older client receiving the new events does not break: state what it does.

5. Volume through the server: a pull page is 500 events, up to about 27 MB with sales history. Cap pull pages by bytes too (contract kept for older clients). Measure push, ingest and pull of 3 years of history with PostgreSQL, and check that a phone paired as mobile is not blocked by it: report the size it downloads and propose, without building it, a way to spare it if it exceeds 10 MB.
6. Backup and restore (server scripts), archive build of the month of the import, and the audit accept `code_alias.reassigned`, `delivery.line_cancelled`, `external_ref.linked`, `stock.opening_pending`, `stock.moved` with reason `opening`, and `sales_history.imported`.
7. Two devices: a line removed on the phone while the till validates the delivery. The lots received stay visible in the receiving register and recalls, consistent with stock.

## Acceptance

Server suites with `KILO_TEST_DATABASE_URL` set on a local PostgreSQL 16, zero PostgreSQL tests skipped.
