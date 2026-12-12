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
  "isin": "IE00B5BMR087",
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

- `isin` is the security's ISIN, or `null` when the provider supplied no
  reliable one. The pipeline records a value only from the provider metadata
  field, and only when it has ISIN shape and a valid check digit; a missing or
  invalid value stays `null`, never an invented code. The serving-layout
  change is additive: files written before this field existed (no `isin`
  key) still parse, with `isin` read as `null`, and a present value with bad
  shape or check digit is invalid data. Search offers ISIN matching only for
  securities carrying a value; symbol and name search work for every
  security, and the interface says plainly where no ISIN is on file.
- `type` is one of `stock`, `etf`, `reit` or `fund`. It follows Yahoo's quote
  type (`EQUITY` is `stock`, `ETF` is `etf`, `MUTUALFUND` is `fund`), with two
  refinements. A symbol whose `groups` contain `us_etf`, `ucits_etf` or
  `sgx_etf` is an `etf` even when Yahoo calls it an equity (exchange-traded
  commodities such as SGLN.L). An SGX `EQUITY` whose name contains the word
  REIT or Trust is a `reit`. Any other quote type is excluded.
- `country` is the listing country: `US`, `SG` or `GB`. Symbols with no suffix
  are `US`, `.SI` is `SG` and `.L` is `GB`. Any other suffix (for example
  `.SW`) is not supported and the symbol is excluded. Currency is a
  separate field and does not decide the listing country. `8U7U.SI` is an
  SG listing that trades in EUR, and it is published with country `SG`.
  Russell 2000 membership does not decide publication either. Constituent
  stocks of that index are not in the curated universe. `IWM`, an ETF
  that tracks the index, is in the universe and is published as a US
  listing. The one `.SW` symbol in `config/universe.csv` is excluded at
  publish with the reason `listing country not supported (.SW)`.
- `exchange` is `SGX` for `.SI`, `LSE` for `.L`, and Yahoo's exchange name
  (`NasdaqGS`, `NYSE`, ...) for US listings.
- `withholding` is the dividend withholding rate for a Singapore individual:
  `0.30` for US listings and `0` for SGX and LSE listings in the simple model.
  Surfaces show the rate with its basis from this field and the listing country
  (for example "30% dividend withholding in this simple model, as for a
  Singapore investor in a US listing"). Listing country is not income source
  country: no source-country field is stored, so LSE surfaces state that the
  country the dividend income comes from is unknown and make no
  US-versus-Ireland withholding advantage claim (Sprint 20 probe).
- `distribution` is `accumulating` if the security never paid a dividend in
  its stored history, otherwise `distributing`. Surfaces label the
  accumulating value as inferred (no dividends were paid in the stored
  history), because absence in stored history is not documented payout
  policy. Dividends are credited on the ex-date in this model and no
  pay-date field is stored, so surfaces make no pay-date timing claim.
- `check` records the provider's own dividend-and-split-adjusted total return
  over `[from, to]`, as `adjclose(to) / adjclose(from) - 1`. `[from, to]` is
  the part of the published window the provider's adjclose series actually
  covers: when the provider's adjclose starts or ends inside the published
  window, the check covers exactly that intersection (section 4). The data
  check compares the engine against it (section 4). In the trimmed test
  fixtures (`fixture` command) `check` is `null`, because the provider return
  for the shorter window cannot be recomputed offline. The data check skips a
  null `check`.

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
`parseMarket({ universe, prices, events, fx })` takes the parsed
`universe.json` array and maps from symbol or currency to file text. A
security joins the market only when its price text is supplied. A missing
events text means no events. The parsers enforce section 1.3 (header,
strictly ascending dates, positive values, splits before dividends on a
date) and return `{ ok: false, code: 'invalid_data' }` on malformed files.

### 2.2 Ledger

All calculations replay a ledger of trades against the market:

```js
Trade = { date, type, side?, symbol?, currency?,
          amountSgd?,      // buy only: spend this much SGD at that day's close
          shares?, price?, // explicit trade: shares at price (native currency)
          cashAmount?,     // total native cash: dividend received, cash movement
                            // magnitude, or gross buy/sell total in place of price
          fees? }          // native currency, default "0"
```

`type` is canonical (`buy`, `sell`, `dividend`, `cash_deposit`,
`cash_withdrawal`). `side` is the buy/sell alias kept for ledgers written
before Sprint 17: `type` wins when both are given, and giving both with
different values is `invalid_input`. Buy, sell and dividend rows carry a
`symbol`; cash rows carry none. A buy gives `amountSgd`, or `shares` with
an optional `price` (defaulting to that day's close), or `shares` with a
gross native `cashAmount` in place of `price` (the migrated-legacy form,
used only where cash ÷ quantity does not terminate as a price). A sell
gives `shares` with an optional `price`, or `shares` with a gross native
`cashAmount`. A dividend gives `cashAmount`: the total received, never
per-share. A cash deposit or withdrawal gives `cashAmount` and `currency`
and carries no symbol. A one-time investment is a ledger with one buy.
Regular investing is a ledger with one buy per period. A portfolio is the
user's own ledger.

`replay(market, trades, options)` takes `options = { end, reinvestDividends
= true, applyWithholding = true }`, where `end` is the requested valuation
date and is required.

**Legacy ledger migration.** The old site stored its ledger in IndexedDB
(`sg-invest-cache`, store `ledger`, key `current`) with UUID
`security_id` values. The redesign reads that store without writing to
it. `frontend/app/legacy-catalog.json` maps each legacy UUID to a ticker.
The map was generated by `tools/generate-legacy-map.mjs` from the legacy
catalog at `frontend/data/catalog.json` on commit
`70fee98088185086884d3bf9789b88ed5943afa0` (3,257 catalog rows, 3,170
unique security ids, 87 duplicate rows that agree on the ticker, and 2
excluded ids left unmapped). Provenance and counts live in the JSON
`source` object. A row resolves only when its mapped ticker is in the
redesign catalog. Unknown UUIDs and unmapped tickers are skipped with a
reason. On the first portfolio visit with a populated old ledger, the
view offers the import once. Accepting imports through the same mapper.
Declining or importing marks the offer handled in localStorage
(`sg-invest.legacy-migration-prompt.v1`) and never changes the old store.
The manual Import old ledger button stays available afterwards.

**Validation.** Input decimals are strings of digits with an optional
fraction (`^\d+(\.\d+)?$`): no sign, no exponent. Dates are real calendar
dates written `YYYY-MM-DD`. A trade's `amountSgd`, `shares`, `price`,
`fees`, `cashAmount` or `currency` set to `null` counts as not given. Checks run in this order and the
first failure wins:

1. `options` must be an object or absent. `reinvestDividends` and
   `applyWithholding` must be booleans when present. `end` must be a date.
2. `trades` must be a non-empty array.
3. Each trade, in ledger order: it is an object; `date` is a date; the
   resolved type (`type`, or `side` when `type` is absent) is one of the
   five types; then its symbol and amounts, which depend on type. Buy,
   sell and dividend carry a `symbol` string; cash rows carry none. A sell
   must not give `amountSgd`. A buy with `amountSgd` must not also give
   `shares`, `price`, `fees`, `currency` or `cashAmount`, and `amountSgd`
   must be above 0. A buy or sell with `cashAmount` must not give `price`
   or `amountSgd`, `cashAmount` and `shares` must be above 0, and `fees`
   (when given) a decimal. A dividend must not give `amountSgd`, `shares`
   or `price`, needs `cashAmount` above 0 not exceeding it by `fees`, and
   `fees` (when given) a decimal. A cash deposit or withdrawal must not
   give `shares`, `price` or `amountSgd`, needs `cashAmount` above 0 and a
   three-letter `currency`, and takes no nonzero `fees`. Otherwise
   `shares` must be above 0, `price` (when given) above 0 and `fees` (when
   given) a decimal. Any of these fails with `invalid_input`. Then for a
   symbol row: the symbol must be in the market (`unknown_symbol`), a
   stated `currency` must equal the security's currency
   (`invalid_input`), and the symbol must have at least one price
   (`no_price_data`), the market failures carrying `symbol`.

### 2.3 Rules

1. **Trading days.** A security's trading days are its price dates. A trade
   dated `d` executes on the first trading day on or after `d`. A trade that
   resolves past the valuation date, or has no trading day on or after `d`,
   is dropped and produces note `trade_after_end` with the trade's symbol
   and date. If every trade is dropped, the result fails with
   `no_price_data`. Trades that execute on the same day run in order of
   their own date, then ledger order.
2. **FX.** The rate for date `d` is the latest FX row on or before `d`.
   SGD is always exactly 1 and never stale. If there is no row on or before
   `d`, the result fails with `no_fx_data`. If the row is more than 7
   calendar days older than `d`, the result carries note `fx_stale`: one
   per currency, with `currency` and the first date a stale rate was used.
   The engine looks up a rate for each executed row, each dividend paid,
   and each valuation of a started security or cash-pool balance (rule 8).
3. **Daily order.** For each trading day: (a) apply splits, multiplying
   shares held; (b) pay dividends on shares held before today's trades;
   (c) execute today's trades. Events of each security apply in file
   order, securities in symbol order, and only while shares held are above
   0. An event dated on a day that is not one of the security's trading
   days applies on its next trading day; one after the last price never
   applies.
4. **Dividends.** gross = shares × value. tax = gross × withholding when
   `applyWithholding` is true, else 0. net = gross − tax. With
   `reinvestDividends`, buy net / close(d) shares. Otherwise add net to
   native cash. Each dividend also records gross and tax in SGD as
   gross × FX(d) and tax × FX(d). Reinvested dividends add shares but not
   cost basis or invested.
5. **Buys.** With `amountSgd`, the native amount is amountSgd / FX(d), and
   shares = native / close(d). Fees are 0 and the SGD cost is exactly
   `amountSgd`. With `shares`, native cost is shares × price + fees, or a
   gross `cashAmount` + fees where that form is given. The SGD cost is
   native cost × FX(d). Cost basis always grows by that SGD cost. In a
   trade-funded ledger the invested total and XIRR flows grow by the SGD
   cost. In a cash-funded ledger (section 2.4) the buy instead draws its
   native cost from the cash pool and is an internal transfer: it adds
   nothing to invested or to the flows.
6. **Sells.** A trade first needs an FX rate (rule 2). Selling more shares
   than held fails with `insufficient_shares`. Native proceeds are
   shares × price − fees (or a gross `cashAmount` − fees). In a
   trade-funded ledger they go to the position's native cash; in a
   cash-funded ledger they go to the cash pool. Either way they stay in
   the portfolio. The SGD cost basis falls by (cost basis / shares held) ×
   shares sold, or by the whole cost basis when the sale empties the
   position. Realised gain = proceeds × FX(d) − cost removed. Failures
   caused by a trade carry that trade's `symbol` and `date`.
7. **Cash rows and manual dividends.** A cash deposit adds `cashAmount`
   and a cash withdrawal subtracts it from the pool for its `currency`;
   a withdrawal may drive the pool negative, as legacy cash did, and a
   buy may do the same (the pool is never floored). Cash rows convert at
   FX on their stated date, which is also their XIRR flow date; the daily
   series picks the movement up on the next ledger-calendar day. A manual
   dividend row executes on its security's next trading day, converts at
   that day's rate, and credits `cashAmount − fees` to the pool (or the
   position cash in a trade-funded ledger). It never reinvests and carries
   no withholding: its gross enters `dividends.grossSgd` and its fees are
   tracked apart from tax so `netSgd = gross − tax − manual fees`. A
   manual dividend row and a market dividend event for the same payment
   both credit; the engine does not deduplicate them. When a manual
   dividend executes on a day an automatic dividend was actually paid for
   the same security, the result carries note `dividend_double_count`
   with the manual row's symbol and date, and the interface must warn
   about that overlap. Cash rows and manual dividends dated
   after the valuation date are dropped with `trade_after_end` like any row.
8. **Valuation.** On each day of the ledger calendar (rule 9) from the
   first executed row to the valuation date: value = Σ (shares × close +
   cash) × FX(d) over started securities (those with an executed buy or
   manual dividend), summed in symbol order, plus Σ pool balances × FX(d)
   in currency order. The valuation date is the last day of the ledger
   calendar on or before the requested end. If the requested end falls
   after it, the result carries note `end_adjusted` dated on the valuation
   date. A cash-only ledger (no securities) uses its own cash-row dates
   plus the requested end as its calendar and valuation date, with no
   `end_adjusted` note.
9. **Multiple securities.** Each security keeps its own calendar. The
   ledger calendar is the union of the trading days of every security in
   the ledger, and each security's last close carries forward over days it
   did not trade.
10. **Arithmetic.** Decimal throughout, 28 significant digits, half-even.
   Inputs convert to decimals exactly. A decimal input with more than 28
   significant digits is `invalid_input`: entry validation and both
   engines reject it rather than rounding it. Each formula above evaluates left to
   right as written, and running totals accumulate in processing order.
   Only XIRR uses binary floating point.

### 2.4 Output

```js
Result = { ok: true,
  start, end,                         // first executed trade's day and valuation date
  buys,                               // number of executed buy trades (an integer)
  investedSgd, valueSgd, gainSgd,     // invested: buy costs, or net cash deposits in a cash-funded ledger
  totalReturn,                        // valueSgd / investedSgd - 1 (null if invested is 0)
  annualReturn,                       // XIRR of SGD flows, a number (null when undefined)
  maxDrawdown,                        // largest peak-to-trough fall of value/invested, as a negative fraction
  dividends: { grossSgd, taxSgd, netSgd },
  realisedGainSgd,                     // realised gain of sells, in SGD at trade-date FX
  unrealisedGainSgd,                   // Σ holdings' gainSgd: held shares at close minus cost basis
  cashSgd,                             // every portfolio cash balance: per-security cash plus the cash pool
  cashByCurrency,                      // the same cash by currency, sorted, zero currencies shown as "0.00"
  holdings: [{ symbol, shares, close, valueSgd, costSgd, gainSgd }],
  series: [{ date, valueSgd, investedSgd }],
  notes: [{ code, symbol?, currency?, date, message }] }

Failure = { ok: false, code, message, symbol?, currency?, date? }
```

Monetary outputs are decimal strings rounded half-even to 2 decimal places.
Shares keep 6 decimals. Ratios keep 6 decimals. A rounded zero prints
without a sign. `totalReturn` divides the unrounded value by invested. Three
outputs are differences of already rounded outputs, so the displayed
figures add up: `gainSgd` = `valueSgd` − `investedSgd`, a holding's
`gainSgd` = its `valueSgd` − `costSgd`, and `netSgd` = `grossSgd` −
`taxSgd` − manual dividend fees.

`holdings` lists securities with shares above 0, in symbol order. `close`
is the stored close text carried to the valuation date, a holding's
`valueSgd` is shares × close × FX, and `costSgd` its remaining cost basis.
`cashSgd` is Σ cash × FX over started securities plus the cash-pool
balances, converted at valuation-day FX. `cashByCurrency` merges the same
cash by currency in native amounts. `unrealisedGainSgd` is Σ holding
`gainSgd` over the rounded holding figures. `series` has one point per
day of rule 8.

`maxDrawdown` is the minimum over series days of level / peak − 1, where
level = value / invested on that day (unrounded), peak is the highest level
so far, and days with a peak at or below 0 are skipped. It is 0 when the
level never falls.

XIRR solves Σ flow / (1 + r)^(days/365) = 0, where days count from the first
flow. Two funding modes, decided by executed ledger content (the storage array has
no envelope for a flag; cash rows dropped as `trade_after_end` do not count):
a ledger with any executed cash deposit or withdrawal is
cash-funded — deposits are negative flows and withdrawals positive ones on
their stated dates at stated-date FX, buys, sells and dividends are
internal transfers, and `investedSgd` is net deposits. A trade-funded
ledger (buys, sells and dividends only) is exactly the pre-Sprint-17
behaviour: each buy's SGD cost is a negative flow on its execution day,
`sells` and dividends are not flows, and `investedSgd` is the sum of buy
costs. In both modes the final unrounded value is the positive terminal
flow on the valuation date, and `gainSgd = valueSgd − investedSgd`.
Adding the first cash row to a trade-funded ledger therefore
retroactively reclassifies its buys from external to internal and changes
`investedSgd`, `gainSgd`, `totalReturn` and `annualReturn`; interfaces
should surface that switch rather than present the new figures as if only
the new row had changed. `annualReturn` is `null` when the valuation date
is the first execution day or when no root lies in [−0.9999, 100].

Failure codes are `unknown_symbol`, `no_price_data`, `no_fx_data`,
`insufficient_shares` and `invalid_input`, plus `invalid_data` from the
parsers. Note codes are `end_adjusted`, `start_adjusted`, `fx_stale`,
`trade_after_end` and `dividend_double_count`. Notes are listed once per distinct (code, symbol,
currency, date), ordered by date, code, symbol, then currency. The interface
maps codes to plain-language text and never shows raw engine messages as
errors.

### 2.5 Plans (`frontend/engine/plan.js`)

```js
Plan = { symbol, start, end, initialSgd, recurring?: { amountSgd, every: 'month'|'quarter'|'year' } }
```

`simulate(market, plan, options)` values the plan on `plan.end`. Its
`options` carry only `reinvestDividends` and `applyWithholding`, validated
first as in section 2.2. `expandPlan(market, plan)` returns
`{ ok: true, trades, notes }`.

A plan fails with `invalid_input` unless, in this order: it is an object;
`symbol` is a string; `start` and `end` are dates with `start` ≤ `end`;
`initialSgd` is a decimal (0 allowed); `recurring`, when present, is an
object whose `amountSgd` is above 0 and whose `every` is a listed period;
and it invests something (`initialSgd` above 0 or `recurring` present).
Then the symbol must be in the market (`unknown_symbol`).

A plan expands to buys. With `recurring`, it buys `recurring.amountSgd` on
`start` and on the first calendar day of each later period (the calendar
month, the quarter starting January, April, July or October, or the year)
up to `end`, so a monthly plan from January to December makes 12 buys.
`initialSgd` (when > 0) adds to the buy on `start`: that trade's amount is
`initialSgd` + `recurring.amountSgd`. Without `recurring`, the plan is one
buy of `initialSgd` on `start`. `buys` in the result counts executed buy
trades after this merge and after rule 1 drops any.
Each buy then resolves to a trading day by rule 1.
The plan's first eligible date is the first trading day on which an FX
rate exists. If the security has no price on or before `end`, the plan
fails with `no_price_data`; if the first eligible date is missing or after
`end`, it fails with `no_fx_data`; both carry `symbol`. If `start` precedes
the first eligible date, the plan moves its start there before expanding
and adds note `start_adjusted` with the symbol and that date.

### 2.6 Adjusted-close return (`frontend/engine/adjusted.js`)

`adjustedCloseReturn(market, symbol, from, to)` returns the total return the
provider's adjusted close implies over `[from, to]`, computed from the stored
unadjusted closes and events. Only the data checks (section 4) and the
pipeline's reconciliation (section 3) use it; no result shown to a user does.
It exists because replay and the provider reinvest a dividend differently.
Replay buys shares at the ex-date close (rule 4). The provider's adjusted close
credits the dividend as if reinvested at the prior close less the dividend, so
the two returns differ by a small amount that grows with the yield and must
never be compared directly.

The base day is the first trading day on or after `from` and the end day is
the last trading day on or before `to`. For each trading day `d` after the
base day, up to and including the end day (events apply on their trading day
as in rule 3, and events on the base day are ignored):

```
split(d)  = product of the split ratios on d (1 if none)
paid(d)   = sum of the dividends on d, per share after any split (0 if none)
prior(d)  = close(d-1) / split(d)
growth(d) = close(d) / prior(d) / (1 - paid(d) / prior(d))
```

`totalReturn` is the product of every `growth(d)` minus 1, as a decimal
string with 6 decimal places, using the arithmetic of rule 10. The result is
`{ ok: true, totalReturn }` or a failure. `invalid_input` means `symbol` is not
a string, `from` or `to` is not a date, or `from` is after `to`.
`unknown_symbol` and `no_price_data` (fewer than two trading days in the
window) carry `symbol`. `invalid_data` carries `symbol` and `date` when
`paid(d)` is at least `prior(d)`.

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
  price.
- There is no rule on the size of an ordinary one-day move. A move above 40%
  with no split (a profit warning, a takeover bid, AAPL's 52% fall on
  2000-09-29) is real. A blanket 40% rule would have excluded 460 of 1250
  securities, and on the real dataset it produced about 9,900 false failures.
- **Total-return check.** `adjustedCloseReturn` (section 2.6) is computed over
  `[check.from, check.to]` and must match `check.provider_total_return`
  within 0.5% of (1 + return). This proves the prices, splits, dividends and
  unadjustment together, on the provider's own reinvestment convention.
  `check.from` and `check.to` must lie inside `first_date` and `last_date` and
  cover exactly the part of the published window the provider's adjclose
  history spans, so the check proves precisely what it covers. Securities
  whose `check` is null are skipped.
- `last_date` within 5 weekdays of `status.last_price_date` for active
  securities.
- At least 20 trading days of history, and an FX series for its currency.
- `first_date` and `last_date` match the price file, and every non-SGD
  currency in the universe has a parseable FX file.

`npm run check-data -- <serving-data-dir>` runs these checks.

A security that fails a check leaves `universe.json` and is listed in
`status.excluded`, so the interface never offers broken data.

## 5. Interface interaction (hybrid)

The interface recalculates automatically as inputs change. It contains no
financial rules; it forms engine plans in `frontend/app/calc.js` and renders
engine results.

- **Previous-result protection.** The live slot (`frontend/app/live-slot.js`)
  keeps the last successful result node and the inputs label it was calculated
  from. While a recalculation is pending, or after it fails, that node stays
  visible under a `Previous result` label naming its inputs, beside the plain
  error. A successful result replaces it and clears the label. Stale responses
  are discarded by request ticket. Invalid inputs that cannot run yet still
  show the field guidance instead of a result.
- **Dates.** Each bound (`from`, `to`) is one ISO `YYYY-MM-DD` state rendered
  by a month/year picker and an exact-day text input showing `dd/mm/yyyy`
  (en-SG). One Tab stop reaches the bound's month select; ArrowRight moves
  on to the year select and then the exact-day input, which accepts
  `dd/mm/yyyy` and states the resolved exact day ("From 1 Jun 2020",
  "To 31 Jan 2024") beside it. Month selection keeps its per-bound meaning
  (From: day 01; To: month-end, clamped to the latest price date). A typed
  date past the latest price date clamps to it with an announcement and a
  one-click repair action, never a silent revert. The engine plan always
  carries full ISO dates.
- **Focus and announcements (Sprint 26).** Re-renders restore focus to the
  equivalent labelled control (chart stage, data-table toggle, summaries),
  falling back to the slot announcer, never to the document body. Exactly
  one live-region announcement fires per calculation: the slot announcer
  carries the new headline (or the changed field guidance), while the
  Previous-result label and chart readout are visual only. Combobox text
  commits on an exact unique match when focus leaves, otherwise reverts to
  the committed value with a "Pick … from the list" announcement, and an
  uncommitted value carries `aria-invalid="true"`.
- **Result presentation (Sprint 25).** The worth figure is the largest text
  in its result block at every width. The result headline is one `.headline`
  container holding subject, value, and end date in DOM order with space
  separators, even though flex order shows the value first on its own line;
  the live-slot announcer therefore reads subject, then value, then date,
  and a monthly result names any starting lump in the subject. The gain
  line follows at a smaller size. Compare's headline names the amount, how
  it was invested, and the common dates, since it has no single worth
  figure. A previous result retained while inputs are pending or invalid is
  dimmed and inert until a fresh result replaces it. The pre-filled landing
  figures are labelled as an example until the user changes a field. Chart
  height scales with width (about 48%, bounded 110–320px) and its x ticks
  always include both endpoints with at least four non-overlapping labels;
  chart data tables scroll inside their labelled region with a visible
  edge. Compare cells show a short withholding token (`30%*`, `0%*`) with
  one shared footnote sentence per distinct rate under the table. The
  header compacts at phone widths, form columns cap at 420px from 720px
  up, combobox listboxes cap to the remaining viewport, and the loading
  state reserves result-shaped height under `aria-busy`. This sprint
  changes presentation only: no engine maths, data shape, or storage
  change.
- **Kept simple.** Recurring investing is monthly only, Compare holds at most
  four investments, and results are shown only in SGD. Costs are explicit fees
  only: portfolio trades carry the fee the user enters, and the simulator and
  compare pages add none. Tax is the simple model in section 2 (US withholding
  by listing, a reinvestment toggle, no other taxes).

## 6. Methodology and limitations

This section states the assumptions a reader checks first. Each item
summarises a governing rule elsewhere in this document. The governing
section wins on any conflict. This section adds no new rule.

- **Costs are explicit fees only.** A portfolio trade subtracts the fee
  the user enters for that trade (section 2.2). The simulator and
  Compare add no fee at all (section 5). No broker commission, bid-ask
  spread, or FX conversion spread is estimated anywhere. A result with
  zero fees is therefore a frictionless result, not a claim about what a
  broker would charge.
- **Tax uses a simple withholding model.** The stored `withholding`
  rate is 0.30 for US listings and 0 for SGX and LSE listings, for a
  Singapore individual (section 1.4). Dividends credit on the ex-date,
  with no pay-date field stored and no pay-date timing claim (sections
  1.4 and 2.3 rule 4). A security that never paid a dividend in its
  stored history shows as `accumulating`. That label is inferred from
  absence in stored history. It is not a documented payout policy
  (section 1.4). Listing country is not income source country. No
  source-country field is stored, so LSE surfaces state that the income
  source is unknown and make no US-versus-Ireland withholding advantage
  claim (section 1.4). No other tax enters any result.
- **The universe is curated, on purpose.** `config/universe.csv` lists
  1,289 symbols. Published listing countries are US, SG, and GB only
  (section 1.4). Russell 2000 constituent stocks are not in the universe.
  The IWM Russell 2000 ETF is in the universe and is published. The one
  `.SW` symbol in the config is excluded at publish because its listing
  country is not supported. EUR is a currency, not a listing country.
  `8U7U.SI` has an SG listing and EUR currency, and it is published. A
  security that fails a data check in section 4 leaves the published
  set and appears in `status.excluded` with a recorded reason. The
  published count is therefore smaller than the universe count, and the
  difference is auditable in `status.json`.
- **Two funding modes decide what invested means.** A ledger with no
  cash row is trade-funded. Each buy cost is an external flow, and
  `investedSgd` is the sum of buy costs. A ledger with any executed cash
  deposit or withdrawal is cash-funded. Deposits and withdrawals are the
  external flows, buys are internal transfers, and `investedSgd` is net
  deposits (section 2.4). Adding the first cash row therefore
  reclassifies earlier buys and changes invested, gain, total return,
  and annual return. That switch is a change of basis, not a correction
  to the earlier figures.
- **Offline use relies on a warm browser cache.** The site has no
  service worker and no offline storage contract. A cold visit needs
  the network to load the page and its data files. A repeat visit may
  serve code and data from the browser HTTP cache. That behaviour is
  the browser's, varies by browser, and is not an offline guarantee.
  Treat offline support as a limitation, not a feature.
- **Provider data bounds every check.** Prices and events come from one
  provider. The total-return gate in section 4 proves each published
  security against that provider at a 0.5% tolerance over the window
  the provider covers (sections 1.4, 2.6, and 4). A security whose
  provider numbers fail that gate is excluded with a reason, not
  published on trust.
