---
sprint: 27
name: flow-polish-closeout
status: verified
tier: M
detail: full
depends_on: [25, 26]
pr: "https://github.com/ashcx/sg-investing-v1/pull/34"
---

# Sprint 27 — Flow polish and program closeout

## Goal

The remaining novice-flow friction the interrogate proved is removed — search ranking and preview honesty, monthly-mode transparency, Portfolio first-run and import discoverability, About trust layout — and the three-sprint UI program closes with a full regression gate against production behaviour.

Outline only: expanded to full detail at entry using what Sprints 25–26 established. Task list below is the committed scope; expansion may refine files/verify lines but not drop tasks without a Log decision.

## Entry criteria

- [x] Sprints 25 and 26 verified on the real surface, contracts frozen (headline decomposition, withholding footnote, combobox commit, date control).
- [x] Cold-start setup done per `AGENTS.md` bootstrap (`npm ci`, venv + `.[dev,market-data]`) before any Verify command runs.
- [x] Baseline recorded at entry: full check matrix at the stacked head plus the interrogate before-state probes (content lane `/tmp/opencode/uiC/` on the interrogate host — optional reference only, not an entry requirement).
- [x] Expansion checklist: every role-name in T1–T6 ("search owner", "portfolio import UI" = `views/portfolio.js` `createImportPreview`, About view path) pinned to an exact path at expansion; no task expands without Files/Accept/Verify/Evidence lines.
- [x] Sprint 24 human-gate status rechecked with the user and recorded (sessions kit pending or supplied outcomes).

## Depends on

Sprint 25 (headline contract — monthly subject line and Compare footnote token are inputs here). Sprint 26 (combobox commit, error association, date control).

## Tasks

- [x] **S27-T1 — Search ranking and option honesty** (route: bug-fix)
  - Files: `frontend/app/search.js` (ranking + preview lines), `frontend/app/combobox.js` (option meta), `frontend/app/tax.js` (listingLabel/taxShortText reuse), `frontend/app/views/about.js` (check-status moved here), `tests/e2e/discovery.spec.mjs`.
  - Accept: exact popular label ranks first ("S&P 500" → CSPX.L before SPY); every option meta badges listing and rate ("US listing · 30% in this model", "London listing · 0% in this model"); preview shows at most 3 lines (coverage, currency/listing, tax) with no "(not checked)" jargon.
  - Verify: discovery.spec updated + new ranking/badge/preview assertions green; About still states check status.
  - Evidence: `docs/sprint-evidence/sprint-27/t1.txt`
- [x] **S27-T2 — Monthly-mode transparency** (route: bug-fix)
  - Files: `frontend/app/plan-form.js` (mode switch note), `frontend/app/result-card.js` (consumes S25 subject).
  - Accept: switching Once→Every month shows a visible note naming the preserved once amount and the monthly default; switching back names the preserved monthly amount; monthly result subject names any starting lump (S25 contract, asserted).
  - Verify: sprint27 spec mode-switch assertions.
  - Evidence: `docs/sprint-evidence/sprint-27/t2.txt`
- [x] **S27-T3 — Portfolio first-run and results clarity** (route: feature)
  - Files: `frontend/app/views/portfolio.js`, `frontend/app/portfolio-form.js`, `frontend/app/portfolio-results.js`, `tests/e2e/portfolio.spec.mjs`, `tests/e2e/legacy-prompt.spec.mjs`.
  - Accept: empty state has one primary path (form) plus sample only; Export/Clear disabled with no entries; Import old ledger button visible only after legacy detection; blank-price shortcut text visible before typing; currency field carries its hint before picking; results show one Cash line plus a holdings+cash=headline reconciliation fact and one-clause realised/unrealised glosses.
  - Verify: updated portfolio specs + sprint27 spec.
  - Evidence: `docs/sprint-evidence/sprint-27/t3.txt`
- [x] **S27-T4 — Import format discoverable before the picker** (route: feature)
  - Files: `frontend/app/views/portfolio.js` (text beside Import), `frontend/app/csv-io.js` (template download).
  - Accept: visible text beside Import lists the required columns (date, type/side) and a Download template button downloads a CSV whose header the importer accepts.
  - Verify: sprint27 spec (template download parses via entriesFromCsv in-page or content check) + existing unknown-column error spec stays green.
  - Evidence: `docs/sprint-evidence/sprint-27/t4.txt`
- [x] **S27-T5 — About and trust surfacing** (route: feature)
  - Files: `frontend/app/views/about.js`, `frontend/app/main.js` (header freshness), `frontend/app/tax.js` (per-regime bullets), `frontend/app/result-card.js` (assumptions caveats), `frontend/styles.css` (about grid/prose), `tests/e2e/support.mjs` (freshness expectation).
  - Accept: stats 2×2 below 1000px and 4-across at/above 1000px with no orphan; prose spans the stats width; header reads "Prices to <d Mon> · updated <d Mon>"; result assumptions carry the US estate-tax and free-data caveats with an About link; About tax bullets split per regime.
  - Verify: layout measurements in sprint27 spec at 768/1280; tax.spec/about assertions green.
  - Evidence: `docs/sprint-evidence/sprint-27/t5.txt`
- [x] **S27-T6 — Compare definitions in view** (route: feature)
  - Files: `frontend/app/compare-result.js` (definitions), `frontend/app/views/compare.js` + `frontend/app/plan-form.js` (From badge), `frontend/app/chart.js` (unit label).
  - Accept: Compare view itself defines Per year and Worst fall; when a fund constrains the common start after the picked From, a badge by the From control names the actual start; chart shows its currency unit.
  - Verify: sprint27 spec assertions on compare view.
  - Evidence: `docs/sprint-evidence/sprint-27/t6.txt`
- [x] **S27-T7 — Program closeout gate** (route: feature)
  - Shape: full matrix rerun on the stacked head (`npm run lint && npm test && .venv/bin/python -m pytest -q && .venv/bin/ruff check . && .venv/bin/ruff format --check . && npm run e2e` including `PLAYWRIGHT_MATRIX=1` core journeys, `npm run check-data -- tests/fixtures/dataset`, real-data check-data from a detached `origin/data` build per AGENTS.md, live doctor via `./.claude/skills/verify/doctor.sh https://ashcx.github.io/sg-investing-v1/`), interrogate + swarm lanes over the combined 25–27 diff, release-notes addendum in `docs/release-notes.md`, Sprint 24 human-gate status rechecked and reported honestly (kit still awaiting user sessions). Files: evidence, release notes.

## Exit criteria

- [x] Every task ticked with evidence files in `docs/sprint-evidence/sprint-27/` (t1–t7).
- [x] Full check matrix green at the sprint head recorded in `docs/sprint-evidence/sprint-27/checks.txt` (lint, unit, pytest, ruff check+format, fixture + real-data check-data, docs checker, e2e 200+, browser matrix 145, live doctor PASS baseline).
- [x] Verify-skill journeys plus interrogate and swarm lanes passed with verdicts saved (`interrogate.md`); findings fixed in the exit commits.
- [x] deslop/no-comments passed on the diff (audit PASS, zero introduced comments).
- [x] PR opened ready stacked on Sprint 26 (#34), CI green at the head (javascript, python, workflows pass), URL recorded here and in `TODO.md`.
- [x] Log carries the sprint `/bro` and the program-closeout paragraph.

## Out of scope

Anything already owned by Sprints 25–26. New features beyond the interrogate findings. Sprint 24's human usability sessions and acceptance decision (user-owned; reported, never simulated).

## References

- Content-lane interrogate (2026-12-13): findings 1–13 with probes `/tmp/opencode/uiC/`; visual lane: `/tmp/opencode/uiA/shots/`.
- Sprint 24 kit and matrix: `docs/sprint-evidence/sprint-24/usability-kit.md`, `t1.txt`/`t2.txt`.

## Log

### 2026-12-13 — Planning

Plan mode only; no code. Tier M: flow/copy/layout polish on contracts frozen by Sprints 25–26, no new cross-module contract. Outline by design — expanded at entry per scrum-mode detail-just-in-time. Depends on [25, 26] explicitly so the closeout gate runs once, over the combined diff.

### 2026-12-13 — Entry expansion

Sprints 25 (PR #32) and 26 (PR #33) verified with CI green; contracts frozen as above. Baseline at stacked head 517e9e7c recorded in checks.txt before edits (lint/unit/pytest/e2e green per Sprint 26 exit). Role-names pinned: search owner `frontend/app/search.js` + `combobox.js` optionNode; portfolio import UI `frontend/app/views/portfolio.js` createImportPreview; About `frontend/app/views/about.js`. Sprint 24 human gates rechecked: usability kit still awaits user sessions (docs/sprint-evidence/sprint-24/usability-kit.md) — reported, never simulated.

### 2026-12-13 — Execution (T1–T6)

Implemented per evidence t1–t6. Two spec contracts moved deliberately: preview tax/check jargon (discovery/tax specs rewritten to the 3-line preview) and portfolio cash facts (one Cash line + reconciliation). Legacy-button visibility changed two specs to seed-then-reload so detection runs on mount.
`/bro` — Searching now puts the fund you mean first and tells you its tax treatment right in the list. Switching between once and monthly tells you both amounts are kept. Your portfolio starts simpler, the import format is shown before you pick a file with a template to copy, the About page lines up neatly on tablets and desktops, and Compare explains its own terms and shows you when results had to start later than the date you picked.

### 2026-12-13 — Closeout gate

Full matrix measured (checks.txt): lint/unit/pytest/ruff/format/docs green, fixture + real-data check-data green (1,156 securities), e2e 200 passed, browser matrix 145 passed, live doctor PASS on production baseline. Swarm lanes and combined interrogate verdicts in interrogate.md; their findings (About-link targets, damaged-file Retry cache, legacy button after decline, stale mode note, search whitespace, exact-day badge, freshness years) fixed in the exit commit with regression specs.
Program closeout: Sprints 25-27 together deliver the answer-first hierarchy, interaction/a11y correctness, and flow polish with no engine, data, storage, or oracle change across the combined diff. Sprint 24 human usability sessions and product acceptance remain user-owned and pending; nothing here claims them.
`/bro` — The three-sprint tidy-up is done. Answers come first, everything responds to keyboard and touch properly, and the everyday flows (finding a fund, switching how you invest, loading your portfolio, comparing) explain themselves as you go. What is left is only the human sessions and sign-off, which are yours to run when ready.
