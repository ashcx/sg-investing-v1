---
sprint: 21
name: accessibility-mobile
status: verified
tier: M
detail: full
depends_on: [17, 18, 19, 20]
pr: "https://github.com/ashcx/sg-investing-v1/pull/23"
---

# Sprint 21 — Accessibility and mobile evidence at all widths

## Goal

Every view is usable and legible at 320, 390, 768, 1280, and 1440 widths and at 200% zoom, with keyboard operation, accessible names, contrast, live-region announcements, reduced motion, and a chart data-table alternative evidenced by the committed axe, keyboard, and layout suites plus browser journeys.

## Entry criteria

- [x] Sprints 17, 18, 19, and 20 verified on the integrated stack, including portfolio entry states, hybrid retention, discovery preview, and tax surfacing.
- [x] Baseline recorded: current axe, keyboard, and layout suite results at each width plus 200% zoom, with every violation or overflow named before fixes.

## Depends on

Sprints 17–20 provide the final surfaces. Sprint 15 provides the e2e harness and axe helper.

## Tasks

- [x] **S21-T1 — Full-width layout pass including 200% zoom** (route: feature)
  - Files: `frontend/styles.css`, `frontend/app/views/`, `tests/e2e/layout.spec.mjs`
  - Accept: **Given** each view at 320, 390, 768, 1280, and 1440 widths and at 200% zoom, **when** the layout suite runs, **then** no horizontal page overflow occurs, tables stack or scroll inside their labelled containers with metric labels repeated, and the header, forms, and result cards remain legible and operable.
  - Verify: `npm run e2e` → exit 0, layout specs pass at all widths and zoom
  - Evidence: `docs/sprint-evidence/sprint-21/t1.txt`
- [x] **S21-T2 — Chart data-table alternative for What-if** (route: feature)
  - Files: `frontend/app/chart.js`, `frontend/app/views/what-if.js`, `frontend/app/result-card.js`
  - Accept: **Given** a What-if result with a chart, **when** the user toggles the data-table alternative by pointer or keyboard, **then** the same series values are reachable in a semantic table with date and close columns, and the chart itself carries an accessible summary without duplicating live-region chatter.
  - Verify: `npm run e2e` → exit 0, chart-table specs pass
  - Evidence: `docs/sprint-evidence/sprint-21/t2.txt`
- [x] **S21-T3 — Names, focus, contrast, live regions, and reduced motion** (route: bug-fix)
  - Files: `frontend/app/combobox.js`, `frontend/app/live-slot.js`, `frontend/app/messages.js`, `frontend/app/views/`, `frontend/styles.css`, `tests/e2e/accessibility.spec.mjs`, `tests/e2e/keyboard.spec.mjs`
  - Shape: Every interactive control has an accessible name tied to its visible label. Focus is visible and ordered, combobox and listbox ARIA states match visibility (Sprint 19 regression guarded), retention and error announcements use live regions without aria-busy suppression of outcomes, contrast meets WCAG 2.2 AA for text, and `prefers-reduced-motion` disables nonessential animation.
  - Accept: **Given** keyboard-only traversal of each view plus axe scans in dense states (open dropdown, no-match, pending retention, failed recompute, import preview), **when** the accessibility suite runs, **then** zero serious or critical violations are reported and every state change that matters is announced.
  - Verify: `npm run e2e` → exit 0, accessibility and keyboard specs pass with zero serious/critical violations
  - Evidence: `docs/sprint-evidence/sprint-21/t3.txt`
- [x] **S21-T4 — Accessibility evidence pack through the verify skill** (route: feature)
  - Files: `.claude/skills/verify/features/accessibility.md` (new), `.claude/skills/verify/SKILL.md` (index pointer if needed)
  - Accept: **Given** the fixture-served integrated app, **when** the accessibility journey runs at phone width with keyboard-only operation across views and dense states, **then** operable paths, announcements, and the chart table match the journey expectations with evidence saved. Screen-reader and physical-device results are recorded as agent evidence only, never as human acceptance.
  - Verify: `./.claude/skills/verify/doctor.sh http://127.0.0.1:4173/sg-investing-v1/` → exit 0
  - Evidence: `docs/sprint-evidence/sprint-21/t4.txt`

## Exit criteria

- [x] Every task ticked with evidence, and the Log has an entry for each, including a plain-language `/bro` paragraph for the sprint.
- [x] Checks: `npm run lint && npm test && .venv/bin/python -m pytest -q && npm run e2e` → pass, exact result recorded in `docs/sprint-evidence/sprint-21/checks.txt`.
- [x] Real surface driven: verify-skill accessibility journey at phone width with keyboard-only operation, captures saved and named in the Log.
- [x] Contracts preserved: behaviour and totals unchanged (presentation and semantics only), verified by existing journey specs and goldens passing unmodified except where a spec asserted the old inaccessible structure, with each such change recorded in the Log.
- [x] deslop and no-comments passed on the diff, output saved to `docs/sprint-evidence/sprint-21/deslop.txt`.
- [x] Interrogate completed, `docs/sprint-evidence/sprint-21/interrogate.md` saved with a verdict.
- [x] Swarm live lanes passed at the code-ready head: layout lane, keyboard/axe lane, and regression lane against Sprint 20 behaviour each observed green with output in `checks.txt`.
- [x] PR opened ready stacked on Sprint 20, CI observed green at the head, URL recorded here and in `TODO.md`.

## Out of scope

Physical-device testing by agents. WCAG certification claims. Sprint 24 human usability sessions.

## References

Legacy bar: archived `Todo/sprint-14-release-and-usability.md` US02 and `docs/ux-audit-2026-10-13/README.md` findings F05, F06, F10, F11 (on legacy `main` until cutover; see Sprint 22 runbooks). Sprint 19 axe regression pattern in `tests/e2e/accessibility.spec.mjs`. PR: https://github.com/ashcx/sg-investing-v1/pull/23 (stacked on `redesign/sprint-20`).

## Log

### 2026-12-11 — Planning

Outline expanded at entry. Tier M because surfaces gain semantics and layout fixes without contract changes.

### 2026-12-11 — Entry baseline (status in-progress)

- Bootstrap: `.venv` from `pip install -e ".[dev,market-data]"` (Python 3.12.3, pytest 9.2.0, ruff 0.17.7) and `npm ci` (Node v22.23.2, Playwright 1.65.2, axe 4.14.1), both exit 0. Versions in `docs/sprint-evidence/sprint-21/baseline.txt`.
- Baseline at 320/390/768/1280/1440: no page overflow and no axe violations in 35 view/state cells; open-dropdown and no-match dense states clean at 390/1280. At 200% zoom (halved CSS width), 384/640/720 clean, but 160/195 overflow in all 14 cells (skip link, fixed-minmax grids, min-width:auto grid items named in evidence).
- Dense violations named before fixes: serious `color-contrast` on the dimmed retained result in pending retention at 320/768 (`.slot.is-loading` opacity 0.55), `aria-busy="true"` on the polite live slot holding retained outcomes, import preview with no live announcement or focus change, unlabelled non-scrolling `.table-wrap` with `display:none` stacked headers, and a nested chart live readout. Evidence: `docs/sprint-evidence/sprint-21/baseline.txt`, `baseline-raw.txt`, `baseline-dense.txt`.
- Next action: T1 layout pass at all widths including 200% zoom.

### 2026-12-11 — S21-T1 done

- What changed: `frontend/styles.css` (skip-link max-width, `minmax(min(190/200px,100%),1fr)` fact/about grids, `min-width:0` on grid/flex children and form controls, `overflow-wrap:anywhere` on headings, single-column month/segment/tab rows and tighter panel padding under 240px, `.table-wrap` scrolls horizontally, stacked `thead` visually hidden instead of `display:none` so column headers stay in the accessibility tree); table wrappers in `compare-result.js`, `portfolio-results.js`, `entries-list.js` are now labelled focusable regions (`role="region"`, `tabindex="0"`); `WIDTHS` in `tests/e2e/support.mjs` expanded to 320/390/768/1280/1440 and `layout.spec.mjs` gained a 200% zoom cell per width/view (halved CSS width) plus a labelled-table-region test. No behaviour or totals changed.
- Verification: `npm run e2e -- tests/e2e/layout.spec.mjs` → 42 passed (exit 0), saved to `docs/sprint-evidence/sprint-21/t1.txt`. Accessibility, compare, and portfolio specs also pass at the new widths (63 passed in the combined run before the T1 evidence rerun).
- Decisions: 200% zoom is simulated by halving the CSS viewport width, matching how browser zoom changes media queries; stacked tables keep headers for assistive tech via visually-hidden `thead` while sighted users still get repeated `data-label` labels.
- Next action: T2 chart data-table alternative.

### 2026-12-11 — S21-T2 done

- What changed: `frontend/app/chart.js` gained a "Show data table" toggle (`aria-expanded`/`aria-controls`, native button so pointer and keyboard both work) that lazily builds a semantic table from the full, unthinned series points: Date row headers plus one column per series and the money-put-in baseline, values matching the readout/headline formatting, inside a labelled scrollable region (`frontend/styles.css` `.chart-table-wrap`). The chart stage label now also points at the table. The generic chart means Compare gets the same alternative. No series data or totals changed.
- Verification: `npm run e2e -- tests/e2e/chart-data.spec.mjs` → 3 passed (exit 0), `docs/sprint-evidence/sprint-21/t2.txt`. First/last rows asserted against the engine plan for the default what-if; keyboard-only open/close asserted; axe clean with the table open. Existing what-if and keyboard specs still pass (12 passed in the combined run).
- Decisions: table is built from the full series (not the 260-point thinned display model) on first toggle only, so ordinary result renders pay no table cost; other series take the at-or-before value for each first-series date, matching readout behaviour.
- Next action: T3 names, focus, contrast, live regions, reduced motion.

### 2026-12-11 — S21-T3 done

- What changed: `frontend/app/live-slot.js` no longer puts `aria-live`/`aria-busy` on the whole result slot; a dedicated sr-only `role="status"` announcer carries success (result headline) and non-alert failure text, the Previous label keeps `role="status"`, problems keep `role="alert"`, and blocked idle guidance paragraphs are themselves marked `role="status"` instead of being duplicated into the announcer (final shape after a first version duplicated guidance text and broke two existing compare journey assertions on text uniqueness; no existing spec was modified). `frontend/styles.css` drops the `.slot.is-loading` 55% opacity dim that failed contrast on retained results. `frontend/app/views/portfolio.js` import preview now announces through the existing status line ("Import preview: N entries ready…"). Combobox behaviour unchanged; open-dropdown/no-match ARIA guards from Sprint 19 plus the full keyboard suite re-run green under the new slot.
- Verification: `npm run e2e -- tests/e2e/accessibility.spec.mjs tests/e2e/keyboard.spec.mjs tests/e2e/hybrid.spec.mjs` → 63 passed (exit 0), `docs/sprint-evidence/sprint-21/t3.txt`. New coverage: pending retention axe-clean and undimmed (opacity 1) at 320 with no `aria-busy`, failed recompute axe-clean with alert at 390, import preview axe-clean and announced, blocked guidance is the live status, every visible control on all four views has an accessible name at 390, skip link first and visible, focus outlines on money field/mode radios/chart stage/data-table region, reduced motion stops the loading pulse and slot transition. Compare spec passes unmodified (49 passed combined with accessibility in the rerun).
- Decisions: the announcer duplicates only success headlines and non-alert failure text (same pattern as a status announcer); guidance text is not duplicated. Portfolio mobile result-first visual order is kept (pre-existing Sprint 17 choice); tab order follows DOM order form-then-result.
- Next action: T4 verify-skill accessibility journey.

### 2026-12-11 — S21-T4 done (BLOCKED-HARNESS branch)

- What changed: new `.claude/skills/verify/features/accessibility.md` journey (layout widths, chart table, keyboard path, dense live states, reduced motion, proof list), a pointer in `.claude/skills/verify/SKILL.md`, and the stale `aria-busy=true` sentence in `features/what-if.md` corrected to the T3 announcement contract.
- Verification: browser tools do not resolve in this session (catalog search for browser/navigate/screenshot tools returned 0 items), so the journey took the BLOCKED-HARNESS branch: `launch.sh` + `doctor.sh` exit 0 (10 fixture securities, last price 2026-12-04), then the interim suites `layout + accessibility + keyboard + chart-data` → 95 passed. Evidence: `docs/sprint-evidence/sprint-21/t4.txt`; layout screenshots (20, view-device-width) in `test-results/screenshots/` from the run. Server stopped via recorded PID and scratch removed.
- Decisions: interim e2e evidence is labelled interim, never a browser journey or human acceptance. The Exit "Real surface driven" box stays unticked for the coordinator gate.
- Next action: full exit checks, deslop and no-comments audits, then PR stacked on Sprint 20.

### 2026-12-11 — Exit checks, audits, and /bro

- Checks (`docs/sprint-evidence/sprint-21/checks.txt`): `npm run lint` exit 0, `npm test` 123 passed, `.venv/bin/python -m pytest -q` exit 0, `npm run e2e` 159 passed.
- Contracts: no existing journey spec assertion was modified and no golden changed. The only edits to pre-existing specs are additive (new tests in accessibility/keyboard/layout, new chart-data spec) plus `WIDTHS` in `tests/e2e/support.mjs` widened from 360/1280 to 320/390/768/1280/1440. A first T3 announcer design duplicated visible guidance text and broke two compare assertions; the final design marks the visible guidance itself as the status region, so `compare.spec.mjs` passes unmodified. Behaviour and totals are unchanged; all changes are presentation and semantics.
- Audits (`docs/sprint-evidence/sprint-21/deslop.txt`): nested comment-sicko spawn refused (depth limit), so deslop + no-comments ran as a labelled author audit. One comment block deleted (invariant encoded in tests); two `already handled` comments kept as the established hybrid.spec pattern. Lint and the pending test rerun green after the deletion.
- Baseline vs after: overflow at 200% zoom went from 14 of 14 cells overflowing at 160/195 CSS px to 0 at every width and zoom; axe serious/critical went from 1 violation kind in pending retention (color-contrast at 320 and 768 from the 55% dim) to zero in all dense states (open dropdown, no-match, pending retention, failed recompute, import preview) at every width; chart data-table toggle went from absent to present with engine-matching values. The "Real surface driven" exit box stays unticked: browser tools do not resolve in this session, so T4 evidence is BLOCKED-HARNESS interim e2e (95 passed in t4.txt), labelled as such. Interrogate/swarm boxes left for the coordinator gate; status stays in-progress, not verified.
- /bro: Your investing pages now work properly on small phone screens and when you zoom to 200%: nothing spills sideways, tables turn into labelled cards on phones instead of squeezing, and the chart gained a "Show data table" button so the exact numbers behind the line are readable as a table with the keyboard too. If a recalculation is slow or fails, the previous answer stays fully readable (it used to fade to a grey that failed contrast checks) and screen readers now hear what happened instead of being told the page is busy and hearing nothing. The import preview announces itself too. Nothing about the maths changed: same totals, same journeys, just pages anyone can operate with a keyboard at any size.

### 2026-12-11 — Retrospective

- One mistake repeated once inside T3 (duplicating visible text into an announcer broke existing assertions), fixed by marking the visible guidance as the live region instead. Encoded by the existing unmodified compare specs plus the new no-duplication shape.
- PR opened ready, stacked on `redesign/sprint-20`: https://github.com/ashcx/sg-investing-v1/pull/23. CI state at each head is reported to the coordinator, not claimed here ahead of observation.

### 2026-12-12 — Gate fix round 1

- What changed: the five verified gate defects are fixed in small ordered commits on `redesign/sprint-21` (`d8e86877` announcer, `7d2f1e7c` chart Escape, `5bf128a5` import focus, `7d1a4021` literal null, `2f0307b1` deslop tidy), with per-defect before/after evidence in `docs/sprint-evidence/sprint-21/fix1.txt`. The live-slot announcer is now a persistent node outside the replaced stage children, its text changes only when it changes and is cleared on pending/failure/blocked, the retained result and its Previous label stay in place across transitions (second consecutive pending run: 0 slot mutations in probe1b, was 3), and the pending label now reads "Previous result — inputs changed, updating now. Calculated from …". Escape from the chart toggle or table region collapses the data table and refocuses the toggle. Import Cancel and Confirm restore focus to the status line (`tabindex="-1"`, the chosen target: it carries the outcome announcement and is visible at confirm time). The portfolio status line no longer renders a literal `null` (conditional children; the other `replaceChildren` sites pass no null and remaining null children go through `dom.append`, which skips them). Six additive e2e tests cover these behaviours; no existing test or acceptance line was weakened and no golden changed.
- Verification: adversary repros rerun before/after (probe1b pending 3→1 and second-pending 3→0, probe4 slow pending 3→1, gate21B2 import focus BODY→status line, gate21-fail P2b passed against this worktree). At code head `2f0307b1`: `npm run lint` exit 0, `npm test` 123 passed, `.venv/bin/python -m pytest -q` exit 0, `.venv/bin/ruff check .` clean, `.venv/bin/ruff format --check .` clean (77 files), `npm run check-data -- tests/fixtures/dataset` 0 failures, `npm run e2e` 165 passed. Deslop + no-comments ran as a labelled author audit (nested spawn refused); two dead guards were dropped and the affected suites rerun green, recorded in `fix1.txt`.
- Decisions: status line over portfolio heading for import focus restore, for the reasons above; the coordinator gate decides whether that target is accepted. Contracts/interrogate/swarm/real-surface boxes stay unticked and status stays in-progress, not verified, for coordinator verification.

### 2026-12-11 — Coordinator gate verdict

Gate ran interrogate (A muse: announcer storm, pending wording, Escape; B muse replacement after qwen credit limit: literal null, spec audit clean elsewhere), swarm lanes (gates 7/7, journeys e2e 159, failures with import-focus FAIL pre-fix), with arena not triggered (fixes prescribed by repros). Five verified defects (announcer re-insertion/stale text, pending wording, chart Escape, import focus loss, literal null) were fixed in round 1 and rerun clean by the coordinator: probe1b pending mutations 1 then 0, B2 import cells axe-clean at 320/160, lint clean, npm test 123, e2e 165 passed. Full record: `docs/sprint-evidence/sprint-21/interrogate.md`. Report: `docs/sprint-evidence/sprint-21/report.md`. Status set to verified by the coordinator.
