# Task brief: K-PLT-034 M2 review round 3 follow-ups in db

- Module: platform. Agent: backend-builder. Model: sonnet. Plan: docs/plans/m3-pricing-labels.md, wave 1. Branch: kilo/m3-pricing-labels. FISCAL scope: only what is listed.

## Goal
Close the db-side MINOR findings carried from M2 review round 3.

## Read first
1. CLAUDE.md
2. docs/reviews/m2-checkout-round-3.md (R3-F1, R3-F2, R3-F6)
3. docs/plans/m2-checkout.md ("Human decisions … round 1", "Review round 2 fixes" contract)
4. packages/db/src/kilo/pos-commands.ts (abandonTicket, recoverOpenTicket), packages/db/src/kilo/day.ts

## Owned paths
`packages/db/`, `packages/core/` (only if a payload guard needs it).

## Requirements
- R3-F1: `abandonTicket` refuses (returns the existing outcome without writing, or throws `duplicate_ticket`; choose and document) an id that was already sold. Test with a sold ticket id.
- R3-F2: a recovered ticket is never dated on a business day earlier than the last closed day of the device; it falls back to the current business day. Test reproducing the reviewer's probe Q1 (closures must stay in order).
- R3-F6: compare `openedAt` with now as parsed instants, not strings; an empty or unparsable `openedAt` falls back to recovery time (the ticket is still recorded). Tests.

## Acceptance
`pnpm --filter @kilo/db test`, `pnpm --filter @kilo/desktop test`, `pnpm -r typecheck`, `pnpm lint`, `pnpm exec prettier --check .`.

## Report
docs/harness/templates/agent-report.md
