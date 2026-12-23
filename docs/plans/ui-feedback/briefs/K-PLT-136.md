# K-PLT-136 — the editor does not resend an old image edit (review round 3, F16), plus the « 1 tickets » plural (F17)

Owner: frontend-builder (apps/desktop/src). First read docs/reviews/ui-feedback-round-3.md (F16, F17 and the probes) and the K-PLT-134/135 API notes in briefs/K-PLT-135.md.

Acceptance:
1. F16: in ProductsTab, `imageEdit` is reset after a successful save. Do it in the simplest way that matches the rest of the editor: keep the editor open with the image marked untouched, or close it. Write two tests:
   - (a) Remove the image and save. A phone photo arrives. Edit the description and save. The phone photo is the image.
   - (b) Pick `desk-1` and save. `phone-9` arrives. Press « Enregistrer » with nothing changed. `phone-9` is the image.
   The existing storefront tests still pass.
2. F17: the Z ticket count is correct in French for 0, 1 and n (« 1 ticket », « 2 tickets »). Use the project's i18n plural mechanism if there is one, otherwise two keys. Add a test.
3. `pnpm --filter @kilo/desktop test && pnpm --filter @kilo/desktop typecheck && pnpm lint` and prettier pass.

Working rules, commit format and report are in docs/plans/ui-feedback.md. Commit as `K-PLT-136: <summary>`. Work only inside your own worktree.
