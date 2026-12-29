# Phase 4.4 · Advanced strength programming

Proposed behavior for [customization](customization.csv) C038–C049 and related execution controls. Use the [40 synthetic cases](strength-cases.csv) alongside the [review guide](README.md). They are review inputs, not observed app results. All numbers below are fixture choices. No universal progression, rest or recovery threshold is implied.

## Integration findings

At engine revision [31e04a51](https://github.com/extracteddeath/Pursuit-Iron/tree/31e04a515cd70e1b36150d42c98bf7d206fbab6d), [Builder choices](../../rewrite-engine/browser-builder-choices.mjs) accept straight_curve and top_backoff. Phase style overrides are restricted to cycle or continuous creation and specific strength phases. A percentage anchor anywhere in that request can trigger INVALID_BLOCK_LOADING when a phase style is supplied. The builder also constructs positional block IDs and passes strengthExposureMode as auto. Treat identity across reorder and manual exposure fidelity as verification questions.

The builder validates integer minutes from 20 through 240 and derives maximumSeconds from minutes. That field alone cannot distinguish a range from an exact limit. Preserve selection kind and bounds across both adapters. A legacy number of uncertain origin stays numeric until reviewed. Keep custom five-minute picks starting at 20. Preserve open-ended selections such as 120+ separately and ask for an explicit ceiling if a method requires one.

The [shared host](../../rewrite-engine/shared-host.mjs) exchanges JSON and returns the workspace for host persistence. Keep one calculation in the shared engine. Web and Kotlin own editing, display, persistence and recovery. Do not add a Kotlin-only rounding or progression rule. These are source observations about the shared boundary. Verify each app separately.

## Keep the lifter in control

Resolve a setting from the most specific explicit choice. Use a session-only adjustment, then a set override, exposure, lift within block, block, lift across the program, program and finally the family default. Show the winning source. Clearing a choice restores inheritance. Zero, disabled, unknown and inherited are distinct. Locks constrain the result even when a more specific setting exists. Require an explicit unlock or a reviewed change of method for conflicts.

| Scope | Editable decisions |
|---|---|
| Program and block | Selected lifts including none, phase order and length, fixed or rotating week, test date, optional peak, taper, deload, renewal or stop |
| Lift | Exact practice requirement, accepted variants and credit, frequency bounds, priorities, spacing, progression, maximum source and date, increments, reset and miss policy |
| Exposure | Date and role, exercise, order, equipment, warm-ups, work sets, rep ranges, load basis, target effort, tempo, pauses, rest, pairing and time protection |
| Set | Fixed or percentage load, reps, effort target, top or back-off role, assistance, manual exception and lock |
| Live session | Substitute, skip, move, calibrate or change remaining work. Default to this occurrence. Preview future propagation separately |

Allow independent full manual authoring. Preserve custom values when changing modes and show inactive fields. Family-required rules remain visible. Offer a separately reviewed custom copy where supported. An unsupported request must stay editable and cannot commit a degraded replacement. Never silently truncate a cycle, merge adjacent phases or apply a lift change globally.

## Build the week

1. Place locked and dated work on the actual calendar first. Count exact practice, accepted variation and supporting muscle work separately. A substitution needs explicit permission to satisfy an exact practice goal.
2. Generate eligible dates using gym access, equipment, barbell movement limits, exclusions, role and recovery rules. Check adjacent weeks and the last completed session. Distinguish elapsed hours from calendar days. Respect the configured time zone.
3. Test moving an unlocked exposure or accessory before removing it. Preserve required rest and direct muscle floors. Reprice warm-ups, transitions, plate changes and pairings. Check all affected weeks, including the heaviest and longest weeks. Count a physical set once for time even when it serves several purposes.
4. Rank feasible edits by declared priorities, exact practice, retained direct work, recovery preferences and disruption. Break ties by stable identity. Preserve a feasible preferred split. Return unresolved search separately from a proven conflict. Explain the smallest permissions that could resolve a conflict.
5. Cache only unchanged calendar, equipment and prescription inputs. Recalculate adjacent spacing, affected muscle totals and dependent later prescriptions after edits. Compare incremental results against full recomputation before relying on them.

### Worked editable microcycle

| Day | Lift A | Lift B | Reason to review |
|---|---|---|---|
| Monday | Heavy top triple and two back-off sets of five | — | Protect A order and price load changes |
| Wednesday | Light variant, two triples | Heavy straight sets, three triples | B first. Check two movements against the day's equipment limit |
| Friday | Moderate straight sets, three sets of five | Moderate technique work, two triples | Recheck Friday to next Monday and remaining accessory targets |

This gives A two exact dates and one variant date, with eight working sets across the family. B has five sets on two dates. If all five visits require barbells and the cap is one per day, three dates cannot accommodate five visits. Surface that conflict. Offer added dates, authorized equipment variants or a revised cap. Dropping a lift requires consent. Heavy, moderate and light are roles whose prescriptions can vary by block.

## Issue and progress each lift

Keep set structure, load basis and progression independent. Straight sets can use fixed load, a percentage or a reviewed effort target. A top set can drive back-offs from planned load, valid actual load, a named max or a fixed decrement. Also preserve authored ramps, waves, clusters, pauses and capped rep tests when supported. Store segment work and intra-set rest separately. Keep the family’s own advancement rules for staged or percentage programs.

- **Percentage.** Identify tested max, training max, estimate or manual reference by lift, variant, unit, date and revision. Keep the selected basis stable through a block unless explicitly updated. Missing or stale evidence prompts calibration or review. A display-unit change never changes the stored mass.
- **Effort.** Store RPE and RIR targets separately from reported values. Preserve the scale and unknown reports. Only use an explicitly selected conversion policy. For effort-led work, start from a comparable valid exposure or request calibration. Offer a permitted next-set adjustment after an actual report. Never rewrite a completed set.
- **Progression.** For the example double progression require all work sets at the rep ceiling and the configured effort floor. Propose the next permitted load, then return to the authored rep range. If the next jump is too large, offer a permitted rep bridge, alternative stock or a hold. Manual mode leaves the next decision to the user.
- **Misses.** Separate actual failed attempts, completed reps above target effort, interruptions, skipped sets and unavailable equipment. A failed top set cannot supply a successful reference. Offer the configured fallback, reduction, stop or review. Repeated comparable misses trigger that lift’s review. Check load jumps, rest, exercise order, setup, completion and recent workload before recommending a reset. No automatic global deload.
- **Comparison.** Match lift, variant, equipment, range, tempo, role and comparable effort. Show why a result was excluded. Recompute after correction without double counting. Retain contrary evidence and avoid declaring a plateau from missing sessions.

## Peak, taper and exit

Work backward from a selected test date. Let each lift specify last heavy practice, lighter exposures, volume reductions, accessory exceptions and test or no-test exit. Preview the actual dates. Keep unrelated lifts on their own progression. A moved or missed test prompts a new review. Do not compress skipped loading into the remaining days.

Snapshot the last approved productive prescription before temporary reductions. Distinguish optional recovery, user-authored recovery and family-required weeks. On exit offer restore, repeat, new block or stop. Revalidate current equipment, schedule and intervening edits. Restore future workload only after approval and keep actual history. Never promote a test attempt to a new training max without the selected rule and valid evidence.

## Reproduce the cases

- **Stock P** uses a 20 kg bar and one matched pair for each entry in [20, 20, 10, 5, 2.5, 1.25] kg per side. Q omits 1.25. No collar mass. Enumerate finite symmetric loads. Use nearest with ties down unless specified. S14 assumes a permitted manual top of 95 kg. Its 90% target is 85.5 kg, nearest 85 kg.
- **Session T** uses 900 seconds of general preparation and overhead, 180 setup, three 30-second warm-ups with three 120-second recovery intervals including the transition to work, four 40-second work sets with three 240-second rests, and 2,990 seconds of other work including transitions. Total 5,400 seconds. No final rest. A 60–90 selection retains both bounds. Compare the upper limit before rounding. Shorter sessions need no filler.
- **Review inputs** use integer grams for kg examples, basis points for percentages and seconds for time. These are comparison units, not a new wire schema. S16 uses pounds throughout. S20–S23 share the same three-set prescription. S25 counts only comparable recorded failures. Each scenario starts independently unless it names a preceding setup.

## Evidence to request from both apps

Run the same disposable input through the browser and packaged Android engine. Then repeat through both editors, Today and the logger. Record app and engine revisions, catalog, policy and fixture ID. Compare stable block, lift, visit and set identities, source of each override, raw and issued loads, dates, margins, exact and supporting credit, rejection reasons and proposed changes.

Preview and refusals produce zero durable plan writes. Revalidate the source revision before accepting. Persist the returned workspace before showing success. On failure reopen the last durable state and retry idempotently. Verify cold reopen, correction, stale proposal refusal and Undo with no duplicate receipts. For unsupported combinations report the limitation even when both platforms agree. Attach results and the first divergent field to the existing register.
