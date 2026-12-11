# Sprint 22 report — Documentation and runbooks

Outcome: a new operator can run, test, build, deploy, and refresh the redesign from the documentation alone. The README is real, deployment and data-update runbooks carry the exact proven procedures, and a checker now proves the docs against mutations instead of trusting prose review.

Branch and PR: `redesign/sprint-22` @ `dfe4bee4` plus gate commit, PR https://github.com/ashcx/sg-investing-v1/pull/24 (→ `redesign/sprint-21`), CI green at the owner head and rechecked at gate close.

Checks: lint clean, npm test 123 pass, pytest green, ruff clean, e2e 165 passed, fixture check-data 0 failures, real check-data 1,156 securities with 0 failures. The diff touches only README, docs, the evidence checker, Todo tracking, and evidence files. No product code changed.

Gate: adversaries found that the documented build could silently use a stale local data branch and publish the old 1,158-security snapshot, that the universe claims contradicted published data (the Russell 2000 ETF and an EUR-currency Singapore listing are in fact published), that the enable procedure used names gh cannot resolve, that rollback commands could not be pushed, and that the docs checker missed wrong flags, legacy variants, and whole link forms. All ten defects are fixed. I reran the mutation corpus and the stale-branch build myself: every mutation now fails named, the pristine docs pass, and the documented detached form builds the fresh 1,156-security dataset. Full record: `interrogate.md` in this directory.

In plain words: the manuals now match the machine. Following them from a clean checkout builds the current data, the weekly publish procedure says exactly when to stop, and an automatic checker fails the docs if they drift again. Nothing is live for visitors yet, because the public site still runs the old version until you land the pull requests yourself.

Next: Sprint 23 is cutover. Its prep work (landing sequence, migration prompt, rollback drill) can proceed now, and the actual merges and production deploy remain your landing actions per the agreed permissions.
