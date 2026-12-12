---
sprint: 27
name: flow-polish-closeout
status: not-started
tier: M
detail: outline
depends_on: [25, 26]
pr: ""
---

# Sprint 27 — Flow polish and program closeout

## Goal

The remaining novice-flow friction the interrogate proved is removed — search ranking and preview honesty, monthly-mode transparency, Portfolio first-run and import discoverability, About trust layout — and the three-sprint UI program closes with a full regression gate against production behaviour.

Outline only: expanded to full detail at entry using what Sprints 25–26 established. Task list below is the committed scope; expansion may refine files/verify lines but not drop tasks without a Log decision.

## Entry criteria

- [ ] Sprints 25 and 26 verified on the real surface, contracts frozen (headline decomposition, withholding footnote, combobox commit, date control).
- [ ] Cold-start setup done per `AGENTS.md` bootstrap (`npm ci`, venv + `.[dev,market-data]`) before any Verify command runs.
- [ ] Baseline recorded at entry: full check matrix at the stacked head plus the interrogate before-state probes (content lane `/tmp/opencode/uiC/` on the interrogate host — optional reference only, not an entry requirement).
- [ ] Expansion checklist: every role-name in T1–T6 ("search owner", "portfolio import UI" = `views/portfolio.js` `createImportPreview`, About view path) pinned to an exact path at expansion; no task expands without Files/Accept/Verify/Evidence lines.
- [ ] Sprint 24 human-gate status rechecked with the user and recorded (sessions kit pending or supplied outcomes).

## Depends on

Sprint 25 (headline contract — monthly subject line and Compare footnote token are inputs here). Sprint 26 (combobox commit, error association, date control).

## Tasks

- [ ] **S27-T1 — Search ranking and option honesty** (route: bug-fix)
  - Shape: exact popular/alias match ranks first for its label ("S&P 500" → CSPX.L before SPY); every option badges listing + dividend-tax consequence in this model ("US listing · 30% in this model" vs "London listing · 0%"); hover/focus preview trims to ≤3 plain lines (coverage, currency/listing, tax) — check-status/catalog jargon ("none on file (not checked)", "not checked in this preview") moves to About. Files: search/combobox owners, `frontend/app/tax.js` wording reuse, preview module.
- [ ] **S27-T2 — Monthly-mode transparency** (route: bug-fix)
  - Shape: mode switch announces the amount swap (Once amount preserved, monthly starts at its own default) instead of silently replacing 7,777 with 500; starting lump named in the Sprint 25 subject line. Files: plan-form mode handling, result-card subject (consumes S25 contract).
- [ ] **S27-T3 — Portfolio first-run and results clarity** (route: feature)
  - Shape: one primary path on first run (entry form vs empty-state CTAs de-duplicated); Export/Clear disabled until entries exist; "Import old ledger" shown only when a legacy ledger is actually detected, else hidden; blank-price shortcut disclosed ("leave blank — we use that day's closing price"); currency suffixes present before picking; results show one cash line plus reconciliation (holdings + cash = headline) and one-clause glosses for realised/unrealised gain. Files: portfolio views/results.
- [ ] **S27-T4 — Import format discoverable before the picker** (route: feature)
  - Shape: required CSV columns listed beside Import plus a downloadable template; the specific unknown-column error (already good) retained. Files: portfolio import UI.
- [ ] **S27-T5 — About and trust surfacing** (route: feature)
  - Shape: stats grid 2×2 at tablet (no 3+1 orphan), 4-across only ≥~1000px; prose column aligned to stats width (no 328px void at desktop); freshness explained relatively ("Prices to 4 Dec · updated 6 Dec") in header/About; strong caveats (US estate tax threshold, free-data mistakes) linked from relevant result pages; tax bullet split per regime. Files: About view, result assumptions.
- [ ] **S27-T6 — Compare definitions in view** (route: feature)
  - Shape: "Per year" and "Worst fall" defined on the Compare view itself (today only behind What-if's `?`); From control synced or badged to the actual common window when a fund constrains the start (today inputs say Jan 2018 while results start Jul 2019); chart axis unit labelled. Files: compare views/result (consumes S25 footnote).
- [ ] **S27-T7 — Program closeout gate** (route: feature)
  - Shape: full matrix rerun on the stacked head (`npm run lint && npm test && .venv/bin/python -m pytest -q && .venv/bin/ruff check . && .venv/bin/ruff format --check . && npm run e2e` including `PLAYWRIGHT_MATRIX=1` core journeys, `npm run check-data -- tests/fixtures/dataset`, real-data check-data from a detached `origin/data` build per AGENTS.md, live doctor via `./.claude/skills/verify/doctor.sh https://ashcx.github.io/sg-investing-v1/`), interrogate + swarm lanes over the combined 25–27 diff, release-notes addendum in `docs/release-notes.md`, Sprint 24 human-gate status rechecked and reported honestly (kit still awaiting user sessions). Files: evidence, release notes.

## Exit criteria

Expanded at entry. Minimum bar: every task ticked with evidence; full check matrix green at the sprint head recorded in `docs/sprint-evidence/sprint-27/checks.txt`; verify-skill journeys plus interrogate and swarm lanes passed with verdicts saved; deslop/no-comments on the diff; PR opened ready stacked on Sprint 26 with CI green at the head, URL recorded here and in `TODO.md`; Log carries the sprint `/bro` and the program-closeout paragraph.

## Out of scope

Anything already owned by Sprints 25–26. New features beyond the interrogate findings. Sprint 24's human usability sessions and acceptance decision (user-owned; reported, never simulated).

## References

- Content-lane interrogate (2026-12-13): findings 1–13 with probes `/tmp/opencode/uiC/`; visual lane: `/tmp/opencode/uiA/shots/`.
- Sprint 24 kit and matrix: `docs/sprint-evidence/sprint-24/usability-kit.md`, `t1.txt`/`t2.txt`.

## Log

### 2026-12-13 — Planning

Plan mode only; no code. Tier M: flow/copy/layout polish on contracts frozen by Sprints 25–26, no new cross-module contract. Outline by design — expanded at entry per scrum-mode detail-just-in-time. Depends on [25, 26] explicitly so the closeout gate runs once, over the combined diff.
