# What-if once

A one-time investment shows what a single SGD amount in one security would be
worth at the last price date, after prices, dividends, US withholding tax, and
currency moves. The page recalculates live, so the proof condition is the
rendered headline, not a button click.

## Sub-features

- `whatif-once` runs a one-time plan and matches the engine golden.
- `whatif-amount` rejects an amount that is not above zero, with the message
  beside the field and no result headline.

## How to get to it (user POV)

- Open the app and choose `What if?` in the main navigation (`#what-if`).

## Driving it with browser tools

Preconditions:

- Launch with `./.claude/skills/verify/launch.sh 4173` and require
  `doctor.sh http://127.0.0.1:4173/sg-investing-v1/` to exit 0. The doctor
  prints `last_price_date 2026-12-04` and `10` securities for the fixture
  dataset.
- Fresh tab at `http://127.0.0.1:4173/sg-investing-v1/#what-if`.

- **Run the golden once plan.** Click the `Nasdaq 100` popular button. Clear
  the `Amount` field with the keyboard: focus it, press `End`, then press
  `Backspace` at least 20 times (probed 2026-12-11: browser `fill` appends to
  the prefilled `10,000` instead of replacing it, giving `10,005,000`). Fill
  `5000`, then read the value back and confirm it is exactly `5000`. Set
  `From year` to `2019` and `From month` to `03`. Wait for the headline. It reads `S$5,000 put into Invesco QQQ Trust in
  Mar 2019` and `would be worth S$18,571 on 4 Dec 2026`. The gain line reads
  `a gain of S$13,571, about 18.4% per year`.
- **Engine golden.** The same plan through `frontend/engine/` `simulate` on
  the fixture files gives `valueSgd 18571.39`, `investedSgd 5000.00`,
  `gainSgd 13571.39`, `annualReturn 0.18405`. Re-derive it in Node from
  `tests/fixtures/dataset/` if the fixture data changes. Never edit the golden
  to make a run pass.
- **Invalid amount.** Fill `Amount` with `0`. The page shows `Enter an amount
  above zero, for example 500.` beside the field and the headline disappears.
  Restore `5000` and confirm the headline returns.
- **Proof.** Save the doctor output, the headline and gain-line text, and the
  console log under the evidence directory. Save a screenshot showing the app
  header and the result.

## Gotchas

- Browser `fill` appends to the prefilled Amount value (`10,000` + `5000`
  renders `S$10,005,000` and still calculates). Clear with `End` plus repeated
  `Backspace`, fill again, and read the value back before asserting money
  values. Select-all does not stop the append in this harness (probed
  2026-12-11).
- The end date is the last price date (`2026-12-04` on the fixture). Assert
  the resolved on-date in the headline, not today.
- Live recalculation debounces. Wait for the headline text to contain the
  golden value instead of sleeping a fixed time.
