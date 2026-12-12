# Sprint 23 prep report — Cutover preparation (blocked on user landing)

Outcome: every agent-executable cutover preparation task is done and gated. The landing sequence, legacy retirement audit, UUID migration prompt, and rollback drill are verified. The sprint itself is intentionally stopped at the landing gate: merges and production publishing are your actions under the agreed permissions.

Branch and PR: `redesign/sprint-23` @ `f6e98eaa` plus gate commit, PR https://github.com/ashcx/sg-investing-v1/pull/27 (→ `redesign/sprint-22`), CI green at the owner head.

Checks at the fixed head: lint clean, npm test 127 pass, pytest 99 passed with 1 deselected, ruff clean, e2e 168 passed, fixture check-data 0 failures, real check-data 1,156 securities with 0 failures. Resolver map regenerates byte-identical (3,170 ids, 87 agreeing duplicates, 2 excluded ids unmapped). Rollback drill in scratch clones: landed build green in 29s, single-merge revert green in 29s, data revert green in 29s.

Gate: adversaries found that the step-5 publish expectation was impossible (integrated code predates the covered-window fix, so that Deploy fails safe with no publish), that residual enable text contradicted the corrected sequencing, that the evidence command list failed verbatim on a fresh clone, that the import status rendered a literal "null", that the map generator swallowed `__proto__` conflicts, and that the doctor hung indefinitely on dead ports. All six are fixed and were rerun clean by the coordinator. Full record: `interrogate.md` in this directory.

Landing sequence for the user, in order:

1. Merge PR #25 (`01-subtract` → `main`). No publish.
2. Merge PR #26 (`02-scaffold` → `01-subtract`). No publish.
3. Merge PR #15 (`03-data` → `02-scaffold`). No publish; its standalone javascript check is expected red.
4. Merge PR #16 (`04-engine` → `03-data`). No publish; javascript red expected here too.
5. Merge PR #17 (`integrated` → `main`). Deploy triggers and fails its data check by design: no publish, legacy site stays up. Do not stop here.
6. Retarget PR #18 to `main`, then merge. First real publish. Verify the live site and doctor before continuing.
7. Retarget and merge PR #19, then #20, #21, #22, #23, #24, and finally #27, each to `main`. Expect a publish on each.
8. After step 6 verifies, run `gh workflow list --all --json name,path,state`, enable `update-data.yml` by filename if still disabled (skip `deploy.yml` if already active), dispatch Update data once, then run `./.claude/skills/verify/doctor.sh https://ashcx.github.io/sg-investing-v1/` and the cutover journeys.

In plain words: everything that can be prepared without touching production is prepared and proven. The only remaining steps are the merges themselves, in the order above, with one expected failed deploy that publishes nothing until the data fix lands right after it. Tell me once the stack is landed and I will run production verification, enable checks, and Sprint 24 release hardening.
