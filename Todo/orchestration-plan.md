# SG / Invest completion orchestration plan

SG / Invest answers one question for Singapore investors. What would the money be worth today in SGD after prices, dividends, US withholding tax, and currency moves. The completion program finishes the December redesign as the successor product. Deployed `main` stays as fallback until Sprint 23 cutover gates pass. User goal: a solid, verified roadmap that builds the program to completion.

## Done condition

All sprints 15–24 verified, the full check set green on the stack head (`npm run lint`, `npm test`, `.venv/bin/python -m pytest`, `ruff check .`, `ruff format --check .`, `npm run e2e`, `npm run check-data` on the real built site), scheduled weekday data publishing proven on the `data` branch with data no older than five weekdays, and the core journeys (What-if once and monthly, Compare, Portfolio including legacy migration) passing through the project `verify` skill against the production URL after cutover. Human product acceptance and usability sessions are recorded separately and are never relabelled as agent verification.

## Permissions

The agent may do only what is marked yes. Everything else waits for the user.

| Action | Allowed |
| --- | --- |
| Create branches and commits | yes |
| Push sprint branches | yes |
| Open and update PRs | yes |
| Merge PRs | no (stop at verified, the user lands bottom-up) |
| Install dependencies | yes: Node from package-lock.json; Python via `.venv` and `pip install -e ".[dev,market-data]"` from pyproject (no Python lockfile exists), versions recorded in the sprint Log |
| Network calls in tests | no (recorded or fake provider responses only) |
| Spend money or call paid APIs | no |
| Deploy or touch production | workflow-only carve-out below |
| Delete data, force-push shared branches, message customers | never |

Deploy carve-out, per user decision 2026-12-11: GitHub Actions may publish from the `main` plus `data` branches after checks pass (weekday update and Pages deploy). Branch protection settings, if any, are a separate user setting recorded at Sprint 23. No manual production changes, no credential handling beyond existing repository secrets, and cutover itself (Sprint 23) still lands through user-merged PRs. Base branch: `main`. PR strategy: stacked on the predecessor when a sprint builds on it, off the redesign stack otherwise. Lane landing order: `03-data` PRs against `redesign/02-scaffold`, `04-engine` against `03-data`, then the integrated branch (05-ui plus engine merge plus ops cherry-pick; lane 06 has no separate PR) against `main`, then completion sprints. Forge: `gh`.

## Contracts

Interfaces and data shapes that later sprints rely on. A frozen contract changes only through a recorded decision and a re-check of its consumers.

| Contract | Frozen by | Consumers |
| --- | --- | --- |
| Engine API and result shapes: `simulate`, `replay`, `parseMarket`, typed `{ok:false, code}` failures | Sprint 15 | Sprints 17, 18, 20 |
| Provider-convention check: `adjustedCloseReturn`, 0.5% tolerance (architecture §2.6) | Sprint 15 | Sprint 16 |
| Serving layout: `data/universe.json`, `data/status.json`, `data/fx/<CCY>.csv`, `data/prices/<SYMBOL>.csv`, `data/events/<SYMBOL>.csv` | Sprint 15 | Sprints 16, 19, 20, 23 |
| Hash routes and view names on the redesign frontend | Sprint 15 | Sprints 18, 19, 21, verify skill |
| Verify-skill surface: launch and doctor helpers plus journey evidence format | Sprint 15 | Every sprint exit gate |
| Ledger storage `sg-invest.portfolio.v1` and trade schema including explicit fees | Sprint 17 | Sprints 21, 23 |
| Canonical dataset root layout on the `data` branch (per-year CSV) | Sprint 16 | Sprint 23 deploy |

## Sprint graph

Order and dependencies. Sprints run one at a time unless marked parallel here with disjoint file sets.

| Sprint | Outcome | Tier | Depends on | Parallel with |
| --- | --- | --- | --- | --- |
| 15 | Integrated redesign candidate boots and passes fixture gates | L | none | none |
| 16 | Real dataset refreshed, checked, published to data branch | L | 15 | 17 |
| 17 | Portfolio core-plus-safety | L | 15 | 16 |
| 18 | Hybrid interaction contract | L | 15, 17 | none |
| 19 | Discovery and coverage preview | L | 15, 16 | none |
| 20 | Tax and dividend clarity | M | 15, 16 | none |
| 21 | Accessibility and mobile evidence | M | 17, 18, 19, 20 | none |
| 22 | Documentation and runbooks | S | 16, 17, 20, 21 | none |
| 23 | Cutover to production | L | 15, 16, 17, 18, 19, 20, 21, 22 | none |
| 24 | Release hardening and usability evidence | M | 23 | none |

## Verification surface

Integrated app, fixture dataset: `node tools/serve.mjs --root frontend --data tests/fixtures/dataset --port 4173 --base /sg-investing-v1/`. Built real site: `.venv/bin/python -m sg_investing build-site --data <data-branch-worktree> --out site`, then serve its own data with `node tools/serve.mjs --root site --data site/data --base /sg-investing-v1/ --port 4173`. Checks: `npm run lint`, `npm test`, `.venv/bin/python -m pytest`, `.venv/bin/ruff check .`, `.venv/bin/ruff format --check .`, `npm run e2e`, `npm run check-data -- <serving-data-dir>`. Driver: the project `verify` skill ported in Sprint 15 (source skill on branch `skill/verify`, PR #13, is written for the legacy frontend and must be adapted, not assumed). Legacy `main` baseline gate, kept only until cutover: `python3 scripts/check_static_site.py` plus `node frontend/engine/selftest.mjs`, `node frontend/engine/parity/parity.mjs`, `node frontend/engine/property/property.mjs`, `node frontend/engine/worker-selftest.mjs`.

## Stop conditions

The run stops and writes to `Todo/attention.md` when: the done condition holds; every remaining sprint is blocked; a hard stop fires (an irreversible action is needed, secrets or credentials are missing and no sprint is independent, the repo state contradicts the plan in a way a replan cannot fix). A verified defect gets at most two fix rounds at its gate, then the sprint parks or blocks with the repro preserved.

## Global rules

Project-specific rules only. One production engine in `frontend/engine/`; the Python oracle in `tests/oracle/` is test-only and changes with the engine and `docs/architecture.md` together. Canonical data stays unadjusted and append-only. No live network in the normal test suite. Every sprint exit requires a `verify`-skill journey on the real surface with evidence saved, plus a plain-language `/bro` paragraph in the sprint Log naming what changed for the user. Contested technical forks (integration shape, ledger schema, date-entry contract) run through `arena` before implementation, with candidates in separate worktrees. Existing user ledgers must survive cutover through the Sprint 17 migration. The legacy tracker under `Todo/archive/legacy-2026/` is read-only history.
