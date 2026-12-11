---
sprint: 20
name: tax-dividend-clarity
status: verified
tier: M
detail: full
depends_on: [15, 16]
pr: "https://github.com/ashcx/sg-investing-v1/pull/22"
---

# Sprint 20 — Tax and dividend clarity within the simple model

## Goal

The simple tax model is honest on screen: per-security withholding is visible with its basis, dividend timing is described as modelled, and inferred accumulating status is labelled as inferred. No presets or toggles are added. Irish UCITS withholding advantage is explained only where data actually supports it, and stated as unknown where it does not.

## Entry criteria

- [x] Sprint 15 and Sprint 16 verified on the integrated stack, including the frozen dataset schema and serving layout.
- [x] Baseline recorded: current withholding and dividend surfacing evidenced on results, preview, and About, plus a recorded probe of provider/config availability for income source country and pay-date fields (present or absent, with counts). Evidence: `docs/sprint-evidence/sprint-20/entry-baseline.txt` (source-country reliable present 0/5 live, pay-date 0/5; config 0/1289).

## Depends on

Sprint 15 provides the engine and result surface. Sprint 16 freezes the published dataset schema. Sprint 19 preview already surfaces withholding rate and payout type.

## Tasks

- [x] **S20-T1 — Surface withholding rate and basis** (route: feature)
  - Files: `frontend/app/views/about.js`, `frontend/app/result-card.js`, `frontend/app/compare-result.js`, `frontend/app/search.js`, `docs/architecture.md`
  - Shape: Withholding display derives from the serving security record (`withholding` rate) plus stated basis text (for example US dividends 30% for a Singapore investor; SG and GB listings 0% in the simple model). No new engine fields unless the probe proves a reliable source field.
  - Accept: **Given** QQQ, D05.SI, and VUSA.L in results, preview, and About, **when** each surface renders, **then** withholding shows 30%, 0%, and 0% with the basis stated in plain words and identical across surfaces.
  - Verify: `npm run e2e` → exit 0, tax-surfacing specs pass for all three securities
  - Evidence: `docs/sprint-evidence/sprint-20/t1.txt`
- [x] **S20-T2 — Label ex-date crediting and inferred accumulating status** (route: feature)
  - Files: `frontend/app/result-card.js`, `frontend/app/views/about.js`, `frontend/app/messages.js`, `docs/architecture.md`
  - Shape: Dividend notes state dividends are credited on the ex-date in this model (no pay-date field is stored). Accumulating status is labelled inferred (no stored dividend history) wherever payout type is shown, including preview.
  - Accept: **Given** a distributing result with dividends and an accumulating security result, **when** each renders, **then** distributing results name ex-date crediting and accumulating results say no dividends were paid in stored history, with no pay-date claim anywhere.
  - Verify: `npm run e2e` → exit 0, dividend-labelling specs pass
  - Evidence: `docs/sprint-evidence/sprint-20/t2.txt`
- [x] **S20-T3 — Irish UCITS source-country honesty** (route: feature)
  - Files: `config/universe.csv`, `src/sg_investing/provider.py`, `src/sg_investing/canonical.py`, `frontend/app/search.js`, `frontend/app/views/about.js` (only the subset the probe justifies)
  - Shape: If the entry probe proves a reliable income-source-country field, carry it end to end as a nullable schema addition with oracle agreement. If not, document the unknown state in About and preview instead of inventing values.
  - Accept: **Given** the recorded probe, **when** an Irish-domiciled UCITS preview renders, **then** it either states the probed source country with its basis or plainly states unknown. No surface claims a US-versus-Ireland withholding advantage without data behind it.
  - Verify: `npm run e2e` → exit 0, source-country specs or unknown-state assertions pass
  - Evidence: `docs/sprint-evidence/sprint-20/t3.txt`
- [x] **S20-T4 — Verify tax journeys through the verify skill** (route: feature)
  - Files: `.claude/skills/verify/features/tax.md` (new), `.claude/skills/verify/features/what-if.md` (extend if needed)
  - Accept: **Given** the fixture-served integrated app, **when** journeys run for a US distributing, an SG distributing, a GB/Irish, and an accumulating security, **then** withholding, timing, and payout labels match the journey expectations with evidence saved, or BLOCKED-HARNESS is recorded with labelled interim e2e evidence.
  - Verify: `./.claude/skills/verify/doctor.sh http://127.0.0.1:4173/sg-investing-v1/` → exit 0
  - Evidence: `docs/sprint-evidence/sprint-20/t4.txt`

## Exit criteria

- [x] Every task ticked with evidence, and the Log has an entry for each, including a plain-language `/bro` paragraph for the sprint.
- [x] Checks: `npm run lint && npm test && .venv/bin/python -m pytest -q && npm run e2e` → pass, exact result recorded in `docs/sprint-evidence/sprint-20/checks.txt`.
- [x] Real surface driven: verify-skill tax journeys on the integrated app, captures saved and named in the Log.
- [x] Contracts preserved: engine withholding math unchanged (display and labelling only, plus any probed nullable field), verified by existing dividend goldens passing unmodified.
- [x] deslop and no-comments passed on the diff, output saved to `docs/sprint-evidence/sprint-20/deslop.txt`.
- [x] Interrogate completed, `docs/sprint-evidence/sprint-20/interrogate.md` saved with a verdict.
- [x] Swarm live lanes passed at the code-ready head: tax-display lane, dividend-labelling lane, and regression lane against Sprint 19 preview behaviour each observed green with output in `checks.txt`.
- [x] PR opened ready stacked on Sprint 19, CI observed green at the head, URL recorded here and in `TODO.md`.

## Out of scope

Scenario presets and independent dividend/withholding toggles (user decision: keep redesign simple). Treaty or effective-date tax logic. Pay-date fetching if the provider cannot supply it.

## References

User decision record: `Todo/attention.md`. Current model: `docs/architecture.md` §1.4 and §2. Sprint 19 preview surfaces withholding and payout type already. PR: https://github.com/ashcx/sg-investing-v1/pull/22 (stacked on `redesign/sprint-19`).

## Log

### 2026-12-11 — Planning

Outline expanded at entry. Tier M because surfaces change but engine tax math does not.

### 2026-12-11 — Entry baseline

Status set to in-progress. Bootstrap: `.venv` (Python 3.12.3, pytest 9.2.0, ruff 0.17.7, yfinance 1.8.0) and `npm ci` (Node v22.23.2, 85 packages). Baseline recorded in `docs/sprint-evidence/sprint-20/entry-baseline.txt`: result assumptions already state a rate with US basis only, preview shows rate without basis, About claims dividends are "counted when they were paid" and calls GB listings Irish with no stored source-country field. Probe verdict: income source country reliable present 0/5 live samples (0/1289 config rows, 0/10 fixture securities), pay date present 0/5. Unknown stays unknown; no schema field will be invented in T3. Next: T1.

### 2026-12-11 — S20-T1 done

New `frontend/app/tax.js` `withholdingText` is the single withholding sentence used in preview, result assumptions, and compare. QQQ shows 30% US basis, D05.SI 0% Singapore basis, VUSA.L 0% London basis with source country unknown. Lint exit 0; targeted Playwright (tax, discovery, compare, hybrid) 29 passed. Evidence: `docs/sprint-evidence/sprint-20/t1.txt`. Next: T2.

### 2026-12-11 — S20-T2 done

Distributing surfaces now state ex-date crediting and that no pay date is stored; accumulating surfaces (preview, facts, assumptions) say inferred because no dividends were paid in the stored history. About no longer claims dividends are counted when paid. Lint exit 0; targeted Playwright (tax, discovery, hybrid) 27 passed. Evidence: `docs/sprint-evidence/sprint-20/t2.txt`. Next: T3.

### 2026-12-11 — S20-T3 done

Probe proved no reliable income-source-country field (0/5 live, 0/1289 config rows), so no schema field was added and config/provider/canonical stay untouched. GB surfaces state the income source country is unknown, About makes no London-over-US withholding advantage claim, and "Irish" no longer appears in `frontend/app`. Lint exit 0; Playwright (tax, hybrid) 20 passed. Evidence: `docs/sprint-evidence/sprint-20/t3.txt`. Next: T4.

### 2026-12-11 — S20-T4 done (BLOCKED-HARNESS branch)

`features/tax.md` written with US, SG, GB/Irish, and accumulating journeys and exact expected sentences. Browser tools do not resolve in this session, so the harness branch applies: doctor exit 0 recorded verbatim and Playwright tax plus discovery specs (16 passed) labelled interim evidence, not a browser-pane journey. The Exit real-surface box stays unticked. Evidence: `docs/sprint-evidence/sprint-20/t4.txt`. Next: exit checks and PR.

### 2026-12-11 — Exit checks and audits

Full suite: lint exit 0, node tests 114 pass, pytest 99 pass exit 0, ruff check pass, ruff format clean, e2e 91 passed. The first full e2e run failed 3 layout tests because the new compare withholding sentence sat in a nowrap cell; fixed with a wrapping cell (details in `checks.txt`). deslop and no-comments ran as a labelled author audit because the nested comment-sicko spawn was refused (depth limit); two added comments deleted, one magic-string class selection replaced. Evidence: `docs/sprint-evidence/sprint-20/checks.txt` and `deslop.txt`. Contracts, interrogate, swarm, and real-surface boxes left unticked for the coordinator gate.

### 2026-12-11 — /bro

Here is the plain version. The app now tells you, in the same words everywhere, how much tax it takes off a dividend and why. A US investment like QQQ says 30 percent is taken off, as it would be for a Singapore investor. DBS says zero percent for a Singapore listing. A London listed fund like VUSA says zero percent in this simple model, but it also admits something important: we do not actually store which country the dividend income comes from, so we will not pretend London listings beat US ones on tax. The app also stopped claiming dividends are counted when paid. They are credited on the ex-date in this model, and we store no pay date, so it says exactly that. When a fund is marked accumulating, the app now says that is inferred because no dividends show in the stored history, rather than presenting it as a fact from the fund documents. Nothing about the maths changed. Only the labels got honest.

### 2026-12-11 — PR opened

PR https://github.com/ashcx/sg-investing-v1/pull/22 opened ready, stacked on `redesign/sprint-19`. CI observed green at head 0747f569 (javascript, python, workflows all pass). Status stays in-progress: contracts, interrogate, swarm, and real-surface boxes remain unticked for the coordinator gate. No merge.

### 2026-12-11 — Gate fix round 1

Interrogate gate defects closed on `redesign/sprint-20` (commits 0b1ac67c, 0ed1806b, c2702075, f7caac83, fdfecb52, 327a4b4a, plus this log and evidence commit). Preview withholding never asserts a rate the engine would reject (invalid rates render unknown wording; GB always states the unknown source country); About withholding sentences derive from the catalog via `tax.js`; payout claims are listed-as in preview and evidence-derived in results, with `check-data` cross-checking distribution against stored dividend events (fixture 10/0 failures, real 1156/0); manual-dividend warnings use ex-date crediting language and modelled totals read "Dividends credited"; compare keeps good rows when one investment fails to load, showing an unavailable card with the validation reason; the verify doctor freshness warning follows the 5-weekday rule. Full gates: lint exit 0, node tests 123 pass, pytest 99 pass exit 0 (1 live deselected), ruff check and format clean, e2e 94 passed. deslop and no-comments ran as a labelled author audit (nested comment-sicko spawn refused at depth limit); zero comments added by the diff. Evidence: `docs/sprint-evidence/sprint-20/fix1.txt`. Contracts, interrogate, swarm, and real-surface boxes remain unticked; status stays in-progress and unverified for the coordinator gate.

### 2026-12-11 — Coordinator gate verdict

Gate ran interrogate (2 adversaries), swarm lanes (gates, journeys, failures with preview/payout probes failing as designed), with arena not triggered (fixes prescribed by repros). Seven verified defects (preview withholding validation, GB unknown-source branch, About derivation, payout-versus-events honesty with check-data cross-check, ex-date wording completion, compare partial-load isolation, doctor weekday rule) were fixed in round 1 and rerun clean by the coordinator: tax repros render unknown wording for invalid rates, distribution mismatch fails check-data named, lint clean, npm test 123, e2e 94 passed. Full record: `docs/sprint-evidence/sprint-20/interrogate.md`. Report: `docs/sprint-evidence/sprint-20/report.md`. Status set to verified by the coordinator.
