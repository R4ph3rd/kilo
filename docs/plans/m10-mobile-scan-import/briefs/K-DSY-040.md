# K-DSY-040 Receiving line: note, removal, quantity

- Owner: design-system-agent, sonnet, wave 3. Paths: `packages/design-system/`, `docs/design-system/` (not `source/`).

## Deliver

1. `ReceptionLineCard`: `note?: string` (for example « Prix de la dernière réception ») and `onRemove?: () => void` with an accessible name « Supprimer : {product} », separate from the edit action, 48 px.
2. `ReceptionLine` (the line editor): an optional quantity field, weight or pieces per pack, shown when the reference has no pack size and the code carries no weight. Value and callback follow the component's existing conventions (integer grams or units, no float). No change when the prop is absent.
3. Fields marked as missing: a `missing?` list on `ReceptionLine` highlights the fields still to enter, with text and not colour only, and moves the focus to the first one. `origin` is included.
4. Stories at 390 px, tests, INDEX updated.

## Acceptance

Design-system tests, typecheck, lint. No breaking prop change: `pnpm --filter @kilo/desktop typecheck` passes.
