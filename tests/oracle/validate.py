"""Input validation in the order docs/architecture.md 2.2 lists it."""

from __future__ import annotations

import re
from dataclasses import dataclass
from decimal import Decimal

from tests.oracle.data import Market
from tests.oracle.numbers import fail, is_date, is_decimal, is_positive

CURRENCY = re.compile(r"[A-Z]{3}")
TYPES = ("buy", "sell", "dividend", "cash_deposit", "cash_withdrawal")


@dataclass
class Order:
    seq: int
    date: str
    symbol: str | None
    side: str | None
    amount_sgd: Decimal | None
    shares: Decimal | None
    price: Decimal | None
    fees: Decimal
    type: str = ""
    currency: str | None = None
    cash_amount: Decimal | None = None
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
    keys = ("amountSgd", "shares", "price", "fees", "cashAmount", "currency", "symbol")
    return {k for k in keys if trade.get(k) is not None}


def _type_of(trade: dict[str, object]) -> str | None:
    has_type = trade.get("type") is not None
    has_side = trade.get("side") is not None
    if has_type and has_side and trade["type"] != trade["side"]:
        return None
    if has_type:
        return trade["type"] if trade["type"] in TYPES else None  # type: ignore[return-value]
    return trade["side"] if trade.get("side") in ("buy", "sell") else None  # type: ignore[return-value]


def _currency_ok(trade: dict[str, object]) -> bool:
    currency = trade.get("currency")
    if currency is None:
        return True
    return isinstance(currency, str) and CURRENCY.fullmatch(currency) is not None


def _cash_problem(trade: dict[str, object], given: set[str]) -> str | None:
    if "symbol" in given and trade.get("symbol") != "":
        return "cash symbol"
    if given & {"shares", "price", "amountSgd"}:
        return "cash fields"
    if not is_positive(trade.get("cashAmount")):
        return "cashAmount"
    if "currency" not in given:
        return "currency required"
    fees = trade.get("fees")
    if fees is not None and not (is_decimal(fees) and Decimal(str(fees)) == 0):
        return "cash fees"
    return None if _currency_ok(trade) else "currency"


def _dividend_problem(trade: dict[str, object], given: set[str]) -> str | None:
    if given & {"shares", "price", "amountSgd"}:
        return "dividend shares"
    if not is_positive(trade.get("cashAmount")):
        return "cashAmount"
    if "fees" in given and not is_decimal(trade["fees"]):
        return "fees"
    if "fees" in given and Decimal(str(trade["fees"])) > Decimal(str(trade["cashAmount"])):
        return "fees exceed dividend"
    return None if _currency_ok(trade) else "currency"


def _amount_sgd_problem(trade: dict[str, object], given: set[str]) -> str | None:
    mixed = (given & {"shares", "price", "fees", "currency"}) | (
        {"cashAmount"} if "cashAmount" in given else set()
    )
    if mixed:
        return "amountSgd mixed"
    return None if is_positive(trade["amountSgd"]) else "amountSgd"


def _gross_problem(trade: dict[str, object], given: set[str]) -> str | None:
    if not is_positive(trade.get("cashAmount")):
        return "cashAmount"
    if "price" in given:
        return "cashAmount price"
    if not is_positive(trade.get("shares")):
        return "shares"
    if "fees" in given and not is_decimal(trade["fees"]):
        return "fees"
    return None


def _shares_problem(trade: dict[str, object], given: set[str]) -> str | None:
    if not is_positive(trade.get("shares")):
        return "shares"
    if "price" in given and not is_positive(trade["price"]):
        return "price"
    if "fees" in given and not is_decimal(trade["fees"]):
        return "fees"
    return None


def _trade_amount_problem(trade: dict[str, object], kind: str, given: set[str]) -> str | None:
    problem: str | None = None
    if kind == "sell" and "amountSgd" in given:
        problem = "sell amountSgd"
    elif "amountSgd" in given:
        problem = _amount_sgd_problem(trade, given)
    elif "cashAmount" in given:
        problem = _gross_problem(trade, given)
    else:
        problem = _shares_problem(trade, given)
    if problem:
        return problem
    return None if _currency_ok(trade) else "currency"


def _amount_problem(trade: dict[str, object], kind: str) -> str | None:
    given = _given(trade)
    if kind in ("cash_deposit", "cash_withdrawal"):
        return _cash_problem(trade, given)
    if kind == "dividend":
        return _dividend_problem(trade, given)
    return _trade_amount_problem(trade, kind, given)


def _trade_problem(trade: object) -> str | None:
    if not isinstance(trade, dict):
        return "trade must be an object"
    if not is_date(trade.get("date")):
        return "date"
    kind = _type_of(trade)
    if kind is None:
        return "type"
    if kind in ("buy", "sell", "dividend") and not isinstance(trade.get("symbol"), str):
        return "symbol"
    return _amount_problem(trade, kind)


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
        kind = _type_of(trade)
        assert kind is not None
        symbol = trade.get("symbol")
        if kind in ("buy", "sell", "dividend"):
            assert isinstance(symbol, str)
            if symbol not in market.securities:
                return fail("unknown_symbol", "unknown", symbol=symbol)
            if not market.securities[symbol].dates:
                return fail("no_price_data", "no prices", symbol=symbol)
            currency = trade.get("currency")
            if currency is not None and currency != market.securities[symbol].currency:
                return fail("invalid_input", "currency mismatch")
        result.append(
            Order(
                seq=seq,
                date=str(trade["date"]),
                symbol=symbol if isinstance(symbol, str) else None,
                side=kind if kind in ("buy", "sell") else None,
                amount_sgd=_decimal_or_none(trade.get("amountSgd")),
                shares=_decimal_or_none(trade.get("shares")),
                price=_decimal_or_none(trade.get("price")),
                fees=Decimal(str(trade.get("fees") or "0")),
                type=kind,
                currency=trade.get("currency") if isinstance(trade.get("currency"), str) else None,
                cash_amount=_decimal_or_none(trade.get("cashAmount")),
            )
        )
    return result
