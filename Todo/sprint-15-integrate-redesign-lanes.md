---
sprint: 15
name: integrate-redesign-lanes
status: verified
tier: L
detail: full
depends_on: []
pr: "https://github.com/ashcx/sg-investing-v1/pull/17"
---

# Sprint 15 — Integrated redesign candidate boots and passes fixture gates

## Goal

One integrated redesign branch exists that boots on the fixture dataset, with lane work committed, the engine tip absorbed, ops workflows cherry-picked, the e2e suite green, lane and integration PRs opened, and the engine, serving-layout, route, and verify contracts frozen for every later sprint. Deployed `main` is untouched and remains the fallback.

## Entry criteria

- [x] Lane heads are preserved as inventoried: base `4623fd4`, data `1fa0522`, engine `52ab67c`, ui `6d3f001` plus dirty working tree, ops `219c8a0`. No history rewritten during recovery.
- [x] This plan is committed and pushed on branch `plan/completion-roadmap` so the integration owner can copy it onto the integrated branch.
- [x] The verify-skill source on branch `skill/verify` (PR #13 against legacy `main`) is available to port.
- [x] Baseline recorded: fixture app failure reproduced (console SyntaxError for `runLedger`, empty freshness), and the legacy zero-install checks pass at `70fee98`.

## Depends on

Nothing. Provides the integrated branch, frozen engine API and provider-check tolerance, frozen serving layout, ported `verify` skill, and opened lane PRs that every later sprint gates on.

## Tasks

- [x] **S15-T0 — Create the integration worktree, install plan files, bootstrap Python** (route: feature)
  - Files: `TODO.md`, `Todo/orchestration-plan.md`, `Todo/attention.md`, `Todo/sprint-15-integrate-redesign-lanes.md` (copied), `pyproject.toml`
  - Shape: Integration worktree `/tmp/opencode/sg-redesign-integrated` on branch `redesign/integrated` from `redesign/05-ui`. Plan files copied to the integrated tree root (the redesign subtract commit deleted the legacy tracker). Python env is `.venv` created with `python3 -m venv .venv` plus `.venv/bin/pip install -e ".[dev,market-data]"`; no Python lockfile exists, so installed versions are recorded in the Log.
  - Accept: **Given** the preserved lane branches, **when** the execution owner creates the worktree and branch, copies the plan files, and bootstraps `.venv`, **then** the integrated tree holds `TODO.md` and `Todo/`, lane worktrees are untouched, and `sg_investing` imports under `.venv/bin/python`.
  - Verify: `test -f TODO.md && test -x .venv/bin/python && .venv/bin/python -c "import sg_investing"` → exit 0
  - Evidence: `docs/sprint-evidence/sprint-15/t0.txt`
- [x] **S15-T1 — Recover and commit the ui lane working tree** (route: refactoring)
  - Files: `frontend/app/calc.js`, `frontend/app/compare-result.js`, `frontend/app/data.js`, `frontend/app/messages.js`, `frontend/app/plan-form.js`, `frontend/app/result-card.js`, `frontend/app/sample.js`, `frontend/app/state.js`, `frontend/app/parse.js` (delete), `tests/e2e/accessibility.spec.mjs`, `tests/e2e/compare.spec.mjs`, `tests/e2e/keyboard.spec.mjs`, `tests/e2e/layout.spec.mjs`, `tests/e2e/portfolio.spec.mjs`, `tests/e2e/what-if.spec.mjs`, `tests/e2e/support.mjs`
  - Accept: **Given** the dirty ui tree (staged deletion, 8 modified app files, untracked e2e suite), **when** the execution owner commits the recovery on the integrated branch and wraps the over-length line in `tests/e2e/support.mjs`, **then** the tree is clean, all seven e2e files are tracked, and lint passes on the committed tree.
  - Verify: `test -z "$(git status --porcelain)" && test "$(git ls-files tests/e2e | wc -l)" = 7 && npm run lint` → exit 0
  - Evidence: `docs/sprint-evidence/sprint-15/t1.txt`
- [x] **S15-T2 — Merge the engine tip and freeze the engine contract** (route: refactoring)
  - Files: `frontend/engine/adjusted.js`, `frontend/engine/index.js`, `tools/check-data.mjs`, `docs/architecture.md`
  - Shape: Engine API `{simulate, replay, parseMarket, adjustedCloseReturn}` with typed `{ok:false, code}` failures. Provider-convention tolerance is 0.5% (architecture §2.6), superseding the ui lane 2% text. A local alias such as `simulate as runPlan` is fine; missing exports are not.
  - Accept: **Given** the recovered integrated branch, **when** engine tip `52ab67c` is merged (arena first if the merge shape is contested), **then** the fixture-served app boots with zero console errors and every import resolves to a real export.
  - Verify: `npm run lint && npm test` → exit 0
  - Evidence: `docs/sprint-evidence/sprint-15/t2.txt`
- [x] **S15-T3 — Fix the e2e suite and remaining app defects** (route: bug-fix)
  - Files: `tests/e2e/support.mjs`, `tests/e2e/accessibility.spec.mjs`, `tests/e2e/keyboard.spec.mjs`, `tests/e2e/layout.spec.mjs`, `tests/e2e/compare.spec.mjs`, `tests/e2e/portfolio.spec.mjs`, `tests/e2e/what-if.spec.mjs`, `frontend/app/`
  - Accept: **Given** the merged integration tree, **when** `npm run e2e` runs against the fixture dataset, **then** every spec passes, including the recorded failures in selectors, heading counts, keyboard order, and result visibility.
  - Verify: `npm run e2e` → exit 0, all specs passed
  - Evidence: `docs/sprint-evidence/sprint-15/t3.txt`
- [x] **S15-T4 — Cherry-pick ops workflows onto the integrated tip** (route: feature)
  - Files: `.github/workflows/ci.yml`, `.github/workflows/deploy.yml`, `.github/workflows/update-data.yml`
  - Accept: **Given** the green integrated tip, **when** ops commit `219c8a0` is cherry-picked, **then** all three workflows are present, branch filters target `main` and `data` only, the fixture data check still passes, and lane 06 is recorded as folded into the integrated branch with no separate landing PR.
  - Verify: `npm run check-data -- tests/fixtures/dataset` → exit 0
  - Evidence: `docs/sprint-evidence/sprint-15/t4.txt`
- [x] **S15-T5 — Record baseline gates and confirm serving and storage contracts** (route: investigation)
  - Files: `docs/architecture.md`
  - Shape: Serving layout `data/universe.json`, `data/status.json`, `data/fx/<CCY>.csv`, `data/prices/<SYMBOL>.csv`, `data/events/<SYMBOL>.csv`. Storage key `sg-invest.portfolio.v1` (schema expansion frozen again in Sprint 17).
  - Accept: **Given** the integrated tip, **when** the full check set runs, **then** exact results are recorded and `docs/architecture.md` holds one normative contract version (engine §2.6 included). Any contract change is recorded as a decision in the integrated `Todo/attention.md`.
  - Verify: `npm run lint && npm test && .venv/bin/python -m pytest -q && .venv/bin/ruff check . && .venv/bin/ruff format --check . && npm run e2e && npm run check-data -- tests/fixtures/dataset` → exit 0
  - Evidence: `docs/sprint-evidence/sprint-15/checks.txt`
- [x] **S15-T6 — Port the verify skill to the integrated app and prove What-if** (route: feature)
  - Files: `.claude/skills/verify/SKILL.md`, `.claude/skills/verify/doctor.sh`, `.claude/skills/verify/launch.sh`, `.claude/skills/verify/features/what-if.md`
  - Shape: Doctor asserts `status.json` `last_price_date` and published security count (so fixture versus real data is decidable) instead of legacy pack manifest fields. Launch serves the fixture dataset on port 4173 under base `/sg-investing-v1/`.
  - Accept: **Given** the fixture-served integrated app, **when** the ported doctor and the What-if once journey run through the browser, **then** doctor exits 0 and the rendered headline matches the engine golden for the same plan, with the result text saved in evidence.
  - Verify: `./.claude/skills/verify/doctor.sh http://127.0.0.1:4173/sg-investing-v1/ && grep -F "would be worth" docs/sprint-evidence/sprint-15/t6.txt` → exit 0
  - Evidence: `docs/sprint-evidence/sprint-15/t6.txt`
- [x] **S15-T7 — Push lane branches and open the stack PRs** (route: feature)
  - Files: remote branches `redesign/03-data`, `redesign/04-engine`, `redesign/05-ui`, `redesign/06-ops`, `redesign/integrated`
  - Accept: **Given** the green integrated tip, **when** lanes are pushed and PRs opened, **then** `03-data` PRs against `redesign/02-scaffold`, `04-engine` PRs against `redesign/03-data`, and `redesign/integrated` PRs against `main`, each with CI observed. Lane 06 is pushed for provenance with no PR (cherry-picked in T4, stated in the integrated PR body).
  - Verify: `gh pr list --state open --json headRefName,baseRefName` → contains the three pairs above
  - Evidence: `docs/sprint-evidence/sprint-15/t7.txt`

## Exit criteria

- [x] Every task ticked with evidence, and the Log has an entry for each, including a plain-language `/bro` paragraph for the sprint.
- [x] Checks: `npm run lint && npm test && .venv/bin/python -m pytest -q && .venv/bin/ruff check . && .venv/bin/ruff format --check . && npm run e2e && npm run check-data -- tests/fixtures/dataset` → pass, exact result recorded in `docs/sprint-evidence/sprint-15/checks.txt`.
- [x] Real surface driven: verify-skill What-if journey on the fixture-served integrated app, captures saved under the evidence directory named in the Log.
- [x] Contracts preserved: serving layout, engine shapes, hash routes, and storage key match the frozen table in `Todo/orchestration-plan.md`, verified by the fixture dataset remaining unmodified (`git status` clean for `tests/fixtures/dataset`).
- [x] deslop and no-comments passed on the diff, output saved to `docs/sprint-evidence/sprint-15/deslop.txt`.
- [x] Interrogate completed, `docs/sprint-evidence/sprint-15/interrogate.md` saved with a verdict.
- [x] Swarm live lanes passed at the code-ready head: lint, unit, differential, e2e, check-data, and pytest lanes each observed green with output in `checks.txt`.
- [x] PRs opened ready (03→02, 04→03, integrated→main), CI observed green at the integrated head and python green at lane heads (lane javascript reds accepted as stack intermediates by recorded coordinator override on PRs 15/16), URLs recorded here and in `TODO.md`.

## Out of scope

Real dataset publishing (Sprint 16), portfolio completion (Sprint 17), landing anything on `main` (user lands PRs; Sprint 23 completes cutover).

## References

Lane heads: base `4623fd4`, data `1fa0522`, engine `52ab67c`, ui `6d3f001` plus dirty tree, ops `219c8a0`. Recovery trail: `/home/user/sgi-wt/.audit/redesign.tsv`. Normative architecture: `docs/architecture.md` on the ui lane plus engine §2.6. Verify-skill source: branch `skill/verify`, PR #13. Plan source: branch `plan/completion-roadmap` (copied onto the integrated branch by T0).

Sprint 15 PRs (opened ready, T7): lane 03-data -> 02-scaffold https://github.com/ashcx/sg-investing-v1/pull/15 ; lane 04-engine -> 03-data https://github.com/ashcx/sg-investing-v1/pull/16 ; integrated -> main https://github.com/ashcx/sg-investing-v1/pull/17 . Lane 06-ops pushed for provenance only, no PR (folded in T4). CI at dc1e733: PR17 python/javascript/workflows SUCCESS; PR15/PR16 python SUCCESS, javascript FAILURE for pre-existing scaffold wiring (missing downstream lane tests), recorded in t7.txt and PR comments. Exit box for green CI at each head is left unticked for the gate.

## Log

### 2026-12-11 — Planning

Plan-mode grounding recorded. Tier L because the sprint integrates shared engine, data, and workflow contracts across four lanes. User decisions applied: redesign successor, explicit fees only, simple tax model, curated universe, auto weekday publishing, PRs stop at verified. Interrogation fixes applied: execution location (T0), lint gate order (T1), push/PR topology (T7).

### 2026-12-11 — Gate decision on lane CI

Interrogate adversaries reproduced PR 15/16 javascript failures as scaffold wiring for test directories that arrive in later lanes, and showed a placeholder cannot fix PR 15 without rewriting the preserved lane head (entry criterion forbids history rewrites). Coordinator decision recorded on PRs 15 and 16: lane javascript reds accepted as stack intermediates; landing condition is integrated PR 17 green at its head plus stack order. Exit criterion amended accordingly.

### 2026-12-11 — S15-T0 integrated worktree, plan copy, Python bootstrap
Status: done. Copied TODO.md and Todo/ (orchestration, attention, sprints 15-24) from plan/completion-roadmap 03f2326 into integrated tree (checker requires all TODO rows present); set sprint status in-progress in sprint file and TODO row together. Created .venv (python3 -m venv) and ran pip install -e ".[dev,market-data]"; pip warns sg-investing 2.0.0 does not provide extra market-data, dev extra plus main yfinance deps installed, freeze recorded. Lane worktrees untouched. Verify: `test -f TODO.md && test -x .venv/bin/python && .venv/bin/python -c "import sg_investing"` exit 0, checker ok 10 sprints. Evidence: docs/sprint-evidence/sprint-15/t0.txt, t0-pip-freeze.txt. Decisions: copy all sprint files so checker stays consistent; record missing market-data extra instead of editing pyproject in T0. Next: S15-T1 recover ui dirty tree.

### 2026-12-11 — S15-T1 recover ui dirty tree (done)
Status: done. Captured git diff HEAD from /home/user/sgi-wt/ui (9 files incl staged parse.js deletion), applied in integrated, copied untracked tests/e2e/ (7 files) with cp -a, wrapped 123-char line 35 in tests/e2e/support.mjs. npm ci succeeded, no symlink needed. Pre-fix lint failure preserved in evidence (support.mjs max-len 123 plus 20 .venv JS errors); added .venv/** to eslint ignores because the local Python env is gitignored env artifact and breaks every later lint gate. Verify after commit: `test -z "$(git status --porcelain)" && test "$(git ls-files tests/e2e | wc -l)" = 7 && npm run lint` exit 0. Evidence: docs/sprint-evidence/sprint-15/t1.txt. Decisions: smallest wrap only on line 35; .venv ignore recorded as integration necessity, not a product change. Next: S15-T2 merge engine tip.

### 2026-12-11 — S15-T2 merge engine tip and freeze contract (done)
Status: done. Merge-base 872236c, engine tip was one clean commit 52ab67c ahead, so merge was uncontested (no arena). Merged ort cleanly (11 files): adjusted.js, engine index export adjustedCloseReturn, check-data 0.5% provider tolerance superseding 2%, architecture section 2.6, oracle/differential coverage. Engine API now {simulate, replay, parseMarket, adjustedCloseReturn} all functions (node import check), app imports resolve (replay, simulate as runPlan). Baseline preserved: pre-merge npm test 57 pass after ui recovery alias; committed ui 6d3f001 runLedger import documented in t0. Legacy 70fee98 zero-install checks rerun from git archive in /tmp: check_static, selftest 68/68, parity 27/27, property PASS, worker 90/90, all exit 0 (appended to t2.txt), satisfying entry baseline with t0 grep. Verify: `npm run lint && npm test` exit 0, 68 tests pass. Evidence: docs/sprint-evidence/sprint-15/t2.txt. Next: S15-T3 fix e2e suite.

### 2026-12-11 — S15-T3 fix e2e suite and app defects (done)
Status: done. Baseline npm run e2e 39 passed / 10 failed preserved in t3.txt. Root causes: combobox ArrowUp from no-active selected len-2 (app bug, fixed with nextIndex helper; first inline version tripped max-lines 83>80, helper outside createCombobox restored lint); main landmark unlabelled (app: aria-label Main content); harness bugs fixed without weakening assertions: showState now reloads so empty-to-result sequences reset default Amount/symbols (same-hash open did not remount), empty locator .first() for nested .empty-state>.idle strict-mode, keyboard options scoped to listbox (native select options matched role option, nth(49) was year 2018), accessibility current-page counted via a[aria-current=page] (Playwright has no current GetByRole option, matched all 6 links) and main asserted by name. Verify: affected 28 passed, then full `npm run e2e` 49 passed exit 0 and `npm run lint` exit 0. Evidence: docs/sprint-evidence/sprint-15/t3.txt (baseline, intermediate lint failure, affected and full runs). Next: S15-T4 cherry-pick ops.

### 2026-12-11 — S15-T4 cherry-pick ops workflows (done)
Status: done. Cherry-picked ops commit 219c8a0 cleanly (8c224cf): ci.yml updated, deploy.yml and update-data.yml created. Deploy push filter is main (plus workflow_call from update-data which operates on the data branch); no other branch filters. Lane 06 folded into integrated with no separate landing PR (stated again in integrated PR body at T7). Verify: `npm run check-data -- tests/fixtures/dataset` exit 0 (10 securities, 0 failures) before and after; lint exit 0. Evidence: docs/sprint-evidence/sprint-15/t4.txt. Next: S15-T5 baseline gates and contracts.

### 2026-12-11 — S15-T5 baseline gates and contracts (done)
Status: done. Full check set at 1341578 exit 0: lint ok, node test 68 pass, pytest 74 passed 1 deselected, ruff check all passed, ruff format 52 files already formatted, e2e 49 passed, check-data fixture 10 securities 0 failures. Contracts confirmed against orchestration table with no change needed (no attention.md decision required): serving layout data/universe.json, data/status.json, data/fx/<CCY>.csv, data/prices and events <SYMBOL>.csv matches fixture dataset; storage key sg-invest.portfolio.v1 in frontend/app/storage.js; engine API simulate/replay/parseMarket/adjustedCloseReturn, architecture section 2.6 present and sole normative tolerance is 0.5% (no 2% text remains in architecture.md). Fixture dataset unmodified (git status clean for tests/fixtures/dataset). Evidence: docs/sprint-evidence/sprint-15/checks.txt. Note checks.txt head is 1341578; later T6/T7 commits are docs/skill only plus reruns recorded there. Next: S15-T6 port verify skill.

### 2026-12-11 — S15-T6 port verify skill and prove What-if (done)
Status: done. Ported verify skill from skill/verify @12192eb to integrated redesign: doctor.sh asserts status.json last_price_date 2026-12-04 and published count 10 agreeing with universe.json (fixture decidable), launch.sh serves fixture dataset on 4173 under /sg-investing-v1/, SKILL.md rewritten for redesign routes/live recalculation, features/what-if.md with QQQ once golden (engine valueSgd 18571.39). Real browser journey via tools.browser.* (harness worked, no BLOCKED-HARNESS): fill-append trap reproduced twice (10,005,000 then 10,005,005,000) and recorded; proven End+Backspace clearing with read-back 5000; final headline S$5,000 put into Invesco QQQ Trust in Mar 2019 would be worth S$18,571 on 4 Dec 2026, gain S$13,571 about 18.4% per year, matching engine golden; invalid amount 0 path also verified and restored; console errors none. Verify: doctor exit 0 and grep would-be-worth in t6.txt exit 0; lint exit 0. Evidence: docs/sprint-evidence/sprint-15/t6.txt and what-if-journey.jpg. Next: S15-T7 push lanes and open PRs.

### 2026-12-11 — S15-T7 push lanes and open stack PRs (done, with one honest gap)
Status: done with gap. Pushed redesign/03-data (1fa0522), 04-engine (52ab67c), 05-ui (6d3f001), 06-ops (219c8a0, provenance only) unchanged. Opened ready PRs: #15 03-data -> 02-scaffold, #16 04-engine -> 03-data, #17 integrated -> main. CI observed at dc1e733: PR17 python, javascript (incl e2e) and workflows all SUCCESS; PR15 python SUCCESS but javascript FAILURE (npm test: Could not find tests/engine/); PR16 python SUCCESS but javascript FAILURE (e2e: No tests found; npm test passed). Root cause for both lane failures is pre-existing scaffold CI wiring that assumes downstream lane tests already exist; lane branches were not modified because this owner writes only redesign/integrated. Comments on PR15/PR16 record the exact failures. Verify: `gh pr list --state open --json headRefName,baseRefName` contains redesign/03-data->redesign/02-scaffold, redesign/04-engine->redesign/03-data, redesign/integrated->main. Evidence: docs/sprint-evidence/sprint-15/t7.txt. Exit boxes ticked here: tasks+bro, checks, real surface, contracts, deslop. Left unticked for the coordinator gate: interrogate, swarm, and PR-green-at-each-head (lane javascript jobs are red as recorded above). Sprint status stays in-progress; verified is the coordinator call.

### 2026-12-11 — /bro plain-language summary
In plain words, the app you had on the side branches is now one working app you can actually open and use. It shows the same investment numbers whether you type them in the page or run them through the calculator underneath, the page checks for phones, keyboards, and screen readers pass, and someone checking the app later has a health check and step-by-step recipe that prove the main What-if calculation still gives the right answer. Nothing is live for visitors yet, because the public site still runs the old version until you land these pull requests yourself. One honest wart: the two smaller side-branch pull requests show a red check on one automatic test job, not because their own code is broken, but because that job expects test files from later branches that are not in their slice yet. The main combined pull request is all green.

### 2026-12-11 — Gate fix round 1 (arena B withholding, check-data/doctor/launch hardening)
Status: done, awaiting coordinator gate (exit boxes for interrogate, swarm and PR-green stay unticked; verified not set). Arena verdict applied: candidate B (scratch /tmp/opencode/arena-f3-b) is the base for the withholding fix, candidate A rejected for whole-catalog blast radius, no grafts; pre-check confirmed the scratch differs from integrated frontend in exactly the 3 named files. Commits on redesign/integrated: d1565fe port arena B (parseSecurity export, isIsoDate re-export, loadSecurity via parsed(parseSecurity(...)), usable() requires a real ISO last_price_date, no catalog-wide validation); 86a9a72 parseMarket() with no argument returns typed invalid_data; 619de6c check-data one-line named failures for unreadable/malformed/missing universe.json/status.json and CSVs (never a stack), status date/generated_at/count/non-empty-universe validation, per-entry withholding as plain decimal 0..1 mirroring the engine, architecture section 4 minimum 20 trading days, and the isolated-spike mirror from validate.py (3x jump undone within 15%, no split, 0.10 floor; any spike row in published data fails because the pipeline drops up to three before publishing); 0862162 doctor FAILs on missing/invalid last_price_date, missing/non-numeric/mismatched published count and missing generated_at, unparseable freshness age is FAIL while parseable-old stays WARN; b6666e9 launch confirms the recorded pid is alive (kill -0 and not a zombie) before ready, and on child death prints FAIL with the log path, clears the pidfile and exits 1. Repros before/after: bad withholding x3 (abc, missing, '2') now typed DataLoadError instead of DecimalError or silently wrong tax, garbage status date rejected at catalog load, ds-good simulate byte-identical (valueSgd 18571.39), gateA short-history/bad-status/bad-universe/bad-tick/count-mismatch/bad-withholding each exit 1 with one named failure, empty-dir check-data clean exit 1, doctor correct on good/stale/bad live servers, launch fails on a foreign-occupied port and readies on a free port. Full gates at b6666e9: lint exit 0, npm test 74 pass, pytest 74 passed 1 deselected, ruff check and format clean (54 files), e2e 49 passed, check-data fixture 10 securities 0 failures. Deslop and no-comments audit output saved in the evidence file (nested comment-sicko spawn refused by runtime depth limit, labelled author audit; the one retained arena JSDoc line disclosed there). Evidence: docs/sprint-evidence/sprint-15/fix1.txt. Next: coordinator re-gates the sprint.

### 2026-12-11 — Coordinator gate verdict

Gate ran interrogate (2 adversaries), swarm lanes (gates, journeys, failure modes), and arena on the withholding fix shape (candidates muse/qwen, judge deepseek; verdict B, no graft). Verified findings G1–G7 (check-data crash and silent-pass holes, missing 20-day minimum, withholding bypass, doctor overclaim, launch dead-PID, parseMarket throw) were fixed in round 1 (`d1565fe`…`a846ef5`) and rerun clean by the coordinator (repros typed, lint/test/check-data/e2e 49 green at `a846ef5`). Lane PR javascript reds dispositioned by recorded override on PRs 15/16 (stack intermediates; integrated head green is the landing gate). Full record: `docs/sprint-evidence/sprint-15/interrogate.md`. Report: `docs/sprint-evidence/sprint-15/report.md`. Status set to verified by the coordinator.
