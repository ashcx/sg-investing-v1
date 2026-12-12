# Sprint 18 report — Hybrid interaction

Outcome: auto-recalculation is safe to touch. While a new calculation is pending or fails, the previous result stays on screen labelled with the exact inputs it was calculated from, and exact calendar dates now work in What-if and Compare alongside the month pickers.

Branch and PR: `redesign/sprint-18` @ `90d56324` plus gate commit, PR https://github.com/ashcx/sg-investing-v1/pull/20 (→ `redesign/sprint-17`), CI green at the owner head.

Checks: lint clean, npm test 113 pass, pytest 92 passed with 1 deselected, ruff clean, e2e 73 passed including 8 hybrid specs, fixture and real check-data 0 failures. Engine and Python diff is zero lines, so frozen totals and plan shapes did not move.

Gate: interrogators and swarm lanes found a label race inside the debounce window, idle-invalid edits discarding the retained result, a picker desync on out-of-range exact dates, silent invalid-date reverts, and a portfolio import that persisted before recomputing. All five are fixed and were rerun clean by the coordinator, including the original race going 3 for 3 with label and headline agreeing. The browser-pane verify journey remains labelled interim e2e evidence because browser tools did not resolve in the owner session; the gate lanes drove the same paths through Playwright. Full record: `interrogate.md` in this directory.

In plain words: when you change your mind mid-calculation, the old answer stays visible with a honest label saying where it came from, instead of vanishing or quietly swapping underneath you. You can also pick an exact day like 15 March instead of only a month. Nothing is live for visitors yet, because the public site still runs the old version until you land the pull requests yourself.

Next: Sprint 19 adds ISIN search and per-security coverage previews to discovery.
