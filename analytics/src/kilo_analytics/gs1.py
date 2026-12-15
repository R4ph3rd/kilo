"""Minimal independent GS1 element-string parser and encoder (standard library only).

Supported application identifiers: 01 (GTIN-14), 10 (lot, variable up to 20),
15 (best before, DDM), 17 (use by / expiry, DLC), 310n (net weight in kg, n decimals).
Accepts symbology identifiers (]C1, ]d2, ]Q3, ]e0) and GS (0x1D) separators.
This module is the Python oracle used to check synthetic parcel codes; it is
written from the GS1 General Specifications, not from the TypeScript decoder.
"""

from __future__ import annotations

import calendar
import re
from datetime import date

GS = "\x1d"
SYMBOLOGY_PREFIXES = ("]C1", "]d2", "]Q3", "]e0")

# AI -> (fixed length or None, max length)
_FIXED = {"01": 14, "15": 6, "17": 6}
_VARIABLE_MAX = {"10": 20}


def check_digit(body: str) -> int:
    """GS1 mod-10 check digit for a numeric body (without its check digit)."""
    total = 0
    for i, ch in enumerate(reversed(body)):
        total += int(ch) * (3 if i % 2 == 0 else 1)
    return (10 - total % 10) % 10


def with_check_digit(body: str) -> str:
    return body + str(check_digit(body))


def is_valid_gtin(code: str) -> bool:
    return (
        code.isdigit()
        and len(code) in (8, 12, 13, 14)
        and check_digit(code[:-1]) == int(code[-1])
    )


def gtin14(code: str) -> str:
    """Left-pad a valid GTIN-8/12/13/14 to 14 digits."""
    if not is_valid_gtin(code):
        raise ValueError(f"invalid GTIN {code!r}")
    return code.rjust(14, "0")


def parse_date(yymmdd: str) -> str:
    """YYMMDD to ISO date. DD=00 means last day of month. YY 00-50 is 20YY, else 19YY."""
    if not re.fullmatch(r"\d{6}", yymmdd):
        raise ValueError(f"bad date {yymmdd!r}")
    yy, mm, dd = int(yymmdd[:2]), int(yymmdd[2:4]), int(yymmdd[4:])
    year = 2000 + yy if yy <= 50 else 1900 + yy
    if not 1 <= mm <= 12:
        raise ValueError(f"bad month in {yymmdd!r}")
    if dd == 0:
        dd = calendar.monthrange(year, mm)[1]
    return date(year, mm, dd).isoformat()


def format_date(iso: str) -> str:
    d = date.fromisoformat(iso)
    return f"{d.year % 100:02d}{d.month:02d}{d.day:02d}"


def strip_symbology(raw: str) -> str:
    for p in SYMBOLOGY_PREFIXES:
        if raw.startswith(p):
            return raw[len(p):]
    return raw


def split_elements(raw: str) -> list[tuple[str, str]]:
    """Split an element string into (ai, value) pairs. Raises ValueError when malformed."""
    s = strip_symbology(raw)
    if s.startswith("("):  # human readable form
        pairs = re.findall(r"\((\d{2,4})\)([^(]*)", s)
        if not pairs or "".join(f"({a}){v}" for a, v in pairs) != s:
            raise ValueError("bad parenthesised element string")
        return pairs
    out: list[tuple[str, str]] = []
    i = 0
    while i < len(s):
        if s[i] == GS:  # tolerate stray separator
            i += 1
            continue
        if s[i:i + 2] in _FIXED:
            ai, n = s[i:i + 2], _FIXED[s[i:i + 2]]
            val = s[i + 2:i + 2 + n]
            if len(val) != n or not val.isdigit():
                raise ValueError(f"bad value for AI {ai}")
            out.append((ai, val))
            i += 2 + n
        elif re.fullmatch(r"310\d", s[i:i + 4]):
            ai, val = s[i:i + 4], s[i + 4:i + 10]
            if len(val) != 6 or not val.isdigit():
                raise ValueError(f"bad value for AI {ai}")
            out.append((ai, val))
            i += 10
        elif s[i:i + 2] in _VARIABLE_MAX:
            ai = s[i:i + 2]
            j = s.find(GS, i + 2)
            j = len(s) if j == -1 else j
            val = s[i + 2:j]
            if not 1 <= len(val) <= _VARIABLE_MAX[ai]:
                raise ValueError(f"bad length for AI {ai}")
            out.append((ai, val))
            i = j
        else:
            raise ValueError(f"unknown AI at offset {i}")
    return out


def parse(raw: str) -> dict:
    """Decode an element string to the receiving fields.

    Returns gtin (14 digits), lot, expiry (ISO), expiry_kind ('DLC' for 17,
    'DDM' for 15), net_weight_g (int). Absent fields are None.
    """
    result = {"gtin": None, "lot": None, "expiry": None, "expiry_kind": None, "net_weight_g": None}
    seen: set[str] = set()
    for ai, val in split_elements(raw):
        if ai in seen:
            raise ValueError(f"duplicate AI {ai}")
        seen.add(ai)
        if ai == "01":
            if not is_valid_gtin(val):
                raise ValueError("bad GTIN check digit")
            result["gtin"] = val
        elif ai == "10":
            result["lot"] = val
        elif ai in ("15", "17"):
            result["expiry"] = parse_date(val)
            result["expiry_kind"] = "DDM" if ai == "15" else "DLC"
        elif ai.startswith("310"):
            decimals = int(ai[3])
            if decimals > 3:
                raise ValueError("sub-gram weights are not supported")
            result["net_weight_g"] = int(val) * 10 ** (3 - decimals)
    if "15" in seen and "17" in seen:
        raise ValueError("AI 15 and 17 are mutually exclusive here")
    return result


def encode(elements: list[tuple[str, str]], prefix: str = "") -> str:
    """Encode (ai, value) pairs, in the given order, adding GS after non-final variable fields."""
    out = [prefix]
    for k, (ai, val) in enumerate(elements):
        out.append(ai + val)
        if ai in _VARIABLE_MAX and k != len(elements) - 1:
            out.append(GS)
    return "".join(out)
