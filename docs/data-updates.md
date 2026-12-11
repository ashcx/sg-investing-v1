# Data updates runbook

This runbook covers routine refresh of the canonical dataset and the
procedure that publishes it. The dataset lives on the `data` branch in
canonical root layout. The website serves a concatenated layout built
from it. Architecture sections 1.2 and 1.3 define both layouts.
[`docs/architecture.md`](architecture.md) section 3 defines the update
rules. This file defines the operator steps.

## Layouts you will touch

Canonical layout, at the root of the `data` branch:

```
universe.json
status.json
fx/<CCY>/<YYYY>.csv
prices/<SYMBOL>/<YYYY>.csv
events/<SYMBOL>.csv
```

Serving layout, under `site/data/` after a build:

```
data/universe.json
data/status.json
data/fx/<CCY>.csv
data/prices/<SYMBOL>.csv
data/events/<SYMBOL>.csv
```

Run `check-data` against the serving layout only. The canonical tree
stores one file per year, so a direct check against it reports missing
files. Sprint 16 recorded that wrong-surface failure at baseline. Build
first, then check `site/data`.

## Weekday update (scheduled)

`.github/workflows/update-data.yml` runs on a schedule at 22:30 UTC,
Monday to Friday, after the US close. It also accepts manual dispatch.
The schedule is inactive until cutover registers the workflow on
`main`. See the cutover procedure in
[`docs/deployment.md`](deployment.md). Until then, use the local
procedure in this file.

The workflow steps are:

1. Check out `main`, then check out the `data` branch into `data/`.
2. Set up Python 3.12 and Node 22. Install with
   `python -m pip install -e .` and `npm ci`.
3. Fetch the last 30 days per symbol and append settled rows.

   ```bash
   python -m sg_investing update --data data
   ```

4. Build the serving layout and gate on it.

   ```bash
   python -m sg_investing build-site --data data --out site
   npm run check-data -- site/data
   ```

5. Commit the delta inside the `data` checkout. The workflow stages
   everything, exits with `changed=false` when nothing changed, and
   otherwise commits as `data: update through <last_price_date>` and
   pushes `HEAD:data`. The check in step 4 runs before this commit. A
   failed gate means no commit.
6. Call the deploy workflow when data changed. The deploy job needs the
   update job and runs only when `changed` is `true`.

A normal day changes a few kilobytes per security. Prices and FX append
rows. An events file rewrites only when the provider restates history
and the pipeline takes its full-refetch path for that symbol. Record any
such rewrite in the run evidence. Do not smooth it over.

## Manual update locally

Use this procedure before cutover, and whenever you need to inspect a
refresh by hand. It needs network access to the market data provider.
The normal test suite never uses the network.

Prerequisites: the install steps in `README.md`, plus a checkout of the
`data` branch. Create a worktree beside this repository, or copy the
dataset to scratch when you want to rehearse without touching the branch.

```bash
git fetch origin data
git worktree add ../sg-invest-data data
```

Run the update against the data checkout. In a rehearsal, point
`--data` at the scratch copy instead of the worktree.

```bash
.venv/bin/python -m sg_investing update --data ../sg-invest-data
```

The update fetches the recent window for every universe symbol, plus
every FX pair. It extends each stored check by chaining the provider
return over the window. A failed fetch for a published symbol keeps its
stored data. A symbol that stays silent goes stale and leaves the
published set with a reason in `status.json`. Symbols that are not
published get a full fetch on every run, so an exclusion can heal.
Architecture section 3 gives the full rule set.

Build and gate the result. The gate must exit 0 before you publish.

```bash
.venv/bin/python -m sg_investing build-site --data ../sg-invest-data --out site
npm run check-data -- site/data
```

Read `status.json` in the data checkout. Confirm `last_price_date` is
within five weekdays of the run date. Confirm the published count and
the exclusion list match what the gate reported. Serve the built site
and run the doctor if you want the same freshness signal the verify
skill reports.

## Publish the data branch

Publish only after the gate passes on a build from the exact data you
will commit. Routine publish from a data worktree:

```bash
git -C ../sg-invest-data status --short
git -C ../sg-invest-data add -A
git -C ../sg-invest-data commit -m "data: update through <last_price_date>"
git -C ../sg-invest-data push origin HEAD:data
git ls-remote origin data
```

Replace `<last_price_date>` with the value in `status.json`. The
workflow uses the same message form. Confirm the remote ref matches the
commit you pushed.

First publish of a new `data` branch uses an orphan branch in a publish
clone. Sprint 16 proved that form: commit the checked canonical tree,
push it as `data`, then compare the remote `status.json` with the
checked scratch summary. The branch exists now. Routine runs use the
commit and push form above.

## Exclusion-cap procedure

A gate run can still fail after a clean update. The check compares each
published security against the provider total return at a 0.5% tolerance.
Architecture section 4 defines every gate. When failures remain, work
the procedure in order. Do not publish by excluding first and asking
later.

1. Build and record the failures.

   ```bash
   .venv/bin/python -m sg_investing build-site --data ../sg-invest-data --out site
   npm run check-data -- site/data
   ```

   Save the full output. Each failure line names one symbol and one
   reason.

2. Reconcile in the pipeline when the cause is mechanical. Probe the
   provider for the failing symbols. Common case: the provider adjusted
   series starts years after the first close, so no check window covers
   the published window. A covered-window check is a pipeline fix, not
   an exclusion. Sprint 16 reconciled five such symbols this way. When
   a refetch is the fix, fetch the named symbols in full.

   ```bash
   .venv/bin/python -m sg_investing bootstrap --data ../sg-invest-data --symbols SYM1,SYM2
   ```

   This command needs network access. Rebuild and rerun the gate after
   any pipeline change.

3. Record the cap before you exclude anything. Sprint 16 ran under a
   cap of 62 new gate exclusions. The basis was a measured residual of
   62 failures on the prior snapshot, recomputed on the refreshed count
   (62 of 1217 scaled to 1218 rounds to 62). For a new run, measure the
   baseline the same way and write the cap and its basis into the run
   evidence. The cap counts new exclusions from this gate only.

4. Write the remaining failures to an exclusions file. The format is a
   JSON list of objects with `symbol` and `reason`. Use the verbatim
   check-data failure text as the reason. Annotate the reason when a
   provider probe explains the failure, and keep the probe numbers in
   the text. Sprint 16 evidence holds the proved file shape at
   `docs/sprint-evidence/sprint-16/exclusions.json`.

5. Count the file. If the count exceeds the cap, stop. Exceeding the
   cap blocks the publish. Fix the root cause, or record a decision to
   raise the cap with its basis. Never exclude wholesale to make the
   gate pass.

6. Apply the exclusions, rebuild, and rerun the gate.

   ```bash
   .venv/bin/python -m sg_investing exclude --data ../sg-invest-data --file <exclusions.json>
   .venv/bin/python -m sg_investing build-site --data ../sg-invest-data --out site
   npm run check-data -- site/data
   ```

   The gate must exit 0. Record the published count, the excluded
   count, the cap accounting, and the exclusions file path. Every
   excluded security stays in `status.excluded` with its reason until a
   later full fetch heals it and the pipeline publishes it again.

## Manual dispatch after cutover

After Sprint 23 registers the workflow on `main`, an operator can run
the scheduled update by hand from the Actions tab, or with the CLI.

```bash
gh workflow run "Update data" --ref main
```

The dispatch takes no inputs. It runs the same update, build, gate,
commit, and conditional deploy steps as the schedule. Watch the run.
If the gate fails, no commit reaches the `data` branch. Work the
exclusion-cap procedure above locally, then dispatch again only when
the local gate passes on the same data.

## Freshness proof

After a publish, confirm the served site reports the new date. Serve a
fresh build as in `README.md` and run the doctor. The doctor passes the
page, status, and universe checks, and warns when prices sit more than
five weekdays behind today. A warning means the proof describes stale
data. Say so in the evidence. Do not relabel it as fresh.

## Rollback pointer

To undo a bad data publish, revert the data commit on the `data`
branch, push, and dispatch Deploy from `main`. The full procedure,
including the pre-cutover status of the rollback drill, lives in
[`docs/deployment.md`](deployment.md#rollback).
