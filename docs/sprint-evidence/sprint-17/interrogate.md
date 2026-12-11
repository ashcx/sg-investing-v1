# Sprint 17 gate — interrogate record

Intent: Sprint 17 (Todo/sprint-17-portfolio-core-safety.md) delivers portfolio core-plus-safety on `redesign/sprint-17`: five ledger types under the arena-chosen dual-funding schema, explicit fees, import preview before replacement, legacy migration with skip reporting, complete result labelling, and a browser journey proving the headline equals the engine golden.

Base: `redesign/sprint-16` @ `757f0c72` (Sprint 16 verified). Head at gate: `6bc246c6`.

Reviewers, none of whom wrote the sprint:

- Interrogate A: general-purpose adversary, model `openrouter/meta/muse-ember-1.1:free` (replacement seat; the first deepseek seat hit the free-usage quota twice across sprints, disclosed).
- Interrogate B: general-purpose adversary, model `openrouter/meta/muse-ember-1.1:free`.
- Swarm lanes (gates, live journeys, failure modes): general-purpose, model `openrouter/meta/muse-ember-1.1:free`.
- Pre-sprint arena: candidates muse/qwen, judge qwen on retry after deepseek quota (family overlap with candidate B disclosed). Verdict: base A dual-mode, grafts from B (legacy mapper, architecture contract, byte-identity tests, over-buy warning). User directive recorded for future arena judges: Muse Ember 1.1 (free).

Coverage: legacy goldens recomputed independently (mixed and cash-only exact), frozen buy/sell regression s16-vs-s17 engine comparison, oversell and invalid-input typed-failure probes, damaged CSV corpus, migration run twice on real ROW_FIELDS shape, browser import-preview and form scenarios, full lint/unit/pytest/ruff/e2e/check-data reruns.

## Verified findings and fixes

- G1 Currency-mismatched entries passed `checkEntry` and import preview, persisted, then broke the whole portfolio on a generic message. Fixed: entry layer rejects stated currency ≠ catalog currency inline and as Line N preview errors (`67187d4a`). Coordinator rerun: entries empty with named Line 2 errors for buy, gross buy, and dividend.
- G2 Foreign-currency cash failed unless a security in that currency was held, and the error rendered `undefined`. Fixed: FX loads for cash/dividend currencies; `no_fx_data` uses the failure currency (`b624b68c`). Browser-verified by the fix owner; coordinator rerun via e2e 60 passed.
- G3 Migration crashed on a numeric-fees legacy row (batch abort, no skip report) and duplicated id-less rows on every run (random UUID minting defeated dedupe; production ROW_FIELDS rows carry no `transaction_id`). Fixed: type guards and per-row skip wrapping, deterministic content-hash ids, Python mirror identical (`15e31430`). Coordinator rerun: batch survives with skip reasons, second run reports duplicates and adds nothing.
- G4 CSV parser silently corrupted rows (duplicate headers last-wins, extra cells dropped, unknown columns ignored, blank lines shifted error numbers). Fixed: duplicate/unknown headers named, cell-count enforced, physical line numbers (`1bad9aa9`). One documented tolerance: trailing empty cells forgiven.
- G5 After-end cash row flipped funding mode for the whole ledger despite being excluded from totals. Fixed: mode decided from executed entries only in JS, oracle, and UI flag (`bd01cdd5`). Coordinator rerun via suite: delta zero.
- G6 Mode-switch retroactivity disclosed only vaguely after the fact, with no pre-save warning. Fixed: first-cash-entry pre-save warning when trades exist, post-hoc note naming affected figures (`568232ee`).
- G7 Manual plus market dividend double-counted silently on import/migration paths (+135.00 value on the adversary scenario). Fixed: engine `dividend_double_count` note with oracle mirror, surfaced in results, import preview, and migration reports (`50dae1d8`).
- G8 Over-buy presented leveraged returns as plain “You put in”, with negative worth and missing per-year figure unexplained. Fixed: warnings block states unfunded amount excluded from money-in and explains both cases (`568232ee`).
- G9 Inputs over 28 significant digits: JS silently rounded, oracle crashed. Fixed: typed rejection bound in both engines, documented in architecture rule 10 (`0f8e29b7`).

## Dropped findings

None dropped as unproven. Arena candidate B as base was rejected by the pre-sprint judge on measured evidence (cash-only golden miss, untouched `calc.js` breaking deposit ledgers in the main view, invested/gain mixing principal); its mapper, contract text, and byte-identity test pattern were grafted into the A base instead. Failure-lane observation that `checkEntry` accepted currency mismatches is G1, fixed. The preview-gate simulation caveat is superseded by owner e2e plus interrogator B browser runs.

## Fixes and reruns

Fix commits: `67187d4a` currency, `b624b68c` foreign-cash FX, `15e31430` migration, `1bad9aa9` CSV, `bd01cdd5` funding mode, `568232ee` disclosures, `50dae1d8` dividend double-count, `0f8e29b7` precision, `60936c10` e2e wording, `162bbdc0` audit trim, `6bc246c6` evidence. Coordinator reran at the fixed head: currency repros (named Line 2 errors, no entries), migration batch (survives with skips and duplicates on second run), T7 golden recompute (`10619.21`), back-compat totals identical to s16 engine (`12144.38`), lint clean, npm test 113 pass, e2e 60 passed. Deslop/no-comments ran as a labelled author audit (nested spawn refused at depth limit), disclosed in `deslop.txt`; this is not claimed as independent review.

## Verdict

PASS. All nine verified defects fixed and rerun clean; contracts preserved (frozen buy/sell ledgers reconstruct identically, legacy store untouched, migration idempotent). Sprint 17 status: verified.
