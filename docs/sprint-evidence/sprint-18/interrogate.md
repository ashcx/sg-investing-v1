# Sprint 18 gate — interrogate record

Intent: Sprint 18 (Todo/sprint-18-hybrid-interaction.md) adds previous-result retention to the auto-recalculation live slot, exact-date entry synced with month pickers in What-if and Compare, portfolio retention, and About documentation of retained simplifications, with zero engine changes.

Base: `redesign/sprint-17` @ `5124df85` (Sprint 17 verified plus expansion). Head at gate: `90d56324`.

Reviewers, none of whom wrote the sprint:

- Interrogate A: general-purpose adversary, model `openrouter/meta/muse-ember-1.1:free` (replacement seat; the deepseek seat hit the free-usage quota, disclosed).
- Interrogate B: general-purpose adversary, model `openrouter/qwen/qwen4-35b-a3b`.
- Swarm lanes (gates, live journeys, failure modes): general-purpose, model `openrouter/meta/muse-ember-1.1:free`.
- Arena: not triggered at this gate. No contested design fork surfaced; every verified defect had a prescribed fix shape from its repro. The sprint's contested schema fork was settled by the Sprint 17 pre-sprint arena.

Coverage: retention state machine under pending, failure, idle-invalid, and rapid-edit races; label-versus-displayed-inputs identity; cross-view leakage; exact-date edges (before-first, after-last, weekend, Jan31-to-Feb, Feb 30, compare common-window); portfolio import-confirm transactionality; About claim-by-claim driving; accessibility attributes of retained nodes; engine-diff-zero verification.

## Verified findings and fixes

- G1 Previous label could name inputs the displayed result was not calculated from: an edit inside the debounce window after run start was read by `planFor` after the fetch await while the label kept run-start inputs (reproduced 2 of 3 scripted attempts; label $10,000 DBS over $20,000 DBS headline). Fixed `6a17ffcc`: immutable input snapshot frozen at run start through label, `planFor`, simulate, and renderers. Coordinator rerun: all 3 attempts label and headline agree at $10,000 DBS / S$47,033.
- G2 Idle invalid edits (amount 0, from-to equal) silently discarded the previous result via `show(blocked)`, contradicting the sprint Goal. Fixed `4fb1a02f`: previous retained labelled beside idle guidance in What-if and Compare; recovery clears. Coordinator rerun: headlineCount 1 with Previous label beside guidance.
- G3 Exact date before the picker year range desynced the year select (blank), and the next month pick corrupted the date to a non-ISO value. Fixed `af31bcbf`: picker includes the exact-entry year. Coordinator rerun: 2017 stays synced, month pick yields 2017-04-01, resolved disclosure intact.
- G4 Invalid exact date (2024-02-30) silently reverted with no message. Fixed `357b014f`: plain inline error, last valid date and result kept, clears on valid entry.
- G5 Transactional import breach: confirming an oversell import persisted the broken list before recompute, violating T3's never-mutated-by-failed-recompute. Fixed `5751ad68`: recompute against candidate first, persist only on success.

## Dropped findings

None dropped as unproven. Interrogator B returned no valid findings on its lanes (retention basics, stale-response discard, cross-view isolation, About claims, compare common-window all verified true) and its spec-strength scenarios A1/A2 pass; that strengthens rather than contradicts G1–G5, which live in the debounce window, idle path, picker range, and import transaction that B did not probe. One full-suite e2e flake under sandbox contention (connection refused/artifacts race) reran green and is recorded as infra, not product.

## Fixes and reruns

Fix commits: `6a17ffcc` snapshot inputs, `4fb1a02f` idle retention, `af31bcbf` picker years, `357b014f` invalid-date error, `5751ad68` transactional import, `b57828d4` deslop, `90d56324` evidence. Coordinator reran at the fixed head: gate18A race-label (3/3 attempts label-headline agree), idle-amount (headline retained labelled), date-before-first (year synced, valid ISO after month pick), lint clean, npm test 113 pass, e2e 73 passed. Owner full gates at the fix head also green (pytest 92, ruff clean, check-data fixture and real 0 failures); engine/`src` diff remains zero lines. Deslop/no-comments ran as a labelled author audit (nested spawn refused at depth limit), disclosed in `deslop.txt`.

## Verdict

PASS. Retention contract now holds on pending, failure, idle, and import paths; exact dates stay synced and valid; no engine contract moved. Sprint 18 status: verified.
