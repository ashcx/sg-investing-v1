# SG / Invest — completion roadmap

Status mirrors each sprint file's frontmatter. The sprint file wins on conflict.

This roadmap supersedes the legacy Sprint 0–14 tracker on 2026-12-11. The legacy files are preserved under `Todo/archive/legacy-2026/` and in git history. The completion target is the December redesign as successor product, with deployed `main` kept as fallback until the Sprint 23 cutover gates pass. Execution rules, contracts, and permissions live in `Todo/orchestration-plan.md`. Decisions, defaults, and blockers live in `Todo/attention.md`.

Every sprint is verified through the project `verify` skill on the real surface. Contested design or implementation forks run through `arena` before code. Each completed sprint records a plain-language `/bro` explanation in its Log. Agent verification is never described as human acceptance.

| Sprint | Outcome | Status | PR |
| --- | --- | --- | --- |
| 15 | Integrated redesign candidate boots and passes fixture gates | verified | https://github.com/ashcx/sg-investing-v1/pull/17 |
| 16 | Real dataset refreshed, checked, and published to the data branch | verified | https://github.com/ashcx/sg-investing-v1/pull/18 |
| 17 | Portfolio core-plus-safety: cash-flow types, import preview, migration | verified | https://github.com/ashcx/sg-investing-v1/pull/19 |
| 18 | Hybrid interaction: previous-state protection and exact dates | verified | https://github.com/ashcx/sg-investing-v1/pull/20 |
| 19 | Discovery: ISIN search and per-security coverage preview | verified | https://github.com/ashcx/sg-investing-v1/pull/21 |
| 20 | Tax and dividend clarity within the simple model | verified | https://github.com/ashcx/sg-investing-v1/pull/22 |
| 21 | Accessibility and mobile evidence at all widths | verified | https://github.com/ashcx/sg-investing-v1/pull/23 |
| 22 | README, deployment, and data-update runbooks | verified | https://github.com/ashcx/sg-investing-v1/pull/24 |
| 23 | Cutover: redesign lands on main and serves production | verified | https://github.com/ashcx/sg-investing-v1/pull/27 |
| 24 | Release hardening and recorded usability evidence | blocked | https://github.com/ashcx/sg-investing-v1/pull/29 |
| 25 | Answer-first visual and content hierarchy | verified | https://github.com/ashcx/sg-investing-v1/pull/32 |
| 26 | Interaction and accessibility correctness | verified | https://github.com/ashcx/sg-investing-v1/pull/33 |
| 27 | Flow polish and program closeout | verified | https://github.com/ashcx/sg-investing-v1/pull/34 |
