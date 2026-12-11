# Explore: search and coverage preview

A user finds an investment by symbol, by name, or by a full ISIN where the
dataset carries one, and sees its coverage before choosing it. Securities
without an ISIN stay findable by symbol and name, and the page says so.

## Sub-features

- `discovery-isin` finds a security by a full ISIN and by an ISIN prefix.
- `discovery-fragment` finds a security by a name fragment and a symbol fragment.
- `discovery-empty` shows the honest no-match state and resets to popular picks.
- `preview-coverage` shows coverage span, check status, withholding, payout
  type and ISIN presence for the highlighted result, before selection.

## How to get to it (user POV)

- Open the app and choose `What if?` in the main navigation (`#what-if`). The
  search box is labelled `Search for an investment`.

## Driving it with browser tools

Preconditions:

- Launch with `./.claude/skills/verify/launch.sh 4173` and require
  `doctor.sh http://127.0.0.1:4173/sg-investing-v1/` to exit 0. The doctor
  prints `last_price_date 2026-12-04` and `10` securities for the fixture
  dataset.
- Fresh tab at `http://127.0.0.1:4173/sg-investing-v1/#what-if`.

- **Full ISIN.** Fill the search box with `US46090E1038`. The first result is
  QQQ and its row shows the ISIN `US46090E1038`. Press `ArrowDown` then
  `Enter` for `US0378331005`; the headline names Apple Inc. ISIN matching is
  case-insensitive and ignores spaces and hyphens.
- **Fragments.** Fill `apple` and expect AAPL first. Fill `nvda` and expect
  NVDA first. Fill the ISIN prefix `US46090` and expect QQQ first.
- **Empty state.** Fill `zzzzqq`. The list shows `No match. Try a name, symbol
  or ISIN.` and states that some investments have no ISIN on file and can
  still be found by name or symbol. Click `Show popular picks`; the box
  clears and the popular picks (first `S&P 500`) are listed again.
- **Coverage preview.** Fill `qqq`, press `ArrowDown`, and read the preview
  under the search box before pressing `Enter`. It shows `Coverage: 2 Jan 2018
  to 4 Dec 2026`, `Dividend withholding: 30%`, `Payout type: distributing`, and
  `ISIN: US46090E1038`. On the fixture dataset the check line reads
  `Total-return check: none on file (not checked)` because fixture checks are
  null (architecture section 1.4). Fill `nvidia` instead and the preview shows
  `No ISIN on file. Search by symbol or name still works.` Fill `dbs` and the
  withholding line reads `Dividend withholding: none`.
- **Checked window.** When serving data carries a `check`, the same line reads
  `Total-return check: checked <from> to <to>` with long dates. The fixture
  dataset cannot show this honestly; the e2e spec proves it with intercepted
  serving data.
- **Proof.** Save the doctor output, the result rows, the preview text, and
  the console log under the evidence directory. Save a screenshot showing the
  preview.

## Gotchas

- Only a few fixture securities carry an ISIN, because the provider supplies
  none by symbol (Sprint 19 probe, `docs/sprint-evidence/sprint-19/probe.txt`).
  A no-match ISIN query is therefore correct behaviour, not a search failure.
- The preview follows the keyboard highlight and mouse hover. With nothing
  highlighted it shows the first result.
- The preview hides on selection and on Escape.

Interim evidence while browser tools are unavailable to the driver session
(Sprint 19 record in `docs/sprint-evidence/sprint-19/t4.txt`): the Playwright
specs in `tests/e2e/discovery.spec.mjs` drive the same steps in Chromium and
are labelled interim there, not a browser-pane journey.
