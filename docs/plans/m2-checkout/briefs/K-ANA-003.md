# Task brief: K-ANA-003 Checkout golden vectors and a replayable sales day

- Module: analytics. Agent: analysis-agent. Model: sonnet. Plan: docs/plans/m2-checkout.md, wave 1.

## Read first
CLAUDE.md, docs/plans/m2-checkout.md, `VECTORS.md` (this folder, binding format), docs/modules/pos.md, analytics/README.md, analytics/src/kilo_analytics/{pricing,synthetic}.py, analytics/fixtures/store_month_bulk.json (shape reference).

## Owned paths
`analytics/**`.

## Requirements
- `kilo_analytics/ticket.py`: reference ticket engine implementing VECTORS.md rules with Python `int` / `Decimal` only.
- `fixtures/checkout_vectors.json`: ≥ 60 cases in the VECTORS.md format: every line kind, tare (incl. tare = gross → 0, tare > gross → error), half-cent rounding edges, percent and amount discounts at line and ticket level, mixed VAT 550/1000/2000, cancelled lines, split payments, change, insufficient payment, zero-total ticket.
- `fixtures/sales_day.json`: one business day (Europe/Paris) for one device: catalogue (products with saleUnit, vatBps, price snapshots, lots with DLC/DDM and stock, one bulk bin with two fills), ≥ 250 tickets in time order using every sales mode, ≥ 5 refunds of earlier tickets, a few held-then-resumed tickets; expected Z: per payment method, per VAT rate (HT, VAT, TTC), ticket count, refund count and total, cash expected (opening float + cash − change − cash refunds), a `countedCashMicros` equal to expected, and expected per-lot stock after the day (FEFO, invariant 6; bulk bins draw from the latest fill).
- Generator is deterministic (seed), documented in analytics/README.md; pytest checks the vectors against the engine and the day's Z against a recomputation.

## Acceptance
`cd analytics && uv run pytest` exit 0; fixtures validate against the format (test).

## Report
Commit `K-ANA-003: checkout golden vectors and sales day fixture` (no push). Agent-report format; list any rule you had to interpret.
