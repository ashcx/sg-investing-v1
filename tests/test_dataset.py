import json
from datetime import date
from decimal import Decimal

import pytest

from sg_investing.dataset import Dataset
from sg_investing.models import CurrencySpan, Event, Exclusion, Point, Status
from tests.fakes import sample_security


def points() -> list[Point]:
    return [
        Point(date(2023, 12, 29), Decimal("10.5")),
        Point(date(2024, 1, 2), Decimal("11")),
        Point(date(2024, 1, 3), Decimal("11.123456")),
    ]


def test_prices_round_trip_in_per_year_files(tmp_path):
    dataset = Dataset(tmp_path)
    dataset.write_prices("D05.SI", points())
    assert (tmp_path / "prices/D05.SI/2023.csv").read_text() == "date,close\n2023-12-29,10.5\n"
    assert (tmp_path / "prices/D05.SI/2024.csv").read_text() == (
        "date,close\n2024-01-02,11\n2024-01-03,11.123456\n"
    )
    assert dataset.read_prices("D05.SI") == points()


def test_rewriting_identical_data_touches_nothing(tmp_path):
    dataset = Dataset(tmp_path)
    dataset.write_prices("QQQ", points())
    dataset.written.clear()
    dataset.write_prices("QQQ", points())
    assert dataset.written == {}


def test_appending_only_rewrites_the_current_year(tmp_path):
    dataset = Dataset(tmp_path)
    dataset.write_prices("QQQ", points())
    dataset.written.clear()
    dataset.write_prices("QQQ", [*points(), Point(date(2024, 1, 4), Decimal("12"))])
    assert list(dataset.written) == ["prices/QQQ/2024.csv"]


def test_years_no_longer_present_are_removed(tmp_path):
    Dataset(tmp_path).write_prices("QQQ", points())
    dataset = Dataset(tmp_path)
    dataset.write_prices("QQQ", points()[1:])
    assert not (tmp_path / "prices/QQQ/2023.csv").exists()
    assert dataset.removed == ["prices/QQQ/2023.csv"]


def test_events_list_splits_before_dividends_on_the_same_day(tmp_path):
    dataset = Dataset(tmp_path)
    day = date(2024, 6, 10)
    dataset.write_events(
        "NVDA", [Event(day, "dividend", Decimal("0.01")), Event(day, "split", Decimal(10))]
    )
    assert (tmp_path / "events/NVDA.csv").read_text() == (
        "date,type,value\n2024-06-10,split,10\n2024-06-10,dividend,0.01\n"
    )
    assert dataset.read_events("NVDA")[0].kind == "split"


def test_status_round_trips(tmp_path):
    dataset = Dataset(tmp_path)
    status = Status(
        generated_at="2026-12-05T22:41:09Z",
        last_price_date=date(2026, 12, 4),
        securities=1,
        currencies={"USD": CurrencySpan(date(2000, 1, 3), date(2026, 12, 4))},
        excluded=(Exclusion("XYZ.SI", "fewer than 20 trading days"),),
    )
    dataset.write_status(status)
    assert dataset.read_status() == status


def test_unsafe_symbols_cannot_escape_the_dataset(tmp_path):
    with pytest.raises(ValueError, match="unsafe"):
        Dataset(tmp_path).write_prices("../evil", points())


def test_universe_round_trips_isin_and_reads_files_without_one(tmp_path):
    dataset = Dataset(tmp_path)
    dataset.write_universe([sample_security(isin="US46090E1038"), sample_security(symbol="BBB")])
    by_symbol = {s.symbol: s for s in dataset.read_universe()}
    assert by_symbol["AAA"].isin == "US46090E1038"
    assert by_symbol["BBB"].isin is None
    data = json.loads((tmp_path / "universe.json").read_text())
    for entry in data:
        entry.pop("isin")
    (tmp_path / "universe.json").write_text(json.dumps(data))
    assert {s.isin for s in dataset.read_universe()} == {None}


def test_universe_rejects_a_present_but_invalid_isin(tmp_path):
    dataset = Dataset(tmp_path)
    dataset.write_universe([sample_security(isin="US46090E1038")])
    data = json.loads((tmp_path / "universe.json").read_text())
    data[0]["isin"] = "US46090E1039"
    (tmp_path / "universe.json").write_text(json.dumps(data))
    with pytest.raises(ValueError, match="invalid isin"):
        dataset.read_universe()
