#!/usr/bin/env python3
"""S22-T4 docs accuracy checker, strengthened in gate fix round 1.

Scans all four rewritten docs. A legacy pattern (data-pack builds, pack
paths, static-site checks, pruning packs, R2 instructions, http.server
serves) fails the line unless the line carries an explicit historical
marker: "does not have", "no longer", "removed", "formerly", or
"historical". The bare words legacy or adapter do not exempt a line.
Relative inline links, reference-style definitions and usages, and HTML
href anchors must resolve. Every documented sg_investing subcommand and
flag must exist in the parser definitions in src/sg_investing/cli.py,
derived here by AST inspection. Every referenced npm script must exist
in package.json. Fenced command blocks are inventoried for t4.txt.
Run from the repository root: python3 docs/sprint-evidence/sprint-22/check_docs.py
Exit 0 only when every check passes.
"""

import ast
import json
import re
import sys
from pathlib import Path

ROOT = Path.cwd()
DOCS = ["README.md", "docs/deployment.md", "docs/data-updates.md", "docs/architecture.md"]
HISTORICAL = ("does not have", "no longer", "removed", "formerly", "historical")
LEGACY = [
    ("build-data-packs", re.compile(r"build[-_]data[-_]packs?", re.I)),
    ("check_static_site", re.compile(r"check[-_]static[-_]site", re.I)),
    ("sg-invest-pack-base", re.compile(r"sg[-_]invest[-_]pack[-_]base", re.I)),
    (
        "data packs path",
        re.compile(r"(?:frontend[/\\])?data[/\\]packs?\b|\bpacks[/\\]", re.I),
    ),
    ("prune packs", re.compile(r"prune\s+packs?\b", re.I)),
    (
        "http.server serve",
        re.compile(r"python3?\s+-m\s+http\.server|http\.server\b.*--directory\s+frontend", re.I),
    ),
]
R2_ACTION = re.compile(r"\b(upload|sync|bucket|wrangler|rclone|push|publish|mirror)\b", re.I)


def out(*parts):
    sys.stdout.write(" ".join(str(part) for part in parts) + "\n")


def prose(text):
    text = re.sub(r"```.*?```", "", text, flags=re.S)
    return re.sub(r"`[^`]*`", "", text)


def slugs(text):
    heads = re.findall(r"^#+\s+(.*)$", text, re.M)
    return {re.sub(r"[^a-z0-9 -]", "", h.lower()).replace(" ", "-") for h in heads}


def legacy_scan():
    fail = 0
    for rel in DOCS:
        for i, line in enumerate((ROOT / rel).read_text().splitlines(), 1):
            low = line.lower()
            if any(marker in low for marker in HISTORICAL):
                continue
            for name, pat in LEGACY:
                if pat.search(line):
                    out(f"FAIL unlabelled {name} at {rel}:{i}: {line.strip()}")
                    fail = 1
            if re.search(r"\br2\b", line, re.I) and R2_ACTION.search(line):
                out(f"FAIL unlabelled R2 instruction at {rel}:{i}: {line.strip()}")
                fail = 1
    return fail


def resolve(rel, target, cache):
    if target.startswith(("http://", "https://", "mailto:")):
        return 0
    path_part, _, anchor = target.partition("#")
    dest = (ROOT / rel).parent / path_part if path_part else ROOT / rel
    if not dest.resolve().exists():
        out(f"FAIL missing link target {target} in {rel}")
        return 1
    if anchor and dest.suffix == ".md":
        key = dest.resolve()
        if key not in cache:
            cache[key] = slugs(key.read_text())
        if anchor not in cache[key]:
            out(f"FAIL missing anchor {target} in {rel}")
            return 1
    return 0


def inline_scan(cache):
    fail = 0
    link_re = re.compile(r"\[[^\]]*\]\(([^)]+)\)")
    for rel in DOCS:
        for target in link_re.findall((ROOT / rel).read_text()):
            fail |= resolve(rel, target, cache)
    return fail


def _norm(label):
    return " ".join(label.lower().split())


def reference_scan(cache):
    fail = 0
    def_re = re.compile(r"^\s{0,3}\[([^\]]+)\]:\s*(\S+)", re.M)
    use_re = re.compile(r"\[([^\]]+)\]\[([^\]]*)\]")
    for rel in DOCS:
        text = prose((ROOT / rel).read_text())
        defs = {}
        for label, target in def_re.findall(text):
            defs[_norm(label)] = target
            fail |= resolve(rel, target, cache)
        for first, second in use_re.findall(text):
            label = _norm(second or first)
            if label not in defs:
                out(f"FAIL unresolved reference [{first}][{second}] in {rel}")
                fail = 1
    return fail


def html_scan(cache):
    fail = 0
    href_re = re.compile(r"""href\s*=\s*(?:"([^"]+)"|'([^']+)')""")
    for rel in DOCS:
        for double, single in href_re.findall(prose((ROOT / rel).read_text())):
            fail |= resolve(rel, double or single, cache)
    return fail


def npm_scan():
    fail = 0
    pkg = json.loads((ROOT / "package.json").read_text())
    for rel in DOCS:
        for name in re.findall(r"npm run ([a-z0-9-]+)", (ROOT / rel).read_text()):
            ok = name in pkg["scripts"]
            out(f"{'ok' if ok else 'FAIL'} npm run {name} referenced in {rel}")
            fail |= 0 if ok else 1
    return fail


def _is_attr_call(node, attr):
    return (
        isinstance(node, ast.Call)
        and isinstance(node.func, ast.Attribute)
        and node.func.attr == attr
    )


def _const_str(node):
    if isinstance(node, ast.Constant) and isinstance(node.value, str):
        return node.value
    return ""


def _option_strings(call):
    found = []
    for arg in call.args:
        value = _const_str(arg)
        if not value.startswith("-"):
            break
        found.append(value)
    return found


def _shared_flags(tree):
    shared = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.FunctionDef) and node.name == "add_run_options":
            for sub in ast.walk(node):
                if _is_attr_call(sub, "add_argument"):
                    shared.update(_option_strings(sub))
    return shared


def _parser_map(tree):
    var_sub = {}
    for node in ast.walk(tree):
        if isinstance(node, ast.Assign) and _is_attr_call(node.value, "add_parser"):
            name = _const_str(node.value.args[0]) if node.value.args else ""
            for target in node.targets:
                if isinstance(target, ast.Name) and name:
                    var_sub[target.id] = name
    return var_sub


def _collect_flags(tree):
    var_flags = {}
    shared_vars = []
    for node in ast.walk(tree):
        if _is_attr_call(node, "add_argument") and isinstance(node.func.value, ast.Name):
            var_flags.setdefault(node.func.value.id, set()).update(_option_strings(node))
        elif (
            isinstance(node, ast.Call)
            and isinstance(node.func, ast.Name)
            and node.func.id == "add_run_options"
            and node.args
            and isinstance(node.args[0], ast.Name)
        ):
            shared_vars.append(node.args[0].id)
    return var_flags, shared_vars


def cli_flags():
    tree = ast.parse((ROOT / "src/sg_investing/cli.py").read_text())
    shared = _shared_flags(tree)
    var_flags, shared_vars = _collect_flags(tree)
    for var in shared_vars:
        var_flags.setdefault(var, set()).update(shared)
    flags = {}
    for var, sub in _parser_map(tree).items():
        flags[sub] = var_flags.get(var, set()) | {"-h", "--help"}
    return flags


def command_scan(flags):
    fail = 0
    cmd_re = re.compile(r"sg_investing\s+([A-Za-z][A-Za-z0-9_-]*)")
    flag_re = re.compile(r"--[a-z][a-z-]*")
    for rel in DOCS:
        for i, line in enumerate((ROOT / rel).read_text().splitlines(), 1):
            for match in cmd_re.finditer(line):
                sub = match.group(1)
                if sub not in flags:
                    out(f"FAIL unknown sg_investing subcommand {sub} at {rel}:{i}")
                    fail = 1
                    continue
                for flag in flag_re.findall(line[match.end() :]):
                    if flag not in flags[sub]:
                        out(f"FAIL flag {flag} invalid for sg_investing {sub} at {rel}:{i}")
                        fail = 1
    return fail


def inventory():
    for rel in DOCS:
        blocks = re.findall(r"```bash\n(.*?)```", (ROOT / rel).read_text(), re.S)
        for n, block in enumerate(blocks, 1):
            for cmd in block.strip().splitlines():
                if cmd.strip() and not cmd.strip().startswith("#"):
                    out(f"{rel} block{n}: {cmd.strip()}")


def main():
    cache = {}
    fail = 0
    out("== legacy string scan (all four docs; historical markers only exempt) ==")
    fail |= legacy_scan()
    out("legacy scan done")
    out("== relative link resolution (inline, reference, HTML) ==")
    fail |= inline_scan(cache)
    fail |= reference_scan(cache)
    fail |= html_scan(cache)
    out("link scan done")
    out("== npm scripts referenced ==")
    fail |= npm_scan()
    out("== sg_investing subcommands and flags ==")
    flags = cli_flags()
    if not flags:
        out("FAIL no sg_investing subcommands derived from cli.py")
        fail = 1
    else:
        out("derived subcommands:", ", ".join(sorted(flags)))
        fail |= command_scan(flags)
    out("== fenced command blocks (inventory for status mapping) ==")
    inventory()
    out("RESULT:", "FAIL" if fail else "PASS")
    return fail


if __name__ == "__main__":
    sys.exit(main())
