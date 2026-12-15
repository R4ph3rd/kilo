"""Reference ticket engine for checkout (oracle for packages/core src/pos).

Integers only: money in micro-euros, weights in grams, piece quantities in
milli-units, rates in basis points. No floats, no Decimal needed because every
operation is an integer ratio rounded half up.

Rules are those of docs/plans/m2-checkout/briefs/VECTORS.md; the places where that
format was silent are listed in analytics/README.md ("Checkout rule interpretations").
"""

from __future__ import annotations

CENT = 10_000  # micros
# Unit to which the HT part of a VAT extraction is rounded. VECTORS.md gives
# `ht = round_half_up(ttc * 10000 / (10000 + bps))` without a unit, read literally as
# whole micros. Set to CENT to round HT to the cent instead (see README, interpretation 4).
HT_UNIT = 1

PAYMENT_METHODS = ("cash", "card", "cheque", "voucher")


class TicketError(Exception):
    def __init__(self, code: str):
        super().__init__(code)
        self.code = code


def rhu(num: int, den: int) -> int:
    """Round half up of num/den for num >= 0, den > 0."""
    if num < 0 or den <= 0:
        raise ValueError("rhu needs num >= 0 and den > 0")
    return (2 * num + den) // (2 * den)


def _cents_of(num: int, den: int) -> int:
    """Micros value (a multiple of one cent) of num/den micros, half up to the cent."""
    return rhu(num, den * CENT) * CENT


def _discount_amount(base: int, disc: dict | None) -> int:
    if disc is None:
        return 0
    if disc["type"] == "percent":
        bps = disc["bps"]
        if bps < 0:
            raise TicketError("invalid_discount")
        if bps > 10_000:
            raise TicketError("discount_exceeds_total")
        amount = _cents_of(base * bps, 10_000)
    elif disc["type"] == "amount":
        amount = disc["amountMicros"]
        if amount < 0:
            raise TicketError("negative_amount")
    else:
        raise TicketError("invalid_discount")
    if amount > base:
        raise TicketError("discount_exceeds_total")
    return amount


def line_gross(line: dict) -> int:
    """Line total before the line discount, in micros (whole cents)."""
    if line["vatBps"] < 0:
        raise TicketError("invalid_vat")
    k = line["kind"]
    if k == "unit":
        if line["quantityMilli"] <= 0:
            raise TicketError("invalid_quantity")
        if line["unitPriceMicros"] < 0:
            raise TicketError("negative_amount")
        return _cents_of(line["quantityMilli"] * line["unitPriceMicros"], 1000)
    if k == "weight":
        g, t = line["grossGrams"], line["tareGrams"]
        if g <= 0 or t < 0:
            raise TicketError("invalid_quantity")
        if line["pricePerKgMicros"] < 0:
            raise TicketError("negative_amount")
        if t > g:
            raise TicketError("tare_exceeds_gross")
        return _cents_of((g - t) * line["pricePerKgMicros"], 1000)
    if k in ("free", "label_price"):
        if line["amountMicros"] < 0:
            raise TicketError("negative_amount")
        return line["amountMicros"]
    if k == "label_weight":
        if line["grams"] <= 0:
            raise TicketError("invalid_quantity")
        if line["pricePerKgMicros"] < 0:
            raise TicketError("negative_amount")
        return _cents_of(line["grams"] * line["pricePerKgMicros"], 1000)
    raise TicketError("unknown_line_kind")


def net_grams(line: dict) -> int | None:
    k = line["kind"]
    if k == "weight":
        return line["grossGrams"] - line["tareGrams"]
    if k == "label_weight":
        return line["grams"]
    return None


def extract_vat(ttc: int, bps: int) -> tuple[int, int]:
    """(ht, vat) from a TTC amount."""
    unit = HT_UNIT
    ht = rhu(ttc * 10_000, (10_000 + bps) * unit) * unit
    return ht, ttc - ht


def price_ticket(case: dict) -> dict:
    """Prices lines, discounts and VAT. Raises TicketError. No payment handling.

    Every input line is priced and validated, cancelled ones included (they keep their net total
    in lineTotalsMicros but are excluded from every sum).
    """
    lines = case["lines"]
    nets: list[int] = []
    line_discounts: list[int] = []
    for line in lines:
        g = line_gross(line)
        d = _discount_amount(g, line.get("discount"))
        nets.append(g - d)
        line_discounts.append(d)
    cancelled = set(case.get("cancelledLineIndexes") or [])
    if any(i < 0 or i >= len(lines) for i in cancelled):
        raise TicketError("invalid_cancelled_index")
    gross_by_rate: dict[int, int] = {}
    for i, line in enumerate(lines):
        if i in cancelled:
            continue
        gross_by_rate[line["vatBps"]] = gross_by_rate.get(line["vatBps"], 0) + nets[i]
    base = sum(gross_by_rate.values())
    disc = _discount_amount(base, case.get("discount"))
    # spread pro rata to TTC per rate, floor to the cent, remainder cents on the largest rate
    # (ties: the higher rate)
    shares = {r: 0 for r in gross_by_rate}
    if disc and base:
        dc, bc = disc // CENT, base // CENT
        for r, g in gross_by_rate.items():
            shares[r] = (dc * (g // CENT) // bc) * CENT
        largest = max(gross_by_rate, key=lambda r: (gross_by_rate[r], r))
        shares[largest] += disc - sum(shares.values())
    vat = []
    total = 0
    for r in sorted(gross_by_rate):
        ttc = gross_by_rate[r] - shares[r]
        ht, v = extract_vat(ttc, r)
        vat.append({"vatBps": r, "baseHtMicros": ht, "vatMicros": v, "ttcMicros": ttc})
        total += ttc
    # paid amount per line (after line and ticket discounts), for refunds: the rate's ticket
    # discount share is spread over its active lines pro rata to their net, floor to the cent,
    # remainder cents on the largest line of that rate (ties: the last one)
    paid = list(nets)
    for i in cancelled:
        paid[i] = 0
    for r, sh in shares.items():
        idx = [i for i in range(len(lines)) if i not in cancelled and lines[i]["vatBps"] == r]
        g = gross_by_rate[r]
        if not sh or not g:
            continue
        cuts = {i: (sh // CENT * (nets[i] // CENT) // (g // CENT)) * CENT for i in idx}
        big = max(idx, key=lambda i: (nets[i], i))
        cuts[big] += sh - sum(cuts.values())
        for i in idx:
            paid[i] = nets[i] - cuts[i]
    return {
        "lineTotalsMicros": nets,
        "lineDiscountsMicros": sum(d for i, d in enumerate(line_discounts) if i not in cancelled),
        "discountMicros": disc,
        "totalMicros": total,
        "vat": vat,
        "paidLineTotalsMicros": paid,
    }


def settle(total: int, payments: list[dict]) -> int:
    """Returns change. Change only from cash and never above the cash tendered."""
    paid = 0
    cash = 0
    for p in payments:
        if p["amountMicros"] < 0:
            raise TicketError("negative_amount")
        paid += p["amountMicros"]
        if p["method"] == "cash":
            cash += p["amountMicros"]
    if paid < total:
        raise TicketError("insufficient_payment")
    change = paid - total
    if change > cash:
        raise TicketError("overpayment_non_cash")
    return change


def compute_ticket(case: dict, with_paid: bool = False) -> dict:
    """The `expected` object of a VECTORS.md case (`with_paid` adds paidLineTotalsMicros)."""
    try:
        priced = price_ticket(case)
        change = settle(priced["totalMicros"], case.get("payments") or [])
    except TicketError as e:
        return {"lineTotalsMicros": None, "lineDiscountsMicros": None, "discountMicros": None,
                "totalMicros": None, "vat": None, "changeMicros": None, "error": e.code}
    priced["changeMicros"] = change
    priced["error"] = None
    if not with_paid:
        del priced["paidLineTotalsMicros"]
    return priced


# ---------------------------------------------------------------- stock allocation

def _cmp_expiry(l: dict) -> tuple:
    return (l.get("expiry") is None, l.get("expiry") or "", l["receivedAt"], l["id"])


def draw_order(lots: list[dict], last_filled: dict[str, str]) -> list[dict]:
    """Lots in draw order. FEFO: earliest expiry, then oldest reception, then id; no expiry last.
    Bulk bin: lots filled into the bin come first, latest fill first, then the rest in FEFO order."""
    def key(l):
        f = last_filled.get(l["id"])
        # latest fill first: negate by inverting the string order through a tuple of sorted rank
        return (f is None, _InvStr(f or ""), _cmp_expiry(l))
    return sorted(lots, key=key)


class _InvStr(str):
    def __lt__(self, other):
        return str.__gt__(self, other)

    def __gt__(self, other):
        return str.__lt__(self, other)


def allocate(lots: list[dict], bins: list[dict], consumptions: list[dict]) -> tuple[list[list[dict]], dict[str, int]]:
    """Allocates consumptions in the given (time) order. Each consumption: {at, productId, quantity}.
    Returns (allocations per consumption, remaining per lot).

    Invariant 6: a bin product draws the lot of the latest fill (at or before `at`) first, then
    the other filled lots (latest fill first), then the remaining lots in FEFO order. Other products
    draw in FEFO order. A shortfall is added to the last lot in draw order and flagged oversold.
    """
    remaining = {l["id"]: l["openingQty"] for l in lots}
    by_product: dict[str, list[dict]] = {}
    for l in lots:
        by_product.setdefault(l["productId"], []).append(l)
    bins_by_product = {b["productId"]: b for b in bins}
    out = []
    for c in consumptions:
        q = c["quantity"]
        if q <= 0:
            out.append([])
            continue
        last_filled: dict[str, str] = {}
        b = bins_by_product.get(c["productId"])
        if b:
            for f in b["fills"]:
                if f["at"] <= c["at"] and f["at"] > last_filled.get(f["lotId"], ""):
                    last_filled[f["lotId"]] = f["at"]
        order = draw_order(by_product[c["productId"]], last_filled)
        taken: dict[str, int] = {}
        left = q
        for l in order:
            if left == 0:
                break
            take = min(left, max(0, remaining[l["id"]]))
            if take > 0:
                taken[l["id"]] = take
                left -= take
                remaining[l["id"]] -= take
        oversold_lot = None
        if left:
            oversold_lot = order[-1]["id"]
            taken[oversold_lot] = taken.get(oversold_lot, 0) + left
            remaining[oversold_lot] -= left
        rows = []
        for l in order:
            if l["id"] in taken:
                row = {"lotId": l["id"], "quantity": taken[l["id"]]}
                if l["id"] == oversold_lot:
                    row["oversold"] = True
                rows.append(row)
        out.append(rows)
    return out, remaining


# ---------------------------------------------------------------- refunds and Z

def sold_quantity(line: dict) -> int:
    """Quantity a refund counts in: milli-units (unit), net grams (weight, label_weight), 1 (free, label_price)."""
    k = line["kind"]
    if k == "unit":
        return line["quantityMilli"]
    if k in ("weight", "label_weight"):
        return net_grams(line)
    return 1


def refund_ticket(ticket: dict, paid: list[int], earlier: list[dict], request: list[dict]) -> dict:
    """Refund of lines of a validated ticket. request: [{lineIndex, quantity}];
    earlier: refunds already made on this ticket (same shape as the refunds this returns).

    Amount per line: pro rata to the line's paid total (after line and ticket discounts),
    `paid * qty / sold` half up to the cent; refunding the whole remaining quantity returns exactly
    what is left of the paid total. Returns {lines: [{lineIndex, quantity, amountMicros}],
    amountMicros, vat}; the VAT breakdown groups line amounts per rate and extracts HT per rate.
    """
    lines = ticket["lines"]
    cancelled = set(ticket.get("cancelledLineIndexes") or [])
    if not request:
        raise TicketError("empty_refund")
    seen = set()
    out_lines = []
    for r in request:
        i, q = r["lineIndex"], r["quantity"]
        if i < 0 or i >= len(lines) or i in cancelled:
            raise TicketError("unknown_line")
        if i in seen:
            raise TicketError("duplicate_line")
        seen.add(i)
        if q <= 0:
            raise TicketError("invalid_quantity")
        sold = sold_quantity(lines[i])
        prior = [x for e in earlier for x in e["lines"] if x["lineIndex"] == i]
        remaining = sold - sum(x["quantity"] for x in prior)
        if q > remaining:
            raise TicketError("quantity_exceeds_sold")
        prior_amt = sum(x["amountMicros"] for x in prior)
        if q == remaining:
            amount = paid[i] - prior_amt
        else:
            amount = min(_cents_of(paid[i] * q, sold), paid[i] - prior_amt)
        out_lines.append({"lineIndex": i, "quantity": q, "amountMicros": amount})
    per_rate: dict[int, int] = {}
    for l in out_lines:
        r = lines[l["lineIndex"]]["vatBps"]
        per_rate[r] = per_rate.get(r, 0) + l["amountMicros"]
    vat = []
    for r in sorted(per_rate):
        ht, v = extract_vat(per_rate[r], r)
        vat.append({"vatBps": r, "baseHtMicros": ht, "vatMicros": v, "ttcMicros": per_rate[r]})
    return {"lines": out_lines, "amountMicros": sum(l["amountMicros"] for l in out_lines), "vat": vat}


def _add_vat(acc: dict[int, dict], rows: list[dict], sign: int = 1) -> None:
    for v in rows:
        a = acc.setdefault(v["vatBps"], {"vatBps": v["vatBps"], "baseHtMicros": 0, "vatMicros": 0, "ttcMicros": 0})
        for k in ("baseHtMicros", "vatMicros", "ttcMicros"):
            a[k] += sign * v[k]


METHODS = ("cash", "card", "cheque", "voucher")


def z_report(opening_float: int, tickets: list[dict], refunds: list[dict]) -> dict:
    """tickets: [{payments, cancelledLineIndexes, expected}] ; refunds: [{method?, amountMicros, vat}].
    Field names follow ZTotals in packages/core/src/pos/closing.ts. A refund without a method is cash."""
    sales_vat: dict[int, dict] = {}
    refund_vat: dict[int, dict] = {}
    sales = {m: 0 for m in METHODS}
    refs = {m: 0 for m in METHODS}
    sales_total = refund_total = cancelled_lines = 0
    for t in tickets:
        e = t["expected"]
        sales_total += e["totalMicros"]
        cancelled_lines += len(t.get("cancelledLineIndexes") or [])
        sales["cash"] -= e["changeMicros"]
        _add_vat(sales_vat, e["vat"])
        for p in t["payments"]:
            sales[p["method"]] += p["amountMicros"]
    for r in refunds:
        refund_total += r["amountMicros"]
        refs[r.get("method") or "cash"] += r["amountMicros"]
        _add_vat(refund_vat, r["vat"])
    net_vat: dict[int, dict] = {}
    _add_vat(net_vat, list(sales_vat.values()))
    _add_vat(net_vat, list(refund_vat.values()), -1)
    return {
        "salesCount": len(tickets),
        "refundsCount": len(refunds),
        "abandonedCount": 0,
        "cancelledLinesCount": cancelled_lines,
        "salesTotalMicros": sales_total,
        "refundsTotalMicros": refund_total,
        "netTotalMicros": sales_total - refund_total,
        "byMethod": [{"method": m, "salesMicros": sales[m], "refundsMicros": refs[m],
                      "netMicros": sales[m] - refs[m]} for m in METHODS if sales[m] or refs[m]],
        "byVat": [net_vat[r] for r in sorted(net_vat)],
        "byVatSales": [sales_vat[r] for r in sorted(sales_vat)],
        "byVatRefunds": [refund_vat[r] for r in sorted(refund_vat)],
        "openingFloatMicros": opening_float,
        "cashExpectedMicros": opening_float + sales["cash"] - refs["cash"],
    }
