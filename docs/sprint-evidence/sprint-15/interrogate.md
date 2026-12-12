# Sprint 15 gate — interrogate record

Intent: Sprint 15 (Todo/sprint-15-integrate-redesign-lanes.md) integrates the redesign lanes on `redesign/integrated`: ui dirty recovery committed, engine tip merged, e2e green, ops cherry-picked, verify skill ported with the What-if journey proved, lanes pushed and stack PRs 15/16/17 opened. Deployed `main` untouched.

Base: `redesign/05-ui` @ `6d3f001` (plus engine `52ab67c`, ops `219c8a0` cherry-pick `8c224cf`).
Head at gate: `a846ef5` (code head `b6666e9`).

Reviewers, none of whom wrote the sprint:

- Interrogate A: general-purpose adversary, model `opencode/deepseek-v4.1-flash-free`.
- Interrogate B: general-purpose adversary, model `openrouter/meta/muse-ember-1.1:free`.
- Swarm gates lane, journeys lane, and failure-mode lane: general-purpose, model `openrouter/meta/muse-ember-1.1:free`.
- Arena candidates for the withholding fix: A `openrouter/meta/muse-ember-1.1:free`, B `openrouter/qwen/qwen4-35b-a3b`; cross-judge `opencode/deepseek-v4.1-flash-free`. Verdict: base B, no graft.

Coverage: full check set rerun independently (lint, 68→74 unit tests, pytest, ruff, e2e 49, check-data fixture), diff honesty audit against lane heads, engine golden reproduced (`valueSgd 18571.39`), 20-dataset corrupt-data corpus swept before and after fixes, PR topology and CI verified via `gh`.

## Verified findings and fixes

- G1 `check-data` crashed with a stack trace on malformed JSON, non-array universe, and missing files. Fixed `619de6c`: one-line named failures, exit 1, never a stack. Coordinator rerun: empty directory now fails clean.
- G2 `check-data` silently passed missing or garbage `last_price_date`, count mismatch, missing count, and empty universe. Fixed `619de6c`: ISO calendar date, `generated_at` presence, count-versus-universe equality, non-empty universe enforced. Coordinator rerun: short-history and bad-status datasets exit 1 with named failures.
- G3 `check-data` did not enforce the architecture §4 minimum of 20 trading days, and accepted a residual isolated spike. Fixed `619de6c`: minimum enforced; spike mirror implemented from `validate.py` (3x jump undone within 15%, no split, 0.10 floor). Coordinator rerun: 3-row QQQ fails named.
- G4 Browser loader bypassed engine withholding validation: missing or malformed withholding threw `DecimalError`, and `"2"` silently produced negative net dividends. Fixed `d1565fe` (arena B): `loadSecurity` routes through engine `parseSecurity`, `usable()` requires ISO `last_price_date`. Coordinator rerun: bad withholding datasets raise typed `DataLoadError`; `ds-good` simulate byte-identical at `18571.39`.
- G5 Ported doctor overclaimed: exit 0 with garbage date, blank count, and datasets the app itself refuses. Fixed `0862162`: invalid or missing status fields and unparseable freshness are FAIL; parseable-but-old stays WARN.
- G6 `launch.sh` could print ready for a dead PID when the port was owned by another server. Fixed `b6666e9`: PID aliveness confirmed before ready, clear FAIL with log path otherwise.
- G7 `parseMarket()` with no argument threw instead of returning typed `invalid_data`. Fixed `86a9a72`. Coordinator rerun returns `invalid_data`.

## Dropped findings

None dropped as unproven. Two disclosed gaps were dispositioned without code change: lane PR javascript reds on PRs 15/16 (scaffold wiring for later-lane test directories; placeholder fixes would rewrite preserved lane heads and PR15 placeholder provably still fails). Coordinator override recorded on both PRs: lane reds accepted as stack intermediates, landing condition is integrated PR 17 green plus stack order. Arena candidate A (catalog-wide validation) rejected by the cross-judge for blast radius: an unrelated malformed entry took down the whole catalog, including a `ds-qqq-badsymbol` regression from graceful `unknown_symbol` to page failure.

## Fixes and reruns

Fix commits: `d1565fe` withholding (arena B), `86a9a72` parseMarket default, `619de6c` check-data hardening, `0862162` doctor tightening, `b6666e9` launch hardening, `a846ef5` evidence. Coordinator reran at the fixed head: targeted repros above, `npm run lint`, `npm test` (74 pass), fixture `check-data` (10 securities, 0 failures), and `npm run e2e` (49 passed). Independent gate lanes had already passed 6/6 gates, 49/49 journeys, and 4/5 failure probes, the fifth being G1.

## Verdict

PASS with one recorded deviation (lane PR javascript reds accepted as stack intermediates per coordinator override on PRs 15/16; integrated PR 17 CI green at code head `b6666e9`). Sprint 15 exit boxes completed by the coordinator. Status: verified.
