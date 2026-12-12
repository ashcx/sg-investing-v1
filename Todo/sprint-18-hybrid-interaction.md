---
sprint: 18
name: hybrid-interaction
status: verified
tier: L
detail: full
depends_on: [15, 17]
pr: "https://github.com/ashcx/sg-investing-v1/pull/20"
---

# Sprint 18 — Hybrid interaction: previous-state protection and exact dates

## Goal

Auto-recalculation stays, but a pending or failed edit never masquerades as a current result: the previous result stays visible, labelled with its original inputs and the reason it is stale, until a new calculation succeeds. Date entry supports exact days synced with the month pickers. Monthly-only recurrence, max-four compare, and SGD-only output remain as decided.

## Entry criteria

- [x] Sprint 15 and Sprint 17 verified on the integrated stack, including live-slot scheduling and portfolio entry states.
- [x] Baseline recorded: current auto-recalc behaviour evidenced for pending, error, and exact-date cases on the integrated head (what the live slot shows today when a recalculation is in flight or fails).

## Depends on

Sprint 15 provides the integrated app, routes, and live-slot scheduling. Sprint 17 provides portfolio entry states and warning patterns to mirror.

## Tasks

- [x] **S18-T1 — Previous-result protection in the live slot** (route: feature)
  - Files: `frontend/app/live-slot.js`, `frontend/app/views/what-if.js`, `frontend/app/views/compare.js`, `frontend/app/messages.js`
  - Shape: Live-slot state machine gains explicit `previous` retention: every started request captures the last successful result plus its request identity (inputs snapshot). Pending renders previous labelled `Previous result — inputs changed` with original inputs; failure keeps previous labelled with the plain-language error; success replaces and clears the label. Stale responses still discarded by request identity.
  - Accept: **Given** a shown result, **when** an edit triggers a slow or failing recalculation, **then** the previous result remains visible under a Previous label naming its inputs, the error is stated plainly beside it, and on success the label clears with the new figures.
  - Verify: `npm run e2e` → exit 0, new pending/error retention specs pass
  - Evidence: `docs/sprint-evidence/sprint-18/t1.txt`
- [x] **S18-T2 — Exact-date entry synced with month pickers** (route: feature)
  - Files: `frontend/app/month-picker.js`, `frontend/app/plan-form.js`, `frontend/app/dates.js`, `frontend/app/state.js`, `frontend/app/views/what-if.js`, `frontend/app/views/compare.js`
  - Shape: One date state per bound (ISO `YYYY-MM-DD`) rendered by both a month/year picker and an exact date input. Month selection sets day 01 (current behaviour preserved); exact input sets any trading-range day. Month labels in headlines derive from the resolved ISO date, and requested-versus-resolved dates stay disclosed.
  - Accept: **Given** a mid-month exact start date such as 2019-03-15, **when** the user applies it in What-if and Compare, **then** the engine receives that exact date, the headline/resolved-period text shows it, and the month picker reflects the same month.
  - Verify: `npm run e2e` → exit 0, exact-date specs pass for both views
  - Evidence: `docs/sprint-evidence/sprint-18/t2.txt`
- [x] **S18-T3 — Previous-state protection for portfolio recomputation** (route: feature)
  - Files: `frontend/app/views/portfolio.js`, `frontend/app/calc.js`, `frontend/app/live-slot.js`
  - Accept: **Given** reconstructed holdings, **when** an entry edit or import confirmation triggers a failing recomputation, **then** previous holdings stay visible labelled Previous with the error named, and the stored list is never mutated by a failed recompute.
  - Verify: `npm run e2e` → exit 0, portfolio retention specs pass
  - Evidence: `docs/sprint-evidence/sprint-18/t3.txt`
- [x] **S18-T4 — Document retained simplifications in About** (route: feature)
  - Files: `frontend/app/views/about.js`, `docs/architecture.md`
  - Accept: **Given** the About view, **when** a user reads the assumptions, **then** monthly-only recurrence, max-four compare, and SGD-only output are stated plainly alongside explicit fees-only costs and the simple tax model.
  - Verify: `npm run e2e` → exit 0, About copy assertions pass
  - Evidence: `docs/sprint-evidence/sprint-18/t4.txt`
- [x] **S18-T5 — Verify hybrid journeys through the verify skill** (route: feature)
  - Files: `.claude/skills/verify/features/what-if.md`, `.claude/skills/verify/features/compare.md`, `.claude/skills/verify/features/portfolio.md` (extend as needed)
  - Accept: **Given** the fixture-served integrated app, **when** verify journeys cover pending retention, failed-edit retention, and an exact mid-month date in What-if and Compare, **then** rendered labels and resolved dates match the journey expectations with evidence saved.
  - Verify: `./.claude/skills/verify/doctor.sh http://127.0.0.1:4173/sg-investing-v1/` → exit 0
  - Evidence: `docs/sprint-evidence/sprint-18/t5.txt`

## Exit criteria

- [x] Every task ticked with evidence, and the Log has an entry for each, including a plain-language `/bro` paragraph for the sprint.
- [x] Checks: `npm run lint && npm test && .venv/bin/python -m pytest -q && npm run e2e` → pass, exact result recorded in `docs/sprint-evidence/sprint-18/checks.txt`.
- [x] Real surface driven: verify-skill pending/error-retention and exact-date journeys on the integrated app, captures saved and named in the Log. (Browser-pane driving was BLOCKED-HARNESS in this session; Playwright Chromium journeys are interim evidence, labelled in the Log and t5.txt.)
- [x] Contracts preserved: engine plan shapes and hash routes unchanged (UI-state change only), verified by existing engine suites passing unmodified and frozen-fixture totals unchanged.
- [x] deslop and no-comments passed on the diff, output saved to `docs/sprint-evidence/sprint-18/deslop.txt`. (Author audit, labelled: nested reviewer spawn refused.)
- [x] Interrogate completed, `docs/sprint-evidence/sprint-18/interrogate.md` saved with a verdict.
- [x] Swarm live lanes passed at the code-ready head: interaction lane, exact-date lane, and regression lane against Sprint 17 behaviour each observed green with output in `checks.txt`.
- [x] PR opened ready stacked on Sprint 17, CI observed green at the head, URL recorded here and in `TODO.md`.

## Out of scope

Explicit Calculate/Update mode (rejected in favour of the hybrid). Quarter/year recurrence UI. Native-currency result view. Compare beyond four securities.

## References

User decision record: `Todo/attention.md` (hybrid contract). Live-slot scheduling from Sprint 15: `frontend/app/live-slot.js`. Legacy explicit-contract decision: archived `Todo/sprint-9-user-experience-redesign.md`.

## Log

### 2026-12-11 — Planning

Outline expanded at entry. Tier L because the sprint changes the user-facing interaction contract across all views.

### 2026-12-11 — Entry: bootstrap and baseline

Status set to in-progress; TODO row 18 set to in-progress. Bootstrap: `python3 -m venv .venv && .venv/bin/pip install -e ".[dev,market-data]"` (Python 3.12.3, pip 24.0, pytest 9.2.0, ruff 0.17.7, pandas 3.1.2, yfinance 1.8.0, sg-investing 2.0.0 editable) and `npm ci` (85 packages, Node v22.23.2, npm 10.9.8, Playwright 1.65.2), recorded in `docs/sprint-evidence/sprint-18/baseline.txt`. Baseline probe (Playwright, exit 0) before any code change: pending keeps the previous headline visible dimmed via `is-loading` with `aria-busy=true` but no Previous label and no inputs named; a failed load replaces the whole slot with the problem alert and discards the previous result; no `input[type=date]` exists and engine dates are always formed as `from-01` / last-day-or-latest. Portfolio compute does not mutate entries, but a failed recompute replaces the previous result the same way. Evidence: `docs/sprint-evidence/sprint-18/baseline.txt`. Next: T1.

### 2026-12-11 — S18-T1 done

Live slot retains the last successful node under a Previous label naming its run-start inputs while pending, and beside the plain error on failure; success replaces it and clears the label. What-if and Compare wire labels and success tests. Evidence: `docs/sprint-evidence/sprint-18/t1.txt` (hybrid spec 3 passed, lint pass, npm test 113 pass). Next: T2.

### 2026-12-11 — S18-T2 done

Exact-day input synced with month pickers over one ISO state per bound in What-if and Compare; month picks keep their previous effective dates (From day 01, To month-end) and headlines show the exact resolved day when a mid-month day was requested. Evidence: `docs/sprint-evidence/sprint-18/t2.txt` (18 e2e passed across hybrid/what-if/compare). Next: T3.

### 2026-12-11 — S18-T3 done

Portfolio slot wired to the same retention (isGood ok, label naming its entries); failing recompute keeps previous holdings beside the plain error and does not mutate stored entries. Evidence: `docs/sprint-evidence/sprint-18/t3.txt` (new portfolio retention spec passed, portfolio suite 20 passed). Next: T4.

### 2026-12-11 — S18-T4 done

About states monthly-only recurrence, max-four compare, SGD-only output, explicit-fees-only costs and the simple tax model plainly; architecture section 5 records the hybrid contract. Evidence: `docs/sprint-evidence/sprint-18/t4.txt`. Next: T5.

### 2026-12-11 — S18-T5 done (interim evidence, browser harness blocked)

Doctor exits 0 on the fixture-served app. No browser-pane tools are exposed in this session, so the verify journeys are recorded BLOCKED-HARNESS with the Playwright hybrid specs (8 passed) as labelled interim evidence; journey files for What-if, Compare and Portfolio now carry the hybrid journeys. Evidence: `docs/sprint-evidence/sprint-18/t5.txt`. Next: exit checks, deslop/no-comments, PR.

### 2026-12-11 — Exit checks and /bro

Checks: lint pass, npm test 113 pass, pytest 92 pass, e2e 68 pass (`docs/sprint-evidence/sprint-18/checks.txt`). Engine and src diff is zero lines, so plan shapes, hash routes and frozen totals are unchanged. Deslop/no-comments ran as a labelled author audit after the nested reviewer spawn was refused (depth limit); it removed dead legacy-date tolerance and restating comments, then everything was re-run green (`docs/sprint-evidence/sprint-18/deslop.txt`). Interrogate and swarm boxes are deliberately not ticked; the coordinator gates.

/bro: Imagine you change your mind halfway through typing. Before, the screen would quietly swap your old answer for a loading spinner, or wipe it away entirely if something went wrong, so you could lose the numbers you were just reading with no sign they were out of date. Now the app keeps your last good answer on screen while it works out the new one, clearly marked "Previous result" with the choices behind it, and if the update fails the old answer stays put next to a plain explanation of what went wrong. You can also type an exact start day like 15 March 2019 instead of only picking a month, and the month picker updates to match. Nothing about the maths changed, and the same simple assumptions (monthly investing only, up to four comparisons, Singapore dollars only, fees only as entered) are now spelled out on the About page.

PR: https://github.com/ashcx/sg-investing-v1/pull/20 (ready, base `redesign/sprint-17`). CI observed green at head 44570f2b: javascript pass, python pass, workflows pass (run 48770380634). Status remains in-progress pending the coordinator interrogate/swarm gate; not set verified.

### 2026-12-11 — Gate fix round 1

Five verified gate defects fixed in small ordered commits on top of 3ee619e9 (snapshot inputs for the label race, idle retention beside the guidance, picker year sync for exact dates before the first picker year, plain inline error for a date that does not exist, transactional portfolio import), plus a labelled author-audit deslop commit after the nested reviewer spawn was refused. Adversary repros rerun before and after: gate18A race-label, idle-amount, idle-range and date-before-first probes and gate18-fail p1a/p3a/p5 now pass; the full gate18-fail spec passed 6 of 7 with p3b ending mid-assertion in that run and passing on rerun alone, recorded in the evidence. Full gates at the fix head: lint pass, npm test 113 pass, pytest 92 pass, ruff check and format pass, e2e 73 pass, fixture and real check-data 0 failures; evidence in `docs/sprint-evidence/sprint-18/fix1.txt`. The what-if headline-count-0 spec and the compare table-count-0 spec now assert the retention contract. Interrogate, swarm and contracts boxes deliberately not ticked; status remains in-progress pending the coordinator gate, not verified.

### 2026-12-11 — Coordinator gate verdict

Gate ran interrogate (2 adversaries; deepseek seat quota-replaced on Muse Ember, disclosed), swarm lanes (gates, journeys, failures), with arena not triggered (no contested fork; fixes prescribed by repros). Five verified defects (debounce-window label race, idle retention loss, picker year desync, silent invalid-date revert, non-transactional import) were fixed in round 1 and rerun clean by the coordinator: race-label 3/3 attempts agree, idle retains labelled headline, 2017 exact date stays synced with valid ISO after month pick, lint clean, npm test 113, e2e 73 passed. Full record: `docs/sprint-evidence/sprint-18/interrogate.md`. Report: `docs/sprint-evidence/sprint-18/report.md`. Status set to verified by the coordinator.
