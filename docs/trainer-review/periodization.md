# Phase 4.18 · Advanced periodization and long-term program management

[700 source observations](cycle-cases.csv) · [strength](strength.md) · [progression](progression.md) · [recovery](recovery-optimizer.md) · [individual adaptation](individual-adaptation.md) · [editing](program-edits.md) · [recap](post-workout.md)

Planning handoff. The first two sections describe a reviewed shared snapshot. The rest specifies proposed behavior and acceptance tests. Durations describe software inputs and synthetic examples.

## Reviewed strategies and the one-week peak

At [coach-phase.mjs, d4329cae](https://github.com/extracteddeath/Pursuit-Iron/blob/d4329cae634d5d021ea5c414f0b6cce6a2da8cf0/rewrite-engine/coach-phase.mjs), reviewCoachPhaseStrategy requires the exact phase order and integer durations within these inclusive ranges.

| Goal | Ordered phases and weeks | Valid combinations |
|---|---|---:|
| Hypertrophy | Hypertrophy accumulation 4–12 | 9 |
| Strength | Strength accumulation 3–8 → intensification 3–6 → peak 1–3 | 72 |
| Powerbuilding | Hypertrophy accumulation 4–12 → strength accumulation 3–8 → peak 1–3 | 162 |

Apply these bounds to the reviewed strategy only. Reaching a minimum number of productive weeks invites review. Preserve a separately authored finite plan, including a chosen no-peak cycle. Do not silently drop Peak from reviewed powerbuilding or insert it into a custom schedule.

The builder accepts one peak week. The ordinary reviewed transition requires two immediately preceding completed weeks from the source phase. [Continuous renewal](https://github.com/extracteddeath/Pursuit-Iron/blob/d4329cae634d5d021ea5c414f0b6cce6a2da8cf0/rewrite-engine/continuous-renewal.mjs) can hold for review. Never borrow a strength observation, duplicate a peak week or extend a taper just to pass validation.

Twelve isolated append checks used four completed strength weeks followed by one, two or three peak weeks. The next block began with one planned hypertrophy week carrying coach-phase-decision-v1, fromPhase peak, evidence IDs from the previous two weeks in order and sourceWeekId equal to the last week.

| Metadata check | One peak week | Two or three peak weeks |
|---|---|---|
| Ordered prior IDs | APPENDED_HISTORY_INVALID | history_ready |
| Reverse evidence IDs | APPENDED_HISTORY_INVALID | APPENDED_HISTORY_INVALID |
| Last week still issued | INVALID_APPEND_HISTORY | INVALID_APPEND_HISTORY |
| Next week reuses first week ID | APPEND_IDENTITY_CONFLICT | APPEND_IDENTITY_CONFLICT |

Disclose the review at creation. At the boundary show completed work, event status, the last compatible productive week and choices to finish, defer or review a new block. Use a supported manual pathway or design a versioned short-peak exit with explicit consent on both hosts. Until supported, retain the finished plan and editable draft. Do not fabricate a standard decision. Passing structural validation alone cannot establish readiness.

## Reproducing the matrix

Isolated Node execution used the strategy helper and [continuous-history.mjs](https://github.com/extracteddeath/Pursuit-Iron/blob/d4329cae634d5d021ea5c414f0b6cce6a2da8cf0/rewrite-engine/continuous-history.mjs) functions at that snapshot. Python independently checked duration membership and archive boundaries. The 12 metadata checks above are separate from the CSV.

- Strategy rows 1–268 enumerate 243 valid combinations and 25 refusals. For each phase test minimum minus one, maximum plus one and minimum plus 0.5 with other phases at minimum. For each three-phase goal also omit the final phase and reverse the sequence. All 25 returned REVIEWED_PHASE_STRATEGY_REQUIRED. Pipes separate aligned phase and week lists.
- History rows restart the index at block one per scenario. Seed the first block as planned. Use IDs w1 onward and b1 onward, consecutive absolute weeks, one-based positions within each block, empty sessions and one protected ID named anchor. Set continuous true. After each checkpoint round-trip JSON, validate order and identity, then mark the active weeks completed before appending the next planned block. No phase decision metadata is supplied here. These schedules exercise storage independently of automatic phase eligibility.
- A checkpoint describes the plan immediately after adding that block. active_first is the first active absolute week. The 104-week limit applies to the active window. Retain all earlier weeks. Archive the smallest complete prefix of completed blocks that leaves at most 104 active weeks. Check archived plus active equals total, IDs are unique, ordinals never restart and every block remains intact. A dash means inapplicable.

| Scenario | Repeated block lengths in weeks | Checkpoints | Final active weeks | Archived blocks |
|---|---|---:|---:|---:|
| steady | Hypertrophy 10 | 26 | 100 | 16 |
| strength | Strength 5, intensification 3, peak 2 | 78 | 102 | 47 |
| power | Hypertrophy 6, strength 5, peak 2 | 60 | 104 | 36 |
| short_peak | Hypertrophy 4, strength 4, peak 1, recovery 1 | 104 | 102 | 62 |
| specialization | Hypertrophy 8, maintenance 3, recovery 2 | 60 | 104 | 36 |
| return_cycle | Strength 4, recovery 1, maintenance 2, strength 3 | 104 | 103 | 63 |

Each reached 260 logical weeks. Six seeds and 426 successful appends produced 432 checkpoints. These structural checks contain no actual sessions, performance evidence or prescriptions. They cannot establish native persistence, workout quality or runtime speed.

## Proposed authoring controls

Store a stable program recipe, ordered blocks with unique IDs, optional local schedules and dated overrides. Repeated phases need separate occurrences. A dictionary keyed only by phase cannot distinguish two strength blocks of different lengths. Keep original recipe, currently issued work, actual receipts and proposed changes separately. Preserve names and unknown versioned fields on round trip.

| Model | Editable inputs | What must survive |
|---|---|---|
| Linear progression | Rep targets, step size, advancement, miss and reset rules per lift | Latest earned target, compatible stock and original method |
| Daily undulation | Heavy, volume, technique or custom roles by occurrence | Role-specific history and intended order after rescheduling |
| Weekly undulation | Ordered waves, custom lengths and repeat count | Wave position and explicit week or completed-exposure clock |
| Block periodization | Ordered phases, dates, productive weeks, entry and exit criteria | Distinct prescriptions for every block including repeated phases |
| Concurrent strength and hypertrophy | Anchor days, per-lift methods, muscle targets and interference constraints | Strength practice and direct volume within the same budget |
| Specialization | Ranked muscles, direct set ranges, frequency floors, ramp, hold and restoration | High-volume intent, supporting credit shown separately and nonpriority floors |
| Maintenance and return | Scope, duration, reduced work, reentry criteria and permitted substitutions | Productive baseline and active manual edits |
| Indefinite training | Repeat, rotate, renew by review, stop after a date or finish manually | Stable identifiers, progression state, consent and complete past weeks |

Allow independent choices for every lift and muscle. Resolve program → block → day → slot → set, with temporary session changes isolated. A local rule replaces only its own field. Keep locks, explicit zero, off and inherited values distinct. Show conflicts with affected dates and possible edits. User-authored programs must remain usable when automation is disabled. Never flatten a custom schedule into a preset to make it serialize.

### Worked 12-week custom schedule

Synthetic example of independent timelines. Validate exercise selection, calendar, inventory, recovery and duration before accepting.

| Weeks | Lift A | Lift B | Priority muscle X | Protected muscle Y |
|---|---|---|---|---|
| 1–4 | Separate practice and volume exposures | Linear progression | 16, 18, 20, 20 direct sets | 10 direct sets per week |
| 5–8 | Strength block with a top set and back-offs | Continue linear method | 20 each week | 10 each week |
| 9–10 | Intensification | Maintenance by choice | 18 each week | 10 each week |
| 11 | Local taper, optional event review | Resume its own method | 16 | 10 |
| 12 | Reviewed return to productive prescription | Continue earned progression | 18 | 10 |

The authored totals are 224 direct sets for X and 120 for Y. Show deviations by week. A local change for A must not force a global taper. If A also trains X, recalculate direct contributions and overlapping demands. Never automatically add accessories to cancel an intended reduction. Keep a stable weekly split when selected. Heavy and volume days may vary prescriptions without alternating the split.

Preserve the time range, explicit caps, rest, pair permissions, barbell limits, gym inventory and exclusions at every transition. An 80-minute day fits 60–90 but exceeds an explicit 75-minute cap by five minutes. If a ramp exceeds the cap, preview redistribution first, then user-approved changes to frequency, dose or time. Keep infeasible drafts editable.

## Transition and renewal decisions

1. Identify the authored clock. Calendar date, completed productive weeks, lift exposure count and event date are separate. A skip cannot count as a successful exposure or an automatic failed lift. Reconcile reschedules, absences and late corrections before advancing counters. Never silently shift a fixed competition date.
2. Resolve active work. Rebuild the evidence window from verified receipts, including archived weeks. Show planned versus performed doses, comparable exposures, setup changes, recovery signals, remaining goals and uncertainty. Respect [recap estimate limitations](post-workout.md).
3. Offer keep, repeat, extend, advance, adjust locally, maintain, recover, defer or finish as applicable. Explain unavailable choices. Keep off, scheduled, suggested and explicitly authorized automation separate for phase changes, deloads, volume, rotation and load. Retain existing review-only boundaries.
4. Distinguish scheduled deload, evidence-led recovery and a reduced week required by a named method. Allow editing or declining optional deloads. When removal changes the method, offer a custom copy with a diff. Resolve recovery before elective advancement and avoid stacking reductions.
5. Separate taper, practice, test and recorded result. Handle event changes, cancellation, missed attempts and missing results without inventing a max. Review which lift and percentage basis may change. Keep the existing basis when no replacement is approved.
6. Rebuild from the latest compatible productive prescription plus permanent changes made during temporary phases. An unchanged target follows 12 productive → 8 taper → 12 restored when unchanged. For an explicitly revised productive target of 14, preview 14 subject to feasibility. A second taper must not start from the previous 8.
7. Rotate only permitted slots. Retain favored movements, check attachment and stock, and separate equivalent practice from load transfer. Keep prior history for a return. After interruption offer resumption, a bridge, local recalibration or a new block. Preserve unaffected lifts and unrelated muscle targets.
8. Preview affected weeks and recovery neighbors. Preserve original identity and allow a separate copy. Revalidate revisions on approval, persist once and support cold Undo. After additional work, preserve receipts and offer a future-only reversal. Finishing a finite plan must not enroll it in continuous coaching.

## Web and native Kotlin acceptance

Use a shared versioned recipe, block occurrence IDs, progression basis, dates and zone, clock types, explicit permissions, evidence IDs, productive baseline references, decision reasons and integer durations. Prefer shared engine decisions. Compare normalized outputs for any independent implementation. Preserve unknown settings and refuse unsupported automatic actions with a reason.

- Replay all strategy and history rows plus the 12 metadata probes. Compare archive contents as well as counts. Verify native and web save, offline reopen and export/import of two blocks with the same phase name and different durations.
- Run the 12-week example with generated sessions. Assert per-week dose, lift-specific methods, unchanged Y, active locks, issued loads, calendar fit and reasons for shortfalls. Repeat with no pairing, no automatic deload, changed gym, locked exercise and a time conflict.
- Exercise two consecutive peak exits, an event moved earlier, a cancelled test, interrupted wave and manual override during recovery. Verify no repeated taper reduction, silent max change, borrowed evidence, unrelated progression reset or duplicated missed work.
- At weeks 103–105 and 259–260, correct an archived result and replay dependent summaries and proposals. Compare incremental results with full ordered reconstruction. Invalidate stale approvals. Reject duplicate IDs, missing archives and conflicting revisions. Retry a lost acknowledgement and confirm one append.
- Measure preview and issuance separately from full history validation, cold startup and storage growth. A bounded active window alone does not establish bounded total work. Retain exact history for audits and correction. Report host-specific measurements before making performance claims.
