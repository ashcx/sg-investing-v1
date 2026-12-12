# SG / Invest release notes

Draft prepared in Sprint 24 (2026-12-12) on the landed production head:
`main` at `bbc389e0`, data through 2026-12-11, 1,156 published securities.
This draft records what shipped and what is known. Product-owner acceptance
is recorded at the end, verbatim, only when the user supplies it.

## What shipped

The December redesign is the production site. It replaced the legacy site
at Sprint 23 cutover and publishes automatically: a weekday workflow
refreshes data on the `data` branch, and a deploy workflow builds one
site from code plus data and publishes it to GitHub Pages only after the
data checks pass.

By capability:

- What if? One-time and monthly investing in SGD with live
  recalculation, exact-date entry, previous-result protection while an
  update is pending or fails, and reinvestment on or off.
- Compare. Up to four investments side by side on a common window, with
  the same withholding basis shown per row.
- My portfolio. Cash-flow entry types (buy, sell, dividend, cash in, cash
  out), explicit fees per trade, generic CSV import with a preview that
  changes nothing until confirmed, export, XIRR and allocation, and a
  first-visit offer to migrate a legacy ledger. Legacy rows the site
  cannot name are reported as skips with reasons. The legacy store is
  never modified.
- Discovery. Search by name, ticker, or ISIN, with a coverage preview
  per security before you run a comparison.
- Tax clarity. Withholding rate and basis stated per result (US 30%,
  SG and GB 0% in this model), ex-date crediting stated with no pay-date
  claim, accumulating inferred from stored history and labelled as
  inferred, income-source country stated as unknown where it is not
  stored.
- Accessibility and mobile evidence. Keyboard paths, focus and naming
  checks, chart data tables, and layout at phone, tablet, desktop, and
  wide widths including 200% zoom.
- Freshness. Weekday scheduled publishing with two gates: provider-check
  exclusions recorded with reasons do not resurrect on the next run.

## Verification on this release (agent checks, measured 2026-12-12)

These are agent-run checks on the landed head. They are not human
acceptance and not usability evidence.

- Lint, unit (130 pass), pytest (103 passed), ruff check and format: exit 0.
- End-to-end suite, default chromium project: 171 passed.
- Fixture data check: 10 securities, 0 failures.
- Real data check on a fresh build from the current `data` tip: 1,156
  securities, 1,156 total-return checks, 0 failures.
- Live doctor against the production URL: PASS (1,156 securities,
  prices through 2026-12-11).
- Browser matrix, core journeys (102 tests per engine): chromium
  102/102, firefox 102/102, webkit 102/102, mobile-chromium (Pixel 5)
  102/102, mobile-webkit (iPhone 13 emulation) 102/102 serial. Native
  Safari, physical devices, and real screen readers were not covered by
  tooling and are listed as human-deferred in the Sprint 24 evidence.

Full counts and commands: `docs/sprint-evidence/sprint-24/checks.txt`,
`t1.txt`, and `t2.txt`.

## Known limitations

- Curated universe. About 1,289 configured symbols in the US, SG, and GB
  only. Russell 2000 constituent stocks, EUR listings as a country, and
  `.SW` listings are out by design. Securities that fail a data check
  are excluded with a recorded reason in `status.json`; the published
  count is smaller than the universe count on purpose.
- Explicit fees only. Portfolio trades subtract the fee you enter. The
  simulator and Compare add no fee at all. There is no broker
  commission, spread, or FX-conversion estimate anywhere, so a zero-fee
  result is frictionless, not a prediction of your broker's charge.
- Simple tax model. US withholding 30%, SG and GB 0%, for a Singapore
  individual. Dividends credit on the ex-date. No other tax enters any
  result, and no surface claims a withholding advantage from an income
  source it does not store.
- Warm-cache offline only. There is no service worker. A cold visit
  needs the network. Repeat visits may serve code and data from the
  browser cache; that varies by browser and is not an offline guarantee.
- Two funding modes. A ledger with no cash row is trade-funded; adding
  the first cash deposit or withdrawal reclassifies buys as internal
  transfers and changes invested, gain, and return figures. That switch
  is a change of basis, explained in `docs/architecture.md` section 2.4.
- Deferred beyond this release. Time-weighted return, benchmark overlay,
  broker-specific import formats, and a service worker are not in this
  release. They stay on the post-release list in `Todo/attention.md`.
- Rollback path. The pre-cutover rollback documented in
  `docs/deployment.md` stays in place until Sprint 24 closes by a
  recorded decision. This draft does not remove it.

## Acceptance record

Status: PENDING. No product-owner acceptance decision had been supplied
when this draft was written, so none is recorded here and none is
inferred from green checks.

When supplied, the coordinator appends the user's decision verbatim in
the block below, with its date. Until then this section stays pending
and the release is agent-verified only, not user-accepted.

```
<verbatim user acceptance decision, with date — pending>
```

## Addendum — UI/UX program, Sprints 25–27 (stacked PRs #32, #33, pending landing)

Not yet on production. When these land bottom-up, the interface changes as follows.

- Answers read first. The worth figure is the largest text in every result,
  with fund, amount in (including any starting lump), and dates underneath,
  then the gain line. A retained previous result is dimmed and inert, and
  landing figures are labelled as an example until edited.
- Interaction is honest. Typed search text commits only on an exact match
  and otherwise reverts with an announcement; focus survives redraws;
  field errors are linked to their inputs for assistive technology; each
  change announces once; dates are day-first (dd/mm/yyyy) through one Tab
  stop with the resolved day spelled out and out-of-range clamps announced
  with a repair action. Every tap target is at least 44px.
- Novice flow is plainer. Search ranks the named fund first and badges
  listing and dividend tax on each option; previews show coverage, listing,
  and tax only. Mode switches name both preserved amounts. Portfolio
  first run has one primary path, export/clear disabled until entries
  exist, import format and a template shown before picking a file, one
  cash line plus a holdings+cash reconciliation, and legacy import offered
  only when an old ledger is found. About stats lay out 2×2 then 4-across,
  freshness is relative in the header, tax bullets split per regime, and
  estate-tax/free-data caveats link from result assumptions. Compare
  defines its terms in view, badges a constrained start date, and labels
  its chart unit.

Known limits unchanged: agent verification is not human acceptance.
Sprint 24 usability sessions and product acceptance remain user-owned and
are not claimed by these sprints.
