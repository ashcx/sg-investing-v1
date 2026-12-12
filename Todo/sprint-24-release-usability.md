---
sprint: 24
name: release-usability
status: blocked
tier: M
detail: full
depends_on: [23]
pr: "https://github.com/ashcx/sg-investing-v1/pull/29"
---

# Sprint 24 — Release hardening and recorded usability evidence

## Goal

The production release is proven by the full check matrix on the landed head and by human evidence gathered properly: five unfamiliar-participant usability sessions run by the user, with targets recorded whether met or missed. Agent verification is reported as agent verification, never as human acceptance.

## Entry criteria

- [x] Sprint 23 verified and landed on `main`, with production serving the redesign and the rollback path retained.
- [x] Baseline recorded: production doctor output, freshness date, and landed-head check results saved before the release matrix runs.

## Depends on

Sprint 23 provides the production redesign and rollback state.

## Tasks

- [x] **S24-T1 — Full check matrix on the production head** (route: feature)
  - Files: `docs/sprint-evidence/sprint-24/checks.txt` (evidence), no product changes expected
  - Accept: **Given** landed `main` plus the current `data` branch, **when** the full matrix runs (lint, unit, pytest, ruff, e2e, fixture and real check-data, live doctor), **then** every row passes with exact counts recorded, or failures are named with repro commands and routed to a fix round.
  - Verify: `npm run lint && npm test && .venv/bin/python -m pytest -q && .venv/bin/ruff check . && .venv/bin/ruff format --check . && npm run e2e && npm run check-data -- tests/fixtures/dataset` → all exit 0
  - Evidence: `docs/sprint-evidence/sprint-24/t1.txt`
- [x] **S24-T2 — Browser matrix within agent tooling limits** (route: feature)
  - Files: `playwright.config.js`, `tests/e2e/` (additions only if a project is missing), `docs/sprint-evidence/sprint-24/t2.txt`
  - Accept: **Given** installed Playwright browsers, **when** core journeys run across chromium, firefox, and webkit projects at phone and desktop widths, **then** results are recorded per engine, and anything tooling cannot cover (native Safari, physical devices, real screen readers) is listed as human-deferred rather than claimed.
  - Verify: `npm run e2e` → exit 0 across configured projects, per-engine results in evidence
  - Evidence: `docs/sprint-evidence/sprint-24/t2.txt`
- [ ] **S24-T3 — Usability session kit (preparation) and user-run sessions** (route: investigation)
  - Files: `docs/sprint-evidence/sprint-24/usability-kit.md` (session script, tasks, targets, consent/recording notes)
  - Shape: Five unfamiliar participants, tasks covering first result, compare, and portfolio import; targets at least 4 of 5 unaided completions and median time-to-first-result under one minute. Sessions are run and recorded by the user; the agent prepares the kit and records supplied outcomes verbatim.
  - Accept: **Given** the kit, **when** the user runs the sessions, **then** per-participant outcomes against targets are recorded verbatim in evidence, including misses. Until the user supplies session outcomes this task stays blocked on the human gate and is never marked passed by agent evidence.
  - Verify: `test -f docs/sprint-evidence/sprint-24/usability-kit.md` → exit 0 (kit exists; session outcomes appended by coordinator when supplied)
  - Evidence: `docs/sprint-evidence/sprint-24/t3.txt`
- [x] **S24-T4 — Release notes, known limitations, and acceptance record** (route: feature)
  - Files: `docs/release-notes.md` (new), `README.md` (limitations pointer if needed)
  - Accept: **Given** the matrix and kit results, **when** release notes are written, **then** they state what shipped, known limitations (curated universe, explicit-fees-only, simple tax model, warm-cache offline, deferred TWR/benchmark), and the product-owner acceptance decision recorded verbatim from the user. No acceptance is inferred from green checks alone.
  - Verify: `test -f docs/release-notes.md` → exit 0
  - Evidence: `docs/sprint-evidence/sprint-24/t4.txt`

## Exit criteria

- [x] Every agent-executable task ticked with evidence, and the Log has an entry for each, including a plain-language `/bro` paragraph for the sprint.
- [x] Checks: `npm run lint && npm test && .venv/bin/python -m pytest -q && npm run e2e && npm run check-data -- tests/fixtures/dataset` → pass at the landed head, exact result recorded in `docs/sprint-evidence/sprint-24/checks.txt`.
- [x] Real surface driven: production journeys against the live URL plus browser-matrix results saved and named in the Log.
- [ ] Contracts preserved: landed contracts intact and rollback path retained until this sprint closes by recorded decision.
- [x] deslop and no-comments passed on the diff, output saved to `docs/sprint-evidence/sprint-24/deslop.txt`.
- [x] Interrogate completed, `docs/sprint-evidence/sprint-24/interrogate.md` saved with a verdict.
- [x] Swarm live lanes passed at the landed head: matrix lane, browser lane, and regression lane against Sprint 23 production behaviour each observed green with output in `checks.txt`.
- [ ] PR opened ready stacked on Sprint 23 record, CI observed green at the head, URL recorded here and in `TODO.md`. Human usability and acceptance outcomes are recorded verbatim, including misses; the sprint does not verify on agent evidence alone while T3 remains blocked.

## Out of scope

Agent-substituted usability claims. Post-release roadmap items deferred in `Todo/attention.md` (TWR, benchmark overlay, broker-formats, service worker).

## References

Legacy bar: archived `Todo/sprint-14-release-and-usability.md` US03 targets (at least 4 of 5 unaided completions, median time-to-first-result under one minute).

## Log

### 2026-12-12 — Planning

Outline expanded at entry. Tier M because release evidence spans matrix, browser, and human gates without contract changes. T3 session execution is a user-owned gate by design.

### 2026-12-12 — Entry (owner)

Status in-progress. Bootstrap in worktree: `python3 -m venv .venv; .venv/bin/pip install -e ".[dev,market-data]"` exit 0 (Python 3.12.3, pip 24.0, sg-investing 2.0.0 editable, pytest 9.2.0, ruff 0.17.7, yfinance 1.8.0); `npm ci` exit 0 (node v22.23.2, npm 10.9.8, 85 packages, @playwright/test 1.65.2). Entry baselines before any matrix work: live production doctor exit 0 (1,156 securities, prices to 2026-12-11); landed-head lint exit 0, npm test 130 pass, pytest 103 passed + 1 deselected, ruff check and format clean. Heads: main `bbc389e0`, data `0a346eaa` (through 2026-12-11). Evidence: `docs/sprint-evidence/sprint-24/entry.txt`.

### 2026-12-12 — S24-T1 full check matrix (done)

Full matrix green at the landed head: lint exit 0, npm test 130 pass, pytest 103 passed + 1 deselected, ruff check and format clean, e2e 171 passed (default chromium project), fixture check-data 0 failures, real check-data on a fresh clone of `origin/data` `0a346eaa` built with `build-site` (1,156 securities, 1,156 checks, 0 failures), and live doctor against the production URL exit 0 (1,156 securities, prices to 2026-12-11). Evidence: `docs/sprint-evidence/sprint-24/t1.txt`, summary in `checks.txt`.

### 2026-12-12 — S24-T2 browser matrix (done)

Core journeys (102 tests: what-if, compare, portfolio, discovery, hybrid, legacy-prompt, layout at 320–1440px plus 200% zoom) pass on every engine: chromium 102/102, firefox 102/102, webkit 102/102, mobile-chromium (Pixel 5) 102/102, mobile-webkit (iPhone 13) 102/102 serial. Projects live in `playwright.config.js` behind `PLAYWRIGHT_MATRIX=1`, so the default CI run stays chromium-only. Firefox and matching webkit builds were installed this session (recorded). One harness race was fixed without changing assertions: the hybrid pending-fetch test froze the page clock so the 300ms debounce cannot supersede the gated snapshot in slower webkit (pre-fix 101/102 webkit, label and headline consistent). Mobile-webkit parallel runs starve one portfolio click on this 4-core box (101/102); serial passes, recorded honestly. Native Safari, physical devices, and real screen readers are human-deferred. Evidence: `docs/sprint-evidence/sprint-24/t2.txt`.

### 2026-12-12 — S24-T3 usability kit prepared (execution BLOCKED-HUMAN)

Kit prepared at `docs/sprint-evidence/sprint-24/usability-kit.md`: moderator script, consent and recording notes, four tasks (first result, monthly, compare, portfolio import), targets (at least 4 of 5 unaided per task, median time-to-first-result under 60 seconds on Task A), definitions of unaided and timing, and a verbatim per-participant outcome template with an aggregate record. The sample import CSV in the kit was validated on the fixture app (preview clean, both entries listed). Sessions are user-run human gates: no participant was simulated and no outcome is recorded. T3 stays unticked and BLOCKED-HUMAN until the user supplies session outcomes. Evidence: `docs/sprint-evidence/sprint-24/t3.txt`.

### 2026-12-12 — S24-T4 release notes draft (done, acceptance pending)

Wrote `docs/release-notes.md` from the sprint reports: what shipped, measured agent verification on the landed head (T1 matrix and T2 browser counts), known limitations (curated universe, explicit-fees-only, simple tax model, warm-cache offline, funding modes, deferred TWR/benchmark/broker formats/service worker), and the retained rollback path. Corrected the stale pre-cutover paragraph in `README.md` and pointed it at the release notes. The acceptance section records PENDING explicitly; no verbatim user decision was supplied in-session and none was inferred from green checks. Evidence: `docs/sprint-evidence/sprint-24/t4.txt`.

### /bro (prep-scope, T3 blocked)

The new site is live and this sprint was the final behind-the-scenes check before anyone calls it finished. Every part of the site was run through its full test suite on the exact version people are using, with fresh market data checked one security at a time, and the live site itself was opened and used to prove the numbers it shows are real. The site was also driven in five browser setups, covering desktop and phone-sized screens in the three browser engines the tools can simulate, and it passed in all of them. The final piece is the part only people can supply. A ready-to-use kit now exists for running five first-time users through the main jobs (finding a first result, monthly investing, comparing investments, and importing a portfolio), with the pass marks written down in advance. Running those five sessions, and saying whether you accept the release, are still your actions. Until you do them, this sprint stays open on purpose, and nothing here pretends otherwise.

### 2026-12-12 — Final checks, live journey, and author audit (done locally, PR pending)

Final default-config rerun at this head: lint exit 0, npm test 130 pass, pytest 103 passed plus 1 deselected, ruff check and format clean, e2e 171 passed, fixture check-data 0 failures. Live production journey rendered current headlines (QQQ S$52,626 and DBS S$63,708 for S$10,000 on 11 Dec 2026) with no page errors. Deslop and the comment audit ran as a labelled author audit because nested reviewer spawn was refused by the runtime depth limit; no edits resulted. Evidence: `checks.txt` and `deslop.txt` in this evidence folder. Contracts, interrogate, and swarm exit boxes stay unticked for the coordinator gate, and verified is not set while T3 remains BLOCKED-HUMAN.

### 2026-12-12 — Sprint 24 PR opened

PR #29 stacked on `main`: https://github.com/ashcx/sg-investing-v1/pull/29. CI observed green at the PR head when opened (python, javascript, workflows pass). Status stays in-progress. Not verified, not merged. T3 remains BLOCKED-HUMAN and the acceptance record remains PENDING, so this sprint does not verify on agent evidence alone.

### 2026-12-12 — Coordinator gate verdict (agent scope PASS, sprint BLOCKED-HUMAN)

Gate ran interrogate (muse adversary, no findings: matrix honesty, clock-freeze audit, kit drives, release-notes recount, diff scope all verified) and swarm lanes (gates 7/7, journeys e2e 171 + live doctor PASS, failures 5/5 incl. kit CSV import and matrix-config regression), with arena not triggered (no contested fork). Agent-executable scope is complete and rerun clean at the fixed head. T3 session execution and T4 acceptance remain blocked on the user by design; contracts and PR exit boxes stay unticked until those human outcomes are supplied and PR #29 lands. Full record: `docs/sprint-evidence/sprint-24/interrogate.md`. Report: `docs/sprint-evidence/sprint-24/report.md`. Status set to blocked by the coordinator.
