---
sprint: 25
name: answer-first-hierarchy
status: verified
tier: L
detail: full
depends_on: [23]
pr: "https://github.com/ashcx/sg-investing-v1/pull/32"
---

# Sprint 25 — Answer-first visual and content hierarchy

## Goal

The result reads answer-first at every width: the worth figure is the largest, first thing seen; the subject (fund, amount in, dates) supports it in plain lines instead of one long sentence; and the visual failures the UI interrogate proved — unreadable Compare withholding column, distorted fixed-height charts, stale results at full strength, an unlabelled preset answer, a 173px phone header — are fixed as layout contracts, not one-off nudges.

Text-rendering analysis behind this sprint (measured at the landed head, fixture): `result-card.js:17-27` builds the headline as a single sentence with only the value bolded (`.headline` 18.4px/400 at 320px, `styles.css:150`) — *smaller* than plain H2s (20px), so the answer loses to secondary headings. Long fund names and dates bury the figure mid-sentence ("S$10,000 put into iShares Core S&P 500 in Dec 2016 would be worth S$33,415 on 10 Dec 2026."). The gain line and facts then repeat the pattern at lower contrast. The fix is a decomposed hierarchy: value first and largest, subject line second, gain third — frozen as a contract in T1 before any view consumes it.

## Entry criteria

- [x] Landed code on `main` (PRs 25–30 merged; Sprint 24's human gates do not block UI work, its agent scope landed in PR #29).
- [x] Cold-start setup done per `AGENTS.md` bootstrap (`npm ci`, `python3 -m venv .venv`, `.venv/bin/pip install -e ".[dev,market-data]"`) — Verify commands fail without it and no sprint file may assume it.
- [x] Baseline recorded: `npm run lint` exit 0 and `npm test` pass at the base head (dry-run 2026-12-13). Optional before-state reference on this host only (not an entry requirement, never committed): interrogate screenshot matrix `/tmp/opencode/uiA/shots/` (80 captures).
- [x] Verify skill journeys named at entry: what-if, compare, portfolio, freshness — see `.claude/skills/verify/features/`.

## Depends on

Sprint 23 provides the landed production app. Sprint 24 provides the browser-matrix harness (`PLAYWRIGHT_MATRIX=1`) used for width evidence.

## Tasks

- [x] **S25-T1 — Headline hierarchy contract, prototyped and arena-judged** (route: investigation, strongest)
  - Files: `docs/architecture.md` (presentation contract, §5 area; may write); scratch prototypes under `/tmp/opencode/`; `frontend/app/result-card.js`, `compare-result.js`, `portfolio-results.js` (read only during prototyping)
  - Shape: 2–3 decomposed candidates driven on the fixture app at 320/768/1280 — e.g. (a) value-led stack: big value line, subject line, gain line; (b) subject-led with value inline but ≥1.5× size/weight; (c) two-line sentence with line-break before the value. Arena with Muse Ember 1.1 (free) judges on scanability at 320px, AT `textContent` coherence (the live-slot announcer reads `.headline`), and monthly-mode completeness (starting lump must appear in the subject). Winner frozen in `docs/architecture.md` before T2 consumes it, including the announcer invariant: either a single `.headline` container holding all announcement text with separators, or a specified new announcer source in `live-slot.js` (today `live-slot.js:109` reads `.headline` textContent via whitespace-collapse only — a value outside `.headline` would never be announced, and sibling spans concatenate without separators). Non-result `.headline` consumers (what-if error card `views/what-if.js:19`, portfolio empty `views/portfolio.js:195`, compare unavailable `compare-result.js:40`) stay outside the result announcer's first-match path by design.
  - Accept: **Given** a monthly result with a starting lump, **when** the winning contract renders in scratch, **then** the lump, fund, and dates all appear outside the collapsed assumptions, the value is the largest text in the result, and the accessible text reads in subject→value→date order.
  - Verify: scratch probe assertions per candidate (computed font-size ranking: value > subject > gain; announcer text equals subject→value→date order) saved to evidence, plus arena record and screenshots at 320/768/1280; `npm run e2e` → exit 0 on the untouched base is base-health only, not the T1 gate. No product code lands from T1.
  - Evidence: `docs/sprint-evidence/sprint-25/t1.txt`
- [x] **S25-T2 — Answer-first result presentation (What if, Compare, Portfolio headlines)** (route: feature)
  - Files: `frontend/app/result-card.js`, `frontend/app/compare-result.js`, `frontend/app/portfolio-results.js`, `frontend/app/live-slot.js` (announcer invariant may-write), `frontend/styles.css` (may write); `tests/e2e/` text assertions updated to the frozen contract (may write)
  - Accept: **Given** any completed result, **when** it renders, **then** the worth figure is the largest text in the result block at 320px and 1280px, the subject (fund + how money went in + dates) reads as its own line(s), and the gain line follows the value — in all three modes (once, monthly with lump, compare-multi, portfolio total). The live-slot announcer text for one recalculation is asserted equal to the frozen subject→value→date order (T1 invariant), including when the value sits in its own element.
  - Verify: `npm run e2e` → exit 0; screenshots at 320/390/768/1280/1440/200%-zoom in evidence showing hierarchy order. Live check: verify-skill what-if journey on fixture, headline text and sizes recorded.
  - Evidence: `docs/sprint-evidence/sprint-25/t2.txt`
- [x] **S25-T3 — Mobile type hierarchy inversion corrected** (route: bug-fix)
  - Files: `frontend/styles.css`, `frontend/app/views/portfolio.js` (entries heading), `frontend/app/views/about.js` if present (may write)
  - Accept: **Given** 320px width, **when** What-if result and Portfolio sections render, **then** the result headline is strictly larger than every plain H2 on the page (≥20px), verified by computed-style measurement in the driven browser, not by reading CSS.
  - Verify: probe output (computed font-size/weight per heading) in evidence; `npm run e2e` → exit 0.
  - Evidence: `docs/sprint-evidence/sprint-25/t3.txt`
- [x] **S25-T4 — Stale-result and preset signalling made visual** (route: feature)
  - Files: `frontend/app/live-slot.js`, `frontend/styles.css`, `frontend/app/views/what-if.js`, `frontend/app/views/compare.js` (may write)
  - Shape: previous-result state gets visual de-emphasis beyond the banner text (dim/desaturate; chart and data table inert while stale — the text label alone proved insufficient: stale chart/table rendered at opacity 1 with full interactivity, and a removed Compare fund stayed listed). Initial preset state (pre-filled fund/amount/dates with a computed answer) carries an "Example — change any field" label until the user edits.
  - Accept: **Given** an invalid edit after a good result, **when** the previous result shows, **then** computed opacity < 1 (or equivalent inert treatment) is measured and the stale numbers are not pointer/keyboard reachable as current; **given** a virgin landing, **then** the preset is labelled an example in rendered text.
  - Verify: Playwright probe (computed style + inert/visibility assertions) + screenshots; `npm run e2e` → exit 0.
  - Evidence: `docs/sprint-evidence/sprint-25/t4.txt`
- [x] **S25-T5 — Chart geometry contract** (route: bug-fix)
  - Files: `frontend/app/chart.js`, `frontend/styles.css` (may write); `tests/e2e/` chart-table spec (may write)
  - Shape: height scales with width (aspect-ratio or `min(260px, ~55vw)` floor) instead of fixed 260px at every width (aspect swung 0.38→2.33); tick selection guarantees ≥4 non-overlapping x labels including both endpoints at 320px (today: only 2019/2024, endpoints unlabelled; overlap at 160px); chart data table fits 320px (all columns visible) or scrolls with a visible affordance — today the third column clips silently in a 2,256-row dump.
  - Accept: **Given** widths 320/390/768/1280 and 160px zoom emulation, **when** the chart renders, **then** aspect stays within the frozen band, ≥4 endpoint-inclusive non-overlapping ticks are measured, and no data-table column is clipped without a scroll affordance.
  - Verify: measurement probe output + screenshots per width; `npm run e2e` → exit 0.
  - Evidence: `docs/sprint-evidence/sprint-25/t5.txt`
- [x] **S25-T6 — Compare withholding cell becomes a token plus footnote** (route: bug-fix)
  - Files: `frontend/app/compare-result.js`, `frontend/styles.css` (may write)
  - Shape: the per-row sentence ("0% dividend withholding in this simple model for a London listing. The country the dividend income comes from is not stored, so it is unknown here.") collapses to a short token in the cell (e.g. `0%*`, `30%*`) with one shared footnote under the table; stacked-mode label never narrower than its longest word (today 26px at 320px, breaking "withholding" mid-word; 119px×421px prose tower at desktop). Also fixes the 950–1050px band where the last column sat half off-screen with no scroll hint.
  - Accept: **Given** Compare at 320/768/1000/1280, **when** the table renders, **then** no cell exceeds two lines of prose, row heights stay within 2× the numeric columns, the withholding sentence appears exactly once per table, and no column is clipped without an affordance at any probed width.
  - Verify: measurement probe + screenshots; `npm run e2e` → exit 0.
  - Evidence: `docs/sprint-evidence/sprint-25/t6.txt`
- [x] **S25-T7 — Header, tablet widths, dropdown viewport, loading state** (route: feature)
  - Files: `frontend/styles.css`, `frontend/index.html`, view files for combobox/loading states (may write)
  - Shape: one compact header treatment ≤480px (~110px total; today 173px with freshness wrapping below brand and two mid-range shifts); tablet form/control widths capped (~≤420px) or 2-column layout brought down to ~720px (today 694px inputs at 768px until a cliff at ~920px); combobox placeholder shortened and listbox height capped to remaining visual viewport at 320px (today 194px below the fold, placeholder truncating to "…or ISI"); loading state reserves layout height approximating the loaded page with `aria-busy` on main (today one line, then a ~1,800px jump). Zoom-200%-on-320px (160 CSS px) stacking included: label-above-value below ~200px, brand on one line. Owners: loading state is `loading()` in `frontend/app/ui.js:8` (called from `main.js`); combobox dropdown bounds are `frontend/app/combobox.js`.
  - Accept: **Given** 320/768/1000px and 160px zoom emulation, **when** each state renders, **then** header height, control widths, dropdown bounds, and loading height are measured within the frozen bands above; page still has zero horizontal overflow.
  - Verify: measurement probe output per width/state; `npm run e2e` → exit 0.
  - Evidence: `docs/sprint-evidence/sprint-25/t7.txt`
- [x] **S25-T8 — Contract docs aligned and evidence matrix captured** (route: feature)
  - Files: `docs/architecture.md` (may write), `docs/sprint-evidence/sprint-25/` (evidence)
  - Shape: presentation contract in architecture matches the shipped DOM (headline structure, withholding footnote, chart rules, stale/preset signalling); no engine or oracle change — this sprint changes presentation only, stated explicitly in the doc edit. Docs checker rerun.
  - Accept: **Given** the doc edit, **when** a cold reader compares architecture text with the driven app at 320 and 1280, **then** every presentation claim matches rendered behaviour.
  - Verify: `python3 docs/sprint-evidence/sprint-22/check_docs.py` → `RESULT: PASS` (hygiene gate only — it does not prove behaviour); claim-by-claim DOM checklist at 320/1280 mapping each architecture presentation claim to a driven-app observation or screenshot, in evidence; before/after screenshot pairs named in evidence.
  - Evidence: `docs/sprint-evidence/sprint-25/t8.txt`

## Exit criteria

- [x] Every task ticked with evidence, and the Log has an entry for each, including a plain-language `/bro` paragraph for the sprint.
- [x] Checks: `npm run lint && npm test && .venv/bin/python -m pytest -q && npm run e2e && npm run check-data -- tests/fixtures/dataset` → pass at the sprint head, exact result recorded in `docs/sprint-evidence/sprint-25/checks.txt`.
- [x] Real surface driven: verify-skill journeys (what-if, compare, portfolio, freshness) at 320/768/1280 on the fixture app, captures saved and named in the Log.
- [x] Contracts preserved: no engine maths, data shape, or storage change; presentation contract in `docs/architecture.md` updated in the same PR; live-slot announcer text remains coherent (asserted in e2e).
- [x] deslop and no-comments passed on the diff, output saved to `docs/sprint-evidence/sprint-25/deslop.txt`.
- [x] Interrogate completed, `docs/sprint-evidence/sprint-25/interrogate.md` saved with a verdict.
- [x] Swarm live lanes passed at the sprint head: layout-matrix lane (widths/zoom), presentation lane (headline contract), regression lane (e2e + unit) each observed green with output in `checks.txt`.
- [x] PR opened ready stacked on `plan/uiux-sprints-25-27` (#32), CI observed green at the head (javascript, python, workflows pass), URL recorded here and in `TODO.md`.

## Out of scope

Interaction semantics (combobox commit, focus, errors, live regions) — Sprint 26. Copy/flow polish (search ranking, preview trim, portfolio first-run, import template, About) — Sprint 27. Any engine, oracle, data-pipeline, or dataset change.

## References

- UI interrogate evidence (2026-12-13): visual lane 15 findings with 80-shot matrix `/tmp/opencode/uiA/shots/` (host-local reference, not committed); content lane 13 findings; screenshots spot-verified by coordinator (320px Compare mid-word break, 1280px withholding tower, mobile preset landing).
- Headline construction: `frontend/app/result-card.js:17-27`; `.headline` `frontend/styles.css:150`; announcer dependency `frontend/app/live-slot.js:109`.
- Sprint 24 browser matrix: `playwright.config.js` `PLAYWRIGHT_MATRIX=1` projects.

## Log

### 2026-12-13 — Planning

Plan mode only; no code. Baseline dry-run at landed lineage: `npm run lint` exit 0, `npm test` pass (Sprint 24 records: e2e 171 pass at the same frontend). Tier L: user-facing interaction and presentation contract change across all views. Condensed from 28 interrogate findings (15 visual + 13 content) into this sprint plus Sprints 26–27. Default applied: decomposed headline candidates decided by arena prototype (T1), not by author preference; recorded in `Todo/attention.md`.

### 2026-12-13 — Execution (T1–T8)

Worked on `redesign/sprint-25` off `plan/uiux-sprints-25-27` (75de39f7) in `/tmp/opencode/sg-s25`. Entrypoint user authorized swarm/arena gates per sprint, overriding the older main-instance-only wording for this program.
Baseline measured at base head before edits: lint exit 0, unit pass, `npm run e2e` 171 passed, pytest pass.
T1 arena: candidate C dropped out (credit limit). Cross-judge scored A vs B 27–23 (verdict in evidence t1.txt). Winner A frozen in `docs/architecture.md` §5, with B grafts (no-lump monthly wording verbatim; B-style probe assertions in the new spec).
T2–T7 implemented per evidence files t2–t7. One measured mid-flight defect fixed in-sprint: width-driven chart height caused a ResizeObserver-loop console error (18 tests red); redraws now defer to rAF with a 4px deadband, suite green after.
T8 docs aligned; docs checker RESULT: PASS.
Checks at head in `checks.txt`; swarm lanes and interrogate run on the committed head before the exit box is ticked.
`/bro` — Your result now opens with the money figure big enough to spot first. The sentence that backs it up sits underneath in smaller type, so you can scan the answer before reading how we got it. Old figures left on screen while you edit now look faded and stop responding, and the example figures you land on are labelled as an example until you change something.

### 2026-12-13 — Exit gate

Interrogate round 1 (6 findings) and round 2 (4 remaining) reproduced on the driven app; fixes and verdicts in `interrogate.md`. Swarm lanes at 1c4ba6a9: regression PASS, layout PASS (mandated run 47 passed; optional webkit matrix chart measurement was a test-side null wait, fixed with a visibility wait), presentation ISSUES 2 (preset cross-view return and extreme-amount overflow; both fixed and covered by specs). Full suite at exit head: 180 passed (checks.txt).
