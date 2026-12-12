# Sprint 17 report — Portfolio core-plus-safety

Outcome: the portfolio now handles the full cash-flow reality within the agreed scope. Five entry types, explicit fees, preview-before-replace import, legacy migration, and complete labelling are live on the integrated candidate, with the arena-chosen dual-funding ledger schema frozen for later sprints.

Branch and PR: `redesign/sprint-17` @ `6bc246c6`, PR https://github.com/ashcx/sg-investing-v1/pull/19 (→ `redesign/sprint-16`), CI green at the code head.

Checks at the fixed head, rerun by the coordinator where noted: lint clean, npm test 113 pass, pytest 92 passed with 1 deselected, ruff clean (64 files formatted), e2e 60 passed, fixture check-data 0 failures, real-data check-data 1,156 securities with 0 failures. Legacy goldens exact: mixed value S$18,453.35 with cash SGD 850 / USD 6,041; cash-only USD −500. Browser journey headline S$10,619 equals the engine golden 10619.21, and reload plus export/import round-trip restore the entered list.

Gate: two interrogators and three swarm lanes found nine user-hit defects, including currency mismatches that poisoned the list through preview, foreign-cash failures, migration duplication on real legacy rows, and silent CSV corruption. All nine are fixed and were rerun clean by the coordinator, including frozen buy/sell back-compat against the predecessor engine. Full record: `interrogate.md` in this directory. One disclosure carries forward: deslop/no-comments ran as a labelled author audit because nested review spawn was refused, not as independent review.

In plain words: you can now record buys, sells, dividends, money in, and money out in one place, see what each part earned, bring an old ledger forward without losing rows, and preview an import before it replaces anything. Bad files and bad entries are now stopped with reasons instead of quietly breaking the page. TWR, benchmarks, and broker-specific imports remain deferred by your earlier decision.

Next: Sprint 18 expands and builds the hybrid interaction contract (previous-result protection plus exact dates) on this verified base.
