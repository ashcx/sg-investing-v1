# Sprint 21 report — Accessibility and mobile evidence

Outcome: every view works at phone widths and 200% zoom, keyboard operation is complete, announcements are truthful and deduplicated, and the chart has a keyboard-reachable data table. PR https://github.com/ashcx/sg-investing-v1/pull/23 stacked on Sprint 20.

Baseline to after: at 100% zoom there was no page overflow and no axe violations at any width before or after. At 200% zoom, 160px and 195px viewports overflowed in 7 of 7 view/state cells at baseline and pass 0 of 7 after the fixes. Dense pending retention carried serious contrast violations at 320px and 768px at baseline; pending, failed, dropdown, no-match, and import-preview states are now axe-clean at every tested width.

Checks at the fixed head: lint clean, npm test 123 pass, pytest green, ruff clean, e2e 165 passed, fixture check-data 0 failures, real-data check-data 1,156 securities with 0 failures. Engine, oracle, fixtures, and Python diffs are zero lines against the Sprint 20 base, so behaviour and totals did not move.

Gate: adversaries found an announcer that re-inserted live regions on every transition with stale text, pending states that never said work was in progress, a chart table Escape could not close, import-preview focus dropping to the page body, and a literal "null" rendered in the import status line. All five are fixed. I reran the announcer probes, the axe import-preview cells, the full unit suite, and all 165 e2e specs myself at the fixed head. The browser-pane verify journey stays labelled interim e2e evidence because browser tools did not resolve in the owner session; gate adversaries drove the same states in real Chromium. Full record: `interrogate.md` in this directory.

In plain words: the app is now honestly usable with a keyboard, a screen reader, a small phone, or a magnified browser. Nothing disappears silently, focus never vanishes when a dialog ends, and the chart's numbers exist as a real table you can tab through. Nothing is live for visitors yet, because the public site still runs the old version until you land the pull requests yourself.

Next: Sprint 22 writes the real README and runbooks from the proven commands.
