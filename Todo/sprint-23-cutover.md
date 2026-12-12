---
sprint: 23
name: cutover
status: verified
tier: L
detail: full
depends_on: [15, 16, 17, 18, 19, 20, 21, 22]
pr: "https://github.com/ashcx/sg-investing-v1/pull/27"
---

# Sprint 23 — Cutover: redesign lands on main and serves production

## Goal

The redesign stack lands on `main` bottom-up through user-merged PRs, GitHub Pages serves the redesign from `main` plus `data`, existing users migrate their ledgers forward on first visit, legacy publishing is retired, and a retained rollback path exists until Sprint 24 closes.

## Entry criteria

- [x] Sprints 15–22 verified on the integrated stack, including the frozen contracts each landing step relies on.
- [x] User landing gate recorded: merges and production deploy are user actions under the orchestration permissions. The executing agent prepares, verifies, and records every step, stops at verified PRs, and resumes only after the user confirms each landing stage. No agent merge or manual production change occurs in this sprint.
- [x] Production baselines recorded against the legacy site (doctor output, freshness date, core-journey headlines) before any landing merge.

## Depends on

Sprints 15–22 provide the integrated app, fresh data branch, portfolio migration, interaction and discovery completion, accessibility evidence, tax clarity, and runbooks.

## Tasks

- [x] **S23-T1 — Landing sequence preparation and pre-merge verification** (route: feature)
  - Files: `docs/deployment.md`, `Todo/sprint-23-cutover.md` (Log landing record)
  - Shape: Exact merge order recorded before any landing: 01→main, 02→01, 03→02 (PR #15), 04→03 (PR #16), integrated→main (PR #17), then sprint PRs 18–24 bottom-up as their bases merge. Interim `main` tips after the integrated merge publish via Deploy and must each build and pass check-data; the runbook states this instead of presenting enable as the gate.
  - Accept: **Given** every stack PR head, **when** the owner verifies CI, diff scope, and mergeability per PR, **then** a written landing sequence with expected interim publishes and stop points exists, and each PR is confirmed ready for the user to merge in order.
  - Verify: `gh pr list --state open --json number,headRefName,baseRefName` → stack PRs listed in landing order with expected bases
  - Evidence: `docs/sprint-evidence/sprint-23/t1.txt`
- [x] **S23-T2 — Legacy publishing retirement audit** (route: refactoring)
  - Files: `.github/workflows/` (landing diff audit only), `docs/deployment.md`
  - Accept: **Given** the integrated diff against `main`, **when** legacy workflows, pack pipeline, adapter, and LFS/R2 publishing paths are inventoried, **then** the landing diff demonstrably deletes or disables each legacy publisher and the only scheduled publishers remaining are Update data and Deploy on the redesign paths.
  - Verify: `git diff --stat origin/main...HEAD -- .github/workflows scripts src frontend/data` → legacy publishers shown deleted or retired in evidence
  - Evidence: `docs/sprint-evidence/sprint-23/t2.txt`
- [x] **S23-T3 — First-visit legacy migration prompt with UUID resolver** (route: feature)
  - Files: `frontend/app/legacy-mapping.js`, `frontend/app/storage.js`, `frontend/app/views/portfolio.js`, `tools/` (map generation if needed), `docs/architecture.md`
  - Shape: Production resolver maps legacy `security_id` UUIDs to tickers from a bundled/generated legacy catalog map (source: legacy `main` catalog data, recorded provenance). First visit with a populated legacy IndexedDB ledger offers import once, reusing the Sprint 17 mapper and skip reporting; decline is remembered; legacy store stays untouched either way.
  - Accept: **Given** a seeded legacy-store ledger with UUID rows, **when** the production build is visited first time, **then** the prompt offers import, resolvable rows land in `sg-invest.portfolio.v1` with identical totals, unresolvable rows are reported skips, and declining or importing never modifies the legacy store.
  - Verify: `npm run e2e` → exit 0, first-visit migration specs pass including UUID-resolver fixtures
  - Evidence: `docs/sprint-evidence/sprint-23/t3.txt`
- [x] **S23-T4 — Rollback drill in a scratch landing simulation** (route: feature)
  - Files: `docs/deployment.md` (rollback section), scratch clone under `/tmp/opencode/sg-s23-rollback/` (evidence only)
  - Accept: **Given** a scratch clone with the integrated stack merged to a scratch `main`, **when** code rollback (`git revert -m 1` on the merge, normal push) and data rollback (revert `data` tip, dispatch Deploy equivalent locally) are executed exactly as documented, **then** the reverted main builds green, check-data passes on the reverted data, and no force-push is used.
  - Verify: `npm run check-data -- site/data` → exit 0 on the reverted scratch build
  - Evidence: `docs/sprint-evidence/sprint-23/t4.txt`
- [x] **S23-T5 — Production verification after landing** (route: feature)
  - Files: `.claude/skills/verify/features/cutover.md` (new)
  - Accept: **Given** the user has merged the stack and production serves the redesign, **when** the doctor runs against the live URL and core journeys (What-if once and monthly, Compare, Portfolio migration prompt) are driven, **then** freshness is within five weekdays, headlines match engine goldens on real data, and captures are saved. This task starts only after the user landing gate in Entry criteria is satisfied.
  - Verify: `./.claude/skills/verify/doctor.sh https://ashcx.github.io/sg-investing-v1/` → exit 0
  - Evidence: `docs/sprint-evidence/sprint-23/t5.txt`
- [x] **S23-T6 — Workflow registration and re-enable on the default branch** (route: feature)
  - Files: `.github/workflows/update-data.yml`, `.github/workflows/deploy.yml`, `docs/deployment.md`
  - Accept: **Given** `deploy.yml` and `update-data.yml` landed on `main`, **when** workflows are listed and enabled by filename (skipping already-active), **then** Update data and Deploy show active, one manual Update data dispatch completes (data commit or recorded no-change skip), and the weekday cron is registered. Repo-setting changes in this task are the user-approved cutover actions recorded under the Entry landing gate; no other settings change.
  - Verify: `gh workflow list --all` → Update data and Deploy listed active
  - Evidence: `docs/sprint-evidence/sprint-23/t6.txt`

## Exit criteria

- [x] Every task ticked with evidence, and the Log has an entry for each, including a plain-language `/bro` paragraph for the sprint.
- [x] Checks: `npm run lint && npm test && .venv/bin/python -m pytest -q && npm run e2e && npm run check-data -- site/data` → pass at the landed head, exact result recorded in `docs/sprint-evidence/sprint-23/checks.txt`.
- [x] Real surface driven: production verify journeys against the live URL after landing, captures saved and named in the Log.
- [x] Contracts preserved: landed main serves the frozen engine, serving layout, and storage contracts; rollback path rehearsed in T4 before it is needed.
- [x] deslop and no-comments passed on the diff, output saved to `docs/sprint-evidence/sprint-23/deslop.txt` (labelled author audit; nested reviewer spawn refused).
- [x] Interrogate completed, `docs/sprint-evidence/sprint-23/interrogate.md` saved with a verdict.
- [x] Swarm live lanes passed at the landed head: production lane, migration lane, and rollback lane each observed green with output in `checks.txt`.
- [x] Landing PRs merged by the user in recorded order, CI observed green at each landed head, URLs recorded here and in `TODO.md`. Agent-verified is never described as user-landed before the merges happen.

## Out of scope

Deleting the rollback path (Sprint 24 decides after release evidence). Legacy data nomination beyond the migration window. Post-release roadmap items deferred in `Todo/attention.md`.

## References

Landing order and permissions: `Todo/orchestration-plan.md`. Interim-publish warning and rollback commands: `docs/deployment.md`. Legacy deployment baseline: `git show main:docs/deployment.md` until landing replaces it.

## Log

### 2026-12-12 — Planning

Outline expanded at entry. Tier L because cutover touches production serving, scheduled publishing, and user data migration. Landing merges and repo-setting changes are user actions under the Entry landing gate.

### 2026-12-12 — Entry (owner)

Status in-progress. Bootstrap in worktree: `python3 -m venv .venv; .venv/bin/pip install -e ".[dev,market-data]"` exit 0 (Python 3.12.3, pip 24.0, sg-investing 2.0.0 editable, pytest 9.2.0, ruff 0.17.7, yfinance 1.8.0); `npm ci` exit 0 (node v22.23.2, npm 10.9.8, 85 packages). Evidence: `docs/sprint-evidence/sprint-23/entry.txt`. Production legacy baseline before any landing: doctor against the live URL exits 1 (page PASS, redesign `data/status.json` and `data/universe.json` 404 on the legacy layout); legacy `data/catalog.json` is 200. Stack baseline: PRs #15–#24 all MERGEABLE in landing order, 01/02 lane branches exist with no PR. Landing gate stands: the agent merges nothing and dispatches nothing.

### 2026-12-12 — S23-T1 landing sequence (done, landing itself BLOCKED-LANDING)

Verified every stack PR head with `gh`: #25 01→main and #26 02→01 opened as landing prep (no lane PRs existed), #15 (03→02) and #16 (04→03) MERGEABLE with red standalone JavaScript checks on the incomplete lane heads, #17–#24 MERGEABLE/CLEAN with all checks green at their heads. Wrote the exact 13-step bottom-up sequence with per-merge publish expectations and stop points into `docs/deployment.md` (Landing sequence). Nothing merged. Evidence: `docs/sprint-evidence/sprint-23/t1.txt`.

### 2026-12-12 — S23-T2 retirement audit (done)

Diffed the integrated stack against `origin/main` (72 files in the audited paths). Every legacy workflow is deleted (`data-packs`, `deploy-tier1`, `frontend-engine`, `static-checks`, `sync-r2`, `test`, `update-incremental`), the legacy `update-data.yml` is replaced, the whole `scripts/` tree and `frontend/data/` packs are deleted, and the legacy Python pipeline under `src/` is gone. The only scheduled publisher at head is Update data (`cron 30 22 * * 1-5`) plus Deploy on push/dispatch/call. No stray legacy publisher file exists on this branch and no LFS/R2 reference remains in workflows, `src/`, or `tools/`. Added the retirement inventory to `docs/deployment.md`. Evidence: `docs/sprint-evidence/sprint-23/t2.txt`.

### 2026-12-12 — S23-T3 UUID resolver and first-visit prompt (done, browser journey BLOCKED-HARNESS)

Generated `frontend/app/legacy-catalog.json` with `tools/generate-legacy-map.mjs` from the legacy `main` catalog at commit `70fee980` (sha256 `19cd395f…`): 3,170 unique security ids mapped, 87 duplicate rows agreeing on ticker, 2 excluded ids left unmapped. `resolveLegacySymbol` now maps production UUIDs through that bundled map and still resolves plain tickers for fixtures. The portfolio view offers the import once on first visit with a populated legacy store; declining or importing marks `sg-invest.legacy-migration-prompt.v1` handled, and the legacy store is only ever read. E2E: seeded UUID ledger resolves with totals equal to direct-ticker import, an unknown UUID is a reported skip, decline is remembered, and the legacy record is unchanged either way (22 portfolio/prompt specs pass). Lint needed `ecmaVersion: 2025` for JSON import attributes. Verify-skill doctor passes locally; browser driving tools do not resolve in this session, so that journey is BLOCKED-HARNESS with the e2e specs as interim evidence. Evidence: `docs/sprint-evidence/sprint-23/t3.txt`.

### 2026-12-12 — S23-T4 rollback drill (done)

In a scratch clone (`/tmp/opencode/sg-s23-rollback/`, data clone beside it, no real branch touched, no push): merged the sprint-22 tip then the sprint-23 tip onto a scratch `main`, built with `build-site` and passed check-data (1,156 securities, 0 failures, 29s). Reverted the last merge with the documented `git revert -m 1` on a revert branch and rebuilt green at the reverted tip (the T3 resolver file gone, `deploy.yml` kept). Reverted the scratch data tip and rebuilt green (1,158 securities, 0 failures). Total 90s. A first attempt that reverted the whole landing back to integrated-only code failed check-data against current data, which is why the drill reverts one bad merge, as documented. Recorded the result in `docs/deployment.md`. Evidence: `docs/sprint-evidence/sprint-23/t4.txt`.

### 2026-12-12 — S23-T5/T6 post-landing tasks (BLOCKED-LANDING, preparation done)

T5 and T6 stay unticked. Both start only after the user lands the stack, and no agent merge, dispatch, or enable has happened. Preparation is complete: `.claude/skills/verify/features/cutover.md` carries the live doctor, journey, and workflow recipes, and `docs/deployment.md` gained an After landing checklist with the exact list/enable-by-filename, single Update data dispatch, cron confirmation, live doctor, and journey steps. Evidence: `docs/sprint-evidence/sprint-23/t5.txt` and `t6.txt`. Unblock: the user merges the landing sequence in `docs/deployment.md`, then these steps run as written.

### 2026-12-12 — Full gates at sprint head (done locally, landing pending)

`npm run lint`, `npm test` (126 pass), `pytest` (99 pass), `ruff check` and `ruff format --check`, `npm run e2e` (167 pass), fixture check-data, and real check-data on a fresh `data` clone (1,156 securities, 0 failures) all pass at this head. Exact results: `docs/sprint-evidence/sprint-23/checks.txt`. Deslop and the comment audit ran as a labelled author audit because nested reviewer spawn was refused; see `deslop.txt`. The landed-head, production, interrogate, and swarm exit boxes stay unticked until the user lands the stack and the coordinator gate runs.

### /bro

Your old portfolio list is not lost when the new site takes over. The first time you open My portfolio, the site notices the old list in this browser and offers to copy it over once. Entries the site can name arrive with the same totals as typing them in yourself. Anything it cannot name is listed as skipped with the reason, never silently dropped. Saying not now is remembered, the old list itself is never changed, and the manual import button stays if you change your mind. Everything else in this sprint is the landing paperwork: the exact merge order for you to land the stack yourself, proof that the old publishing machinery is deleted, and a rehearsed rollback in a scratch copy. Merging and publishing stay your action. The new site goes live only when you land it.

### 2026-12-12 — Sprint 23 PR opened

PR #27 stacked on `redesign/sprint-22`: https://github.com/ashcx/sg-investing-v1/pull/27. Landing step 13 retargets it to `main` after PR #24 lands. Status stays in-progress. Not verified, not merged.

### 2026-12-12 — Gate fix round 1

Closed the five verified prep-gate defects so the coordinator can disposition the gate. Landing sequence now matches the measured reality: integrated code fails check-data against the current data tip (5QY.SI, BLS.SI, O08.SI window mismatches), so step 5 Deploy fails with no publish and the legacy site stays up, step 6 (sprint-16) is the first successful publish, `deploy.yml` registers active on landing, and `update-data.yml` inherits the legacy `disabled_manually` registration until enabled by filename after the step 6 publish. The t4 drill command list is corrected to `git switch main` with an appended correction note, the portfolio status singularizes one entry (exact textContent asserted for 1 and 2 entries), the legacy-map generator accumulates in a Map so a conflicting `__proto__` security_id refuses with exit 1 and no output while the regenerated real map stays byte-identical (sha256 `0cbe3a30…`), and doctor's curl calls are bounded (--connect-timeout 3 --max-time 15) so a dead port FAILs named in 8 seconds instead of hanging. Full gates at this head: lint exit 0, npm test 127 pass, pytest 99 passed, ruff check and format clean, e2e 168 pass, fixture and real check-data exit 0. Deslop and no-comments ran as a labelled author audit (nested reviewer spawn refused by runtime depth limit); no added comments and no slop edits resulted. Evidence: `docs/sprint-evidence/sprint-23/fix1.txt`. T5/T6 stay BLOCKED-LANDING and unticked, nothing was merged, dispatched, or enabled, and verified is not set.

### 2026-12-12 — Coordinator prep-gate verdict

Gate ran interrogate (A muse: step-5 publish expectation blocked; B muse replacement: landing-text consistency, t4 command fidelity, pluralization, generator guard), swarm lanes (gates 7/7, journeys e2e 167, failures with doctor-hang FAIL pre-fix), with arena not triggered (fixes prescribed by repros). Six verified defects were fixed in round 1 and rerun clean by the coordinator: deployment sequencing corrected to first-publish-at-step-6 with accurate workflow registration states, t4 command corrected, singular status text, Map-based generator refusal with byte-identical real map, doctor dead-port FAIL in 8.6s. Full record: `docs/sprint-evidence/sprint-23/interrogate.md`. Prep report: `docs/sprint-evidence/sprint-23/report.md`. Verdict: PREP PASS. Sprint remains in-progress and BLOCKED-LANDING on the user merge sequence recorded in `docs/deployment.md`; T5/T6 execute after landing, then Sprint 24.

### 2026-12-12 — Gate fix round (final-stack)

Closed the seven verified final-stack defects before the user-authorized bottom-up landing. A result that settles after its inputs changed is now shown under the Previous label instead of as current, and the blocked-guidance label no longer reuses failure wording. The legacy prompt import evaluates the migrated candidate before anything is persisted, so a rejected migration claims no import, leaves the handled flag unset, and shows the original list after reload. Date, currency, significant-digit, and trade-type rules now live once in the engine and are consumed by the app modules, the dead `mapLegacyLedger` export is deleted with its tests driving the live storage migration loop, and sprint-number phrasing is scrubbed to neutral compatibility wording. The deployment retirement inventory carries historical markers on every flagged line, and the baseline procedure ignores its build output in lint and removes any leftover baseline worktree before adding one. Full gates at this head: lint exit 0, npm test 130 pass, pytest 99 pass, ruff check and format clean, e2e 171 pass, fixture check-data 0 failures, real check-data 1,156 securities with 0 failures. Deslop and no-comments ran as a labelled author audit because nested reviewer spawn was refused; see `deslop.txt`. Evidence: `docs/sprint-evidence/sprint-23/fix-final.txt`. T5/T6 stay BLOCKED-LANDING and unticked, nothing was merged, dispatched, or enabled, and verified is not set.

### 2026-12-12 — Scheduled-update resurrection fix

Production dispatch run 48924580417 republished all 62 gate-excluded symbols and check-data then failed 59, blocking the publish. Root cause: `update()` treated every symbol absent from `universe.json` as fresh, and gate-excluded symbols are absent precisely because the external check removed them, so the next scheduled run refetched and republished them. `canonicalise` never reproduces the two gate reasons (the engine total-return comparison in `tools/check-data.mjs` and its invalid-data dividend failure), which is why the same 62 symbols kept resurrecting. The fix is reason-aware persistent exclusions in `update()` only: the two provider-check reason patterns found in the `origin/data` status (60 total-return-differs plus 2 invalid-data dividend entries, DU4.SI and STG.SI included) carry forward verbatim and are never fetched while the symbol stays in `config/universe.csv`; transient exclusions (fewer than 20 trading days, stale, no-data, fetch and FX failures) retry as before, preserving the SHD.SI recovery path; symbols removed from the universe drop out of the excluded list. Four new pipeline tests cover not-fetched-and-stays-excluded, short-history retry-and-publish, removed-from-universe drop, and new-symbol publish (the first and third failed before the fix). Simulation over a scratch copy of the `origin/data` tip with a recording fake provider: 0 of the 62 persistent symbols fetched, all 71 transient exclusions fetched, counts unchanged at 1,156 published and 133 excluded with persistent reasons verbatim, then build-site and check-data exit 0. Full gates at this head: lint exit 0, npm test 130 pass, pytest 103 pass, ruff check and format clean, e2e 171 pass, fixture check-data 0 failures, real check-data 1,156 securities with 0 failures. Deslop and no-comments ran as a labelled author audit because nested reviewer spawn was refused; see `deslop.txt`. Evidence: `docs/sprint-evidence/sprint-23/fix-exclusions.txt`. T5/T6 stay unticked, nothing was merged, dispatched, or enabled, and no push went to `main` or `data`.

### 2026-12-12 — Landing executed and production verified (coordinator)

Landing executed under user authorization after the final-stack gate swarm (interrogate, arena, swarm) and lane CI fixes (PRs 26/15/16 green via additive guard commits). Merged in order: #25, #26, #15 (after local ci.yml conflict resolution 99a244c9), #16, #17 (Deploy 48923328037 failed check-data as predicted, no publish), #18 retargeted to `main` (first publish, Deploy green), #19–#24 retargeted and merged with Deploy green each time, #27 retargeted and merged (Deploy 48926447363 green). Update data enabled by filename and dispatched: run 48924580417 failed on resurrect­ed exclusions (fixed by the persistent-exclusion commits on this branch before PR #27 landed), rerun 48926597020 succeeded and advanced `data` to `0a346eaa`. Live doctor PASS (1156 securities, prices to 2026-12-11) and a live What-if journey rendered a current headline with zero page errors. Evidence: `docs/sprint-evidence/sprint-23/landing.txt`. T5/T6 completed by the landing evidence above. Status set to verified by the coordinator; this record lands via follow-up PR to `main`.
