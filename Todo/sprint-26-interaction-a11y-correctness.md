---
sprint: 26
name: interaction-a11y-correctness
status: verified
tier: L
detail: full
depends_on: [25]
pr: "https://github.com/ashcx/sg-investing-v1/pull/33"
---

# Sprint 26 — Interaction and accessibility correctness

## Goal

What the user types, tabs through, and hears matches what the app computed: combobox text commits or reverts instead of silently diverging from the result, focus survives re-renders, field errors are programmatically associated and announced, live regions speak once per event, dates render in en-SG format through one control, and every target meets 44px. Axe already reports zero violations — this sprint fixes what axe cannot see, proven by keyboard/AX-tree probes.

## Entry criteria

- [x] Sprint 25 verified, its headline contract frozen (announcer text shape is an input here).
- [x] Cold-start setup done per `AGENTS.md` bootstrap (`npm ci`, venv + `.[dev,market-data]`); every Verify command assumes it.
- [x] Baseline recorded: keyboard probe results from the 2026-12-13 interrogate (blur-commit 5/5 `CHANGED=false`, focus→BODY on re-render, `aria-invalid=""` exposing `invalid=false` via CDP AX tree). Probe scratch under `/tmp/opencode/uiB2/` on that host is optional reference only, not an entry requirement; T1–T4 probes are re-derivable from the Accept lines.
- [x] Root causes located: `frontend/app/plan-form.js:84` and `frontend/app/month-picker.js:75` use `toggleAttribute('aria-invalid', …)`, which sets the empty string (exposes false) instead of `"true"`. Combobox behaviour lives in `frontend/app/combobox.js` (consumers: `investment-picker.js`, `compare-picker.js`, `portfolio-form.js`) — `plan-form.js` imports no combobox.

## Depends on

Sprint 25 (headline/announcer contract). No data or engine dependency.

## Tasks

- [x] **S26-T1 — Combobox commit semantics** (route: bug-fix)
  - Files: `frontend/app/combobox.js` (lead — input/preview/status built at lines 39–44, 65, 77; no blur handler exists today), `frontend/app/investment-picker.js`, `frontend/app/compare-picker.js`, `frontend/app/portfolio-form.js` (consumers); `tests/e2e/` combobox specs (may write)
  - Shape: on blur, an exact unique match commits; otherwise the typed text reverts to the committed value with an announcement ("Pick ‘X’ from the list"). Enter with no active descendant is a no-op (today it silently commits result #1). While text is uncommitted, the input carries `aria-invalid="true"`. ArrowDown+Enter and chip paths unchanged.
  - Accept: **Given** typed exact text followed by Tab, **when** focus leaves, **then** the result headline names the typed security (commit) — and given non-matching text + Tab, the field reverts to the committed security with the announcement measurable in the live region; **given** typed text + Enter with nothing highlighted, the committed security is unchanged.
  - Verify: Playwright keyboard probe covering the five interrogate cases (`DBS`, `dbs`, full name, `Nasdaq 100`, gibberish) → commits/reverts as specified; `npm run e2e` → exit 0.
  - Evidence: `docs/sprint-evidence/sprint-26/t1.txt`
- [x] **S26-T2 — Focus survives re-render** (route: bug-fix)
  - Files: `frontend/app/live-slot.js`, `frontend/app/views/portfolio.js`, `frontend/app/portfolio-results.js` (may write)
  - Shape: result re-renders (pending and settled) never drop focus to BODY — preserve the focused node where the subtree is reused, or restore focus to the equivalent control (same labelled action) after render. Portfolio row Delete/Undo paths move focus to a named survivor (status line or form heading), matching the deliberate Compare-remove→combobox pattern already in the app.
  - Accept: **Given** focus on “Show data table”, the “How we worked this out” summary, or the chart stage, **when** an upstream edit triggers pending then settled renders, **then** `document.activeElement` is the same or equivalent control at every sampled instant, never BODY; same probe for Portfolio Delete→Enter.
  - Verify: keyboard probe with focus sampling at 0/200/pending/settled offsets; `npm run e2e` → exit 0.
  - Evidence: `docs/sprint-evidence/sprint-26/t2.txt`
- [x] **S26-T3 — Error association repaired end to end** (route: bug-fix)
  - Files: `frontend/app/plan-form.js`, `frontend/app/month-picker.js`, `frontend/app/combobox.js` (portfolio combobox `aria-describedby` — none exists today), `frontend/app/portfolio-form.js`, `frontend/app/views/portfolio.js` (may write)
  - Shape: replace `toggleAttribute('aria-invalid', …)` with explicit `"true"`/removal at both located sites (and any further sites found by grep at entry); Amount/Starting-amount validation refreshes on input, not only on mode-switch; Portfolio combobox gets `aria-describedby` to its symbol error; empty submit moves focus to the first invalid field or fires an alert summary. Starting-amount sets `aria-invalid` like Amount (today never set).
  - Accept: **Given** Amount=0 typed with no mode switch, **when** the AX tree is inspected, **then** the field error is visible, `aria-invalid="true"` exposes `invalid=true`, and `aria-describedby` resolves; **given** Portfolio empty submit via keyboard, **when** the submit completes, **then** focus lands on the first invalid control and every invalid field exposes `invalid=true`.
  - Verify: probe output including AX-tree lines; axe rerun 0 violations; `npm run e2e` → exit 0.
  - Evidence: `docs/sprint-evidence/sprint-26/t3.txt`
- [x] **S26-T4 — One announcement per event** (route: bug-fix)
  - Files: `frontend/app/live-slot.js`, `frontend/app/chart.js` (`.chart-readout` at lines 110/157/173), `frontend/app/combobox.js` (status/preview at line 77) (may write)
  - Shape: exactly one live-region change per calculation (previous-label, announcer, chart readout currently produce up to three states including a transient empty readout); invalid input stops firing two competing status texts; invalid→empty transitions announce the changed guidance (today: silence); combobox announces the settled query only, not per-keystroke identical preview text.
  - Accept: **Given** one Amount edit 10000→2500, **when** live-region mutations are observed, **then** exactly one announcement fires carrying the new headline; **given** Amount 0→empty, **when** the guidance changes, **then** one announcement fires; **given** typing `dbs`, **when** the query settles, **then** preview/status mutations occur only for the settled query.
  - Verify: MutationObserver probe counts per scenario in evidence; `npm run e2e` → exit 0.
  - Evidence: `docs/sprint-evidence/sprint-26/t4.txt`
- [x] **S26-T5 — Date entry: en-SG format, one stop, no silent conventions** (route: feature)
  - Files: `frontend/app/month-picker.js`, `frontend/index.html`, `frontend/styles.css`, `docs/architecture.md` §5 Dates (may write — rendering-only change; month-picking meaning unchanged, so no engine/oracle edits)
  - Shape: exact-date fields render `dd/mm/yyyy` (en-SG) instead of US `mm/dd/yyyy` under month-name pickers (set input locale/`lang` and verify in Chromium rendering, not just attribute presence); one Tab stop per date field (custom segmented input or single text field with mask — owner prototypes, native segments cost 4 presses each, 31 presses to the chart today); resolved day stated in the summary ("From 1 Jun 2020" / "To 31 Jan 2024" — today month-picking silently means 1st vs month-end); out-of-range clamping announced with a repair action, reusing the before-data warning pattern ("Use Jan 2018 as the start") instead of silent revert to `max`.
  - Accept: **Given** the fixture app at 320px, **when** a keyboard user tabs the date path, **then** each date field is one stop, the rendered format parses unambiguously as en-SG, picking Jun 2020 / Jan 2024 shows the resolved exact days, and typing a future To date produces the clamp announcement with its repair action visible; architecture §5 Dates rendering bullet is rewritten in the same PR to match (month-picking meaning unchanged).
  - Verify: keyboard probe (press counts) + screenshots; `npm run e2e` → exit 0.
  - Evidence: `docs/sprint-evidence/sprint-26/t5.txt`
- [x] **S26-T6 — Tap targets reach 44px** (route: bug-fix)
  - Files: `frontend/styles.css` (may write)
  - Shape: popular/quick-add chips 40px→≥44px height; `?` hint toggles 24px, Compare remove `×` 30px, combo-reset 27px, Advanced summary 37px → hit areas ≥44px; Reinvest checkbox row ≥44px tall with the input itself ≥24px (today 22px, below the WCAG 2.2 AA floor). Visual size may stay compact where padding carries the hit area.
  - Accept: **Given** 390px width, **when** bounding boxes are measured, **then** every interactive element on What-if/Compare/Portfolio is ≥44px in both dimensions or carries a documented ≥44px hit area via its label/padding; checkbox input ≥24px.
  - Verify: measurement probe table in evidence; `npm run e2e` → exit 0 (layout specs at 320–1440 unaffected).
  - Evidence: `docs/sprint-evidence/sprint-26/t6.txt`
- [x] **S26-T7 — Keyboard/AX regression specs added** (route: feature)
  - Files: `tests/e2e/` (new spec, may write)
  - Shape: durable specs for blur-commit/revert, focus retention across pending+settled, error association (attribute-level, since axe is blind to it), and single-announcement counting — the probes from T1–T4 converted to specs so the gate regressions cannot recur silently. Abbreviated when announcing.
  - Accept: **Given** the new spec on the sprint head, **when** run, **then** all cases pass; **given** the spec against the base head (scratch), **then** T1–T4 cases fail — proving the specs test the behaviour, not the harness.
  - Verify: `npm run e2e` → exit 0 including the new spec; base-head failure output saved.
  - Evidence: `docs/sprint-evidence/sprint-26/t7.txt`

## Exit criteria

- [x] Every task ticked with evidence, and the Log has an entry for each, including a plain-language `/bro` paragraph for the sprint.
- [x] Checks: `npm run lint && npm test && .venv/bin/python -m pytest -q && npm run e2e && npm run check-data -- tests/fixtures/dataset` → pass at the sprint head, exact result recorded in `docs/sprint-evidence/sprint-26/checks.txt`.
- [x] Real surface driven: keyboard-only journeys (first result, monthly switch, compare add/remove, portfolio entry/delete, import preview) on fixture plus axe across the eight interrogate states, output in evidence.
- [x] Contracts preserved: no engine/data/storage change; architecture §5 Dates bullet updated with T5 (rendering only); Sprint 25 headline contract intact (announcer still single-sourced); hybrid previous-result semantics unchanged apart from focus/announcement mechanics.
- [x] deslop and no-comments passed on the diff, output saved to `docs/sprint-evidence/sprint-26/deslop.txt`.
- [x] Interrogate completed, `docs/sprint-evidence/sprint-26/interrogate.md` saved with a verdict.
- [x] Swarm live lanes passed at the sprint head: keyboard lane, AX/announcement lane, regression lane each observed green with output in `checks.txt`.
- [x] PR opened ready stacked on Sprint 25 (#33), CI observed green at the head (javascript, python, workflows pass after CI-regression fix a9d15411), URL recorded here and in `TODO.md`.

## Out of scope

Visual hierarchy and chart/table layout (Sprint 25). Search ranking, preview copy, portfolio first-run/import discoverability, About layout (Sprint 27). Screen-reader testing with real AT remains human-deferred (Sprint 24 kit).

## References

- Accessibility interrogate rerun (2026-12-13): findings 1–10 with probes `/tmp/opencode/uiB2/`; axe 0 violations across 8 states; CDP AX-tree proof of `invalid=false`.
- Root-cause sites: `frontend/app/plan-form.js:84`, `frontend/app/month-picker.js:75` (`toggleAttribute('aria-invalid', …)`).
- Focus-loss sites: result subtree replacement under `frontend/app/live-slot.js`; Portfolio delete in `frontend/app/views/portfolio.js`.

## Log

### 2026-12-13 — Planning

Plan mode only; no code. Tier L: user-facing interaction semantics across all views, but no engine/data contract change. Compressed from the a11y lane's 10 findings; tap-target and date-control items folded in from the visual/content lanes where they are interaction properties. Default applied: T5 input mechanism (custom segmented vs masked text) is an owner prototype call at entry, judged by the one-stop + en-SG-rendering acceptance, recorded in `Todo/attention.md`.

### 2026-12-13 — Execution (T1–T7)

Worked on `redesign/sprint-26` stacked on `redesign/sprint-25` (8c57e44d). Entry: Sprint 25 verified (PR #32, CI green); baseline = the 2026-12-13 interrogate keyboard/AX probes cited in the sprint file, re-derived as specs in T7 (all 10 fail at the Sprint 25 tip, pass at this head). Root-cause sites confirmed by grep and replaced (no `toggleAttribute('aria-invalid')` remains).
T5 mechanism call: month/year selects kept as quick pickers with the bound reduced to one Tab stop (ArrowRight transfer), exact day as dd/mm/yyyy text; see t5.txt.
Evidence t1–t7 in `docs/sprint-evidence/sprint-26/`. Checks in checks.txt. Swarm lanes and interrogate run on the committed head before exit ticks.
`/bro` — Typing a fund name and tabbing away now either keeps that fund or puts your previous choice back and tells you why. Using the keyboard, your place is kept when results redraw instead of jumping to the top of the page. Mistakes under fields are properly linked to the box they belong to, you only hear one announcement per change, dates are typed day-first with the exact day spelled out, and every button is big enough to tap comfortably.

### 2026-12-13 — Exit gate

Swarm lanes at c2e32c3d: keyboard PASS (29 passed sample + manual Tab walk), regression PASS, AX/announcement ISSUES (chart-stage focus, unannounced date errors, transient BODY, Escape semantics). Interrogate rounds 1-2 with repro fixes in a83cada6 and the exit commit; verdicts in interrogate.md. Full suite green at exit head (checks.txt).
