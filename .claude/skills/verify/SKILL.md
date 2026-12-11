---
name: verify
description: Verify the integrated SG / Invest redesign end to end in a real browser against the fixture dataset. Use whenever you change frontend/, the browser engine, or serving, and need proof the shipped behaviour still works. Launches the repo static server on the fixture dataset, runs the doctor, drives the What-if journey the way a user would, and captures evidence that survives cleanup.
---

# Verify SG / Invest (integrated redesign)

The integrated app is a static site. It loads `data/universe.json`,
`data/status.json`, and per-symbol price, event, and FX CSV files, and computes
in the page with the engine in `frontend/engine/`. Verification means serving
`frontend/` locally over the fixture dataset in `tests/fixtures/dataset/`,
driving the real forms, and asserting the rendered numbers against the engine
golden for the same inputs. The journey recipe is
[`features/what-if.md`](features/what-if.md). Read it before driving.
Discovery journeys live in [`features/explore.md`](features/explore.md).
Tax and dividend label journeys live in [`features/tax.md`](features/tax.md).
Accessibility and mobile journeys (phone width, keyboard only, dense
states, chart data table) live in [`features/accessibility.md`](features/accessibility.md).

## Launch

```bash
npm ci            # once, if node_modules is missing
./.claude/skills/verify/launch.sh 4173
```

The helper serves `frontend/` under base `/sg-investing-v1/` with the fixture
dataset mounted at `data/`, records its PID in `.audit/verify/server.pid`, and
waits for the doctor to pass. The URL is
`http://127.0.0.1:4173/sg-investing-v1/`. Ready means the doctor passes, not
merely that a process answers.

## Doctor

```bash
./.claude/skills/verify/doctor.sh http://127.0.0.1:4173/sg-investing-v1/
```

It is read-only. It checks the page title, `data/status.json`
(`last_price_date` and the published security count), and
`data/universe.json` (the security count must agree with status). The fixture
dataset publishes 10 securities, so fixture and real data are decidable from
the doctor output alone. A freshness warning (prices well behind today) does
not fail the doctor. It means the proof describes the past, and the proof says
so.

Never drive an instance this run did not start. If
`.audit/verify/server.pid` does not hold a live PID that the doctor accepts,
start your own instance instead of sharing someone else's.

## Drive

Drive with the browser tools from a fresh tab per journey. If the browser tool
names resolve to Unknown tool in your session, the harness cannot drive this
app. Stop, run cleanup, and report `BLOCKED-HARNESS` with the quoted error. A
coordinator may then accept the npm e2e spec as interim evidence, recorded as
interim. Do not silently substitute another driver and call it the browser
journey.

1. Open `http://127.0.0.1:4173/sg-investing-v1/#what-if` and wait for the
   freshness line (`Prices up to ...`) and the search combobox.
2. Act on accessible names from the latest snapshot. Refs expire when the
   document changes, so re-snapshot after navigation.
3. Views are hash routes in one document: `#what-if`, `#compare`,
   `#portfolio`, `#about`. Navigate by setting `location.hash`.
4. The redesign recalculates live as inputs change. There is no Calculate
   button. Wait for the headline text, never a fixed sleep.
5. Follow the exact steps and golden in `features/what-if.md`.

## Evidence

Save proof under `docs/sprint-evidence/sprint-<id>/` for sprint work, or
`.audit/verify-evidence/<feature>-<yyyymmdd-hhmm>/` otherwise. Per journey
capture the result region text (it must contain `would be worth` for What-if),
the doctor output, and any console errors. Any console error is a finding, not
noise, except `Failed to load resource` on a journey that deliberately aborts
a request to prove the Retry path. Report the feature ID, entry point, inputs,
and the engine golden used. Never edit a golden to make a run pass.

## Cleanup

```bash
kill "$(cat .audit/verify/server.pid)"
```

Kill only the PID the launcher recorded, never by process name. Close the
browser tab. Remove scratch state (`rm -rf .audit/verify`). Never remove
evidence directories. After cleanup, confirm the evidence files still exist.

## Helpers

- `./.claude/skills/verify/launch.sh [port]`: start the fixture-served app
  (default port 4173), record the PID, wait for the doctor, print the URL.
- `./.claude/skills/verify/doctor.sh [base-url]`: read-only health report.
  Exit 0 means the instance is worth driving.

## Scope note

This port covers the integrated redesign on the fixture dataset. The legacy
skill on branch `skill/verify` (PR #13) was written for the deployed `main`
packs, worker, and `#simulator` views. Do not use its pack, catalog, or golden
values here. Later sprints add feature files beside `what-if.md` as their
journeys land.
