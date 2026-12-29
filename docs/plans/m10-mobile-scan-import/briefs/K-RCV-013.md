# K-RCV-013 Receiving on a phone

- Owner: frontend-builder, sonnet, wave 3, after K-RCV-012. Paths: `apps/desktop/src/`, `apps/desktop/e2e/`.

## Deliver

1. The whole mobile path (pairing, deliveries, supplier, scan, new sheet, line, validation) has no horizontal overflow at 360 and 390 px. Lines use the card form.
2. « Nouveau produit » no longer leads a phone to « Accès réservé au gérant »: hidden, or replaced by the sheet the receiver may create.
3. « Se déconnecter » on a phone unpairs the device: it says so and asks for confirmation; it warns when events are not yet synced.
4. The number of receipts still to sync is visible. `navigator.storage.persist()` is requested, refusal tolerated.

## Acceptance

Desktop tests, e2e at 390 px with an overflow assertion on every step, screenshots delivered to the orchestrator.
