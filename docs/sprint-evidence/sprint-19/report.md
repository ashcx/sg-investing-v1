# Sprint 19 report — Discovery: ISIN search and coverage preview

Outcome: you can find a security by symbol, name, or ISIN, see honest empty states when nothing matches, and preview coverage, check status, withholding, and payout type before selecting. PR https://github.com/ashcx/sg-investing-v1/pull/21 is green at the code head.

The honest headline is about ISINs themselves. The provider supplies none for this universe, probed three ways across 38 sampled securities with zero present. So the schema now carries a nullable ISIN end to end, the fixture gained exactly three reverse-probed values (QQQ, AAPL, CSPX.L), and everything else correctly says no ISIN on file rather than inventing one. Search still finds those securities by symbol and name.

Checks: lint clean, npm test 114 pass, pytest 99 passed with 1 deselected at the fix head, ruff clean, e2e 84 passed, fixture check-data 0 failures with a diff of exactly ten added ISIN lines. Gate lanes passed 7 of 7 gates, 82 of 82 journeys at owner head, and 5 of 5 failure probes, including invalid-ISIN rejection at provider, dataset, and engine boundaries with zero crashes.

The gate caught one critical accessibility defect the suite had missed because it never opened the dropdown: the no-match empty state broke the listbox ARIA contract. It is fixed, the adversary axe script reruns clean on fixture and real-data serves, and open-dropdown plus no-match axe scans are now in the suite. The owner’s browser-pane journey was harness-blocked and stays labelled interim e2e; gate browser evidence from the adversaries covers the same paths on real data. Full record: `interrogate.md` in this directory.

In plain words: searching now tells the truth. Type a real ISIN for the three covered names and it finds them, type anything else and it says so plainly with a way back to the popular picks, and before you commit to a security you can see whether its data was actually checked and how much tax would be withheld. Nothing is live for visitors yet, because the public site still runs the old version until you land the pull requests yourself.

Next: Sprint 20 makes the simple tax and dividend model explicit on screen (withholding basis, ex-date crediting, inferred accumulating status).
