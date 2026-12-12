# Compare

Put the same amount into up to four investments over the same dates and see
which would have done better. The page recalculates live, so the proof
condition is the rendered headline and table, not a button click.

## How to get to it (user POV)

- Open the app and choose `Compare` in the main navigation (`#compare`).

## Driving it with browser tools

Preconditions:

- Launch with `./.claude/skills/verify/launch.sh 4173` and require
  `doctor.sh http://127.0.0.1:4173/sg-investing-v1/` to exit 0.
- Fresh tab at `http://127.0.0.1:4173/sg-investing-v1/#compare`.

- **Golden compare.** The seeded pair (S&P 500 and World) compares from the
  latest common start. The headline reads `S$10,000 once, from <month> to
  4 Dec 2026` and every row matches `frontend/engine/` `simulate` for those
  symbols from that start. Re-derive goldens in Node from
  `tests/fixtures/dataset/` if the fixture changes; never edit a golden to make
  a run pass.
- **Pending retention (Sprint 18).** With the seeded table shown, add an
  investment whose data is slow (in e2e, a delayed ES3.SI price file via
  `+ Singapore STI`). The previous table stays under `Previous result — inputs
  changed. Calculated from <amount> once into <securities>, <dates>.` When the
  fourth row lands, the label clears.
- **Exact date (Sprint 18).** Fill `From exact date` with `2020-03-16`. The
  headline reads `from 16 Mar 2020 to 4 Dec 2026`, `From month`/`From year`
  read `03`/`2020`, and each row equals the engine plan started 2020-03-16.
- **Proof.** Save the doctor output, headline and row texts, and the console
  log under the evidence directory.

Interim evidence while browser tools are unavailable to the driver session
(Sprint 18 T5 record): `tests/e2e/hybrid.spec.mjs` and
`tests/e2e/compare.spec.mjs` drive the same steps in Chromium and are labelled
interim there, not a browser-pane journey.
