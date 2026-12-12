"""Ledger replay (docs/architecture.md 2.3 and 2.4), written independently of the JS engine."""

from __future__ import annotations

from bisect import bisect_left, bisect_right
from dataclasses import dataclass, field
from decimal import Decimal, localcontext

from tests.oracle.data import Market, Security
from tests.oracle.numbers import (
    CONTEXT,
    days_between,
    fail,
    is_date,
    make_note,
    money,
    ordered_notes,
    ratio,
)
from tests.oracle.validate import ABSENT, Order, orders, toggles
from tests.oracle.xirr import xirr

ZERO = Decimal(0)


@dataclass
class Position:
    security: Security
    shares: Decimal = ZERO
    cash: Decimal = ZERO
    basis: Decimal = ZERO
    bought: bool = False
    next_event: int = 0
    close: Decimal = ZERO
    close_text: str = ""


@dataclass
class Ledger:
    market: Market
    reinvest: bool
    withholding: bool
    positions: dict[str, Position]
    invested: Decimal = ZERO
    realised: Decimal = ZERO
    gross: Decimal = ZERO
    tax: Decimal = ZERO
    flows: list[tuple[str, Decimal]] = field(default_factory=list)
    stale: dict[str, str] = field(default_factory=dict)

    def rate(self, currency: str, day: str) -> Decimal | None:
        if currency == "SGD":
            return Decimal(1)
        series = self.market.fx.get(currency)
        if series is None:
            return None
        index = bisect_right(series.dates, day) - 1
        if index < 0:
            return None
        if days_between(series.dates[index], day) > 7 and currency not in self.stale:
            self.stale[currency] = day
        return series.rates[index]

    def sorted_positions(self) -> list[Position]:
        return [self.positions[s] for s in sorted(self.positions)]


def _settle_events(ledger: Ledger, pos: Position, day: str) -> None:
    """Applies every not-yet-applied event dated on or before this trading day, in file order."""
    events = pos.security.events
    while pos.next_event < len(events) and events[pos.next_event].date <= day:
        event = events[pos.next_event]
        pos.next_event += 1
        if pos.shares <= 0:
            continue
        if event.kind == "split":
            pos.shares = pos.shares * event.value
            continue
        rate = ledger.rate(pos.security.currency, day)
        assert rate is not None
        gross = pos.shares * event.value
        tax = gross * pos.security.withholding if ledger.withholding else ZERO
        net = gross - tax
        if ledger.reinvest:
            pos.shares = pos.shares + net / pos.close
        else:
            pos.cash = pos.cash + net
        ledger.gross = ledger.gross + gross * rate
        ledger.tax = ledger.tax + tax * rate


def _execute(ledger: Ledger, order: Order) -> dict[str, object] | None:
    pos = ledger.positions[order.symbol]
    rate = ledger.rate(pos.security.currency, order.day)
    if rate is None:
        return fail("no_fx_data", "no rate", symbol=order.symbol, date=order.date)
    price = order.price if order.price is not None else pos.close
    if order.side == "buy":
        if order.amount_sgd is not None:
            cost = order.amount_sgd
            pos.shares = pos.shares + order.amount_sgd / rate / pos.close
        else:
            assert order.shares is not None
            cost = (order.shares * price + order.fees) * rate
            pos.shares = pos.shares + order.shares
        pos.basis = pos.basis + cost
        pos.bought = True
        ledger.invested = ledger.invested + cost
        ledger.flows.append((order.day, -cost))
        return None
    assert order.shares is not None
    if order.shares > pos.shares:
        return fail("insufficient_shares", "oversold", symbol=order.symbol, date=order.date)
    proceeds = order.shares * price - order.fees
    full_sale = order.shares == pos.shares
    removed = pos.basis if full_sale else pos.basis / pos.shares * order.shares
    pos.shares = pos.shares - order.shares
    pos.cash = pos.cash + proceeds
    pos.basis = pos.basis - removed
    ledger.realised = ledger.realised + (proceeds * rate - removed)
    return None


def _portfolio_value(ledger: Ledger, day: str) -> Decimal:
    total = ZERO
    for pos in ledger.sorted_positions():
        if pos.bought:
            rate = ledger.rate(pos.security.currency, day)
            assert rate is not None
            total = total + (pos.shares * pos.close + pos.cash) * rate
    return total


@dataclass
class Walk:
    series: list[dict[str, str]]
    value: Decimal
    drawdown: Decimal


def _walk(ledger: Ledger, days: list[str], plan: list[Order]) -> Walk | dict[str, object]:
    series: list[dict[str, str]] = []
    peak: Decimal | None = None
    worst = ZERO
    value = ZERO
    pending = list(plan)
    for day in days:
        for pos in ledger.sorted_positions():
            index = pos.security.close_by_date.get(day)
            if index is not None:
                pos.close = pos.security.closes[index]
                pos.close_text = pos.security.close_texts[index]
                _settle_events(ledger, pos, day)
        while pending and pending[0].day == day:
            failure = _execute(ledger, pending.pop(0))
            if failure:
                return failure
        value = _portfolio_value(ledger, day)
        series.append(
            {"date": day, "valueSgd": money(value), "investedSgd": money(ledger.invested)}
        )
        level = value / ledger.invested
        peak = level if peak is None else max(peak, level)
        if peak > 0:
            worst = min(worst, level / peak - 1)
    return Walk(series, value, worst)


def _holding(ledger: Ledger, pos: Position, end: str) -> dict[str, str]:
    rate = ledger.rate(pos.security.currency, end)
    assert rate is not None
    value = money(pos.shares * pos.close * rate)
    cost = money(pos.basis)
    return {
        "symbol": pos.security.symbol,
        "shares": ratio(pos.shares),
        "close": pos.close_text,
        "valueSgd": value,
        "costSgd": cost,
        "gainSgd": money(Decimal(value) - Decimal(cost)),
    }


def _result(ledger: Ledger, runnable: list[Order], end: str, walk: Walk) -> dict[str, object]:
    cash = ZERO
    for pos in ledger.sorted_positions():
        if pos.bought:
            rate = ledger.rate(pos.security.currency, end)
            assert rate is not None
            cash = cash + pos.cash * rate
    invested, value = money(ledger.invested), money(walk.value)
    gross, tax = money(ledger.gross), money(ledger.tax)
    flows = [(day, float(amount)) for day, amount in ledger.flows] + [(end, float(walk.value))]
    return {
        "ok": True,
        "start": runnable[0].day,
        "end": end,
        "buys": sum(1 for o in runnable if o.side == "buy"),
        "investedSgd": invested,
        "valueSgd": value,
        "gainSgd": money(Decimal(value) - Decimal(invested)),
        "totalReturn": None if ledger.invested == 0 else ratio(walk.value / ledger.invested - 1),
        "annualReturn": xirr(flows),
        "maxDrawdown": ratio(walk.drawdown),
        "dividends": {
            "grossSgd": gross,
            "taxSgd": tax,
            "netSgd": money(Decimal(gross) - Decimal(tax)),
        },
        "realisedGainSgd": money(ledger.realised),
        "cashSgd": money(cash),
        "holdings": [_holding(ledger, p, end) for p in ledger.sorted_positions() if p.shares > 0],
        "series": walk.series,
    }


def _replay(market: Market, trades: object, options: object) -> dict[str, object]:
    settings = toggles(options)
    if settings["ok"] is False:
        return settings
    end = options.get("end") if isinstance(options, dict) else None
    if not is_date(end):
        return fail("invalid_input", "end")
    assert isinstance(end, str)
    parsed = orders(market, trades)
    if isinstance(parsed, dict):
        return parsed
    positions = {o.symbol: Position(market.securities[o.symbol]) for o in parsed}
    calendar = sorted({d for p in positions.values() for d in p.security.dates if d <= end})
    valuation = calendar[-1] if calendar else ""
    notes = []
    runnable = []
    for order in parsed:
        dates = positions[order.symbol].security.dates
        index = bisect_left(dates, order.date)
        if index == len(dates) or dates[index] > valuation:
            notes.append(
                make_note("trade_after_end", "dropped", symbol=order.symbol, date=order.date)
            )
        else:
            order.day = dates[index]
            runnable.append(order)
    if not runnable:
        return fail("no_price_data", "nothing executes")
    if end > valuation:
        notes.append(make_note("end_adjusted", "adjusted", date=valuation))
    runnable.sort(key=lambda o: (o.day, o.date, o.seq))
    start = runnable[0].day
    ledger = Ledger(market, bool(settings["reinvest"]), bool(settings["withholding"]), positions)
    walk = _walk(ledger, [d for d in calendar if d >= start], runnable)
    if isinstance(walk, dict):
        return walk
    result = _result(ledger, runnable, valuation, walk)
    notes += [make_note("fx_stale", "stale", currency=c, date=d) for c, d in ledger.stale.items()]
    result["notes"] = ordered_notes(notes)
    return result


def replay(market: Market, trades: object, options: object = ABSENT) -> dict[str, object]:
    with localcontext(CONTEXT):
        return _replay(market, trades, options)
