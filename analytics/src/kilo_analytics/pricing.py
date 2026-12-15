"""Reference implementation of the Kilo price calculation (oracle for packages/core).

Formulas (docs/modules/pricing-labels.md):
    C      = P * (1 + f) / (Q * (1 - p))
    PV_HT  = C / (1 - m)
    PV_TTC = PV_HT * (1 + t)
    rounded = round PV_TTC UP to the store step (0.05 or 0.10)
    real margin = 1 - C / (rounded / (1 + t))

Quantisation rules (exact):
  * Inputs are decimal strings, parsed exactly.
  * All intermediate arithmetic is exact rational (fractions.Fraction); nothing is
    rounded before the final ceiling, so a value that is exactly on a step is never
    pushed up by a floating or Decimal division artefact.
  * cost, computed_ttc, real_margin_rate: ROUND_HALF_EVEN to 1e-6, for display/compare only.
  * rounded_ttc, floor_price_ttc: ROUND_CEILING to the step on the exact value,
    expressed with 2 decimals.
  * minimum_price_ttc (K-ANA-004 cases only) = floor_price_ttc, reported when a proposal is refused.
  * change_rate (cost_change cases) = |new - old| / old, exact, then ROUND_HALF_EVEN to 1e-6 for
    display; `propose` is decided on the exact value (strictly greater than the threshold, 3 %).

Case kinds (K-ANA-004): absent `kind` or "price" = flat inputs of compute_price; "rules" = inputs
carry `rules` {product, category, store} (null allowed except store), effective rule = product, else
category, else store; "cost_change" = previous_cost, new_cost (+ optional threshold, default 0.03).
"""

from __future__ import annotations

from dataclasses import dataclass
from decimal import ROUND_HALF_EVEN, Decimal
from fractions import Fraction
from math import ceil

MICRO = Decimal("0.000001")
CENT = Decimal("0.01")


def _frac(x: str | Decimal | int) -> Fraction:
    return Fraction(Decimal(str(x)))


def _q6(x: Fraction) -> Decimal:
    """Quantise an exact value to 1e-6, ROUND_HALF_EVEN."""
    n, d = x.numerator, x.denominator
    return (Decimal(n) / Decimal(d)).quantize(MICRO, rounding=ROUND_HALF_EVEN) if d != 1 else Decimal(n).quantize(MICRO)


def round_up_to_step(value: Fraction, step: Fraction) -> Fraction:
    """Smallest multiple of `step` that is >= value (exact)."""
    return Fraction(ceil(value / step)) * step


def _money(x: Fraction) -> Decimal:
    d = Decimal(x.numerator) / Decimal(x.denominator)
    return d.quantize(CENT)  # x is a multiple of 0.05/0.10 so this is exact


@dataclass(frozen=True)
class PriceResult:
    cost: Decimal
    computed_ttc: Decimal
    rounded_ttc: Decimal
    real_margin_rate: Decimal
    floor_price_ttc: Decimal | None
    accepted: bool | None
    # exact values for property tests
    cost_exact: Fraction
    computed_exact: Fraction
    rounded_exact: Fraction
    margin_exact: Fraction


def compute_price(
    parcel_price_ht: str,
    approach_rate: str,
    net_qty: str,
    loss_rate: str,
    target_margin_rate: str,
    vat_rate: str,
    step: str,
    floor_margin_rate: str | None = None,
    proposed_price_ttc: str | None = None,
) -> PriceResult:
    P, f, Q, p = _frac(parcel_price_ht), _frac(approach_rate), _frac(net_qty), _frac(loss_rate)
    m, t, s = _frac(target_margin_rate), _frac(vat_rate), _frac(step)
    if Q <= 0 or not (0 <= p < 1) or not (0 <= m < 1) or s <= 0 or f < 0 or t < 0 or P < 0:
        raise ValueError("invalid pricing input")
    cost = P * (1 + f) / (Q * (1 - p))
    computed = cost / (1 - m) * (1 + t)
    rounded = round_up_to_step(computed, s)
    margin = 1 - cost / (rounded / (1 + t)) if rounded > 0 else Fraction(0)

    floor_price = None
    accepted = None
    if floor_margin_rate is not None:
        fl = _frac(floor_margin_rate)
        if not (0 <= fl < 1):
            raise ValueError("invalid floor")
        floor_price = round_up_to_step(cost / (1 - fl) * (1 + t), s)
    if proposed_price_ttc is not None:
        proposed = _frac(proposed_price_ttc)
        accepted = True if floor_price is None else proposed >= floor_price
    return PriceResult(
        cost=_q6(cost),
        computed_ttc=_q6(computed),
        rounded_ttc=_money(rounded),
        real_margin_rate=_q6(margin),
        floor_price_ttc=None if floor_price is None else _money(floor_price),
        accepted=accepted,
        cost_exact=cost,
        computed_exact=computed,
        rounded_exact=rounded,
        margin_exact=margin,
    )


def compute_from_inputs(inputs: dict) -> dict:
    """Vector adapter: inputs dict -> expected dict (all decimals as strings)."""
    r = compute_price(**inputs)
    out: dict = {
        "cost": str(r.cost),
        "computed_ttc": str(r.computed_ttc),
        "rounded_ttc": str(r.rounded_ttc),
        "real_margin_rate": str(r.real_margin_rate),
        "floor_price_ttc": None if r.floor_price_ttc is None else str(r.floor_price_ttc),
    }
    if "proposed_price_ttc" in inputs:
        out["accepted"] = r.accepted
    return out


DEFAULT_THRESHOLD = "0.03"


def effective_rule(rules: dict) -> tuple[str, dict]:
    """Product rule, else category rule, else store default. Returns (level, rule)."""
    for level in ("product", "category", "store"):
        r = rules.get(level)
        if r is not None:
            return level, r
    raise ValueError("no store default rule")


def compute_with_rules(inputs: dict) -> dict:
    """Vector adapter for kind 'rules'. The effective rule supplies target and floor margins."""
    level, rule = effective_rule(inputs["rules"])
    flat = {k: v for k, v in inputs.items() if k != "rules"}
    flat["target_margin_rate"] = rule["target_margin_rate"]
    flat["floor_margin_rate"] = rule["floor_margin_rate"]
    out = compute_from_inputs(flat)
    out["rule_level"] = level
    out["rule_target_margin_rate"] = rule["target_margin_rate"]
    out["rule_floor_margin_rate"] = rule["floor_margin_rate"]
    if "proposed_price_ttc" in inputs:
        out["minimum_price_ttc"] = None if out["accepted"] else out["floor_price_ttc"]
    return out


def with_minimum(inputs: dict, out: dict) -> dict:
    """Add minimum_price_ttc (floor price when a proposal is refused, else null)."""
    if "proposed_price_ttc" in inputs:
        out["minimum_price_ttc"] = None if out["accepted"] else out["floor_price_ttc"]
    return out


def cost_change(previous_cost: str, new_cost: str, threshold: str = DEFAULT_THRESHOLD) -> dict:
    old, new, th = _frac(previous_cost), _frac(new_cost), _frac(threshold)
    if old <= 0 or new < 0:
        raise ValueError("previous cost must be positive")
    rate = abs(new - old) / old
    return {"change_rate": str(_q6(rate)), "direction": "up" if new > old else "down" if new < old else "none",
            "propose": rate > th}
