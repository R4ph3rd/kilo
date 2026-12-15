# Task brief: K-DSY-005 Numpad mask, integer mode, keyboard entry

- Module: design-system. Agent: design-system-agent. Model: sonnet. Plan: m1-receiving, wave 4 (component request from K-RCV-004). Brief recorded after the fact (M1 review F14); the request was sent in the spawn prompt.

## Requirements
`mask` (bullets, the accessible label gives the count, never the digits), `allowDecimal` (default true; false hides the comma key and keeps the grid balanced), `maxLength`, physical keyboard (digits, Backspace, Enter calls `onSubmit`, comma/period only when decimals are allowed). Additive. Stories MaskedPin and IntegerOnly, tests, INDEX row.

## Acceptance
Design-system test, typecheck and storybook build, `pnpm lint`, prettier: exit 0. Delivered as f179bcf.
