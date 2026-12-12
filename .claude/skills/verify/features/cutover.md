# Cutover (production)

Prove the landed redesign on the live URL after the user merges the
stack. This journey starts only after landing. Before landing, the same
commands run against the legacy site record the baseline: the doctor
fails there because the legacy layout has no `data/status.json` yet.

## Doctor against the live URL

```bash
./.claude/skills/verify/doctor.sh https://ashcx.github.io/sg-investing-v1/
```

Exit 0 means the page title, `data/status.json` (`last_price_date`,
published count, `generated_at`), and `data/universe.json` (count
agreeing with status) are healthy on the redesign layout. Freshness is
within five weekdays of the run date. Record the full output.

## Core journeys on the live URL

Drive each journey in a fresh tab at the live URL and save captures
named by journey and date.

1. **What-if once and monthly.** Follow `features/what-if.md`. The
   headline matches the engine golden for the same inputs on real data.
2. **Compare.** Follow `features/compare.md`. Headlines match the
   engine goldens on real data.
3. **Portfolio migration prompt.** Open `#portfolio` in a browser
   profile that still holds a legacy `sg-invest-cache` ledger. The
   first-visit offer appears once. Importing lands the resolvable rows
   in `sg-invest.portfolio.v1` with the same totals as entering them
   directly, reports unknown rows as skips, and leaves the legacy store
   unchanged. Declining is remembered across a reload. With no legacy
   ledger, no offer appears.

## Workflow registration (Sprint 23 task 6)

```bash
gh workflow list --all --json name,path,state
gh workflow enable deploy.yml
gh workflow enable update-data.yml
gh workflow run "Update data" --ref main
```

Enable by file name and skip a workflow whose state is already active.
A missing file on `main` is the only reason a workflow stays unlisted.
One manual Update data run completes with a data commit or a recorded
no-change outcome, and the weekday cron in `update-data.yml` is active.

## Interim evidence when no browser harness exists

If the browser tools do not resolve in the session, record
`BLOCKED-HARNESS` with the quoted error and use the npm e2e specs as
interim evidence, labelled interim.
