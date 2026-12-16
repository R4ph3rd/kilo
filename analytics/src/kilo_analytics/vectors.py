"""Deterministic generator of golden vectors: `uv run python -m kilo_analytics.vectors`."""

from __future__ import annotations

import json
import random
from pathlib import Path

from .pricing import compute_from_inputs, compute_with_rules, cost_change, with_minimum
from .scoring import low_stock_flags, score_products, tiles

FIXTURES = Path(__file__).resolve().parents[2] / "fixtures"
SEED = 20261215


def _pc(id_, rationale, P, f, Q, p, m, t, step, floor=None, proposed=None):
    inp = {"parcel_price_ht": P, "approach_rate": f, "net_qty": Q, "loss_rate": p,
           "target_margin_rate": m, "vat_rate": t, "step": step}
    if floor is not None:
        inp["floor_margin_rate"] = floor
    if proposed is not None:
        inp["proposed_price_ttc"] = proposed
    return {"id": id_, "inputs": inp, "expected": compute_from_inputs(inp), "rationale": rationale}


def pricing_vectors() -> list[dict]:
    v = [
        _pc("lentils", "Spec golden example: bulk lentils, 10 kg at 38.00, loss 2%, margin 35%, VAT 5.5%, step 0.05",
            "38.00", "0", "10", "0.02", "0.35", "0.055", "0.05"),
        _pc("tomatoes", "Spec golden example: produce tomatoes, 6 kg at 14.40, loss 8%, margin 30%, VAT 5.5%, step 0.05",
            "14.40", "0", "6", "0.08", "0.30", "0.055", "0.05"),
        _pc("lentils-step-010", "Lentils with step 0.10: 6.29 rounds up to 6.30", "38.00", "0", "10", "0.02", "0.35", "0.055", "0.10"),
        _pc("tomatoes-step-010", "Tomatoes with step 0.10: 3.93 rounds up to 4.00", "14.40", "0", "6", "0.08", "0.30", "0.055", "0.10"),
        _pc("zero-loss-step-005", "Zero shrinkage, step 0.05", "20.00", "0", "10", "0", "0.40", "0.055", "0.05"),
        _pc("zero-loss-step-010", "Zero shrinkage, step 0.10", "20.00", "0", "10", "0", "0.40", "0.055", "0.10"),
        _pc("zero-approach", "No approach costs, loss 5%", "55.00", "0", "25", "0.05", "0.33", "0.055", "0.05"),
        _pc("with-approach", "Approach costs 4% added to parcel", "55.00", "0.04", "25", "0.05", "0.33", "0.055", "0.05"),
        _pc("approach-and-zero-loss", "Approach 7.5%, zero loss", "80.00", "0.075", "20", "0", "0.30", "0.10", "0.05"),
        _pc("exact-on-step-vat0", "Computed price lands exactly on a step (20.00): must not be pushed up",
            "10.00", "0", "1", "0", "0.50", "0", "0.05"),
        _pc("exact-on-step-vat20", "Computed 2.40 exactly on step 0.10 with VAT 20%: no overshoot",
            "1.00", "0", "1", "0", "0.50", "0.20", "0.10"),
        _pc("exact-on-step-vat10", "Computed 5.50 exactly (C=2.50, m=0.5, VAT 10%), step 0.05",
            "2.50", "0", "1", "0", "0.50", "0.10", "0.05"),
        _pc("just-above-step", "Computed just above a step boundary rounds to the next step",
            "10.01", "0", "1", "0", "0.50", "0", "0.05"),
        _pc("vat-55", "VAT 5.5%", "30.00", "0.02", "12", "0.03", "0.32", "0.055", "0.05"),
        _pc("vat-10", "VAT 10% (same parcel as vat-55)", "30.00", "0.02", "12", "0.03", "0.32", "0.10", "0.05"),
        _pc("vat-20", "VAT 20% (same parcel as vat-55)", "30.00", "0.02", "12", "0.03", "0.32", "0.20", "0.05"),
        _pc("vat-change-before", "VAT change on same product, before: 5.5%", "42.00", "0", "8", "0.04", "0.38", "0.055", "0.05"),
        _pc("vat-change-after", "VAT change on same product, after: 10%; margin must still reach target", "42.00", "0", "8", "0.04", "0.38", "0.10", "0.05"),
        _pc("vat-change-after-20", "VAT change on same product, after: 20%", "42.00", "0", "8", "0.04", "0.38", "0.20", "0.10"),
        _pc("floor-accepted-above", "Proposed price above the floor price: accepted",
            "38.00", "0", "10", "0.02", "0.35", "0.055", "0.05", floor="0.30", proposed="6.30"),
        _pc("floor-accepted-exact", "Proposed price exactly the floor price: accepted",
            "38.00", "0", "10", "0.02", "0.35", "0.055", "0.05", floor="0.30", proposed="5.85"),
        _pc("floor-refused-one-step-below", "Proposed one step below the floor price: refused",
            "38.00", "0", "10", "0.02", "0.35", "0.055", "0.05", floor="0.30", proposed="5.80"),
        _pc("floor-refused-far-below", "Proposed far below the floor: refused, minimum price reported",
            "14.40", "0", "6", "0.08", "0.30", "0.055", "0.05", floor="0.25", proposed="2.50"),
        _pc("floor-equals-target", "Floor margin equals target: floor price equals rounded price",
            "14.40", "0", "6", "0.08", "0.30", "0.055", "0.05", floor="0.30", proposed="3.95"),
        _pc("floor-step-010-refused", "Step 0.10, proposal under floor: refused",
            "22.00", "0.03", "5", "0.06", "0.40", "0.10", "0.10", floor="0.35", proposed="8.10"),
        _pc("floor-step-010-accepted", "Step 0.10, proposal at floor: accepted",
            "22.00", "0.03", "5", "0.06", "0.40", "0.10", "0.10", floor="0.35", proposed="8.20"),
        _pc("floor-no-proposal", "Floor given without a proposal: only floor price output", "9.00", "0", "3", "0.1", "0.35", "0.20", "0.05", floor="0.20"),
        _pc("proposal-no-floor", "Proposal without a floor: accepted by default", "9.00", "0", "3", "0.1", "0.35", "0.20", "0.05", proposed="0.01"),
        _pc("floor-zero", "Floor margin 0: floor is cost TTC rounded up; selling at cost accepted",
            "10.00", "0", "4", "0", "0.30", "0.055", "0.05", floor="0", proposed="2.65"),
        _pc("floor-zero-refused", "Floor margin 0: below cost TTC is refused",
            "10.00", "0", "4", "0", "0.30", "0.055", "0.05", floor="0", proposed="2.60"),
        _pc("large-parcel", "Large parcel: 1000 kg at 2150.00", "2150.00", "0.03", "1000", "0.015", "0.28", "0.055", "0.05"),
        _pc("large-parcel-step-010", "Large parcel, step 0.10", "2150.00", "0.03", "1000", "0.015", "0.28", "0.055", "0.10"),
        _pc("tiny-parcel", "Tiny parcel: 0.1 kg of saffron-like product at 12.00", "12.00", "0", "0.1", "0", "0.45", "0.055", "0.05"),
        _pc("tiny-parcel-loss", "Tiny parcel with 20% loss", "12.00", "0", "0.1", "0.2", "0.45", "0.055", "0.10"),
        _pc("cheap-product", "Very cheap product (0.40 per kg parcel): rounding dominates margin",
            "4.00", "0", "10", "0.02", "0.30", "0.055", "0.05"),
        _pc("cheap-product-step-010", "Very cheap product, step 0.10 inflates margin",
            "4.00", "0", "10", "0.02", "0.30", "0.055", "0.10"),
        _pc("piece-eggs", "Piece product: 180 eggs at 54.00, price per unit, loss 1%", "54.00", "0", "180", "0.01", "0.35", "0.055", "0.05"),
        _pc("piece-bread", "Piece product: 40 loaves at 48.00, VAT 5.5%, step 0.10", "48.00", "0", "40", "0", "0.55", "0.055", "0.10"),
        _pc("piece-soap", "Piece product: 12 soaps at 30.00, VAT 20%", "30.00", "0.02", "12", "0.0", "0.50", "0.20", "0.05"),
        _pc("piece-lettuce", "Piece product: 24 lettuces at 18.00, loss 12%", "18.00", "0", "24", "0.12", "0.30", "0.055", "0.05"),
        _pc("high-loss", "High loss 25% (soft fruit)", "36.00", "0", "6", "0.25", "0.30", "0.055", "0.05"),
        _pc("high-margin", "High target margin 60%", "25.00", "0.02", "10", "0.03", "0.60", "0.055", "0.05"),
        _pc("zero-margin", "Target margin 0: selling at cost, rounding up gives positive margin", "25.00", "0", "10", "0", "0", "0.055", "0.05"),
        _pc("approach-large", "Approach cost 15% (imported goods)", "100.00", "0.15", "20", "0.02", "0.35", "0.055", "0.05"),
        _pc("vat-20-zero-all", "VAT 20%, zero loss, zero approach", "15.00", "0", "5", "0", "0.40", "0.20", "0.05"),
        _pc("vat-20-step-010", "VAT 20%, step 0.10", "15.00", "0", "7", "0.03", "0.40", "0.20", "0.10"),
        _pc("vat-10-step-010", "VAT 10%, step 0.10", "63.00", "0.01", "9", "0.04", "0.34", "0.10", "0.10"),
        _pc("margin-hit-rounding-low", "Computed price 1.7... close under a step: small rounding gain",
            "5.00", "0", "10", "0", "0.30", "0.055", "0.05"),
        _pc("non-terminating-cost", "Cost with non-terminating decimal expansion (parcel / 7 kg)", "10.00", "0", "7", "0", "0.35", "0.055", "0.05"),
        _pc("non-terminating-cost-loss", "Non-terminating cost with loss 3% and approach 1%", "10.00", "0.01", "7", "0.03", "0.35", "0.055", "0.10"),
    ]
    rnd = random.Random(SEED)
    steps = ["0.05", "0.10"]
    vats = ["0.055", "0.10", "0.20"]
    for i in range(1, 11):
        P = f"{rnd.randint(500, 20000) / 100:.2f}"
        f = rnd.choice(["0", "0.01", "0.025", "0.05"])
        Q = rnd.choice(["1", "2.5", "5", "12", "20", "25"])
        p = rnd.choice(["0", "0.02", "0.05", "0.1", "0.15"])
        m = rnd.choice(["0.25", "0.30", "0.35", "0.40", "0.45"])
        t = rnd.choice(vats)
        s = rnd.choice(steps)
        v.append(_pc(f"seeded-random-{i:02d}", f"Seeded random case {i} (seed {SEED}): P={P} f={f} Q={Q} p={p} m={m} t={t} step={s}",
                     P, f, Q, p, m, t, s))
    return v + extra_pricing_vectors()


def _pm(id_, rationale, P, f, Q, p, m, t, step, floor, proposed):
    """Price case with a floor and a proposal; expected also carries minimum_price_ttc."""
    c = _pc(id_, rationale, P, f, Q, p, m, t, step, floor=floor, proposed=proposed)
    c["expected"] = with_minimum(c["inputs"], c["expected"])
    return c


def _rule(m, fl):
    return {"target_margin_rate": m, "floor_margin_rate": fl}


STORE = _rule("0.30", "0.20")  # plan decision: store default target 30 %, floor 20 %, step 0.05


def _rc(id_, rationale, P, f, Q, p, t, step, rules, proposed=None):
    inp = {"parcel_price_ht": P, "approach_rate": f, "net_qty": Q, "loss_rate": p, "vat_rate": t,
           "step": step, "rules": rules}
    if proposed is not None:
        inp["proposed_price_ttc"] = proposed
    return {"id": id_, "kind": "rules", "inputs": inp, "expected": compute_with_rules(inp), "rationale": rationale}


def _cc(id_, rationale, old, new, threshold=None):
    inp = {"previous_cost": old, "new_cost": new}
    if threshold is not None:
        inp["threshold"] = threshold
    return {"id": id_, "kind": "cost_change", "inputs": inp,
            "expected": cost_change(**inp), "rationale": rationale}


def extra_pricing_vectors() -> list[dict]:
    S = STORE
    v = [
        # store default 30 % / floor 20 % / step 0.05 (plan decision)
        _pm("store-default-lentils", "Store default rule (30 % target, 20 % floor) on lentils parcel, proposal at 6.00 (above floor)",
            "38.00", "0", "10", "0.02", "0.30", "0.055", "0.05", "0.20", "6.00"),
        _pm("store-default-floor-hit", "Store default floor 20 %: proposal 4.50 on lentils is refused, minimum 5.15 reported",
            "38.00", "0", "10", "0.02", "0.30", "0.055", "0.05", "0.20", "4.50"),
        _pm("store-default-floor-exact", "Proposal exactly equal to the minimum price: accepted",
            "38.00", "0", "10", "0.02", "0.30", "0.055", "0.05", "0.20", "5.15"),
        _pm("floor-one-cent-below-min", "One cent under the minimum (5.15) is refused; the proposal need not sit on a step",
            "38.00", "0", "10", "0.02", "0.30", "0.055", "0.05", "0.20", "5.14"),
        _pm("floor-with-approach-refused", "Approach 6 % raises the minimum price; old-cost proposal now refused",
            "60.00", "0.06", "20", "0.03", "0.35", "0.10", "0.05", "0.25", "3.40"),
        _pm("floor-piece-refused", "Piece product floor refusal: eggs sold at 0.20 each against a minimum",
            "54.00", "0", "180", "0.01", "0.35", "0.055", "0.05", "0.20", "0.30"),
        _pm("floor-piece-accepted", "Piece product proposal above minimum accepted",
            "54.00", "0", "180", "0.01", "0.35", "0.055", "0.05", "0.20", "0.45"),
        _pm("floor-vat20-refused", "VAT 20 % floor refusal, step 0.10",
            "15.00", "0", "7", "0.03", "0.40", "0.20", "0.10", "0.30", "3.00"),
        _pm("floor-high-loss-refused", "High loss 25 %: the floor price rises with loss; a low price is refused with the higher minimum",
            "36.00", "0", "6", "0.25", "0.30", "0.055", "0.05", "0.20", "6.00"),
        _pm("floor-tiny-price-refused", "Tiny price: floor refusal on a 0.30 per kg commodity",
            "3.00", "0", "10", "0", "0.30", "0.055", "0.05", "0.20", "0.35"),
        _pm("floor-large-accepted", "Large parcel proposal slightly above the minimum accepted",
            "2150.00", "0.03", "1000", "0.015", "0.28", "0.055", "0.05", "0.22", "3.20"),
        # more coverage
        _pc("store-default-tomatoes", "Store default 30 % target on tomatoes parcel", "14.40", "0", "6", "0.08", "0.30", "0.055", "0.05"),
        _pc("approach-2pct-step-010", "Approach 2 %, step 0.10, VAT 5.5 %", "46.00", "0.02", "15", "0.04", "0.30", "0.055", "0.10"),
        _pc("approach-10pct-vat10", "Approach 10 % (transport and deposit), VAT 10 %", "72.00", "0.10", "12", "0.02", "0.32", "0.10", "0.05"),
        _pc("approach-zero-loss-step-010", "Approach 3 %, zero loss, step 0.10", "28.00", "0.03", "8", "0", "0.36", "0.055", "0.10"),
        _pc("piece-yogurt-vat55", "Piece product: 24 jars at 21.60, step 0.05", "21.60", "0", "24", "0", "0.40", "0.055", "0.05"),
        _pc("piece-candle-vat20-step-010", "Piece product at VAT 20 %, step 0.10", "36.00", "0.02", "12", "0", "0.55", "0.20", "0.10"),
        _pc("piece-herbs-loss", "Piece product bunches: 30 at 22.50, loss 10 %", "22.50", "0", "30", "0.10", "0.32", "0.055", "0.05"),
        _pc("vat-10-lentils", "Lentils parcel at VAT 10 %", "38.00", "0", "10", "0.02", "0.30", "0.10", "0.05"),
        _pc("vat-20-lentils-step-010", "Lentils parcel at VAT 20 %, step 0.10", "38.00", "0", "10", "0.02", "0.30", "0.20", "0.10"),
        _pc("large-price-per-kg", "Large price: 5 kg parcel at 450.00 (rare spice)", "450.00", "0.02", "5", "0.01", "0.40", "0.055", "0.05"),
        _pc("large-price-step-010", "Large price, step 0.10, VAT 20 %", "950.00", "0", "2", "0", "0.45", "0.20", "0.10"),
        _pc("tiny-price-below-step", "Tiny price: computed TTC under 0.05 rounds up to 0.05", "0.20", "0", "10", "0", "0.30", "0.055", "0.05"),
        _pc("tiny-price-below-step-010", "Tiny price, step 0.10: computed TTC about 0.03 rounds to 0.10", "0.25", "0", "10", "0.02", "0.30", "0.055", "0.10"),
        _pc("exact-on-step-store-default", "Exact step hit at 30 % margin: C=0.70, m=0.30 gives PV_HT 1.00, VAT 0 gives 1.00",
            "7.00", "0", "10", "0", "0.30", "0", "0.05"),
        _pc("exact-on-step-vat55", "Exact: C=1.00, m=0.50, VAT 5.5 % gives 2.11, rounds to 2.15",
            "1.00", "0", "1", "0", "0.50", "0.055", "0.05"),
        _pc("step-010-just-over", "Computed 4.002 just over a 0.10 step goes to 4.10", "20.01", "0", "10", "0", "0.50", "0", "0.10"),
        _pc("step-005-vs-010-gain", "Same parcel at step 0.05, margin gain smaller than at 0.10", "13.30", "0.02", "9", "0.03", "0.33", "0.055", "0.05"),
        _pc("step-010-vs-005-gain", "Same parcel at step 0.10", "13.30", "0.02", "9", "0.03", "0.33", "0.055", "0.10"),
        _pc("zero-loss-approach-piece", "Zero shrinkage, approach 5 %, pieces", "96.00", "0.05", "48", "0", "0.42", "0.055", "0.05"),
        # rule hierarchy
        _rc("rule-product-wins", "Product rule beats category and store", "38.00", "0", "10", "0.02", "0.055", "0.05",
            {"product": _rule("0.40", "0.25"), "category": _rule("0.35", "0.22"), "store": S}),
        _rc("rule-product-wins-only", "Product rule alone beats store default", "38.00", "0", "10", "0.02", "0.055", "0.05",
            {"product": _rule("0.45", "0.30"), "category": None, "store": S}),
        _rc("rule-category-wins", "No product rule: category rule applies", "38.00", "0", "10", "0.02", "0.055", "0.05",
            {"product": None, "category": _rule("0.35", "0.22"), "store": S}),
        _rc("rule-category-wins-produce", "Category rule on tomatoes (produce 28 %)", "14.40", "0", "6", "0.08", "0.055", "0.05",
            {"product": None, "category": _rule("0.28", "0.18"), "store": S}),
        _rc("rule-store-default", "No product or category rule: store default 30 % / 20 %", "38.00", "0", "10", "0.02", "0.055", "0.05",
            {"product": None, "category": None, "store": S}),
        _rc("rule-store-default-step-010", "Store default, step 0.10", "14.40", "0", "6", "0.08", "0.055", "0.10",
            {"product": None, "category": None, "store": S}),
        _rc("rule-product-floor-refuses", "Product floor 30 % is stricter than store 20 %: proposal 5.50 refused with product minimum",
            "38.00", "0", "10", "0.02", "0.055", "0.05",
            {"product": _rule("0.40", "0.30"), "category": None, "store": S}, proposed="5.50"),
        _rc("rule-store-floor-accepts-same-price", "Same proposal 5.50 under store floor 20 % is accepted",
            "38.00", "0", "10", "0.02", "0.055", "0.05",
            {"product": None, "category": None, "store": S}, proposed="5.50"),
        _rc("rule-category-floor-refuses", "Category floor 28 % refuses 5.30; minimum comes from the category rule",
            "38.00", "0", "10", "0.02", "0.055", "0.05",
            {"product": None, "category": _rule("0.35", "0.28"), "store": S}, proposed="5.30"),
        _rc("rule-product-lower-than-store", "Product rule more lenient than store (target 20 %, floor 10 %): product still wins",
            "38.00", "0", "10", "0.02", "0.055", "0.05",
            {"product": _rule("0.20", "0.10"), "category": _rule("0.35", "0.22"), "store": S}, proposed="4.60"),
        _rc("rule-approach-vat10", "Hierarchy with approach 4 % and VAT 10 %", "55.00", "0.04", "25", "0.05", "0.10", "0.05",
            {"product": None, "category": _rule("0.33", "0.20"), "store": S}),
        _rc("rule-piece-product", "Hierarchy with a piece product at VAT 20 %", "30.00", "0.02", "12", "0", "0.20", "0.10",
            {"product": _rule("0.50", "0.35"), "category": None, "store": S}, proposed="3.00"),
        # cost-change threshold
        _cc("cost-change-none", "Unchanged cost: not proposed", "3.877551", "3.877551"),
        _cc("cost-change-up-under", "Up 2.99 %: just under the threshold, not proposed", "4.000000", "4.119600"),
        _cc("cost-change-up-exact-3pct", "Up exactly 3 %: not proposed (strictly greater required)", "4.000000", "4.120000"),
        _cc("cost-change-up-over", "Up 3.01 %: just over, proposed", "4.000000", "4.120400"),
        _cc("cost-change-down-under", "Down 2.99 %: not proposed", "4.000000", "3.880400"),
        _cc("cost-change-down-exact-3pct", "Down exactly 3 %: not proposed", "4.000000", "3.880000"),
        _cc("cost-change-down-over", "Down 3.01 %: proposed (decreases count)", "4.000000", "3.879600"),
        _cc("cost-change-micro-over", "Hidden over: 3.00000001 % shows 0.030000 at 1e-6 but is strictly over, proposed",
            "100000.000000", "103000.001000"),
        _cc("cost-change-big-up", "Up 25 %: proposed", "2.000000", "2.500000"),
        _cc("cost-change-big-down", "Down 40 %: proposed", "5.000000", "3.000000"),
        _cc("cost-change-from-lentils", "Lentils cost 3.877551 to 4.000000 (3.16 %): proposed", "3.877551", "4.000000"),
        _cc("cost-change-from-tomatoes", "Tomatoes cost 2.608696 to 2.680000 (2.73 %): not proposed", "2.608696", "2.680000"),
        _cc("cost-change-tiny-cost", "Tiny cost 0.020000 to 0.020700 (3.5 %): proposed", "0.020000", "0.020700"),
        _cc("cost-change-custom-threshold", "Custom threshold 5 % (optional field): 4 % is not proposed", "4.000000", "4.160000", threshold="0.05"),
    ]
    return v


# ---------------------------------------------------------------- scoring

ZERO14 = ["0"] * 14


def _prod(id_, category="vrac", dlc_class="dry", stock="10", qty=None, hours=None, dlc=None, wd=None, da=None):
    p = {"id": id_, "category": category, "dlc_class": dlc_class, "stock_qty": stock,
         "qty_last_14": qty or list(ZERO14), "hours_since_delivery": hours, "days_to_dlc": dlc}
    if wd is not None:
        p["weekday_avg"], p["daily_avg"] = wd, da
    return p


def _flat(first3, rest):
    """14 days, most recent first: first 3 days at `first3`, remaining 11 at `rest`."""
    return [str(first3)] * 3 + [str(rest)] * 11


def _sc(id_, rationale, hist, products, weights=None, n=None, thresholds=None):
    inp = {"store_history_days": hist, "products": products}
    if weights:
        inp["weights"] = weights
    if thresholds:
        inp["thresholds"] = thresholds
    if n is not None:
        inp["n"] = n
    return {"id": id_, "inputs": inp, "expected": score_products(inp), "rationale": rationale}


def scoring_vectors() -> list[dict]:
    v = []
    # popularity basics
    v.append(_sc("pop-single-product", "One product in category with sales: popularity 1", 120,
                 [_prod("a", qty=_flat(5, 5))]))
    v.append(_sc("pop-normalised-by-max", "Popularity is quantity divided by category max", 120,
                 [_prod("a", qty=_flat(10, 10)), _prod("b", qty=_flat(5, 5)), _prod("c", qty=_flat(0, 0))]))
    v.append(_sc("pop-recent-weighted", "Last 3 days weigh double: sales concentrated recently beat equal total spread", 120,
                 [_prod("recent", qty=["10", "10", "10"] + ["0"] * 11),
                  _prod("old", qty=["0"] * 11 + ["10", "10", "10"])]))
    v.append(_sc("pop-all-zero", "Category max is 0: popularity 0 for all, no division by zero", 120,
                 [_prod("a"), _prod("b")]))
    v.append(_sc("pop-two-categories", "Normalisation is per category, not global", 120,
                 [_prod("a", category="vrac", qty=_flat(100, 100)), _prod("b", category="vrac", qty=_flat(50, 50)),
                  _prod("c", category="fruits", dlc_class="fresh", qty=_flat(2, 2)),
                  _prod("d", category="fruits", dlc_class="fresh", qty=_flat(1, 1))]))
    v.append(_sc("pop-decimal-kg", "Fractional kg quantities", 120,
                 [_prod("a", qty=_flat("1.25", "0.5")), _prod("b", qty=_flat("0.75", "0.25"))]))
    # arrival
    for h, label in [("0", "at delivery"), ("18", "18 h"), ("36", "mid-window"), ("72", "exactly 72 h"), ("100", "past 72 h")]:
        v.append(_sc(f"arrival-{h}h", f"Arrival component {label}", 120, [_prod("a", hours=h)]))
    v.append(_sc("arrival-none", "No delivery known: arrival 0", 120, [_prod("a", hours=None)]))
    # clearance
    for d, cls, label in [("3", "fresh", "at fresh threshold: 0"), ("1.5", "fresh", "half-way fresh: 0.5"),
                          ("0", "fresh", "DLC today: 1"), ("-2", "fresh", "past DLC: 1"),
                          ("10", "dry", "at dry threshold: 0"), ("5", "dry", "half-way dry: 0.5"),
                          ("2", "dry", "dry DLC in 2 days"), ("5", "fresh", "fresh with 5 days: 0"),
                          ("4", "dry", "dry product 4 days: still ramping")]:
        v.append(_sc(f"clearance-{cls}-{d}", f"Clearance {label}", 120, [_prod("a", dlc_class=cls, dlc=d)]))
    v.append(_sc("clearance-no-dlc", "Product without DLC: clearance 0", 120, [_prod("a", dlc=None)]))
    # cold start
    v.append(_sc("cold-start-rank", "Under 14 days: popularity = arrival rank, most recent = 1, oldest = 0", 5,
                 [_prod("a", hours="10", qty=_flat(50, 50)), _prod("b", hours="30"), _prod("c", hours="60")]))
    v.append(_sc("cold-start-ignores-sales", "Cold start ignores sales history even when present", 13,
                 [_prod("big-seller", hours="70", qty=_flat(99, 99)), _prod("fresh-in", hours="1")]))
    v.append(_sc("cold-start-single", "Cold start, single product in category: popularity 1", 0,
                 [_prod("a", hours="40")]))
    v.append(_sc("cold-start-tie-arrival", "Cold start: equal delivery hours ranked by id", 3,
                 [_prod("b", hours="12"), _prod("a", hours="12"), _prod("c", hours="30")]))
    v.append(_sc("cold-start-no-delivery-last", "Cold start: product without delivery ranks last", 3,
                 [_prod("a", hours=None), _prod("b", hours="20"), _prod("c", hours="50")]))
    v.append(_sc("cold-start-boundary-14", "Exactly 14 days of history is NOT cold start", 14,
                 [_prod("a", hours="1", qty=_flat(1, 1)), _prod("b", hours="60", qty=_flat(9, 9))]))
    v.append(_sc("cold-start-boundary-13", "13 days of history is cold start", 13,
                 [_prod("a", hours="1", qty=_flat(1, 1)), _prod("b", hours="60", qty=_flat(9, 9))]))
    # weekday
    v.append(_sc("weekday-applies", "History 57 days: weekday factor 1.5 multiplies weighted quantity", 57,
                 [_prod("a", qty=_flat(2, 2), wd="15", da="10"), _prod("b", qty=_flat(2, 2), wd="10", da="10")]))
    v.append(_sc("weekday-not-yet", "History exactly 56 days: weekday factor not applied", 56,
                 [_prod("a", qty=_flat(2, 2), wd="15", da="10"), _prod("b", qty=_flat(2, 2), wd="10", da="10")]))
    v.append(_sc("weekday-cap-high", "Weekday ratio 5 capped to 2", 90,
                 [_prod("a", qty=_flat(1, 1), wd="50", da="10"), _prod("b", qty=_flat(1, 1), wd="10", da="10")]))
    v.append(_sc("weekday-cap-low", "Weekday ratio 0.1 capped to 0.5", 90,
                 [_prod("a", qty=_flat(4, 4), wd="1", da="10"), _prod("b", qty=_flat(1, 1), wd="10", da="10")]))
    v.append(_sc("weekday-zero-average", "Daily average 0: factor 1, no division by zero", 90,
                 [_prod("a", qty=_flat(1, 1), wd="0", da="0"), _prod("b", qty=_flat(2, 2), wd="10", da="10")]))
    v.append(_sc("weekday-below-one", "Weekday ratio 0.8 reduces popularity", 90,
                 [_prod("a", qty=_flat(2, 2), wd="8", da="10"), _prod("b", qty=_flat(2, 2), wd="10", da="10")]))
    # stock-outs
    v.append(_sc("stockout-excluded", "Zero stock: eligible=false, never selected", 120,
                 [_prod("gone", stock="0", qty=_flat(50, 50), hours="0", dlc="0"), _prod("ok", qty=_flat(1, 1))]))
    v.append(_sc("stockout-not-in-normalisation", "Out-of-stock best seller does not set the category max", 120,
                 [_prod("gone", stock="0", qty=_flat(100, 100)), _prod("a", qty=_flat(10, 10)), _prod("b", qty=_flat(5, 5))]))
    v.append(_sc("stockout-negative-theoretical", "Negative theoretical stock counts as out of stock", 120,
                 [_prod("neg", stock="-2", qty=_flat(9, 9)), _prod("ok", qty=_flat(1, 1))]))
    v.append(_sc("stockout-cold-start-rank", "Cold start rank ignores out-of-stock products", 4,
                 [_prod("gone", stock="0", hours="1"), _prod("a", hours="20"), _prod("b", hours="40")]))
    v.append(_sc("all-out-of-stock", "Everything out of stock: empty dynamic zone", 120,
                 [_prod("a", stock="0"), _prod("b", stock="0")]))
    v.append(_sc("tiny-stock-eligible", "Stock 0.001 kg is still eligible", 120, [_prod("a", stock="0.001", qty=_flat(1, 1))]))
    # combos / DLC pressure
    v.append(_sc("dlc-pressure-beats-popularity", "Fresh lot at DLC today (0.2 + arrival) outranks mid seller", 120,
                 [_prod("expiring", category="fruits", dlc_class="fresh", qty=_flat(2, 2), dlc="0", hours="100"),
                  _prod("seller", category="fruits", dlc_class="fresh", qty=_flat(3, 3), dlc="5", hours="100")]))
    v.append(_sc("new-arrival-beats-seller", "Brand-new arrival (0.3) vs best seller (0.5) with no arrival bonus", 120,
                 [_prod("new", qty=_flat(1, 1), hours="0"), _prod("best", qty=_flat(10, 10), hours="200")]))
    v.append(_sc("custom-weights", "Store weights 0.2/0.2/0.6 re-rank toward clearance", 120,
                 [_prod("a", qty=_flat(10, 10), hours="100"), _prod("b", qty=_flat(1, 1), dlc="0", dlc_class="fresh", hours="100")],
                 weights={"pop": "0.2", "arr": "0.2", "clr": "0.6"}))
    # ties / selection
    v.append(_sc("ties-by-id", "Equal scores ordered by product id ascending", 120,
                 [_prod("p3", qty=_flat(5, 5)), _prod("p1", qty=_flat(5, 5)), _prod("p2", qty=_flat(5, 5))]))
    many = [_prod(f"p{i:02d}", qty=_flat(i, i)) for i in range(1, 21)]
    v.append(_sc("select-default-18", "20 eligible products, default n=18: top 18 selected", 120, many))
    v.append(_sc("select-n-12", "n=12 keeps the top 12", 120, many, n=12))
    v.append(_sc("select-fewer-than-n", "Fewer eligible products than n: all of them", 120, many[:5]))
    v.append(_sc("select-tie-at-cut", "Tie at the cut line (n=12): lower id wins the last slot", 120,
                 [_prod(f"q{i:02d}", qty=_flat(10, 10)) for i in range(1, 15)], n=12))
    v.append(_sc("select-skips-stockout", "Out-of-stock product with top raw score does not take a slot", 120,
                 [_prod("gone", stock="0", qty=_flat(99, 99), hours="0")] + many[:13], n=12))
    return v + extra_scoring_vectors() + reason_vectors()


def _ls(id_, rationale, products):
    inp = {"products": products}
    return {"id": id_, "kind": "low_stock", "inputs": inp, "expected": low_stock_flags(inp), "rationale": rationale}


def _lp(id_, stock, thr=None, avg=None, cover=None):
    p = {"id": id_, "stock_qty": stock}
    if thr is not None:
        p["low_stock_threshold"] = thr
    if avg is not None:
        p["daily_avg"] = avg
    if cover is not None:
        p["cover_days"] = cover
    return p


def _pool(k, cat="vrac", cls="dry", **kw):
    """k eligible products p01..pkk with strictly increasing sales (popularity ranks by index)."""
    return [_prod(f"{cat[0]}{i:02d}", category=cat, dlc_class=cls, qty=_flat(i, i), **kw) for i in range(1, k + 1)]


def _rs(id_, rationale, hist, products, weights=None, n=None):
    c = _sc(id_, rationale, hist, products, weights, n)
    return {"id": id_, "kind": "reason", "inputs": c["inputs"], "expected": tiles(c["inputs"]), "rationale": rationale}


def reason_vectors() -> list[dict]:
    """Reason chip of each dynamic tile: dominant weighted component, ties top > new > expiring."""
    v = []
    v.append(_rs("reason-top", "Popularity dominates the weighted components: top", 120,
                 [_prod("a", qty=_flat(10, 10), hours="100", dlc="20")]))
    v.append(_rs("reason-new", "New delivery dominates: pop 0.1*0.5=0.05 < arrival 0.3: new", 120,
                 [_prod("big", qty=_flat(10, 10), hours="100"), _prod("a", qty=_flat(1, 1), hours="0")]))
    v.append(_rs("reason-expiring", "DLC today with zero sales, delivered long ago: expiring (0.2 vs 0)", 120,
                 [_prod("a", category="fruits", dlc_class="fresh", dlc="0", hours="100", qty=_flat(0, 0))]))
    v.append(_rs("reason-tie-top-new", "Weighted popularity 0.3 equals weighted arrival 0.3: top wins", 120,
                 [_prod("a", qty=_flat(6, 6), hours="0"), _prod("ref", qty=_flat(10, 10), hours="100")]))
    v.append(_rs("reason-tie-new-expiring", "Default weights: arrival 24 h = 2/3 * 0.3 = 0.2 equals clearance 1 * 0.2, no sales: new wins over expiring", 120,
                 [_prod("a", dlc="0", hours="24", qty=_flat(0, 0))]))
    v.append(_rs("reason-tie-all-three", "All three weighted components equal: top", 120,
                 [_prod("a", qty=_flat(10, 10), hours="0", dlc="0")], weights={"pop": "0.2", "arr": "0.2", "clr": "0.2"}))
    v.append(_rs("reason-tie-top-expiring", "Top ties expiring above new: top wins", 120,
                 [_prod("a", qty=_flat(10, 10), hours="100", dlc="0")], weights={"pop": "0.2", "arr": "0.3", "clr": "0.2"}))
    v.append(_rs("reason-all-zero-weights", "All weights 0: every component 0, ties give top", 120,
                 [_prod("a", hours="0", dlc="0"), _prod("b")], weights={"pop": "0", "arr": "0", "clr": "0"}))
    v.append(_rs("reason-cold-start", "Cold start: rank popularity (1 for the newest) times 0.5 vs arrival", 5,
                 [_prod("a", hours="10"), _prod("b", hours="60")]))
    v.append(_rs("reason-custom-weights", "Weights favour clearance: expiring even for a decent seller", 120,
                 [_prod("a", qty=_flat(5, 5), dlc="1", hours="100"), _prod("ref", qty=_flat(10, 10), hours="100")],
                 weights={"pop": "0.1", "arr": "0.1", "clr": "0.8"}))
    v.append(_rs("reason-mixed-zone", "Mixed zone, one tile of each reason, with an out-of-stock product left out", 120,
                 [_prod("top", qty=_flat(10, 10), hours="100"), _prod("fresh", qty=_flat(1, 1), hours="0"),
                  _prod("exp", category="fruits", dlc_class="fresh", dlc="0", hours="100", qty=_flat(0, 0)),
                  _prod("gone", stock="0", qty=_flat(99, 99))], n=12))
    return v


def extra_scoring_vectors() -> list[dict]:
    v = []
    # ---- stock rules
    v.append(_sc("stock-negative-fraction", "Stock -0.001 is out of stock: excluded and not in the category max", 120,
                 [_prod("neg", stock="-0.001", qty=_flat(50, 50)), _prod("a", qty=_flat(4, 4)), _prod("b", qty=_flat(2, 2))]))
    v.append(_sc("stock-zero-decimal-form", "Stock written 0.000 is out of stock", 120,
                 [_prod("z", stock="0.000", qty=_flat(9, 9), hours="1"), _prod("a", qty=_flat(1, 1))]))
    v.append(_sc("stock-out-dlc-pressure-excluded", "Out-of-stock product at DLC today still excluded (no clearance bonus)", 120,
                 [_prod("gone", category="fruits", dlc_class="fresh", stock="0", dlc="0", hours="0", qty=_flat(9, 9)),
                  _prod("ok", category="fruits", dlc_class="fresh", qty=_flat(1, 1))]))
    v.append(_sc("stock-out-fills-n-12", "12 in stock, 6 out of stock with higher sales, n=12: exactly the 12 in stock", 120,
                 [_prod(f"in{i:02d}", qty=_flat(i, i)) for i in range(1, 13)]
                 + [_prod(f"out{i:02d}", stock="0", qty=_flat(100 + i, 100 + i), hours="0") for i in range(1, 7)], n=12))
    v.append(_sc("stock-out-in-cold-start-single", "Cold start, the only in-stock product of the category gets popularity 1", 5,
                 [_prod("gone1", stock="0", hours="2"), _prod("gone2", stock="-1", hours="5"), _prod("only", hours="90")]))
    v.append(_sc("stock-out-one-category-empty", "A whole category out of stock: the other category is unaffected", 120,
                 [_prod("f1", category="fruits", dlc_class="fresh", stock="0", qty=_flat(5, 5)),
                  _prod("f2", category="fruits", dlc_class="fresh", stock="0", qty=_flat(3, 3)),
                  _prod("v1", qty=_flat(2, 2)), _prod("v2", qty=_flat(1, 1))]))
    v.append(_sc("stock-big-negative-all", "All stocks negative: empty dynamic zone, all rows ineligible", 120,
                 [_prod("a", stock="-10", qty=_flat(5, 5)), _prod("b", stock="-0.5", qty=_flat(5, 5))]))
    v.append(_sc("stock-empty-catalogue", "No product at all: empty rows and empty zone", 120, []))
    # ---- low stock flag (strict <, threshold OR cover of daily_avg)
    v.append(_ls("low-threshold-equal", "Stock equal to the product threshold is not low (strict)", [_lp("a", "5", "5")]))
    v.append(_ls("low-threshold-below", "Stock below the threshold is low", [_lp("a", "4.999", "5"), _lp("b", "2.5", "5")]))
    v.append(_ls("low-threshold-above", "Stock above the threshold is not low", [_lp("a", "5.001", "5")]))
    v.append(_ls("low-average-equal", "No threshold: stock equal to one day of average sales is not low", [_lp("a", "10", None, "10")]))
    v.append(_ls("low-average-below", "No threshold: stock just below one day of average sales is low", [_lp("a", "9.999", None, "10")]))
    v.append(_ls("low-average-above", "No threshold: stock above one day of average sales is not low", [_lp("a", "10.001", None, "10")]))
    v.append(_ls("low-either-rule", "Threshold and average are alternatives (OR): the average triggers although the threshold does not, and the reverse",
                 [_lp("a", "8", "5", "10"), _lp("b", "4", "5", "1"), _lp("c", "8", "5", "2")]))
    v.append(_ls("low-cover-days-2", "cover_days 2: stock below two days of average sales is low", [_lp("a", "19", None, "10", "2"), _lp("b", "20", None, "10", "2")]))
    v.append(_ls("low-cover-days-fractional", "cover_days 0.5 on average 10: low below 5", [_lp("a", "4.9", None, "10", "0.5"), _lp("b", "5", None, "10", "0.5")]))
    v.append(_ls("low-average-zero-or-missing", "daily_avg 0 or absent and no threshold: never low", [_lp("a", "0.5", None, "0"), _lp("b", "0.5")]))
    v.append(_ls("low-out-of-stock-not-low", "Stock <= 0 is not flagged, whatever the threshold or average",
                 [_lp("a", "0", "5", "9"), _lp("b", "-3", "5", "9"), _lp("c", "0.000", None, "9")]))
    v.append(_ls("low-threshold-zero", "Threshold 0: an in-stock product is never low by threshold", [_lp("a", "0.001", "0")]))
    v.append(_ls("low-mixed-batch", "Several products in one call, flags independent per product",
                 [_lp("a", "1", None, "2"), _lp("b", "20", None, "2"), _lp("c", "3", "4"), _lp("d", "4", "4"), _lp("e", "0", "3", "5")]))
    # ---- zone selection
    pool24 = _pool(24)
    for n in (12, 13, 14, 15, 16, 17, 18):
        v.append(_sc(f"zone-n-{n}", f"24 eligible products with distinct scores, n={n}: top {n} by score", 120, pool24, n=n))
    v.append(_sc("zone-fewer-eligible-12", "8 eligible, n=12: all 8, no padding", 120, _pool(8), n=12))
    v.append(_sc("zone-fewer-eligible-15", "11 eligible out of 20, n=15 (9 out of stock): the 11", 120,
                 _pool(11) + [_prod(f"x{i:02d}", stock="0", qty=_flat(90, 90)) for i in range(1, 10)], n=15))
    v.append(_sc("zone-fewer-eligible-18", "17 eligible, n=18 (default): 17 selected", 120, _pool(17)))
    v.append(_sc("zone-no-eligible", "Nothing eligible at n=12: empty dynamic zone", 120,
                 [_prod("a", stock="0"), _prod("b", stock="0")], n=12))
    v.append(_sc("zone-exactly-n", "Exactly n eligible products: all selected", 120, _pool(15), n=15))
    v.append(_sc("zone-ties-all-equal-n-15", "20 identical products, n=15: lowest 15 ids", 120,
                 [_prod(f"t{i:02d}", qty=_flat(3, 3)) for i in range(20, 0, -1)], n=15))
    v.append(_sc("zone-ties-across-categories", "Equal scores in different categories ordered by id only", 120,
                 [_prod("b-fruit", category="fruits", dlc_class="fresh", qty=_flat(2, 2)),
                  _prod("a-bulk", category="vrac", qty=_flat(7, 7)),
                  _prod("c-bulk", category="vrac", qty=_flat(7, 7)),
                  _prod("a-fruit", category="fruits", dlc_class="fresh", qty=_flat(2, 2))], n=12))
    v.append(_sc("zone-tie-different-components", "Exactly equal scores from different mixes (0.6 popularity vs full arrival, both 0.30): tie by id", 120,
                 [_prod("z-sales", qty=_flat(6, 6)), _prod("m-ref", qty=_flat(10, 10)),
                  _prod("a-arrival", qty=_flat(0, 0), hours="0")], weights={"pop": "0.5", "arr": "0.3", "clr": "0.2"}))
    v.append(_sc("zone-tie-cut-n-18", "21 identical products, n=18: tie at the cut, ids p01..p18 kept", 120,
                 [_prod(f"p{i:02d}", qty=_flat(4, 4)) for i in range(21, 0, -1)]))
    v.append(_sc("zone-quantised-equal-exact-differs", "Scores equal after 1e-6 quantisation but different exactly: order by exact value, not by id", 120,
                 [_prod("a", qty=["9999999"] + ["10000000"] * 13), _prod("b", qty=["10000000"] * 14)], n=12))
    v.append(_sc("zone-multi-category-cut", "Two categories normalised separately, n=12 cuts across both", 120,
                 _pool(10, "vrac") + _pool(10, "fruits", "fresh"), n=12))
    v.append(_sc("zone-pinned-not-considered", "Scoring ignores display pinning: all products compete (pinned zone is outside this rule)", 120, _pool(3), n=12))
    # ---- cold start
    cs = [_prod("a", hours="5", qty=_flat(1, 1)), _prod("b", hours="40", qty=_flat(50, 50)), _prod("c", hours="70", qty=_flat(20, 20))]
    for hist in (13, 14, 15):
        v.append(_sc(f"cold-hist-{hist}", f"Same three products at {hist} days of history: "
                     + ("cold start ranks by arrival" if hist < 14 else "sales popularity applies"), hist, cs))
    v.append(_sc("cold-hist-1", "One day of history is cold start", 1, cs))
    v.append(_sc("cold-four-ranks", "Cold start, 4 in a category: popularity 1, 2/3, 1/3, 0 by arrival order", 7,
                 [_prod("a", hours="3"), _prod("b", hours="20"), _prod("c", hours="40"), _prod("d", hours="60")]))
    v.append(_sc("cold-two-categories", "Cold start ranks inside each category separately", 7,
                 [_prod("v1", hours="3"), _prod("v2", hours="30"), _prod("f1", category="fruits", dlc_class="fresh", hours="60"),
                  _prod("f2", category="fruits", dlc_class="fresh", hours="1")]))
    v.append(_sc("cold-selection-n-12", "Cold start with 20 products, n=12: arrival rank plus arrival bonus decide", 5,
                 [_prod(f"p{i:02d}", hours=str(i * 3)) for i in range(1, 21)], n=12))
    v.append(_sc("cold-weekday-ignored", "Cold start ignores the weekday factor even with ratios present", 10,
                 [_prod("a", hours="10", wd="50", da="10"), _prod("b", hours="20", wd="1", da="10")]))
    v.append(_sc("cold-boundary-14-uses-sales", "At 14 days a seller with an old delivery beats a fresh slow product", 14,
                 [_prod("seller", hours="70", qty=_flat(9, 9)), _prod("new", hours="1", qty=_flat(1, 1))]))
    v.append(_sc("cold-15-no-weekday", "15 days: warm start but weekday factor not yet applied (needs more than 56)", 15,
                 [_prod("a", qty=_flat(2, 2), wd="15", da="10"), _prod("b", qty=_flat(2, 2), wd="10", da="10")]))
    # ---- weekday boundary and caps
    wk = lambda h: [_prod("a", qty=_flat(2, 2), wd="15", da="10"), _prod("b", qty=_flat(2, 2), wd="10", da="10")]
    for h in (55, 58):
        v.append(_sc(f"weekday-hist-{h}", f"History {h} days: weekday factor " + ("not applied" if h <= 56 else "applied"), h, wk(h)))
    v.append(_sc("weekday-57-cap-high", "57 days, ratio 5 capped to 2 and applied", 57,
                 [_prod("a", qty=_flat(1, 1), wd="50", da="10"), _prod("b", qty=_flat(1.5, 1.5), wd="10", da="10")]))
    v.append(_sc("weekday-56-no-cap-needed", "56 days: ratio 5 is ignored entirely, equal sales tie by id", 56,
                 [_prod("b", qty=_flat(1, 1), wd="50", da="10"), _prod("a", qty=_flat(1, 1), wd="10", da="10")]))
    v.append(_sc("weekday-exact-cap-2", "Ratio exactly 2: factor 2", 90,
                 [_prod("a", qty=_flat(1, 1), wd="20", da="10"), _prod("b", qty=_flat(2, 2), wd="10", da="10")]))
    v.append(_sc("weekday-exact-cap-half", "Ratio exactly 0.5: factor 0.5", 90,
                 [_prod("a", qty=_flat(4, 4), wd="5", da="10"), _prod("b", qty=_flat(2, 2), wd="10", da="10")]))
    v.append(_sc("weekday-missing-daily-avg", "weekday_avg without daily_avg: factor 1", 90,
                 [_prod("a", qty=_flat(1, 1)) | {"weekday_avg": "20"}, _prod("b", qty=_flat(1, 1), wd="10", da="10")]))
    v.append(_sc("weekday-missing-weekday-avg", "daily_avg without weekday_avg: factor 1", 90,
                 [_prod("a", qty=_flat(1, 1)) | {"daily_avg": "10"}, _prod("b", qty=_flat(1, 1), wd="10", da="10")]))
    v.append(_sc("weekday-fractional-ratio", "Ratio 1.25 (12.5 / 10) applied exactly", 90,
                 [_prod("a", qty=_flat(4, 4), wd="12.5", da="10"), _prod("b", qty=_flat(5, 5), wd="10", da="10")]))
    v.append(_sc("weekday-flips-cut", "Weekday factor moves a product across the n=12 cut", 120,
                 [_prod(f"p{i:02d}", qty=_flat(i, i), wd="10", da="10") for i in range(1, 13)]
                 + [_prod("late", qty=_flat(1, 1), wd="20", da="10"), _prod("early", qty=_flat(12, 12), wd="1", da="10")], n=12))
    # ---- custom weights and thresholds
    mix = [_prod("seller", qty=_flat(10, 10), hours="100", dlc="8"), _prod("fresh-in", qty=_flat(1, 1), hours="0", dlc="8"),
           _prod("expiring", qty=_flat(1, 1), hours="100", dlc="0")]
    v.append(_sc("weights-default-reference", "Reference ranking of the mix with default weights", 120, mix))
    v.append(_sc("weights-popularity-only", "Weights 1/0/0: popularity alone", 120, mix, weights={"pop": "1", "arr": "0", "clr": "0"}))
    v.append(_sc("weights-arrival-only", "Weights 0/1/0: arrival alone", 120, mix, weights={"pop": "0", "arr": "1", "clr": "0"}))
    v.append(_sc("weights-clearance-only", "Weights 0/0/1: clearance alone", 120, mix, weights={"pop": "0", "arr": "0", "clr": "1"}))
    v.append(_sc("weights-all-zero", "All weights 0: every score 0, order by id", 120, mix, weights={"pop": "0", "arr": "0", "clr": "0"}))
    v.append(_sc("weights-not-normalised", "Weights 0.6/0.6/0.6 are used as given (not rescaled to 1)", 120, mix,
                 weights={"pop": "0.6", "arr": "0.6", "clr": "0.6"}))
    v.append(_sc("weights-partial-override", "Only pop given: arr and clr keep their defaults 0.3 / 0.2", 120, mix, weights={"pop": "0.7"}))
    v.append(_sc("weights-cold-start", "Custom weights also apply under cold start (rank popularity)", 6,
                 [_prod("a", hours="5"), _prod("b", hours="50", dlc="1", dlc_class="fresh")], weights={"pop": "0.1", "arr": "0.1", "clr": "0.8"}))
    dl = [_prod("fresh3", category="fruits", dlc_class="fresh", dlc="3", qty=_flat(1, 1)),
          _prod("fresh1", category="fruits", dlc_class="fresh", dlc="1", qty=_flat(1, 1)),
          _prod("dry5", dlc_class="dry", dlc="5", qty=_flat(1, 1)),
          _prod("dry10", dlc_class="dry", dlc="10", qty=_flat(1, 1))]
    v.append(_sc("thresholds-default-reference", "Reference clearance with default thresholds (fresh 3 d, dry 10 d)", 120, dl))
    v.append(_sc("thresholds-custom-both", "Thresholds fresh 6 d, dry 20 d: ramps stretch", 120, dl, thresholds={"fresh": "6", "dry": "20"}))
    v.append(_sc("thresholds-partial", "Only fresh overridden to 1 d: dry keeps 10 d, fresh at 1 d is 0", 120, dl, thresholds={"fresh": "1"}))
    v.append(_sc("thresholds-fractional", "Threshold 2.5 days, DLC in 1 day: clearance 0.6", 120,
                 [_prod("a", category="fruits", dlc_class="fresh", dlc="1")], thresholds={"fresh": "2.5"}))
    v.append(_sc("thresholds-and-weights", "Custom weights and thresholds together re-rank toward clearance", 120, dl,
                 weights={"pop": "0.1", "arr": "0.1", "clr": "0.8"}, thresholds={"fresh": "2", "dry": "5"}))
    return v


def _dump(path: Path, data: list[dict]) -> None:
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def main() -> None:
    FIXTURES.mkdir(parents=True, exist_ok=True)
    pv, sv = pricing_vectors(), scoring_vectors()
    _dump(FIXTURES / "pricing_vectors.json", pv)
    _dump(FIXTURES / "scoring_vectors.json", sv)
    print(f"pricing_vectors.json: {len(pv)} cases; scoring_vectors.json: {len(sv)} cases")


if __name__ == "__main__":
    main()
