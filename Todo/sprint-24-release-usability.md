---
sprint: 24
name: release-usability
status: not-started
tier: M
detail: full
depends_on: [23]
pr: ""
---

# Sprint 24 — Release hardening and recorded usability evidence

## Goal

The production release is proven by the full check matrix on the landed head and by human evidence gathered properly: five unfamiliar-participant usability sessions run by the user, with targets recorded whether met or missed. Agent verification is reported as agent verification, never as human acceptance.

## Entry criteria

- [ ] Sprint 23 verified and landed on `main`, with production serving the redesign and the rollback path retained.
- [ ] Baseline recorded: production doctor output, freshness date, and landed-head check results saved before the release matrix runs.

## Depends on

Sprint 23 provides the production redesign and rollback state.

## Tasks

- [ ] **S24-T1 — Full check matrix on the production head** (route: feature)
  - Files: `docs/sprint-evidence/sprint-24/checks.txt` (evidence), no product changes expected
  - Accept: **Given** landed `main` plus the current `data` branch, **when** the full matrix runs (lint, unit, pytest, ruff, e2e, fixture and real check-data, live doctor), **then** every row passes with exact counts recorded, or failures are named with repro commands and routed to a fix round.
  - Verify: `npm run lint && npm test && .venv/bin/python -m pytest -q && .venv/bin/ruff check . && .venv/bin/ruff format --check . && npm run e2e && npm run check-data -- tests/fixtures/dataset` → all exit 0
  - Evidence: `docs/sprint-evidence/sprint-24/t1.txt`
- [ ] **S24-T2 — Browser matrix within agent tooling limits** (route: feature)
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
- [ ] **S24-T4 — Release notes, known limitations, and acceptance record** (route: feature)
  - Files: `docs/release-notes.md` (new), `README.md` (limitations pointer if needed)
  - Accept: **Given** the matrix and kit results, **when** release notes are written, **then** they state what shipped, known limitations (curated universe, explicit-fees-only, simple tax model, warm-cache offline, deferred TWR/benchmark), and the product-owner acceptance decision recorded verbatim from the user. No acceptance is inferred from green checks alone.
  - Verify: `test -f docs/release-notes.md` → exit 0
  - Evidence: `docs/sprint-evidence/sprint-24/t4.txt`

## Exit criteria

- [ ] Every agent-executable task ticked with evidence, and the Log has an entry for each, including a plain-language `/bro` paragraph for the sprint.
- [ ] Checks: `npm run lint && npm test && .venv/bin/python -m pytest -q && npm run e2e && npm run check-data -- tests/fixtures/dataset` → pass at the landed head, exact result recorded in `docs/sprint-evidence/sprint-24/checks.txt`.
- [ ] Real surface driven: production journeys against the live URL plus browser-matrix results saved and named in the Log.
- [ ] Contracts preserved: landed contracts intact and rollback path retained until this sprint closes by recorded decision.
- [ ] deslop and no-comments passed on the diff, output saved to `docs/sprint-evidence/sprint-24/deslop.txt`.
- [ ] Interrogate completed, `docs/sprint-evidence/sprint-24/interrogate.md` saved with a verdict.
- [ ] Swarm live lanes passed at the landed head: matrix lane, browser lane, and regression lane against Sprint 23 production behaviour each observed green with output in `checks.txt`.
- [ ] PR opened ready stacked on Sprint 23 record, CI observed green at the head, URL recorded here and in `TODO.md`. Human usability and acceptance outcomes are recorded verbatim, including misses; the sprint does not verify on agent evidence alone while T3 remains blocked.

## Out of scope

Agent-substituted usability claims. Post-release roadmap items deferred in `Todo/attention.md` (TWR, benchmark overlay, broker-formats, service worker).

## References

Legacy bar: archived `Todo/sprint-14-release-and-usability.md` US03 targets (at least 4 of 5 unaided completions, median time-to-first-result under one minute).

## Log

### 2026-12-12 — Planning

Outline expanded at entry. Tier M because release evidence spans matrix, browser, and human gates without contract changes. T3 session execution is a user-owned gate by design.
