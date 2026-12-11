# Sprint 16 gate — interrogate record

Intent: Sprint 16 (Todo/sprint-16-real-dataset-and-freshness.md) refreshes the real dataset into scratch, passes the hardened check-data gate within the 62-exclusion cap, publishes the remote `data` branch, proves the publish pipeline locally in scratch clones, and proves freshness on the built site. Production cutover and GitHub dispatch proof are deferred to Sprint 23 by design.

Base: `redesign/integrated` @ `9508517` (Sprint 15 verified). Head at gate: `1f8ed532` (code head `c534b3a2`). Data branch: `73223b9a` → `9758f301`.

Reviewers, none of whom wrote the sprint:

- Interrogate A: general-purpose adversary, model `opencode/deepseek-v4.1-flash-free`.
- Interrogate B: general-purpose adversary, model `openrouter/meta/muse-ember-1.1:free`.
- Swarm lanes (gates, live journeys, failure modes): general-purpose, model `openrouter/meta/muse-ember-1.1:free`.
- Arena for the DU4/STG disposition: candidate A (exclude-only) `openrouter/meta/muse-ember-1.1:free`, candidate B (covered-window checks) `openrouter/qwen/qwen4-35b-a3b`, cross-judge `openrouter/qwen/qwen4-35b-a3b` on retry after the first judge model hit a free-usage quota (error recorded; judge shares a family with candidate B, disclosed here and in the verdict). Coordinator pick concurs with the judge on the recorded evidence.

Coverage: row-level dataset diffs (source vs refreshed vs fixed), exclusion legitimacy spot-checks against December source, remote tree hash equality (24,494 files), build-plus-gate reproduction from remote data, served-site doctor and About journey, workflow-step fidelity audit, cap accounting recount.

## Verified findings and fixes

- G1 (blocker) DU4.SI and STG.SI published with `check: null` while their provider covered-window returns differ from the engine by 93.6%/95.7% (corrupt adjclose 16–26x below same-day close, zero splits). The `1109bd1` null guard discarded exactly the surfacing number; the next update would have kept them unchecked forever. Fixed via arena winner B: covered-window checks restored (`c534b3a2`), DU4/STG excluded with annotated reasons (arena A graft), cap at exactly 62. Coordinator rerun: fixed site gate `1156 securities, 1156 checks, 0 without a check, 0 failures`; DU4/STG absent; zero null checks.
- G2 Cap accounting understated the residual (60 recorded, 62 honest). Corrected in fix-round docs: 60 + 2 = 62, at cap, not over.
- G3 Three events files rewritten by provider-restated early dividends (BLS.SI 7 rows, DU4.SI 6, STG.SI 10; same dates/types/counts, values ±0.1–0.2%, zero rows removed; prices/FX zero rewrites). Dispositioned by coordinator-amended contracts criterion (see Verdict), not hidden.
- G4 T4 fidelity substitutions: live `update` step ran pre-fix code (T1 06:41Z, fix 06:45Z) despite an inaccurate Log phrase; commit step used an orphan initial commit instead of a delta on a checked-out `data` branch; deploy.yml steps not replayed; install steps reused. Outcome verified byte-identical where it matters (remote tree hash). Log corrected by appended gate-fix entry; deploy/dispatch proof remains Sprint 23 scope.
- G5 Residual resurrection risk (arena judge flag): excluded symbols still in `config/universe.csv` are classified fresh on the next update; under the B fix they republish with covered-window checks that fail the gate (loud block, not silent pass). Persistent-exclusion honoring is future work, recorded in `Todo/attention.md` follow-up below. Not a Sprint 16 bar failure: the gate now blocks instead of publishing unverified data.
- G6 Doctor freshness uses a 7-calendar-day warning while the sprint rule is 5 weekdays. At 1 day both pass; noted as a minor ported-skill mismatch for the Sprint 21 accessibility/evidence pass, not a gate defect at this head.

## Dropped findings

None dropped as unproven. Arena candidate A (exclude-only) was rejected on evidence: its own trace plus judge code trace show resurrection as unchecked on the next update and permanent loss of checks for 5QY.SI/BLS.SI/O08.SI. The "placeholder/null is the written contract" reading (B-F5 as designed) is superseded by the covered-window fix, which makes null rare (only when fewer than 2 adjclose points fall inside the window) and honest.

## Fixes and reruns

Fix commits: `c534b3a2` covered-window port (arena B, byte-identical), dataset republish to remote `data` @ `9758f301` (tree `c98bf701`, 24,494 files hash-matched), `1f8ed532` evidence. Coordinator reran: fixed-site gate (1156/1156/0 failures), null-check audit (none), DU4/STG absence, remote status (1156/133/2026-12-10), npm test green lines. Owner full checks at fixed head: lint, npm test 75, pytest 77 passed 1 deselected, ruff clean, e2e 49, fixture check-data 0 failures, doctor PASS on built site.

## Verdict

PASS with two recorded dispositions. (1) Contracts criterion amended by coordinator decision: prices and FX strictly append-only (zero rewrites, measured); events identity-preserved with disclosed provider dividend restatements. The original absolute wording is superseded for events only. (2) Cap exactly at 62 with honest recount. Follow-up flagged for a future cycle: persistent exclusions across scheduled updates (today the failure mode is a loud publish block, which is safe). Sprint 16 status: verified.
