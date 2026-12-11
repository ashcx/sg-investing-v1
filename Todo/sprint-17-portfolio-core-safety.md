---
sprint: 17
name: portfolio-core-safety
status: verified
tier: L
detail: full
depends_on: [15]
pr: "https://github.com/ashcx/sg-investing-v1/pull/19"
---

# Sprint 17 — Portfolio core-plus-safety

## Goal

The portfolio handles the full cash-flow reality of a Singapore investor within the agreed core-plus-safety scope: buy, sell, dividend, cash deposit, and cash withdrawal entries, explicit fees, import with preview before replacement, legacy ledger migration, and complete result labelling. TWR, benchmark overlay, and broker-specific formats are explicitly deferred beyond completion.

## Entry criteria

- [x] Sprint 15 verified, including the frozen engine API and the `sg-invest.portfolio.v1` storage key.
- [x] Fixture sources identified in the legacy tree (parity fixtures including `portfolio-cash-only.json` shapes). This sprint creates `tests/fixtures/legacy-ledger.json` and `tests/fixtures/damaged-import.csv` in Task 1; they do not pre-exist.
- [x] Baseline recorded: current portfolio behaviour evidenced for buy/sell-only entry, immediate-replace import, and missing realised/cash breakdowns.

## Depends on

Sprint 15 provides the integrated app, engine, oracle, and verify skill. This sprint freezes the expanded ledger schema that Sprints 21 and 23 consume. Runs parallel with Sprint 16 (disjoint data-pipeline versus frontend files).

## Tasks

- [x] **S17-T1 — Arena-decided cash-flow schema, fixtures, engine and oracle** (route: feature)
  - Files: `frontend/engine/ledger.js`, `frontend/engine/book.js`, `frontend/engine/replay.js`, `frontend/engine/summary.js`, `tests/oracle/`, `tests/engine/`, `tests/fixtures/legacy-ledger.json`, `tests/fixtures/damaged-import.csv`
  - Shape: Arena first decides and records a field-level mapping table (in evidence): cash and dividend rows are symbol-less or symbol-linked per type with explicit amount and currency fields, FX conversion at trade date, fees semantics per type, deposits and withdrawals as external XIRR flows, dividends as internal receipts. Legacy rows carry `cash_amount` plus currency with quantity `0` and no security; the table states exactly how each legacy field maps. Fixtures are created from the legacy parity-fixture shapes in Task 1.
  - Accept: **Given** the arena mapping table and created fixtures, **when** JS replay and the Python oracle run the legacy-style sequence (buy, dividend, cash deposit, partial sell, withdrawal), **then** SGD totals, realised gain, and cash-by-currency agree exactly in differential tests.
  - Verify: `npm test && .venv/bin/python -m pytest tests/test_differential.py -q` → exit 0
  - Evidence: `docs/sprint-evidence/sprint-17/t1.txt`
- [x] **S17-T2 — Entry forms for dividends and cash movements** (route: feature)
  - Files: `frontend/app/views/portfolio.js`, `frontend/app/portfolio-form.js`, `frontend/app/entry.js`
  - Accept: **Given** the portfolio view, **when** the user adds a dividend, a cash deposit, and a withdrawal, **then** each validates inline, appears as its own row, and updates totals without a reload.
  - Verify: `npm run e2e` → exit 0, portfolio specs extended for the new types
  - Evidence: `docs/sprint-evidence/sprint-17/t2.txt`
- [x] **S17-T3 — Import preview before replacement** (route: feature)
  - Files: `frontend/app/csv-io.js`, `frontend/app/views/portfolio.js`
  - Accept: **Given** a valid CSV import, **when** the user starts the import, **then** a preview lists parsed rows and errors and the current list is unchanged until the user confirms. A damaged file keeps the current list and names the failing line.
  - Verify: `npm run e2e` → exit 0, import preview and damaged-file specs pass
  - Evidence: `docs/sprint-evidence/sprint-17/t3.txt`
- [x] **S17-T4 — Legacy ledger migration with reporting** (route: feature)
  - Files: `frontend/app/storage.js`, `frontend/app/views/portfolio.js`, `frontend/app/csv-io.js`, `tests/engine/`
  - Shape: Migration core takes injected storage adapters (legacy IndexedDB-shaped source and `localStorage` target), so Node tests exercise it without browser storage. Skipped rows are reported in the portfolio view with reasons.
  - Accept: **Given** the seeded legacy fixture (all five legacy types), **when** migration runs in tests and in the browser, **then** equivalent trades appear under `sg-invest.portfolio.v1`, the legacy store is untouched, the view lists every skipped row with a reason, and Node tests pass without `localStorage` or `indexedDB` globals.
  - Verify: `npm test` → exit 0, migration cases pass
  - Evidence: `docs/sprint-evidence/sprint-17/t4.txt`
- [x] **S17-T5 — Complete result labelling** (route: feature)
  - Files: `frontend/engine/summary.js`, `frontend/app/portfolio-results.js`, `frontend/app/views/portfolio.js`
  - Accept: **Given** a mixed ledger, **when** it is reconstructed, **then** the UI shows realised gain, unrealised gain, cash by currency, and dividends received, each labelled in words and repeated on mobile cards.
  - Verify: `npm run e2e` → exit 0, result-labelling assertions pass
  - Evidence: `docs/sprint-evidence/sprint-17/t5.txt`
- [x] **S17-T6 — Explicit fees consistency** (route: feature)
  - Files: `frontend/app/portfolio-form.js`, `frontend/app/csv-io.js`, `tests/oracle/`
  - Accept: **Given** a trade with explicit fees, **when** it is entered, exported, re-imported, and replayed, **then** fees survive the CSV round trip and affect cost and cash identically in JS and oracle. Simulator and compare remain zero-cost with their disclaimer, per user decision.
  - Verify: `npm test` → exit 0, fee round-trip cases pass
  - Evidence: `docs/sprint-evidence/sprint-17/t6.txt`
- [x] **S17-T7 — Verify the portfolio journey end to end** (route: feature)
  - Files: `.claude/skills/verify/features/portfolio.md` (adapted to the integrated app)
  - Accept: **Given** the fixture-served integrated app, **when** the verify-skill portfolio journey runs (enter all five types, reload, export, import), **then** the headline equals the engine golden and the restored list matches the entered list exactly, with the result text saved in evidence.
  - Verify: `./.claude/skills/verify/doctor.sh http://127.0.0.1:4173/sg-investing-v1/ && grep -F "Your portfolio is worth" docs/sprint-evidence/sprint-17/t7.txt` → exit 0
  - Evidence: `docs/sprint-evidence/sprint-17/t7.txt`

## Exit criteria

- [x] Every task ticked with evidence, and the Log has an entry for each, including a plain-language `/bro` paragraph for the sprint.
- [x] Checks: `npm run lint && npm test && .venv/bin/python -m pytest -q && npm run e2e` → pass, exact result recorded in `docs/sprint-evidence/sprint-17/checks.txt`.
- [x] Real surface driven: verify-skill portfolio journey on the integrated app, captures saved and named in the Log.
- [x] Contracts preserved: existing `sg-invest.portfolio.v1` buy/sell ledgers still load and reconstruct identically, verified by the migration and backward-compat cases in evidence. Legacy store untouched by migration.
- [x] deslop and no-comments passed on the diff, output saved to `docs/sprint-evidence/sprint-17/deslop.txt`.
- [x] Interrogate completed, `docs/sprint-evidence/sprint-17/interrogate.md` saved with a verdict.
- [x] Swarm live lanes passed at the code-ready head: engine differential lane and e2e lane each observed green with output in `checks.txt`.
- [x] PR opened ready stacked on Sprint 15, CI observed green at the head, URL recorded here and in `TODO.md`.

## Out of scope

TWR and benchmark overlay (deferred beyond completion by user decision). Broker-specific CSV formats (IBKR, Tiger, moomoo, Syfe, POEMS). Simulated-plan fees in What-if and Compare (explicit-fees-only decision). Tax-lot accounting; weighted-average cost remains the reporting convention.

## References

Legacy portfolio contract: `git show main:docs/portfolio-static.md` and archived `Todo/sprint-13-portfolio-workflow.md`. Legacy fixture shapes: main-tree `frontend/engine/parity/fixtures/portfolio-cash-only.json` (symbol-less cash rows, per-currency cash). Current gaps: `frontend/app/csv-io.js` (generic import, immediate replace), `frontend/app/portfolio-results.js` (realised gain computed but unshown), `frontend/engine/summary.js` (no cash-by-currency). User decision record: `Todo/attention.md`. PR (stacked on `redesign/sprint-16`, whose head is the Sprint 16 verified head this branch forked from): https://github.com/ashcx/sg-investing-v1/pull/19

## Log

### 2026-12-11 — Planning

Tier L because the ledger schema is a frozen storage contract with migration consequences. User decision applied: core-plus-safety depth, explicit fees only. Interrogation fixes applied: arena-decided field mapping as the first step of T1, fixtures created in T1, engine `book.js`/`summary.js` in scope, migration testable under Node via injected adapters, differential verify under pytest.

### 2026-12-11 — Bootstrap (owner start)

Branch `redesign/sprint-17` off `757f0c72` (Sprint 16 verified head). Arena verdict applied without re-arena: base candidate A dual-funding-mode design; grafts from B listed in T1/T4/T5 tasks below.

Bootstrap recorded: `python3 -m venv .venv && .venv/bin/pip install -e ".[dev,market-data]"` succeeded. Python 3.12.3, pip 24.0, pytest 9.2.0, ruff 0.17.7, sg-investing 2.0.0 (editable). Node v22.23.2, npm 10.9.8 via `npm ci` (85 packages, 0 vulnerabilities). `.venv` and `node_modules` are gitignored and not committed.

### 2026-12-11 — S17-T1 arena schema, fixtures, engine and oracle

Status: done. Ported candidate A from `/tmp/opencode/arena-s17-a` (diffed against this tree first; only its listed files plus its proof entry point) and applied judge grafts 2 and 3 plus the gross-amount part of graft 1. Graft 2: `docs/architecture.md` sections 2.2-2.4 rewritten from B's structure to A's semantics, including dual funding modes and mode-switch retroactivity. Graft 3: `tests/engine/entry-types.test.mjs` pins old v1 field values and key order apart from the added canonical `type`. Gross fallback: a buy/sell may carry gross native `cashAmount` with `shares` in place of `price` (exclusive with `price` and `amountSgd`), costed exactly as `cashAmount + fees` and proceeds as `cashAmount - fees` in JS and oracle, so migrated legacy rows whose cash/quantity division does not terminate keep the gross amount instead of a rounded price. Fixtures `tests/fixtures/legacy-ledger.json` and `tests/fixtures/damaged-import.csv` ported from A and adapted (expected trades use derived price on terminating divisions).

Exact checks: baseline at `757f0c72` was `npm test` 75 pass and differential passed. After T1, the sprint verify `npm test && .venv/bin/python -m pytest tests/test_differential.py -q` passed with `npm test` 91 pass, 0 fail and differential dots passed. Extra: `.venv/bin/python -m pytest tests/test_ledger17.py tests/test_differential.py` 6 passed. Differential numbers: mixed legacy sequence valueSgd `18453.35`, cashByCurrency SGD `850.00` / USD `6041.00`, realisedGainSgd `60.30`, unrealisedGainSgd `877.64`, investedSgd `17400.00`, gainSgd `1053.35`, dividends net `55.00`; cash-only cashByCurrency SGD `10000.00` / USD `-500.00`, cashSgd and valueSgd `9325.00`. Evidence: `docs/sprint-evidence/sprint-17/t1.txt`. Decision: unified output name is `unrealisedGainSgd` (parallel to `realisedGainSgd`); B's `unrealisedSgd` is not used. Next: T2 entry forms.

### 2026-12-11 — S17-T2 entry forms for dividends and cash movements

Status: done. The entry form now offers Bought, Sold, Dividend received, Cash in and Cash out, showing only the fields each type takes (investment and shares/price for trades, amount and currency for dividends and cash, fees except on cash movements). Validation reuses `checkEntry`, so errors appear inline next to their field. The entries list renders each type as its own row (`frontend/app/entries-list.js`, a necessary supporting file outside the task list). Double-credit decision: no engine dedupe rule; the form warns, whenever Dividend received is chosen, that a dividend the price data already pays automatically would be counted twice, and architecture rule 7 records the same. Exact checks: `npm run lint` clean, `npm test` 91 pass, `npm run e2e` 50 passed including the new portfolio dividend-and-cash journey (deposit, buy, dividend and withdrawal rows, four rows, headline equals the engine ledger). Evidence: `docs/sprint-evidence/sprint-17/t2.txt`. Next: T3 import preview.

### 2026-12-11 — S17-T3 import preview before replacement

Status: done. Importing a CSV now shows an import preview panel listing the parsed rows in plain words and every row error with its line number; the current list is untouched until the user clicks Import these entries, and Cancel import clears the preview with the list unchanged. A file with no valid rows shows its line errors and a Dismiss button only. Confirming a partially damaged file imports the valid rows and reports how many rows were skipped. Exact checks: `npm run lint` clean and `npm run e2e` 51 passed, including the new preview journey and the updated damaged-file journey. Evidence: `docs/sprint-evidence/sprint-17/t3.txt`. Next: T4 legacy migration with reporting, using the grafted legacy mapper.

### 2026-12-11 — S17-T4 legacy migration with reporting

Status: done. Graft 1 landed adapted to candidate A's field table: `frontend/app/legacy-mapping.js` plus the Python mirror `tests/oracle/legacy.py` map all five legacy types, keep B's skip reasons, and keep gross native `cash_amount` as `cashAmount` exactly where cash/quantity does not terminate within 28 significant digits (derived `price` otherwise). The migration core in `frontend/app/storage.js` takes injected source and target adapters, re-validates mapped rows through `checkEntry`, deduplicates by id so a second run adds nothing, and only reads the legacy source. The browser source reads the real legacy store shape from `main` (`sg-invest-cache` database, `ledger` store, `current` key, `sg-invest-ledger` envelope) read-only, and the portfolio view's Import old ledger button reports every skipped row with its reason. Honest limit: the browser resolver resolves redesign catalog symbols today; real legacy UUID-to-ticker catalog mapping belongs to the Sprint 23 first-visit prompt, and UUID rows are reported as skipped with an unknown-security reason instead of being dropped silently. Exact checks: `npm test` 98 pass, pytest legacy plus ledger17 plus differential 10 passed, lint and ruff clean on touched files, and the portfolio e2e spec 12 passed including a seeded-IndexedDB browser migration whose legacy record stayed byte-equal. Evidence: `docs/sprint-evidence/sprint-17/t4.txt`. Next: T5 result labelling.

### 2026-12-11 — S17-T5 complete result labelling

Status: done. The portfolio result now labels realised gain, unrealised gain, dividends received (after tax and fees), cash in each currency and the cash total in Singapore dollars, with the holdings column renamed Unrealised gain so its mobile card label repeats the same words. The unified engine name is `unrealisedGainSgd` everywhere. Judge graft 4 landed as labelling: a negative cash balance in any currency warns in plain words that the user bought more than the cash recorded and that the return does not count that missing money as money put in, and cash-funded ledgers always carry the mode note that adding a first cash entry reworks earlier buys. Simulator and compare results are untouched. Exact checks: `npm run lint` clean, `npm test` 98 pass, portfolio e2e 14 passed including the labelling journey at desktop and 360px widths and the over-buy warning journey. Evidence: `docs/sprint-evidence/sprint-17/t5.txt`. Next: T6 explicit fees consistency.

### 2026-12-11 — S17-T6 explicit fees consistency

Status: done. Explicit fees survive the CSV round trip on buys, sells, dividends and gross cash-amount buys (entry ids are regenerated by the CSV format by design), and they move cost and cash identically in the JS engine and the Python oracle: the shared fee scenario replays to valueSgd `18448.35`, cashByCurrency SGD `845.00` and USD `6041.00`, realised gain `60.30`, and dividend net `50.00` after a 5 SGD manual fee, in both implementations. Editing a migrated gross purchase in the form now keeps its Total cash amount instead of silently converting it to shares at the close. Simulator and compare stay zero-cost, with the existing No broker fees or platform charges disclaimer now asserted in the what-if e2e. Exact checks: `npm test` 101 pass, pytest fees plus ledger17 plus differential 8 passed, lint and ruff clean, and the what-if plus portfolio e2e specs 23 passed. Evidence: `docs/sprint-evidence/sprint-17/t6.txt`. Next: T7 verify-skill portfolio journey.

### 2026-12-11 — S17-T7 verify the portfolio journey end to end

Status: done. Added `.claude/skills/verify/features/portfolio.md` and drove it in a real browser against the fixture-served app: all five entry types entered through the form, headline `Your portfolio is worth S$10,619 today.` matching the engine golden (valueSgd `10619.21`), reload kept five rows, the exported CSV re-imported through the preview after clearing restored the entered list exactly and the same headline, and the console held no errors. Exact verify `doctor.sh` plus `grep -F "Your portfolio is worth"` on the evidence exited 0. Evidence: `docs/sprint-evidence/sprint-17/t7.txt` and `portfolio-journey.jpg`. Harness notes are recorded in the feature file (price prefill appends on fill, some pointer clicks fail in this harness so keyboard paths were used, hidden file input needed unhiding for the upload tool); this is interim-labelled nowhere because the browser tools resolved. Next: exit checks, deslop and no-comments audit, then the stacked PR.

### 2026-12-11 — Exit checks and audit (owner portion)

Exact results in `docs/sprint-evidence/sprint-17/checks.txt`: `npm run lint` clean, `npm test` 101 pass, `.venv/bin/python -m pytest` 87 passed and 1 deselected, `ruff check .` clean, `ruff format --check .` clean (64 files), and `npm run e2e` 55 passed. One honest note: the first lint attempt in that file failed on an untracked scratch script under `.audit/` that was not committed code; the scratch was removed and the rerun recorded in checks.txt is the record. Deslop and no-comments were run as a labelled author audit because nested subagent spawn was refused at depth 1; output is in `docs/sprint-evidence/sprint-17/deslop.txt`, with one restating comment deleted and one test-helper hack cleaned, then lint and tests rerun green. Contracts-preserved, interrogate and swarm exit boxes are deliberately left unticked for the coordinator gate, and status stays `in-progress` (not verified) until that gate and the stacked PR exist.

### 2026-12-11 — /bro

Your portfolio page can now keep track of all the money that moves, not just buys and sales: dividends you received, cash you put in, and cash you took out each get their own form, their own row, and their own effect on the totals, with any fees you type in staying attached to the trade when the list is exported and brought back. Importing a file now shows you a preview of what is in it and lets you cancel before anything is replaced, and a damaged file tells you exactly which lines are wrong instead of failing silently. If you still have the old app's ledger on this device, there is an Import old ledger button that brings those old entries across and lists any rows it could not read, without touching the old data. The results now spell out in words what you made or lost on sales, what your current holdings are worth above or below their cost, what dividends landed, and how much cash sits in each currency, including a warning when you have bought more than the cash you recorded putting in. All of this was checked in a real browser against the same numbers the calculation engine produces on its own, and your existing buy and sell lists keep working exactly as before.

### 2026-12-11 — PR opened

PR https://github.com/ashcx/sg-investing-v1/pull/19 opened ready, stacked on `redesign/sprint-16`. CI observed green at `ddfe2946` (javascript, python and workflows checks all passed) before this recording commit; CI on this recording head is re-observed before the owner report. Status remains `in-progress`: contracts, interrogate and swarm boxes stay unticked for the coordinator gate.

### 2026-12-11 — Gate fix round 1

Status: fixes landed for coordinator re-verification; no exit box ticked and status stays `in-progress`. Commits on `redesign/sprint-17`: `67187d4a` currency mismatch rejected at the entry layer for symbol trades; `b624b68c` exchange rates loaded for cash and dividend currencies and missing-rate failures name the currency; `15e31430` legacy mapping turns numeric fees and quantities into skip reasons, migration skips per row, and id-less legacy rows get a deterministic content-hash id so a second run adds 0 and reports duplicates (regression test on the real ROW_FIELDS shape, run twice, plus a Python mirror with the same hash); `1bad9aa9` CSV duplicate and unknown columns are named errors, ragged rows are line errors, and error lines count physical lines including blanks; `bd01cdd5` funding mode is decided by executed entries only in the JS engine, the oracle and the UI flag, so an after-end cash row changes only the note; `568232ee` first-cash-entry warning before saving when trades exist, post-hoc note naming worth, money in and the per-year figure, and the over-buy block stating the unfunded amount excluded from money in plus the negative-total and missing-per-year explanations; `50dae1d8` manual dividend coinciding with an automatically paid dividend carries `dividend_double_count` in JS and oracle, with results text and import/migration preview warnings; `0f8e29b7` decimal inputs over 28 significant digits are typed `invalid_input` in entry checks, JS engine and oracle (limit documented in `docs/architecture.md`). Before/after adversary evidence (h1/h2/h3 and probe2/4/5/6 patterns rerun): `docs/sprint-evidence/sprint-17/fix1.txt`. Exact checks at this head: `npm run lint` clean, `npm test` 113 pass, `pytest -q` 92 passed and 1 deselected, `ruff check .` clean, `ruff format --check .` clean (64 files), `npm run e2e` 60 passed, fixture check-data 10 securities 0 failures, real check-data (`/tmp/opencode/sg-site-check/data`) 1158 securities, 1153 checks, 0 failures. Deslop and no-comments ran as a labelled author audit because nested subagent spawn was refused at depth 1 (recorded in fix1.txt); one comment shortened and one helper made module-private, checks rerun green. Contracts, interrogate and swarm boxes deliberately remain unticked for the coordinator gate.

### 2026-12-11 — Coordinator gate verdict

Gate ran interrogate (2 adversaries; deepseek seat quota-blocked twice, replaced on Muse Ember with disclosure), swarm lanes (gates 7/7, journeys e2e 55→60, failures 6/6 pre-fix), and pre-sprint arena (base A dual-mode, B grafts). Nine verified user-hit defects (currency bypass, foreign-cash FX, migration crash and duplication, CSV corruption, funding-mode scoping, disclosure gaps, dividend double-count, over-buy honesty, precision bound) were fixed in round 1 and rerun clean by the coordinator: currency repros rejected with named Line 2 errors, migration batch survives with skips and duplicates on second run, T7 golden recomputes `10619.21`, frozen buy/sell back-compat identical to s16 engine, lint clean, npm test 113 pass, e2e 60 passed. Full record: `docs/sprint-evidence/sprint-17/interrogate.md`. Report: `docs/sprint-evidence/sprint-17/report.md`. Status set to verified by the coordinator.
