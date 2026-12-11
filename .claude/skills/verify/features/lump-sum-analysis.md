# Lump-sum analysis

A one-time replay shows what a single SGD amount would be worth today in the security's native currency and in SGD, with dividends, withholding tax, and reinvestment as separate assumptions.

## Sub-features

- `replay-run` computes a lump sum for a picked security, amount, and date range.
- `replay-currency` switches every money field and the chart between native currency and SGD.
- `replay-export` downloads the result JSON and the daily series CSV, and copies a shareable link.
- `replay-dates` resolves requested dates to trading days and reports the actual period.
- `replay-invalid` rejects inverted dates while keeping the previous result labeled as previous.
- `replay-unsupported` explains a security whose currency has no FX history instead of inventing a rate.

## How to get to it (user POV)

- Choose `Simulator` in the main navigation, then the `One-time investment` tab (the default).
- Follow a copied analysis link, which lands on `#analyse` inside the simulator with the parameters preset.
- Expand `Find or browse investments` to search the catalog, then pick a card to load it into the simulator.

## Driving it with browser tools

Preconditions:

- Doctor passes; record the snapshot id it prints. Goldens below are for `sha256-04cb723d…`.
- Fresh tab at `http://127.0.0.1:8000/`; the header carries `Data through 31 Aug 2026` (hidden at narrow viewports; read `#data-date` with evaluate if needed, never wait on it).
- The security combobox already reads `QQQ — Invesco QQQ Trust`.

- **Run the golden replay.** Clear `Initial amount SGD` first (it arrives prefilled with `10000` and fill appends: press `End`, then `Backspace` at least 12 times to empty it, fill `10000`, then read the value back with evaluate and confirm it is exactly `10000`; if it is not, set it with evaluate plus `input`/`change` dispatch and label the artifact), fill `Start date` with `2020-01-02` and `End date` with `2024-12-31`, then click `Calculate` (`Update results` on a rerun in the same tab). Wait for `Current result`. The results header reads `Current result. QQQ · 2020-01-02 → 2024-12-31 · 10000 SGD initial`; final value SGD is `S$24,374.00`, total return `+143.74%`, CAGR `+19.52%`, price return (SGD) `+138.98%`, native final value `USD 17,931.69`, FX line `1.3452 → 1.3593` with caption `1 USD = S$1.3452 at purchase; S$1.3593 at valuation`, dividends gross `S$457.51`, tax `S$137.25`, net `S$320.26`, and `41 data notes`.
- **Toggle currency.** Click the `USD` display button. Money fields switch to USD, the chart title becomes `Price history · USD`, and the legend reads `USD close — not investment value` with exactly one line. Click `SGD` to return.
- **Read the series table.** Open `View as table` under the chart. Rows span the resolved period (1,258 rows for the golden range) with date, native close, and SGD close. Use `Download CSV` and confirm the file parses as dates with two close columns.
- **Download JSON.** Click `Download JSON`, retrieve the download with `files.list`/`files.get`, and parse it. Its SGD final value equals `24374.00` for the golden range, and it carries the methodology version and snapshot id in the doctor output.
- **Copy link.** Intercept the clipboard write with `evaluate` (wrap `navigator.clipboard.writeText`), click `Copy analysis link`, and inspect the argument: it carries `security_id`, dates, `initial_sgd=10000`, the three assumption flags, `methodology_version=1.0`, and the snapshot id, ending in `#analyse`. The button shows `Link copied`.
- **Default range resolves.** In a fresh tab, leave the default dates (start `2026-01-01`, end today) and click `Calculate`. Wait for `Current result`. The resolved period ends at the last data date (`2026-08-27` for this snapshot), a `dates adjusted` note appears, and the result is `S$11,658.16` / `+16.58%`. Assert resolved dates, not requested ones.
- **Inverted dates.** Set start `2024-12-31`, end `2020-01-02`, click `Calculate`. The form error reads `End date must be on or after start date.` and the retained output is labeled `Previous result — inputs changed` with its original inputs.
- **Unsupported FX.** Fill the combobox with `8U7U`, press `ArrowDown`, `Enter`, set dates `2022-01-03` → `2024-12-31`, click `Calculate`. The form error reads `No EUR/SGD FX history supplied.` No result is produced.
- **Proof.** Screenshot the result with the security name and final value visible. Save the interactive snapshot, the `#results-panel` text, and the console log under the evidence directory.

## Gotchas

- The default end date is today. Data ends earlier, so a default-range run silently covers a shorter period unless you read the resolved dates. This is the single easiest way to misread a result.
- Fill appends to the prefilled amount. A literal fill of `10000` into the fresh-tab field produces `1000010000`, which still calculates and returns percentages that look right while money values are 100,000x off. Clear with `End` + `Backspace` at least 12 times (proven in probing), read the value back, and never assert money values from an unverified fill. Select-all clearing left residue in probing and once produced `10010000`; if read-back fails, set the field with evaluate and label the artifact.
- The header `Data through` chip is hidden at narrow browser viewports: present in the DOM, absent from `innerText` and screenshots. Wait on `#security-select` visibility instead, and read `#data-date` with evaluate when the date matters.
- The amount field can report `invalid=true` at the correct value (step mismatch against min/step). Judge the field by its read-back value, not its validity flag.
- The `Investment details` disclosure reports collapsed while the amount and date fields are rendered and fillable. `expanded=false` does not mean hidden in this build; act on the snapshot refs, and expand only if a ref will not act.
- The golden QQQ range carries 41 data notes: 20 dividend-type warnings, 20 approximated pay dates, and one dividend (`2024-12-23`) excluded because no trading day resolves. They group under `Dates and FX` and `Dividends and tax`. Treat the excluded dividend as material; the rest are data-quality debt.
- The chart plots price, explicitly not investment value or total return. Never assert a return from the chart shape.
- Filling the combobox without `ArrowDown` + `Enter` leaves the previous selection active under the typed text. Always confirm the committed `TICKER — Name` value before calculating.
- Packs fetch lazily per security-year, so the first calculation for a security investigates the network for seconds. Wait on conditions.
