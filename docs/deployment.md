# Deployment runbook

This runbook covers the redesign deploy path. The site is a static GitHub
Pages site. There is no server, no build step in the browser, and no
external data origin. One workflow builds the whole site from code on
`main` plus data on the `data` branch, checks the built data, and
publishes it.

Architecture, data shapes, engine rules, and interface behaviour live in
[`docs/architecture.md`](architecture.md). Data refresh steps live in
[`docs/data-updates.md`](data-updates.md).

## Prerequisites

A cutover publish needs all of these in place.

- The update workflow pushes to the `data` branch with the ephemeral
  `GITHUB_TOKEN`. Its permissions grant `contents: write` for that push.
  No personal access token is configured in either workflow, and none is
  needed.
- The `data` branch accepts direct pushes from the workflow. No branch
  protection rule and no ruleset blocks a bot push to `HEAD:data`. Both
  `main` and `data` are unprotected today. The API returns no protection
  for either branch and an empty ruleset list.
- Pages publishing needs `pages: write` and `id-token: write`. The
  `deploy.yml` permissions block grants both, and the update workflow
  grants both to its deploy job. No extra repository setting turns those
  permissions on.
- A local publish from your own machine needs an authenticated `origin`
  remote with write access to the `data` branch. The local commands in
  [`docs/data-updates.md`](data-updates.md) push with your git
  credentials. They do not use `GITHUB_TOKEN`.

## Current state

The deploy and update workflows on this branch are not live yet.
GitHub Actions registers a workflow only when its file is on the default
branch. The redesign workflows reach `main` at cutover. Until then,
`main` still serves the legacy site and stays as the fallback.

Observed on 2026-12-11 with `gh workflow list --all`: CI is active. The
remaining registered workflows are the legacy ones, all
`disabled_manually`. No redesign Deploy or Update data workflow is
registered. Treat every GitHub-side step in this runbook as a cutover
procedure for Sprint 23, not as a completed action. Sprint 23 owns the
landing, the workflow re-enable, and the rollback drill.

## The deploy path

`.github/workflows/deploy.yml` is the only path to GitHub Pages. It
triggers on a push to `main`, on manual dispatch, and on `workflow_call`
from the update workflow. Two jobs run in sequence.

The build job:

1. Checks out `main`, then checks out the `data` branch into `data/`.
2. Sets up Python 3.12 and Node 22.
3. Installs with `python -m pip install -e .` and `npm ci`.
4. Builds the serving layout.

   ```bash
   python -m sg_investing build-site --data data --out site
   ```

5. Gates the publish on the data checks. A failure here stops the job.
   Nothing is uploaded.

   ```bash
   npm run check-data -- site/data
   ```

6. Uploads `site/` as the Pages artifact with
   `actions/upload-pages-artifact`.

The deploy job then publishes that artifact with
`actions/deploy-pages`. It runs in the `github-pages` environment. A
concurrency group named `pages` serializes deploys without cancelling a
run in progress.

The weekday update workflow calls this same file through
`workflow_call` after it commits new data. See
[`docs/data-updates.md`](data-updates.md).

## Run a deploy-shaped build locally

You can reproduce the build and the gate on your own machine. You need a
local checkout of the `data` branch. The root of the repository holds
instructions for creating one with `git worktree`. Then run:

```bash
.venv/bin/python -m sg_investing build-site --data ../sg-invest-data --out site
npm run check-data -- site/data
node tools/serve.mjs --root site --data site/data --base /sg-investing-v1/ --port 4173
```

The local Python command is the same build the workflow runs. The
workflow writes `python -m sg_investing` because CI has no `.venv`. The
gate must pass before any publish. Serve the built site and run the
doctor from `.claude/skills/verify/doctor.sh` against the local URL to
confirm the published count and freshness match `site/data/status.json`.

## CI gates

`.github/workflows/ci.yml` runs on every pull request and on every push
to `main`. Three jobs must pass.

- Python: install with `python -m pip install -e ".[dev]"`, then
  `ruff check .`, `ruff format --check .`, and `python -m pytest`.
- JavaScript: `npm ci` plus the same Python install, then
  `npm run lint`, `npm test`, a Chromium install for Playwright, and
  `npm run e2e`.
- Workflows: `actionlint` over the workflow files.

## Manual dispatch after cutover

Manual dispatch works only after the workflows are registered on `main`.
At cutover, run it from the Actions tab or with the GitHub CLI.

```bash
gh workflow run Deploy --ref main
gh workflow run "Update data" --ref main
```

`update-data.yml` also accepts its scheduled trigger, but the schedule
fires only while the workflow is active. Landing the file does not by
itself activate it (see the landing sequence below). Its manual form
takes no inputs. A dispatch runs the same steps as the schedule,
including the check-data gate before any commit to `data`. Watch the run
to completion. A green build job with a failed check-data step means no
publish happened.

## Landing sequence (Sprint 23)

The user lands the stack bottom-up. The agent merges nothing. Pages
publishing is workflow-based (`build_type: workflow`), so only a push to
`main` that carries a deploy workflow can publish, and then only when
Deploy's check-data step passes. Measured against the current `data`
tip, the integrated head in step 5 fails that check, so no redesign
publish succeeds until step 6. Merge in this order and stop at each
stop point.

1. Merge PR #25, `redesign/01-subtract` into `main`. Expect no publish.
   This tip has no workflows, so the live legacy site stays up. The
   `main` tree stays intentionally incomplete until step 5 lands the
   workflows, and publishing-wise it stays incomplete until step 6,
   the first merge whose Deploy run passes check-data.
2. Merge PR #26, `redesign/02-scaffold` into `redesign/01-subtract`.
   Expect no publish. This updates a lane branch only and does not push
   to `main`.
3. Merge PR #15, `redesign/03-data` into `redesign/02-scaffold`. Expect
   no publish. The JavaScript check is red on this lane head alone. That
   is the incomplete-stack state, not a landing blocker. The first
   publish gate is the sprint-16 head in step 6, not the integrated
   head in step 5.
4. Merge PR #16, `redesign/04-engine` into `redesign/03-data`. Expect no
   publish, for the same reason as step 3.
5. Merge PR #17, `redesign/integrated` into `main`. Expect the Deploy
   run triggered by this merge to fail at its check-data step, with no
   publish. This merge lands `deploy.yml` and `update-data.yml` on
   `main`. `deploy.yml` is a new path, so GitHub registers it `active`
   on landing and the merge push runs it. `update-data.yml` replaces
   the legacy workflow at the same path, so it inherits that workflow's
   `disabled_manually` registration and no scheduled Update data run
   fires between steps 5 and 6. Against the current `data` tip, the
   integrated code fails check-data (`5QY.SI`, `BLS.SI`, and `O08.SI`
   check-window mismatches), so Deploy uploads nothing and the legacy
   site stays up. Stop point: watch the Deploy run fail at the check
   step. Do not run the doctor gate yet, because the live URL still
   serves the legacy site. Continue to step 6.
6. Retarget PR #18 (`redesign/sprint-16`) from `redesign/integrated` to
   `main`, then merge it. Expect the first successful publish. The
   sprint-16 head passes check-data against the current `data` tip, so
   this merge's Deploy run finishes both jobs and publishes. Stop point:
   confirm that publish succeeded before enabling `update-data.yml`
   (see Workflow re-enable below). Each later sprint merge pushes
   `main`, so Deploy runs and check-data gates it.
7. Retarget PR #19 (`redesign/sprint-17`) from `redesign/sprint-16` to
   `main`, then merge it. Expect a publish.
8. Retarget PR #20 (`redesign/sprint-18`) from `redesign/sprint-17` to
   `main`, then merge it. Expect a publish.
9. Retarget PR #21 (`redesign/sprint-19`) from `redesign/sprint-18` to
   `main`, then merge it. Expect a publish.
10. Retarget PR #22 (`redesign/sprint-20`) from `redesign/sprint-19` to
    `main`, then merge it. Expect a publish.
11. Retarget PR #23 (`redesign/sprint-21`) from `redesign/sprint-20` to
    `main`, then merge it. Expect a publish.
12. Retarget PR #24 (`redesign/sprint-22`) from `redesign/sprint-21` to
    `main`, then merge it. Expect a publish.
13. Retarget the Sprint 23 pull request from `redesign/sprint-22` to
    `main`, then merge it. Expect a publish.

Stop point after step 13: confirm both redesign workflows show `active`
(the re-enable below already ran after step 6) and run the production
verification in Sprint 23 tasks 5 and 6. Open non-stack pull requests
stay open and take no part in this sequence.

## Legacy publishing retirement inventory

The landing diff against `main` deletes every legacy publisher. Nothing
below survives on the integrated stack.

- Workflows deleted: `data-packs.yml`, `deploy-tier1.yml`,
  `frontend-engine.yml`, `static-checks.yml`, `sync-r2.yml`, `test.yml`,
  and `update-incremental.yml`. The legacy `update-data.yml` is replaced
  by the redesign weekday workflow of the same file name.
- Scripts deleted: the whole `scripts/` tree, including
  `build_data_packs.py`, `prune_packs_for_pages.py`, `update_data.py`,
  and `update_incremental.py`.
- Legacy pipeline deleted under `src/sg_investing/`: `data/packs.py` and
  the legacy data, calculation, analysis, engine, and universe packages.
- Data packs deleted: the whole `frontend/data/` tree, including the
  legacy `catalog.json` packs.

After landing, the only scheduled publisher is Update data on its
weekday cron. Deploy publishes on a push to `main`, on manual dispatch,
and on the call from Update data. No LFS or R2 publishing path remains in
the workflows, `src/`, or `tools/`.

## Workflow re-enable at cutover

This procedure belongs to Sprint 23. Do not run it before the redesign
lands on `main`.

Landing `deploy.yml` registers it `active` and the landing merge push
triggers a Deploy run, but in this stack order that run is expected to
fail check-data and publish nothing (landing step 5). No disable step
is needed or wanted around it. Landing `update-data.yml` behaves
differently: the file replaces the legacy workflow at the same path,
so the registration inherits the legacy `disabled_manually` state. Its
weekday cron (`30 22 * * 1-5`) therefore does not fire between steps 5
and 6, and no scheduled run commits data or calls Deploy in that
window. The schedule starts only when the workflow is enabled by file
name after the step 6 publish is verified, in step 5 below. The legacy
site serves throughout steps 1 to 5.

The steps are:

1. Land the redesign stack on `main` through the user-merged pull
   requests, bottom-up, following the landing sequence above. Hold the
   pull request that adds `deploy.yml` (step 5) until step 2 passes.
   The agent stops at verified pull requests.
2. Before `deploy.yml` lands at step 5, retire the legacy publishing
   workflows from `main` and confirm Settings, then Pages, uses GitHub
   Actions as the source. The deploy workflow publishes through
   `actions/deploy-pages`, so no branch-based Pages source is needed.
   Sprint 23 task 2 owns the legacy removal.
3. Land `deploy.yml` at step 5. Expect the merge push to trigger
   Deploy, GitHub to register `deploy.yml` `active`, and the run to
   fail at check-data with no publish. Do not doctor-gate the live URL
   at this stop point.
4. Land sprint-16 at step 6. Expect the first successful publish.
   Confirm the Deploy run finishes both jobs before continuing.
5. List every workflow first and read its state, then enable
   `update-data.yml` by file name. Skip `deploy.yml` if the list
   already shows it `active`, which the step 5 landing should have
   produced. Run the enable only after the step 6 publish is verified.

   ```bash
   gh workflow list --all --json name,path,state
   gh workflow enable update-data.yml
   ```

   Enable by file name, not by display name. The display names are
   `Deploy` and `Update data`. The file names are unambiguous when a
   disabled legacy workflow still carries a similar name. Enabling
   `update-data.yml` is what starts its weekday cron. A cron window
   that passes while steps 5 to 6 are still landing fires nothing,
   because the workflow is still `disabled_manually` then.

6. Confirm the `github-pages` environment URL serves the redesign. Run
   the verify-skill doctor and core journeys against the live URL.
   Sprint 23 task 5 owns that production proof.
7. Dispatch Update data once. Confirm it commits to `data` only after
   the check-data gate passes, and that a changed run redeploys.

If a workflow does not appear in the list output, its file is not on
`main` yet. Landing the file is the fix. Enabling cannot fix a missing
file.

## After landing (Sprint 23 tasks 5 and 6)

These steps run only after the user lands the stack. The agent does not
dispatch, enable, or merge anything before that point.

1. List workflows first and read each state. `deploy.yml` should
   already show `active` from its step 5 landing. `update-data.yml`
   inherits the legacy `disabled_manually` state at its path and is
   enabled by file name after the step 6 publish is verified, per the
   re-enable procedure above. If it still shows disabled at this point
   and that publish is verified, enable it now. Skip any workflow whose
   state is already `active`.

   ```bash
   gh workflow list --all --json name,path,state
   gh workflow enable update-data.yml
   ```

2. Dispatch Update data once and watch it finish. A changed run commits
   to `data` only after check-data passes, then redeploys. A no-change
   run records that outcome instead. Confirm the weekday cron in
   `update-data.yml` is registered by the active workflow state above.
   The cron fires only while the workflow stays active, so a window
   that passed before the enable fired nothing and is not replayed.

   ```bash
   gh workflow run "Update data" --ref main
   ```

3. Run the doctor against the live URL. Exit 0 and freshness within
   five weekdays are the pass bar.

   ```bash
   ./.claude/skills/verify/doctor.sh https://ashcx.github.io/sg-investing-v1/
   ```

4. Drive the core journeys on the live URL (What-if once and monthly,
   Compare, and the portfolio migration prompt). The recipe and capture
   naming live in `.claude/skills/verify/features/cutover.md`.

## Rollback

Rollback has two halves. Code and data can roll back separately,
because the deploy builds from `main` plus `data`.

Pages replace behaviour: `actions/deploy-pages` swaps the live
deployment atomically. The last successful deployment stays live until
a new one succeeds. A failed run changes nothing for visitors.

Code rollback after cutover:

Rollback is a revert. Never reset `main` and force-push it. No branch
protection rule blocks a direct revert push to `main` today, so a
direct push would work. Use a pull request anyway. The pull request
record is the rollback record.

1. Find the merge commit that landed the bad change. The bottom-up
   landing merges each sprint as one merge commit on `main`.
2. Branch from current `main` and revert that merge commit. A merge
   commit needs `-m 1` to name the parent that stays.

   ```bash
   git switch main
   git pull
   git switch -c revert/bad-merge
   git revert -m 1 <merge-commit>
   ```

   For a plain commit that is not a merge, drop `-m 1`:

   ```bash
   git revert <commit>
   ```

3. Push the branch and open a pull request. Merge the pull request
   with a normal merge. The push to `main` triggers a fresh Deploy run.

   ```bash
   git push -u origin revert/bad-merge
   gh pr create --title "fix: revert bad merge" --body "Revert of <merge-commit>."
   ```

4. The deploy workflow checks out the `main` tip. Re-running an old
   workflow run does not pin the old commit, because the checkout ref
   is `main`. Do not rely on a re-run alone for a code rollback.

Data rollback after cutover:

1. In the data worktree, revert the bad data commit and push the
   revert. Data commits are plain commits, so `git revert` needs no
   `-m` flag. The branch root holds `universe.json`, `status.json`, and
   the per-year CSV trees. See architecture section 1.2.

   ```bash
   git -C ../sg-invest-data revert <data-commit>
   git -C ../sg-invest-data push origin HEAD:data
   ```

2. Confirm the reverted data locally before you publish. Build first.
   The check runs against the serving layout, and a check against the
   canonical tree reports missing files.

   ```bash
   .venv/bin/python -m sg_investing build-site --data ../sg-invest-data --out site
   npm run check-data -- site/data
   ```

   The gate must exit 0.
3. Dispatch Deploy from `main`. The build job checks out the `data`
   tip, so the revert reaches the site on that run. Read the gate
   result in the workflow log as a second confirmation.

Pre-cutover status: no rollback drill has run against production. The
legacy site on `main` is the fallback until Sprint 23 cutover gates
pass. Sprint 23 task 4 rehearsed this section in a scratch clone on
2026-12-12 (evidence in `docs/sprint-evidence/sprint-23/t4.txt`): a
scratch landing merge built and passed check-data, `git revert -m 1` on
that merge returned to a green tree, and reverting the data tip in a
scratch data clone also rebuilt green. No force-push was used and no
real branch was touched. Re-run the drill after landing before relying
on it in anger.

## What a publish cannot do

- Publish data that fails `check-data`. The gate runs before upload in
  Deploy and before commit in Update data.
- Publish from a branch other than `main` plus `data`. Both checkouts
  pin those refs.
- Change the live site with a failed workflow run. Pages keeps the last
  successful deployment.
