"""Command line: bootstrap, update, build-site and fixture."""

from __future__ import annotations

import argparse
import json
import logging
import sys
from datetime import UTC, date, datetime
from pathlib import Path

from sg_investing.dataset import Dataset
from sg_investing.models import Exclusion
from sg_investing.pipeline import bootstrap, exclude, update
from sg_investing.provider import YahooProvider
from sg_investing.site import build_site, make_fixture
from sg_investing.universe import load_config

DEFAULT_UNIVERSE = Path("config/universe.csv")
DEFAULT_FX_SEED = Path("config/fx-seed")
DEFAULT_FRONTEND = Path("frontend")


def _parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="sg_investing", description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)

    def add_run_options(command: argparse.ArgumentParser) -> None:
        command.add_argument("--data", type=Path, required=True, help="dataset directory")
        command.add_argument("--universe", type=Path, default=DEFAULT_UNIVERSE)
        command.add_argument("--fx-seed", type=Path, default=DEFAULT_FX_SEED)

    boot = commands.add_parser("bootstrap", help="fetch full history for the universe")
    add_run_options(boot)
    boot.add_argument("--symbols", help="comma-separated subset of the universe")
    boot.add_argument("--limit", type=int, help="only the first N symbols")

    upd = commands.add_parser("update", help="append the latest 30 days")
    add_run_options(upd)

    drop = commands.add_parser("exclude", help="remove securities that failed an external check")
    drop.add_argument("--data", type=Path, required=True)
    drop.add_argument("--file", type=Path, required=True, help='JSON list of {"symbol","reason"}')

    site = commands.add_parser("build-site", help="copy the frontend and write the serving layout")
    site.add_argument("--data", type=Path, required=True)
    site.add_argument("--out", type=Path, required=True)
    site.add_argument("--frontend", type=Path, default=DEFAULT_FRONTEND)

    fixture = commands.add_parser("fixture", help="write a trimmed serving-layout dataset")
    fixture.add_argument("--data", type=Path, required=True)
    fixture.add_argument("--out", type=Path, required=True)
    fixture.add_argument("--symbols", required=True, help="comma-separated symbols")
    fixture.add_argument("--from", dest="since", type=date.fromisoformat, required=True)
    return parser


def _select(args: argparse.Namespace) -> list:
    entries = load_config(args.universe)
    if args.symbols:
        wanted = {s.strip().upper() for s in args.symbols.split(",") if s.strip()}
        entries = [e for e in entries if e.symbol in wanted]
    return entries[: args.limit] if args.limit else entries


def _report(dataset: Dataset, status_securities: int, excluded: int) -> None:
    changed = len(dataset.written)
    size = sum(dataset.written.values())
    sys.stdout.write(
        f"published {status_securities}, excluded {excluded}; "
        f"{changed} files written ({size} bytes), {len(dataset.removed)} removed\n"
    )


def _exclude(args: argparse.Namespace) -> int:
    try:
        items = [
            Exclusion(str(i["symbol"]), str(i["reason"])) for i in json.loads(args.file.read_text())
        ]
    except (OSError, ValueError, KeyError, TypeError) as error:
        sys.stderr.write(f"error: cannot read exclusions from {args.file}: {error}\n")
        return 1
    dataset = Dataset(args.data)
    status = exclude(dataset, items, datetime.now(UTC))
    _report(dataset, status.securities, len(status.excluded))
    return 0


def main(argv: list[str] | None = None) -> int:
    args = _parser().parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    now = datetime.now(UTC)
    if args.command in {"bootstrap", "update"}:
        dataset = Dataset(args.data)
        entries = _select(args) if args.command == "bootstrap" else load_config(args.universe)
        run = bootstrap if args.command == "bootstrap" else update
        status = run(YahooProvider(), dataset, entries, args.fx_seed, now)
        _report(dataset, status.securities, len(status.excluded))
        return 0
    if args.command == "exclude":
        return _exclude(args)
    if args.command == "build-site":
        build_site(args.data, args.out, args.frontend)
        return 0
    try:
        make_fixture(args.data, args.out, [s.strip() for s in args.symbols.split(",")], args.since)
    except ValueError as error:
        sys.stderr.write(f"error: {error}\n")
        return 1
    return 0
