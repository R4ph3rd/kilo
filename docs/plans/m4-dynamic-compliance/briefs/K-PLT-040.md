# Task brief: K-PLT-040 Conformité screen, guided store setup, signer and JET wiring (desktop UI, FISCAL)

- Module: platform. Agent: frontend-builder. Model: sonnet. Plan: docs/plans/m4-dynamic-compliance.md, wave 3. Branch: kilo/m4-dynamic-compliance.

FISCAL: flag every choice in the report.

## Read first
CLAUDE.md, docs/modules/platform.md, docs/modules/design-system.md, docs/design-system/RULES.md, INDEX.md, the plan (K-PLT-040 row, decisions 5 and 8, orchestrator decisions), and the contracts:
- K-PLT-036: `closeMonth`, `closeYear`, `closures()`, `openPeriods()`, `deviceKey()`, errors `month_already_closed`, `missing_z`, `already_closed`, `months_not_closed`, `period_not_ended`, `signer_required`; `KiloConfig.signer`.
- K-PLT-037: `auditChain()` (items with severity blocking or warning).
- K-PLT-038: server archive list and download endpoints (admin).
- K-PLT-039: `storeSetup`, `STORE_SETTING_KEYS`, `defaultLegalMentions`, `store_not_configured`; existing `features/settings/StoreMentions.tsx`.
- K-PLT-041: `recordStart()`, `recordSignIn`, `recordSignOut`, `recordFailedPin`, `reportError`, `duplicateReceipt`, `receiptData` (fingerprint, softwareVersion, copies), `exportRegisterCsv`, `techJournal`.
- K-DSY-014: `AuditCheckRow`.
- `apps/desktop/src/app/services.tsx` (createKilo), `features/auth/`, `features/register/`.

## Owned paths
`apps/desktop/src/` (app/services.tsx, features/auth, features/register, features/settings, a new features/compliance). K-PRC-018 edits features/labels and features/pos/printedLabel.ts in parallel: stay out of those. Own i18n block.

## Requirements
- **Production signer.** `createKilo` in services.tsx gets a `WebCryptoSigner` with a non-extractable ECDSA P-256 key pair generated once and kept in the platform store (IndexedDB on web; the Tauri side may reuse the same web store for now — flag it). Tests keep `SimulatedSigner` or none.
- **JET wiring.** `recordStart()` once at app start; `recordSignIn` / `recordSignOut` / `recordFailedPin` in the auth flow (never the PIN); `reportError` from the error boundary or storage-error path; the registre CSV export goes through `exportRegisterCsv`.
- **Receipt.** The receipt shows the signature fingerprint and software version; a reprint calls `duplicateReceipt` and prints « DUPLICATA n° k ».
- **Conformité screen (manager).** Chain audit with blocking and warning items (`AuditCheckRow`), Z history, month and year closures with close actions and a confirmation dialog (show the refusal reasons in French), the technical journal (filter by kind and date), archive list and download when the server is reachable (offline: a clear notice, nothing blocks).
- **Guided store setup.** After pairing, or at the next manager sign-in while items are missing, a guided form asks for the store name (required) and pre-fills the default legal mentions (receipt footer, VAT mention, returns notice, NF525 software mention) that the manager can change. Until the name is set, a cashier sees « Configuration du magasin incomplète » and the till cannot open.

## Acceptance
`pnpm --filter @kilo/desktop test` with tests for each point, `pnpm -r typecheck`, `pnpm lint`, `pnpm exec prettier --check .`, `pnpm e2e --trace off` stays green (check port 4173 is free with `ps -eo args | grep "[v]ite.js preview"`; stop any server you start). Design-system components only. Before committing, merge origin/kilo/m4-dynamic-compliance and check `git show --stat` lists only your files. Do not push.

## Report
docs/harness/templates/agent-report.md with components used and a FISCAL section.

## Fixed HTTP contract (orchestrator; K-PLT-038 builds it, K-PLT-040 consumes it in parallel)
- `GET /v1/stores/:storeId/archives` (device auth, same as `/v1/stores/:storeId/events`): `200 { archives: [{ month: "YYYY-MM", eventCount, createdAt, manifestSignature }] }`.
- `GET /v1/stores/:storeId/archives/:month` (device auth): `200`, `content-type: application/x-ndjson`, `content-disposition: attachment; filename="kilo-<storeId>-<month>.jsonl"`; first line the manifest, then one event per line. `404` if no archive.
- `GET /v1/stores/:storeId/audit` (device auth): same body as the admin audit route `{ storeId, eventCount, ok, items }`.
- `GET /v1/server-key` (no auth): `200 { publicKeyJwk }`.
- Admin equivalents under `/admin/stores/:storeId/archives[/:month]` with the admin token.

In the desktop, call these through the existing sync client (see features/sync, the device token); offline or 404 shows a notice and never blocks. Tests stub the HTTP layer with this contract.
