# SG / Invest

**[Open the live site](https://ashcx.github.io/sg-investing-v1/)** — no account, no install. It runs entirely in your browser.

SG / Invest answers one question for Singapore investors: *what would the money be worth today in SGD, after prices, dividends, withholding tax, and currency moves?* Most calculators show one return. This one shows the fund's return in its own currency beside the return that actually reaches a Singapore wallet.

## What you can do

- **What if?** Replay a one-time investment or a monthly savings plan and see the result in SGD, with dividends, withholding tax, and reinvestment shown separately. Monthly plans report a money-weighted return (XIRR), not a misleading annualised figure.
- **Compare.** Run two to four investments through identical money, dates, and assumptions, with a common window when histories differ. This is the tool for the classic choice: the US-listed fund, or its Ireland-domiciled twin.
- **My portfolio.** Rebuild your holdings from buys, sells, dividends, and cash movements stored privately in your browser, with average cost, cash by currency, and current value. Your old ledger imports once, with anything unrecognised reported rather than dropped.
- **About the data.** Coverage counts, exclusions with reasons, freshness, and every assumption behind the numbers.

## Quick start

You need Node.js 22 or newer and Python 3.12 or newer.

```bash
npm ci
python3 -m venv .venv
.venv/bin/pip install -e ".[dev,market-data]"
```

Run the site locally against the bundled fixture dataset (10 securities, no network needed):

```bash
node tools/serve.mjs --root frontend --data tests/fixtures/dataset --port 4173 --base /sg-investing-v1/
```

Then open <http://127.0.0.1:4173/sg-investing-v1/>. The `/sg-investing-v1/` base path matches production.

## Build the real site

The real dataset lives on the separate `data` branch. Always build from the current `origin/data` tip in a detached worktree. A stale local `data` branch silently builds an older snapshot, so never build from the local branch name.

```bash
git fetch origin +refs/heads/data:refs/remotes/origin/data
git worktree add --detach ../sg-invest-data origin/data
.venv/bin/python -m sg_investing build-site --data ../sg-invest-data --out site
npm run check-data -- site/data
node tools/serve.mjs --root site --data site/data --base /sg-investing-v1/ --port 4173
```

The published set holds well over a thousand securities. Open the About view on the live site for the exact current count and the prices-through date.

## Checks

Run these from the repository root. Every command exits non-zero on failure.

```bash
npm run lint
npm test
.venv/bin/python -m pytest -q
.venv/bin/ruff check .
.venv/bin/ruff format --check .
npm run check-data -- tests/fixtures/dataset
npx playwright install chromium   # once per machine
npm run e2e
```

## How the numbers work

The short version. The full contract is [`docs/architecture.md`](docs/architecture.md).

- Prices are unadjusted daily closes on the home exchange. Purchases resolve to the next trading day; valuations resolve to the previous one. Splits are modelled as separate events, so later splits never rewrite history.
- Dividends credit on the ex-date in this model. No pay-date field is stored, and nothing claims pay-date timing.
- Currency conversion is explicit. Rates are SGD per one unit of foreign currency, so US$100 at 1.34 means S$134.
- Tax is deliberately simple. US listings carry 30% dividend withholding for a Singapore investor. SG and GB listings carry 0% in this model. No other tax enters any result.
- Accumulating funds pay no investor cash dividend. That label is inferred from an absence of dividends in stored history, and surfaces say so.
- Portfolio trades subtract the fee you enter. The simulator and Compare add no fee, so their results assume zero costs.

## Data freshness

A scheduled workflow refreshes the dataset on weekday evenings Singapore time, runs the full data gate, and publishes only if every check passes. Securities that fail a data check leave the published set with a recorded reason you can read in the About view. The freshness date on the site header is the last price date in the published data. Operating procedures live in [`docs/data-updates.md`](docs/data-updates.md) and [`docs/deployment.md`](docs/deployment.md).

## Limitations

Read these before trusting a number. The governing text is architecture section 6.

- The universe is curated by design: roughly 1,289 configured symbols across US, SG, and GB listings. Russell 2000 constituent stocks are not included; the IWM ETF is.
- Simulator and Compare results assume zero transaction costs. Real returns after brokerage and currency conversion will be a little lower.
- Offline use relies on a warm browser cache. There is no service worker, and a cold first visit needs the network.
- Portfolio figures depend on the funding mode. Adding your first cash deposit reclassifies earlier buys from money-in to internal transfers, so invested and return figures change by design. The result screens warn when that happens.
- Portfolio return uses weighted-average cost. It is a reporting convention, not tax-lot accounting.

## Project layout

- `frontend/engine/` — the only production calculation engine. Decimal-safe, tested against an independent Python oracle.
- `frontend/app/` — the interface. It renders engine results and contains no financial rules.
- `src/sg_investing/` — the Python pipeline. It fetches and validates data and builds the serving layout. It never calculates user returns.
- `tests/oracle/` — the second engine implementation, used only by tests so the two must agree.
- `tools/` — the local server, the data checker, and test harnesses.
- `config/universe.csv` — the symbols the pipeline publishes from.
- `docs/` — the architecture contract, deployment and data runbooks, and release notes.

## Documentation

- Architecture and methodology: [`docs/architecture.md`](docs/architecture.md)
- Deployment: [`docs/deployment.md`](docs/deployment.md)
- Data updates: [`docs/data-updates.md`](docs/data-updates.md)
- Release notes: [`docs/release-notes.md`](docs/release-notes.md)
- Agent instructions and repo conventions: [`AGENTS.md`](AGENTS.md)

Historical analysis only. Not financial advice, and nothing here places a trade.
