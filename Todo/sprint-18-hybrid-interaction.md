---
sprint: 18
name: hybrid-interaction
status: not-started
tier: L
detail: outline
depends_on: [15, 17]
pr: ""
---

# Sprint 18 — Hybrid interaction: previous-state protection and exact dates

## Goal

Auto-recalculation stays, but a failed or pending edit never masquerades as a current result, and date entry supports exact days alongside month pickers. Monthly-only recurrence, max-four compare, and SGD-only output remain as decided.

## Entry criteria

- [ ] Expanded at entry from Sprint 15 and 17 exits, with the live-slot scheduling behaviour re-probed on the integrated app.

## Depends on

Sprint 15 (integrated app and routes) and Sprint 17 (portfolio entry states).

## Tasks

- [ ] **S18-T1 — Previous-result protection for pending and error states** (route: feature)
- [ ] **S18-T2 — Exact-date entry synced with month pickers in What-if and Compare** (route: feature)
- [ ] **S18-T3 — Document the retained simplifications in About** (monthly-only, max-four, SGD-only) (route: feature)
- [ ] **S18-T4 — Verify-skill pending/error retention journeys** (route: feature)

## Exit criteria

- [ ] Defined at expansion. Must include verify-skill evidence per journey, interrogate, swarm live lanes, observed CI, an opened PR, and a `/bro` Log paragraph.

## Out of scope

Explicit Calculate/Update mode (rejected in favour of the hybrid). Quarter/year recurrence UI. Native-currency result view.

## References

User decision record: `Todo/attention.md`. Legacy explicit-contract decision: archived `Todo/sprint-9-user-experience-redesign.md`.

## Log

### 2026-12-11 — Planning

Outline sprint. Expand at entry.
