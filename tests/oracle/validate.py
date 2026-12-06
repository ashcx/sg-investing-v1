"""Input validation in the order docs/architecture.md 2.2 lists it."""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from decimal import Decimal

from tests.oracle.data import Market
from tests.oracle.numbers import fail, is_date, is_decimal, is_positive


@dataclass
class Order:
    seq: int
    date: str
    symbol: str
    side: str
    amount_sgd: Decimal | None
    shares: Decimal | None
    price: Decimal | None
    fees: Decimal
    day: str = ""


ABSENT = object()


def toggles(options: object) -> dict[str, object]:
    """Options absent from the scenario default; a null options value is invalid."""
    if options is ABSENT:
        options = {}
    if not isinstance(options, dict):
        return fail("invalid_input", "options must be an object")
    reinvest = options.get("reinvestDividends", True)
    withholding = options.get("applyWithholding", True)
    if not isinstance(reinvest, bool) or not isinstance(withholding, bool):
        return fail("invalid_input", "toggles must be booleans")
    return {"ok": True, "reinvest": reinvest, "withholding": withholding}


def _given(trade: dict[str, object]) -> set[str]:
    return {key for key in ("amountSgd", "shares", "price", "fees") if trade.get(key) is not None}


AMOUNT_CHECKS: list[tuple[str, Callable[[dict[str, object], set[str]], bool]]] = [
    ("sell with amountSgd", lambda t, g: not (t["side"] == "sell" and "amountSgd" in g)),
    ("amountSgd mixed", lambda t, g: "amountSgd" not in g or g == {"amountSgd"}),
    ("amountSgd", lambda t, g: "amountSgd" not in g or is_positive(t["amountSgd"])),
    ("shares", lambda t, g: "amountSgd" in g or is_positive(t.get("shares"))),
    ("price", lambda t, g: "price" not in g or is_positive(t["price"])),
    ("fees", lambda t, g: "fees" not in g or is_decimal(t["fees"])),
]


def _amount_problem(trade: dict[str, object]) -> str | None:
    given = _given(trade)
    return next((name for name, ok in AMOUNT_CHECKS if not ok(trade, given)), None)


def _trade_problem(trade: object) -> str | None:
    if not isinstance(trade, dict):
        return "trade must be an object"
    if not isinstance(trade.get("symbol"), str):
        return "symbol"
    if not is_date(trade.get("date")):
        return "date"
    if trade.get("side") not in ("buy", "sell"):
        return "side"
    return _amount_problem(trade)


def _decimal_or_none(value: object) -> Decimal | None:
    return None if value is None else Decimal(str(value))


def orders(market: Market, trades: object) -> list[Order] | dict[str, object]:
    if not isinstance(trades, list) or not trades:
        return fail("invalid_input", "trades must be a non-empty array")
    result = []
    for seq, trade in enumerate(trades):
        problem = _trade_problem(trade)
        if problem:
            return fail("invalid_input", problem)
        assert isinstance(trade, dict)
        symbol = trade["symbol"]
        if symbol not in market.securities:
            return fail("unknown_symbol", "unknown", symbol=symbol)
        if not market.securities[symbol].dates:
            return fail("no_price_data", "no prices", symbol=symbol)
        result.append(
            Order(
                seq=seq,
                date=trade["date"],
                symbol=symbol,
                side=trade["side"],
                amount_sgd=_decimal_or_none(trade.get("amountSgd")),
                shares=_decimal_or_none(trade.get("shares")),
                price=_decimal_or_none(trade.get("price")),
                fees=Decimal(trade.get("fees") or "0"),
            )
        )
    return result
