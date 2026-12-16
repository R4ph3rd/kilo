# Task brief: K-PLT-043 Fiscal fields on the ticket document (core, FISCAL)

- Module: platform. Agent: backend-builder. Model: sonnet. Plan: docs/plans/m4-dynamic-compliance.md (follow-up of K-PLT-040). Branch: kilo/m4-dynamic-compliance.

## Problem
`TicketDocument` (`packages/core/src/devices/ticket-document.ts`) has no fields for the signature fingerprint, the software version, the duplicate number or the legal mentions, so the desktop pushes them into `footer` for the hardware printer.

## Owned paths
`packages/core/` (devices/ticket-document.ts and its builders and renderers, with tests), `packages/db/` only if a builder lives there, `apps/desktop/src-tauri/` only if the printer driver formats the document.

## Requirements
- Additive optional fields: `fiscal?: { fingerprint: string | null; softwareVersion: string }`, `duplicate?: { copyNumber: number }`, `legalMentions?: string[]` (or the existing name if one exists). The text renderer (ESC/POS or plain, whichever core has) prints, in this order after the totals: legal mentions, « Signature : XXXXXXXX · Kilo version x.y.z », and a prominent « DUPLICATA n° k » at the top when `duplicate` is set.
- Old documents without these fields render exactly as before (test).

## Acceptance
`pnpm --filter @kilo/core test`, `pnpm --filter @kilo/db test`, `pnpm -r typecheck`, `pnpm lint`, `pnpm exec prettier --check .`; desktop tests stay green. Before committing, merge origin/kilo/m4-dynamic-compliance and check `git show --stat`. Do not push. Report the exact type and a FISCAL note.
