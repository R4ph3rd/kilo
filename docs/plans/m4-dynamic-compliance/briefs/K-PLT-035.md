# Task brief: K-PLT-035 Fiscal contracts: closures, grand totals, signatures, duplicates, JET (core, FISCAL)

- Module: platform. Agent: backend-builder. Model: sonnet. Plan: docs/plans/m4-dynamic-compliance.md, wave 1. Branch: kilo/m4-dynamic-compliance.

FISCAL: this task touches the fiscal chain. Flag every choice in the report.

## Read first
CLAUDE.md, docs/modules/platform.md, the plan (K-PLT-035 row, risks "NF525", decisions 1 to 3 and 8), packages/core/src/events/ (types.ts, payload.ts: `day.closed`, `month.closed`), packages/core/src/pos/closing.ts, analytics/fixtures/closing_vectors.json once K-ANA-005 lands (in parallel; start with the shapes in its brief docs/plans/m4-dynamic-compliance/briefs/K-ANA-005.md).

## Owned paths
`packages/core/`.

## Requirements
- Additive event types, each with a payload guard; older events stay valid:
  - `month.closed`: add optional VAT totals per rate, totals per payment method, counts, perpetual grand totals, signature fields;
  - `year.closed` (calendar year), same shape;
  - `day.closed`: optional perpetual grand totals and signature fields;
  - `device.key_registered { deviceId, publicKeyJwk, algorithm: 'ECDSA-P256-SHA256' }`;
  - `ticket.duplicated { saleId, copyNumber }`;
  - `archive.created { period, eventCount, firstHash, lastHash, manifestHash, signature }`;
  - `tech.event { kind, detail? }` for the technical events journal (kinds: sign_in, sign_out, pin_failed, closure, archive, export, settings_changed, software_version, error).
  - Ticket and refund signature fields as optional additions to the sale and refund events.
- Pure functions: perpetual grand totals (running, never reset), month and year totals from Z totals and from tickets and refunds (reproduce `closing_vectors.json`), canonical serialisation (stable key order, integers only) of tickets, refunds and closures.
- `Signer` / `Verifier` port in `packages/core/src/devices/` using WebCrypto ECDSA P-256 SHA-256 (`globalThis.crypto.subtle`, no dependency), a key-pair generator (non-extractable private key), public key as JWK, and a deterministic simulator for tests. Signature input = canonical bytes of the record plus the previous signature (chain).

## Acceptance
`pnpm --filter @kilo/core test`: closing vectors reproduced exactly; sign then verify; a changed byte, a changed previous signature, or another key fails verification; payload guards accept old and new shapes and reject malformed ones. Plus `pnpm -r typecheck`, `pnpm lint`, `pnpm exec prettier --check .`. Before committing, merge origin/kilo/m4-dynamic-compliance and check `git show --stat` lists only your files. Do not push.

## Report
docs/harness/templates/agent-report.md, with a FISCAL section listing each choice.
