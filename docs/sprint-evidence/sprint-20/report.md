# Sprint 20 report — Tax and dividend clarity

Outcome: the simple tax model now explains itself honestly everywhere it appears. One shared wording module states the withholding rate and basis in previews, results, compare, and About; dividends are described as credited on the ex-date with no pay-date claim; accumulating status is labelled inferred; and London listings plainly state their income source country is unknown, with no invented advantage.

Branch and PR: `redesign/sprint-20` @ `5566574d` plus gate commit, PR https://github.com/ashcx/sg-investing-v1/pull/22 (→ `redesign/sprint-19`), CI green at the owner head and rechecked at gate close.

Checks: lint clean, npm test 123 pass, pytest 99 passed with 1 deselected, ruff clean, e2e 94 passed, fixture check-data 0 failures, real check-data 1,156 securities with 0 failures. Engine, oracle, fixtures, and Python pipeline diffs are zero lines, so dividend goldens did not move.

Gate: adversaries found that the preview asserted false tax rates on malformed withholding, payout labels trusted a stored field over actual dividend events, About hardcoded rates that diverged under mutation, two portfolio paths still said price data "pays" dividends, one bad symbol erased a whole comparison, and the doctor used the wrong freshness rule. All seven are fixed. I reran the tax repros, a distribution-mismatch probe, and the full suites myself at the fixed head. The browser-pane tax journey stays labelled interim e2e evidence because browser tools did not resolve in the owner session; gate adversaries drove the same surfaces in real browsers. Full record: `interrogate.md` in this directory.

In plain words: every tax number on screen now comes with where it came from. A US dividend shows 30 percent withholding and says why, Singapore and London listings show none, accumulating funds say that status is inferred, and nothing pretends a pay date exists in the data. Nothing is live for visitors yet, because the public site still runs the old version until you land the pull requests yourself.

Next: Sprint 21 is the accessibility and mobile evidence pass across all widths.
