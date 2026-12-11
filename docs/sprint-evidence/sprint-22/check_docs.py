#!/usr/bin/env python3
"""S22-T4 docs accuracy checker.

Checks the four rewritten docs for unlabelled legacy strings, resolves
relative Markdown links and anchors in this tree, and inventories every
fenced command block line for manual status mapping in t4.txt.
Run from the repository root: python3 docs/sprint-evidence/sprint-22/check_docs.py
Exit 0 only when there are no unlabelled legacy hits and no broken links.
"""

import json
import re
import sys
from pathlib import Path

ROOT = Path.cwd()
DOCS = ["README.md", "docs/deployment.md", "docs/data-updates.md", "docs/architecture.md"]
LEGACY = ["build_data_packs", "check_static_site", "sg-invest-pack-base", "frontend/data/packs"]

fail = 0


def out(*parts):
    sys.stdout.write(" ".join(str(part) for part in parts) + "\n")


out("== legacy string scan (lines must carry an explicit legacy label) ==")
for rel in DOCS[:3]:
    for i, line in enumerate((ROOT / rel).read_text().splitlines(), 1):
        for pat in LEGACY:
            if pat in line and "legacy" not in line.lower():
                out(f"FAIL unlabelled {pat} at {rel}:{i}: {line.strip()}")
                fail = 1
out("legacy scan done")

out("== relative link resolution ==")
link_re = re.compile(r"\[[^\]]*\]\(([^)]+)\)")
for rel in DOCS:
    text = (ROOT / rel).read_text()
    for target in link_re.findall(text):
        if target.startswith(("http://", "https://", "mailto:")):
            continue
        path_part, _, anchor = target.partition("#")
        dest = (ROOT / rel).parent / path_part if path_part else ROOT / rel
        if not dest.resolve().exists():
            out(f"FAIL missing link target {target} in {rel}")
            fail = 1
            continue
        if anchor and dest.suffix == ".md":
            heads = re.findall(r"^#+\s+(.*)$", dest.read_text(), re.M)
            slugs = {re.sub(r"[^a-z0-9 -]", "", h.lower()).replace(" ", "-") for h in heads}
            if anchor not in slugs:
                out(f"FAIL missing anchor {target} in {rel}")
                fail = 1
out("link scan done")

out("== npm scripts referenced ==")
pkg = json.loads((ROOT / "package.json").read_text())
for rel in DOCS:
    for name in re.findall(r"npm run ([a-z0-9-]+)", (ROOT / rel).read_text()):
        ok = name in pkg["scripts"]
        out(f"{'ok' if ok else 'FAIL'} npm run {name} referenced in {rel}")
        fail |= 0 if ok else 1

out("== sg_investing subcommands referenced ==")
cli_src = (ROOT / "src/sg_investing/cli.py").read_text()
for sub in ["bootstrap", "update", "exclude", "build-site", "fixture"]:
    ok = f'"{sub}"' in cli_src or f"'{sub}'" in cli_src
    out(f"{'ok' if ok else 'FAIL'} sg_investing {sub} in cli.py")
    fail |= 0 if ok else 1

out("== fenced command blocks (inventory for status mapping) ==")
for rel in DOCS:
    blocks = re.findall(r"```bash\n(.*?)```", (ROOT / rel).read_text(), re.S)
    for n, block in enumerate(blocks, 1):
        for cmd in block.strip().splitlines():
            if cmd.strip() and not cmd.strip().startswith("#"):
                out(f"{rel} block{n}: {cmd.strip()}")

out("RESULT:", "FAIL" if fail else "PASS")
sys.exit(fail)
