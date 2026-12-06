"""The JS engine and the Python oracle must agree on thousands of generated scenarios.

DATASET overrides the dataset directory (default tests/fixtures/synthetic); DIFF_SCENARIOS
overrides the scenario count and DIFF_SEED the generator seed.
"""

from __future__ import annotations

import json
import os
import shutil
import subprocess
from collections import Counter
from pathlib import Path

import pytest

from tests.differential.generate import generate
from tests.oracle import adjusted_close_return, load_dataset, replay, simulate
from tests.oracle.validate import ABSENT

ROOT = Path(__file__).resolve().parent.parent
DATASET = Path(os.environ.get("DATASET", ROOT / "tests" / "fixtures" / "synthetic"))
COUNT = int(os.environ.get("DIFF_SCENARIOS", "2400"))
SEED = int(os.environ.get("DIFF_SEED", "20261206"))
CONTEXT_KEYS = ("code", "symbol", "currency", "date")


def _run_engine(scenarios: list[dict[str, object]]) -> list[dict[str, object]]:
    node = shutil.which("node")
    assert node, "node is required for the differential test"
    completed = subprocess.run(
        [node, str(ROOT / "tools" / "run-engine.mjs"), str(DATASET)],
        input=json.dumps(scenarios),
        capture_output=True,
        text=True,
        check=True,
        cwd=ROOT,
    )
    return json.loads(completed.stdout)


def _run_oracle(market: object, scenario: dict[str, object]) -> dict[str, object]:
    options = scenario.get("options", ABSENT)
    if scenario["kind"] == "adjusted":
        return adjusted_close_return(market, scenario["symbol"], scenario["from"], scenario["to"])
    if scenario["kind"] == "simulate":
        return simulate(market, scenario["plan"], options)
    return replay(market, scenario["trades"], options)


def _comparable(result: dict[str, object]) -> dict[str, object]:
    """Drops human-readable messages and the float return, which compare separately."""
    if not result["ok"]:
        return {key: result.get(key) for key in ("ok", *CONTEXT_KEYS)}
    out = {key: value for key, value in result.items() if key != "annualReturn"}
    if "notes" in out:
        out["notes"] = [{key: n.get(key) for key in CONTEXT_KEYS} for n in out["notes"]]
    return out


def _difference(oracle: dict[str, object], engine: dict[str, object]) -> str | None:
    left, right = _comparable(oracle), _comparable(engine)
    if left != right:
        keys = sorted({*left, *right})
        changed = [k for k in keys if left.get(k) != right.get(k)]
        parts = [f"{k}: oracle={left.get(k)!r:.200} engine={right.get(k)!r:.200}" for k in changed]
        return "; ".join(parts)
    if oracle["ok"] and "annualReturn" in oracle:
        a, b = oracle["annualReturn"], engine["annualReturn"]
        if (a is None) != (b is None) or (a is not None and abs(a - b) > 1e-6):
            return f"annualReturn: oracle={a} engine={b}"
    return None


def _symbols(scenarios: list[dict[str, object]]) -> set[str]:
    items = []
    for s in scenarios:
        if s["kind"] == "adjusted":
            items.append(s)
        else:
            items += [s["plan"]] if s["kind"] == "simulate" else list(s["trades"])
    return {i["symbol"] for i in items if isinstance(i, dict) and isinstance(i.get("symbol"), str)}


@pytest.fixture(scope="module")
def outcomes() -> list[tuple[dict[str, object], dict[str, object], dict[str, object]]]:
    scenarios = generate(DATASET, SEED, COUNT)
    engine = _run_engine(scenarios)
    market = load_dataset(DATASET, _symbols(scenarios))
    return [(s, _run_oracle(market, s), e) for s, e in zip(scenarios, engine, strict=True)]


def test_engine_matches_oracle(outcomes: list[tuple[dict, dict, dict]]) -> None:
    mismatches = []
    for scenario, oracle, engine in outcomes:
        difference = _difference(oracle, engine)
        if difference:
            mismatches.append(f"{json.dumps(scenario)}\n  {difference}")
    assert not mismatches, f"{len(mismatches)} mismatches; first:\n" + "\n".join(mismatches[:3])


def test_scenarios_cover_every_outcome(outcomes: list[tuple[dict, dict, dict]]) -> None:
    """The generator reaches every family, failure code and note code."""
    families = Counter(s["family"] for s, _, _ in outcomes)
    codes = Counter(e["code"] for _, _, e in outcomes if not e["ok"])
    notes = Counter(n["code"] for _, _, e in outcomes if e["ok"] for n in e.get("notes", []))
    assert len(outcomes) >= 2000
    assert min(families.values()) >= 100, families
    assert sum(1 for _, _, e in outcomes if e["ok"]) >= len(outcomes) / 2
    expected_codes = {"unknown_symbol", "no_price_data", "insufficient_shares", "invalid_input"}
    if DATASET.name == "synthetic":
        expected_codes.add("no_fx_data")
    assert expected_codes <= set(codes), codes
    adjusted = [e for s, _, e in outcomes if s["kind"] == "adjusted"]
    assert sum(1 for e in adjusted if e["ok"]) >= 100
    assert {"unknown_symbol", "invalid_input", "no_price_data"} <= {
        e["code"] for e in adjusted if not e["ok"]
    }
    expected_notes = {"end_adjusted", "start_adjusted", "trade_after_end"}
    if DATASET.name == "synthetic":
        expected_notes.add("fx_stale")
    assert expected_notes <= set(notes), notes
