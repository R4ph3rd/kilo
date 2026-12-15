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
