# Task brief: K-ANA-004 Pricing reference vectors, 100+ cases

- Module: analytics. Agent: analysis-agent. Model: sonnet. Plan: docs/plans/m3-pricing-labels.md, wave 1. Branch: kilo/m3-pricing-labels.

## Goal
Extend the Python reference (`analytics/src/kilo_analytics/pricing.py`) and `analytics/fixtures/pricing_vectors.json` so the TypeScript price engine (K-PRC-001) can be checked against 100 or more cases covering the whole of spec Module 3.

## Read first
1. CLAUDE.md (invariant 5, money conventions)
2. docs/modules/pricing-labels.md and docs/modules/analytics.md
3. docs/specs/mvp-spec.md, section "Module 3"
4. analytics/fixtures/pricing_vectors.json (60 existing cases, keep their ids and values) and analytics/src/kilo_analytics/pricing.py, vectors.py
5. docs/plans/m3-pricing-labels.md (decisions table: store default target 30 %, floor 20 %, step 0.05; approach rate per supplier, default 0)

## Owned paths
`analytics/`

## Requirements
- Decimal only, no float. Cost C = P × (1 + f) / (Q × (1 − p)); PV_HT = C / (1 − m); PV_TTC = PV_HT × (1 + t); round PV_TTC up to the step; real margin = (PV_HT_rounded − C) / PV_HT_rounded where PV_HT_rounded = rounded TTC / (1 + t). State precisely in the file header at which point values are quantized (keep the existing convention of the 60 vectors; if they do not state it, document what they do).
- Floor: a rule has a target and a floor margin; the minimum price TTC is the floor price rounded up to the step; a proposed or adjusted price under it is refused with that minimum.
- Rule hierarchy: inputs may carry product, category and store rules; the effective rule is product, else category, else store default.
- Threshold: a case family "cost change" with previous and new cost; `propose` is true when |new − old| / old > 3 %. Include just under, exactly 3 % (not proposed) and just over.
- Coverage (each with a `rationale`): the 2 spec golden examples exactly (lentils 6.30, tomatoes 3.95, margins 35.1 % and 30.3 %), zero loss, approach costs, piece products, step 0.05 and 0.10, VAT 5.5 / 10 / 20 %, floor hit, hierarchy at each level, threshold family, large and tiny prices. Real margin ≥ target in every non-floor case (assert it in the tests).
- Keep the JSON format backward compatible for the 60 existing cases; new fields are optional. Document the format at the top of the generator or in a short `analytics/fixtures/README` section.

## Acceptance
`cd analytics && uv run pytest -q` green; the fixture has ≥ 100 cases; a test asserts the two golden examples and the margin property.

## Escalate if
The 60 existing vectors contradict the spec golden examples, or the spec is ambiguous about where rounding happens in a way that changes a value.

## Report
docs/harness/templates/agent-report.md
