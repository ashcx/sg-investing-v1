# Explore and data methods

Exploration searches the 3,000-plus security catalog by ticker, name, or ISIN with facet filters, loads a pick into the simulator, and the methods view states the picked security's coverage, source, and snapshot behind every number.

## Sub-features

- `explore-search` finds a security by ticker text and shows its identity card.
- `explore-filter` narrows the grid by asset type, universe, market, currency, distribution, and active status.
- `explore-select` loads a catalog pick into the simulator combobox and its metadata hint.
- `methods-coverage` shows the picked security's supported range, source, and snapshot.
- `freshness` shows the data-through date in the header.

## How to get to it (user POV)

- On the simulator view, expand `Find or browse investments` for search, filters, and cards.
- Choose `Data & methods` in the main navigation (`#methods`) for coverage and methodology.
- The header `Data through <date>` chip is visible on every view.

## Driving it with browser tools

Preconditions:

- Doctor passes; it prints the snapshot id and the data-through date. Fresh tab.

- **Search by ticker.** On `#simulator`, expand `Find or browse investments`, snapshot, and fill the searchbox `Search catalog by ticker, name or ISIN` with `QQQ`. A card appears reading `NASDAQ · US`, `ETF`, `QQQ`, `Invesco QQQ Trust`. No other featured card (SMH, CSPX.L) satisfies the filter.
- **Filter by currency.** Set the `Filter by currency` select to `EUR`. The grid narrows to EUR-denominated listings (IREIT Global `8U7U.SI` is one); USD cards disappear. Reset filters with `Clear search and filters` and confirm the featured grid returns.
- **Pick into the simulator.** Click the QQQ card (or fill the simulator combobox with `QQQ`, `ArrowDown`, `Enter`). The combobox reads `QQQ — Invesco QQQ Trust` and the hint line shows `NASDAQ · USD · Distributing` with domicile, ISIN, and expense-ratio metadata.
- **Methods coverage.** Navigate to `#methods`, pick QQQ in its security picker. The view states `Fully Supported · 2000-01-03 → 2026-08-27`, distribution `Distributing`, published source `yahoo_finance`, and the snapshot id `sha256-04cb723d…` matching the doctor output. Without a pick it reads `Choose an investment to view its data.`
- **Freshness.** Read the header `Data through` value (via `#data-date` with evaluate when the chip is hidden at this viewport) and compare it with the doctor's freshness line. For this snapshot both say data through the end of August 2026; the gap to today is reported in the proof, not hidden.
- **Proof.** Screenshot the search result and the methods coverage block. Save snapshots and the console log.

## Gotchas

- The explore section is collapsed by default. Its controls exist in the DOM while hidden; expand the disclosure before snapshot-based driving or refs will not resolve visibly.
- `Show 100 more` paginates the grid and the catalog extends past a thousand matches. Search is the reliable path to a named security; browsing is not proof of absence.
- Universe filter labels are product names in this build (`Singapore listings`, `S&P 500`, `Russell 2000`); assert the rendered label, not the internal source key.
- A Russell-2000-only security (for example `AUB`) resolves from Tier-2 R2 on the deployed origin. From localhost that fetch is CORS-blocked, and with full local packs it resolves from Tier-1 instead. Report a Tier-2 check from localhost as unreachable with that reason; never as passed.
- The methods view without a selection is an empty state, not a failure. Pick a security first, then assert coverage.
