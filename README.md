# SG / Invest

SG / Invest answers one question for Singapore investors. What would the
money be worth today in SGD, after prices, dividends, US withholding tax,
and currency moves?

The site is a static web app. It runs on GitHub Pages with no server. The
browser loads published data files and computes every result in the page.
A Python pipeline refreshes the canonical data on a separate `data`
branch. The deploy job builds one site from code and data together.

This redesign is the production product. It landed on `main` at Sprint 23
cutover and serves the live site from the `main` plus `data` branches.
Do not use legacy `main` runbooks for this codebase. They describe data
packs and an external data origin that this redesign does not have. The
runbooks for this codebase are [`docs/deployment.md`](docs/deployment.md)
and [`docs/data-updates.md`](docs/data-updates.md). What shipped and what
is known to be limited live in [`docs/release-notes.md`](docs/release-notes.md).

## Prerequisites

- Node.js 22 or newer. `package.json` sets `engines.node` to `>=22`.
- Python 3.12 or newer. `pyproject.toml` sets `requires-python` to
  `>=3.12`.
- git, for a checkout of the `data` branch when you build the real site.

## Install

Run these commands from the repository root.

```bash
npm ci
python3 -m venv .venv
.venv/bin/pip install -e ".[dev,market-data]"
```

`npm ci` installs the Node dependencies from `package-lock.json`.
The pip command installs the pipeline, the test tools, and the market
data client. There is no Python lockfile, so pip resolves the versions
in `pyproject.toml` at install time.

## Run the fixture site locally

The fixture dataset holds 10 securities. It needs no network access and
no data-branch checkout. Serve the frontend with the fixture data mounted
at `data/`.

```bash
node tools/serve.mjs --root frontend --data tests/fixtures/dataset --port 4173 --base /sg-investing-v1/
```

Open <http://127.0.0.1:4173/sg-investing-v1/>. The base path matches the
GitHub Pages subpath. Stop the server with Ctrl-C.

For verification work, the project verify skill starts the same server
and waits for its doctor to pass. It records the server PID for cleanup.

```bash
./.claude/skills/verify/launch.sh 4173
./.claude/skills/verify/doctor.sh http://127.0.0.1:4173/sg-investing-v1/
```

`launch.sh` prints the URL when the doctor passes. Read
`.claude/skills/verify/SKILL.md` before driving the app in a browser.

## Build the real site

The real dataset lives on the `data` branch, not in this checkout. You
need a local checkout of that branch first. The commands below create a
detached worktree beside this repository at the current `origin/data`
tip. Run the fetch first. The fetch updates `origin/data`. It does not
move a local `data` branch. A local `data` branch can lag behind
`origin/data` by several publishes, and building from the local branch
name silently builds that older snapshot. In the Sprint 16 evidence, a
stale local branch built 1,158 securities while the `origin/data` tip
built 1,156. Always detach from `origin/data`.

```bash
git fetch origin +refs/heads/data:refs/remotes/origin/data
git worktree add --detach ../sg-invest-data origin/data
```

If `../sg-invest-data` already exists as a worktree, update it instead
of creating a second one. After the fetch, run
`git -C ../sg-invest-data checkout --detach origin/data`. Run that
command only when the worktree has no uncommitted changes you still
need. A detached checkout is enough for builds and updates. The publish
commands in [`docs/data-updates.md`](docs/data-updates.md) push
`HEAD:data`, so a detached HEAD does not block a publish.

Build the serving layout from the data checkout, then check the built
data with the engine.

```bash
.venv/bin/python -m sg_investing build-site --data ../sg-invest-data --out site
npm run check-data -- site/data
```

`build-site` copies the frontend into `site/` and writes the serving
layout under `site/data/`. The `site/` directory is gitignored. Serve the
built site from its own data directory.

```bash
node tools/serve.mjs --root site --data site/data --base /sg-investing-v1/ --port 4173
```

Open <http://127.0.0.1:4173/sg-investing-v1/>. The built site publishes
well over a thousand securities. The doctor distinguishes it from the
fixture site by the security count it reports.

## Checks

Run the full check set from the repository root. Each command exits
non-zero on failure.

```bash
npm run lint
npm test
.venv/bin/python -m pytest -q
.venv/bin/ruff check .
.venv/bin/ruff format --check .
npm run check-data -- tests/fixtures/dataset
```

The e2e suite drives a real browser against the fixture site. Playwright
starts the fixture server itself, so no manual serve step is needed. On a
new machine, install the browser once. CI installs it with operating
system dependencies. Locally, Chromium alone is enough for most machines.

```bash
npx playwright install chromium
npm run e2e
```

`npm run check-data -- <serving-data-dir>` runs the data gates in
`docs/architecture.md` section 4 against a serving-layout directory. Point
it at `tests/fixtures/dataset` for the fixture gate. Point it at
`site/data` for the real-data gate after a build.

## Data updates and deployment

Operators refresh and publish data from the data branch, not from this
checkout. Read [`docs/data-updates.md`](docs/data-updates.md) before you
run an update. It covers the weekday update, the exclusion-cap procedure,
manual dispatch, and the local replay of the publish pipeline.

Read [`docs/deployment.md`](docs/deployment.md) before you deploy or roll
back. It covers the Pages deploy path, the checks that gate a publish,
and which workflow files do nothing until cutover registers them.

## Methodology and limitations

Read [`docs/architecture.md`](docs/architecture.md) for the full rules.
The short version matters before you trust a number.

- Costs are explicit fees only. Portfolio trades subtract the fee you
  enter. The simulator and Compare add no fee at all. There is no broker
  commission or FX-spread estimate.
- Tax uses a simple model. US listings carry 30% dividend withholding.
  SG and GB listings carry 0% in this model. Dividends credit on the
  ex-date. A security with no dividend in its stored history shows as
  accumulating, and that label is inferred from the stored history. No
  income-source country is stored, so no surface claims a US-versus-Ireland
  withholding advantage. See architecture sections 1.4 and 2.3.
- The universe is curated. `config/universe.csv` lists roughly 1,289
  symbols. Published listing countries are US, SG, and GB. Russell 2000
  constituent stocks are not in the universe. The IWM Russell 2000 ETF
  is in the universe and is published. One `.SW` candidate sits in the
  config and is excluded at publish because its listing country is not
  supported. EUR is a currency, not a listing country. `8U7U.SI` has an
  SG listing and EUR currency, and it is published. Securities that fail
  a data check leave the published set with a recorded reason. See
  architecture sections 1.4 and 4.
- Offline use depends on a warm browser cache. There is no service
  worker. A cold visit needs the network. A repeat visit may serve data
  and code from cache, but that is browser behaviour, not an offline
  guarantee.
- Portfolio results depend on the funding mode. Adding the first cash
  deposit or withdrawal to a trade-funded ledger reclassifies its buys
  as internal transfers. Invested, gain, and return figures change with
  that switch. See architecture section 2.4.

## Project layout

- `frontend/engine/` holds the only production calculation engine.
- `frontend/app/` holds the interface. It contains no financial rules.
- `src/sg_investing/` holds the Python data pipeline. It fetches,
  converts, validates, and builds the serving layout. It never
  calculates user returns.
- `tests/oracle/` holds a second implementation of the engine rules for
  tests only. Differential tests require both implementations to agree.
- `tools/` holds the local server, the data checker, and test harnesses.
- `config/universe.csv` lists the symbols the pipeline fetches.
- `docs/architecture.md` governs data shapes, engine rules, updates,
  data checks, and interface interaction. Code, tests, and the oracle
  change with that document, not before it.
