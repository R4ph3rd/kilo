# K-PLT-155 End to end

- Owner: frontend-builder, sonnet, wave 4. Paths: `apps/desktop/e2e/`, `apps/desktop/src/` (K-PLT-164 only).

## Deliver

Playwright, 390 px, Chromium fake camera fed by generated video of real symbols: known EAN adds a line, unknown QR creates a sheet, unknown code linked to an existing product, GS1-128 with lot and date needs no typing, all offline; second receipt recognises each code. Then import of the K-ANA-015 catalogue, stock and sales history; scan of an imported product; Z of the day unchanged by the history.

Also, first, a small change in `apps/desktop/src/` (K-PLT-164, own commit): use the `outdated` state of `TopBar` and `SyncStatus` (K-DSY-042) in place of the « syncing » workaround of `shownSyncState`. On the sale screen the `UpdateNotice` banner is not shown, so that no tile moves (the top bar state is enough); it stays on the other screens. Test that the tiles do not move when the state changes during an open ticket.

More scenarios: undo of an automatic add; « Ce n'est pas le bon produit »; a hand-scanner burst while a line is open (K-RCV-017); a repeated stock row and an ambiguous date in the wizard; the wizard at 390 px without overflow. Wait 500 ms after a click before a screenshot, or use reduced motion.

## Acceptance

Full e2e suite green, run twice.
