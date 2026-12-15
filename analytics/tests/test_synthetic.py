import gzip
import json
from collections import Counter, defaultdict
from pathlib import Path

import pytest

from kilo_analytics import gs1, synthetic as syn

FIX = Path(__file__).resolve().parents[1] / "fixtures"


def test_check_digit_known_values():
    assert gs1.check_digit("400638133393") == 1  # GS1 spec example 4006381333931
    assert gs1.is_valid_gtin("4006381333931")
    assert not gs1.is_valid_gtin("4006381333932")


def test_gs1_parser_edge_cases():
    g = gs1.gtin14(gs1.with_check_digit("376000000001"))
    s = f"01{g}10AB{gs1.GS}17261200"
    assert gs1.parse(s)["lot"] == "AB"
    assert gs1.parse(s)["expiry"] == "2026-12-31"  # DD=00 is end of month
    assert gs1.parse(f"(01){g}(10)X1(3102)001234")["net_weight_g"] == 12340
    with pytest.raises(ValueError):
        gs1.parse("99123")
    with pytest.raises(ValueError):
        gs1.parse(f"01{g[:-1]}{(int(g[-1]) + 1) % 10}")  # wrong check digit


def test_parcels_shape_and_mix():
    items = syn.parcels(42, 120)
    assert len(items) == 120
    assert Counter(i["code_type"] for i in items) == {
        "gs1_128": 42, "ean13": 30, "gs1_datamatrix": 18, "proprietary": 18, "unreadable": 12,
    }
    assert len({i["supplier"] for i in items}) == 6
    assert len({i["id"] for i in items}) == 120
    assert {"bulk", "produce", "packaged"} == {i["kind"] for i in items}
    assert any("\x1d" in i["raw_code"] and i["raw_code"].startswith("]d2") for i in items)
    assert all(i["raw_code"] == "" for i in items if i["code_type"] == "unreadable")


def test_gs1_strings_decode_to_expected():
    for i in syn.parcels(7, 300):
        t, raw, exp = i["code_type"], i["raw_code"], i["expected"]
        if t in ("gs1_128", "gs1_datamatrix"):
            assert gs1.parse(raw) == exp, i["id"]
            assert gs1.is_valid_gtin(exp["gtin"][1:]) or gs1.is_valid_gtin(exp["gtin"])
        elif t == "ean13":
            assert len(raw) == 13 and gs1.is_valid_gtin(raw)
            assert exp["gtin"] == "0" + raw and exp["lot"] is None
        else:
            assert all(v is None for v in exp.values())
            if t == "unreadable":
                assert raw == ""
            else:
                assert not raw.isdigit() or len(raw) != 13  # not mistaken for an EAN


def test_committed_parcels_fixture_matches_generator():
    committed = json.loads((FIX / "parcels_sample.json").read_text(encoding="utf-8"))
    assert committed == syn.parcels(42, 120)


def test_determinism(tmp_path):
    a, b, c = tmp_path / "a.jsonl.gz", tmp_path / "b.jsonl.gz", tmp_path / "c.jsonl.gz"
    for p, seed in ((a, 3), (b, 3), (c, 4)):
        syn.write_jsonl(*syn.store_year(seed, "produce", 40), p)
    assert a.read_bytes() == b.read_bytes()
    assert a.read_bytes() != c.read_bytes()
    assert json.dumps(syn.parcels(5)) == json.dumps(syn.parcels(5))


def test_committed_month_fixture_matches_generator(tmp_path):
    p = tmp_path / "m.json"
    syn.write_month_json(*syn.store_year(42, "bulk", 30), p)
    assert p.read_bytes() == (FIX / "store_month_bulk.json").read_bytes()
    assert (FIX / "store_month_bulk.json").stat().st_size < 2_000_000


def _replay(meta, events):
    """Independent check: lot stock never negative, nothing sold before reception, after expiry, or out of FEFO order."""
    unit_of = {p["id"]: p["unit"] for p in meta["products"]}
    bulk = meta["kind"] == "bulk"
    lots = {}  # id -> dict(product, expiry, received, stock (shelf/backroom), bin)
    bins = {}
    last_date = ""
    for ev in events:
        typ, d = ev[0], ev[1]
        assert d >= last_date
        last_date = d
        if typ == "delivery":
            _, _, sup, pid, lot, qty, exp, _k = ev
            assert lot not in lots and qty > 0 and exp > d
            lots[lot] = {"p": pid, "exp": exp, "rec": d, "stock": qty, "bin": 0}
        elif typ == "fill":
            _, _, binid, pid, lot, q, closes = ev
            L = lots[lot]
            assert L["p"] == pid and L["rec"] <= d <= L["exp"] and 0 < q <= L["stock"]
            # FEFO for bin fills: earliest expiry among lots with backroom stock
            cands = [l for l in lots.values() if l["p"] == pid and l["stock"] > 0 and l["exp"] >= d]
            assert L["exp"] == min(l["exp"] for l in cands)
            assert closes == bins.get(pid)
            if closes:
                assert lots[closes]["bin"] == 0  # a bin is refilled only when empty
            L["stock"] -= q
            L["bin"] += q
            bins[pid] = lot
        elif typ == "sale":
            _, _, tk, pid, qty, lot = ev
            L = lots[lot]
            assert L["p"] == pid and qty > 0
            assert L["rec"] <= d <= L["exp"], "sold before reception or after expiry"
            if bulk:
                assert bins[pid] == lot
                assert L["bin"] >= qty
                L["bin"] -= qty
            else:
                cands = [l for l in lots.values() if l["p"] == pid and l["stock"] > 0 and l["exp"] >= d]
                assert L["exp"] == min(l["exp"] for l in cands), "FEFO violated"
                assert L["stock"] >= qty
                L["stock"] -= qty
            if unit_of[pid] == "unit":
                assert float(qty).is_integer()
        elif typ == "waste":
            _, _, pid, lot, qty, reason = ev
            L = lots[lot]
            assert L["exp"] < d and qty > 0
            if reason == "expiry":
                assert L["stock"] == qty
                L["stock"] = 0
            else:
                assert L["bin"] == qty
                L["bin"] = 0
                bins.pop(pid, None)
        elif typ == "stockout":
            _, _, tk, pid, missing = ev
            assert missing > 0
            assert not any(l["p"] == pid and l["stock"] > 0 and l["exp"] >= d for l in lots.values())
            if bulk:
                assert bins.get(pid) is None or lots[bins[pid]]["bin"] == 0
        else:
            raise AssertionError(typ)
    return lots


@pytest.mark.parametrize("kind", ["bulk", "produce"])
def test_fefo_consistent(kind):
    meta, events = syn.store_year(11, kind, 120)
    _replay(meta, events)
    assert Counter(e[0] for e in events)["sale"] > 10000


def test_committed_month_sample_is_consistent():
    doc = json.loads((FIX / "store_month_bulk.json").read_text(encoding="utf-8"))
    _replay(doc["meta"], doc["events"])


@pytest.mark.parametrize("kind", ["bulk", "produce"])
def test_year_size_and_gz_roundtrip(kind, tmp_path):
    meta, events = syn.store_year(42, kind, 365)
    p = tmp_path / "y.jsonl.gz"
    syn.write_jsonl(meta, events, p)
    m2, e2 = syn.read_jsonl(p)
    assert (m2, e2) == (meta, json.loads(json.dumps(events)))
    tickets = {e[2] for e in events if e[0] == "sale"}
    open_days = {e[1] for e in events if e[0] == "sale"}
    assert len(open_days) == 313  # 365 days minus Sundays (2026 has 52 Sundays)
    assert 140 <= len(tickets) / len(open_days) <= 160
    lines = sum(1 for e in events if e[0] == "sale")
    assert 2.8 <= lines / len(tickets) <= 3.4
    assert len(open_days) and meta["synthetic"] is True
