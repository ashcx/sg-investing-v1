# Sprint 20 gate — interrogate record

Intent: Sprint 20 (Todo/sprint-20-tax-dividend-clarity.md) makes the simple tax model explicit on screen: withholding rate and basis from one `tax.js` module across preview, results, compare, and About; ex-date crediting labelled with no pay-date claim; accumulating labelled inferred; GB income source country stated unknown (probe proved no reliable field). Engine math unchanged.

Base: `redesign/sprint-19` @ `d2e0ea40` (Sprint 19 verified plus expansion). Head at gate: `5566574d`.

Reviewers, none of whom wrote the sprint:

- Interrogate A: general-purpose adversary, model `openrouter/meta/muse-ember-1.1:free`.
- Interrogate B: general-purpose adversary, model `openrouter/qwen/qwen4-35b-a3b`.
- Swarm lanes (gates, live journeys, failure modes): general-purpose, model `openrouter/meta/muse-ember-1.1:free`.
- Arena: not triggered at this gate. No contested design fork surfaced; every verified defect had a prescribed fix shape from its repro.

Coverage: withholding surfacing consistency under mutation (0.15, missing, garbage, "2"), payout-label truthfulness against events in both disagreement directions, pay-timing language hunt across rendered copy, About claim-by-claim driving with engine recomputation (QQQ tax/gross 0.300, SG/GB 0), phone-width compare overflow, compare batch-load failure isolation, full check reruns.

## Verified findings and fixes

- G1 Preview asserted false withholding rates for malformed data: missing/`"abc"`/negative rendered a confident 0%, `"2"` rendered "200% dividend withholding", while the engine correctly refused the security on load. Fixed `0b1ac67c`: `tax.js` validates before asserting; invalid rates render unknown wording with no percentage in every country branch. Coordinator rerun: missing/abc/"2" all render unknown wording; valid 0.15 still renders 15%.
- G2 GB unknown-source-country sentence appeared only in the rate-0 branch. Fixed `0b1ac67c`: every GB listing carries the unknown-source statement regardless of rate. Coordinator rerun: GB at 0.15 shows 15% plus the unknown-source sentence.
- G3 About withholding sentences were hardcoded literals that diverged from data-driven surfaces under mutation (About said 30% while preview/results showed 15%). Fixed `0b1ac67c`: About derives sentences from the catalog via `tax.js`, with a generic no-numbers fallback.
- G4 Payout labels trusted the `distribution` field over stored events in both directions (distributing with zero events claimed dividends were paid; accumulating with events contradicted its own facts block on the same screen). Fixed `0b1ac67c` + `0ed1806b`: preview uses listed-as wording, results derive claims from loaded events, and `check-data` cross-checks distribution against dividend events with named failures. Coordinator rerun: mutated QQQ distribution fails the gate named, exit 1.
- G5 Portfolio paths still claimed price data "pays" dividends (form warning and import-preview line), and modelled totals were labelled "Dividends received" while the model credits on ex-date with no pay date stored. Fixed `c2702075`: ex-date crediting language in both paths; totals read "Dividends credited".
- G6 One bad symbol erased the whole compare view behind a misleading connection/Retry message (pre-existing load path). Fixed `f7caac83`: per-symbol load isolation; good rows render, bad row shows an unavailable card with the validation reason.
- G7 Doctor freshness warned on a 7-calendar-day rule instead of the sprint 5-weekday rule (minor ported-skill mismatch from Sprint 16). Fixed `fdfecb52`: weekday counting implemented `and verified live (2026-12-04 passes at 5 weekdays, 2026-12-03 warns at 6).

## Dropped findings

None dropped as unproven. Interrogator B's "no findings on shipped data" framing is adopted: G1/G4 need corrupted or hand-edited serving data to reach a user, because the pipeline derives distribution from events and always writes withholding. They were fixed anyway because Sprint 20 rewrote exactly those preview surfaces, and the publish gate now cross-checks the invariant. The B-F3 compare-batch failure is G6 (pre-existing, fixed in this round because the compare withholding column made the path user-visible).

## Fixes and reruns

Fix commits: `0b1ac67c` tax validation/About/payout honesty, `0ed1806b` check-data cross-check, `c2702075` ex-date wording, `f7caac83` compare partial loads, `fdfecb52` doctor weekdays, `327a4b4a` assertion update, `5566574d` evidence. Coordinator reran at the fixed head: unit-tax repros (unknown wording for missing/abc/"2", GB sentence at 0.15), distribution-mismatch check-data probe (exit 1 named), lint clean, npm test 123 pass, e2e 94 passed. Owner full gates at the fix head also green (pytest 99, ruff clean, fixture and real check-data 0 failures). Deslop/no-comments ran as a labelled author audit (nested spawn refused at depth limit), disclosed in `deslop.txt`.

## Verdict

PASS. Tax surfacing is now consistent, validated, and honest under mutation; payout and timing claims match the model; engine math untouched (zero diff). Sprint 20 status: verified.
