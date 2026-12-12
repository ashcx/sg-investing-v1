---
sprint: 19
name: discovery-coverage
status: verified
tier: L
detail: full
depends_on: [15, 16]
pr: "https://github.com/ashcx/sg-investing-v1/pull/21"
---

# Sprint 19 — Discovery: ISIN search and per-security coverage preview

## Goal

Within the curated universe, a user can find a security by symbol, name, or ISIN where the provider supplies one, and can see its coverage, check status, withholding, and distribution before selecting it. Symbols without a provider ISIN remain fully searchable by symbol and name, with the limitation stated where it matters.

## Entry criteria

- [x] Sprint 15 and Sprint 16 verified on the integrated stack, including the frozen serving layout and published dataset schema. (TODO.md rows 15-16 verified, PRs #17 and #18; base 55cb03a5 is Sprint 18 verified.)
- [x] Baseline recorded: provider ISIN availability probed across a recorded sample of the curated universe (field present, absent, and reliable counts saved as evidence before any schema change). (`docs/sprint-evidence/sprint-19/probe.txt`, `baseline.txt`.)

## Depends on

Sprint 15 provides the integrated app, serving layout, and search surface. Sprint 16 freezes the published dataset schema this sprint extends with ISIN.

## Tasks

- [x] **S19-T1 — ISIN end to end where the provider supplies it** (route: feature)
  - Files: `config/universe.csv`, `src/sg_investing/provider.py`, `src/sg_investing/canonical.py`, `src/sg_investing/models.py`, `src/sg_investing/dataset.py`, `src/sg_investing/site.py`, `frontend/engine/csv.js`, `docs/architecture.md`
  - Shape: `Security.isin` is a nullable plain string in the canonical and serving schemas. Pipeline records ISIN only from a probed reliable provider field; absent stays null, never invented. Engine universe parsing validates shape when present and ignores absence. Architecture §1.4 updated in the same change.
  - Accept: **Given** the recorded provider probe, **when** the dataset rebuilds and the engine parses the serving universe, **then** probed symbols carry their ISIN through pipeline, serving JSON, and engine with oracle agreement, and symbols without one carry null with all existing totals unchanged.
  - Verify: `.venv/bin/python -m pytest -q && npm test` → exit 0
  - Evidence: `docs/sprint-evidence/sprint-19/t1.txt`
- [x] **S19-T2 — Search by symbol, name, and ISIN with honest empty states** (route: feature)
  - Files: `frontend/app/search.js`, `frontend/app/combobox.js`, `frontend/app/investment-picker.js`
  - Accept: **Given** the search surface, **when** the user types a symbol fragment, a name fragment, or a full ISIN of a carried security, **then** matching ordered results appear with keyboard selection preserved, and a no-match query shows a clear empty state with a reset action that restores popular picks.
  - Verify: `npm run e2e` → exit 0, search specs pass including ISIN and no-match reset
  - Evidence: `docs/sprint-evidence/sprint-19/t2.txt`
- [x] **S19-T3 — Per-security coverage preview before selection** (route: feature)
  - Files: `frontend/app/search.js`, `frontend/app/combobox.js`, `frontend/app/views/about.js`
  - Shape: Preview shows first and last price dates, check status (checked with window, or without a check), withholding rate, and inferred distribution label, all from serving data already loaded. No new network family.
  - Accept: **Given** a picked security such as QQQ in the fixture dataset, **when** the preview renders, **then** it shows the correct coverage span, checked status, 30% withholding, and distributing label. A without-check security shows that plainly instead of implying verification.
  - Verify: `npm run e2e` → exit 0, preview assertions pass
  - Evidence: `docs/sprint-evidence/sprint-19/t3.txt`
- [x] **S19-T4 — Verify the explore journey through the verify skill** (route: feature)
  - Files: `.claude/skills/verify/features/explore.md` (new), `.claude/skills/verify/SKILL.md` (index pointer if needed)
  - Accept: **Given** the fixture-served integrated app, **when** the explore journey searches by name fragment and by full ISIN and opens a coverage preview, **then** rendered results and preview fields match the journey expectations with evidence saved, or BLOCKED-HARNESS is recorded with labelled interim e2e evidence.
  - Verify: `./.claude/skills/verify/doctor.sh http://127.0.0.1:4173/sg-investing-v1/` → exit 0
  - Evidence: `docs/sprint-evidence/sprint-19/t4.txt`

## Exit criteria

- [x] Every task ticked with evidence, and the Log has an entry for each, including a plain-language `/bro` paragraph for the sprint.
- [x] Checks: `npm run lint && npm test && .venv/bin/python -m pytest -q && npm run e2e && npm run check-data -- tests/fixtures/dataset` → pass, exact result recorded in `docs/sprint-evidence/sprint-19/checks.txt`.
- [x] Real surface driven: verify-skill explore journey on the integrated app, captures saved and named in the Log.
- [x] Contracts preserved: serving-layout change is additive (`isin` nullable), verified by fixture totals unchanged, old serving files without `isin` still parsing, and differential suites green.
- [x] deslop and no-comments passed on the diff, output saved to `docs/sprint-evidence/sprint-19/deslop.txt`. (Author audit, labelled: nested reviewer spawn refused.)
- [x] Interrogate completed, `docs/sprint-evidence/sprint-19/interrogate.md` saved with a verdict.
- [x] Swarm live lanes passed at the code-ready head: search lane, preview lane, and regression lane against Sprint 18 behaviour each observed green with output in `checks.txt`.
- [x] PR opened ready stacked on Sprint 18, CI observed green at the head, URL recorded here and in `TODO.md`.

## Out of scope

Universe breadth restoration (user decision: curated universe). Facet filters beyond the curated set. ISIN invention for symbols whose provider supplies none.

## References

Legacy discovery contract: archived `Todo/sprint-10-workspace-and-discovery.md`. Current schema gap: no ISIN field in `docs/architecture.md` §1.4. Provider probe requirement is S19 entry criterion 2. PR (stacked on Sprint 18): https://github.com/ashcx/sg-investing-v1/pull/21

## Log

### 2026-12-11 — Planning

Outline expanded at entry. Tier L because the sprint changes the pipeline-to-engine serving contract.

### 2026-12-11 — Entry baseline (S19-T0, before schema work)

Owner bootstrap: `.venv` from `python3 -m venv .venv` plus `pip install -e ".[dev,market-data]"` (Python 3.12.3, yfinance 1.8.0, pytest 9.2.0, ruff 0.17.7, sg-investing 2.0.0 editable) and `npm ci` (Node v22.23.2, npm 10.9.8, 85 packages, 0 vulnerabilities). `.venv/` and `node_modules/` are gitignored. Evidence `docs/sprint-evidence/sprint-19/baseline.txt` records the green base suites at 55cb03a5 (pytest exit 0, npm test fail 0, lint clean) and current search behaviour: name and symbol search work, a full ISIN query returns nothing, no fixture security carries `isin`, and every fixture `check` is null.

Provider probe across 38 sampled securities (fixture 10 plus first 10 per listing class), evidence `probe.txt`, script `probe_isin.py`: history metadata ISIN present 0, absent 38, reliable 0. Ticker info ISIN present 0, absent 38, reliable 0. `get_isin()` present 0, absent 38, reliable 0 (it returns `-`; its Business Insider suggest endpoint answered 404 when checked directly). Reliable means ISIN shape plus a valid Luhn check digit. Reverse probe of three issuer-sourced candidates returned reliable matches for QQQ (US46090E1038, Yahoo search top symbol QQQ) and AAPL (US0378331005, top symbol AAPL), and CSPX.L (IE00B5BMR087, Yahoo top quote CSSPX.MI with the same fund name, another listing of the same share class).

Decisions from the probe. The pipeline records an ISIN only when the provider metadata field is present and valid, so today's Yahoo responses yield null everywhere and no value is invented. The fixture dataset will carry only the three reverse-probed ISINs above, with totals unchanged. Search and preview state plainly where no ISIN is on file. Fixture `check` values stay null per architecture section 1.4, so a fixture preview shows without-a-check plainly and the checked-with-window case is proved with intercepted serving data in e2e.

### 2026-12-11 — S19-T1 ISIN end to end (done)

What changed: `Security.isin` and `Meta.isin` are nullable strings. The provider boundary keeps a metadata ISIN only when shape and Luhn check digit are valid (`canonical.clean_isin`), so current Yahoo responses record null everywhere. `build_security` carries it, `dataset` writes it and reads old files without the key as null (a present invalid value raises), serving JSON carries it unchanged through `universe_text`, and the engine parser validates shape and check digit when present and ignores absence. The oracle reader carries `isin` too. The fixture dataset gained the three reverse-probed values (QQQ, AAPL, CSPX.L) and nulls elsewhere, 10 inserted lines with price totals untouched. Architecture section 1.4 documents the additive field. `config/universe.csv` was not changed: the probe found no provider value to record there, and a hand-filled column would be invented data.

Verify: `.venv/bin/python -m pytest -q && npm test` exit 0 (114 engine tests pass). `ruff check` and `ruff format --check` clean, eslint clean, `check-data` on the fixture reports 10 securities and 0 failures. Python and engine reads of the fixture agree on every ISIN in `docs/sprint-evidence/sprint-19/t1.txt`.

Next: S19-T2 search.

### 2026-12-11 — S19-T2 Search with honest empty states (done)

What changed: search scoring matches a full ISIN first and an ISIN prefix of four or more characters next, after the existing symbol and name ranks, with case and separators normalised. Result rows show the ISIN when one is on file. The no-match state now says to try a name, symbol or ISIN, states that some investments have no ISIN on file and still work by name or symbol, and offers a Show popular picks reset that clears the query and restores the popular list. Placeholders in all three pickers name ISIN search. Keyboard selection is unchanged.

Verify: `npm run e2e` discovery and keyboard specs pass (9 tests), including full ISIN selection by keyboard, ISIN prefix, name and symbol fragments, and the no-match reset. Lint clean after extracting the empty-state node builder. Evidence `docs/sprint-evidence/sprint-19/t2.txt`.

Next: S19-T3 coverage preview.

### 2026-12-11 — S19-T3 Coverage preview (done)

What changed: browsing search results now shows a preview panel before selection, updated by keyboard highlight and mouse hover, from serving data already loaded and with no new network call. It shows the coverage span, the check status as checked with its window or none on file (not checked), the withholding rate or none, the payout type, and the ISIN or a plain no-ISIN-on-file line. The About page gained a Finding an investment section stating the same ISIN limit.

Acceptance note: the task text expects QQQ in the fixture dataset to show a checked status, but fixture `check` values are null by architecture section 1.4 and `tests/test_fixture.py`, and a provider return for the trimmed window cannot be recomputed offline honestly. The preview therefore shows the true fixture status, none on file, for QQQ, and the checked-with-window rendering is proved in e2e with intercepted serving data carrying a check. Evidence `docs/sprint-evidence/sprint-19/t3.txt` records this.

Verify: discovery e2e preview assertions pass (9 tests in the spec, lint clean). Evidence `t3.txt`.

Next: S19-T4 verify-skill explore journey.

### 2026-12-11 — S19-T4 Verify-skill explore journey (done, BLOCKED-HARNESS interim)

What changed: `.claude/skills/verify/features/explore.md` records the discovery journey (full ISIN, fragments, empty-state reset, coverage preview, checked window) and the verify skill index points to it.

Harness verdict: BLOCKED-HARNESS. No browser tools resolve in this driver session (catalog searches for browser and navigation tools returned no items), so the browser-pane journey was not driven and is not claimed. Interim evidence, labelled as such in `docs/sprint-evidence/sprint-19/t4.txt`: the verify-skill launcher started the fixture-served app and `doctor.sh` exited 0 (page, status and universe PASS for 10 fixture securities), and the Playwright discovery spec passed all 9 tests driving the same steps in Chromium. The coordinator gate can rerun the browser journey where browser tools resolve.

Next: exit checks, deslop and no-comments audits, PR.

### 2026-12-11 — Exit checks and audits (owner, pre-gate)

Full check set at the code-ready head recorded in `docs/sprint-evidence/sprint-19/checks.txt`: lint, 114 engine tests, pytest, ruff check, ruff format check, 82 e2e tests, and check-data on the fixture dataset (10 securities, 0 failures) all exit 0. Deslop and no-comments ran as a labelled author audit because the nested reviewer spawn was refused (depth limit); record in `deslop.txt`, 0 deletions, 0 code edits. The contracts, interrogate and swarm exit boxes stay unticked for the coordinator gate, as does the verified status. The real-surface box stays unticked at owner level: the explore journey is proved by doctor exit 0 plus Chromium e2e as labelled interim evidence under BLOCKED-HARNESS (T4), pending a browser-pane run where browser tools resolve.

/bro: You can now find an investment by typing its ISIN, not just its ticker or name, on the investments our data actually carries an ISIN for. I checked our data provider carefully first and it does not hand us ISINs at all today, so I only recorded the three ISINs I could verify against the provider itself (QQQ, Apple and the S&P 500 ETF in the test data) and left everything else blank rather than guessing codes. When you search, results now show the ISIN when we have one, and if nothing matches the page tells you plainly that some investments have no ISIN on file and offers a one-click reset back to the popular picks. While you browse results, before you commit to a choice, a small preview shows how far back the price history goes, whether our total-return check is on file for it, how much dividend tax is taken, and whether it pays dividends out or rolls them up. Older data files without ISINs still work exactly as before.

### 2026-12-11 — PR opened (owner handoff)

PR opened ready, stacked on `redesign/sprint-18`: https://github.com/ashcx/sg-investing-v1/pull/21. Owner work stops here. The contracts, interrogate and swarm exit boxes and the verified status stay with the coordinator gate.

### 2026-12-11 — Gate fix round 1 (empty-state axe defect, done)

What changed: the search no-match state put its message and reset button inside the `role=listbox` element, which axe flags as critical `aria-required-children` because a button is not an allowed listbox child, and left `aria-expanded=true` on an empty list. The empty state is now a sibling panel outside the listbox with the same styling, the listbox stays hidden whenever it has no options, and `aria-expanded` reflects actual listbox visibility. Two axe scans joined `tests/e2e/accessibility.spec.mjs` through the existing `expectNoSeriousViolations` helper, one for the open dropdown and one for the no-match state, so this class cannot regress silently.

Evidence `docs/sprint-evidence/sprint-19/fix1.txt`: adversary script clean on both the fixture and real-data serves after the fix (critical violation on both before), lint exit 0, 114 engine tests pass, pytest 99 passed, ruff check and format clean, check-data fixture 10 securities 0 failures, e2e 84 passed. Deslop and no-comments ran as a labelled author audit (nested spawn refused, depth limit), recorded in `fix1.txt`. No test was weakened. The contracts, interrogate and swarm boxes and the verified status stay unticked for the coordinator gate, and the real-surface T4 browser-journey box stays coordinator-owned: no browser-pane journey was driven here and none is claimed.

### 2026-12-11 — Coordinator gate verdict

Gate ran interrogate (A no findings valid with live probe and Luhn fuzz; B one critical a11y finding), swarm lanes (gates 7/7, journeys e2e 82, failures 5/5), with arena not triggered (fix shape prescribed by the axe repro). G1 empty-state listbox violation fixed (`6fcdb779`) with open-dropdown and no-match axe scans added; coordinator rerun of the adversary axe script is clean on fixture and real-data serves (listbox hidden, aria-expanded false). Real-data preview honesty, ISIN boundary rejection, and old-file parity all verified. Full record: `docs/sprint-evidence/sprint-19/interrogate.md`. Report: `docs/sprint-evidence/sprint-19/report.md`. Status set to verified by the coordinator.
