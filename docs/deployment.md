# Deployment runbook

This runbook covers the redesign deploy path. The site is a static GitHub
Pages site. There is no server, no build step in the browser, and no
external data origin. One workflow builds the whole site from code on
`main` plus data on the `data` branch, checks the built data, and
publishes it.

Architecture, data shapes, engine rules, and interface behaviour live in
[`docs/architecture.md`](architecture.md). Data refresh steps live in
[`docs/data-updates.md`](data-updates.md).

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

The weekly update workflow calls this same file through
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

`update-data.yml` also accepts its scheduled trigger. Its manual form
takes no inputs. A dispatch runs the same steps as the schedule,
including the check-data gate before any commit to `data`. Watch the run
to completion. A green build job with a failed check-data step means no
publish happened.

## Workflow re-enable at cutover

This procedure belongs to Sprint 23. Do not run it before the redesign
lands on `main`. The steps are:

1. Land the redesign stack on `main` through the user-merged pull
   requests, bottom-up. The agent stops at verified pull requests.
2. Retire the legacy publishing workflows from `main` in the same
   cutover. Legacy files leave with the stack landing. Sprint 23 task 2
   owns this removal.
3. Confirm Settings, then Pages, uses GitHub Actions as the source. The
   deploy workflow publishes through `actions/deploy-pages`, so no
   branch-based Pages source is needed.
4. Enable the redesign workflows if they register as disabled. In the
   Actions tab, open the workflow and choose Enable. From the CLI:

   ```bash
   gh workflow enable Deploy
   gh workflow enable "Update data"
   ```

5. Dispatch Deploy once from `main`. Confirm the run finishes both
   jobs. Confirm the `github-pages` environment URL serves the redesign
   and run the verify-skill doctor and core journeys against the live
   URL. Sprint 23 task 5 owns that production proof.
6. Dispatch Update data once. Confirm it commits to `data` only after
   the check-data gate passes, and that a changed run redeploys.

If a workflow does not appear in the Actions list, its file is not on
`main` yet. Landing the file is the fix. Enabling cannot fix a missing
file.

## Rollback

Rollback has two halves. Code and data can roll back separately,
because the deploy builds from `main` plus `data`.

Pages replace behaviour: `actions/deploy-pages` swaps the live
deployment atomically. The last successful deployment stays live until
a new one succeeds. A failed run changes nothing for visitors.

Code rollback after cutover:

1. Revert the bad commit on `main`, or reset `main` to the last good
   commit with a revert you can explain in the pull request record. The
   push triggers a fresh Deploy run.
2. The deploy workflow checks out the `main` tip. Re-running an old
   workflow run does not pin the old commit, because the checkout ref
   is `main`. Do not rely on a re-run alone for a code rollback.

Data rollback after cutover:

1. In a checkout of the `data` branch, revert the bad data commit. The
   branch root holds `universe.json`, `status.json`, and the per-year
   CSV trees. See architecture section 1.2.
2. Push the revert to `data`, then dispatch Deploy from `main`. The
   build job checks out the `data` tip, so the revert reaches the site
   on that run.
3. Confirm with `npm run check-data -- site/data` locally, or read the
   gate result in the workflow log.

Pre-cutover status: no rollback drill has run against production. The
legacy site on `main` is the fallback until Sprint 23 cutover gates
pass. Sprint 23 task 4 owns the rollback tag and the restore drill.
Record the drill result there before you rely on this section.

## What a publish cannot do

- Publish data that fails `check-data`. The gate runs before upload in
  Deploy and before commit in Update data.
- Publish from a branch other than `main` plus `data`. Both checkouts
  pin those refs.
- Change the live site with a failed workflow run. Pages keeps the last
  successful deployment.
