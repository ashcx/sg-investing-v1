# Architecture

SG / Invest answers one question for Singapore investors: *what would my
money be worth today, in SGD, after prices, dividends, US withholding tax and
currency moves?* Hosting is GitHub Pages only, so there is no server. Three
parts cooperate:

1. **Data pipeline** (`src/sg_investing/`, Python). A scheduled GitHub
   Actions job fetches from Yahoo Finance, converts the data to the canonical
   form below, validates it, and commits it to the `data` branch. It never
   calculates returns.
2. **Calculation engine** (`frontend/engine/`, JavaScript). It is the only
   production implementation of the financial rules. The browser runs it,
   and so do the data checks in CI.
3. **Interface** (`frontend/app/`, JavaScript). It loads data files, calls
   the engine, and renders results. It contains no financial rules.

A Python **oracle** (`tests/oracle/`) implements the engine rules a second
time, independently, from this document. Only tests import it. Differential
tests run both on the same scenarios and require identical results.

## 1. Data

### 1.1 Canonical facts

The dataset stores observed facts. It never stores derived values.

- **Close prices are unadjusted.** Each close is the price a trade actually
  printed on that day, in the security's native currency. The provider
  returns split-adjusted closes, and the pipeline reverses that adjustment
  using the split list. A later split therefore never rewrites stored
  history, so updates only append.
- **Dividends are cash per share actually held on the ex-date**, in native
  currency. They are unadjusted the same way.
- **Splits** carry `ratio` = new shares per old share. A 10-for-1 split is
  `10`, and a 1-for-10 reverse split is `0.1`.
- **FX** is SGD per 1 unit of the currency on that date. SGD has no file and
  its rate is exactly 1.

All decimals are plain strings with no exponent, for example `123.4567`.
Prices and dividends keep up to 6 decimal places and at most 7 significant
digits, which is all the precision Yahoo stores. FX rates keep up to 6
decimal places. Split ratios keep up to 10, so a 1-for-3 reverse split is
`0.3333333333`.

An event dated on a day the security did not trade (an illiquid SGX trust
going ex-dividend on a day with no trades) is stored on the next trading
day, and events that land on the same day are combined. The engine only
pays dividends and applies splits on trading days, so this loses nothing.

### 1.2 Storage layout (`data` branch root)

```
universe.json                 Security[] (published securities only)
status.json                   Status
fx/<CCY>/<YYYY>.csv           date,rate
prices/<SYMBOL>/<YYYY>.csv    date,close
events/<SYMBOL>.csv           date,type,value
```

Per-year price and FX files keep each update small. Only the current year's
file changes on a normal day.

### 1.3 Serving layout (`/data/` on the site)

The deploy job concatenates each series into one file per security, so the
browser fetches at most two files per security plus one per currency:

```
data/universe.json
data/status.json
data/fx/<CCY>.csv             date,rate (all years)
data/prices/<SYMBOL>.csv      date,close (all years)
data/events/<SYMBOL>.csv      date,type,value
```

All CSV files have a header row, use `\n` line endings, and list rows in
ascending date order with no duplicate dates. In `events`, rows on the same
date list splits before dividends. `type` is `split` or `dividend`.

`<SYMBOL>` is the Yahoo symbol, which matches `^[A-Z0-9][A-Z0-9.\-]*$`. For
example `QQQ`, `BRK-B`, `D05.SI` and `CSPX.L`.

### 1.4 `Security` (an entry of `universe.json`)

```json
{
  "symbol": "CSPX.L",
  "name": "iShares Core S&P 500 UCITS ETF USD (Acc)",
  "type": "etf",
  "currency": "USD",
  "exchange": "LSE",
  "country": "GB",
  "groups": ["ucits_etf"],
  "withholding": "0",
  "distribution": "accumulating",
  "first_date": "2010-05-19",
  "last_date": "2026-12-04",
  "check": { "from": "2010-05-19", "to": "2026-12-04", "provider_total_return": "4.8123" }
}
```

- `type` is one of `stock`, `etf`, `reit` or `fund`. It follows Yahoo's quote
  type (`EQUITY` is `stock`, `ETF` is `etf`, `MUTUALFUND` is `fund`), with two
  refinements. A symbol whose `groups` contain `us_etf`, `ucits_etf` or
  `sgx_etf` is an `etf` even when Yahoo calls it an equity (exchange-traded
  commodities such as SGLN.L). An SGX `EQUITY` whose name contains the word
  REIT or Trust is a `reit`. Any other quote type is excluded.
- `country` is the listing country: `US`, `SG` or `GB`. Symbols with no suffix
  are `US`, `.SI` is `SG` and `.L` is `GB`. Any other suffix (for example
  `.SW`) is not supported and the symbol is excluded.
- `exchange` is `SGX` for `.SI`, `LSE` for `.L`, and Yahoo's exchange name
  (`NasdaqGS`, `NYSE`, ...) for US listings.
- `withholding` is the dividend withholding rate for a Singapore individual:
  `0.30` for US listings and `0` for SGX and LSE (Irish UCITS) listings.
- `distribution` is `accumulating` if the security never paid a dividend in
  its stored history, otherwise `distributing`.
- `check` records the provider's own dividend-and-split-adjusted total return
  over `[from, to]`, as `adjclose(to) / adjclose(from) - 1`. The data check
  compares the engine against it (section 4). In the trimmed test fixtures
  (`fixture` command) `check` is `null`, because the provider return for the
  shorter window cannot be recomputed offline. The data check skips a null
  `check`.

### 1.5 `Status`

```json
{
  "schema": 1,
  "generated_at": "2026-12-05T22:41:09Z",
  "last_price_date": "2026-12-04",
  "securities": 1270,
  "currencies": { "USD": { "first_date": "2000-01-03", "last_date": "2026-12-04" } },
  "excluded": [ { "symbol": "XYZ.SI", "reason": "fewer than 20 trading days" } ]
}
```

`generated_at` is the time of the last run that changed any file. A run that
changes nothing leaves every file, `status.json` included, byte-identical.
`last_price_date` is the newest `last_date` of any published security.

## 2. Engine

### 2.1 Input

```js
Market = {
  securities: Map<symbol, { security: Security,
                            prices: { dates: string[], closes: string[] },
                            events: { date: string, type: 'split'|'dividend', value: string }[] }>,
  fx: Map<currency, { dates: string[], rates: string[] }>
}
```

`frontend/engine/csv.js` parses the serving files into these shapes. The
browser loader and the Node test harnesses both use it.

### 2.2 Ledger

All calculations replay a ledger of trades against the market:

```js
Trade = { date, symbol, side: 'buy'|'sell',
          amountSgd?,      // buy only: spend this much SGD at that day's close
          shares?, price?, // explicit trade: shares at price (native currency)
          fees? }          // native currency, default "0"
```

A buy gives either `amountSgd`, or `shares` (with optional `price`, which
defaults to that day's close). A sell gives `shares` (with optional `price`).
A one-time investment is a ledger with one buy. Regular investing is a
ledger with one buy per period. A portfolio is the user's own ledger.

### 2.3 Rules

1. **Trading days.** A security's trading days are its price dates. A trade
   dated `d` executes on the first trading day on or after `d`. A trade that
   resolves past the valuation date is dropped and produces note
   `trade_after_end`.
2. **FX.** The rate for date `d` is the latest FX row on or before `d`. If
   there is no row on or before `d`, the result fails with `no_fx_data`. If
   the row is more than 7 calendar days older than `d`, the result carries
   note `fx_stale`.
3. **Daily order.** For each trading day: (a) apply splits, multiplying
   shares held; (b) pay dividends on shares held before today's trades;
   (c) execute today's trades.
4. **Dividends.** gross = shares × value. tax = gross × withholding when
   `applyWithholding` is true, else 0. net = gross − tax. With
   `reinvestDividends`, buy net / close(d) shares. Otherwise add net to
   native cash. Each dividend also records gross, tax and net in SGD at
   FX(d).
5. **Buys.** With `amountSgd`, the native amount is amountSgd / FX(d), and
   shares = native / close(d). Fees are 0. With `shares`, native cost is
   shares × price + fees. The SGD cost is native cost × FX(d). Cost basis
   and the invested total grow by that SGD cost.
6. **Sells.** Selling more shares than held fails with `insufficient_shares`.
   Native proceeds are shares × price − fees and go to native cash. The SGD
   cost basis falls by average SGD cost per share × shares sold. Realised
   gain = proceeds × FX(d) − cost removed.
7. **Valuation.** On each trading day from the first trade to the valuation
   date: value = (shares × close + cash) × FX(d). The valuation date is the
   last trading day on or before the requested end. If the requested end
   falls after it, the result carries note `end_adjusted`.
8. **Multiple securities.** Each security keeps its own calendar. The
   combined series uses the union of trading days, carrying each security's
   last close forward.
9. **Arithmetic.** Decimal throughout, 28 significant digits, half-even.
   Only XIRR uses binary floating point.

### 2.4 Output

```js
Result = { ok: true,
  start, end,                         // first trade date and valuation date
  investedSgd, valueSgd, gainSgd,     // invested = total SGD paid in by buys
  totalReturn,                        // valueSgd / investedSgd - 1 (null if invested is 0)
  annualReturn,                       // XIRR of SGD flows (null when undefined)
  maxDrawdown,                        // largest peak-to-trough fall of value/invested, as a negative fraction
  dividends: { grossSgd, taxSgd, netSgd },
  realisedGainSgd,
  cashSgd,
  holdings: [{ symbol, shares, close, valueSgd, costSgd, gainSgd }],
  series: [{ date, valueSgd, investedSgd }],
  notes: [{ code, symbol?, date?, message }] }

Failure = { ok: false, code, message, symbol?, date? }
```

Monetary outputs are decimal strings rounded half-even to 2 decimal places.
Shares keep 6 decimals. Ratios keep 6 decimals. XIRR solves
Σ flow / (1 + r)^(days/365) = 0 with buys negative, sells positive and the
final value positive, and returns `null` when it does not converge in
[−0.9999, 100].

Failure codes are `unknown_symbol`, `no_price_data`, `no_fx_data`,
`insufficient_shares` and `invalid_input`. Note codes are `end_adjusted`,
`start_adjusted`, `fx_stale` and `trade_after_end`. The interface maps codes
to plain-language text and never shows raw engine messages as errors.

### 2.5 Plans (`frontend/engine/plan.js`)

```js
Plan = { symbol, start, end, initialSgd, recurring?: { amountSgd, every: 'month'|'quarter'|'year' } }
```

A plan expands to buys: `initialSgd` (when > 0) on `start`, plus
`recurring.amountSgd` on the first calendar day of each period after `start`.
Each buy then resolves to a trading day by rule 1. If `start` precedes the
first price, the plan moves to the first date that has both a price and an FX
rate, and adds note `start_adjusted`. If no such date exists on or before
`end`, the plan fails with `no_price_data` or `no_fx_data`.

## 3. Updates

The update job runs every weekday after the US close:

1. Fetch the last 30 days of prices and actions for every universe symbol in
   batched requests, plus every FX pair. A symbol whose last stored row is
   older than 23 days starts its window 7 days before that row, so the window
   always overlaps stored rows. A row is only taken once its day is settled
   (22:00 UTC the same day, after the US close), so a half-finished bar is
   never stored. Yahoo quotes some LSE listings in pence (`GBp`). The quote
   unit is only visible in per-symbol metadata, so the job fetches metadata
   for every symbol whose stored currency is `GBP` and divides prices and
   dividends by 100.
2. Convert to canonical form using stored splits plus any new split.
3. Compare the overlap with stored rows. A mismatch above 0.5% in a close, a
   dividend or a split ratio means the provider restated history, and that
   symbol's full history is fetched again. This is rare. A new split in the
   window is reconciled the same way: the window is unadjusted with the old
   and new splits, and when it then matches stored rows the split is simply
   appended. When it does not match, or there is no overlap to compare, the
   full history is fetched. A failed fetch for a published symbol keeps its
   stored data. Staleness removes it if the provider stays silent.
   Symbols that are in the universe file but not published (new, or excluded
   earlier) are fetched in full on every run, so an exclusion heals itself.
   `check` is extended by chaining the stored return with the provider
   `adjclose` ratio over the window, which later events cannot change.
4. Append new rows, validate, run the data checks, and commit to `data`.
5. Build the site from `main` plus `data` and deploy it to Pages.

A normal day changes a few kilobytes per security. No large files move, and
nothing uses Git LFS or a second host.

## 4. Data checks (CI gates)

For every published security:

- Dates strictly ascending; closes positive; no gap above 30 calendar days
  inside the history, except for documented trading halts (there are none
  yet, so a security with such a gap is excluded).
- A split on a date must show in the prices: the move across the split date,
  multiplied by the split ratio, stays within a factor of 1.7. Otherwise the
  split is spurious or part of a spin-off the engine cannot model, and the
  security is excluded.
- A close at least 3 times (or at most a third of) the previous close that
  the next close undoes to within 15% is a bad tick. The pipeline drops that
  one row. A security with more than 3 such rows is excluded. This rule
  skips closes below 0.10 in native currency, where one tick can double the
  price. An ordinary one-day move above 40% with no split (a profit warning,
  a takeover bid) is real and is not an error. Applied to the 2000 to 2026
  Yahoo history, a blanket 40% rule would exclude 460 of 1250 securities,
  among them AAPL (down 52% on 2000-09-29) and AIG (2008).
- **Total-return check.** The engine replays one buy on `check.from`, with
  dividends reinvested and no withholding, to `check.to`. The resulting
  return must match `check.provider_total_return` within 2% of
  (1 + return). This proves the prices, splits, dividends and unadjustment
  together.
- `last_date` within 5 weekdays of `status.last_price_date` for active
  securities.
- At least 20 trading days of history, and an FX series for its currency.

A security that fails a check leaves `universe.json` and is listed in
`status.excluded`, so the interface never offers broken data.
