import json
from datetime import date
from decimal import Decimal

import pytest

from sg_investing.cli import main
from sg_investing.dataset import Dataset
from sg_investing.models import Point
from sg_investing.pipeline import bootstrap
from sg_investing.site import build_site, make_fixture
from tests.fakes import (
    LAST_DAY,
    NOW,
    FakeProvider,
    Truth,
    entry,
    flat_fx,
    wavy_closes,
    weekdays,
    with_split,
)

DAYS = weekdays(date(2024, 6, 3), LAST_DAY)


@pytest.fixture
def built(tmp_path):
    fake = FakeProvider(
        {
            "AAA": Truth(
                closes=with_split(wavy_closes(DAYS), date(2025, 3, 3), Decimal(2)),
                splits=(Point(date(2025, 3, 3), Decimal(2)),),
                dividends=(
                    Point(date(2024, 8, 1), Decimal("0.2")),
                    Point(date(2026, 2, 2), Decimal("0.3")),
                ),
            ),
            "BBB": Truth(closes=tuple(wavy_closes(DAYS))),
        },
        {"USD": flat_fx(weekdays(date(2024, 5, 1), LAST_DAY), "1.3")},
    )
    dataset = Dataset(tmp_path / "data")
    bootstrap(fake, dataset, [entry("AAA"), entry("BBB")], tmp_path / "seed", NOW)
    return tmp_path


def tree(root):
    return sorted(p.relative_to(root).as_posix() for p in root.rglob("*") if p.is_file())


def test_build_site_writes_exactly_the_serving_layout(built):
    frontend = built / "frontend"
    frontend.mkdir()
    (frontend / "index.html").write_text("<html></html>")
    out = built / "site"
    build_site(built / "data", out, frontend)
    assert tree(out) == [
        "data/events/AAA.csv",
        "data/events/BBB.csv",
        "data/fx/USD.csv",
        "data/prices/AAA.csv",
        "data/prices/BBB.csv",
        "data/status.json",
        "data/universe.json",
        "index.html",
    ]


def test_build_site_concatenates_years_under_one_header(built):
    out = built / "site"
    (built / "frontend").mkdir()
    build_site(built / "data", out, built / "frontend")
    dataset = Dataset(built / "data")
    text = (out / "data/prices/AAA.csv").read_text()
    lines = text.splitlines()
    assert lines[0] == "date,close"
    assert lines.count("date,close") == 1
    assert len(lines) - 1 == len(dataset.read_prices("AAA")) == len(DAYS)
    dates = [line.split(",")[0] for line in lines[1:]]
    assert dates == sorted(set(dates))
    assert len(list((built / "data/prices/AAA").iterdir())) == 3


def test_fixture_trims_to_the_window_and_blanks_the_check(built):
    out = built / "fixture"
    make_fixture(built / "data", out, ["AAA"], date(2025, 1, 1))
    assert tree(out) == [
        "events/AAA.csv",
        "fx/USD.csv",
        "prices/AAA.csv",
        "status.json",
        "universe.json",
    ]
    prices = (out / "prices/AAA.csv").read_text().splitlines()
    assert prices[1].startswith("2025-01-01")
    events = (out / "events/AAA.csv").read_text().splitlines()
    assert events == ["date,type,value", "2025-03-03,split,2", "2026-02-02,dividend,0.3"]
    fx = (out / "fx/USD.csv").read_text().splitlines()
    assert fx[1].startswith("2024-12-31")
    security = json.loads((out / "universe.json").read_text())[0]
    assert security["check"] is None
    assert security["first_date"] == "2025-01-01"
    status = json.loads((out / "status.json").read_text())
    assert status["securities"] == 1
    assert status["excluded"] == []


def test_fixture_recomputes_distribution_for_the_window(built):
    out = built / "fixture"
    make_fixture(built / "data", out, ["AAA"], date(2025, 6, 1))
    assert json.loads((out / "universe.json").read_text())[0]["distribution"] == "distributing"
    make_fixture(built / "data", out, ["AAA"], date(2026, 3, 1))
    assert json.loads((out / "universe.json").read_text())[0]["distribution"] == "accumulating"


def test_fixture_rejects_symbols_not_in_the_dataset(built, capsys):
    args = [
        "fixture",
        "--data",
        str(built / "data"),
        "--out",
        str(built / "f"),
        "--symbols",
        "NOPE",
        "--from",
        "2025-01-01",
    ]
    assert main(args) == 1
    assert "not in the dataset: NOPE" in capsys.readouterr().err
