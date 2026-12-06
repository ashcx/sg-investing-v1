# SG / Invest: first-principles review (6 Dec 2026)

## Verdict

SG / Invest is a careful **historical what-if calculator** for Singapore
investors. It is not yet a **personal finance or investment assistant**.

- The calculation craft is high: decimal math, explicit date rules, FX
  conversion, withholding tax, provenance, and a large test suite.
- The data underneath it was wrong in ways the tests could not see. The
  Python reference engine reported **SOXX 2024 at +261%** (true ≈ +20%).
- The "personal" side, meaning *my* holdings, *my* returns and *my* next
  step, is thin. A user who entered only their purchases was told their
  S$6,967 holding was a **S$1,382 portfolio**.

This pass fixed four defects (listed at the end). The larger gaps need a
redesign of the data layer and the portfolio, described below.

## 1. First principles

A personal investment assistant has five jobs. Each is scored against what
the app does today.

| # | The job | What it requires | Today |
|---|---|---|---|
| 1 | **Tell me what I own and what it's worth** | Easy entry or import of trades, current prices, SGD value, cash | ⚠️ Manual row-by-row ledger. No broker import, no fees field, no price autofill. Values are only as fresh as the data (31 Aug 2026). |
| 2 | **Tell me how I'm doing** | My return (XIRR/TWR) in SGD, after FX, tax and costs, against a benchmark | ❌ The portfolio has no return figure, no SGD P/L, no benchmark and no allocation. Profit and loss are shown in native currency only. |
| 3 | **Help me decide** | What-if replays: lump sum vs DCA, compare products (for example US vs Irish ETFs) | ✅ This is the app's strength: simulator, DCA with XIRR, and comparisons of 2–6 securities over the same dates. |
| 4 | **Be right and current** | Correct prices, splits, dividends, FX and tax; a freshness SLA | ❌ Prices were silently double-adjusted (fixed). Split data is almost entirely missing. Data is 3 months stale and refreshes only monthly by hand. |
| 5 | **Be low-friction** | Fast load, few inputs, clear signal | ⚠️ ~18 MB manifest on first load. A 10-year replay showed 81 near-identical warnings (fixed). Defaults point past the data cutoff. |

**Comparison:** the product is strongest on job 3 and weakest on jobs 2 and
4. The roadmap (16 sprints, ~54k words of plans) invested mostly in
calculation parity and request/result-state plumbing. Little of that work
went to data correctness or the portfolio, which matter most to a personal
user.

## 2. What works (tested in Chrome against local packs)

- **Simulator, one-time:** QQQ 2024: S$10,000 → S$13,157 (+31.6% SGD).
  Results match the Python engine to the cent.
- **Regular investing (DCA):** QQQ monthly over 10 years: 121 contributions,
  S$60,500 → S$165,321, XIRR 19.2%. The initial lump-sum option works.
- **Compare:** QQQ and SOXX over identical actual periods, with coverage and
  warnings per security.
- **Static architecture:** no `/api` calls; calculation runs in a Web Worker.
  No horizontal overflow at 375 px.
- **Engineering hygiene:** the Python suite passes (after the fix below).
  27/27 parity fixtures, 68 engine self-tests, 90 worker checks, 1,473
  property cases, and pack integrations all pass.

## 3. What was broken: found and fixed in this pass

| Defect | Evidence | Fix |
|---|---|---|
| **Splits double-counted (P0, correctness).** Yahoo `auto_adjust=False` closes and dividends are *already split-adjusted*. The engine multiplied shares by the stored split ratio again. | Python engine: SOXX 2024 **+261%**, SMH 2023 **+242%**, QQQ 2000 **+28%** (true: +20%, +71%, −36%). The browser was correct only by accident: the pack loader drops `security_id` from split rows, so the engine filtered every split out. | Declared `CANONICAL_PRICE_BASIS = "split_adjusted"` (`src/sg_investing/data/storage.py`). The Python engine, the adapter and the browser loader now deliberately pass no split events. A regression test proves the old code fails (40.8 vs 20.4 shares). |
| **Portfolio headline subtracted unfunded purchases (P0, UX).** Recording BUYs without CASH_DEPOSITs leaves negative cash, and the headline included it. | 10 QQQ worth S$6,967 was headlined **S$1,382**. | Both engines now return `holdings_market_value_sgd` and `cash_value_sgd`. The UI headlines holdings value and explains the deposit gap. |
| **Warning flood (P1, trust).** All 99,915 stored dividends have no pay date and type `unknown`, so each dividend raised 2 warnings. | QQQ over 10 years: **81 warnings**. Every result showed "Review warnings", so real problems were invisible. | Warnings that differ only by date collapse to one line in every view (81 → 3). Exports keep the full list. |
| **Missing Singapore tax rule.** All 712 SGX securities warned "no rule for SG; assumed 0%". | DBS 2024: 12 warnings. | Added the `SG_DIVIDEND_ONE_TIER` 0% rule (from 2008) and a test that keeps the browser copy of the tax rules in sync with `config/tax_rules.yaml`. |
| **Red test suite.** The monthly-schedule commit (`[skip ci]`) did not update its test. | 1 failing test. | Test updated to match the deliberate monthly cron. |

## 4. What still does not work (not fixable without new data or a redesign)

1. **Split history is ~0% complete.** Only 5 corporate actions exist across
   3,170 securities and 26 years. NVDA 10:1, AAPL 4:1, AMZN/GOOGL 20:1 and
   others are missing. Simulator returns are still right, because prices are
   adjusted. **Portfolio values are wrong for anyone who bought before a
   split.** For example, 10 NVDA bought in 2023 at about $480 are valued at
   the post-split price, about 10× too low.
2. **Stale data.** Prices end 31 Aug 2026. The incremental job now runs
   monthly, does not auto-commit, and needs an operator. The header says
   "Data through 31 Aug 2026", but the default end date is today.
3. **No costs.** Brokerage, FX spread (often 0.3–1% for SG retail) and
   platform fees are excluded, so every result is optimistic.
4. **FX coverage.** USD is continuous from 2000. HKD and JPY stop in 2003.
   EUR, GBP and CNY are absent. Non-USD foreign securities cannot be
   analysed.
5. **Dividend metadata.** No pay dates, record dates or types. Every
   dividend is reinvested at ex-date + 30 days, an approximation that is
   applied silently and is now summarised.
6. **Irish UCITS ETFs** (CSPX, VWRA, the main reason SG investors use such a
   tool) have no `income_source_country`. The US-vs-Ireland withholding
   advantage is visible only implicitly, through NAV, and is never explained.
7. **The Python engine catalog is a stub.** `SGInvestingEngine` reads
   `config/universe.yaml`, so `analyze("NVDA")` raises "found 0". The
   "authoritative" Python API cannot analyse most of the catalog.
8. **Methodology label is false.** Results still say
   `raw_unadjusted_close_to_close_not_split_adjusted`. Changing the label
   alters the parity contract, so it was left for the redesign.

## 5. Design and code issues

- **Two engines, one product.** Every calculation exists in Python *and* JS
  (~1,500 lines each side) and is kept in sync by fixtures. Parity fixtures
  use synthetic or curated data, so the engines diverged on real data by
  260% while all 27 parity checks passed. The deployed product runs only the
  JS engine.
- **`frontend/app.js` is 1,941 lines** organised by sprint history rather
  than domain. It has 38 `s4…`/`s5…`/`s6…` prefixed functions and 26 lines
  over 300 characters. State, rendering, data loading and validation are
  interleaved.
- **Data shipping.** 55,575 JSON packs (1.9 GB) plus an ~18 MB manifest that
  a first visit downloads before it can work.
- **Hard-coded duplicates.** The browser keeps its own copy of the tax rules
  (now guarded by a test). Python `analysis.py` and `dca.py` duplicate the
  dividend/split event loop, with small differences: DCA has no FX
  staleness warnings and no country in its tax warning.
- **Process overhead.** ~54k words of sprint plans, gates and orchestration
  docs for ~16k lines of code. The README still documents unadjusted prices,
  and nothing in the process checked data truth.

## 6. Recommended redesign (in order)

1. **Make data truth a build gate.** Keep one declared price basis. Fetch
   the full split history from the provider; it is needed for portfolio
   quantities. Add pack-build invariants:
   `|total return − price return| ≤ cumulative yield + ε`, and no
   unexplained jumps above 40% in a day. Either would have caught the
   SOXX bug. Run parity on **real packs**, not only synthetic fixtures.
2. **One engine.** Make the JS engine the single calculation engine. Python
   becomes the data pipeline plus golden-value generator. Alternatively,
   keep both and add real-data parity to CI. The current setup doubles the
   cost of every methodology change.
3. **Rebuild the portfolio as the centre of the product.**
   - Broker CSV import (IBKR, Tiger, moomoo, Syfe, POEMS).
   - Price autofill from the trade date, and a fees field.
   - Split-aware quantities.
   - SGD cost basis using trade-date FX.
   - Portfolio XIRR and TWR, plus an allocation view.
   - Benchmark overlay (for example, "vs. VWRA").
   - Dividends-received timeline.
4. **Costs.** Add broker presets (commission, FX spread, custody) as a
   scenario layer. The extension point already exists in `AnalysisScenario`.
5. **Freshness SLA.** Move canonical data off Git LFS, the stated reason for
   the monthly schedule, into the R2 bucket that already exists. Then
   auto-publish daily with validation gates. Default the end date to the
   data cutoff.
6. **Frontend restructure.** Split `app.js` into `simulator/`, `compare/`,
   `portfolio/`, `data/` and `ui/` modules with one state store. Replace the
   18 MB manifest with a small search index plus per-security manifests.
7. **Warnings as two classes.** *Assumptions* (estimated pay date, unknown
   dividend type) are shown once as methodology. *Problems* (stale FX,
   missing data, excluded dividends) drive the quality badge.
8. **Cut process to fit the team.** Replace the sprint and gate apparatus
   with BACKLOG.md and ADRs. Retire the 2,260-line product design document,
   as BACKLOG.md already proposes.

## 7. Changes in this pass

Files changed: 22 (+118 / −45). Nothing is committed.

- `src/sg_investing/data/storage.py`: `CANONICAL_PRICE_BASIS` and why.
- `src/sg_investing/engine.py`, `scripts/frontend_server.py` and
  `frontend/engine/pack-loader.js`: stop applying split events to
  split-adjusted prices.
- `src/sg_investing/calculations/portfolio.py` and
  `frontend/engine/portfolio.js`: new `holdings_market_value_sgd` and
  `cash_value_sgd` fields. Parity fixtures regenerated; only these fields
  changed.
- `frontend/app.js`: portfolio headline and explanation; warnings summarised
  in every view through the new `frontend/warning-summary.js`.
- `config/tax_rules.yaml` and `pack-loader.js`: SG one-tier 0% rule.
- Tests:
  - split regression in `tests/test_engine_integration.py`;
  - buy-only ledger test in `tests/test_portfolio_completeness.py`;
  - config/browser tax-rule sync in `tests/test_tax_rule_snapshot.py`;
  - schedule test updated in `tests/test_incremental_update.py`;
  - US-rule check made count-independent in
    `frontend/engine/dca-packs-integration.mjs`.

**Verification:**

- Full Python suite (`-m "not smoke"`) passes.
- JS checks: selftest 68/68, parity 27/27, property 1,473 cases, worker
  90/90, compare UI, DCA packs 29/29, portfolio packs 14/14, static-site
  check.
- The Chrome walkthrough was re-run against local packs. The Python engine
  now matches the browser on SOXX (+20.33%), SMH (+70.90%) and QQQ 2000
  (−35.75%).
- Not verified: the deployed Pages/R2 site, the Mac-only
  `tests/browser/sprint-*.cjs` scripts, and assistive technology.

This supersedes the earlier `docs/sg-investing-v1-review-2026-12-06.md`,
which compared an old local checkout with `origin/main`.
