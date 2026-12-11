---
sprint: 24
name: release-usability
status: not-started
tier: M
detail: outline
depends_on: [23]
pr: ""
---

# Sprint 24 — Release hardening and recorded usability evidence

## Goal

The production release is proven by the full check matrix and by human evidence gathered properly: five unfamiliar-participant usability sessions run by the user, with targets recorded whether met or missed. Agent verification is reported as agent verification.

## Entry criteria

- [ ] Expanded at entry from the Sprint 23 exit, with production baselines recorded from the live site.
- [ ] User-run usability sessions are scheduled and completed by the user before T3/T4 record outcomes. The agent records session notes verbatim and never substitutes agent evidence.

## Depends on

Sprint 23 provides the production redesign and rollback state.

## Tasks

- [ ] **S24-T1 — Full check matrix on the production head** (route: feature)
- [ ] **S24-T2 — Browser matrix evidence within agent tooling limits** (route: feature)
- [ ] **S24-T3 — Five-participant usability sessions run and recorded by the user** (route: investigation)
- [ ] **S24-T4 — Release notes, known limitations, and product-owner acceptance record** (route: feature)

## Exit criteria

- [ ] Defined at expansion. Must include production verify evidence, interrogate, observed CI, the release PR or record, and a `/bro` Log paragraph. Human acceptance and usability results are recorded verbatim, including misses.

## Out of scope

Agent-substituted usability claims. Post-release roadmap items deferred in `Todo/attention.md` (TWR, benchmark overlay, broker-formats, service worker).

## References

Legacy bar: archived `Todo/sprint-14-release-and-usability.md` US03 targets (at least 4 of 5 unaided completions, median time-to-first-result under one minute).

## Log

### 2026-12-11 — Planning

Outline sprint. Expand at entry.
