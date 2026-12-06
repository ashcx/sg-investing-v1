"""Decimal context, input checks and output formatting shared by the oracle modules."""

from __future__ import annotations

import re
from datetime import date
from decimal import ROUND_HALF_EVEN, Context, Decimal

CONTEXT = Context(prec=28, rounding=ROUND_HALF_EVEN)
_DECIMAL = re.compile(r"\d+(\.\d+)?")
_DATE = re.compile(r"\d{4}-\d{2}-\d{2}")
_CENT = Decimal("0.01")
_MICRO = Decimal("0.000001")


def is_decimal(value: object) -> bool:
    return isinstance(value, str) and _DECIMAL.fullmatch(value) is not None


def is_positive(value: object) -> bool:
    return is_decimal(value) and Decimal(value) > 0  # type: ignore[arg-type]


def is_date(value: object) -> bool:
    if not isinstance(value, str) or _DATE.fullmatch(value) is None:
        return False
    try:
        date.fromisoformat(value)
    except ValueError:
        return False
    return True


def days_between(earlier: str, later: str) -> int:
    return (date.fromisoformat(later) - date.fromisoformat(earlier)).days


def _fixed(value: Decimal, exponent: Decimal) -> str:
    rounded = value.quantize(exponent, rounding=ROUND_HALF_EVEN, context=CONTEXT)
    if rounded.is_zero():
        rounded = rounded.copy_abs()
    return format(rounded, "f")


def money(value: Decimal) -> str:
    return _fixed(value, _CENT)


def ratio(value: Decimal) -> str:
    return _fixed(value, _MICRO)


def fail(code: str, message: str, **context: str) -> dict[str, object]:
    return {"ok": False, "code": code, "message": message, **context}


def make_note(code: str, message: str, **context: str) -> dict[str, object]:
    return {"code": code, "message": message, **context}


def ordered_notes(notes: list[dict[str, object]]) -> list[dict[str, object]]:
    def key(n: dict[str, object]) -> tuple[str, ...]:
        return tuple(str(n.get(k, "")) for k in ("date", "code", "symbol", "currency"))

    unique: dict[tuple[str, ...], dict[str, object]] = {}
    for n in notes:
        unique.setdefault(key(n), n)
    return [unique[k] for k in sorted(unique)]
