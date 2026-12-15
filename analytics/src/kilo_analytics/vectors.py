"""Deterministic generator of golden vectors: `uv run python -m kilo_analytics.vectors`."""

from __future__ import annotations

import json
import random
from pathlib import Path

from .pricing import compute_from_inputs
from .scoring import score_products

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


def _sc(id_, rationale, hist, products, weights=None, n=None):
    inp = {"store_history_days": hist, "products": products}
    if weights:
        inp["weights"] = weights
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
