# Sprint 27 closeout interrogate + swarm lanes

Live-journeys lane: 29/30 in sample; one failure — About links inside closed
"How we worked this out" details were 21px tap targets when expanded.
Fixed (44px hit area) and the tap-target spec now expands details first.

Failure-modes lane: Damaged price files broke Retry recovery in all views
(text cache kept garbage bytes after a parse failure). Fixed in data.js:
the text cache now holds only in-flight requests and evicts on settle, so
Retry refetches. The damaged-file spec now asserts recovery. Mode-note
staleness/invalid-amount wording and 18-digit rounding also fixed
(string-grouped formatting, refresh-driven note text, "not set yet").

Combined interrogate (75de39f7..bcad59a7): HIGH declined-offer permanently
hiding the legacy import button (detection now runs before the handled
check); mode note snapshot-only (now refresh-driven and pinned across
remounts); doubled-space search miss (whitespace collapsed); exact-day
compare badge (full-date compare); other-listing tax bullets now include
every distinct catalog sentence; freshness years both-or-neither.

Regression lane PASS at bcad59a7 (all static gates exit 0, scope clean).
No-comments audit PASS on the Sprint 27 diff.

Verdict: closeout findings addressed in the exit commit with regression
specs. Two interrogate rounds per sprint were already spent on Sprints
25-26; this closeout round's fixes are verified by the targeted suites
and the full e2e at the exit head. Sprint 24 human gates remain pending
and are reported, not claimed.
