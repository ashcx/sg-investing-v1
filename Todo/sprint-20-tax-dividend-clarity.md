---
sprint: 20
name: tax-dividend-clarity
status: not-started
tier: M
detail: outline
depends_on: [15, 16]
pr: ""
---

# Sprint 20 — Tax and dividend clarity within the simple model

## Goal

The simple tax model is honest on screen: per-security withholding is visible, dividend timing is described as modelled, and inferred accumulating status is labelled as inferred. No presets or toggles are added.

## Entry criteria

- [ ] Expanded at entry from Sprint 15 and 16 exits, with provider dividend fields re-probed for pay-date and source-country availability.

## Depends on

Sprint 15 (engine and result surface) and Sprint 16 (real dataset fields as published).

## Tasks

- [ ] **S20-T1 — Surface per-security withholding rate and basis in results and About** (route: feature)
- [ ] **S20-T2 — Label ex-date dividend crediting and inferred accumulating status** (route: feature)
- [ ] **S20-T3 — Irish UCITS withholding explanation only if source-country data exists, otherwise state unknown** (route: feature)
- [ ] **S20-T4 — Verify-skill tax/dividend journeys for US, SG/GB, and accumulating securities** (route: feature)

## Exit criteria

- [ ] Defined at expansion. Must include verify-skill evidence, interrogate, observed CI, an opened PR, and a `/bro` Log paragraph.

## Out of scope

Scenario presets and independent dividend/withholding toggles (user decision: keep redesign simple). Treaty or effective-date tax logic. Pay-date fetching if the provider cannot supply it.

## References

User decision record: `Todo/attention.md`. Current model: `docs/architecture.md` §1.4 and §2.

## Log

### 2026-12-11 — Planning

Outline sprint. Expand at entry.
