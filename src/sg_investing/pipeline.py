"""Bootstrap and update: wire the provider, canonical rules, validation and storage together."""

from __future__ import annotations

import logging
import operator
from dataclasses import dataclass, replace
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal
from typing import TYPE_CHECKING, NamedTuple, Protocol

from sg_investing.canonical import (
    dedupe_by_date,
    dividend_points,
    extend_check,
    first_mismatch,
    major_currency,
    merge_events,
    merge_fx_seed,
    merge_points,
    quantize,
    settled_through,
    snap_split_ratio,
    snap_to_trading_days,
    split_points,
    to_events,
    total_return,
    trim_after,
    unadjust,
)
from sg_investing.dataset import Dataset, parse_series
from sg_investing.models import (
    CurrencySpan,
    Exclusion,
    FetchFailure,
    Point,
    RawHistory,
    Security,
    Status,
)
from sg_investing.universe import build_security
from sg_investing.validate import (
    MAX_DROPPED_SPIKES,
    is_stale,
    validate_fx,
    validate_prices,
    without_spikes,
)

if TYPE_CHECKING:
    from collections.abc import Collection, Iterable, Sequence
    from pathlib import Path

    from sg_investing.models import ConfigEntry, Event

log = logging.getLogger(__name__)

HISTORY_START = date(2000, 1, 1)
TAIL_DAYS = 30
OVERLAP_DAYS = 7
FX_SETTLE_HOURS = 24
FX_PLACES = 6


class MarketData(Protocol):
    """What the pipeline needs from a provider. `YahooProvider` implements it."""

    batch_size: int

    def history(
        self, symbols: Sequence[str], start: date, meta_for: Collection[str] = ()
    ) -> dict[str, RawHistory | FetchFailure]: ...

    def fx(
        self, currencies: Sequence[str], start: date
    ) -> dict[str, tuple[Point, ...] | FetchFailure]: ...


@dataclass(frozen=True, slots=True)
class Published:
    """A security whose data passed every check and is ready to store."""

    security: Security
    closes: list[Point]
    events: list[Event]


@dataclass(frozen=True, slots=True)
class Refetch:
    """The tail cannot be reconciled with stored rows, so the full history is needed."""

    reason: str


@dataclass(slots=True)
class Outcome:
    published: dict[str, Security]
    excluded: dict[str, str]

    def publish(self, security: Security) -> None:
        self.published[security.symbol] = security
        self.excluded.pop(security.symbol, None)

    def exclude(self, symbol: str, reason: str) -> None:
        self.published.pop(symbol, None)
        self.excluded[symbol] = reason


def _chunks[T](items: Sequence[T], size: int) -> Iterable[Sequence[T]]:
    for index in range(0, len(items), size):
        yield items[index : index + size]


class Restored(NamedTuple):
    """Provider rows turned back into what traded, before bad ticks and dates are dealt with."""

    closes: list[Point]
    splits: list[Point]
    dividends: list[Point]


def restore(
    raw: RawHistory,
    cutoff: date,
    scale: Decimal,
    known_days: Collection[date] = (),
    known_splits: Sequence[Point] = (),
) -> Restored:
    """Reverse the provider's split adjustment. `known_*` are stored rows the new rows extend."""
    bars = dedupe_by_date(trim_after(raw.closes, cutoff))
    days = sorted({p.date for p in bars} | set(known_days))
    ratios = (Point(p.date, snap_split_ratio(p.value)) for p in trim_after(raw.splits, cutoff))
    splits = snap_to_trading_days(dedupe_by_date(ratios), days, operator.mul)
    every_split = merge_points(known_splits, splits)
    paid = unadjust(dedupe_by_date(trim_after(raw.dividends, cutoff)), every_split, scale)
    dividends = [p for p in paid if p.value > 0]
    return Restored(unadjust(bars, every_split, scale), splits, dividends)


def _spike_problem(dropped: Sequence[Point]) -> str | None:
    if len(dropped) > MAX_DROPPED_SPIKES:
        return f"{len(dropped)} isolated price spikes, the first on {dropped[0].date}"
    return None


def canonicalise(entry: ConfigEntry, raw: RawHistory, cutoff: date) -> Published | Exclusion:
    """Full history to canonical rows, or the reason the symbol cannot be published."""
    if raw.meta is None:
        return Exclusion(entry.symbol, "no metadata from provider")
    currency, scale = major_currency(raw.meta.currency)
    restored = restore(raw, cutoff, scale)
    closes, dropped = without_spikes(restored.closes, restored.splits)
    problem = _spike_problem(dropped) or validate_prices(closes, restored.splits)
    if problem:
        return Exclusion(entry.symbol, problem)
    if dropped:
        log.info("%s: dropped isolated spikes on %s", entry.symbol, [str(p.date) for p in dropped])
    days = [p.date for p in closes]
    dividends = snap_to_trading_days(restored.dividends, days, operator.add)
    events = to_events(restored.splits, dividends)
    check = total_return(raw.adjcloses, closes[0].date, closes[-1].date)
    security = build_security(entry, raw.meta, currency, closes, events, check)
    if isinstance(security, Exclusion):
        return security
    return Published(security, closes, events)


def apply_tail(
    security: Security,
    stored_closes: Sequence[Point],
    stored_events: Sequence[Event],
    raw: RawHistory,
    cutoff: date,
) -> Published | Refetch:
    """Append the provider's recent window to stored rows, or ask for a full refetch."""
    scale = major_currency(raw.meta.currency)[1] if raw.meta else Decimal(1)
    stored_splits = split_points(stored_events)
    stored_days = [p.date for p in stored_closes]
    tail = restore(raw, cutoff, scale, stored_days, stored_splits)
    every_split = merge_points(stored_splits, tail.splits)
    closes, dropped = without_spikes(merge_points(stored_closes, tail.closes), every_split)
    problem = _spike_problem(dropped)
    if problem:
        return Refetch(problem)
    tail_dividends = snap_to_trading_days(tail.dividends, [p.date for p in closes], operator.add)

    overlap = bool(set(stored_days).intersection(p.date for p in tail.closes))
    new_splits = {p.date for p in tail.splits} - {p.date for p in stored_splits}
    mismatches = (
        ("price", first_mismatch(stored_closes, tail.closes)),
        ("dividend", first_mismatch(dividend_points(stored_events), tail_dividends)),
        ("split", first_mismatch(stored_splits, tail.splits)),
    )
    for label, day in mismatches:
        if day is not None:
            return Refetch(f"restated {label} on {day}")
    if new_splits and not overlap:
        return Refetch("new split with no overlapping rows to reconcile it")

    events = merge_events(stored_events, to_events(tail.splits, tail_dividends))
    problem = validate_prices(closes, split_points(events))
    if problem:
        return Refetch(problem)
    check = security.check
    if check is not None:
        check = extend_check(check, raw.adjcloses, closes[-1].date)
    updated = replace(
        security,
        last_date=closes[-1].date,
        distribution="distributing" if dividend_points(events) else "accumulating",
        check=check,
    )
    return Published(updated, closes, events)


def _store(dataset: Dataset, item: Published) -> None:
    dataset.write_prices(item.security.symbol, item.closes)
    dataset.write_events(item.security.symbol, item.events)


def fetch_full(
    provider: MarketData,
    dataset: Dataset,
    entries: Sequence[ConfigEntry],
    cutoff: date,
    outcome: Outcome,
    *,
    keep_on_failure: bool,
) -> None:
    """Fetch complete history for `entries` in batches and store what passes validation."""
    for number, batch in enumerate(_chunks(entries, provider.batch_size), start=1):
        symbols = [entry.symbol for entry in batch]
        results = provider.history(symbols, HISTORY_START, meta_for=symbols)
        for entry in batch:
            result = results.get(entry.symbol, FetchFailure("no data from provider"))
            if isinstance(result, FetchFailure):
                if not keep_on_failure:
                    outcome.exclude(entry.symbol, result.reason)
                    dataset.remove_symbol(entry.symbol)
                continue
            item = canonicalise(entry, result, cutoff)
            if isinstance(item, Exclusion):
                outcome.exclude(entry.symbol, item.reason)
                dataset.remove_symbol(entry.symbol)
            else:
                _store(dataset, item)
                outcome.publish(item.security)
        log.info(
            "full fetch batch %d of %d: %d published, %d excluded so far",
            number,
            -(-len(entries) // provider.batch_size),
            len(outcome.published),
            len(outcome.excluded),
        )


def _fx_rows(points: Sequence[Point], cutoff: date) -> list[Point]:
    cleaned = (Point(p.date, quantize(p.value, FX_PLACES)) for p in trim_after(points, cutoff))
    return dedupe_by_date(p for p in cleaned if p.value > 0)


def refresh_fx(
    provider: MarketData,
    dataset: Dataset,
    currencies: Collection[str],
    seed_dir: Path,
    now: datetime,
) -> set[str]:
    """Bring each currency's stored rates up to date. Returns the currencies with usable rates."""
    cutoff = settled_through(now, FX_SETTLE_HOURS)
    stored = {ccy: dataset.read_fx(ccy) for ccy in sorted(currencies)}
    tail_start = now.date() - timedelta(days=TAIL_DAYS)
    starts = {
        ccy: HISTORY_START
        if not rows
        else min(tail_start, rows[-1].date - timedelta(days=OVERLAP_DAYS))
        for ccy, rows in stored.items()
    }
    usable = {ccy for ccy, rows in stored.items() if rows}
    for start in sorted(set(starts.values())):
        group = [ccy for ccy, s in starts.items() if s == start]
        for ccy, fetched in provider.fx(group, start).items():
            if isinstance(fetched, FetchFailure):
                log.warning("no FX data for %s: %s", ccy, fetched.reason)
                continue
            rows = _fx_rows(fetched, cutoff)
            if not stored[ccy]:
                seed_file = seed_dir / f"{ccy}.csv"
                if seed_file.exists():
                    rows = merge_fx_seed(parse_series(seed_file.read_text(encoding="utf-8")), rows)
            merged = merge_points(stored[ccy], rows)
            problem = validate_fx(merged)
            if problem:
                log.warning("rejecting FX data for %s: %s", ccy, problem)
                continue
            dataset.write_fx(ccy, merged)
            usable.add(ccy)
    return usable


def _fx_spans(dataset: Dataset) -> dict[str, CurrencySpan]:
    spans = {}
    for ccy in dataset.fx_currencies():
        rows = dataset.read_fx(ccy)
        if rows:
            spans[ccy] = CurrencySpan(rows[0].date, rows[-1].date)
    return spans


def finalize(
    dataset: Dataset, outcome: Outcome, usable_fx: Collection[str], now: datetime
) -> Status:
    """Drop securities without FX or gone stale, then write universe.json and status.json."""
    for security in list(outcome.published.values()):
        if security.currency != "SGD" and security.currency not in usable_fx:
            outcome.exclude(security.symbol, f"no FX data for {security.currency}")
            dataset.remove_symbol(security.symbol)
    last_price_date = max((s.last_date for s in outcome.published.values()), default=None)
    if last_price_date is not None:
        for security in list(outcome.published.values()):
            if is_stale(security.last_date, last_price_date):
                outcome.exclude(security.symbol, f"stale: last price {security.last_date}")
                dataset.remove_symbol(security.symbol)
    dataset.write_universe(outcome.published.values())
    status = Status(
        generated_at=now.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
        last_price_date=last_price_date,
        securities=len(outcome.published),
        currencies=_fx_spans(dataset),
        excluded=tuple(Exclusion(s, r) for s, r in sorted(outcome.excluded.items())),
    )
    previous = dataset.read_status()
    if previous is not None and not dataset.written and not dataset.removed:
        status = replace(status, generated_at=previous.generated_at)
    dataset.write_status(status)
    return status


def _starting_outcome(dataset: Dataset, attempted: Collection[str]) -> Outcome:
    """Everything already stored, minus the symbols this run is about to re-decide."""
    status = dataset.read_status()
    published = {s.symbol: s for s in dataset.read_universe() if s.symbol not in attempted}
    excluded = {
        e.symbol: e.reason for e in (status.excluded if status else ()) if e.symbol not in attempted
    }
    return Outcome(published, excluded)


def bootstrap(
    provider: MarketData,
    dataset: Dataset,
    entries: Sequence[ConfigEntry],
    seed_dir: Path,
    now: datetime,
) -> Status:
    """Fetch full history for `entries` and write a complete dataset."""
    cutoff = settled_through(now)
    outcome = _starting_outcome(dataset, {e.symbol for e in entries})
    fetch_full(provider, dataset, entries, cutoff, outcome, keep_on_failure=False)
    currencies = {s.currency for s in outcome.published.values()} - {"SGD"}
    usable = refresh_fx(provider, dataset, currencies, seed_dir, now)
    return finalize(dataset, outcome, usable, now)


def exclude(dataset: Dataset, exclusions: Sequence[Exclusion], now: datetime) -> Status:
    """Remove securities that failed a check this pipeline cannot run, such as the engine's."""
    outcome = _starting_outcome(dataset, {e.symbol for e in exclusions})
    for item in exclusions:
        outcome.exclude(item.symbol, item.reason)
        dataset.remove_symbol(item.symbol)
    return finalize(dataset, outcome, set(dataset.fx_currencies()), now)


def _persistent_exclusion(reason: str) -> bool:
    """Whether a stored exclusion reason is a provider-check failure to carry forward unfetched."""
    if reason.startswith("total return ") and " differs from provider " in reason:
        return True
    return reason.startswith(
        "total-return check failed: invalid_data: A dividend on "
    ) and reason.endswith(" is at least the prior close.")


def _tail_groups(
    stored: dict[str, Security], entries: Sequence[ConfigEntry], today: date
) -> dict[date, list[str]]:
    groups: dict[date, list[str]] = {}
    tail_start = today - timedelta(days=TAIL_DAYS)
    for entry in entries:
        start = min(tail_start, stored[entry.symbol].last_date - timedelta(days=OVERLAP_DAYS))
        groups.setdefault(start, []).append(entry.symbol)
    return groups


def update(
    provider: MarketData,
    dataset: Dataset,
    entries: Sequence[ConfigEntry],
    seed_dir: Path,
    now: datetime,
) -> Status:
    """Append the last 30 days, refetch what was restated, and revalidate."""
    cutoff = settled_through(now)
    stored = {s.symbol: s for s in dataset.read_universe()}
    known = [e for e in entries if e.symbol in stored]
    entry_symbols = {e.symbol for e in entries}
    prior = dataset.read_status()
    carried = {
        e.symbol
        for e in (prior.excluded if prior else ())
        if e.symbol in entry_symbols and e.symbol not in stored and _persistent_exclusion(e.reason)
    }
    fresh = [e for e in entries if e.symbol not in stored and e.symbol not in carried]
    outcome = _starting_outcome(dataset, {e.symbol for e in fresh})
    outcome.excluded = {
        symbol: reason for symbol, reason in outcome.excluded.items() if symbol in entry_symbols
    }
    by_symbol = {e.symbol: e for e in known}
    refetch: list[ConfigEntry] = []
    for start, symbols in _tail_groups(stored, known, now.date()).items():
        for batch in _chunks(symbols, provider.batch_size):
            gbp = [s for s in batch if stored[s].currency == "GBP"]
            results = provider.history(batch, start, meta_for=gbp)
            for symbol in batch:
                refetch.extend(
                    _apply_one(
                        dataset, stored[symbol], results.get(symbol), cutoff, outcome, by_symbol
                    )
                )
            log.info("tail batch of %d done", len(batch))
    log.info(
        "%d symbols need a full refetch, %d are new or were excluded", len(refetch), len(fresh)
    )
    fetch_full(provider, dataset, refetch, cutoff, outcome, keep_on_failure=True)
    fetch_full(provider, dataset, fresh, cutoff, outcome, keep_on_failure=False)
    currencies = {s.currency for s in outcome.published.values()} - {"SGD"}
    usable = refresh_fx(provider, dataset, currencies, seed_dir, now)
    return finalize(dataset, outcome, usable, now)


def _apply_one(
    dataset: Dataset,
    security: Security,
    result: RawHistory | FetchFailure | None,
    cutoff: date,
    outcome: Outcome,
    entries: dict[str, ConfigEntry],
) -> list[ConfigEntry]:
    """Apply one symbol's tail. Returns the entry to refetch in full, if it needs that."""
    if not isinstance(result, RawHistory):
        return []
    if security.currency == "GBP" and result.meta is None:
        return []
    applied = apply_tail(
        security,
        dataset.read_prices(security.symbol),
        dataset.read_events(security.symbol),
        result,
        cutoff,
    )
    if isinstance(applied, Refetch):
        log.info("%s: %s, refetching full history", security.symbol, applied.reason)
        return [entries[security.symbol]]
    _store(dataset, applied)
    outcome.publish(applied.security)
    return []
