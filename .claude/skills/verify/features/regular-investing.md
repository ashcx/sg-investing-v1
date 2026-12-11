# Regular investing

Regular investing replays an optional initial lump sum plus recurring SGD contributions at a monthly, quarterly, or yearly cadence, and reports the money-weighted return (XIRR) instead of an annualized fiction.

## Sub-features

- `dca-run` runs recurring contributions with an initial lump sum and counts both.
- `dca-plain` runs recurring contributions with no initial lump sum.
- `dca-single` handles exactly one contribution, where XIRR is undefined.
- `dca-stale` marks the previous result as previous when inputs change after a run.

## How to get to it (user POV)

- Choose `Simulator` in the main navigation, then the `Regular investing` tab.
- The security, dates, and dividend assumptions carry over from the one-time tab in the same session.

## Driving it with browser tools

Preconditions:

- Doctor passes. Goldens are for snapshot `sha256-04cb723d…`.
- Fresh tab at `http://127.0.0.1:8000/`.

- **Initial lump plus monthly.** Open `Regular investing`. The committed security is QQQ. Set `Initial lump sum` to `5000`, `Contribution per period` to `500`, frequency monthly, start `2015-01-02`, end `2024-12-31`. Click `Calculate`. Wait for `Current result`. The header reads `5000 SGD initial + 500 SGD monthly`; ending value is `S$191,255.88` after 120 recurring contributions, total invested `S$65,000.00`, gain `S$126,255.88`, XIRR `+18.98%`, shares `275.22808`, and the note states the initial lump sum and its investment date.
- **No initial lump.** Set the initial lump sum to `0` (same security, amount, dates) and recalculate. Ending value is `S$164,395.81`, contributed `S$60,000.00`, XIRR `+19.15%`, shares `236.57491`. The gap between the two runs is the initial lump sum's own growth, nothing else.
- **Single contribution.** Set a two-day window (`2024-01-02` → `2024-01-03`) with a monthly contribution. The result shows one recurring contribution and XIRR as `—`. An em dash here is correct; undefined XIRR must not render as a percentage.
- **Edit marks previous.** After a result, change the contribution amount. The retained output header switches to `Previous result — inputs changed` with the old inputs named, until you recalculate.
- **Proof.** Screenshot the result block. Save the snapshot, results text, and console log. Count warnings by their repeated first clauses instead of asserting their absence (see Gotchas).

## Gotchas

- Copying a link from a Regular result copies a one-time link (`initial_sgd` only, no contribution or cadence fields). It is a known defect: never use it as evidence that a DCA plan is shareable, in either a pass or a fail.
- Every dividend data-quality warning is dumped as one concatenated paragraph under the result, repeated per event (a 10-year monthly QQQ run lists dozens). Group by clause when counting; do not paste the wall into a proof.
- The initial lump sum is invested at the start alongside the first contribution, and is excluded from the recurring-contribution count. `120` contributions plus one lump sum is correct, not an off-by-one.
- Switching tabs keeps the last security and dates. A tab switch is not a reset; assert the fields before calculating.
