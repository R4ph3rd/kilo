# K-PLT-154 Import and phone receipts through the server

- Owner: backend-builder, sonnet, wave 3, after K-PLT-156. Paths: `apps/server/`, `packages/db/`, `docs/modules/platform.md`.

## Deliver

1. PostgreSQL integration tests: a 3,000-product import and 3 years of sales history sync to the server and to a second device with identical state; push batches respect body limits, a cut connection resumes.
2. A receipt made by a device paired as mobile (new sheet, alias, stock) reaches the till's state, and the till recognises the code.
3. Role check: a mobile or receiver identity can create products and receipts but cannot import a catalogue, sales history or opening stock.
4. An older client receiving the new events does not break: state what it does.

## Acceptance

Server suites with `KILO_TEST_DATABASE_URL` set on a local PostgreSQL 16, zero PostgreSQL tests skipped.
