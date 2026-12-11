import json
from pathlib import Path

FIXTURE = Path(__file__).parent / "fixtures" / "dataset"


def rows(name: str) -> list[list[str]]:
    lines = (FIXTURE / name).read_text().splitlines()
    return [line.split(",") for line in lines[1:]]


def test_every_security_has_ascending_prices_and_events_files():
    universe = json.loads((FIXTURE / "universe.json").read_text())
    assert len(universe) == 10
    for security in universe:
        symbol = security["symbol"]
        dates = [row[0] for row in rows(f"prices/{symbol}.csv")]
        assert dates == sorted(set(dates))
        assert dates[0] == security["first_date"]
        assert dates[-1] == security["last_date"]
        assert (FIXTURE / f"events/{symbol}.csv").exists()
        assert security["check"] is None


def test_known_unadjusted_closes_and_splits_are_present():
    closes = {row[0]: row[1] for row in rows("prices/NVDA.csv")}
    assert closes["2024-06-07"] == "1208.88"
    assert ["2024-06-10", "split", "10"] in rows("events/NVDA.csv")
    assert ["2020-08-31", "split", "4"] in rows("events/AAPL.csv")
    assert ["2024-04-22", "split", "1.1"] in rows("events/D05.SI.csv")


def test_each_currency_has_a_rate_on_or_before_the_first_trading_day():
    universe = json.loads((FIXTURE / "universe.json").read_text())
    for currency in {s["currency"] for s in universe} - {"SGD"}:
        assert rows(f"fx/{currency}.csv")[0][0] <= "2018-01-02"


def test_fixture_isin_values_are_the_probed_ones():
    universe = json.loads((FIXTURE / "universe.json").read_text())
    by_symbol = {s["symbol"]: s["isin"] for s in universe}
    assert by_symbol["QQQ"] == "US46090E1038"
    assert by_symbol["AAPL"] == "US0378331005"
    assert by_symbol["CSPX.L"] == "IE00B5BMR087"
    assert sorted(s for s, isin in by_symbol.items() if isin is None) == [
        "C38U.SI",
        "D05.SI",
        "ES3.SI",
        "NVDA",
        "SPY",
        "VUSA.L",
        "VWRA.L",
    ]
