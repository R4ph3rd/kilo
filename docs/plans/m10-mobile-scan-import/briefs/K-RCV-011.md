# K-RCV-011 Decoder: every supplier code gives a stable key

- Owner: backend-builder, sonnet, wave 1. Module: receiving.
- Paths: `packages/core/`, `docs/modules/receiving.md`.

## Deliver (`packages/core/src/receiving/`)

1. GS1 Digital Link URLs (`https://<any host>/01/<gtin>[/10/<lot>][?17=...&3103=...]`): GTIN, lot, dates and weight extracted, check digit verified. Any other URL stays a proprietary QR.
2. AIs 240, 241, 250, 251, 400 to 427, 710 to 716 and 90 to 99 are parsed and ignored (or exposed) instead of rejecting a scan whose GTIN was read. A truly unknown AI after a valid GTIN keeps the GTIN with a warning; it never invents a lot or a date.
3. A leading raw GS (0x1D) without symbology prefix is GS1.
4. `10-ABC` and similar proprietary text without GS1 evidence is not read as lot `-ABC`. State the rule chosen in the module doc.
5. QR text up to 512 characters, accents allowed; control characters still refused.
6. New pure function `aliasKey(decoded): { key: string; codeType: CodeType } | null`: the stable identity to remember for a scan. GTIN-14 when there is one. The raw text for a QR or proprietary code. The 13-digit body for an in-store EAN-13 beginning with 2 when used in receiving (for a weighed layout: the item part, amount excluded). GS1 without GTIN: the stable company or product AIs (240, 241, 91 to 99) when present, otherwise null, because a lot or date is never an identity. `CodeType` gains values only if the type allows it additively.
7. Prefix-2 behaviour at the till (weighed labels) is unchanged.

## Acceptance

`pnpm --filter @kilo/core test`, typecheck and lint; one test per item above; existing vectors unchanged unless a vector encodes a behaviour listed here (list each).
