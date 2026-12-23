# Phase 4.14 · Individual adaptation across training cycles

[96 synthetic cases](adaptation-cases.csv) extend [progression](progression.md), [recovery checks](recovery-optimizer.md) and [weekly optimization](weekly-optimizer.md). Proposed review behavior only. The selected progression method still issues the next prescription. This review asks whether a specific experiment deserves repeating or retaining. It cannot override a miss, pause, readiness warning, lock or time limit.

## A decision the lifter can inspect

Suppose an advanced lifter wants better rep performance on one accessory while preserving a strength anchor. Move the accessory earlier for two observation windows. Keep weekly sets, machine, load, rest, effort target and technique fixed. Track the displaced work too.

> Your usual three sets totaled a median of 25 reps. With the earlier position, the next two groups of four sessions reached 26.5 and 27. The protected lift met its target. Keep the earlier position next block, try it again, or restore the original order?

This is an observed association. The two later windows share a baseline and training can improve over time. Neither causality nor muscle growth follows from the comparison. Show the range and individual observations, including unusually poor sessions. A separate review remains available for a single concerning observation.

For A069 the third repeat total was corrected from 27 to 21. The window changed from 24, 26, 27, 27 to 24, 26, 21, 27. Its median fell from 26.5 to 25. Withdraw the unaccepted suggestion. Keep both receipt revisions in history, count the corrected entry once and mark the comparison mixed. If already accepted, show a fresh review without silently undoing the user's choice.

## What to learn and what to protect

| User question | Compare | Decision boundary |
|---|---|---|
| Is this weekly volume working for me? | Direct and supporting sets separately, completed work, effort, performance and user feedback by muscle and phase | Show the observed dose range and how often it was completed. Preserve productive high volume. Never infer a personal maximum or a growth rate from set counts. |
| Would another exposure help? | Same weekly dose and roles distributed over different dates | Check both neighboring weeks, displacement and actual attendance. Treat W40 and W55 as combined changes if order also changed. |
| Should I add specialization work? | Requested priority versus achieved direct work and protected nonpriority floors | Preview a user-sized increment only when wanted and feasible. Compare the original matched sets separately from extra work. Expire the trial at its named boundary. |
| Which rep range suits this goal? | Within-range progress, earned steps, effort, completion and preference | Do not compare raw rep totals across ranges. If there is no shared outcome, show separate histories and let preference decide. |
| Is this progression too slow? | Eligible exposures between earned steps, actual stock and method rules | Separate equipment ceilings, interrupted runs and ongoing intervals from repeated matched stalls. A flat maintenance block can satisfy its goal. |
| Would more rest or earlier placement help? | Vary one factor. Track downstream performance and total elapsed time | Preserve required rest and order locks. Reprice the full day under the selected range or explicit cap. No inferred 75-minute limit. |
| Should the next cycle repeat a method? | Same goal, phase, exercise setup and comparable positions in prior productive blocks | Show prior and current evidence separately. Separate tested strength, estimated strength and hypertrophy goals. Keep peak, taper and return blocks distinct. |
| What happens after a break? | Last comparable history alongside fresh return observations | Preserve previous records. Let the user confirm comparability or start a new baseline. Do not treat missed dates as zero reps. |

Record the question, outcome, eligible positions, one intended change, protected outcomes, original plan revision, boundaries and decision rule before the trial. If a compound change is intentional, review the package as a whole. Never attribute its result to one component. Allow the user to keep a preferred setup regardless of the performance comparison.

## Reproduce the matrix

The example tests earlier accessory placement. Each pipe-delimited integer is the sum of reps across the same three working positions in a separate session. Baseline, trial and repeat are consecutive disjoint windows of four observations. Repeat continues the changed order. Values and thresholds are synthetic, editable test settings. They do not establish statistical confidence.

1. Resolve the effective receipt revision first. A missing entry is NA. For setup or effort, position three **in the repeat window** is a different machine or effort condition. Exclude that session and display why. No backfilling from older successes. The revision case already contains the corrected value.
2. For each complete window, sort numerically and add the middle two values. Subtract the baseline sum from each follow-up sum. The delta columns store twice the change in median reps. A value of 3 means +1.5 reps. Return NA for an incomplete window. The eligibility column counts matching sessions before contextual vetoes.
3. Apply policy first. Off returns disabled and creates no learning records. Paused returns frozen and preserves the last snapshot. Declined suppresses this same proposal until the chosen review boundary. Numerical columns remain independent test annotations even when learning is off. Do not compute or persist them in disabled mode.
4. For remaining policies, break starts a new comparison (rebaseline), simultaneous changes block single-factor attribution (confounded), fewer than four comparable repeat sessions yield incomplete, and a missed protected lift target yields tradeoff. The anchor case uses a supplied failure flag. In production link it to its prescription and receipt. Missing required anchor evidence also prevents a positive recommendation.
5. For two deltas each at least +2, offer_review unless the order is locked, then return protected. Two deltas each at most −2 give review_decline. Both strictly inside those bounds give hold. All other patterns give mixed. A decline invites inspection of setup, performance and recovery. It never orders a reduction. A lock still applies to every outcome.
6. Advice and auto_minor both require review for a persistent change to exercise order across blocks. Every fixture expects zero plan writes during evaluation. All ordinary user edits remain available. Do not extend this example's permissions to unrelated coaching actions.

The 16 histories under six policies produce 96 rows. In advice mode three histories invite review of an improvement, two hold, four are mixed, three lack evidence and one each flags decline, protected-lift cost, interruption or multiple changes. A075 shows how a single high outlier in each window raises the average while leaving both medians unchanged.

## Controls, persistence and runtime checks

- Let users inspect, pause, resume, exclude a session from learning, adjust the window or threshold, or reset one inferred preference, one lift, one muscle or all learned recommendations. Show the effective scope and inherited setting. Preserve explicit preferences, manual prescriptions and training logs. A reset starts a new learning boundary so replay cannot silently recreate a deleted inference. Reusing older history requires a deliberate choice.
- Treat uncertainty as evidence coverage. Show eligible and excluded counts, reasons, date range, current goal and conflicting observations. Do not display invented confidence percentages. Track preference separately from performance. A declined proposal is not a failed workout.
- Keep a local index by goal, phase, exercise variant, equipment instance, load basis and matched positions. Keep the experimental factor outside the equality key and store its original and trial values. Include resolved policy, trial ID and revisions in cache identity. Recompute affected windows and dependent summaries after correction. Verify against full replay, including out-of-order receipt arrival and duplicate sync.
- Exchange stable IDs, integer deltas, missing values, reason codes, protected outcomes, source revisions and approval scope across web and Kotlin. Parse NA as missing. Normalize receipt order by occurrence time then stable ID after resolving revisions. Reject conflicting revisions rather than letting arrival order decide. Preserve unsupported settings on round trip and decline unsupported automatic actions.
- Replay all rows on each host. Also test A003 → A039 after a setup correction, the A069 before/after edit, pause and cold reopen, reset and sync from an older device, a changed gym after preview, and a time range of 60–90 versus an explicit 75-minute cap. For an 80-minute day only the latter exceeds its upper limit. Compare explanations, affected dates, locked fields, issued prescription and durable writes.
- On explicit acceptance, revalidate the current schedule, gym, recovery evidence and permissions. Save once, support offline reopen and Undo, and retain later completed work. If a newer edit conflicts, show the difference and request a new decision.

The matrix was generated and independently checked as reference data. Host execution, persistence and training outcomes remain unverified.
