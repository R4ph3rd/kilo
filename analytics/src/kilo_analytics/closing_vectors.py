"""Reference for month and year closures and perpetual grand totals (K-ANA-005).

`uv run python -m kilo_analytics.closing_vectors` writes fixtures/closing_vectors.json.
Integer micro-euros only; every sum is exact integer arithmetic. Format: README "Closing vectors".

Sources: tickets and refunds of fixtures/sales_day.json (one real-shaped synthetic day), spread over
several business days, plus small hand-made cases. Not real-world data.
"""

from __future__ import annotations

import json
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

from .ticket import extract_vat

FIXTURES = Path(__file__).resolve().parents[2] / "fixtures"
PARIS = ZoneInfo("Europe/Paris")
METHODS = ("cash", "card", "cheque", "voucher")


# ------------------------------------------------------------------ reference

def _add_vat(acc: dict, rows: list[dict], sign: int = 1) -> None:
    for v in rows:
        a = acc.setdefault(v["vatBps"], {"vatBps": v["vatBps"], "baseHtMicros": 0, "vatMicros": 0, "ttcMicros": 0})
        for k in ("baseHtMicros", "vatMicros", "ttcMicros"):
            a[k] += sign * v[k]


def totals(tickets: list[dict], refunds: list[dict]) -> dict:
    """Totals of any set of tickets and refunds (a day, a month, a year). Sums of per-ticket rows."""
    sv: dict[int, dict] = {}
    rv: dict[int, dict] = {}
    sales = {m: 0 for m in METHODS}
    refs = {m: 0 for m in METHODS}
    st = rt = 0
    for t in tickets:
        st += t["totalMicros"]
        _add_vat(sv, t["vat"])
        sales["cash"] -= t["changeMicros"]
        for p in t["payments"]:
            sales[p["method"]] += p["amountMicros"]
    for r in refunds:
        rt += r["amountMicros"]
        _add_vat(rv, r["vat"])
        refs[r["method"]] += r["amountMicros"]
    nv: dict[int, dict] = {}
    _add_vat(nv, list(sv.values()))
    _add_vat(nv, list(rv.values()), -1)
    return {
        "ticketCount": len(tickets),
        "refundCount": len(refunds),
        "salesTotalMicros": st,
        "refundsTotalMicros": rt,
        "netTotalMicros": st - rt,
        "byVat": [nv[k] for k in sorted(nv)],
        "byVatSales": [sv[k] for k in sorted(sv)],
        "byVatRefunds": [rv[k] for k in sorted(rv)],
        "byMethod": [{"method": m, "salesMicros": sales[m], "refundsMicros": refs[m], "netMicros": sales[m] - refs[m]}
                     for m in METHODS if sales[m] or refs[m]],
    }


ZERO_GRAND = {"salesMicros": 0, "refundsMicros": 0, "netMicros": 0}


def _grand_after(prior: dict, tot: dict) -> dict:
    s = prior["salesMicros"] + tot["salesTotalMicros"]
    r = prior["refundsMicros"] + tot["refundsTotalMicros"]
    return {"salesMicros": s, "refundsMicros": r, "netMicros": s - r}


def _local_month(closed_at: str) -> str:
    return datetime.fromisoformat(closed_at.replace("Z", "+00:00")).astimezone(PARIS).strftime("%Y-%m")


def day_zs(days: list[dict], prior: dict) -> tuple[list[dict], dict]:
    """Per-day Z records in the order given (= Z sequence order), with grand totals after each Z."""
    out, g = [], dict(prior)
    for i, d in enumerate(days):
        t = totals(d["tickets"], d["refunds"])
        g = _grand_after(g, t)
        out.append({
            "businessDate": d["businessDate"],
            "late": _local_month(d["closedAt"]) != d["businessDate"][:7],
            **{k: t[k] for k in ("ticketCount", "refundCount", "salesTotalMicros", "refundsTotalMicros", "netTotalMicros")},
            "grandTotals": dict(g),
        })
    return out, g


def closure(kind: str, period: str, days: list[dict], prior: dict, open_days: list[str] | None = None,
            closed_periods: list[str] | None = None, closed_months: list[str] | None = None) -> dict:
    """Closure result or error. Errors (proposed codes): already_closed, missing_z, months_not_closed."""
    closed_periods = closed_periods or []
    if period in closed_periods:
        return {"error": "already_closed"}
    mine = [d for d in days if d["businessDate"].startswith(period)]
    if kind == "month":
        missing = sorted(set(open_days or []) - {d["businessDate"] for d in mine})
        if missing:
            return {"error": "missing_z", "missingDates": missing}
    else:
        have = set(closed_months or [])
        missing = [f"{period}-{m:02d}" for m in range(1, 13) if f"{period}-{m:02d}" not in have]
        if missing:
            return {"error": "months_not_closed", "missingPeriods": missing}
    zs, g = day_zs(days, prior)
    inside = [z for z, d in zip(zs, days) if d["businessDate"].startswith(period)]
    t = totals([x for d in mine for x in d["tickets"]], [x for d in mine for x in d["refunds"]])
    res = {"kind": kind, "period": period, "dayCount": len(mine), "lateZDates": [z["businessDate"] for z in inside if z["late"]],
           **t, "grandTotals": inside[-1]["grandTotals"]}
    if kind == "year":
        res["months"] = []
        for m in range(1, 13):
            p = f"{period}-{m:02d}"
            md = [d for d in mine if d["businessDate"].startswith(p)]
            mt = totals([x for d in md for x in d["tickets"]], [x for d in md for x in d["refunds"]])
            res["months"].append({"period": p, **{k: mt[k] for k in ("ticketCount", "refundCount", "salesTotalMicros",
                                                                       "refundsTotalMicros", "netTotalMicros")}})
    return res


# ------------------------------------------------------------------ inputs

def _compact_ticket(t: dict, number: int) -> dict:
    e = t["expected"]
    return {"number": number, "totalMicros": e["totalMicros"], "changeMicros": e["changeMicros"],
            "payments": t["payments"], "vat": e["vat"]}


def _source() -> tuple[list[dict], list[dict]]:
    d = json.loads((FIXTURES / "sales_day.json").read_text(encoding="utf-8"))
    return d["tickets"], d["refunds"]


def _chunks(n: int, k: int) -> list[range]:
    q, r = divmod(n, k)
    out, i = [], 0
    for j in range(k):
        s = q + (1 if j < r else 0)
        out.append(range(i, i + s))
        i += s
    return out


def spread(dates: list[str], first_ticket: int = 1, first_refund: int = 1, closed_at=None) -> list[dict]:
    """Spread the sales_day tickets and refunds over `dates` (contiguous chunks). A refund goes to the day of
    its original ticket, or the next day when its index is a multiple of 3 (a refund of yesterday's ticket)."""
    tickets, refunds = _source()
    chunks = _chunks(len(tickets), len(dates))
    day_of = {tickets[i]["number"]: di for di, c in enumerate(chunks) for i in c}
    days = []
    tn = first_ticket
    renum: dict[int, int] = {}
    for di, c in enumerate(chunks):
        tk = []
        for i in c:
            renum[tickets[i]["number"]] = tn
            tk.append(_compact_ticket(tickets[i], tn))
            tn += 1
        days.append({"businessDate": dates[di], "closedAt": (closed_at(dates[di]) if closed_at else _utc(dates[di], "19:45")),
                     "tickets": tk, "refunds": []})
    placed = []
    for idx, r in enumerate(refunds):
        di = min(day_of[r["ticketNumber"]] + (1 if idx % 3 == 0 else 0), len(dates) - 1)
        placed.append((di, r["number"], r))
    rn = first_refund
    for di, _, r in sorted(placed, key=lambda x: (x[0], x[1])):
        days[di]["refunds"].append({"number": rn, "ticketNumber": renum[r["ticketNumber"]], "method": r["method"],
                                    "amountMicros": r["amountMicros"], "vat": r["vat"]})
        rn += 1
    return days


def _utc(day: str, local_hm: str) -> str:
    y, m, d = map(int, day.split("-"))
    h, mi = map(int, local_hm.split(":"))
    return datetime(y, m, d, h, mi, tzinfo=PARIS).astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def open_days(year: int, month: int) -> list[str]:
    """Monday to Saturday."""
    d, out = date(year, month, 1), []
    while d.month == month:
        if d.weekday() != 6:
            out.append(d.isoformat())
        d += timedelta(days=1)
    return out


# ------------------------------------------------------------------ vectors

def _mk(id_, kind, rationale, inputs, expected):
    return {"id": id_, "kind": kind, "inputs": inputs, "expected": expected, "rationale": rationale}


def _tk(number, lines_ttc, pay, change=0):
    """Hand-made ticket: lines_ttc = [(ttc_micros, vat_bps)], pay = [(method, amount)]."""
    per: dict[int, int] = {}
    for ttc, bps in lines_ttc:
        per[bps] = per.get(bps, 0) + ttc
    vat = []
    for bps in sorted(per):
        ht, v = extract_vat(per[bps], bps)
        vat.append({"vatBps": bps, "baseHtMicros": ht, "vatMicros": v, "ttcMicros": per[bps]})
    return {"number": number, "totalMicros": sum(per.values()), "changeMicros": change,
            "payments": [{"method": m, "amountMicros": a} for m, a in pay], "vat": vat}


def _rf(number, ticket_number, method, lines_ttc):
    t = _tk(0, lines_ttc, [])
    return {"number": number, "ticketNumber": ticket_number, "method": method, "amountMicros": t["totalMicros"], "vat": t["vat"]}


def _day(d, tickets, refunds, hm="19:45", closed_at=None):
    return {"businessDate": d, "closedAt": closed_at or _utc(d, hm), "tickets": tickets, "refunds": refunds}


E = 1_000_000


def closing_vectors() -> list[dict]:
    v = []

    def seq(id_, why, days, prior=None):
        prior = prior or dict(ZERO_GRAND)
        zs, g = day_zs(days, prior)
        inp = {"priorGrandTotals": prior, "days": days}
        v.append(_mk(id_, "grand_totals", why, inp, {"zs": zs, "grandTotals": g}))

    def clo(id_, why, kind, period, days, prior=None, **kw):
        prior = prior or dict(ZERO_GRAND)
        inp = {"closure": {"kind": kind, "period": period}, "priorGrandTotals": prior, "days": days}
        for k, name in (("open_days", "openDays"), ("closed_periods", "closedPeriods"), ("closed_months", "closedMonths")):
            if kw.get(k) is not None:
                inp[name] = kw[k]
        v.append(_mk(id_, f"{kind}_closure", why, inp, closure(kind, period, days, prior, **kw)))

    # --- hand-made grand totals
    t1 = _tk(1, [(10 * E, 550), (5 * E, 1000)], [("card", 15 * E)])
    t2 = _tk(2, [(20 * E, 2000)], [("cash", 50 * E)], change=30 * E)
    t3 = _tk(3, [(7_500_000, 0)], [("cash", 5 * E), ("cheque", 2_500_000)])
    r1 = _rf(1, 1, "card", [(5 * E, 1000)])
    seq("grand-single-day", "One day: grand totals equal the day totals; change tendered reduces cash sales",
        [_day("2026-03-02", [t1, t2], [])])
    seq("grand-refund-reduces-net", "A refund adds to the refund grand total and lowers the net grand total; sales total untouched",
        [_day("2026-03-02", [t1, t2], [r1])])
    seq("grand-accumulates-never-resets", "Three consecutive days across a month end: grand totals keep accumulating",
        [_day("2026-03-31", [t1], []), _day("2026-04-01", [t2], [r1]), _day("2026-04-02", [t3], [])])
    seq("grand-refund-only-day", "A day with only a refund (of an earlier ticket): sales unchanged, net decreases",
        [_day("2026-03-02", [t1, t2], []), _day("2026-03-03", [], [r1])])
    seq("grand-net-negative", "A first Z with only a refund: the net grand total is negative (-12 EUR) after it, nothing is clamped; the next sale brings it back",
        [_day("2026-03-03", [], [_rf(1, 99, "cash", [(12 * E, 550)])]), _day("2026-03-04", [t1], [])])
    seq("grand-empty-day", "A closed day with no activity: zero Z, grand totals unchanged",
        [_day("2026-03-02", [t1], []), _day("2026-03-03", [], []), _day("2026-03-04", [t3], [])])
    seq("grand-from-prior", "Grand totals continue from the previous year's totals (prior given), never reset",
        [_day("2027-01-02", [t1], [r1])], {"salesMicros": 1_000_000 * E, "refundsMicros": 20_000 * E, "netMicros": 980_000 * E})
    seq("grand-late-z-closed-next-month", "Z of 2026-10-31 closed on 2026-11-02 at 03:10 (any hour): flagged late, order follows Z sequence",
        [_day("2026-10-30", [t1], []), _day("2026-10-31", [t2], [], closed_at=_utc("2026-11-02", "03:10")), _day("2026-11-03", [t3], [])])

    # --- hand-made closures: VAT rates and payment methods
    hm = [_day("2026-05-04", [t1, t2], [r1]), _day("2026-05-05", [t3, _tk(4, [(33 * E, 550), (11 * E, 2000)], [("voucher", 10 * E), ("card", 34 * E)])],
                                                    [_rf(2, 3, "cash", [(2_500_000, 0)]), _rf(3, 4, "card", [(11 * E, 2000)])])]
    clo("month-all-rates-all-methods", "Month with 0, 5.5, 10 and 20 percent VAT, cash with change, card, cheque, voucher, refunds on two methods",
        "month", "2026-05", hm, open_days=["2026-05-04", "2026-05-05"])
    clo("month-single-rate", "Month with one VAT rate and one method: byVat has one entry, byMethod one",
        "month", "2026-05", [_day("2026-05-04", [_tk(1, [(10 * E, 550)], [("card", 10 * E)])], [])], open_days=["2026-05-04"])
    clo("month-zero-activity", "Month whose only day has no sales: all zero, empty lists, grand totals carried from prior",
        "month", "2026-05", [_day("2026-05-04", [], [])], {"salesMicros": 5 * E, "refundsMicros": 1 * E, "netMicros": 4 * E},
        open_days=["2026-05-04"])

    # --- sales_day based months
    nov = open_days(2026, 11)
    clo("month-2026-11-full", "November 2026: the 276 tickets and 11 refunds of sales_day.json spread over 25 open days (Mon-Sat)",
        "month", "2026-11", spread(nov), open_days=nov)
    # late Z: October closes after its last Z closed in November, then November continues the grand totals
    octd = open_days(2026, 10)
    oct_days = spread(octd, closed_at=lambda d: _utc("2026-11-02", "08:10") if d == "2026-10-31" else _utc(d, "19:45"))
    clo("month-2026-10-with-late-z", "October 2026: the Z of 10-31 (Saturday) is closed on 11-02 at 08:10 local, still counted in October",
        "month", "2026-10", oct_days, open_days=octd)
    after_oct = day_zs(oct_days, dict(ZERO_GRAND))[1]
    nov_days = spread(nov, first_ticket=277, first_refund=12)
    clo("month-2026-11-continues-grand", "November after October is closed: grand totals continue from October's, nothing reset",
        "month", "2026-11", oct_days + nov_days, open_days=nov)
    assert after_oct["salesMicros"] > 0
    # refused closures
    clo("month-refused-missing-z", "A day of the month has no Z (2026-11-05 missing): closure refused, the missing date is listed",
        "month", "2026-11", [d for d in spread(nov) if d["businessDate"] != "2026-11-05"], open_days=nov)
    clo("month-refused-already-closed", "Month already closed: second closure refused",
        "month", "2026-11", spread(nov), open_days=nov, closed_periods=["2026-11"])
    v.append(_mk("late-z-after-month-closed-refused", "late_z",
                 "A Z for 2026-10-31 arrives after October is closed: refused (a new Z cannot join a closed month)",
                 {"closedPeriods": ["2026-10"], "z": {"businessDate": "2026-10-31"}},
                 {"error": "month_already_closed"}))
    v.append(_mk("late-z-open-month-accepted", "late_z",
                 "A Z for 2026-10-31 arrives while October is still open (even in November): accepted",
                 {"closedPeriods": ["2026-09"], "z": {"businessDate": "2026-10-31"}},
                 {"accepted": True}))

    # --- years
    months = [m for m in range(1, 13)]
    ydays = []
    for m in months:
        od = open_days(2026, m)
        ydays += [od[0], od[-1]]
    yd = spread(ydays)
    ym = [f"2026-{m:02d}" for m in months]
    clo("year-2026-full", "Year 2026: 24 days (first and last open day of each month) built from sales_day.json; year totals equal the sum of the 12 months",
        "year", "2026", yd, closed_months=ym)
    clo("year-2026-refused-open-month", "Year closure with December not closed: refused, December listed",
        "year", "2026", yd, closed_months=ym[:-1])
    clo("year-2026-already-closed", "Year already closed: refused", "year", "2026", yd, closed_months=ym, closed_periods=["2026"])
    # next year continues
    y27 = spread(["2027-01-04", "2027-01-30"], first_ticket=277, first_refund=12)
    clo("month-2027-01-continues-after-year", "January 2027 after the 2026 year closure: grand totals continue (never reset at year end)",
        "month", "2027-01", yd + y27, open_days=["2027-01-04", "2027-01-30"])
    return v


def _dump(path: Path, data: list[dict]) -> None:
    """One case per line (tickets would make an indented file huge)."""
    body = ",\n".join("  " + json.dumps(c, ensure_ascii=False, separators=(",", ":")) for c in data)
    path.write_text("[\n" + body + "\n]\n", encoding="utf-8")


def main() -> None:
    FIXTURES.mkdir(parents=True, exist_ok=True)
    cv = closing_vectors()
    _dump(FIXTURES / "closing_vectors.json", cv)
    print(f"closing_vectors.json: {len(cv)} cases")


if __name__ == "__main__":
    main()
