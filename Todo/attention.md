# Attention — user decisions, defaults, blockers

## Decisions recorded 2026-12-11

- Completion target: finish the redesign as successor product. Deployed `main` remains fallback until Sprint 23 cutover gates pass. Alternative rejected for now: completing legacy Sprint 13/14 on the Sprint-12 frontend.
- Transaction costs: explicit fees only. Portfolio trades carry explicit fees. Simulator and compare stay zero-cost with the existing disclaimer. Alternative deferred: broker commission/FX-spread presets.
- Tax and scenarios: keep the redesign simple model. Hardcoded withholding by security (US 30%, SG/GB 0%), reinvestment toggle only, no price-only/gross presets.
- Universe and FX: ratify the curated roughly 1,289-symbol US/SG/GB universe. Russell 2000, EUR, and `.SW` exclusions are by design.
- Portfolio depth: core-plus-safety. Cash-flow transaction types, generic import with preview, legacy migration, XIRR and allocation stay. TWR, benchmark overlay, and broker-specific import formats are deferred beyond the done condition.
- Interaction: hybrid contract. Auto-recalculate stays, with previous-result protection on pending and error states, and exact-date entry. Monthly-only recurrence, max-four compare, and SGD-only output stay.
- Freshness and offline: automatic weekday publishing from the `data` branch after checks. Warm-cache only offline behaviour is documented as a limitation. A service worker is not required for completion.
- Permissions: execution may push branches and open stacked PRs and stop at verified. The user lands PRs bottom-up. The workflow-only deploy carve-out in the orchestration plan records the automatic-publishing decision.

## Defaults applied

- Sprint numbering continues at 15 so legacy references stay unambiguous. Legacy Sprint 0–14 files are archived, not edited.
- Integration order follows the lane inventory: commit ui dirty work, merge engine tip `52ab67c`, fix e2e, cherry-pick ops `219c8a0` last. Landing topology: `03-data` PRs against `redesign/02-scaffold`, `04-engine` against `03-data`, integrated branch against `main`. Lane 06 folds into the integrated branch with no separate PR.
- Creating and pushing the `data` branch in Sprint 16 is treated as a branch push inside the approved permissions, gated by `check-data`. It is not a merge to `main`.
- Human gates remain human. Product-owner acceptance, legacy-ledger confirmation by its owner, and the five-participant usability sessions are user-owned evidence at Sprints 23–24.
- `arena` is triggered only by contested forks, not by routine tasks. The known candidates are the engine-merge shape in Sprint 15 and the ledger schema in Sprint 17.

## Blockers and waiting actions

- Redesign lanes 03-data, 04-engine, 05-ui, and 06-ops are local-only with no PRs. Sprint 15 Task 7 pushes them and opens the stack PRs (03→02, 04→03, integrated→main; 06 provenance only).
- No `data` branch exists on the remote yet. Sprint 16 creates it from the refreshed dataset after the check-data gate.
- The ui lane working tree is dirty and its `tests/e2e/` suite is untracked. Sprint 15 Task 1 recovers it before any merge decision.
- The committed redesign UI does not run (`runLedger` import). Sprint 15 Task 2 absorbs the engine tip that resolves the contract drift.
- All GitHub workflows are currently `disabled_manually`, and new workflow files register only once present on the default branch. Sprint 16 proves the pipeline locally in scratch clones. Re-enabling Update data and Deploy after landing on `main` is tasked in Sprint 23.
- Legacy `main` published data ends 2026-08-31 and its update workflow is operator-only. This plan does not fix legacy freshness. It replaces it at cutover.
- Waiting on the user: approve this plan and its permissions block, then land each verified PR bottom-up. Waiting on nobody else for planning.

## UI program defaults (Sprints 25–27, 2026-12-13)

- Condensed from 28 interrogate findings into three sprints: Sprint 25 visual/content hierarchy (its own sprint, per user direction), Sprint 26 interaction/a11y correctness, Sprint 27 flow polish + closeout (outline, expanded at entry).
- Headline decomposition shape is NOT pre-decided: Sprint 25 T1 prototypes 2–3 candidates and arena (Muse Ember 1.1 free judges) picks; alternative if arena ties: value-led stack (candidate a) as the stated default.
- Sprint 25 depends on landed Sprint 23 code, not on Sprint 24 completion: Sprint 24's agent scope landed (PR #29 merged); its human gates (usability sessions, acceptance) remain user-owned and do not block UI work.
- Sprint 26 T5 date-input mechanism (custom segmented vs masked text) is an owner prototype call at entry, judged by the one-stop + en-SG rendering acceptance. Alternative: keep native inputs with `lang="en-SG"` only — rejected as default because it cannot fix the 4-presses-per-field cost.
- No engine, oracle, data-pipeline, or dataset change in Sprints 25–27; presentation/interaction only. Sprint 24 human gates are rechecked at Sprint 27 closeout and reported, never simulated.
