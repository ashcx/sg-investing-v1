---
sprint: 21
name: accessibility-mobile
status: not-started
tier: M
detail: outline
depends_on: [17, 18, 19, 20]
pr: ""
---

# Sprint 21 — Accessibility and mobile evidence at all widths

## Goal

Every view is usable and legible at 320, 390, 768, 1280, and 1440 widths and at 200% zoom, with keyboard operation, accessible names, contrast, and a chart data-table alternative evidenced by the committed axe, keyboard, and layout suites.

## Entry criteria

- [ ] Expanded at entry from Sprint 17, 18, and 19 exits, with the Sprint 15 e2e baseline re-run on the integrated head.

## Depends on

Sprints 17, 18, 19, and 20 provide the final surfaces. Sprint 15 provides the e2e harness.

## Tasks

- [ ] **S21-T1 — Full-width layout pass including 200% zoom** (route: feature)
- [ ] **S21-T2 — Chart data-table alternative for What-if** (route: feature)
- [ ] **S21-T3 — Names, focus order, contrast, and reduced-motion fixes** (route: bug-fix)
- [ ] **S21-T4 — Accessibility evidence pack via verify skill and e2e suites** (route: feature)

## Exit criteria

- [ ] Defined at expansion. Must include verify-skill and e2e evidence, interrogate, observed CI, an opened PR, and a `/bro` Log paragraph. Screen-reader and physical-device results are recorded as agent evidence only, never as human acceptance.

## Out of scope

Physical-device testing by agents. WCAG certification claims. Sprint 24 human usability sessions.

## References

Legacy bar: archived `Todo/sprint-14-release-and-usability.md` US02 and `docs/ux-audit-2026-10-13/README.md` findings F05, F06, F10, F11.

## Log

### 2026-12-11 — Planning

Outline sprint. Expand at entry.
