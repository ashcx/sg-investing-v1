# Compare investments

Comparison runs the same capital, dates, and scenario through two to six securities and shows each ending value in SGD beside its native-currency return, so the US-listed fund and its Irish twin can be judged on one lens.

## Sub-features

- `compare-add` adds securities to slots by ticker search, up to six.
- `compare-run` calculates all slots on identical inputs and labels the shared period.
- `compare-partial` keeps valid results visible when one security cannot be calculated.
- `compare-remove` drops a slot and refuses to compare fewer than two.

## How to get to it (user POV)

- Choose `Compare investments` in the main navigation (`#compare`).
- From the simulator, `Compare with another investment` carries the current security and assumptions into the picker.

## Driving it with browser tools

Preconditions:

- Doctor passes. Goldens are for snapshot `sha256-04cb723d…`.
- Fresh tab; navigate to `#compare` and re-snapshot.

- **Add two securities.** Fill the ticker combobox with `QQQ`, press `ArrowDown`, `Enter`. A chip `QQQ×` appears. Repeat with `CSPX` to add `CSPX.L`. Set capital `10000`, start `2020-01-02`, end `2024-12-31`, then click `Calculate`.
- **Read the golden table.** Wait for `Comparison results`. The header states `Equal actual periods`, requested dates `2020-01-02 → 2024-12-31`, capital `S$10,000.00`. QQQ: ending value `S$24,374.00`, total return SGD `+143.74%`, native `+141.22%`. CSPX.L: `S$19,748.28`, `+97.48%`, native `+95.44%`. Each card repeats its own actual period.
- **Second twin.** Replace CSPX.L with `CNDX` (`CNDX.L`) and recalculate. CNDX.L ends at `S$24,879.24` / `+148.79%` SGD, ahead of QQQ on the same inputs. QQQ's row is unchanged from the previous run; cross-run stability is part of the proof.
- **Partial failure.** Add `8U7U` (`8U7U.SI`, EUR) beside QQQ with dates inside its coverage (`2022-01-03` → `2024-12-31`). The header switches to `Partial results` with `1 of 2 securities calculated`; QQQ's card stays `Compared` with its values, and the EUR card reads `Unavailable` with `No EUR/SGD exchange-rate history is published, so this security cannot be converted to SGD.`
- **Remove to one.** Remove chips down to a single security and recalculate. The view returns to the empty comparison state with no table. Removing is the chip's `×` control.
- **Proof.** Screenshot the completed table. Save the snapshot, results text, and console log. For the partial run, save both states; the unavailable card is half the evidence.

## Gotchas

- Chips persist in the tab session across journeys. A leftover chip from an earlier run silently joins the next comparison; assert the chip list before calculating.
- `Calculate` buttons exist in every view. Act only on refs from the active view's snapshot, or you will run the simulator instead.
- The combobox needs `ArrowDown` + `Enter` to commit a chip. Typed text alone adds nothing.
- Header wording distinguishes `Equal actual periods` from `Matching periods among completed results` (partial runs). Assert the wording that matches the scenario; the wrong one means the periods were not checked.
- Comparison is lump-sum only. Recurring plans belong in the simulator; a compare result never proves DCA behavior.
