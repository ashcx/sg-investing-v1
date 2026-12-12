# Sprint 25 interrogate

Round 1 at 1c4ba6a9: ISSUES, 6 reproduced findings (chart tick overlap/dup labels, preset remount,
preset result-action dismissal, inert focus loss, combobox resize cap, 240px headline overflow).
All fixed in 656c5c54 with regression specs.

Round 2 at 656c5c54: ISSUES, 4 remaining (chart ticks still overlap short ranges/duplicated endpoint
label, headline overflow moved to 281–340px by CSS specificity, focus rescue missed extra-card
buttons, one resize listener per combobox mount). Fixed after round 2 in the exit commit:
span-aware tick selection with deduped labels and short labels at tiny widths, `.big.hl-value`
specificity, focus rescue generalised to the slot extra card and applied after the label mounts,
single module-level resize listener for all combobox lists. The extreme-amount spec now waits for
the settled headline before measuring.

Verdict: round-2 findings addressed with repro-driven fixes; no third interrogate round was run
(two-round budget per orchestration stop rule). Residual risk recorded honestly: focus lands on
the announcer rather than an equivalent control after a stale/extra-card settle — Sprint 26 T2
owns full focus retention.
