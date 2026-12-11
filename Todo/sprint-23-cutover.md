---
sprint: 23
name: cutover
status: not-started
tier: L
detail: outline
depends_on: [15, 16, 17, 18, 19, 20, 21, 22]
pr: ""
---

# Sprint 23 — Cutover: redesign lands on main and serves production

## Goal

The redesign stack lands on `main` bottom-up through user-merged PRs, GitHub Pages serves the redesign from `main` plus `data`, existing users migrate their ledgers forward, and a retained rollback path exists until Sprint 24 closes.

## Entry criteria

- [ ] Expanded at entry from all predecessor exits checked on their real artifacts, with the production doctor and journey baselines recorded against the legacy site.
- [ ] User handoff gate: the user has merged the stack PRs and confirmed production serves the redesign. The agent stops at verified PRs until then and records PR URLs in the Log.

## Depends on

Sprints 15–22 provide the integrated app, fresh data branch, portfolio migration, interaction and discovery completion, accessibility evidence, and runbooks.

## Tasks

- [ ] **S23-T1 — Land the stack bottom-up (user action; agent stops after opening PRs and records URLs)** (route: feature)
- [ ] **S23-T2 — Retire legacy pack/R2/adapter publishing from `main`** (route: refactoring)
- [ ] **S23-T3 — First-visit legacy ledger migration prompt in production** (route: feature)
- [ ] **S23-T4 — Rollback tag and restore drill documented and rehearsed** (route: feature)
- [ ] **S23-T5 — Production verify-skill doctor and core journeys against the live URL** (route: feature)
- [ ] **S23-T6 — Re-enable Update data and Deploy workflows on the default branch (user-approved repo setting)** (route: feature)

## Exit criteria

- [ ] Defined at expansion. Must include production verify evidence, interrogate, swarm live lanes, observed CI, the landed PR records, and a `/bro` Log paragraph.

## Out of scope

Deleting the rollback path (Sprint 24 decides after release evidence). Legacy data nomination beyond the migration window.

## References

Landing order and permissions: `Todo/orchestration-plan.md`. Legacy deployment: archived `docs/deployment.md` on `main`.

## Log

### 2026-12-11 — Planning

Outline sprint. Expand at entry.
