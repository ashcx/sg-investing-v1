# Portfolio

Portfolio reconstruction rebuilds holdings from a user ledger of buys, sells, dividends, and cash movements using weighted-average cost, entirely in the browser with the ledger stored locally.

## Sub-features

- `ledger-entry` adds typed transactions for a security or cash only.
- `ledger-rebuild` reconstructs holdings, average cost, cash by currency, and mark-to-market value as of a date.
- `ledger-persist` restores the ledger after a reload.
- `ledger-transfer` exports and imports the ledger as JSON.

## How to get to it (user POV)

- Choose `My portfolio` in the main navigation (`#portfolio`).
- `+ Add transaction` appends a row; `Clear ledger`, `Export JSON`, and `Import JSON` manage the stored list.

## Driving it with browser tools

Preconditions:

- Doctor passes. Goldens are for snapshot `sha256-04cb723d…`.
- Fresh tab. Ledger inputs have no accessible names, so snapshot the table and act on row controls in table order (Type, Security, Date, Qty, Cash, Currency); an `evaluate` set-and-dispatch fallback is acceptable for these fields and must be labeled in the artifact.

- **Clear the seeded row.** A first visit shows one prefilled row (`BUY`, QQQ, `2024-01-02`, qty `10`, cash `4000`, USD) despite the empty-state copy. Click `Clear ledger`, then set the fresh row explicitly. Never calculate from rows you did not enter.
- **Enter one buy.** Type `BUY`, security QQQ, date `2020-01-02`, qty `10`, cash `5000`, currency `USD`. Set as-of `2024-12-31` and click `Reconstruct portfolio` (the button reads `Update results` once a result exists; click the visible submit). Wait for the holdings table.
- **Read the golden reconstruction.** Headline value is `S$152.65`. The QQQ row shows qty `10.00000`, average cost `USD 500.00`, native value `USD 5,112.30`, SGD value `S$6,949.00`, realised `USD 0.00`, unrealised `USD 112.30`. The cash line reads `Cash: USD -5,000.00 · Realised P/L: USD 0.00.` Assert holdings value, cash, and headline separately; they are three different numbers by design.
- **Persist across reload.** Reload the tab and wait for `Data through`. The entered row is restored from local storage; recalculate and confirm the same headline.
- **Export and import.** Click `Export JSON`, retrieve the download, and parse it: one `BUY` transaction for QQQ with quantity `10` and cash `5000`. Clear, then import that file back through `Import JSON` (`files.upload` on the file input). The row and headline match the pre-export state.
- **Proof.** Screenshot the holdings table with the headline visible. Save snapshot, results text, the parsed export, and the console log.

## Gotchas

- First visit seeds a demo BUY row (QQQ, 10 shares, US$4,000, 2024-01-02) while the heading says to add your first transaction. Any run that skips the clear step proves the seed, not your input.
- The headline is net liquidation value: holdings plus cash converted at as-of FX. A buy entered without a cash deposit produces negative cash and a headline far below the holdings value, with no warning. That is the model's arithmetic, and it must be reported, not smoothed over.
- Cash-only rows (`CASH_DEPOSIT`, `CASH_WITHDRAWAL`) still render security and quantity fields. Leave the security on `Cash only` or the engine rejects the row with a currency mismatch.
- `Clear ledger` and `Import JSON` overwrite the stored ledger immediately, with no confirmation and no undo. Export before any destructive step in a proof.
- The ledger persists per origin in IndexedDB. A reused tab or port carries previous rows into the next journey; use a fresh tab (and port, for a new origin) for a clean slate.
- Weighted-average cost is a reporting convention, stated on the result. Do not assert tax-lot or Singapore capital-gains behavior from this view.
