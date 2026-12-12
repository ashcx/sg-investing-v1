# Accessibility and mobile (phone width, keyboard only)

Every view is operable and legible at phone width with the keyboard alone:
accessible names match visible labels, focus is visible and follows the
reading order, combobox and listbox states match what is on screen, retained
and failed results are announced, contrast meets WCAG 2.2 AA for text,
reduced motion disables the loading pulse, and the chart has a data-table
alternative with the same values.

## Sub-features

- `a11y-layout` — no horizontal page overflow at 320, 390, 768, 1280 and
  1440 widths and at 200% zoom; tables stack with repeated metric labels
  under 720px or scroll inside a labelled region.
- `a11y-chart-table` — the chart toggle shows a semantic table (date column
  plus one column per series) with the chart's own values.
- `a11y-keyboard` — skip link first, then brand, tabs, search combobox,
  popular picks, mode choice, amount, dates, and the result controls, each
  with a visible focus outline and a name matching its visible label.
- `a11y-live` — dense states announce correctly: open dropdown, no-match,
  pending retention, failed recompute, import preview.
- `a11y-motion` — with reduced motion requested, the loading dots do not
  pulse and the result slot does not transition.

## How to get to it (user POV)

- Open the app at a 390px-wide viewport. Navigate with `Tab`, `Shift+Tab`,
  arrows and `Enter` only (plus typing). Views are `#what-if`, `#compare`,
  `#portfolio`, `#about`.

## Driving it with browser tools

Preconditions:

- Launch with `./.claude/skills/verify/launch.sh 4173` and require
  `doctor.sh http://127.0.0.1:4173/sg-investing-v1/` to exit 0. The fixture
  dataset publishes 10 securities, last price date 2026-12-04.
- Fresh tab at `http://127.0.0.1:4173/sg-investing-v1/#what-if`, viewport
  390px wide.

- **Keyboard path (`a11y-keyboard`).** Press `Tab` once: the skip link is
  focused and visible. Continue tabbing: brand, the four nav links, the
  search combobox (`Search for an investment`), popular-pick chips, the
  `Once`/`Every month` radios, `Amount`, the From/To month, year and exact
  date controls, Advanced, then the result's hint buttons and the chart
  stage. Every stop shows a solid outline (the money field outlines its
  wrapper) and every control's accessible name matches its visible label.
  Snapshot names must never be empty.
- **Combobox (`a11y-live`).** In search, type `dbs`. The listbox opens with
  `aria-expanded=true` and the first option `aria-selected=false`. Press
  `ArrowDown`: the first option becomes selected and the input's
  `aria-activedescendant` names it. Press `Escape`: the listbox closes and
  `aria-expanded=false`. Type `zzzzqq`: the no-match text and a
  `Show popular picks` button appear, the listbox stays hidden and
  `aria-expanded=false`. Press `Enter` with no match: nothing is chosen.
- **Chart (`a11y-chart-table`).** Focus the chart stage (its label carries
  the one-sentence summary). `ArrowLeft`/`ArrowRight` move the readout date
  and values; the readout is the only chart live region. Activate
  `Show data table` with `Enter`: a table appears with `Date`, `Worth` and
  `Money put in` columns; its last row shows the headline worth and the
  invested amount. Activate `Hide data table` to close it.
- **Retention and failure (`a11y-live`).** Show a result, then set `Amount`
  to `0`. The guidance paragraph `Enter an amount above zero, for example
  500.` carries `role="status"` and the previous headline stays visible
  under `Previous result — the update did not work`. Restore the amount:
  the label clears. The slot itself must never carry `aria-busy`, and the
  retained text must not be dimmed. A failed load shows the same Previous
  label beside a `role="alert"` problem with Retry (the failing fetch is
  forced in the e2e harness; in a browser pane, abort the symbol's price
  request before choosing it).
- **Import preview (`a11y-live`).** On `#portfolio`, import a one-row CSV
  through `Import CSV`. The preview appears and the status line announces
  `Import preview: 1 entry ready. Nothing changes until you confirm.`
  Confirming imports; cancelling announces the list is unchanged.
- **Reduced motion (`a11y-motion`).** With the OS/browser set to reduce
  motion, start a slow calculation: the loading dots are static and the
  slot has no transition.
- **Widths (`a11y-layout`).** Repeat the what-if and compare journeys at
  320, 390, 768, 1280 and 1440, and at 200% zoom (half the CSS width). The
  page must never scroll sideways; under 720px the compare and holdings
  tables stack with each metric labelled, and the column headers remain
  available to assistive tech.
- **Proof.** Save the doctor output, the snapshot or text at each stop
  above, the chart table's first and last rows, the dense-state texts, the
  console log, and a named screenshot per view at 390px under the evidence
  directory.

## Gotchas

- Browser `fill` appends to a prefilled Amount (see `what-if.md`); clear
  with `End` plus repeated `Backspace` before asserting money values.
- Pending and failed fetches cannot be slowed or aborted from a browser
  pane without request interception; where the pane cannot do that, the
  e2e harness sections below are the evidence and must be labelled interim.
- The chart readout announces cursor moves only while the stage is
  keyboard-focused; pointer movement switches its live region off so
  sighted pointer users get no chatter.

Interim evidence while browser tools are unavailable to the driver session
(Sprint 21 record in `docs/sprint-evidence/sprint-21/t4.txt`): the
Playwright specs in `tests/e2e/layout.spec.mjs`,
`tests/e2e/accessibility.spec.mjs`, `tests/e2e/keyboard.spec.mjs` and
`tests/e2e/chart-data.spec.mjs` drive the same steps in Chromium at every
width and in the dense states, and are labelled interim there, not a
browser-pane journey. Screen-reader and physical-device results recorded
by agents are evidence only, never human acceptance, and no WCAG
certification is claimed.
