# Fixes after review round 1

Findings: `docs/reviews/m10-mobile-scan-import-round-1.md`. Each fix starts with a test that fails on the current code.

Principle for two offline devices (F3, F7): Kilo never removes or merges stock by itself, because a sale may already have drawn from it. It shows every case, on every device, until a person settles it. Existing events keep their meaning.

## K-PLT-165 (backend-builder; `packages/db/`, `docs/modules/`)

- F1: every date of an import or opening-stock command must exist in the calendar. Refused with the code used by `validateDelivery` (`bad_expiry_date`). Check every other command of M10 that takes a date, `sales_history` days included.
- F4: an item code resolves to the earliest claim (same order as the other codes: timestamp, then a stable tie-break), whatever the arrival order. Three devices, every arrival order. Test for the unprotected rule at `codes.ts:57`.
- F7: a waiting opening stock completed on two devices is listed (`queries.openingConflicts()`: product, both lots, quantities), nothing removed.
- F9: `reassignCode` takes effect when the device clock is behind the previous assignment.

## K-RCV-021 (backend-builder; same paths, same agent)

- F3: `queries.deliveryIssues(deliveryId?)` returns, for a delivery: active lines without a lot after validation (added or changed elsewhere), several validations of the same delivery with their lots, and concurrent changes of the same line (both kept versions). Stable codes, line and lot ids, devices. Documented in `docs/modules/receiving.md`, with what the person should do in each case.
- An issue can be closed by a person once settled, by an event with author and note, so that the warning does not stay for ever. It changes no stock.

## K-PLT-166 (backend-builder; `packages/core/`, `packages/db/src/kilo/sales-*`)

- F2: the same day and product coming from two chosen files is detected. Identical content (same file twice) and overlap (same day in two files) are reported separately, with the days concerned, and are not added up unless the person says so. A file split by period, without overlap, works as before. Same check against what is already stored.
- F6: a quoted field that runs over several lines and swallows separators is reported with its first line, and the rows it hides are counted. A legitimate multi-line field stays accepted.

## K-PLT-167 (frontend-builder; `apps/desktop/src/`)

- F1: `isoFromFr` refuses a date that does not exist, everywhere it is used, with a message at the field.
- F5: « Décision provisoire » on the import screens where M10-2, M10-7, M10-8 and M10-10 apply, with one sentence saying what is provisional. Same component and wording style as the existing flags.
- F2 (after K-PLT-166): the sales report shows the same file or overlapping days before anything is written, and the choice. Default: not added up.

## K-RCV-022 (frontend-builder; `apps/desktop/src/features/receiving/`)

- F10: codes held in a delivery validated by another device are kept and offered for the next delivery.
- F3, F7 (after K-RCV-021): a warning in the delivery, in the delivery list and on the home of the manager, saying in plain words what happened, the goods and quantities, what to do, and « C'est réglé ».

## K-PLT-168 (build-agent; `CHANGELOG.md`, licence notices)

- F11: M10 entry (update the server first, then every device, then import; import on one device only; catalogue before sales), and the zxing-cpp Apache-2.0 notice shipped with the web, desktop and mobile builds.
