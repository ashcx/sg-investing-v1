# Sprint 23 gate — interrogate record (prep gate)

Intent: Sprint 23 (Todo/sprint-23-cutover.md) lands the redesign stack on `main` bottom-up through user-merged PRs, serves production from `main` plus `data`, migrates legacy ledgers on first visit, retires legacy publishing, and rehearses rollback. T5 (production verification) and T6 (workflow re-enable) are BLOCKED-LANDING by design: merges and repo-setting changes are user actions under the plan permissions. This gate dispositions the prep work (T1–T4); the sprint itself cannot be verified until the user lands the stack.

Base: `redesign/sprint-22` @ `85ff6d78` (Sprint 22 verified). Head at gate: `f6e98eaa`.

Reviewers, none of whom wrote the sprint:

- Interrogate A: general-purpose adversary, model `openrouter/meta/muse-ember-1.1:free`. One blocking finding (step-5 publish expectation), rest verified true.
- Interrogate B: general-purpose adversary, model `openrouter/meta/muse-ember-1.1:free` (replacement seat; qwen hit credit limits twice, disclosed). Findings on landing-text consistency, evidence command fidelity, pluralization, generator conflict guard.
- Swarm lanes (gates, live journeys, failure modes): general-purpose, model `openrouter/meta/muse-ember-1.1:free`. Failure lane found the doctor dead-port hang.
- Arena: not triggered. Fix shapes were prescribed by repros (docs sequencing dictated by measured gate outcomes, generator Map switch, curl timeouts, conditional children). No contested design fork surfaced.

Coverage: landing sequence against live `gh` PR/workflow state, integrated-versus-sprint-16 build+gate comparison against current `data` tip, resolver regeneration byte-identity and conflict controls, migration prompt browser scenarios (import, decline memory, unknown UUID skips, double-click), scratch rollback drill reproduction, retirement diff audit, doctor dead-port timing.

## Verified findings and fixes

- G1 Landing step 5 expectation was impossible: integrated code fails `check-data` against the current `data` tip (5QY.SI/BLS.SI/O08.SI covered-window mismatches), so the step-5 Deploy fails safe with no publish and the documented stop point was unreachable. Residual enable/disable text also contradicted the corrected sequencing, and the update-data schedule window at steps 5–6 was unstated. Fixed: step 5 expects the failed Deploy with legacy site up, first publish at step 6 (sprint-16), `deploy.yml` registers active while `update-data.yml` inherits the legacy `disabled_manually` registration (no cron fires in the window), re-enable by filename after step-6 publish verifies. Coordinator rerun: docs grep confirms corrected sequencing at deployment.md:138-154, 226, 233.
- G2 Evidence command list in `t4.txt` used `git switch -c main` which fails verbatim on a fresh default clone (deployment.md itself prescribes the correct `git switch main`). Fixed: command list corrected with dated appended note.
- G3 Import status rendered literal "null" (`replaceChildren(text, null)` stringification), made visible by Sprint 21's announcement change. Fixed: conditional children; e2e asserts exact singular/plural status text.
- G4 Generator conflict refusal bypassed for `security_id: "__proto__"` (plain-object assignment swallowed conflicting rows, exit 0, empty map). Fixed: Map accumulation; conflict refuses exit 1 with no output; regenerated real map byte-identical (sha256 `0cbe3a30…`). Coordinator rerun: invalid input refuses exit 1 and writes nothing.
- G5 Doctor hung indefinitely against dead/filtered ports (no curl timeouts; launch polling inherited the hang). Fixed: `--connect-timeout`/`--max-time` in `get()`. Coordinator rerun: dead port fails named in 8.6 seconds, exit 1; live fixture still PASS.

## Dropped findings

None dropped as unproven. The lane-CI reds on PRs 15/16 stay accepted stack intermediates per Sprint 15 override (unchanged by this sprint). The first drill attempt that reverted the whole landing and failed check-data is recorded in evidence as the reason the documented path reverts one merge. No finding was downgraded for being pre-existing where Sprint 23 surfaces made it user-visible (G3).

## Fixes and reruns

Fix commits: `0230a465` deployment alignment, `703b64a6` t4 correction, `43bef28f` pluralization, `ad0df3d8` generator Map, `c3ad813c` doctor timeouts, `f6e98eaa` evidence. Coordinator reran: doctor dead-port (named FAILs, 8.6s, exit 1), generator refusal (exit 1, no output), deployment.md sequencing grep, plus owner full gates at the fix head (lint, npm test 127, pytest 99, ruff clean, e2e 168, fixture and real check-data 0 failures). Deslop/no-comments ran as a labelled author audit (nested spawn refused at depth limit), disclosed in `deslop.txt`.

## Verdict

PREP PASS — sprint BLOCKED on user landing. T1–T4 prep deliverables are verified (sequence, retirement audit, resolver plus prompt, rollback drill). T5/T6 and all landed-head exit criteria remain unticked until the user merges the stack in the recorded order and production serves the redesign. Status stays `in-progress`; this gate does not mark Sprint 23 verified.
