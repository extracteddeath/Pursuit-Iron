# Phase 4.16 · Intelligent live workout management

Use [132 timing cases](live-cases.csv), [program edits](program-edits.md), [recovery](recovery-optimizer.md), [progression](progression.md) and [customization C055–C069](customization.csv). Proposed acceptance criteria. This review does not change a running workout.

## First integration priority · preserve the actual set

At [shared snapshot d4329cae](https://github.com/extracteddeath/Pursuit-Iron/blob/d4329cae634d5d021ea5c414f0b6cce6a2da8cf0/rewrite-engine/shared-host.mjs), recordWorkout builds per-slot queues after filtering for finite nonnegative loads and positive integer reps. It shifts the next entry onto a pending working row. Missing integer RIR falls back to target RIR or 2 with rirSource set to reported. A missing middle position can therefore shift a later set forward if only performed rows reach this path. This finding concerns that batch helper. Verify actual caller paths on each current host before declaring an app-wide defect.

- Send explicit performed, attempted, skipped, omitted and pending states keyed by issued row ID. Keep failed zero-rep attempts distinct from absent entries. Never manufacture a performed rep to satisfy a serializer. If an event cannot be represented, retain a recoverable draft and explain what needs resolving.
- Preserve original value, unit, load basis, effort source and measurement type. A reported zero RIR is valid. Missing RIR stays unknown. Keep an editable estimate separate from both the prescription and reported result. Do not use an invented value for progression or readiness. Test per-hand, total, assisted, bodyweight, timed and distance work.
- Reuse [session-runtime review and replay](https://github.com/extracteddeath/Pursuit-Iron/blob/d4329cae634d5d021ea5c414f0b6cce6a2da8cf0/rewrite-engine/session-runtime.mjs) for supported changes. Trace reviewManualWarmupChange, reviewRemainingWorkingLoad, reviewLiveExerciseOrder, reviewLiveSequence, reviewLiveSetAddition, reviewLiveSubstitution, reduceWorkout, workoutReceipts and restoreWorkout through each client. A review function alone does not prove mounted support.

## Decision loop

Read the latest issued workout, accepted changes, completed positions, timers, inventory and available time. Save what the user did first. Recalculate pending rows only. Explain the evidence, proposed change, affected rows, forecast and expiry. Keep ordinary logging available when advice is unavailable. Revalidate before applying. Session changes expire with the workout. A future change needs a distinct [program edit](program-edits.md).

| Situation | Response to offer | Preserve |
|---|---|---|
| First exposure | Confirm equipment, unit, load basis and available increments. Offer calibration or a manual starting load. Reuse today's confirmed stock where compatible. | Unknown stock differs from absent equipment. Never persist a temporary inventory change to the gym without approval. |
| Warm-up | Show an editable ramp from the selected working load and available stock. Allow manual rows, omission, extra practice and independent rest. Reprice if the target changes. | Completed warm-ups and elapsed time. No direct working-set credit. Do not generate duplicate rounded loads silently. |
| First set on target | Continue the issued method with no interruption. | Actual reps and effort, planned target and any discrepancy. |
| Easier than intended | Check setup, effort source, prior rows and permitted increments. Offer an in-range rep adjustment or a supported next load for eligible pending sets. | Manual targets, top-set and back-off relationships, effort ceiling and method-specific load rules. One easy set does not earn a permanent increase. |
| Harder than intended or missed reps | Check changed rest, order and equipment. Offer additional rest, a supported reduction, fewer pending reps or stopping the movement. | Distinguish a performed shortfall, failed attempt, voluntary skip and interruption. Do not replay a missed set as successful. |
| Active discomfort or pause | Suppress automatic increases. Expose pause, omit and end controls. | Explicit user report and any unresolved review. A timer expiring cannot authorize a restart. |
| Station occupied | Offer waiting, an eligible reorder, temporary replacement or omission. Reprice setup and affected pair deadlines. | Previous equipment identity and actual history. After one of four rows, preserve one original and three replacement positions if supported. Otherwise offer a reviewed remaining-work edit. |
| More or less work requested | Preview adding, removing or moving pending sets with changes to time, muscle totals, extension eligibility and neighboring sessions. | High-volume and specialization goals. Extra time alone never adds a set. Reassign a final-set technique only with review. |
| Pairing change | Support no pair, sequential or alternating where supported, unequal tails, partner change and unpair. Show new order and both recovery clocks. | No automatic pairing when disabled. Preserve elapsed recovery. A locked or unsupported combination needs an explicit alternative. |
| Advanced technique | Keep the working base plus ordered drop, myo-rep, partial, cluster or rest-pause segments with individual loads, reps, rest and stopping rules. | Activation is optional unless locked. Finish or abandon an active segment explicitly. Never pool extension reps into the base or duplicate working-set credit. |

Allow manual, suggestion-only and separately authorized automatic actions by category. Load authority cannot authorize a set cut or a pairing. Preserve per-set, exercise, session, block and program overrides, pinned notes, temporary notes, explicit zero, off and inherited defaults. Retain unsupported choices through a round trip and explain any action the host cannot perform. Always offer keep, edit or decline for a suggestion.

## Time pressure with a running clock

Keep the selected duration range, optional explicit cap, today's deadline and any user-defined reserve separate. Selecting 60–90 minutes never implies a 75-minute deadline. Show the source of the binding limit. A user-entered remaining budget already excludes time spent. Never subtract that time twice. A fixed departure deadline continues during pauses even when a training stopwatch is paused.

Project an ordered timeline from now. Charge unfinished setup, active work, transitions, extension intervals and outstanding waits. The earliest legal start is the later of arrival and each applicable recovery deadline. Do not charge overlapping rest twice. Preserve authored priority sets and required rest. Show optional cuts in the user's chosen order, then alternatives such as a revised deadline or ending early. Never mark omitted sets as failures or silently move them to tomorrow.

### Reproduce the CSV

All values are synthetic integer seconds. These are projected schedules for already authorized orders. Neither pairing nor technique compatibility is inferred. The example uses a reserved pair of stations and one clock domain.

- A1 just ended at time zero. The athlete is still at A when the review opens at elapsed 0, 65 or 135. A2 and A3 take 40 each. Require 120 from each A finish to the next A start. B1 and B2 take 30 each with 90 between finish and next start. Each A/B switch costs 10. Both setups are complete. No terminal rest.
- Straight order after A1 is A2, A3, B1, B2. Paired order is B1, A2, B2, A3. A3 is the unequal tail. Compare these as separate choices. Check actual grouping rules before offering either.
- Optional A3 extension immediately follows its base. Drop takes 10 + 25. Myo has two segments each with 15 rest + 15 work. Partials take 5 + 15. None takes zero. Optional finisher C is one working set after all other work, with 50 setup including transfer and 40 active.
- A2 and A3 start columns are offsets from A1 completion with no extension before them. Forecast durations start at review time. Base includes all four pending A/B working rows. Add the extension for with_extension_s and another 90 for full_s. Test equality and one second below each distinct duration. Four boundaries when no extension exists and six otherwise give 132 unique cases.
- The example protects A and B and gives the extension priority over C. Choose the largest fitting prefix of base, extension, C. Omit counts are proposed changes only. A dash means no authorized shortening fits. If the user locks C or reverses priorities, regenerate the options. Never split an extension already in progress.

L106 opens 65 seconds after A1. B1 runs from 75 to 105. Return to A by 115 and wait five seconds. A2 runs 120–160, B2 runs 170–200 and A3 runs 280–320. Both rest requirements hold. From review time the base costs 255 seconds, the two myo segments bring it to 315 and C brings it to 405. With 315 seconds left, offer to omit C only. At 314 seconds offer to omit C and both optional segments. At 254 seconds ask for a decision because the protected work alone exceeds the limit.

## Shared web and Kotlin replay checks

Use a versioned record with workout, occurrence, slot, row, segment and operation IDs, expected revisions, original and effective targets, actual values, units and sources, event time, deadline, authority, scope and reason. Preserve raw precision across display conversions. Compare normalized decisions, issued rows, receipts and restored state. The same cases apply to a shared JS engine hosted by Kotlin or an independent implementation.

| Sequence | Expected result |
|---|---|
| Log A1, skip A2, log A3 with zero RIR | A3 stays A3. A2 remains skipped. Repeat with absent effort and with an estimate. Neither becomes reported. |
| Confirm stock, change station after preview, accept old suggestion | Refuse stale load advice. Keep completed sets. Request only missing inventory for the new setup. |
| Correct A1 reps while its timer runs | Recompute affected advice once. Do not restart rest unless the completion time was corrected. Invalidate old approvals. |
| Reopen L106 at time 115 after B1 | Restore five seconds until A2, not another 120. Reopen after expiry with zero remaining. Suppress duplicate notifications. |
| Lose clock continuity after reboot | Reconcile a persisted deadline with trusted timestamps. If ambiguous, expose timer recovery and keep actual rows. Never infer a completed set from elapsed time. |
| Interrupt after first myo segment | Restore the same parent and one completed segment. Resume or end the remaining segment. Exactly one base contributes to working volume. |
| Unpair after B1 or remove an optional tail | Preserve performed IDs, recompute pending order and rest, prevent orphan segments and show any required confirmation. |
| Approve twice after lost acknowledgement | One logical edit. Refuse conflicting payloads under the same ID. A preview makes zero durable workout changes. |
| Undo before and after performing a replacement | Restore pending rows when possible. Preserve performed replacements and preview the remaining reversal after work begins. |
| Finish early, reopen offline, sync twice | One completion receipt. Distinguish attempted, completed, skipped, omitted and unfinished work. No permanent template change. Progression consumes only compatible evidence. |

Run the CSV on both clients with independent full-timeline replay. Repeat with a locked finisher, disabled pairings, an active extension and stale revisions outside the fixed matrix. Cache only unchanged schedule prefixes and invalidate dependent deadlines after edits. Measure logging and reopen latency separately. Reference arithmetic does not establish runtime compatibility, device behavior or training outcomes.
