# Data updates runbook

This runbook covers routine refresh of the canonical dataset and the
procedure that publishes it. The dataset lives on the `data` branch in
canonical root layout. The website serves a concatenated layout built
from it. Architecture sections 1.2 and 1.3 define both layouts.
[`docs/architecture.md`](architecture.md) section 3 defines the update
rules. This file defines the operator steps.

## Prerequisites

You need all of these before you run an update or a publish.

- The install steps in `README.md`. A local update or publish also needs
  network access to the market data provider. The normal test suite
  never uses the network.
- A checkout of the `data` branch. The manual procedure below creates a
  detached worktree at the `origin/data` tip. Do not build or update
  from a stale local `data` branch.
- For the scheduled workflow, the ephemeral `GITHUB_TOKEN` with
  `contents: write`. The `update-data.yml` permissions block grants it,
  and the workflow pushes the data commit with that token. No personal
  access token is configured, and none is needed.
- A `data` branch that accepts direct bot pushes. No branch protection
  rule and no ruleset blocks a push to `HEAD:data`. The branch is
  unprotected today.
- For the deploy call, `pages: write` and `id-token: write`. The
  `update-data.yml` permissions block grants both to its deploy job.
- For a local publish, an authenticated `origin` remote with write
  access to the `data` branch. Local publishes push with your git
  credentials, not with `GITHUB_TOKEN`.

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
refresh by hand.

Create a detached worktree at the `origin/data` tip, or copy the dataset
to scratch when you want to rehearse without touching the branch. The
fetch updates `origin/data`. It does not move a local `data` branch. A
local `data` branch can lag behind `origin/data` by several publishes.
Building or updating from the local branch name silently uses that older
snapshot. In the Sprint 16 evidence, a stale local branch built 1,158
securities while the `origin/data` tip built 1,156. Always detach from
`origin/data`.

```bash
git fetch origin +refs/heads/data:refs/remotes/origin/data
git worktree add --detach ../sg-invest-data origin/data
```

If `../sg-invest-data` already exists, fetch and compare before you
update. Compare the worktree `HEAD` with the fetched tip. If the two
differ and the worktree is clean, move the worktree to the tip. If the
worktree has uncommitted changes, stop and settle those changes first.

```bash
git fetch origin +refs/heads/data:refs/remotes/origin/data
git -C ../sg-invest-data rev-parse HEAD
git rev-parse origin/data
git -C ../sg-invest-data status --porcelain
git -C ../sg-invest-data checkout --detach origin/data
```

The last command runs only on a clean worktree. The two `rev-parse`
outputs must match after it.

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
will commit. Fetch and compare first. Your worktree `HEAD` must sit on
the fetched `origin/data` tip, or on a commit you made on top of it in
this run. If `origin/data` moved while you worked, do not push from the
stale base. Rerun the update in a fresh worktree at the new tip and
discard the stale worktree changes.

```bash
git fetch origin +refs/heads/data:refs/remotes/origin/data
git -C ../sg-invest-data rev-parse HEAD
git rev-parse origin/data
git -C ../sg-invest-data status --short
```

Stage everything, then check whether anything changed. A quiet diff
means no change. Stop there. Commit nothing and push nothing. This
mirrors the workflow `changed=false` path, where no commit reaches the
branch and no deploy runs.

```bash
git -C ../sg-invest-data add -A
git -C ../sg-invest-data diff --cached --quiet
```

Publish only when the diff command exits non-zero:

```bash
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

1. Capture the baseline before you update. Build and check a separate
   worktree at the `origin/data` tip. Record the failure count and the
   published security count from the check-data header. Save the full
   output. Run this step before the manual update runs `update`. After
   the update, the updated tree no longer holds the prior snapshot, so
   you cannot recompute these numbers.

   ```bash
   git fetch origin +refs/heads/data:refs/remotes/origin/data
   git worktree remove --force ../sg-invest-baseline 2>/dev/null || true
   git worktree prune
   git worktree add --detach ../sg-invest-baseline origin/data
   .venv/bin/python -m sg_investing build-site --data ../sg-invest-baseline --out site-baseline
   npm run check-data -- site-baseline/data
   ```

   The remove and prune lines make the step re-runnable. An earlier
   baseline worktree at the same path is discarded first, so
   `worktree add` never fails on a leftover registration.

2. Build the updated data and record the failures.

   ```bash
   .venv/bin/python -m sg_investing build-site --data ../sg-invest-data --out site
   npm run check-data -- site/data
   ```

   Save the full output. Each failure line names one symbol and one
   reason.

3. Reconcile in the pipeline when the cause is mechanical. Probe the
   provider for the failing symbols. Common case: the provider adjusted
   series starts years after the first close, so no check window covers
   the published window. A covered-window check is a pipeline fix, not
   an exclusion. Sprint 16 is the precedent, and the count matters. The
   covered-window fix healed 3 of the 5 check-window failures. `5QY.SI`,
   `BLS.SI`, and `O08.SI` then matched the provider on their covered
   windows. `DU4.SI` and `STG.SI` still failed on their covered windows.
   Sprint 16 excluded those two with annotated reasons that kept the
   probe numbers, corrupt provider adjclose with zero splits. Do not
   read Sprint 16 as five reconciliations. When a refetch is the fix,
   fetch the named symbols in full.

   ```bash
   .venv/bin/python -m sg_investing bootstrap --data ../sg-invest-data --symbols SYM1,SYM2
   ```

   This command needs network access. Rebuild and rerun the gate after
   any pipeline change.

   Warning. A bootstrap fetch failure removes the symbol. The bootstrap
   path fetches in full with `keep_on_failure=False`. If the provider
   returns no data for a named symbol, the pipeline excludes that symbol
   and removes its files. The symbol does not keep its stored data. That
   exclusion counts against the cap in step 4. Record it in the cap
   accounting.

4. Compute and record the cap before you exclude anything. The cap
   scales the baseline failure rate onto the new universe size:

   ```
   cap = floor(prior failures / prior securities x new universe securities)
   ```

   `prior failures` is the failure count from step 1. `prior securities`
   is the published security count from step 1. `new universe securities`
   is the published security count in the updated dataset before any new
   exclusion, from `status.json` after the update. Sprint 16 ran under
   a cap of 62. Its basis was 62 failures on 1,217 prior securities,
   scaled to 1,218 new securities. `floor(62 / 1217 x 1218)` is 62.
   Write the three inputs, the cap, and the arithmetic into the run
   evidence. The cap counts new exclusions from this update only.
   Bootstrap removals from step 3 count too.

5. Write the remaining failures to an exclusions file. The format is a
   JSON list of objects with `symbol` and `reason`. Use the verbatim
   check-data failure text as the reason. Annotate the reason when a
   provider probe explains the failure, and keep the probe numbers in
   the text. Sprint 16 evidence holds the proved file shape at
   `docs/sprint-evidence/sprint-16/exclusions.json`.

6. Count the file. Add any bootstrap removals from step 3. If the total
   exceeds the cap, stop. Exceeding the cap blocks the publish. Fix the
   root cause, or record a decision to raise the cap with its basis.
   Never exclude wholesale to make the gate pass.

7. Apply the exclusions, rebuild, and rerun the gate.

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
branch, push, build and check the reverted data locally, and dispatch
Deploy from `main`. The full procedure, including the pre-cutover
status of the rollback drill, lives in
[`docs/deployment.md`](deployment.md#rollback).
