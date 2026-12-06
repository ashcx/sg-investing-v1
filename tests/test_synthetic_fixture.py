"""The committed synthetic dataset must match its builder."""

from __future__ import annotations

from tests.fixtures.build_synthetic import OUT, build


def test_synthetic_dataset_matches_builder() -> None:
    expected = build()
    actual = {
        path.relative_to(OUT).as_posix(): path.read_text(encoding="utf-8")
        for path in OUT.rglob("*")
        if path.is_file()
    }
    assert sorted(actual) == sorted(expected)
    stale = [name for name, text in expected.items() if actual[name] != text]
    assert not stale, f"rerun python tests/fixtures/build_synthetic.py: {stale}"
