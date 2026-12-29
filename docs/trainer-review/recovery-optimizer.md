# Phase 4.13 · Recovery checks for the weekly optimizer

Use [weekly optimization](weekly-optimizer.md), [the calendar matrix](recovery-optimizer-cases.csv) and [session readiness](recovery.md) together. This proposal connects planned work to performed work. The calculations test scheduling semantics only. No physiological recovery interval is assumed.

## What changes the recommendation

W40 moves leg press and W55 moves pendulum squat to day four. Both send cable triceps to day three. Each preserves 13 direct quad sets as 9 + 4 and leaves at least 330 seconds under the example 90-minute ceiling. Neither earns automatic approval. Keep W00 available. If two exposures are required and no eligible schedule exists, label W00 as missing that goal and show the conflict.

Consider Monday, Tuesday, Wednesday and Friday at the same hour in week one. Wednesday takes an estimated 84 minutes 30 seconds. Friday starts 48 hours after Wednesday starts, leaving 46 hours 35 minutes 30 seconds after Wednesday ends. A 48-hour start rule passes. A 48-hour end rule misses by 1 hour 24 minutes 30 seconds. If Saturday is available, preview moving Friday to Saturday, then check every affected exposure again. Changing machines alone cannot fix this gap.

### Reference results

All 35 ordered selections of four distinct weekdays from seven, repeated at the same time in a fixed offset zone. Each calendar is tested with both actions and all four weeks of [day costs](optimizer-cases.csv). Only direct quad spacing is screened here. The illustrative thresholds are test inputs, never defaults.

| Authored minimum | Measurement | Calendars passing out of 35 | Rows passing out of 280 | Forward conflicts | Next week conflicts |
|---|---|---:|---:|---:|---:|
| 48 h | Start to start | 15 | 120 | 160 | 0 |
| 48 h | Session end to start | 5 | 40 | 240 | 0 |
| 72 h | Start to start | 5 | 40 | 240 | 0 |
| 72 h | Session end to start | 0 | 0 | 272 | 8 |

For Monday, Tuesday, Wednesday and Sunday, the 72-hour end rule passes Wednesday to Sunday but fails Sunday to next Wednesday. A check that stops on Sunday incorrectly accepts all eight versions of that calendar. At two exposures per repeating seven days, two 72-hour gaps plus both sessions could fit with different times of day. The zero above applies only to the enumerated menu.

### Reproduce the matrix

- Join action and week to W40 or W55. Read day three and four seconds from the third and fourth positions. Days 1 through 7 denote Monday through Sunday. For the last week assume another identical calendar solely for boundary testing. In a finite program use the actual successor or indicate that it is unknown.
- Forward start seconds equal (fourth weekday minus third weekday) × 86400. Wrap start seconds equal 604800 minus forward start seconds. For rest columns subtract day three duration from forward and day four duration from wrap. Session end is a conservative scheduling proxy for the end of muscle work. Keep exact exercise timestamps a separate optional measurement.
- Each outcome is pass when both gaps meet or exceed the threshold in seconds. Otherwise report forward or wrap. In production retain all violations. Check equality and one second on either side before display rounding. The reference was cross-checked with a second enumeration comparing timestamps directly.

## Proposed decision sequence

1. Resolve the user's scope. Preserve explicit locks, manual sessions, unavailable days, high-volume floors, priority order, gym, methods, pairings, stable versus rotating weeks and phase-specific anchors. Let users choose off, advisory or required spacing, the measurement basis, minimum, muscle or lift, qualifying effort and whether supporting work counts. Display inherited values and their sources. A missing setting cannot create a mandatory gap. Keep the 60–90 preference separate from a deliberately selected 75-minute cap.
2. Build a timeline of actual completed work, active work and planned visits. Replace a planned occurrence with its matched receipt once. Keep skipped and partial work distinct. Use local dates for availability and actual elapsed seconds for spacing. Store zone, offset and revision. Resolve ambiguous local times before approval. Missing timestamps yield unknown for the affected check. Never silently switch from end to start.
3. Compute direct sets and supporting credit separately. Record exercise, setup, role, order, rest, effort, extension, loading and stress dimensions. Count a working set once even when it contributes to multiple views. Preserve the distinction between a base set and a drop, myo-rep or partial extension. Check both moves, including the return exercise against nearby pressing, lower-body work against protected strength practice, and shared back or axial demands across otherwise unrelated days. Use catalog evidence. Unknown demand stays unknown.
4. Check both neighbors of each affected occurrence including weeks, phase transitions, reschedules and the prior completed workout. Recheck unchanged neighbors made adjacent by a removal. Price actual setup, warm-up, execution, transitions, required rest and group timing. Recheck time, stock and permissions after repositioning. A hard conflict excludes the proposal. An unresolved required check blocks automatic selection. Advisory conflicts remain visible and editable.
5. Compare eligible changes with keeping the plan. Protect the highest ranked goal first. Prefer the least disruption that actually improves that goal. Offer a position change, alternative date, compatible exercise, redistribution or explicitly scoped dose change. Explain the cost of each. If W40 and W55 tie on spacing, use equipment availability, training continuity and explicit preference. Keep both visible when neither has a demonstrated advantage.
6. At issuance run the existing readiness review against real receipts. Keep advice separate from authority to edit. An accepted schedule never certifies future readiness. Surface conflicting evidence and let the user keep, edit, defer, decline or approve a named change.

## Performance and recovery review cases

Use the matched-set comparison in Phase 4.5. These expected decisions are design cases separate from the CSV. Expose comparison window, effort tolerance, exercise equivalence, minimum evidence, review date and protected dose for editing. Show excluded observations and why. No universal score or maximum weekly volume is required.

| Case | Observed change | Expected review |
|---|---|---|
| R01 | High-volume specialization progressing at the selected dose | Keep the dose. Do not trim solely for crossing a template value. |
| R02 | Progress stable, target below requested dose, user wants more | Preview the requested increment on an eligible day. Reprice rest, nearby work and next week. Show a review date. |
| R03 | One weak exposure after a shorter rest, normal next exposure | Flag the changed condition. Keep baseline and progression history. |
| R04 | Repeated comparable decline in one movement after reordering | Offer restoring its position first. Show the displaced movement and compare under matched conditions. |
| R05 | Several declining presses share triceps work, unrelated lifts stable | Review the moved cable work and pressing together before suggesting any wider reduction. |
| R06 | Unrelated lifts repeatedly decline with reported fatigue | Offer a broader review, optional maintenance or deload. Show duration, protected lifts and return conditions. Avoid assigning a cause. |
| R07 | Peak or taper deliberately reduces accessory sets | Compare with the phase prescription. Do not fill freed time or classify planned volume loss as regression. |
| R08 | Added drop set, unchanged base sets | Preserve the direct-set count. Recompute duration and applicable stress. Show extension evidence separately. |
| R09 | New machine, changed load scale or missing effort | Retain the log. Flag comparison limits and request calibration where needed. No fabricated strength loss. |
| R10 | Current discomfort or active pause despite a passing calendar | Surface the user's report and pause or omission controls. No automatic restart based on elapsed time. |
| R11 | User requests immediate reduction with a locked floor | Preview a scoped override, require explicit resolution and preserve the original for restoration. |
| R12 | Temporary deload ends after a manual edit | Rebuild from the protected baseline plus subsequent edits. Show conflicts and require renewed review before restoring disputed fields. |

## Shared web and Kotlin acceptance

Use one versioned fixture and the same stable identifiers on web and Kotlin. The packaged shared engine and any independent implementation should emit identical normalized decisions. Keep display formatting in the host. Preserve unsupported fields on round trip and refuse unsupported required rules.

- Inputs include occurrence IDs, revisions for plan, receipts, calendar, equipment, catalog and policy, ordered instants, duration source, scope and consent. Outputs include candidate and rule IDs, both neighbor IDs, measurement basis, actual and required seconds, signed margin, evidence status, reason codes, proposed changes and authorization state. Distinguish projected from observed intervals.
- Index ordered occurrences by affected target and shared demand. Recompute changed edges, dependent stress windows and affected phase totals. Compare with full replay after add, remove, correction, skip, reschedule, restored backup and Undo. Invalidate when the gym, zone, day order, timing policy or training evidence changes.
- Replay all 280 rows and 1,120 outcomes on both hosts. Add a spring offset change with 47 elapsed hours between nominally two-day-apart starts, a fall change with 49, a late completion, unknown end time, a shifted next week, a one-second boundary miss, a locked return exercise and a changed plan after preview. Verify the actual issued workout.
- Preview and declined proposals write nothing to the plan. On approval revalidate, save once, reopen offline and verify exact Undo without losing later receipts. Confirm that a temporary substitution expires and a permanent change survives renewal only within its approved scope.

The reference arithmetic is independent. Runtime parity, UI behavior and effectiveness in training remain to be verified.
