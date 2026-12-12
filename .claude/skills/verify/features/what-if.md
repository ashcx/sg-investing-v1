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

## Hybrid interaction (Sprint 18)

Auto-recalculation stays. A pending or failed edit must never present stale
figures as current.

- **Pending retention.** Show a result (for example Nasdaq 100). Start an edit
  whose data is slow (in the e2e harness, a delayed price file). The slot keeps
  the previous headline and body under `Previous result — inputs changed.
  Calculated from <amount, investment, dates>.`, undimmed and never
  `aria-busy` (announcements use the label's `role="status"`; see
  [`accessibility.md`](accessibility.md)). When the
  new result lands, the label is gone and the new figures stand alone.
- **Failed-edit retention.** With a result shown, make the next load fail (in
  e2e, abort the next price file). The previous result stays under `Previous
  result — the update did not work.` beside the plain error (`We couldn't load
  data for <symbol>` with Retry). Retry after restoring the file replaces the
  result and clears the label. With no previous result, the error shows alone.
- **Exact date.** Fill `From exact date` with `2019-03-15`. The engine receives
  that day: for Nasdaq 100 at S$10,000 the headline reads `in 15 Mar 2019` (the
  resolved first trading day on or after the 15th) and `From month`/`From year`
  read `03`/`2019`. Picking a month afterwards resets the exact day to the 01
  of that month. Month picks keep their old meaning: From is day 01, To is the
  month's last day clamped to the latest price date.

Interim evidence while browser tools are unavailable to the driver session
(T5 record in `docs/sprint-evidence/sprint-18/t5.txt`): the Playwright specs in
`tests/e2e/hybrid.spec.mjs` drive the same steps in Chromium and are labelled
interim there, not a browser-pane journey.

## Tax and dividend labels (Sprint 20)

Result assumptions and the search preview state the withholding rate and basis,
ex-date dividend crediting, inferred accumulating status, and the unknown
income source country. The journey steps and exact expected sentences live in
[`features/tax.md`](tax.md). Assert those sentences verbatim; they are shared
wording from `frontend/app/tax.js`, not per-page paraphrases.
