---
sprint: 19
name: discovery-coverage
status: not-started
tier: L
detail: outline
depends_on: [15, 16]
pr: ""
---

# Sprint 19 — Discovery: ISIN search and per-security coverage preview

## Goal

Within the curated universe, a user can find a security by symbol, name, or ISIN where the provider supplies one, and can see its coverage, status, withholding, and distribution before selecting it.

## Entry criteria

- [ ] Expanded at entry from the Sprint 15 exit, with provider ISIN availability probed on the curated universe.

## Depends on

Sprint 15 provides the integrated app, serving layout, and search surface. Sprint 16 freezes the published dataset schema this sprint extends with ISIN.

## Tasks

- [ ] **S19-T1 — ISIN through pipeline, schema, oracle, and search** (route: feature)
- [ ] **S19-T2 — Search states: popular picks, no-match reset, keyboard selection** (route: feature)
- [ ] **S19-T3 — Per-security coverage preview before selection** (route: feature)
- [ ] **S19-T4 — Verify-skill explore journey on the integrated app** (route: feature)

## Exit criteria

- [ ] Defined at expansion. Must include verify-skill evidence, interrogate, swarm live lanes, observed CI, an opened PR, and a `/bro` Log paragraph.

## Out of scope

Universe breadth restoration (user decision: curated universe). Facet filters beyond the curated set unless expansion proves them cheap.

## References

Legacy discovery contract: archived `Todo/sprint-10-workspace-and-discovery.md`. Current schema gap: no ISIN field in `docs/architecture.md` §1.4.

## Log

### 2026-12-11 — Planning

Outline sprint. Expand at entry.
