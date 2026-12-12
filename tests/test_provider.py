from datetime import date
from decimal import Decimal

import numpy as np
import pandas as pd
import pytest

from sg_investing.provider import YahooProvider, fx_symbol, parse_frame


def frame() -> pd.DataFrame:
    index = pd.to_datetime(["2024-06-07", "2024-06-10", "2024-06-11"])
    return pd.DataFrame(
        {
            "Close": np.array([120.88800048828125, 121.79000091552734, np.nan]),
            "Adj Close": np.array([120.35, 121.25, np.nan]),
            "Dividends": [0.0, 0.0, float(np.float32(0.01))],
            "Stock Splits": [0.0, 10.0, 0.0],
        },
        index=index,
    )


def test_float32_noise_is_removed_from_prices():
    raw = parse_frame(frame())
    assert [str(p.value) for p in raw.closes] == ["120.888", "121.79"]
    assert raw.closes[0].date == date(2024, 6, 7)


def test_actions_are_taken_even_on_a_day_without_a_price():
    raw = parse_frame(frame())
    assert [(p.date, p.value) for p in raw.dividends] == [(date(2024, 6, 11), Decimal("0.01"))]
    assert [(p.date, p.value) for p in raw.splits] == [(date(2024, 6, 10), Decimal(10))]


def test_a_frame_without_action_columns_still_parses():
    raw = parse_frame(frame()[["Close"]])
    assert raw.dividends == ()
    assert raw.splits == ()
    assert raw.adjcloses == ()


def test_fx_pairs_follow_yahoo_naming():
    assert fx_symbol("USD") == "SGD=X"
    assert fx_symbol("GBP") == "GBPSGD=X"
    assert fx_symbol("EUR") == "EURSGD=X"


@pytest.mark.live
def test_live_download_returns_split_adjusted_history_with_metadata():
    provider = YahooProvider(pause=0)
    result = provider.history(["NVDA"], date(2024, 6, 3), meta_for=["NVDA"])["NVDA"]
    assert result.meta.currency == "USD"
    assert [p.date for p in result.splits] == [date(2024, 6, 10)]
    before_split = next(p for p in result.closes if p.date == date(2024, 6, 7))
    assert Decimal(100) < before_split.value < Decimal(130)
    assert provider.fx(["USD"], date(2024, 6, 3))["USD"]


def test_metadata_isin_is_kept_only_when_reliable(monkeypatch):
    raw = {
        "currency": "USD",
        "instrumentType": "ETF",
        "longName": "Invesco QQQ Trust",
        "fullExchangeName": "NasdaqGM",
    }

    class FakeTicker:
        def __init__(self, symbol):
            pass

        def get_history_metadata(self):
            return raw

    monkeypatch.setattr("sg_investing.provider.yf.Ticker", FakeTicker)
    provider = YahooProvider(sleep=lambda _: None)
    assert provider._meta("QQQ").isin is None
    raw["isin"] = "-"
    assert provider._meta("QQQ").isin is None
    raw["isin"] = "US46090E1039"
    assert provider._meta("QQQ").isin is None
    raw["isin"] = "US46090E1038"
    assert provider._meta("QQQ").isin == "US46090E1038"
