# K-DSY-038 Phone layout and scan overlay

- Owner: design-system-agent, sonnet, wave 1. Paths: `packages/design-system/`, `docs/design-system/` (not `source/`).
- Evidence: at 390 px the receiving screen is about 610 px wide. The side rail takes 90 px, the header overflows, form fields are clipped, the line table needs sideways scrolling.

## Deliver

1. Shell on narrow screens (below an existing breakpoint token, or a new one documented in RULES): rail becomes a bottom bar (hidden when there is one section only), header wraps or truncates without overflow. Reuse the existing shell component and its props; desktop and tablet rendering unchanged.
2. Fields, segmented controls and `StepIndicator` never exceed their container at 360 px.
3. `ReceptionLine` (or a sibling in the same family): card form for narrow screens showing product, packs, lot, DLC/DDM, origin, price and the edit action.
4. `ScanOverlay`, built on `CameraPreview`: reticle, status (searching, recognised, unknown, error), last result, torch toggle (hidden when unavailable), close, manual entry action, a slot for the running line count. Presentational only: no decoding. Not colour-only, `aria-live` result, reduced motion respected.
5. Stories at 360 and 390 px, tests, INDEX and RULES updated. Touch targets at least 48 px, tokens only.

## Acceptance

`pnpm --filter @kilo/design-system test`, typecheck, lint, Storybook build. Check in Chromium at 360, 390 and 1280 px that `scrollWidth <= clientWidth`.
