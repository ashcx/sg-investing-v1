import json

from sg_investing.cli import main


def test_exclude_rejects_a_malformed_file_without_touching_the_dataset(tmp_path, capsys):
    bad = tmp_path / "bad.json"
    bad.write_text(json.dumps([{"symbol": "AAA"}]))
    assert main(["exclude", "--data", str(tmp_path / "data"), "--file", str(bad)]) == 1
    assert "cannot read exclusions" in capsys.readouterr().err
    assert not (tmp_path / "data").exists()
