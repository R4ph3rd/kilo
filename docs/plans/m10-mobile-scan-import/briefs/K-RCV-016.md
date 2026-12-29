# K-RCV-016 Undo and complete a scanned line (done together with K-RCV-013 and K-RCV-014)

- Owner: frontend-builder, sonnet, wave 3, after K-RCV-015, K-DSY-040, K-PLT-160. Paths: `apps/desktop/src/`, `apps/desktop/e2e/`.

## Deliver

1. « Annuler » on the last automatic add, in the overlay and in the workspace; « Supprimer » on every line of an open delivery (cards and table), with a confirmation only for a line entered by hand.
2. Quantity field and missing fields of `ReceptionLine`; the reused-price mark uses `note`.
3. K-RCV-014: from a known line, « Ce n'est pas le bon produit » corrects the code (`reassignCode`) and moves the open line to the right product. Manager list of duplicate codes (`duplicateCodes()`) with resolution: `reassignCode` for supplier codes, new item code for weighing codes.
4. K-RCV-013 as in its brief.

## Acceptance

Desktop tests, typecheck, lint, receiving and m1 e2e.
