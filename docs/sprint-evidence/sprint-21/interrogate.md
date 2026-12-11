# Sprint 21 gate — interrogate record

Intent: Sprint 21 (Todo/sprint-21-accessibility-mobile.md) proves layout at 320/390/768/1280/1440 and 200% zoom, adds a What-if chart data-table alternative, fixes names, focus, contrast, live regions, and reduced motion, and evidences it all through axe, keyboard, and layout suites plus a verify-skill journey.

Base: `redesign/sprint-20` @ `6e1a53d6` (Sprint 20 verified plus expansion). Head at gate: `e1798592`.

Reviewers, none of whom wrote the sprint:

- Interrogate A: general-purpose adversary, model `openrouter/meta/muse-ember-1.1:free`.
- Interrogate B: general-purpose adversary, model `openrouter/meta/muse-ember-1.1:free` (replacement seat; the qwen seat hit a credit limit, disclosed).
- Swarm lanes (gates, live journeys, failure modes): general-purpose, model `openrouter/meta/muse-ember-1.1:free`.
- Arena: not triggered at this gate. No contested design fork surfaced; every verified defect had a prescribed fix shape from its repro.

Coverage: announcer mutation counting across pending, failure, blocked, and settle transitions; pending-state communication; chart table values against engine recomputation (once and monthly, 2,255 rows each); Escape dismissal; reduced-motion computed styles; axe in constructed dense states at 320/160/640/720; focus visibility and retention; extreme zoom cells; keyboard traversal; spec-strength and support-diff audit.

## Verified findings and fixes

- G1 Announcer storm: every transition re-inserted up to 3–4 live regions (announcer carrying stale headline, Previous label, chart readout inside the retained subtree), identical Previous text re-announced on consecutive pending runs, stale success text retained indefinitely. Fixed `d8e86877`: persistent announcer outside the replaced stage, text set only on change and cleared on pending/failure/blocked, retained node and label stay mounted. Coordinator rerun: probe1b pending mutations 3→1, second consecutive pending 3→0.
- G2 Pending-with-previous conveyed only "inputs changed", never that work was in progress (initial-load pending correctly said "Working it out…"). Fixed `d8e86877`: retained pending label now reads "Previous result — inputs changed, updating now. …".
- G3 Chart data table did not close on Escape from toggle or table region. Fixed `7d2f1e7c`: Escape collapses, resets `aria-expanded`, refocuses the toggle. Coordinator rerun via B2 probe: toggle Enter/Escape states correct with focus retained.
- G4 Import preview Cancel/Confirm dropped keyboard focus to BODY (focused button unmounted without restoration). Fixed `5bf128a5`: focus restores to the status line (`tabindex="-1"`), chosen because it carries the outcome announcement, is visible at confirm time, and Tab from it reaches Undo or entry actions. Failure-lane P2b passes against the fixed tree.
- G5 Import-preview status rendered a literal trailing `null` (conditional `replaceChildren` child stringified), hidden until Sprint 21 made the announcement visible in normal flow. Fixed `7d1a4021`: conditional children only, audit of other `replaceChildren` sites clean. Coordinator rerun: B2 import-preview cells axe-clean at 320 and 160 with no null text.

## Dropped findings

None dropped as unproven. Interrogator B's spec-strength audit verified the gaps it named (dense states unscanned at phone widths) and then scanned those cells itself with zero violations in all 10 constructed cells; the WIDTHS widening was audited as one replaced line with no assertion weakened (360px cell bracketed by stricter 320px). The failure lane's announcer-storm probe passed on text counts while interrogator A's mutation observer proved re-insertion; both are recorded, and G1 fix addresses the mutation-level defect beneath the text-level pass.

## Fixes and reruns

Fix commits: `d8e86877` announcer, `7d2f1e7c` chart Escape, `5bf128a5` import focus, `7d1a4021` literal null, `2f0307b1` deslop tidy, `e1798592` evidence. Coordinator reran at the fixed head: gate21A probe1b/probe4 (pending 1 mutation, second pending 0, settle clean), gate21B2 probe (import-preview cells axe-clean at 320/160, focus outlines 3px solid, toggle states correct), lint clean, npm test 123 pass, e2e 165 passed. Owner full gates at the fix head also green (pytest, ruff, check-data fixture and real). Deslop/no-comments ran as a labelled author audit (nested spawn refused at depth limit), disclosed in `deslop.txt`.

## Verdict

PASS. Layout, keyboard, contrast, announcements, reduced motion, and the chart table all hold under adversarial driving at every width and zoom tested; behaviour and totals unchanged (engine diff zero). Sprint 21 status: verified.
