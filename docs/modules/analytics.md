# Module: analytics (ANA)

Python scripts that serve as the oracle for product rules and as the lab for tuning them.

## Owner and paths

- analysis-agent: `analytics/` only
- Reads `packages/core` for comparison and never edits it

## Outputs

1. Reference implementations: `scoring.py` (POS dynamic score from `docs/modules/pos.md`) and `pricing.py` (formulas from `docs/modules/pricing-labels.md`), using Decimal and the same round-up rule as the product.
2. Golden vectors in `analytics/fixtures/*.json`: at least 50 pricing cases and 30 scoring cases. Fields: id, inputs, expected outputs, rationale. The TypeScript tests in `packages/core` load these files.
3. Synthetic data generators for a bulk store and a greengrocer: deliveries, lots, sales, stock-outs, DLC pressure. Seeded and documented.
4. Simulations: score weights, clearance thresholds, cold-start behavior, margin outcomes under rounding steps and loss rates.

## Rules

- Everything runs with `uv run` from a clean checkout and is seeded.
- State assumptions and sample sizes. Synthetic results are not real-world evidence.
- No network access, no real customer data.
- When TypeScript and Python disagree, report the case with inputs, expected and actual. Do not adjust the vector to match the code.

## Acceptance (module level)

- `uv run pytest` green
- Regeneration command documented in the report and reproducible
- Pricing vectors include the lentils and tomatoes examples from the pricing module

## Escalation triggers

A rule in a module doc that is ambiguous enough to produce two valid vectors. Any request for real store data.
