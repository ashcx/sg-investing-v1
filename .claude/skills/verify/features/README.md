# SG / Invest verification map

This directory is the maintained source for verifying the user-facing behavior of SG / Invest on `main`. Read the index before driving the app, then use the matching feature file as the recipe.

## Baseline preconditions

- Build packs once if `frontend/data/packs/manifest.json` is missing (see SKILL.md, Launch). Without packs the shell loads and every calculation fails; Tier-2 R2 rejects localhost by CORS.
- Launch with `./.claude/skills/verify/launch.sh 8000` and require `doctor.sh` exit 0. Record the snapshot id the doctor prints.
- Open a fresh browser tab per journey. Drafts persist per tab session and the portfolio ledger persists per origin, so a reused tab carries yesterday's state.
- The goldens in the feature files are for snapshot `sha256-04cb723d…`. After any data refresh the doctor prints a new snapshot id; re-derive the numbers then. Never edit a golden to make a run pass.
- Never drive an instance that was not started by this verification run (no live pid in `.audit/verify/server.pid`).

## Driving conventions

- Start every recipe from the baseline state unless its preconditions say otherwise.
- Prefer accessible names from the snapshot over CSS selectors or DOM position. Ledger inputs have no accessible names; there, act in table order and say so.
- Treat every step as literal. Keep quoted names and values unchanged.
- Re-snapshot after navigation; refs expire when the document changes. Views are hash routes (`#simulator`, `#compare`, `#portfolio`, `#methods`) in one document.
- Wait for conditions (`Current result`, error text), never fixed sleeps. Calculations fetch packs and run in a worker; first run per security is slow.
- Restore seeded state after a mutation. Do not remove proof artifacts during cleanup.

## Proof and skip reporting

- Capture the action and the resulting state, not only the final screen.
- UI proof includes an interactive snapshot, a result-text dump, and a screenshot with the app identity visible, under `.audit/verify-evidence/<feature>-<yyyymmdd-hhmm>/`.
- Mutation proof includes a read-only second view of the stored value (reloaded page, parsed download).
- Record the feature ID and entry point used with every artifact.
- Report an unreachable path with the attempted step and the unmet precondition. Do not report a skipped entry point as verified through a different path. Known case: Tier-2 fallback cannot be proved from localhost (CORS); it is a deployed-origin check.

## Feature entry contract

Each feature file starts with an H1 title and one paragraph describing the user-visible behavior. It then uses exactly four H2 sections in this order.

1. `Sub-features` lists short IDs with one line for each behavior.
2. `How to get to it (user POV)` lists every user entry point.
3. `Driving it with browser tools` starts with `Preconditions:` and uses labeled bullets that pair each user action with an exact tool step and observable result.
4. `Gotchas` lists traps that can waste or invalidate a verification run.

Keep implementation details out of the map. Name only user paths, stable handles, required state, commands, and observable proof.

## Features

- [Lump-sum analysis](./lump-sum-analysis.md) covers the one-time replay, currency toggle, exports, share link, date resolution, and unsupported-FX failure.
- [Regular investing](./regular-investing.md) covers the optional initial lump sum plus recurring contributions, XIRR, and the share-link defect.
- [Compare investments](./compare-investments.md) covers the 2–6 slot picker, common-period handling, and partial results.
- [Portfolio](./portfolio.md) covers ledger entry, reconstruction, persistence, and import/export, including the seeded first-visit row.
- [Explore and data methods](./explore-and-data-methods.md) covers catalog search and filters, security selection, the coverage view, and the freshness header.
