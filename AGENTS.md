# AGENTS.md — SG / Invest

SG / Invest is a static GitHub Pages app for Singapore investors. It replays historical investments in native currency and SGD after prices, dividends, withholding tax, and FX moves. The browser computes every result from published CSV data on the `data` branch. There is no runtime server in production.

Live site: https://ashcx.github.io/sg-investing-v1/

## Read first

- `docs/architecture.md` — the normative contract for data shapes, engine rules, updates, data checks, interaction, and methodology. When code and this document disagree, the document wins until both are changed together.
- `TODO.md` and `Todo/` — the completion roadmap. Sprint frontmatter is the status authority; `TODO.md` mirrors it. Sprint files are the program memory: never tick a box without its evidence file existing.
- `docs/release-notes.md` — what shipped and what is known to be limited.
- `.claude/skills/verify/SKILL.md` — how to drive the real app in a browser and capture proof. Read it before any browser verification.

## Architecture map

- `frontend/engine/` — the only production calculation engine (JavaScript, decimal-safe). Financial rules live here and nowhere else in production.
- `frontend/app/` — the interface: views, forms, live-slot scheduling, labels. It renders engine results and must not calculate returns.
- `src/sg_investing/` — the Python data pipeline. It fetches, validates, canonicalises, and builds the serving layout. It never calculates user returns.
- `tests/oracle/` — an independent Python implementation of the engine rules, used only by tests. Differential tests require JS and oracle agreement.
- `data` branch (separate checkout) — canonical per-year CSV facts: unadjusted closes, dividend and split events, FX. Append-only for prices and FX. Dividend events may be provider-restated on refetch (same dates and types, zero rows removed); that exception is recorded in Sprint 16 gate evidence.
- Serving layout (`/data/` on the site) — `universe.json`, `status.json`, `fx/<CCY>.csv`, `prices/<SYMBOL>.csv`, `events/<SYMBOL>.csv`. Built by `build-site`; never hand-edit generated output.
- Workflows — `ci.yml` (checks), `deploy.yml` (build `main` + `data`, gate, publish Pages), `update-data.yml` (weekday schedule, commit to `data`, call deploy). Details: `docs/deployment.md`, `docs/data-updates.md`.

## Commands

Bootstrap once per worktree:

```bash
python3 -m venv .venv
.venv/bin/pip install -e ".[dev,market-data]"
npm ci
```

Use `.venv/bin/python` in every Python command. Bare `python` may not exist.

Run the app:

```bash
# Fixture site (10 securities, no network, port 4173, Pages subpath)
node tools/serve.mjs --root frontend --data tests/fixtures/dataset --port 4173 --base /sg-investing-v1/

# Real site: detach a data worktree from origin/data first (never the local data branch name)
git fetch origin +refs/heads/data:refs/remotes/origin/data
git worktree add --detach ../sg-invest-data origin/data
.venv/bin/python -m sg_investing build-site --data ../sg-invest-data --out site
npm run check-data -- site/data
node tools/serve.mjs --root site --data site/data --base /sg-investing-v1/ --port 4173
```

Verify skill (launch records its PID for clean teardown; doctor is read-only and bounded):

```bash
./.claude/skills/verify/launch.sh 4173
./.claude/skills/verify/doctor.sh http://127.0.0.1:4173/sg-investing-v1/
```

Full check set (CI runs the same gates):

```bash
npm run lint
npm test
.venv/bin/python -m pytest -q
.venv/bin/ruff check . && .venv/bin/ruff format --check .
npm run e2e
npm run check-data -- tests/fixtures/dataset
python3 docs/sprint-evidence/sprint-22/check_docs.py   # after any docs edit
```

Browser matrix projects exist behind `PLAYWRIGHT_MATRIX=1`; default CI stays chromium-only. Install browsers with `npx playwright install chromium` (add `firefox webkit` only when running the matrix).

## Hard rules

- **Change a rule in three places together:** `docs/architecture.md`, `frontend/engine/`, and `tests/oracle/`. Differential and property tests must agree before anything ships.
- **Money is decimal text.** Prices, dividends, FX, and amounts travel as plain decimal strings end to end. Never route money through `Number`. Inputs over 28 significant digits are typed failures in both engines.
- **Missing data is a result, not a crash.** Engine failures are typed `{ ok: false, code }` values; the interface maps each code to plain language. The data gate (`tools/check-data.mjs`) is the publish boundary: one-line named failures, never stack traces, never silent passes. Status fields, counts, withholding validity, the 20-trading-day minimum, and distribution-versus-events consistency are all gate-checked — do not weaken the gate to publish.
- **Exclusions are data, not deletion.** A security that fails the gate leaves the published set with a recorded reason in `status.excluded`. Provider-check exclusions persist across scheduled updates (reason-aware in `pipeline.py`); transient exclusions retry. The exclusion cap and operating procedure live in `docs/data-updates.md` — follow it, including the baseline-first step and stop-over-cap rule.
- **No live network in tests.** Provider tests use recorded or fake responses. Live fetches happen only in the update workflow and in explicitly scoped probe tasks with evidence saved.
- **Docs are tested.** After any edit to `README.md` or `docs/`, run the docs checker above and keep it green. Historical markers exempt a flagged line only when the exemption is truthful; never weaken the checker to pass.
- **Evidence or it did not happen.** Sprint task boxes tick only when the named evidence file exists with measured output. Agent verification is never described as human acceptance. Usability sessions and product acceptance are human gates (Sprint 24).

## Working in this repo

- One branch per sprint off its stack predecessor, in its own worktree. Sprint files in `Todo/` and the roadmap in `TODO.md` are the memory; the scrum checker validates them (run it from the scrum-mode skill when available).
- Open PRs stacked bottom-up, ready not draft, with CI observed green at the head before calling anything verified. Landing is a maintainer action unless the user explicitly authorizes merges in-session. Never force-push shared branches, never push to `main` or `data` directly, never dispatch production workflows or change repo settings without that explicit authorization.
- Every sprint gate runs the project verify skill on the affected journeys plus interrogate-style adversarial review and swarm lanes (gates, live journeys, failure modes) scaled by tier. Contested design forks go through arena candidates in scratch worktrees with a cross-judge before code lands. Findings count only when reproduced by a run; fixes get at most two rounds before park-or-block with the repro preserved.
- Commit small and ordered, one verified unit per commit. Run deslop and no-comments on the diff before review; if nested reviewer spawn is refused, label the author audit as such and never present it as independent review.
- Generated outputs are never committed: `site/`, `site-baseline/`, `node_modules/`, `.venv/`, test results, and evidence scratch outside `docs/sprint-evidence/`.

## Browser-driving pitfalls (learned at gates)

- Prefilled amount fields append on `fill`. Clear with End + repeated Backspace, fill, then read the value back before calculating. A wrong amount still calculates.
- Comboboxes commit on ArrowDown + Enter, not on typed text alone. Confirm the committed `TICKER — Name` value before trusting a run.
- Refs expire on navigation. Re-snapshot after every hash-route change and wait on conditions (`Current result`, label text), never fixed sleeps.
- The header freshness chip is hidden at narrow viewports. Wait on `#security-select` visibility and read `#data-date` via evaluate when the date matters; never wait on hidden text.
- Kill only PIDs you started (pidfile), never by process name. Evidence survives cleanup by design — if cleanup ate the proof, the run failed.
