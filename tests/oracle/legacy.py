"""The Sprint 17 legacy mapping table in Python: legacy ledger rows to redesign trades.

Mirrors frontend/app/legacy-mapping.js; only tests import it. The engine re-checks
every semantic rule at replay, so this stays syntactic.
"""

from __future__ import annotations

import json
import re
from decimal import Decimal
from fractions import Fraction

from tests.oracle.numbers import is_date, is_decimal, is_positive

TYPES = {
    "BUY": "buy",
    "SELL": "sell",
    "DIVIDEND": "dividend",
    "CASH_DEPOSIT": "cash_deposit",
    "CASH_WITHDRAWAL": "cash_withdrawal",
}
_CURRENCY = re.compile(r"[A-Z]{3}")


class SkipRowError(Exception):
    """Why a legacy row cannot be mapped; migration reports the reason."""


def price_from_gross(cash_text: str, quantity_text: str) -> str | None:
    """Exact price cash/quantity, or None when it does not terminate in 28 significant digits."""
    fraction = Fraction(Decimal(cash_text)) / Fraction(Decimal(quantity_text))
    rest = fraction.denominator
    while rest % 2 == 0:
        rest //= 2
    while rest % 5 == 0:
        rest //= 5
    if rest != 1:
        return None
    whole, remainder = divmod(fraction.numerator, fraction.denominator)
    digits = ""
    while remainder and len(digits) < 40:
        remainder *= 10
        digit, remainder = divmod(remainder, fraction.denominator)
        digits += str(digit)
    if remainder:
        return None
    price = f"{whole}.{digits}" if digits else str(whole)
    significant = len(price.replace(".", "").lstrip("0"))
    return price if significant <= 28 else None


def legacy_content_id(row: dict[str, object]) -> str:
    """Stable content hash (cyrb53 pair) of a legacy row; mirrors legacy-mapping.js."""
    text = json.dumps(row, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    mask = 0xFFFFFFFF
    h1, h2 = 0xDEADBEEF, 0x41C6CE57
    for ch in text:
        h1 = ((h1 ^ ord(ch)) * 2654435761) & mask
        h2 = ((h2 ^ ord(ch)) * 1597334677) & mask
    h1 = (((h1 ^ (h1 >> 16)) * 2246822507) & mask) ^ (((h2 ^ (h2 >> 13)) * 3266489909) & mask)
    h2 = (((h2 ^ (h2 >> 16)) * 2246822507) & mask) ^ (((h1 ^ (h1 >> 13)) * 3266489909) & mask)
    return f"legacy-{h2:08x}{h1:08x}"


def _with_id(row: dict[str, object], trade: dict[str, object]) -> dict[str, object]:
    transaction_id = row.get("transaction_id")
    if isinstance(transaction_id, str) and transaction_id:
        return {"id": transaction_id, **trade}
    return {"id": legacy_content_id(row), **trade}


def _is_zero_quantity(row: dict[str, object]) -> bool:
    quantity = row.get("quantity")
    if quantity is None:
        quantity = "0"
    return is_decimal(quantity) and Decimal(str(quantity)) == 0


def _common_fields(row: dict[str, object]) -> tuple[str, str, str, str]:
    transaction_type = row.get("transaction_type")
    kind = TYPES.get(transaction_type) if isinstance(transaction_type, str) else None
    if kind is None:
        raise SkipRowError(f"unknown transaction_type {transaction_type}")
    if not is_date(row.get("transaction_date")):
        raise SkipRowError("transaction_date must be a YYYY-MM-DD date")
    cash_amount = row.get("cash_amount")
    if not is_positive(cash_amount):
        raise SkipRowError("cash_amount must be a positive decimal string")
    currency = row.get("currency")
    if not isinstance(currency, str) or _CURRENCY.fullmatch(currency) is None:
        raise SkipRowError("currency must be a three-letter code")
    fees = row.get("fees")
    fees = "0" if fees is None else fees
    if not is_decimal(fees):
        raise SkipRowError("fees must be a decimal string")
    assert isinstance(cash_amount, str)
    return kind, str(row["transaction_date"]), cash_amount, currency


def _cash_trade(
    row: dict[str, object], kind: str, date: str, currency: str, fees: object
) -> dict[str, object]:
    if row.get("security_id") is not None:
        raise SkipRowError("cash rows must not name a security")
    if not _is_zero_quantity(row):
        raise SkipRowError("cash rows must have quantity 0")
    if Decimal(str(fees)) > 0:
        raise SkipRowError("the legacy engine ignored fees on cash rows")
    return _with_id(
        row, {"type": kind, "date": date, "currency": currency, "cashAmount": row["cash_amount"]}
    )


def _dividend_trade(
    row: dict[str, object], symbol: str, date: str, currency: str, fees: object
) -> dict[str, object]:
    if not _is_zero_quantity(row):
        raise SkipRowError("dividend rows must have quantity 0")
    if Decimal(str(fees)) > Decimal(str(row["cash_amount"])):
        raise SkipRowError("fees cannot exceed the dividend")
    return _with_id(
        row,
        {
            "type": "dividend",
            "date": date,
            "symbol": symbol,
            "currency": currency,
            "cashAmount": row["cash_amount"],
            "fees": str(fees),
        },
    )


def _buy_sell_trade(
    row: dict[str, object], kind: str, symbol: str, date: str, currency: str, fees: object
) -> dict[str, object]:
    quantity = row.get("quantity")
    if not is_positive(quantity):
        raise SkipRowError("quantity must be a positive decimal string")
    trade: dict[str, object] = {
        "type": kind,
        "side": kind,
        "date": date,
        "symbol": symbol,
        "currency": currency,
        "shares": str(quantity),
    }
    price = price_from_gross(str(row["cash_amount"]), str(quantity))
    if price is None:
        trade["cashAmount"] = row["cash_amount"]
    else:
        trade["price"] = price
    trade["fees"] = str(fees)
    return _with_id(row, trade)


def map_legacy_row(row: object, resolve_symbol) -> dict[str, object]:
    """One legacy row to a redesign trade; raises SkipRowError with the reason to skip."""
    if not isinstance(row, dict):
        raise SkipRowError("row is not an object")
    kind, date, _cash_amount, currency = _common_fields(row)
    fees = row.get("fees")
    fees = "0" if fees is None else fees
    if kind in ("cash_deposit", "cash_withdrawal"):
        return _cash_trade(row, kind, date, currency, fees)
    symbol = resolve_symbol(row.get("security_id"))
    if not isinstance(symbol, str) or not symbol:
        raise SkipRowError(f"unknown security {row.get('security_id')}")
    if kind == "dividend":
        return _dividend_trade(row, symbol, date, currency, fees)
    return _buy_sell_trade(row, kind, symbol, date, currency, fees)


def map_legacy_ledger(
    rows: list[object], resolve_symbol
) -> tuple[list[dict[str, object]], list[tuple[int, str]]]:
    """Maps a whole legacy ledger; skipped rows carry a plain reason (migration reports them)."""
    trades: list[dict[str, object]] = []
    skipped: list[tuple[int, str]] = []
    for index, row in enumerate(rows):
        try:
            trades.append(map_legacy_row(row, resolve_symbol))
        except SkipRowError as exc:
            skipped.append((index + 1, str(exc)))
        except Exception:  # noqa: BLE001 - one bad row must never abort the batch
            skipped.append((index + 1, "This old row could not be read."))
    return trades, skipped
