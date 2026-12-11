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
    cash_funded: bool = False
    invested: Decimal = ZERO
    realised: Decimal = ZERO
    gross: Decimal = ZERO
    tax: Decimal = ZERO
    manual_fees: Decimal = ZERO
    flows: list[tuple[str, Decimal]] = field(default_factory=list)
    stale: dict[str, str] = field(default_factory=dict)
    pool: dict[str, Decimal] = field(default_factory=dict)
    auto_paid: set[tuple[str, str]] = field(default_factory=set)
    dividend_notes: list[dict[str, object]] = field(default_factory=list)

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
        ledger.auto_paid.add((pos.security.symbol, day))
        gross = pos.shares * event.value
        tax = gross * pos.security.withholding if ledger.withholding else ZERO
        net = gross - tax
        if ledger.reinvest:
            pos.shares = pos.shares + net / pos.close
        else:
            pos.cash = pos.cash + net
        ledger.gross = ledger.gross + gross * rate
        ledger.tax = ledger.tax + tax * rate


def _credit(ledger: Ledger, pos: Position, native: Decimal) -> None:
    if ledger.cash_funded:
        currency = pos.security.currency
        ledger.pool[currency] = ledger.pool.get(currency, ZERO) + native
    else:
        pos.cash = pos.cash + native


def _execute_cash(ledger: Ledger, order: Order) -> dict[str, object] | None:
    assert order.currency is not None
    assert order.cash_amount is not None
    rate = ledger.rate(order.currency, order.date)
    if rate is None:
        return fail("no_fx_data", "no rate", currency=order.currency, date=order.date)
    amount_sgd = order.cash_amount * rate
    sign = Decimal(1) if order.type == "cash_deposit" else Decimal(-1)
    pooled = ledger.pool.get(order.currency, ZERO) + order.cash_amount * sign
    ledger.pool[order.currency] = pooled
    ledger.invested = ledger.invested + amount_sgd * sign
    ledger.flows.append((order.date, -amount_sgd * sign))
    return None


def _execute(ledger: Ledger, order: Order) -> dict[str, object] | None:
    if order.type in ("cash_deposit", "cash_withdrawal"):
        return _execute_cash(ledger, order)
    assert order.symbol is not None
    pos = ledger.positions[order.symbol]
    rate = ledger.rate(pos.security.currency, order.day)
    if rate is None:
        return fail("no_fx_data", "no rate", symbol=order.symbol, date=order.date)
    price = order.price if order.price is not None else pos.close
    if order.type == "buy":
        if order.amount_sgd is not None:
            cost = order.amount_sgd
            native_cost = order.amount_sgd / rate
            pos.shares = pos.shares + order.amount_sgd / rate / pos.close
        elif order.cash_amount is not None:
            assert order.shares is not None
            native_cost = order.cash_amount + order.fees
            cost = native_cost * rate
            pos.shares = pos.shares + order.shares
        else:
            assert order.shares is not None
            native_cost = order.shares * price + order.fees
            cost = native_cost * rate
            pos.shares = pos.shares + order.shares
        pos.basis = pos.basis + cost
        pos.bought = True
        if ledger.cash_funded:
            currency = pos.security.currency
            ledger.pool[currency] = ledger.pool.get(currency, ZERO) - native_cost
        else:
            ledger.invested = ledger.invested + cost
            ledger.flows.append((order.day, -cost))
        return None
    if order.type == "dividend":
        assert order.cash_amount is not None
        if (order.symbol, order.day) in ledger.auto_paid:
            ledger.dividend_notes.append(
                make_note("dividend_double_count", "double", symbol=order.symbol, date=order.date)
            )
        net = order.cash_amount - order.fees
        _credit(ledger, pos, net)
        pos.bought = True
        ledger.gross = ledger.gross + order.cash_amount * rate
        ledger.manual_fees = ledger.manual_fees + order.fees * rate
        return None
    assert order.shares is not None
    if order.shares > pos.shares:
        return fail("insufficient_shares", "oversold", symbol=order.symbol, date=order.date)
    gross = order.cash_amount if order.cash_amount is not None else order.shares * price
    proceeds = gross - order.fees
    full_sale = order.shares == pos.shares
    removed = pos.basis if full_sale else pos.basis / pos.shares * order.shares
    pos.shares = pos.shares - order.shares
    _credit(ledger, pos, proceeds)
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
    for currency in sorted(ledger.pool):
        rate = ledger.rate(currency, day)
        assert rate is not None
        total = total + ledger.pool[currency] * rate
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
        if ledger.invested > 0:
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


def _cash_totals(ledger: Ledger, end: str) -> tuple[str, dict[str, str]]:
    totals: dict[str, Decimal] = {c: ledger.pool[c] for c in sorted(ledger.pool)}
    for pos in ledger.sorted_positions():
        if pos.bought and pos.cash != 0:
            currency = pos.security.currency
            totals[currency] = totals.get(currency, ZERO) + pos.cash
    totals = {c: totals[c] for c in sorted(totals)}
    by_currency = {c: money(v) for c, v in totals.items()}
    total = ZERO
    for currency, native in totals.items():
        rate = ledger.rate(currency, end)
        assert rate is not None
        total = total + native * rate
    return money(total), by_currency


def _result(ledger: Ledger, runnable: list[Order], end: str, walk: Walk) -> dict[str, object]:
    cash_sgd, cash_by_currency = _cash_totals(ledger, end)
    invested, value = money(ledger.invested), money(walk.value)
    gross, tax = money(ledger.gross), money(ledger.tax)
    manual_fees = money(ledger.manual_fees)
    holdings = [_holding(ledger, p, end) for p in ledger.sorted_positions() if p.shares > 0]
    unrealised_gain_sgd = money(sum((Decimal(h["gainSgd"]) for h in holdings), ZERO))
    ordered = sorted(ledger.flows, key=lambda f: f[0])
    flows = [(d, float(a)) for d, a in ordered] + [(end, float(walk.value))]
    return {
        "ok": True,
        "start": runnable[0].day,
        "end": end,
        "buys": sum(1 for o in runnable if o.type == "buy"),
        "investedSgd": invested,
        "valueSgd": value,
        "gainSgd": money(Decimal(value) - Decimal(invested)),
        "totalReturn": None if ledger.invested == 0 else ratio(walk.value / ledger.invested - 1),
        "annualReturn": xirr(flows),
        "maxDrawdown": ratio(walk.drawdown),
        "dividends": {
            "grossSgd": gross,
            "taxSgd": tax,
            "netSgd": money(Decimal(gross) - Decimal(tax) - Decimal(manual_fees)),
        },
        "realisedGainSgd": money(ledger.realised),
        "unrealisedGainSgd": unrealised_gain_sgd,
        "cashSgd": cash_sgd,
        "cashByCurrency": cash_by_currency,
        "holdings": holdings,
        "series": walk.series,
    }


def _calendar(positions: dict[str, Position], parsed: list[Order], end_opt: str) -> list[str]:
    if positions:
        return sorted({d for p in positions.values() for d in p.security.dates if d <= end_opt})
    return sorted({*[o.date for o in parsed if o.date <= end_opt], end_opt})


def _schedule(
    positions: dict[str, Position],
    parsed: list[Order],
    calendar: list[str],
    valuation: str,
) -> tuple[list[Order], list[dict[str, object]]]:
    notes: list[dict[str, object]] = []
    runnable: list[Order] = []
    for order in parsed:
        if order.symbol is None:
            if positions:
                index = bisect_left(calendar, order.date)
                day = calendar[index] if index < len(calendar) else None
                if day is None or day > valuation:
                    notes.append(make_note("trade_after_end", "dropped", date=order.date))
                else:
                    order.day = day
                    runnable.append(order)
            elif order.date <= valuation:
                order.day = order.date
                runnable.append(order)
            else:
                notes.append(make_note("trade_after_end", "dropped", date=order.date))
            continue
        dates = positions[order.symbol].security.dates
        index = bisect_left(dates, order.date)
        if index == len(dates) or dates[index] > valuation:
            dropped = make_note("trade_after_end", "dropped", symbol=order.symbol, date=order.date)
            notes.append(dropped)
        else:
            order.day = dates[index]
            runnable.append(order)
    return runnable, notes


def _replay(market: Market, trades: object, options: object) -> dict[str, object]:
    settings = toggles(options)
    if settings["ok"] is False:
        return settings
    end_opt = options.get("end") if isinstance(options, dict) else None
    if not is_date(end_opt):
        return fail("invalid_input", "end")
    assert isinstance(end_opt, str)
    parsed = orders(market, trades)
    if isinstance(parsed, dict):
        return parsed
    positions = {
        o.symbol: Position(market.securities[o.symbol]) for o in parsed if o.symbol is not None
    }
    calendar = _calendar(positions, parsed, end_opt)
    valuation = calendar[-1] if calendar else ""
    runnable, notes = _schedule(positions, parsed, calendar, valuation)
    if not runnable:
        return fail("no_price_data", "nothing executes")
    if positions and end_opt > valuation:
        notes.append(make_note("end_adjusted", "adjusted", date=valuation))
    runnable.sort(key=lambda o: (o.day, o.date, o.seq))
    cash_funded = any(o.type in ("cash_deposit", "cash_withdrawal") for o in runnable)
    start = runnable[0].day
    ledger = Ledger(
        market, bool(settings["reinvest"]), bool(settings["withholding"]), positions, cash_funded
    )
    walk = _walk(ledger, [d for d in calendar if d >= start], runnable)
    if isinstance(walk, dict):
        return walk
    result = _result(ledger, runnable, valuation, walk)
    notes += [make_note("fx_stale", "stale", currency=c, date=d) for c, d in ledger.stale.items()]
    notes += ledger.dividend_notes
    result["notes"] = ordered_notes(notes)
    return result


def replay(market: Market, trades: object, options: object = ABSENT) -> dict[str, object]:
    with localcontext(CONTEXT):
        return _replay(market, trades, options)
