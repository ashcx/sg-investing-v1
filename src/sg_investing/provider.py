"""Yahoo Finance access. This is the only module that imports yfinance."""

from __future__ import annotations

import logging
import math
import re
import time
from concurrent.futures import ThreadPoolExecutor
from decimal import Decimal
from typing import TYPE_CHECKING, Any

import numpy as np
import yfinance as yf

from sg_investing.canonical import clean_isin
from sg_investing.models import FetchFailure, Meta, Point, RawHistory

if TYPE_CHECKING:
    from collections.abc import Callable, Collection, Sequence
    from datetime import date

    import pandas as pd

log = logging.getLogger(__name__)

BATCH_SIZE = 60
PAUSE_SECONDS = 2.0
RETRY_ROUNDS = 2
RETRY_DELAY_SECONDS = 8.0
META_WORKERS = 4
DOWNLOAD_THREADS = 4
_ERROR_LINE = re.compile(r"^\[(?P<symbols>.*)\]: (?P<reason>.*)$", re.DOTALL)
_QUOTED = re.compile(r"'([^']+)'")
_NOT_RETRYABLE = ("delisted", "no data found", "not found", "no timezone")


def fx_symbol(currency: str) -> str:
    """Yahoo's quote for SGD per one unit of `currency`."""
    return "SGD=X" if currency == "USD" else f"{currency}SGD=X"


def _decimal(value: Any) -> Decimal | None:
    """Yahoo stores float32 values, so the shortest float32 text is the number it meant."""
    number = float(value)
    if not math.isfinite(number):
        return None
    return Decimal(str(np.float32(number)))


def _points(series: pd.Series, *, positive_only: bool) -> tuple[Point, ...]:
    points = []
    for stamp, value in series.dropna().items():
        number = _decimal(value)
        if number is None or (positive_only and number <= 0):
            continue
        points.append(Point(stamp.date(), number))
    return tuple(points)


def _column(frame: pd.DataFrame, name: str) -> pd.Series | None:
    return frame[name] if name in frame.columns else None


def parse_frame(frame: pd.DataFrame) -> RawHistory:
    """Turn one ticker's price frame into a RawHistory with no metadata."""
    columns = {
        "closes": _column(frame, "Close"),
        "adjcloses": _column(frame, "Adj Close"),
        "dividends": _column(frame, "Dividends"),
        "splits": _column(frame, "Stock Splits"),
    }
    parsed = {
        name: () if column is None else _points(column, positive_only=name != "closes")
        for name, column in columns.items()
    }
    return RawHistory(
        closes=parsed["closes"],
        adjcloses=parsed["adjcloses"],
        dividends=parsed["dividends"],
        splits=parsed["splits"],
        meta=None,
    )


def _ticker_frame(frame: pd.DataFrame, symbol: str) -> pd.DataFrame | None:
    if getattr(frame.columns, "nlevels", 1) > 1:
        return frame[symbol] if symbol in frame.columns.get_level_values(0) else None
    return frame


class _ErrorCapture(logging.Handler):
    """Collects the per-ticker failures yfinance only reports through its logger."""

    def __init__(self) -> None:
        super().__init__(level=logging.ERROR)
        self.errors: dict[str, str] = {}

    def emit(self, record: logging.LogRecord) -> None:
        match = _ERROR_LINE.match(record.getMessage())
        if match:
            for symbol in _QUOTED.findall(match["symbols"]):
                self.errors[symbol] = match["reason"]


def _retryable(error: str) -> bool:
    lowered = error.lower()
    return not any(marker in lowered for marker in _NOT_RETRYABLE)


class YahooProvider:
    """Batched, polite Yahoo Finance client."""

    def __init__(
        self,
        *,
        batch_size: int = BATCH_SIZE,
        pause: float = PAUSE_SECONDS,
        retry_delay: float = RETRY_DELAY_SECONDS,
        sleep: Callable[[float], None] = time.sleep,
    ) -> None:
        self.batch_size = batch_size
        self._pause = pause
        self._retry_delay = retry_delay
        self._sleep = sleep

    def _guarded(self, call: Callable[[], Any], attempts: int = 3) -> Any:
        """Run `call`, backing off and retrying on any provider failure."""
        for attempt in range(attempts):
            try:
                return call()
            except Exception as error:
                log.warning("provider call failed (%s): %s", type(error).__name__, error)
                if attempt == attempts - 1:
                    raise
                self._sleep(self._retry_delay * 3**attempt)
        raise AssertionError("unreachable")  # pragma: no cover

    def _download(
        self, tickers: Sequence[str], start: date, *, actions: bool
    ) -> tuple[pd.DataFrame, dict[str, str]]:
        capture = _ErrorCapture()
        yf_logger = logging.getLogger("yfinance")
        yf_logger.addHandler(capture)
        try:
            frame = self._guarded(
                lambda: yf.download(
                    list(tickers),
                    start=start.isoformat(),
                    auto_adjust=False,
                    actions=actions,
                    group_by="ticker",
                    progress=False,
                    threads=DOWNLOAD_THREADS,
                )
            )
        finally:
            yf_logger.removeHandler(capture)
        return frame, capture.errors

    def _fetch(
        self, tickers: Sequence[str], start: date, *, actions: bool
    ) -> dict[str, RawHistory | FetchFailure]:
        """Download `tickers`, retrying those that came back empty for a transient reason."""
        results: dict[str, RawHistory | FetchFailure] = {}
        pending = list(tickers)
        for round_number in range(RETRY_ROUNDS + 1):
            try:
                frame, errors = self._download(pending, start, actions=actions)
            except Exception as error:  # noqa: BLE001 - reported per symbol, never raised
                reason = f"provider error: {type(error).__name__}"
                results.update({symbol: FetchFailure(reason) for symbol in pending})
                break
            retry = []
            for symbol in pending:
                sub = _ticker_frame(frame, symbol)
                parsed = parse_frame(sub) if sub is not None else None
                if parsed is not None and parsed.closes:
                    results[symbol] = parsed
                elif round_number < RETRY_ROUNDS and _retryable(errors.get(symbol, "")):
                    retry.append(symbol)
                else:
                    results[symbol] = FetchFailure("no data from provider")
            if not retry:
                break
            log.info("retrying %d symbols after a transient miss", len(retry))
            self._sleep(self._retry_delay * 3**round_number)
            pending = retry
        self._sleep(self._pause)
        return results

    def _meta(self, symbol: str) -> Meta | FetchFailure:
        try:
            raw = self._guarded(lambda: yf.Ticker(symbol).get_history_metadata())
        except Exception as error:  # noqa: BLE001 - reported per symbol, never raised
            return FetchFailure(f"provider error: {type(error).__name__}")
        currency, quote_type = raw.get("currency"), raw.get("instrumentType")
        if not currency or not quote_type:
            return FetchFailure("no metadata from provider")
        name = raw.get("longName") or raw.get("shortName") or ""
        exchange = raw.get("fullExchangeName") or raw.get("exchangeName") or ""
        return Meta(
            str(currency), str(quote_type), str(exchange), str(name), clean_isin(raw.get("isin"))
        )

    def history(
        self, symbols: Sequence[str], start: date, meta_for: Collection[str] = ()
    ) -> dict[str, RawHistory | FetchFailure]:
        """Prices and actions since `start`, with metadata for the symbols in `meta_for`."""
        results = self._fetch(symbols, start, actions=True)
        wanted = [s for s in symbols if s in meta_for and isinstance(results.get(s), RawHistory)]
        with ThreadPoolExecutor(max_workers=META_WORKERS) as pool:
            metas = list(pool.map(self._meta, wanted))
        for symbol, meta in zip(wanted, metas, strict=True):
            current = results[symbol]
            if isinstance(meta, FetchFailure):
                results[symbol] = meta
            elif isinstance(current, RawHistory):
                results[symbol] = RawHistory(
                    current.closes, current.adjcloses, current.dividends, current.splits, meta
                )
        return results

    def fx(
        self, currencies: Sequence[str], start: date
    ) -> dict[str, tuple[Point, ...] | FetchFailure]:
        """SGD per one unit of each currency since `start`."""
        pairs = {currency: fx_symbol(currency) for currency in currencies}
        fetched = self._fetch(list(pairs.values()), start, actions=False)
        out: dict[str, tuple[Point, ...] | FetchFailure] = {}
        for currency, pair in pairs.items():
            result = fetched[pair]
            out[currency] = result.closes if isinstance(result, RawHistory) else result
        return out
