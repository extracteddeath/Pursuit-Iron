# Phase 4.17 · Post-workout analysis and intelligent coaching

[168 synthetic observations](recap-cases.csv) · [live workout](live-workout.md) · [progression](progression.md) · [individual adaptation](individual-adaptation.md) · [recovery checks](recovery-optimizer.md)

Planning and isolated source review. The CSV captures observed behavior at [d4329cae](https://github.com/extracteddeath/Pursuit-Iron/blob/d4329cae634d5d021ea5c414f0b6cce6a2da8cf0/rewrite-engine/performance-records.mjs). Use the corrected expectations below for acceptance. No runtime change or device acceptance is implied.

## First fix · compare estimates only when both exist

The snapshot's metrics function initializes estimated1RM to zero. A positive load and 1–10 reps can produce a value. The compare function includes estimated1RM among ordinary numeric comparisons even if one side has no qualifying set. Both directions reproduced in isolated calls to reviewPerformanceReceipts. Separate probes using three sets of 10 versus 11 at 60 kg also reproduced the false estimate direction both ways.

| Cases | Three sets at 60 kg, same reported 2 RIR | Observed | Required interpretation |
|---|---|---|---|
| P113–P120 | 8 each → 11 each | 24 → 33 reps, 76 kg estimate → unavailable. Only reported decline is estimated1RM. Mixed trend. | Rep performance improved. Strength estimate comparison unavailable. |
| P161–P168 | 11 each → 8 each | 33 → 24 reps, unavailable → 76 kg estimate. Only reported gain is estimated1RM. Mixed trend. | Rep performance declined for this exposure. No estimated strength gain. |
| P017–P024 | 8/8/8 → 10/8/6 | First set improves, last set declines, 24 total both times. | Preserve genuine mixed evidence. A best set does not settle the whole workout. |

Gate the estimate dimension in both comparison directions on two valid estimates with the same estimator and comparable scope. Keep eligible records and rep comparisons intact. A missing estimate cannot supply a zero point in a chart, a plateau signal or an automatic load decision. Retest 10 → 11 and 11 → 10, both unavailable, and a session with one eligible set among higher-rep sets. For the latter show which set supplied the estimate. Verify current callers before assuming a live client is affected.

For this snapshot convert the load to integer hundredths of its receipt unit. A single uses actual load. For 2–10 reps round load hundredths × (30 + actual reps) / 30 to nearest integer, positive half ties up. No RIR addition. Use the best eligible set. P105 gives 62.25 × 10 → 83.00 kg estimated. Keep tested singles, estimates and training maxima distinct. An ordinary single need not represent a maximal test. Compare before display rounding. Keep high-rep performance visible even without an estimate.

## Recap the user can act on

Lead with completed work and one relevant observation. Let the lifter expand the set evidence, correct a log or dismiss the suggestion. Finishing never depends on accepting coaching.

> You completed 24 reps at 60 kg again. Your first set rose from 8 to 10 and your last fell from 8 to 6. Check the rest and order before deciding whether to change the next session.

1. Reconstruct the finished workout and latest accepted corrections from authoritative events. Preserve the original prescription, final accepted targets and actual rows separately. Use stable IDs to connect substitutions and distinguish extras. A partial, refused or unreplayed record needs an explicit coverage label. Never infer a skipped position from array order.
2. Show planned, performed, on-target, attempted, skipped, omitted and unfinished positions. Preserve actual shortfalls and their reasons. Example: four planned, one completed as written, two completed as approved replacements, one skipped, one extra. Report 3/4 original positions covered, one as written and four working sets performed. The extra cannot mask the skipped position. Show original and revised denominators after shortening. Zero planned positions gives no percentage.
3. Show each exercise's actual sequence against issued load, rep range, effort and rest. Compare matched positions with the previous eligible exposure. Report first-to-last changes alongside load changes, intent and back-off roles. Keep reported zero, unknown and estimated effort distinct. A single poor set prompts context, never a blanket deload.
4. Show direct and supporting muscle totals separately from the actual exercise and setup. Calculate direct contribution from each qualifying performed base once. Keep extensions, extra work and warm-ups separately identifiable. A base with two myo segments has one base and two segments. Do not add direct totals to a fractional view that already includes them. Report unclassified work explicitly. Record eligibility is a separate question from work performed.
5. Show original forecast, revised forecast, elapsed, known pause time and measured active time where available. Example: 72 minutes planned, 68 revised, 79 elapsed including 6 paused gives 73 unpaused, +7 elapsed versus original and +11 versus revised. Keep unpaused and measured lifting time distinct. This fits a 60–90 range but exceeds an explicitly selected 75-minute elapsed cap by four minutes. An unreliable clock makes the affected comparison unavailable. Never invent rest or setup time.
6. Offer a next action only with evidence and authority. The selected progression method issues the next target. Recheck equipment, load increments, phase, readiness and protected work before showing a concrete adjustment. Separate one-session changes from block decisions. Do not silently add missed work to the next day or undo a high-volume specialization choice.

## Records, trends and coaching policy

| Finding | Recap and next action |
|---|---|
| First verified exposure, tie or new machine | Establish a baseline or show a tie. Keep equipment, attachment, gym and unit scopes separate. A program change alone should not erase an eligible record. |
| Several improved metrics for one movement | Group into one expandable notification per workout and scope. P009 improves five metrics. Show one highlight with prior values. |
| Incomplete legacy history | Withhold all-time claims where coverage is unknown. A known unmatched receipt blocks its affected scope only. Allow a labeled session highlight. |
| Same load and reps with higher reported RIR | P041 shows an effort change without a record. Display the report and context. Never treat it as measured strength gain. |
| Missing effort, shortened work or new setup | Preserve eligible actual records. Do not extend a comparable trend using missing evidence. A session highlight need not qualify for a plateau decision. |
| Repeated comparable decline | Review local factors first, then wider evidence. Offer a reversible adjustment or keep current settings. A stable maintenance period may satisfy the goal. |
| Added volume in specialization | Show extra sets and their contribution separately. Compare the same original positions before suggesting that the increase helped. Keep user-set floors and exercise locks. |
| Missed work or early finish | Distinguish a failed effort from equipment, time, voluntary change or interruption. Review recovery and the next scheduled exposure before offering redistribution. |

Let users choose visible metrics, units, estimator visibility, record categories, notification frequency, comparison windows, program or calendar views, week start, coaching permissions and review timing. Preserve off, inherited, manual and locked choices. Unsupported settings must round trip without silently changing the method. A display filter cannot change stored evidence. Keep suggestions, automatic actions already authorized by category and approval-required changes separate. Recap viewing and dismissal write no prescriptions.

## Weekly and monthly review

- Group actual work by the chosen training calendar and zone. Keep plan weeks separate from calendar weeks. Assign one stable session date across midnight, retain actual instants for recovery and use explicit date corrections. Deduplicate reopened sessions and offline retries. A moved session cannot count as both missed and performed.
- Roll up performed positions and eligible planned positions before dividing. For 3/4 and 1/2 the combined figure is 4/6, about 66.7%, not the unweighted 62.5%. Show extras separately. Identify partial weeks, excluded sessions and incomplete history. Report comparable exposure counts alongside trends.
- Show progress toward each chosen muscle target, strength anchor, frequency goal and time preference. Separate comparable productive blocks from taper, deliberate maintenance and interruption. Never infer muscle growth, calories, recovery percentages or training effectiveness from tonnage alone.
- Offer meaningful opt-in milestones such as a first verified workout, a completed block or a scoped rep best. Respect rest days. Rebuild affected periods, previous bests, later records and coaching proposals after corrections. Compare P009 with P153 as alternative versions of workout four. Withdraw obsolete highlights without duplicating notifications or silently reversing accepted edits.

## Reproduce the matrix

Isolated Node evaluation used the snapshot's performance review and PR notification functions with their relevant metric, validity and progression-context helpers. Synthetic receipts entered directly at the pure review boundary. No real history, persistence, full snapshot replay, device or UI was exercised. In production require actual replay verification. Do not trust caller-supplied verification flags.

Each of 21 histories runs in forward and reversed input order with four coverage states. Cases within a history run full, same, other, unknown. Full supplies no unmatched receipts. Same and other supply one unmatched identity in the current or another gym respectively. Unknown sets unknownHistoricalCoverage. Use reviewPerformanceReceipts with includeStrengthEvidence true and default four exposures. Run reviewPRNotifications for w4 only.

- Use workouts w1–w4 and receipts r1–r4, completed at index × 7 days in milliseconds. Same exercise, gym, equipment instance, attachment, slot, day and plan. Foundation, double progression, three planned working sets, 6–10 reps and 2 RIR. Prior sessions each use 60 kg × 8 for three positions with 2 RIR. The CSV describes w4. All rows are performed except zero in skipped, which encodes a skipped position only. NA effort means null.
- repeat_decline uses 7/7/7 in w3. reverse_cutoff uses 11/11/11 in all three prior workouts. first supplies w4 alone. gap adds 36 days to w4, giving a 43-day interval. machine changes only the equipment instance. plan changes only the plan ID. short sets shortened true. corrected is the replacement view, never appended as a fifth workout.
- extra adds a fourth performed manual supplemental set at 60 × 8 and 2 RIR linked to the last base. flagged marks position one recordIneligible. total_reps and volume100 are independently derived **record-eligible** totals, excluding that flagged set. Its performed reps remain in the activity log. Volume is load hundredths × reps. e1rm100 is the current workout estimate in hundredths, not a previous best carried forward.
- trend uses the latest trend or fallback status. estimate_direction is the observed estimated1RM gain, decline or dash for neither. Metrics are sorted current event keys, notices counts grouped notifications and withheld counts suppressed metric events. No events is a dash. Order must not affect the result.

Independent checks covered all 168 rows for record-eligible reps, volume, estimates, ordering and notification counts. There were 44 rows with one visible group and 44 with withheld events. These are repeated test combinations, not distinct lifter achievements.

## Web and native Kotlin acceptance

Use the same versioned receipt projection and stable IDs. Compare normalized values, evidence exclusions, scope, directions, suppressed events, proposed next action and final issued target. Retain estimated and actual provenance through web storage, Kotlin serialization, offline restart and export. Separate the observed cutoff bug from the acceptance oracle.

Test partial substitution, failed zero-rep attempt, unknown RIR, supported assisted work, timed holds, mixed equipment partitions, multiple slots in one scope, unequal pairs, interrupted extensions, duplicate sync, missing receipts and stale approval. Refuse ambiguous history rather than silently awarding records. Reopen after a correction and compare incremental results with full chronological replay. Cache verified inputs by revision and invalidate dependent future comparisons and period summaries. Measure both clients independently. No speed or runtime parity claim follows from these fixtures.
