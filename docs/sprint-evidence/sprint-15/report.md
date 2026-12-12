# Sprint 15 report — Integrated redesign candidate

Outcome: the interrupted redesign now exists as one bootable integrated branch. The ui lane recovery, engine tip, ops workflows, and a ported verify skill are on `redesign/integrated`, with stack PRs opened and the deployed site untouched.

Heads and PRs:

- Integrated: `redesign/integrated` @ `a846ef5`, PR https://github.com/ashcx/sg-investing-v1/pull/17 (→ `main`)
- Lane PRs: #15 `03-data → 02-scaffold`, #16 `04-engine → 03-data` (06-ops folded in by cherry-pick, no separate PR)

Checks at code head `b6666e9`, rerun by the coordinator at `a846ef5`:

| Check | Result |
| --- | --- |
| ESLint | pass |
| Node unit tests | 74 pass |
| pytest | 74 passed, 1 deselected |
| Ruff check + format | pass (54 files formatted) |
| Playwright e2e (fixture) | 49 passed |
| check-data (fixture) | 10 securities, 0 failures |
| Verify-skill What-if journey | pass, headline S$18,571 matching engine golden |

Gate: two interrogate adversaries, three swarm lanes, and an arena cross-judge found corrupt-data holes in `check-data`, the browser loader, the doctor, and the launcher. All verified findings were fixed in one round and rerun clean. Full record: `interrogate.md` in this directory.

Deviation: lane PRs 15/16 show red javascript jobs because their test directories arrive in later lanes. Both adversaries reproduced this and judged placeholder fixes worse than acceptance. Recorded coordinator override on both PRs. Integrated PR 17 is the landing gate.

In plain words: the half-built new version is now one working app you can open and check. The numbers in the page match the calculator underneath, the phone and keyboard checks pass, and there is a health check that proves the main calculation before anyone trusts it. Nothing is live for visitors yet. The public site still runs the old version until these pull requests are landed in order.

Next: Sprint 16 refreshes the real dataset, passes the hardened data gate, and publishes the `data` branch.
