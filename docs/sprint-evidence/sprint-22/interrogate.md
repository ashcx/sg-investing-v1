# Sprint 22 gate — interrogate record

Intent: Sprint 22 (Todo/sprint-22-docs-runbooks.md) rewrites the README from proven commands and adds deployment/data-update runbooks plus a methodology note, so a new operator can run, test, build, deploy, and refresh the redesign from docs alone. Documentation and checker only; no product code.

Base: `redesign/sprint-21` @ `85ff6d78` (Sprint 21 verified plus expansion). Head at gate: `dfe4bee4`.

Reviewers, none of whom wrote the sprint:

- Interrogate A: general-purpose adversary, model `openrouter/meta/muse-ember-1.1:free`. Verdict: BLOCK with two material findings plus checker holes.
- Interrogate B: general-purpose adversary, model `openrouter/meta/muse-ember-1.1:free` (replacement seat; qwen hit credit limits twice, disclosed). Verdict: FAIL on runbook operability.
- Swarm lanes (gates, live journeys, failure modes): general-purpose, model `openrouter/meta/muse-ember-1.1:free`.
- Arena: not triggered at this gate. Every defect had a prescribed fix shape from its repro; no contested design fork surfaced.

Coverage: README quickstart executed in scratch clones, stale-local-branch build reproduction, workflow-versus-runbook step audit, rollback command simulation, cap arithmetic recount against Sprint 16 evidence, checker mutation corpus (flags, subcommands, legacy variants, link forms), diff-scope audit.

## Verified findings and fixes

- G1 Stale local `data` branch silently built the old snapshot: documented `git fetch origin data` plus `worktree add data` used the stale local ref when present (1158 securities including excluded DU4/STG, gate still green). Fixed: detached `origin/data` worktree form in README and data-updates. Coordinator rerun: scratch clone with deliberately stale local `data` builds 1156 securities, DU4 absent.
- G2 Universe methodology contradicted config and published data: IWM Russell 2000 ETF is published, EUR-currency SG listing 8U7U.SI is published, and=config carries one `.SW` candidate excluded at publish. Fixed: README and architecture now distinguish constituents versus ETF, currency versus listing country, and candidate versus published set.
- G3 Checker holes: wrong CLI flags and bogus subcommands passed (inventory only); legacy scan covered three docs with four exact substrings and exempted any line containing "legacy"; reference-style and HTML anchors were never resolved. Fixed: AST-derived subcommand/flag validation, expanded case-insensitive legacy patterns across all four docs with historical-marker-only exemptions, reference and HTML anchor resolution. Coordinator rerun: pristine PASS; wrong-flag, R2, architecture packs-path, and reference-anchor mutations each FAIL named.
- G4 Enable procedure used display names that gh cannot resolve for never-registered workflows, and presented enable as the publication gate while `deploy.yml` auto-publishes on every landing merge once landed. Fixed: list-first, enable by filename, skip active, interim-publish warning with explicit sequencing.
- G5 Code rollback as written could not be pushed (reset non-fast-forward, merge revert without `-m`), and data-rollback local confirmation checked a stale built site. Fixed: revert-via-PR exact commands (`-m 1` for merges), build-site before check-data in rollback confirmation.
- G6 Exclusion-cap procedure had no baseline measurement step and undefined rounding; Sprint 16 precedent misstated (3 healed, 2 excluded, not 5 reconciled); bootstrap failure deleting a published symbol was unwarned. Fixed: pre-update baseline step, floor formula with defined inputs, corrected precedent, bootstrap-removal warning with cap accounting.
- G7 Local publish block committed unconditionally (clean-tree exit 1) with no fetch/tip comparison. Fixed: fetch and tip compare plus no-change skip mirroring the workflow.
- G8 Permissions prerequisites absent from both runbooks (ephemeral `GITHUB_TOKEN` contents:write, unprotected `data` branch requirement, Pages permissions, authenticated local origin). Fixed: prerequisites sections in both runbooks.
- G9 "Weekly" update workflow wording contradicted the Mon–Fri cron. Fixed everywhere to weekday wording.

## Dropped findings

None dropped as unproven. The failure lane's checker-gap verdicts (legacy variants, wrong flags) and both interrogators' findings converged on G3; the gates lane's PASS on the pristine tree is retained as the before-state evidence. The root `TODO.md` one-line status change outside the enumerated docs set was verified as tracking-only, not scope leak.

## Fixes and reruns

Fix commits: `ff6b75ce` checker, `0394341d` README, `ac7223ba` architecture, `42cbb6d9` deployment, `003b05e3` data-updates, `dfe4bee4` evidence. Coordinator reran: mutation corpus (wrong flag, R2 instruction, architecture packs path, reference anchor all FAIL named; pristine PASS), stale-branch scratch build via documented detached form (1156 securities, DU4 absent). Owner full gates at the fix head also green (lint, npm test 123, pytest 99, ruff clean, e2e 165, fixture and real check-data 0 failures). Deslop/no-comments ran as a labelled author audit (nested spawn refused at depth limit), disclosed in `deslop.txt`; Tier S independent review is satisfied by the two gate adversaries above plus coordinator reruns.

## Verdict

PASS. Docs now execute as written from a clean state, the checker proves it against mutations, and no legacy instruction survives unlabelled. Sprint 22 status: verified.
