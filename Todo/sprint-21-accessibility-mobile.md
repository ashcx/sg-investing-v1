---
sprint: 21
name: accessibility-mobile
status: in-progress
tier: M
detail: full
depends_on: [17, 18, 19, 20]
pr: ""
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

- [ ] **S21-T1 — Full-width layout pass including 200% zoom** (route: feature)
  - Files: `frontend/styles.css`, `frontend/app/views/`, `tests/e2e/layout.spec.mjs`
  - Accept: **Given** each view at 320, 390, 768, 1280, and 1440 widths and at 200% zoom, **when** the layout suite runs, **then** no horizontal page overflow occurs, tables stack or scroll inside their labelled containers with metric labels repeated, and the header, forms, and result cards remain legible and operable.
  - Verify: `npm run e2e` → exit 0, layout specs pass at all widths and zoom
  - Evidence: `docs/sprint-evidence/sprint-21/t1.txt`
- [ ] **S21-T2 — Chart data-table alternative for What-if** (route: feature)
  - Files: `frontend/app/chart.js`, `frontend/app/views/what-if.js`, `frontend/app/result-card.js`
  - Accept: **Given** a What-if result with a chart, **when** the user toggles the data-table alternative by pointer or keyboard, **then** the same series values are reachable in a semantic table with date and close columns, and the chart itself carries an accessible summary without duplicating live-region chatter.
  - Verify: `npm run e2e` → exit 0, chart-table specs pass
  - Evidence: `docs/sprint-evidence/sprint-21/t2.txt`
- [ ] **S21-T3 — Names, focus, contrast, live regions, and reduced motion** (route: bug-fix)
  - Files: `frontend/app/combobox.js`, `frontend/app/live-slot.js`, `frontend/app/messages.js`, `frontend/app/views/`, `frontend/styles.css`, `tests/e2e/accessibility.spec.mjs`, `tests/e2e/keyboard.spec.mjs`
  - Shape: Every interactive control has an accessible name tied to its visible label. Focus is visible and ordered, combobox and listbox ARIA states match visibility (Sprint 19 regression guarded), retention and error announcements use live regions without aria-busy suppression of outcomes, contrast meets WCAG 2.2 AA for text, and `prefers-reduced-motion` disables nonessential animation.
  - Accept: **Given** keyboard-only traversal of each view plus axe scans in dense states (open dropdown, no-match, pending retention, failed recompute, import preview), **when** the accessibility suite runs, **then** zero serious or critical violations are reported and every state change that matters is announced.
  - Verify: `npm run e2e` → exit 0, accessibility and keyboard specs pass with zero serious/critical violations
  - Evidence: `docs/sprint-evidence/sprint-21/t3.txt`
- [ ] **S21-T4 — Accessibility evidence pack through the verify skill** (route: feature)
  - Files: `.claude/skills/verify/features/accessibility.md` (new), `.claude/skills/verify/SKILL.md` (index pointer if needed)
  - Accept: **Given** the fixture-served integrated app, **when** the accessibility journey runs at phone width with keyboard-only operation across views and dense states, **then** operable paths, announcements, and the chart table match the journey expectations with evidence saved. Screen-reader and physical-device results are recorded as agent evidence only, never as human acceptance.
  - Verify: `./.claude/skills/verify/doctor.sh http://127.0.0.1:4173/sg-investing-v1/` → exit 0
  - Evidence: `docs/sprint-evidence/sprint-21/t4.txt`

## Exit criteria

- [ ] Every task ticked with evidence, and the Log has an entry for each, including a plain-language `/bro` paragraph for the sprint.
- [ ] Checks: `npm run lint && npm test && .venv/bin/python -m pytest -q && npm run e2e` → pass, exact result recorded in `docs/sprint-evidence/sprint-21/checks.txt`.
- [ ] Real surface driven: verify-skill accessibility journey at phone width with keyboard-only operation, captures saved and named in the Log.
- [ ] Contracts preserved: behaviour and totals unchanged (presentation and semantics only), verified by existing journey specs and goldens passing unmodified except where a spec asserted the old inaccessible structure, with each such change recorded in the Log.
- [ ] deslop and no-comments passed on the diff, output saved to `docs/sprint-evidence/sprint-21/deslop.txt`.
- [ ] Interrogate completed, `docs/sprint-evidence/sprint-21/interrogate.md` saved with a verdict.
- [ ] Swarm live lanes passed at the code-ready head: layout lane, keyboard/axe lane, and regression lane against Sprint 20 behaviour each observed green with output in `checks.txt`.
- [ ] PR opened ready stacked on Sprint 20, CI observed green at the head, URL recorded here and in `TODO.md`.

## Out of scope

Physical-device testing by agents. WCAG certification claims. Sprint 24 human usability sessions.

## References

Legacy bar: archived `Todo/sprint-14-release-and-usability.md` US02 and `docs/ux-audit-2026-10-13/README.md` findings F05, F06, F10, F11 (on legacy `main` until cutover; see Sprint 22 runbooks). Sprint 19 axe regression pattern in `tests/e2e/accessibility.spec.mjs`.

## Log

### 2026-12-11 — Planning

Outline expanded at entry. Tier M because surfaces gain semantics and layout fixes without contract changes.

### 2026-12-11 — Entry baseline (status in-progress)

- Bootstrap: `.venv` from `pip install -e ".[dev,market-data]"` (Python 3.12.3, pytest 9.2.0, ruff 0.17.7) and `npm ci` (Node v22.23.2, Playwright 1.65.2, axe 4.14.1), both exit 0. Versions in `docs/sprint-evidence/sprint-21/baseline.txt`.
- Baseline at 320/390/768/1280/1440: no page overflow and no axe violations in 35 view/state cells; open-dropdown and no-match dense states clean at 390/1280. At 200% zoom (halved CSS width), 384/640/720 clean, but 160/195 overflow in all 14 cells (skip link, fixed-minmax grids, min-width:auto grid items named in evidence).
- Dense violations named before fixes: serious `color-contrast` on the dimmed retained result in pending retention at 320/768 (`.slot.is-loading` opacity 0.55), `aria-busy="true"` on the polite live slot holding retained outcomes, import preview with no live announcement or focus change, unlabelled non-scrolling `.table-wrap` with `display:none` stacked headers, and a nested chart live readout. Evidence: `docs/sprint-evidence/sprint-21/baseline.txt`, `baseline-raw.txt`, `baseline-dense.txt`.
- Next action: T1 layout pass at all widths including 200% zoom.
