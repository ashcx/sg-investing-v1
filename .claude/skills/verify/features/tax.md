# Tax and dividend clarity

The simple tax model is honest on screen: withholding shows its rate and basis,
dividends are described as credited on the ex-date, accumulating status is
labelled inferred, and the income source country is stated as unknown because
no such field is stored. There are no presets or toggles.

## Sub-features

- `tax-us` shows 30% withholding with its basis for a US distributing security.
- `tax-sg` shows 0% withholding for a Singapore listing.
- `tax-gb` shows 0% withholding for a London listing, with the income source
  country stated unknown and no withholding-advantage claim.
- `tax-accumulating` labels accumulating status as inferred from stored history.

## How to get to it (user POV)

- Open the app and choose `What if?` (`#what-if`). Search shows a preview
  before selection. `About the data` (`#about`) states the model in general.

## Driving it with browser tools

Preconditions:

- Launch with `./.claude/skills/verify/launch.sh 4173` and require
  `doctor.sh http://127.0.0.1:4173/sg-investing-v1/` to exit 0. The fixture
  dataset publishes 10 securities, last price date 2026-12-04.
- Fresh tab at `http://127.0.0.1:4173/sg-investing-v1/#what-if`.

- **US distributing (`tax-us`).** Fill search `qqq`, press `ArrowDown`. The
  preview reads `30% dividend withholding in this simple model, as for a
  Singapore investor in a US listing.`, `Payout type: distributing
  (dividends were paid in the stored dividend history).`, and `Dividends are
  credited on the ex-date in this model. No pay date is stored, so we do not
  claim pay-date timing.` Press `Enter`; the result `How we worked this out`
  list carries the same withholding and timing sentences verbatim.
- **SG distributing (`tax-sg`).** Fill `dbs`, `ArrowDown`. The preview reads
  `0% dividend withholding in this simple model for a Singapore listing.`
  Select it and confirm the same sentence in the result assumptions.
- **GB / Irish (`tax-gb`).** Fill `vusa`, `ArrowDown`. The preview reads `0%
  dividend withholding in this simple model for a London listing. The country
  the dividend income comes from is not stored, so it is unknown here.` No
  surface states an Ireland source country or a withholding advantage.
- **Accumulating (`tax-accumulating`).** Fill `cspx`, `ArrowDown`. The preview
  reads `Payout type: accumulating (inferred, because no dividends were paid
  in the stored dividend history).` and shows no ex-date timing line. Select
  it: the facts carry `Inferred accumulating: no dividends were paid in the
  stored dividend history.` and the assumptions carry `No dividends were paid
  in the stored dividend history, so this security looks accumulating
  (inferred).`
- **About.** Open `#about`. It carries the ex-date timing sentence, the
  inferred-accumulating explanation, and `We do not store the country dividend
  income comes from, so it is unknown here and we make no claim that a
  London-listed investment has a withholding advantage over a US one.` It must
  not say dividends are counted when they were paid.
- **Proof.** Save the doctor output, each preview text, the result assumptions
  text, the About tax sentences, and the console log under the evidence
  directory. Save a screenshot per journey showing the preview or result.

## Gotchas

- The preview follows `ArrowDown` highlight; with nothing typed it shows
  popular picks, not a preview.
- CSPX.L carries an IE ISIN on the fixture, but no surface may derive an
  income source country from it. Unknown stays stated unknown (Sprint 20
  probe: reliable source-country field present 0/5 live samples).
- Browser `fill` appends to a prefilled Amount (see `what-if.md`); clear with
  `End` plus repeated `Backspace` before asserting money values. This journey
  asserts labels, not money values.

Interim evidence while browser tools are unavailable to the driver session
(Sprint 20 record in `docs/sprint-evidence/sprint-20/t4.txt`): the Playwright
specs in `tests/e2e/tax.spec.mjs` drive the same steps in Chromium against the
fixture dataset and are labelled interim there, not a browser-pane journey.
