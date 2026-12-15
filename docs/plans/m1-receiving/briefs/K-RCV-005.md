# Task brief: K-RCV-005 PIN entry on masked Numpad

- Module: receiving (auth UI). Agent: frontend-builder. Model: sonnet. Plan: m1-receiving, wave 4. Brief recorded after the fact (M1 review F14).

## Requirements
Replace the bullets workaround in features/auth/PinPad.tsx with `<Numpad mask allowDecimal={false} maxLength={8}>` in bootstrap, sign-in and change PIN. Focus on mount, Enter submits. Tests: keyboard sign-in, no digits in the DOM, no comma key.

## Acceptance
Desktop test and typecheck, `pnpm lint`, prettier, `pnpm e2e --trace off`: exit 0. Delivered as 5f356fa.
