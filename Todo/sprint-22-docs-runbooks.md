---
sprint: 22
name: docs-runbooks
status: not-started
tier: S
detail: outline
depends_on: [16, 17, 20, 21]
pr: ""
---

# Sprint 22 — README, deployment, and data-update runbooks

## Goal

A new operator can run, test, build, deploy, and refresh the redesign from the README alone, and every user-facing limitation (explicit-fees-only costs, simple tax model, curated universe, warm-cache offline) is documented where users and maintainers will find it.

## Entry criteria

- [ ] Expanded at entry from the Sprint 16 exit, with the proven workflow commands copied from evidence, not re-derived.

## Depends on

Sprints 16, 17, 20, and 21 provide the proven commands and final surfaces to document.

## Tasks

- [ ] **S22-T1 — Real README: run, test, build, deploy, update** (route: feature)
- [ ] **S22-T2 — Deployment and data-update runbooks** (route: feature)
- [ ] **S22-T3 — Methodology and limitations note (costs, tax, universe, offline)** (route: feature)
- [ ] **S22-T4 — Documentation links and code references verified by lint and grep pass** (route: feature)

## Exit criteria

- [ ] Defined at expansion. Must include an independent diff review, observed CI, an opened PR, and a `/bro` Log paragraph.

## Out of scope

New architecture decisions (recorded in `docs/architecture.md` by the producing sprint). Legacy document migration beyond runbook successors.

## References

Stale stub: redesign `README.md` ("mid-redesign"). Legacy successors: archived `docs/deployment.md` and `docs/data-updates.md` on `main`.

## Log

### 2026-12-11 — Planning

Outline sprint. Expand at entry.
