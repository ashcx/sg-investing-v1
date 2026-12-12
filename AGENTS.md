# AGENTS.md: SG / Invest

Read `docs/architecture.md` before changing anything. It is the contract for
the data files, the engine rules and the update job.

## Rules

- **One engine.** Financial rules live only in `frontend/engine/`. The data
  pipeline (`src/sg_investing/`) fetches and validates data and never
  calculates returns. The interface (`frontend/app/`) formats and renders
  engine results and never calculates returns. `tests/oracle/` is a second,
  independent implementation used only by tests.
- **Change a rule in three places together:** `docs/architecture.md`, the
  engine, and the oracle. The differential tests fail until all three agree.
- **Canonical data is unadjusted and append-only.** Never store derived
  values (adjusted prices, returns) in the dataset.
- **Missing data is a result, not a crash.** Engine failures are typed
  `{ ok: false, code }` values, and the interface maps each code to
  plain-language text.
- **No live network in the normal test suite.** Provider tests use recorded
  or fake responses. Live fetches happen only in the update workflow.

## Checks

Run all of these before opening a PR. CI runs the same commands.

```bash
npm run lint          # ESLint (frontend, tools, tests)
npm test              # engine unit, property and differential tests
ruff check . && ruff format --check .
python -m pytest
npm run e2e           # Playwright journeys against the fixture dataset
```

## Data

The dataset lives on the `data` branch. To work with real data locally:

```bash
git worktree add data data
python -m sg_investing build-site --data data --out site
```
