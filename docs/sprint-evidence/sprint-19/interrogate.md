# Sprint 19 gate — interrogate record

Intent: Sprint 19 (Todo/sprint-19-discovery-coverage.md) adds nullable ISIN end to end only where the provider supplies it, ISIN search with honest empty states, and per-security coverage preview before selection, with no invented ISINs.

Base: `redesign/sprint-18` @ `55cb03a5` (Sprint 18 verified plus expansion). Head at gate: `10e747a5`.

Reviewers, none of whom wrote the sprint:

- Interrogate A: general-purpose adversary, model `openrouter/meta/muse-ember-1.1:free`. Verdict: no findings valid.
- Interrogate B: general-purpose adversary, model `openrouter/qwen/qwen4-35b-a3b`. One valid finding (G1).
- Swarm lanes (gates, live journeys, failure modes): general-purpose, model `openrouter/meta/muse-ember-1.1:free`.
- Arena: not triggered at this gate. The schema fork was settled by the Sprint 19 entry probe (provider supplies no ISINs) and the fix shape was prescribed by the axe repro. Future arena judges run on Muse Ember 1.1 (free) per user directive recorded 2026-12-11.

Coverage: ISIN validation fuzzed against an independent Luhn formulation (2,000 random prefixes, Python and JS exact), live provider re-probe, legacy-catalog cross-check of the three fixture ISINs, old-serving-file parity, search edge corpus on fixture and real 1,156-security data, preview honesty on real data, combobox ARIA states, full check reruns.

## Verified findings and fixes

- G1 (critical a11y) The no-match empty state left a visible `role=listbox` with zero options and a disallowed button inside it (`aria-required-children`), `aria-expanded=true` over an empty list, reset exposed unreliably to AT. The existing axe spec never opened the dropdown, so the suite stayed green. Fixed `6fcdb779`: empty state is a sibling panel outside the listbox, listbox hidden when optionless, `aria-expanded` follows visibility, and open-dropdown plus no-match axe scans joined `accessibility.spec.mjs`. Coordinator rerun: adversary script clean on both fixture and real-data serves (`listHidden:true`, `aria-expanded:"false"`, no children).

## Disclosed items dispositioned without code change

- Fixture preview shows none-on-file for checks because the fixture dataset carries `check: null` by architecture design. Verified honest on real data instead: interrogator B drove the real 1,156-security site and QQQ preview showed checked-with-window, withholding, and distribution from real fields. No defect.
- Provider layer normalizes lowercase ISIN input while dataset/engine readers strictly reject lowercase in serving files. Deliberate boundary behaviour (cleaning at provider, strict at file parsers), verified consistent in both engines. No defect.
- Price-less universe entries are skipped by `parseMarket` before ISIN validation. They are excluded from the market either way; no invalid ISIN reaches computation. No defect.
- T4 browser-pane journey was BLOCKED-HARNESS in the owner session and remains labelled interim e2e. Gate browser evidence substitutes: interrogator B drove search, preview, and axe states in a real browser on fixture and real-data serves. The real-surface box is ticked on that combined evidence, with the owner-session limitation stated here.

## Dropped findings

None. Arena candidate rejection from Sprint 17 stands as recorded there. Interrogator A returned no findings; all five of its attack lanes passed and are adopted as verified-true evidence.

## Fixes and reruns

Fix commits: `6fcdb779` empty-state outside listbox, `10e747a5` evidence. Coordinator reran: adversary axe script clean on both serves, lint clean, npm test 114 pass (gate lane), e2e 84 passed at fix head (owner), fixture check-data 0 failures, fixture diff exactly ten added `isin` lines with Luhn-valid values independently rechecked. Deslop/no-comments ran as a labelled author audit (nested spawn refused at depth limit), disclosed in `deslop.txt`.

## Verdict

PASS. ISIN handling is honest (nothing invented, invalid rejected at every boundary, old files parse identically), search and preview tell the truth on fixture and real data, and the one critical a11y defect is fixed with regression coverage. Sprint 19 status: verified.
