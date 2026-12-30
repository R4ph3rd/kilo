# Minor fixes after review round 2 (APPROVE)

Findings: `docs/reviews/m10-mobile-scan-import-round-2.md`.

- K-RCV-024 (backend-builder; `packages/db/`, `docs/modules/receiving.md`): N3, a line removed on one device and validated on another is a case like the others (`line_removed_but_stocked`), listed and closable; N6, a test for the date comparison in `stockedLots` that fails without it.
- K-RCV-025 (frontend-builder; `apps/desktop/src/`): N1, ask only for the delivery on screen, and the list and summary do not recompute on each write of an open delivery; N4, « Retour aux réceptions » opens nothing by itself, and an open delivery never offers « C'est réglé »; then N3 on screen, replacing the old warning.
- K-PLT-174 (build-agent; `scripts/`, `CHANGELOG.md`): N2, the notice test builds into its own temporary folder and never touches `apps/desktop/dist`; N5, the changelog says that another source name doubles the waiting stock only.
- N7 and N8 go to the checklist.
