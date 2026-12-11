---
sprint: 22
name: docs-runbooks
status: verified
tier: S
detail: full
depends_on: [16, 17, 20, 21]
pr: "https://github.com/ashcx/sg-investing-v1/pull/24"
---

# Sprint 22 — README, deployment, and data-update runbooks

## Goal

A new operator can run, test, build, deploy, and refresh the redesign from the README alone, following only commands proven in earlier sprint evidence. Every user-facing limitation (explicit-fees-only costs, simple tax model, curated universe, warm-cache offline) is documented where users and maintainers will find it.

## Entry criteria

- [ ] Sprints 16, 17, 20, and 21 verified on the integrated stack, including proven pipeline, portfolio, tax, and accessibility commands.
- [x] Baseline recorded: current README stub and missing runbooks inventoried, with every stale legacy command or path named before rewriting.

## Depends on

Sprint 16 provides proven update and deploy-build commands. Sprints 17, 20, and 21 provide the final surfaces and behaviours to document.

## Tasks

- [x] **S22-T1 — Real README from proven commands** (route: feature)
  - Files: `README.md`, `docs/architecture.md`
  - Accept: **Given** a clean checkout of the integrated stack, **when** a new operator follows the README, **then** install, fixture serve, test, lint, check-data, build-site, and e2e commands all run as written and lead to a working local site, with no legacy pack, R2, adapter, or sprint-system instructions presented as current.
  - Verify: `npm run check-data -- tests/fixtures/dataset` → exit 0
  - Evidence: `docs/sprint-evidence/sprint-22/t1.txt`
- [x] **S22-T2 — Deployment and data-update runbooks** (route: feature)
  - Files: `docs/deployment.md` (new), `docs/data-updates.md` (new)
  - Accept: **Given** the ops workflows on the integrated stack, **when** an operator follows the runbooks, **then** weekday update, `data` branch publishing, exclusion-cap operating procedure, manual dispatch, workflow re-enable at cutover, and rollback pointer are each documented with the exact commands proven in Sprint 16 evidence.
  - Verify: `grep -c "check-data" docs/deployment.md docs/data-updates.md` → at least 1 match per file
  - Evidence: `docs/sprint-evidence/sprint-22/t2.txt`
- [x] **S22-T3 — Methodology and limitations note** (route: feature)
  - Files: `docs/architecture.md`, `README.md`
  - Accept: **Given** a reader checking assumptions, **when** they open the methodology and limitations sections, **then** explicit-fees-only costs, the simple tax model (30% US withholding, ex-date crediting, inferred accumulating, unknown income source), the curated universe rationale, dual funding mode semantics, and the warm-cache offline limitation are each stated plainly with pointers to the governing architecture sections.
  - Verify: `grep -n "ex-date" docs/architecture.md README.md` → at least 1 match per file
  - Evidence: `docs/sprint-evidence/sprint-22/t3.txt`
- [x] **S22-T4 — Documentation accuracy verification** (route: feature)
  - Files: `README.md`, `docs/deployment.md`, `docs/data-updates.md`, `docs/architecture.md`
  - Accept: **Given** the rewritten docs, **when** every command block and code reference is checked against the integrated tree, **then** each command exists and runs or is marked with its prerequisite, links resolve, and no unlabelled legacy path (`build_data_packs`, `check_static_site`, `sg-invest-pack-base`, `frontend/data/packs`) is presented as current.
  - Verify: `grep -rn "build_data_packs\|check_static_site\|sg-invest-pack-base" README.md docs/deployment.md docs/data-updates.md || true` → no matches except lines explicitly labelled legacy
  - Evidence: `docs/sprint-evidence/sprint-22/t4.txt`

## Exit criteria

- [x] Every task ticked with evidence, and the Log has an entry for each, including a plain-language `/bro` paragraph for the sprint.
- [x] Checks: `npm run lint && npm test && .venv/bin/python -m pytest -q && npm run e2e` → pass, exact result recorded in `docs/sprint-evidence/sprint-22/checks.txt`.
- [x] Real surface driven: documented README commands executed from a clean state on the integrated app, captures saved and named in the Log.
- [x] Contracts preserved: no code or behaviour change (documentation only), verified by the full check set passing and the diff touching only `README.md` and `docs/`.
- [x] deslop and no-comments passed on the diff, output saved to `docs/sprint-evidence/sprint-22/deslop.txt`.
- [x] Independent diff review completed against the Goal, `docs/sprint-evidence/sprint-22/interrogate.md` saved with a verdict.
- [x] PR opened ready stacked on Sprint 21, CI observed green at the head, URL recorded here and in `TODO.md`.

## Out of scope

New architecture decisions (recorded in `docs/architecture.md` by the producing sprint). Legacy document migration beyond runbook successors. Sprint 23 cutover execution and workflow re-enabling.

## References

Proven commands: Sprint 15 checks, Sprint 16 pipeline evidence (`docs/sprint-evidence/sprint-16/`). Stale stub: redesign `README.md` ("mid-redesign"). Legacy successors on `main`: `docs/deployment.md`, `docs/data-updates.md` via `git show main:<path>` until cutover moves them. PR: https://github.com/ashcx/sg-investing-v1/pull/24 (stacked on `redesign/sprint-21`, CI green observed at `a41cb40c`, run 48832562027).

## Log

### 2026-12-11 — Planning

Outline expanded at entry. Tier S because the change is documentation only.

### 2026-12-11 — Entry baseline (done)

Status: done. Bootstrapped `.venv` (`pip install -e ".[dev,market-data]"` exit 0; Python 3.12.3, pytest 9.2.0, ruff 0.17.7, yfinance 1.8.0; pyproject defines no `market-data` extra) and `npm ci` exit 0 (Node v22.23.2, npm 10.9.8, 85 packages, 0 vulnerabilities). Recorded the README stub inventory, the missing runbooks, and every stale legacy command/path from `main` before rewriting. Evidence: `docs/sprint-evidence/sprint-22/baseline.txt`. Next: T1.

### 2026-12-11 — S22-T1 real README (done)

Status: done. Replaced the 11-line stub with install, fixture serve, verify-skill launch/doctor, real-site build (data-branch worktree prerequisite stated), check commands, and a short methodology/limitations summary. The stub claim that a scheduled job already keeps data fresh is gone. Links to `docs/deployment.md` and `docs/data-updates.md` resolve at T2. Verify: `npm run check-data -- tests/fixtures/dataset` exit 0 (10 securities, 0 failures); verify launch/doctor PASS on the fixture site; `build-site` from a real data-branch worktree exit 0 and `npm run check-data -- site/data` exit 0 (1,156 securities, 1,156 checks, 0 failures). Evidence: `docs/sprint-evidence/sprint-22/t1.txt`. Decision: document the pip command exactly as bootstrapped, with a note that pyproject has no `market-data` extra. Next: T2.

### 2026-12-11 — S22-T2 runbooks (done)

Status: done. Wrote `docs/deployment.md` (single Pages path from `main` plus `data`, CI gates, manual dispatch and workflow re-enable as Sprint 23 cutover procedure, rollback split by code and data) and `docs/data-updates.md` (canonical vs serving layouts, weekday update steps, local manual update, data-branch publish, exclusion-cap procedure with the Sprint 16 basis of 62, manual dispatch after cutover). Both state plainly that the redesign workflows are not registered before cutover. Verify: `grep -c "check-data"` gives 7 in deployment.md and 6 in data-updates.md. CLI help for `bootstrap`, `exclude`, `gh workflow run`, and `gh workflow enable` matches every documented form. Evidence: `docs/sprint-evidence/sprint-22/t2.txt`. Decisions: `gh` commands use workflow display names; rollback text warns that a re-run does not pin a commit because deploy checks out the `main` tip. Next: T3.

### 2026-12-11 — S22-T3 methodology and limitations (done)

Status: done. Added architecture section 6, a plain-language summary of explicit-fees-only costs, the simple tax model (0.30 US withholding, ex-date crediting, inferred accumulating, unknown income source), the curated 1,289-symbol universe with by-design exclusions, dual funding-mode semantics with the reclassification warning, warm-cache offline, and the provider bound on checks. Each item points at its governing section and states that the governing section wins. No README change was needed. The T1 README summary already carried all five items in short form. Verify: `grep -n "ex-date"` matches 4 times in `docs/architecture.md` and 1 time in `README.md`. Evidence: `docs/sprint-evidence/sprint-22/t3.txt`. Next: T4.

### 2026-12-11 — S22-T4 accuracy verification (done)

Status: done. The sprint grep for legacy strings returns no matches in README.md, docs/deployment.md, or docs/data-updates.md. A committed checker (`docs/sprint-evidence/sprint-22/check_docs.py`) resolves every relative link and anchor in the four docs, confirms every referenced npm script and sg_investing subcommand exists, and inventories all 40 fenced command lines. Its first run failed on a checker regex that truncated `e2e` to `e`. The checker was fixed, not the docs. The built real site served from `site/data` passes the doctor with 1,156 securities. Every documented command is marked executed here, executed in the exit checks, proven in Sprint 16, or prerequisite on Sprint 23 cutover. Evidence: `docs/sprint-evidence/sprint-22/t4.txt`. Next: exit checks, deslop and no-comments, then the PR.

### 2026-12-11 — Exit checks and audits (done, coordinator gate pending)

Status: checks done. Full set at `f1b22ebd`, then a fix round at `a0e3dc7e`: lint exit 0, npm test 123 pass, pytest exit 0, e2e 165 passed, fixture check-data 0 failures, real check-data 1,156 securities with 0 failures. Ruff failed on the evidence checker (print bans) and passed after the fix. Evidence: `docs/sprint-evidence/sprint-22/checks.txt`. Real surface: the README fixture and built-site commands were executed as written (launch and doctor PASS on the fixture site; doctor PASS with 1,156 securities on the built real site). Evidence: `t1.txt` and `t4.txt`. Contracts and real-surface exit boxes stay unticked for the coordinator gate, as briefed. Deslop and no-comments ran as a labelled author audit because the nested reviewer spawn was refused at the depth limit. Zero deletions. One module docstring retained and disclosed. Evidence: `deslop.txt`. PR follows separately.

In plain words (the `/bro` paragraph): before this sprint, the front page of the project was an eleven-line stub that said the full instructions would arrive later, even though the app itself was finished. Two operator manuals that existed for the old site simply were not in the new one. Now a new person can clone the project, install it, run it with sample data, build it with the real data, and test everything by following one readme. The two manuals explain how the weekday data refresh works, how the site gets published, how to handle securities whose numbers fail checks without throwing away too many, and how to turn the automated publishing on at launch. Nothing about the app itself changed. Only the instructions caught up with it. One honest limit stays printed in several places. The publishing automation is written and tested piece by piece, but it only switches on when the new version replaces the old site, and that switch is the next sprint's job.

PR opened ready, stacked on `redesign/sprint-21`: https://github.com/ashcx/sg-investing-v1/pull/24. CI observed green at `a41cb40c` (run 48832562027: python, javascript, and workflows jobs pass). Status stays `in-progress` in the frontmatter and `TODO.md`, not verified. The contracts, real-surface, interrogate, and PR exit boxes stay unticked for the coordinator gate.

### 2026-12-12 — Gate fix round 1

Status: done. Closed the ten verified gate defects in documentation and the evidence checker only, with no product code change. The checker now scans all four docs with historical-marker-only exemptions, validates sg_investing subcommands and flags derived from the `cli.py` parser definitions, referenced npm scripts, and inline, reference-style, and HTML links. The pre-fix checker passed every mutation case. The strengthened checker fails each one and passes the pristine docs. A scratch clone with a deliberately stale local `data` ref built 1,158 securities through the old worktree form and 1,156 through the documented detached `origin/data` form. The runbooks now state the interim-publish landing risk, revert-via-PR rollback, the baseline-first exclusion cap with its floor formula, fetch-and-compare publish guards with a no-change skip, and the token and permission prerequisites. Full gates pass at the fixed head. Evidence: `docs/sprint-evidence/sprint-22/fix1.txt`. Contracts, interrogate, swarm, real-surface, and PR boxes stay unticked for the coordinator gate. Status stays `in-progress`, not verified.

### 2026-12-12 — Coordinator gate verdict

Gate ran interrogate (A muse BLOCK on stale-data build, universe truth, checker holes; B muse replacement on runbook operability), swarm lanes (gates 8/8, journeys e2e 165, failures checker mutations FAIL pre-fix), with arena not triggered (fixes prescribed by repros). Ten verified defects (stale detached form, universe contradictions, checker legacy/flag/anchor holes, enable-by-name, interim-publish warning, rollback commands, cap baseline and rounding, precedent correction, publish guards, prerequisites, weekday wording) were fixed in round 1 and rerun clean by the coordinator: mutation corpus fails named on wrong flag, R2 instruction, architecture packs path, and reference anchor while pristine docs pass; stale-local scratch build via documented detached form yields 1156 securities with DU4 absent. Full record: `docs/sprint-evidence/sprint-22/interrogate.md`. Report: `docs/sprint-evidence/sprint-22/report.md`. Status set to verified by the coordinator.
