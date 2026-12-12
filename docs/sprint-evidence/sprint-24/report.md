# Sprint 24 report — Release hardening and usability evidence (agent scope complete, human gates pending)

Outcome: the landed production release passes its full agent-executable matrix. Lint is clean, 130 unit tests pass, pytest passes 103 with 1 deselected, e2e passes 171 by default and 102 of 102 core journeys on each of five browser projects including mobile emulation. Production doctor passes live at 1,156 securities priced to 2026-12-11. PR https://github.com/ashcx/sg-investing-v1/pull/29 is green at the head.

The gate found no defects. The browser-matrix gating leaves default CI chromium-only, the hybrid race test freeze adds assertions without weakening any, the usability kit drives end to end with its sample CSV importing correctly, and the release notes recount exactly against live status and checks evidence. Full record: `interrogate.md` in this directory.

Two items remain deliberately open, both yours:

1. Run the five usability sessions from `usability-kit.md` on the production URL with fresh browser profiles, against the stated targets (at least 4 of 5 unaided per task, median time-to-first-result under 60 seconds), and supply the completed outcome blocks.
2. State the product acceptance decision in your own words for the release-notes record. Green checks alone do not close the sprint, by its own criteria.

In plain words: everything a machine can check has been checked, on the real production site and across five browser engines. What remains is the human part the plan always reserved for you: five real people trying the site, and your call on whether it ships as accepted. Nothing about the code needs to change for either.

Next: on your supplied session outcomes and acceptance decision, I append them verbatim, close Sprint 24, and give the final program report.
