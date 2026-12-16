# M4 Dynamic register and compliance: human review packet

The automated review gave **APPROVE** in round 4 (`docs/reviews/m4-dynamic-compliance-round-4.md`), after you allowed the review and fix loop to continue past three rounds. Earlier rounds asked for changes:

- **Round 1:** 1 BLOCKER, 3 MAJOR, 6 MINOR, 1 NIT. The out-of-stock tile kept its dynamic slot, a failed archive was never retried, a second register's month was not archived, and stripping every signature still passed the audit.
- **Round 2:** 1 BLOCKER. An out-of-stock product caused by another register's synced sales kept its slot.
- **Round 3:** 1 BLOCKER, 1 MAJOR. The grid frozen at ticket open brought that tile back, and the new tests did not catch it.

All are fixed with tests. The reviewer re-ran its own probes on each fix and broke the code on purpose to check that the tests catch it.

## What M4 delivers

### Dynamic register
- The till's dynamic zone shows 12 to 18 tiles computed from the last 14 days of sales, recent deliveries and approaching use-by dates. Each tile has a reason chip: « Top ventes », « Nouvel arrivage » or « À écouler ».
- The grid is recomputed when the register opens, after a validated delivery, every night, and when a product of the grid runs out. It never moves while a ticket is open.
- An out-of-stock product never takes a slot, even when another register sold the last units.
- Low stock shows a badge.
- Out-of-stock products are greyed « Rupture » in the catalogue and ask for a confirmation before sale.
- Retours shows the stock-check marker you asked for in M3.
- The manager tunes the weights, the zone size, the thresholds and the low-stock rule in Réglages « Caisse dynamique », with validation and a reset. Low-stock thresholds can also be set per product.

### Fiscal chain (NF525-oriented)
- **Signing key:** each register has its own signing key, which cannot be exported, and signs every ticket, refund and closure.
- **Grand totals:** perpetual grand totals that never reset are carried on every ticket, refund and closure.
- **Closures:**
  - a daily Z at any hour;
  - month and year closures, signed, on the Conformité screen with a confirmation;
  - a period can only be closed once it is over;
  - a late Z after the month is closed is refused.
- **Receipts:** each receipt shows a signature code, « Kilo version 0.4.0 » and the legal mentions. A reprint is « DUPLICATA n° k » and reproduces the header and mentions in force at the sale.
- **Technical journal (JET):** records sign-ins and sign-outs, wrong PINs (never the PIN itself), closures, exports, archives, settings changes, software version, errors, audits and signing-key replacements.
- **Chain audit:** on the register (manager) and on the server, in French. It checks:
  - that no event was altered, removed or reordered;
  - unbroken ticket numbers;
  - the signatures;
  - every total;
  - the journal;
  - that corrections are traced.

  Any unsigned record blocks the audit.
- **Monthly archives:** each register gets a signed archive per month, built by the server, stored so it can never be changed, and downloadable from Conformité.
- **Offline archive check:** `pnpm --filter @kilo/server verify-archive <file> --key <server-key.json>` returns:

  | Exit code | Meaning |
  | --- | --- |
  | 0 | valid, from our server |
  | 3 | intact, origin not checked (no key given) |
  | 1 | invalid |
  | 2 | usage error |

- **Missing signing key:** the till, Retours and Clôture are locked with « Caisse bloquée : clé de signature indisponible ». A manager can create a new key from Conformité, and the replacement is journaled.

### Store setup
The store name is required before any sale. A guided form in Réglages proposes default legal mentions you can edit: thank-you line, VAT mention, food returns notice and software mention. Address, SIRET and VAT number are asked but don't block.

### Prices up to date everywhere
- A price change queues reprints of the printed, unsold labels under « Étiquettes à remplacer ».
- An old weighed label scanned at the till is charged at the current price, with « Étiquette périmée : prix actuel appliqué ».
- A new product's review card shows « aucun » as its old price.

### Toolchain fixes found on the way
- The built server could not start under Node; it now does, and CI checks it.
- Tests no longer depend on a compiled core.
- The version comes from one place, `0.4.0`.

## Acceptance (plan exit criteria)

| Criterion | Evidence |
| --- | --- |
| Dynamic zone with reasons, never an out-of-stock product | e2e M4 (a); `DynamicZone.test.tsx`, including the two-register cases |
| Delivery during a ticket changes nothing until it closes | e2e M4 (b); invariant 7 property test |
| Month of daily Z, month closure, archive, audit clean, signed receipt, DUPLICATA | e2e M4 (c) |
| Store without a name cannot sell until setup | e2e M4 (d) |
| Price change queues reprints, outdated label charged at the current price | e2e M4 (e) |
| Lot recall in under 30 s | e2e M4 (f), about 130 ms |
| Tampering detected (edit, delete, reorder, forged or stripped signature, broken totals, forged archive) | core, db and server audit and archive tests; the reviewer's probes |

Last full run, on the approved commit:

| Check | Result |
| --- | --- |
| Lint, typecheck, format, build | clean |
| Core | 645 passed |
| Design system | 372 passed |
| Data layer | 447 passed, 1 skipped (needs a generated year file, as since M2) |
| Server, with PostgreSQL | 262 passed |
| Desktop | 292 passed |
| Python | 147 passed |
| e2e | 25 passed |
| `cargo check` | clean |

Reference values for pricing, scoring, closing and checkout regenerate identically. Details are in `docs/reviews/m4-dynamic-compliance-test.md`.

## How to try it

1. Start PostgreSQL, start the server, pair a register and open the desktop app with `?sim=1`, as in the M2 packet:
   - `scripts/dev-postgres.sh`
   - `pnpm --filter @kilo/server dev`
   - `pnpm --filter @kilo/server pair --store demo`
   - `pnpm --filter @kilo/desktop dev`
2. On first manager sign-in, the guided setup asks for the store name and shows the default mentions.
3. **Caisse:** the dynamic zone sits above the pinned zone. Run a product down to zero with an inventory count: it leaves the zone, unless a ticket is open, in which case it leaves when the ticket ends.
4. **Réglages → Caisse dynamique:** change the weights or the zone size.
5. **Conformité (manager):**
   - run the audit;
   - close days, then a past month;
   - read the technical journal;
   - download an archive.

   Verify the archive with `pnpm --filter @kilo/server verify-archive <file> --key <key.json>`, using the key from `GET /v1/server-key`.
6. **Retours:** « Imprimer un duplicata » prints « DUPLICATA n° 1 ».
7. **Prix:** change a price; **Étiquettes** lists the labels to replace. Scan an old weighed label at the till.

## Invariants

All 10 were checked by the reviewer on the approved commit (round 4, Invariants table).

- **Invariant 7** (no change during a ticket) and **invariant 8** (no out-of-stock product in a top slot) meet here. A product that runs out while a ticket is open keeps its slot, greyed « Rupture », until the ticket ends. It is never added to the zone, and it leaves as soon as the ticket ends.
- **Invariant 2:** no sale waits on the network. The archive is built on the server and never blocks a sync.

## Left open (non-blocking)

- **R3-F3 (MINOR):** a key replacement is journaled under the next user who acts, not the manager who confirmed it. It depends on question 4.
- **R3-F4 (NIT):** the new database index blocks writes while it builds on a large history.
- **R2-F3 (NIT):** archives copied by migration 0004 keep the old scope. There are no production archives yet.
- **Audit speed:** the speed test (a month of 6,000 tickets in under 5 s) passes in about 3.3 s alone, but went over 5 s when many test suites ran at once. Watch it in CI.

## Decisions I took to keep moving (NF525-strict, each reversible)

| # | Decision |
| --- | --- |
| D-F3 | One archive per register and month. |
| D-F4 | No legacy exception: every ticket, refund and closure must be signed. There is no production data yet. |
| D-F5 | Without a signing key, the till, Retours and Clôture are locked. A manager creates a new key from Conformité. |
| D-F6 | Version `0.4.0` on receipts and in the journal, taken from the root `package.json`. |
| D-F9 | `verify-archive` without the server key exits 3, « origine non vérifiée ». |
| Plan decision 4 | An outdated weighed label is charged at the current price, with a warning. |
| Weights | The dynamic scoring weights need not sum to 1. |

## Questions for you (fiscal and NF525)

1. **Closures:** the fiscal year is the calendar year. A month closes only once it is over and needs a Z for every day with sales. A year needs its 12 months closed, empty ones included. A late Z after the month closure is refused. OK?
2. **Signatures:**
   - one ECDSA P-256 key per register, with no recovery if it is lost;
   - one signature chain for tickets and refunds, and a separate one for closures;
   - 8-character codes on receipts.

   These formats should be confirmed with the certification body (Infocert). Do you have the NF525 reference document?
3. **D-F4:** no unsigned record is ever accepted. OK?
4. **Key replacement:** today any manager can do it after one confirmation, and it is journaled. Should the confirming manager be recorded by name, and should a second person approve?
5. **The technical journal** is chained but not signed, and has no closure or archive of its own. Is that enough, or should it be signed and archived like sales?
6. **Archives:**
   - D-F3, one per register and month: OK?
   - The server's private key is stored unencrypted in PostgreSQL, with no rotation. Do you want encryption at rest or a key service?
   - How long must archives be kept?
7. **D-F9:** is the offline check procedure, with exit 3 when no key is given, acceptable?
8. **Version scheme:** certification needs a precise version on receipts. Keep `0.4.0`-style versions per milestone, or another scheme?
9. **Duplicates:** every reprint is a numbered duplicate with the mentions in force at the sale. OK?
10. **Grand totals per register:** a register's net can go below zero after refunding another register's sale. OK?
11. **Outdated weighed label:** the current price can be higher than the printed price. Keep charging the current price, or charge the lower of the two?
12. **Store setup:** only the store name blocks sales; SIRET, address and VAT number are advisory. OK?
13. **Limits of local detection:** cutting off the end of a register's history, or replacing its key and re-signing its past, can't be detected on the register itself. Only the server copy and the signed archives protect against it. Acceptable?
14. **No training mode** in the MVP. OK?
15. **Out-of-stock during a ticket:** the tile keeps its slot greyed until the ticket ends (see Invariants). Is that the right reading of « tuile retirée de la zone dynamique »?

## Next

Per the git flow, the approved branch now merges into the working branch and then `main`. CI on `main` builds Windows, web (with Storybook), Android and iOS. Then M5, including the guided server installer you asked for.
