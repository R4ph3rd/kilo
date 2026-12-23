# K-PLT-135 — review round 2, F11 (UI), after K-PLT-134

Owner frontend-builder. Read docs/reviews/ui-feedback-round-2.md: the findings it closes, the probes, and its row in the "Fix tasks" table. That row's scope and acceptance command are this brief's acceptance criteria. Also read decision U6 in docs/plans/ui-feedback.md: the latest write wins, and an explicit removal counts as a write. After this round, a save that never touched the image is not a removal.

Rules:
- Events stay append-only and changes stay additive. Invariants 1 and 10 still hold.
- No hardcoded visual values.
- i18n keys go in fr.ts.
- Prettier and `pnpm lint` must be green.
- e2e, where the row names specs: run them with a unique port, a config copy outside the repo, `reuseExistingServer: false`, `VITE_KILO_SIM=1`, `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium` and `--trace off`.
- PostgreSQL is running locally. Set both `KILO_TEST_DATABASE_URL` and `KILO_TEST_ADMIN_DATABASE_URL` as in scripts/dev-postgres.sh.

Working rules, commit format and report: docs/plans/ui-feedback.md. Commit `K-PLT-135: <summary>`. Work only inside your own worktree.

API from K-PLT-134 (merged):
- To remove an image, call `kilo.saveProductOnline({ productId, published, description?, featured?, sortRank?, imageRemoved: true })` without `imageId`.
- To pick an image, send `imageId` only.
- To keep the image, send neither.
- `queries.storefrontProducts()` returns the effective `imageId` and never `imageRemoved`.
- The editor must track whether the user touched the image: picked, removed or untouched.
