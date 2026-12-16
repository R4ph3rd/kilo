from kilo_analytics.scoring import arrival_score, clearance_score, score_products, select_dynamic
from fractions import Fraction


def test_arrival():
    assert arrival_score("0") == 1 and arrival_score("36") == Fraction(1, 2) and arrival_score("72") == 0 and arrival_score(None) == 0


def test_clearance():
    assert clearance_score("3", "fresh") == 0 and clearance_score("0", "fresh") == 1
    assert clearance_score("5", "dry") == Fraction(1, 2) and clearance_score("-1", "dry") == 1


def test_stockout_excluded_and_ties():
    base = {"category": "c", "dlc_class": "dry", "qty_last_14": ["1"] * 14}
    prods = [{**base, "id": "b", "stock_qty": "1"}, {**base, "id": "a", "stock_qty": "1"}, {**base, "id": "z", "stock_qty": "0"}]
    assert select_dynamic(prods) == ["a", "b"]


def test_low_stock_rule():
    from kilo_analytics.scoring import low_stock
    assert low_stock({"id": "a", "stock_qty": "9", "daily_avg": "10"})
    assert not low_stock({"id": "a", "stock_qty": "10", "daily_avg": "10"})
    assert not low_stock({"id": "a", "stock_qty": "0", "daily_avg": "10"})
    assert low_stock({"id": "a", "stock_qty": "4", "low_stock_threshold": "5"})
    assert not low_stock({"id": "a", "stock_qty": "5", "low_stock_threshold": "5"})
    assert not low_stock({"id": "a", "stock_qty": "1", "daily_avg": "0"})


def test_reason_ties():
    from fractions import Fraction as F
    from kilo_analytics.scoring import reason_of
    assert reason_of(F(1), F(1), F(1)) == "top"
    assert reason_of(F(0), F(1), F(1)) == "new"
    assert reason_of(F(0), F(0), F(1)) == "expiring"


def test_extended_scoring_vector_counts():
    import json
    from pathlib import Path
    from kilo_analytics import vectors
    cases = json.loads((Path(vectors.__file__).resolve().parents[2] / "fixtures" / "scoring_vectors.json").read_text())
    assert len(cases) >= 100 and len({c["id"] for c in cases}) == len(cases)
