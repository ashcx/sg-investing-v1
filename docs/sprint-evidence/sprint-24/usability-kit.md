# Sprint 24 usability session kit (T3 preparation)

Status: PREPARED by agent. Execution: BLOCKED-HUMAN. Sessions are run and recorded by the user.
No outcome in this kit is a result. Outcomes are appended verbatim to `t3.txt` by the coordinator
only after the user supplies them. Agent checks never fill this template and never substitute for
a session.

## Targets

- At least 4 of 5 participants complete each core task unaided.
- Median time-to-first-result under 60 seconds. Time-to-first-result is measured on Task A only:
  from the moment the moderator finishes reading the task and the What if? page is loaded, to the
  moment the result headline is visible on screen.
- Misses are recorded with the same care as passes. A target missed is a finding, not a failure
  of the session.

"Unaided" means the participant finishes without the moderator explaining where to click, what a
control does, or how to recover from an error. Neutral prompts ("What are you looking for?", "Keep
going") do not count as help. Any substantive hint counts as aided, and the exact hint is recorded
verbatim.

## Participants

Five people who have never used SG / Invest and took no part in building it. Recruit for the
intended audience (Singapore-based retail investors). Record for each participant, by anonymous
id P1 to P5 only:

- Age band and investing experience in one line each (self-described, no names anywhere).
- Device and browser in the participant's own setup (their phone or their computer; do not hand
  them a lab machine unless that is the point of the session).
- Connection type if known (home Wi-Fi, mobile data). Cold first loads on slow connections are
  real evidence; note them, do not pre-warm the page.

Run each participant in a fresh browser profile or private window so no earlier portfolio or
saved state leaks in. Clear site data for the production origin before P1 and between
participants if the same profile must be reused.

## Consent and recording notes

Read this aloud and keep the signed or recorded agreement before starting:

- The session will be screen-recorded so timings and confusion points can be checked later.
- Only the screen is recorded, not the participant's face, unless the participant separately
  agrees to camera.
- No account, password, or personal financial information is asked for or needed. The site stores
  its portfolio only in the browser used for the session.
- Recordings and notes stay outside this repository. They are never committed. Anonymous ids
  (P1 to P5) replace names in every written record.
- The participant may stop at any time, skip any question, and ask for the recording to be
  deleted. Deletion on request is done the same day and noted in the outcome record as
  "recording deleted at participant request".
- Verbatim quotes in written outcomes are anonymised (no names, employers, or account details).

Suggested consent wording:

"I'd like to record your screen while you try a website, so I can time the tasks and review
where it confused you. I won't record your face, and I don't need any personal or account
details. Your name won't appear in any notes; you'll be P1 to P5. You can stop at any time, and
I can delete the recording whenever you ask. Are you happy for me to start?"

## Setup

- Live site: https://ashcx.github.io/sg-investing-v1/ (production data at kit preparation:
  prices through 2026-12-11; record the freshness line shown on screen if it differs).
- Screen recorder running before the participant sees the site.
- Timer visible to the moderator only. Start each task timer when the instruction is finished.
- A copy of the sample import file (appendix) available on the participant's device or via the
  file picker the participant can reach.
- No moderator help sheet on screen. The moderator does not touch the keyboard or mouse.

## Moderator script

Greeting: "Thanks for trying this. I'm testing the website, not you. There are no right answers
about you; if something is confusing, that's the website's fault and it's exactly what I need to
hear. Please say what you're thinking as you go, and if you get stuck, try to find your own way
out first. I'll only step in if you're completely stuck, and I'll note that I did."

Background (before tasks, not timed):

1. "Have you invested in shares, ETFs, or unit trusts before? What did you use?"
2. "On your phone or computer, what do you normally use for checking investments?"
3. "Have you ever used a site like this one, where you type an amount and see what it would be
   worth today?"

Rules before Task A: "I'll give you small jobs, one at a time. Work at your normal speed. When
you think you've found the answer each job asks for, say 'done' and tell me the answer out
loud. There is no time limit that matters; I'm only timing to improve the site."

Do not explain the page layout, button names, or concepts (dividends, withholding) unless the
participant asks. If asked, answer neutrally ("What do you think it might mean?") where possible;
any real explanation is help and must be recorded verbatim.

Debrief (after all tasks, not timed):

1. "Which moment was most confusing?"
2. "Was there anything you expected to see that wasn't there?"
3. "In your own words, what does the site tell you about dividends and tax?"
4. "Would you trust the number it gave you? Why or why not?"
5. "Anything else you noticed?"

## Tasks

### Task A — First result (What if?, once)

Instruction, read exactly: "Imagine you had put S$10,000 once into the Nasdaq 100 ten years
ago. Find out what it would be worth today. Say 'done' and tell me the amount when you see it."

Completion: a result headline for a one-time Nasdaq 100 investment is visible and the
participant reads out its worth. Time-to-first-result stops here.

### Task B — Monthly investing (What if?, monthly)

Instruction, read exactly: "Now imagine instead putting S$500 every month into the same
investment. Find out what that would be worth today. Say 'done' and tell me the amount when
you see it."

Completion: a monthly-mode result headline is visible and the participant reads out its worth.

### Task C — Compare

Instruction, read exactly: "Use the compare view to put Nasdaq 100, Singapore STI, and DBS
side by side. Tell me which of the three shows the highest worth today, and how much it
shows."

Completion: all three investments are in the comparison, both amounts are read back, and the
participant's stated winner matches what the page shows.

### Task D — Portfolio import

Instruction, read exactly: "Here is a small file of past entries (show the file). Add these
entries to My portfolio using the import, and tell me the total worth once they're in."

Completion: the import preview is handled (the participant confirms the import), the imported
entries appear in the list, and the participant reads out the portfolio total. Cancelling the
import and re-importing is allowed; note it. If the participant cannot use the file picker at
all, record the exact failure point and stop the task.

Not tested with fresh participants: legacy ledger migration (needs a pre-existing old ledger in
the browser, which unfamiliar participants do not have). That journey stays with its automated
and coordinator evidence.

## Outcome template (fill in verbatim; one block per participant)

Append completed blocks to `docs/sprint-evidence/sprint-24/t3.txt`. Copy participant words
exactly, including mistakes about amounts. Do not paraphrase confusion into tidy summaries.

```
Participant: P?
Date/time: 
Device/browser: 
Connection: 
Fresh profile/private window confirmed: yes/no. Site data cleared: yes/no.

Task A (first result, once):
  Start time:  End time:  Duration: __s (target median <60s across P1-P5)
  Completed unaided: yes/no.  Help given (verbatim): none / "..."
  Answer read out: "..."  Matches page: yes/no
  Confusion/errors (verbatim quotes): "..."

Task B (monthly):
  Duration: __s.  Completed unaided: yes/no.  Help given (verbatim): none / "..."
  Answer read out: "..."  Matches page: yes/no
  Confusion/errors (verbatim quotes): "..."

Task C (compare):
  Duration: __s.  Completed unaided: yes/no.  Help given (verbatim): none / "..."
  Answer read out: "..."  Matches page: yes/no
  Confusion/errors (verbatim quotes): "..."

Task D (portfolio import):
  Duration: __s.  Completed unaided: yes/no.  Help given (verbatim): none / "..."
  Total read out: "..."  Matches page: yes/no
  Confusion/errors (verbatim quotes): "..."

Debrief highlights (verbatim): "..."
Recording: kept / deleted at participant request. Stored outside repository: yes.
```

Aggregate record (coordinator fills after all five blocks):

```
Unaided completions: Task A ?/5, Task B ?/5, Task C ?/5, Task D ?/5 (target at least 4/5 each)
Time-to-first-result (Task A durations): P1 __s, P2 __s, P3 __s, P4 __s, P5 __s. Median __s (target <60s)
Targets met: yes/no per line. Misses and verbatim evidence: (link to blocks above)
```

## Appendix — sample import file for Task D

Save the following as `participant-import.csv` where the participant can reach it in the file
picker. It contains one valid cash deposit and one valid purchase, nothing else.

```csv
date,type,side,symbol,currency,shares,price,fees,cashAmount,amountSgd
2023-03-01,cash_deposit,,,SGD,,,0,10000,
2023-03-15,buy,buy,AAPL,USD,10,150,0,,
```
