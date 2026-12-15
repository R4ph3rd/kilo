# Task brief: K-DSY-003 Totals equal displayed lines in production, input bounds, lint wording

- Module: design-system. Agent: design-system-agent. Model: sonnet. Plan: m0-foundations, review round 2.
- Closes: round 2 F5, F10, F8 (RULES/INDEX wording only).

## Read first
docs/reviews/m0-foundations-round-2.md (F5, F8, F10), docs/design-system/RULES.md, INDEX.md, packages/design-system/src/components/{DayClose,TicketPanel,PaymentPanel,WeighingLabel,eur}.

## Owned paths
`packages/design-system/**`, `docs/design-system/**`.

## Requirements
- F5: DayClose and TicketPanel compute totals from the cent-rounded displayed amounts (sum of `microsToCents(line)`), so the displayed total always equals the sum of displayed lines, in dev AND production (keep the dev assertion as a warning or remove it); test with `import.meta.env.PROD` stubbed true and unaligned inputs.
- F10: `parseCents` caps input length (max 9 integer digits, 2 decimals) and the Numpad stops accepting more digits; PaymentPanel never throws on any keypad sequence (test a 17-digit entry). WeighingLabel throws a clear RangeError when `itemCode` is not exactly 5 digits (test).
- F8 wording: RULES R-A4 lint coverage note updated to what the lint actually checks (it does not yet catch `<dialog>`, rem/em, named colours, string concatenation px); the INDEX « always equals » claim corrected to match the new behaviour.

## Acceptance
`pnpm --filter @kilo/design-system test`, `... typecheck`, `STORYBOOK_OUT=/tmp/sb4 pnpm --filter @kilo/design-system build-storybook`, `pnpm lint`, prettier check exit 0 (separately).

## Report
Commit `K-DSY-003: production-safe totals, input bounds, rule wording` (no push). Agent-report format.
