"""Data shapes shared by every pipeline stage."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date
from decimal import Decimal
from typing import Literal, NamedTuple

SecurityType = Literal["stock", "etf", "reit", "fund"]
Country = Literal["US", "SG", "GB"]
Distribution = Literal["accumulating", "distributing"]
EventKind = Literal["split", "dividend"]


class Point(NamedTuple):
    """One dated value: a close, an FX rate, a dividend or a split ratio."""

    date: date
    value: Decimal


class Event(NamedTuple):
    date: date
    kind: EventKind
    value: Decimal


@dataclass(frozen=True, slots=True)
class Meta:
    """Listing metadata as the provider reports it. `currency` may be a minor unit such as GBp.

    `isin` is a validated ISIN string, or None when the provider supplied no
    reliable one. It is cleaned at the provider boundary (canonical.clean_isin).
    """

    currency: str
    quote_type: str
    exchange: str
    name: str
    isin: str | None = None


@dataclass(frozen=True, slots=True)
class RawHistory:
    """What the provider returned for one symbol, still split-adjusted and in the quote unit."""

    closes: tuple[Point, ...]
    adjcloses: tuple[Point, ...]
    dividends: tuple[Point, ...]
    splits: tuple[Point, ...]
    meta: Meta | None


@dataclass(frozen=True, slots=True)
class FetchFailure:
    reason: str


@dataclass(frozen=True, slots=True)
class Check:
    from_date: date
    to_date: date
    provider_total_return: Decimal


@dataclass(frozen=True, slots=True)
class Security:
    symbol: str
    name: str
    type: SecurityType
    currency: str
    exchange: str
    country: Country
    groups: tuple[str, ...]
    withholding: str
    distribution: Distribution
    first_date: date
    last_date: date
    check: Check | None
    isin: str | None = None


@dataclass(frozen=True, slots=True)
class Exclusion:
    symbol: str
    reason: str


@dataclass(frozen=True, slots=True)
class CurrencySpan:
    first_date: date
    last_date: date


@dataclass(frozen=True, slots=True)
class Status:
    generated_at: str
    last_price_date: date | None
    securities: int
    currencies: dict[str, CurrencySpan]
    excluded: tuple[Exclusion, ...]


@dataclass(frozen=True, slots=True)
class ConfigEntry:
    """One row of config/universe.csv."""

    symbol: str
    name: str
    groups: tuple[str, ...]
