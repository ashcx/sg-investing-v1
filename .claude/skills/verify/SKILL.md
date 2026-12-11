---
name: verify
description: Verify SG / Invest end to end in a real browser against the frontend on main. Use whenever you change frontend/, the browser engine, data packs, seed data, or any calculation and need proof the shipped behavior still works; when reproducing a bug report through the real UI; or before opening a PR that touches user-visible behavior. Launches the repo's own static-server recipe, runs a read-only doctor check, drives the mapped journeys the way a user would, and captures evidence that survives cleanup.
---

# Verify SG / Invest

SG / Invest is a static site. There is no server in production: the page loads
published data packs and computes in a Web Worker. Verification therefore means
serving `frontend/` locally over the real packs, driving the real forms with
real input, and asserting the rendered numbers. The maintained journey recipes
live in [`features/`](features/README.md) beside this file. Read the index first, then the
feature file for the journey you are proving.

## Launch

Prerequisite: built data packs. The page shell and catalog load without them,
but every calculation fails, because local compute reads Tier-1 packs only and
the Tier-2 R2 origin rejects `http://127.0.0.1` by CORS (probed 2026-12-07;
the bucket allows the deployed Pages origin only). If
`frontend/data/packs/manifest.json` is missing, build it once:

```bash
python3 -m venv .venv
.venv/bin/pip install -e ".[dev,market-data]"
PYTHONPATH=src .venv/bin/python scripts/build_data_packs.py
```

That writes about 1.8 GB of gitignored packs under `frontend/data/packs/` and
takes minutes. It is the repo's documented path, not scaffolding.

Start the app with the helper (records its PID for cleanup):

```bash
./.claude/skills/verify/launch.sh 8000
```

Ready means the doctor passes, not merely that a process answers. The URL is
`http://127.0.0.1:8000/`. Teardown is under Cleanup.

## Doctor

Run this first whenever anything looks off, and before driving anything:

```bash
./.claude/skills/verify/doctor.sh http://127.0.0.1:8000
```

It is read-only. It checks the page title, the catalog size, the pack manifest
(snapshot id, build time, security count), the worker script, and the data
freshness date, printing one line per check. Exit code 0 means the instance is
worth driving. A freshness warning (snapshot date well behind today) does not
fail the doctor; it means results describe the past and you say so in the proof.

Never drive an instance this run did not start. If `.audit/verify/server.pid`
does not hold a live PID that the doctor accepts, start your own instance on a
free port instead of sharing someone else's.

## Drive

Drive with the Code Mode browser tools (`tools.browser.tabs.open`, `tabs.list`,
`tabs.close`, `snapshot`, `fill`, `click`, `press`, `wait`, `evaluate`,
`screenshot`, `console`) from a fresh tab per journey. If those names resolve to Unknown tool in your session,
the harness cannot drive this app: stop, run cleanup, and report the gap. Do
not silently substitute another driver.

1. Open `http://127.0.0.1:8000/` and wait for the `Security` combobox to be
   visible (wait on selector `#security-select`). Do not wait on the header
   `Data through` text: at narrow viewports the chip is hidden (present in the
   DOM, absent from `innerText`), so a visible-text wait times out. Read
   `#data-date` with `evaluate` when you need the date.
2. Snapshot with `interactive: true`. Act only on refs from the latest
   snapshot, named by accessible name. Refs expire when the document changes,
   so re-snapshot after any navigation.
3. Navigate between views by setting `location.hash` (`#simulator`, `#compare`,
   `#portfolio`, `#methods`), waiting, and re-snapshotting. The hash views
   share one document; a full reload is only needed to prove persistence.
4. Pick a security by filling the `Security` combobox with the ticker text,
   pressing `ArrowDown`, then `Enter`. Filling alone does not commit a
   selection. The committed state shows `TICKER — Name` in the combobox and the
   exchange/currency hint under it.
5. Fill amounts and ISO dates (`YYYY-MM-DD`) into their fields. The amount
   field arrives prefilled and `fill` appends rather than replacing. Clear it
   by pressing `End`, then `Backspace` at least 12 times (extra presses on an
   empty field are no-ops; select-all did not clear reliably in probing), then
   fill and read the value back with `evaluate`. If the read-back is still
   wrong, set the value with `evaluate`, dispatch `input`/`change`, and label
   the proof artifact evaluate-driven for this field. A wrong amount still
   calculates, so this read-back is the only guard. Then click the submit
   button: it reads `Calculate` on the first run in a tab and `Update results`
   after a result exists. Wait for a condition (`Current result`, `Previous
   result`, or error text), never a fixed sleep. Read the outcome from
   `#results-panel`, `#form-error`, or the view's result region.
6. If the feature file includes a currency-toggle step, do it and re-snapshot
   before calling that journey proved. Journeys without one do not inherit
   this step.

Prefer `fill`, `click`, `press`, `select`, and `check` on snapshot refs. Use
`evaluate` to read state. If a control has no accessible name and cannot be
reached by ref (the portfolio ledger inputs are the known case), setting its
value and dispatching `input`/`change` is an accepted fallback, but name the
artifact to say the step went through evaluate. Internal setters that bypass
the form handlers are not a user path and prove nothing.

The repo also ships Playwright specs under `tests/browser/` for synthetic
review. They are not a substitute for driving the real packs.

## Evidence

Write proof under `.audit/verify-evidence/<feature>-<yyyymmdd-hhmm>/` in the
repo root. Per journey, capture:

- `snapshot.txt`: the interactive snapshot after the action.
- `result.txt`: the results region's `innerText`, read with `evaluate`.
- `screenshot.png`: a full-page PNG capture (ask for PNG explicitly; the
  default may be a viewport JPEG) so the app header identity and the result
  are both visible. Copy the tool's server-local capture into the evidence
  directory.
- `console.txt`: console errors for the tab. Any error is a finding, not noise
  to ignore; the one known-benign load failure is `favicon.ico` 404.
- Downloads the journey triggers (result JSON, series CSV, ledger export):
  retrieve them with `files.list`/`files.get` and parse them. A download button
  that produces an empty or wrong file fails the journey.

Proof standards. Exercise the real user path. Capture the action and the
resulting state, not only the final screen: snapshot the filled form where
practical, then the result. Verify side effects alongside what is visible
(downloaded file contents, ledger rows after reload). Record the feature ID
and entry point used. Report an unreachable path with the attempted step and
the unmet precondition; never report a skipped entry point as verified through
a different path.

## Cleanup

```bash
kill "$(cat .audit/verify/server.pid)"
```

Kill only the PID the launcher recorded, never by process name. Close the
browser tab. Remove scratch state (`rm -rf .audit/verify`: pidfile, server
log, and any setup logs from the launch). Never remove
`.audit/verify-evidence/`; proof artifacts outlive the run. After cleanup,
list the evidence directory and confirm the files still exist. A proof that
cleanup ate is a failed run.

## Helpers

- `./.claude/skills/verify/launch.sh [port]`: starts the static server over
  `frontend/` on 127.0.0.1 (default port 8000), records the PID, waits for the
  doctor to pass, prints the URL. Exits non-zero with the build instruction if
  packs are missing.
- `./.claude/skills/verify/doctor.sh [base-url]`: read-only health report;
  exit 0 when the instance is worth driving.

## Scope note

This skill verifies the frontend on `main` (the deployed Sprint-12 app). The
redesign lanes (`redesign/02-scaffold` … `redesign/06-ops`) are in flight and
their committed UI does not yet run (probed 2026-12-07: `app/calc.js` imports
`runLedger`, which the committed engine does not export). When they land,
refresh this skill and its feature map with `/maintain-verification-skill`
instead of editing goldens blind.
