# Sprint 16 report — Real dataset and freshness

Outcome: the curated real dataset is refreshed, gated, and published. The remote `data` branch now serves 1,156 securities with fresh prices to 2026-12-10, and the publish pipeline commands are proved locally end to end.

Heads and PRs:

- Code: `redesign/sprint-16` @ `1f8ed532`, PR https://github.com/ashcx/sg-investing-v1/pull/18 (→ `redesign/integrated`), CI green at head
- Data: remote `data` branch @ `9758f301`, tree `c98bf701` (24,494 files hash-matched to the checked scratch dataset)

Dataset before and after:

| | December source | Published fix |
| --- | --- | --- |
| Last price date | 2026-12-04 | 2026-12-10 |
| Published securities | 1,217 | 1,156 |
| Excluded total | 72 | 133 |
| New gate exclusions | — | 62 (at cap) |
| Unchecked published | 0 recorded | 0 (all 1,156 checked) |

Checks at the fixed head, rerun by the coordinator where noted: lint pass, npm test 75 pass, pytest 77 passed and 1 deselected, ruff clean, e2e 49 passed, fixture check-data 0 failures, real-data check-data 1,156 securities with 0 failures, doctor PASS on the built site.

Gate: the adversaries caught the one real blocker. Two symbols were publishing unverified while their provider data disagreed with the engine by over 90 percent, hidden behind a null check. Arena settled the fix shape: covered-window checks restored, the two corrupt-provider symbols excluded with annotated reasons, cap honestly recounted to exactly 62. One recorded criterion amendment covers provider-restated dividend values in three events files (same rows, small corrections, prices and FX strictly append-only). Full record: `interrogate.md` in this directory.

In plain words: the price history is now current to 10 December and every published security has actually been verified against its provider numbers. Sixty-two securities whose provider numbers could not be trusted were left out with reasons written down, instead of being quietly waved through. The site still is not live for visitors, because the new version only reaches the public page at cutover.

Next: Sprint 17 completes the portfolio (all cash-flow types, import preview, legacy migration) with its ledger schema settled by arena first.
