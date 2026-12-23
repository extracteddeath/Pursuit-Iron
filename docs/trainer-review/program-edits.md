# Phase 4.15 · Program editing and reoptimization

[200 edit cases](edit-cases.csv) use the synthetic [optimizer candidates](optimizer-cases.csv). Read alongside [customization](customization.csv), [weekly optimization](weekly-optimizer.md), [recovery](recovery-optimizer.md) and [individual adaptation](individual-adaptation.md). Proposed behavior and reference arithmetic only.

## What the lifter should see

A lifter moves four leg press sets from day three to day four. They explicitly allow eight exercises and up to 38 working sets on a day, with an exact 85-minute limit. The new weekly distribution is 9 + 4 direct quad sets. The edited weeks have different prescriptions.

| W07 with flex85 | Longest session | Margin | Decision |
|---|---:|---:|---|
| Week 1 | 84:55 | +5 s | Fits the modeled cap |
| Week 2 | 85:10 | −10 s | Exceeds the cap |
| Weeks 3 and 4 | 83:05 | +115 s | Fits the modeled cap |
| Whole block | 85:10 | −10 s | Do not apply the batch |

> Moving leg press fits this week. In week two, day four would run about 10 seconds over your limit. You can keep the change for this week or preview a swap with cable triceps across all four weeks.

Show both options only when permitted. An isolated edit does not fix other existing overages. W00 already exceeds 85 minutes on day three in every week. Identify unchanged problems separately and do not mark the entire program compliant. Five seconds is a model margin, never a promise about finish time. Keep any user-selected buffer visible.

W40 makes both moves together. Its longest workout is 84:30 across the block. It keeps all four core exposures. W08 sends machine crunch back instead and drops core frequency to three despite unchanged weekly core sets. W55 moves pendulum squat instead of leg press. A locked leg press permits W55 under the example rules, but changing the exercise requires separate consent. When cable triceps is locked in place, neither W40 nor W55 is available.

## Editing contract

1. Capture a stable occurrence, slot and set identity, original recipe, explicit overrides, ordered dependencies and relevant revisions. Identify the user's exact changes separately from suggestions. Show scope before saving. Offer remaining unperformed work, one occurrence, selected dates, remaining block or future template as applicable. Editing a template never rewrites completed work. Show any active session separately.
2. Generate the requested edit first. Compare unchanged, edited and optional repaired versions from the same base. Preserve a manual choice through Refresh, Optimize, phase changes and renewal within its scope. Leave unrelated fields editable. Removing an override restores its parent. Distinguish zero, missing, disabled, automatic and explicitly locked.
3. Recompute only the affected visits, execution groups, day timelines, direct and supporting muscle totals, training dates, neighboring recovery intervals, equipment requirements, progression inputs and downstream phase dependencies. Count an active session's completed work once plus its remaining forecast. Report changed and unchanged shortfalls. Recheck a complete reconstruction before commit.
4. Present day and weekly changes, affected dates, displaced exercises, changes to earned targets and what stays protected. Show the earliest failure and all other conflicts. Keep an infeasible draft editable. Let the user change an authored constraint explicitly. Never silently relax a cap, shorten rest, break a pair, remove sets or select a different split.
5. Reoptimization may change only permitted fields. First try an authorized reorder or redistribution preserving dose. Offer an equivalent available setup, a different date or a scoped dose adjustment only if it serves the stated goal. Rank by the user's priorities and disruption. When the request is to increase volume, a redistribution alone cannot satisfy it. Return an unchanged result with reasons when no proposal improves the requested outcome.

## Edit-specific checks

| Edit | Preserve and recalculate | Acceptance example |
|---|---|---|
| Add, duplicate, move or remove | Stable IDs for moves, new IDs for copies, scoped exclusions and group references | Delete one duplicate by ID. Refresh must not resurrect that removed occurrence or erase its sibling. |
| Change training days or split | Map old occurrences to proposed dates, show unmapped work, strength exposures and day order | Five days to four after two completed workouts keeps both dated receipts. Preview only future redistribution. A fifth day added later need not become mandatory. |
| Change priorities or muscle targets | Separate direct sets, supporting work, frequency, high-volume floors and protected lifts | Raising a target by two direct sets must show the actual target gain, other muscle effects and any unresolved deficit. |
| Change sets, reps, load, rest, effort or method | Preserve manual fields, phase-specific rules, earned history and compatible set positions | Changing an accessory rep range cannot reset a main lift. Preview a method transition using its own rules. Never invent a completed exposure. |
| Switch gym, machine, attachment or bar | Reprice setup, units, available increments, stock and comparable load history | A known station with unknown available loads prompts a load check. An absent station requires another setup. Do not copy stack numbers across machines. |
| Pair, unpair or add techniques | Rebuild execution order, rest, transitions and extension links | Pair 4 and 2 sets sequentially. Preserve all six working positions, two unmatched positions and any valid final-set extension. Reject an orphan extension or offer explicit reassignment. |
| Edit mid-session | Freeze completed positions and active timer evidence | After one of four sets, replace only three. Log one original and three replacements. Tomorrow's template stays unchanged unless separately requested. |
| Change an active experiment | Keep original comparison, mark changed conditions and recompute affected windows | A new attachment can invalidate a comparison. Preserve accepted manual changes and withdraw obsolete suggestions. |

## Reproduce the 200 reference cases

Join W07, W08, W40 and W55 to weeks 1–4. Test each individual week and the entire four-week block under ten profiles. Each starts from W00. The scope is future work with no completed positions. These are isolated edit checks. Assume other requirements, including day intent, stock, both recovery neighbors and strength constraints, have passed unless specified. The earlier optimizer's optional reserve is off. No maximum here is a general training prescription.

| Profile | Test rule |
|---|---|
| range60_90 | Preserve the selected range. Use 5,400 seconds as its upper bound for this fixture. No midpoint conversion or padding. |
| exact75, exact85 | Use 4,500 or 5,100 seconds only because the test explicitly selects that cap. |
| flex85 | Exact 85 minutes with eight visits and 38 working sets permitted per day. |
| lock_press, lock_return | Lock the location of leg press or cable triceps respectively. |
| no_cross | Prohibit moving quad work onto day four. |
| no_pendulum | Day four lacks the pendulum machine. |
| deferred_load | The moved quad station exists but requires confirmation of available loads before this fixture allows application. A draft remains available. |
| stale | Plan revision changed after preview. Discard approval and rebuild. |

Unless overridden, use range60_90, seven visits and 34 working sets per day, and four direct core dates per week. W07 adds an eighth visit. The swaps preserve visit counts. Take the largest day seconds and set count across the selected rows, the fewest nonzero core dates in any selected week and the signed cap minus peak seconds. A zero margin passes. List over-limit weeks in ascending order. Pipe separates values and a dash denotes none.

Record conflicts in time, visits, sets, core, lock, scope, equipment order. Stale takes precedence and any listed diagnostics describe only the old preview. Otherwise a conflict blocks the batch, then unresolved load requires confirmation, otherwise the edit is eligible for review. A confirmation changes inputs and requires a fresh check. All previews have zero plan writes. The apply_writes column assumes one explicit approval of the exact eligible proposal and counts logical plan commits.

Expected totals are 43 eligible, 127 blocked, 10 awaiting load confirmation and 20 stale. These deliberately overlapping examples do not estimate user success rates.

## Cross-platform acceptance and Undo

Use the same versioned edit request, stable ID mappings, normalized seconds, reason codes and ordered changes on web and Kotlin. Compare the issued workout and persisted recipe as well as the preview. Keep unsupported fields intact and decline an unsupported operation with an explanation.

| Sequence | Required outcome |
|---|---|
| Preview twice, cancel, reopen | Zero plan changes. Draft storage stays separate. |
| Apply W40 for one occurrence, retry after a lost acknowledgement | One logical commit for the same operation ID and payload. Reject ID reuse with changed content. Future occurrences retain their original locations. |
| Apply a batch with an invalid final operation | Zero partial writes. Preserve the draft and identify the failing operation. |
| Change stock, receipt, policy, lock or calendar after preview | Revalidate dependent revisions. Never apply a stale approval to a changed result. |
| Crash during save, reopen offline | Recover either the full prior state or the full committed edit with its Undo record. Never expose half a swap. |
| Reopen and Undo before training | Restore both locations, group order, overrides and prior recipe. Rebuild derived totals. Repeated Undo is a no-op. |
| Complete a moved exercise, then Undo | Preserve its receipt. Preview a future-only reversal and recalculate remaining volume. Never schedule a duplicate to recreate the old plan. |
| Edit an unrelated note, then Undo | Preserve the note. If a later edit touches the same prescription, offer conflict review instead of overwriting it. |
| Reapply Refresh or Optimize after acceptance | Preserve approved scope and manual choices. A semantic no-op creates no new revision or Undo entry. |

Measure incremental versus full replay across all scopes, including changed calendars and prior-week receipts. Record mismatches, work visited and cold and warm latency separately for each host. Reference cases cover decisions and timing. They do not verify persistence, UI performance or runtime parity.
