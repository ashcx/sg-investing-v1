# Sprint 26 interrogate

Round 1 at c2e32c3d (interrogate + AX swarm lane): ISSUES — chip-click blur race with layout
shift, portfolio aria-invalid overwritten on refocus, chart-stage/open-toggle focus keys changing
with amounts, blocked guidance double-announced (announcer + idle role=status), ordinal-less focus
keys, Escape leaving the status timer alive, exact-date errors never announced. Fixed in a83cada6
(pointer-aware deferred blur commit, invalid override, structural+label focus keys, announcer-only
guidance, Escape cancels the edit, exact-date role=alert) with regression specs.

Round 2 at a83cada6: ISSUES — compare quick-chip double-add via deferred commit, edit-load keeping
stale aria-invalid marks, ordinal-first focus landing on inserted note buttons, stale status text
after a late Escape. Fixed in the exit commit (compare add() clears combo text, load() clears marks,
focus ranking label/prefix before ordinal, revert clears status) with regression specs; compare.spec
guidance locators scoped to .idle after the announcer began carrying guidance text.

Verdict: round-2 findings addressed with repro-driven fixes inside the two-round budget; no third
round run. Residual, recorded honestly: a deferred blur commit can still fire after a user clicks
a non-button field following typed text (by design, it then commits/reverts next tick as T1 asks).
Real screen-reader testing remains the Sprint 24 human kit.
