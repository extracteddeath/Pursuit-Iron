# Phase 4.5 · Fatigue and recovery

Use [44 review cases](recovery-cases.csv) with [strength](strength.md), [bodybuilding](bodybuilding.md) and [customization](customization.csv) C041, C070, C073 and C075. The first 20 expectations come from reading the engine. The remaining 24 are design proposals. The guard column adds review criteria throughout. None are app execution results.

## What the shared engine already distinguishes

At [31e04a51](https://github.com/extracteddeath/Pursuit-Iron/blob/31e04a515cd70e1b36150d42c98bf7d206fbab6d/rewrite-engine/session-readiness.mjs), session-readiness-v1 replays recent completed workouts. It uses actual completion times. The [Today controller](../../rewrite-engine/browser-training-controller.mjs) passes plan budgets and returns advice with mayAutoApply false. Keep this boundary. Acknowledging a review does not authorize a prescription change.

| Signal | Source behavior | Interpretation |
|---|---|---|
| Recent hard work | Two or more qualifying overlapping performed rows within 36 hours per planned slot. Both movements need credit of at least 0.5 for a common muscle. Reported integer RIR is at most 1 or at least 2 below the integer target. | Show the affected slot and evidence. A compound exercise can contribute to several warnings. |
| Recent discomfort | Overlapping performed row with pain marked true within 48 hours | Keep current self-report separate. Window expiry only removes this historical signal. |
| Combined stress | Systemic 60 points over 24 hours, axial 35 and lower back 30 over 36 hours by default. Both planned and recent points must be positive and their sum strictly above the configured budget. | These are engine heuristics. Never present points as a measured physiological state. |
| Muscle budget | Optional direct or fractional credit over a configured 1–72 hour window. Both sides must be positive and the total above the budget. | Full credit also appears in fractional totals. Never add the two totals together. |
| Evidence gap | Unmatched recent receipt flags incomplete history. Replay failure or more than 24 recent workouts makes the review unavailable. | Missing, unavailable and no specific signal need distinct messages. |

A performed extension can contribute to stress and hard-work overlap while only the working row contributes to recent muscle workload. For R14, show one working set plus one extension. Verify whether both should count toward the warning before changing that policy. Avoid describing them as two separate working sets.

## Decide what deserves attention

1. **Start with user intent.** Respect an active pause, current discomfort, manual controls, training priorities and explicit exclusions. Offer pause or omission for discomfort without drawing medical conclusions. Never infer readiness to resume after illness from elapsed time.
2. **Check evidence quality.** Match exercise, setup, load, reps, target and reported effort, order, rest, phase and completed positions. Explain exclusions. A skipped set, interruption, new machine or planned taper changes the comparison. Preserve disagreement between feedback and performance.
3. **Find the smallest relevant scope.** Review one slot first, then shared muscles, joints or equipment demands, then unrelated movements across sessions. A single limiting factor can affect several lifts. Treat wider decline as a reason to ask about context. Avoid labeling a cause from the pattern alone.
4. **Compare the unchanged plan.** If the user is progressing at their chosen high volume, retain it. When priorities are unmet and the user wants more work, preview a small user-selected increase with a review date. For declining performance try a reversible order, spacing or rest adjustment before cutting protected work. Respect user requests to reduce work immediately.
5. **Show the tradeoff.** Give evidence for and against, the affected dates, dose and time before and after, uncertainty, duration of change and restoration path. Offer keep, edit, accept once or apply to a named scope. Never silently weaken locks, increase effort, add pairings or shorten required rest.

### Worked comparison

H is a synthetic 16-direct-set week for target A with a protected floor of 16 and an unrelated target B. Compare the first three matched sets at fixed load, effort and rest. Use the last four comparable sessions as an illustrative baseline, with totals 24, 25, 24, 25 reps. The median is 24.5. These are examples for review, not biological thresholds.

| Follow-up | Decision |
|---|---|
| 25 and 25 with no concerns | Keep H. Spare time alone does not justify more work. |
| 21 after shorter rest, then 25 under usual conditions | Flag the changed rest. Keep the comparable 25. |
| 22 and 21 under matched conditions, B stable | Review A first. If an earlier slot is available, show displaced work. Cutting two sets requires revisiting the floor. |
| 22 and 21 with B also declining and repeated fatigue reports | Offer a wider review. Show a local adjustment and a temporary broader reduction side by side. |

For an approved volume trial, hold the comparison positions fixed. Adding two sets of eight to a matched total of 21 yields 37 total reps. The matched result remains 21. Track completion, effort, contrary evidence and user preference at the agreed review date. A mixed result stays inconclusive. Do not advance the trial automatically.

### Customization and restoration

Keep check-ins optional. Allow sleep, stress, soreness, perceived fatigue, discomfort and session preference to be entered or cleared independently. Missing and explicit zero differ. Keep raw personal notes out of shared fixtures and diagnostic exports. Allow manual programming, advice only and reviewed changes. Preserve separately authorized automation outside this review. Do not silently enable it.

Allow per-muscle or per-lift budgets where supported, protected weekly minima, optional deload controls, a temporary scope and an expiry. Keep program-required recovery distinguishable from an optional suggestion. Explain unsupported choices and retain the editable draft. A one-session change expires after that occurrence. A multi-session reduction stores its approved starting prescription, affected IDs, effective dates and exit rule.

After missed training offer skip, move or a user-requested return plan. Recheck adjacent dates, equipment, calendar, direct targets and caps. Never compress missed work into the next day by default. Restore from the productive reference after reviewing current constraints and intervening edits. Preserve actual history. A temporary 16 → 12 reduction must not become 12 → 9 on renewal.

## Fixture definitions

- Use valid replayable finished snapshots, unique IDs and stable catalog entries except where a case deliberately breaks a precondition. Isolate each named signal. Default overlap examples use two hard performed working rows at RIR 1, 12 hours old, with shared credit 1. Use integer milliseconds and a fixed evaluation instant. R10 can use six recent rows of 6 points plus one of 0.01.
- M uses two planned direct sets, two recent direct working sets and three recent supporting working sets at credit 0.5 within 24 hours. One full set is 1,000 milli-sets. Direct gives 2,000 + 2,000. Fractional gives 2,000 + 3,500. Run each budget independently.
- T is an 84-minute session including all setup and transitions. Two extra 210-second rest intervals add 420 seconds. The result is 91 minutes. Preserve a 60–90 range separately from exact 75. Revalidate every affected week.

## Web and Android verification

Use identical serialized inputs, clock, policy, catalog and revisions on web and the JS engine packaged by Kotlin. Keep decisions in the shared engine. Verify each app can set, clear, save and reopen the same options. Trace C070 through Builder, saved preferences, Today, start and logger. A missing control must not appear as a user opt-out.

Compare status, reason, affected IDs, signal kinds, evidence counts, credit units, time margins and proposal scope. Show a concrete explanation such as “One working set and one extension overlapped this exercise in the last 36 hours. Review today’s options.” Never convert absence of warnings into a recovery percentage.

Cache replayed rows by immutable history and catalog revision. Evaluate elapsed windows at read time or expire at the first instant after an inclusive boundary. Include the 72-hour receipt and workout windows. Invalidate after correction, feedback changes, gym changes, new plans or clock rollback. Check cached versus full decisions including unchanged workspace revisions. Keep history replay bounded and surface unavailable results.

Preview and decline leave the prescription unchanged. Revalidate scope and evidence before accepting. Persist the returned envelope before showing success. Test offline restart, failed writes, idempotent retry, correction and Undo. Record engine and app revisions, case ID, first difference and evidence in the existing register. Separate source expectations, shared execution and each host's observed behavior.
