# Phase 4.25 · Recovery, exercise sequencing and removal of the old runtime

[102 exposure summaries](recovery-exposures.csv) · [Independent review](independent-review.md) · [Optimizer](optimization-review.md) · [Removal coordination](https://github.com/extracteddeath/Pursuit-Iron/issues/1343#issuecomment-7934200119)

## Scope change for the planning series

Use the current shared engine and independently verified Kotlin behavior as the reference for new work. Retire old startup, classic navigation, automatic transfer, old ownership and migration rehearsal requirements from the active acceptance checklist as those paths are removed. Older comparisons remain historical evidence. No dependency on the former app, old storage or imported logs is necessary for this review. Keep current-format save, reopen, restore, edit, correction and Undo tests. A clean start has unknown readiness and no performance trend. Never invent missed sessions, load history or a deload on first launch.

At main f8eb3b0d4e11e360246b291958e2958a95b83b4d, [recovery construction](https://github.com/extracteddeath/Pursuit-Iron/blob/f8eb3b0d4e11e360246b291958e2958a95b83b4d/rewrite-engine/recovery-construction.mjs#L1-L6) reads receipts through session-runtime, which still imports percentage, progression and effort helpers with legacy names. Retest current-only issuance, receipt replay and recovery construction once those imports change. Remove unused compatibility paths. Preserve current behavior where callers still rely on it. Do not make the old UI or importer a prerequisite for running these tests.

### Specific catalog regression to avoid

In memory, remove only legacyPart and legacySubregion from each of 384 definitions and rerun the current [credit calculation](https://github.com/extracteddeath/Pursuit-Iron/blob/f8eb3b0d4e11e360246b291958e2958a95b83b4d/rewrite-engine/catalog-contract.mjs#L16-L48). Compare direct lats and upper back plus regional lats, upper back, side and rear delts. Five IDs change.

| IDs | Current per-set credits | Without the two fields | Saved sets containing those IDs |
|---|---|---|---:|
| close-cable-row, underhand-cable-row, helms-row | Direct lats 1, upper back 0. Regional 1 and 0.4 | Direct lats 0, upper back 1. Regional 0.4 and 1 | 670 |
| cable-y-raise, prone-y-raise | Regional side delts 1 | Regional side delts 0 | 1,088 |

These IDs occur in 92 of 102 fixture plans. This was a simulated deletion. It does not establish that the removal branch actually changed these credits. Preserve the meaning with current catalog fields and update [horizontal pull selection](https://github.com/extracteddeath/Pursuit-Iron/blob/f8eb3b0d4e11e360246b291958e2958a95b83b4d/rewrite-engine/automatic-intent.mjs#L257-L271) too. Freeze per-ID expectations on both platforms or version deliberate reclassifications and review downstream dose and selection changes. Do not assume the current credits are scientific measurements.

## What the saved plans establish

The 102 synthetic JS plans from Phases 4.21–22 contain 1,884 sessions. Compare the 1,782 neighboring session pairs within plans in saved order, retaining week boundaries. Membership requires at least one working visit. Direct means full catalog credit. Supporting only means positive partial credit and no full credit for that muscle on the second day.

- 610 pairs repeat at least one direct muscle across 76 plans. Triceps repeat in 420 pairs, core in 233 and calves in 206. A pair can count for several muscles.
- 147 of 306 week boundaries repeat direct work. Q15 has direct core work on both sides of every one of its 19 transitions.
- 675 pairs have a muscle moving from direct to supporting only. Of those, 464 have no direct repeat at all. A direct-only review would miss that overlap.
- No fatigue.* targets appeared in the 408 saved weekly audit ledgers. The fixtures do not request explicit fatigue budgets. This does not establish that other fatigue logic is absent.

| Matched 12 splits per setting | Pairs | Direct repeat | Direct to supporting only |
|---|---:|---:|---:|
| Minimalist | 216 | 54 | 44 |
| Balanced | 216 | 70 | 64 |
| High volume | 216 | 64 | 75 |

Higher volume alone is a poor reason to force a reduction in this sample. Review actual workload, spacing and evidence. Session order does not establish back-to-back calendar days. Repetition can be intentional. These counts do not measure injuries or recovery.

### Reading the matrix

Q IDs match the 54 original cases. E IDs are the 48 perturbations, with suffixes 0–3 defined in the [review guide](independent-review.md). Each peak_pair column gives the largest combined catalog points across two neighboring sessions for one dimension followed by week and day IDs. For each ordinary exercise multiply per-set points by prescribed work sets and sum in hundredths. Ties use the lexically last pair. Keep dimensions separate. A peak is a location for inspection, never a universal ceiling. The sensitive_sets column counts the five catalog IDs above.

The [current budget helper](https://github.com/extracteddeath/Pursuit-Iron/blob/f8eb3b0d4e11e360246b291958e2958a95b83b4d/rewrite-engine/recovery-policy.mjs) passed isolated JS checks across 384 exercises × seven dimensions × three day IDs, two in scope and one outside. Seven missing-metadata probes and four invalid budget inputs returned the expected refusals. An absent budget produced no targets. This verifies helper arithmetic and scope only. Include a separate integration test from authored budget through generation and persistence.

## Proposed trainer decision sequence

1. Resolve dated sessions and order. Use actual completed timestamps where available, planned dates for previews and unknown spacing otherwise. Distinguish elapsed hours from calendar days. Include preceding and following weeks and blocks. Recompute neighboring windows after skips, shortened sessions, swaps, rescheduling, substitutions or corrections. Preserve stable IDs across local date changes.
2. Separate planned and performed work. Track direct and supporting muscle credit, movement pattern, local joint and grip exposure, axial, lower-back and systemic points separately. Never add the seven dimensions into a readiness percentage. Count a base set once. Keep partials, rest-pause, drops and other extensions in a separate ledger with observed work, effort and rest. Preserve unequal pair order and actual recovery intervals. Unknown extension cost remains unknown.
3. Apply explicit constraints first. Honor user-defined windows, exercise bans, preferred versus hard duration, strength anchors, minimum rest, per-muscle priorities, locked order and manual overrides. A configured upper bound is binding. A descriptive peak alone is advisory. Never infer a 75-minute cap from 60–90.
4. Compare repeated like-for-like exposures. Match movement variant, equipment, loading method, rep target, effort, order and session context. Mark changes of setup, clock interruptions, partial sessions or deliberately reduced work separately. Distinguish one difficult movement from multiple deteriorating slots. Preserve manual logs even where the automatic scoring policy excludes them.
5. Offer the smallest useful edit. Compare keep, earlier placement within a compatible group, moving an unlocked accessory, swapping a movement with reviewed credit differences, reducing an optional extension and an explicitly reviewed volume reduction. Recheck all affected windows, workout times and goals. A strength anchor may stay first even when another muscle is prioritized. Preserve the option to intentionally specialize, train frequently or use pre-exhaustion.
6. Escalate only with evidence and permission. Show dates, observed changes, missing information, alternatives and downstream differences. Separate local recovery from a whole-program change. Respect coaching permissions, reject stale approvals, support decline and exact Undo. Use a planned return path and fresh post-recovery evidence. Do not recycle the original miss as a second trigger.

### Existing evidence gate to preserve or deliberately revise

[Coach assessment](https://github.com/extracteddeath/Pursuit-Iron/blob/f8eb3b0d4e11e360246b291958e2958a95b83b4d/rewrite-engine/coach-assessment.mjs#L116-L170) currently checks two adjacent comparable completed productive weeks in the same phase. It checks chronology, receipt completeness and context, and separates reported pain for athlete review. The broad recovery trigger requires at least 25% hard misses across at least two distinct affected slots in each week, subject to prior eligibility gates. A hard miss is below the prescribed rep floor at or below prescribed RIR after allowed exceptions. The current 80% completion and comparability gates and 25% trigger are versioned product rules. They are not individualized physiological limits. Keep isolated slot coaching distinct from this broader decision.

## Shared acceptance cases

| ID | Controlled change | Expected result on JS and Kotlin |
|---|---|---|
| F01 | Clean current workspace without old records, then close and reopen | Collect evidence. No invented baseline, repeat reset or automatic reduction. |
| F02 | Identical adjacent sessions separated by 18 h, 72 h or unknown | Same planned credits, different elapsed evidence. No fabricated interval or automatic verdict. |
| F03 | Move last workout across Sunday into next week | Review both old and new neighbors exactly once. No reset of exposure at week boundary. |
| F04 | Direct work followed only by supporting work | Surface overlap separately. Do not award another direct exposure. |
| F05 | Synthetic grip ceiling 20, two scoped days at 10 each, third outside | Equal passes. One extra point inside fails. Outside work leaves that budget unchanged. Missing scoped metadata is unresolved. |
| F06 | Heavy anchor, manual order, unequal pair and final-set drops | Keep locked order, count base once, retain extension detail and recompute real rest and duration. |
| F07 | One slot has repeated misses while others remain comparable | Consider local review. Do not trigger the broad two-slot rule. |
| F08 | Two eligible weeks, each 5 of 20 hard misses across two slots vs 4 of 20 in one week | First qualifies for broad review under existing rules. Second misses the threshold. No unauthorized change. |
| F09 | Time-limited, temporary or mixed-equipment sessions, interrupted clock, pain report | Separate reasons and athlete review where applicable. Do not convert these into presumed fatigue. |
| F10 | High-volume preference, stable evidence, overlapping direct days, no hard violation | Keep as a valid option. Show any tradeoffs and respect intentional frequency. |
| F11 | Approve scoped change, correct a receipt, replay old approval, undo | Recompute affected evidence, refuse stale replay and never overwrite newer logs. |
| F12 | Remove old modules, run current catalog and restore a current-only workspace | Compare five sentinel IDs, regional totals, row roles, active prescriptions, receipt replay and coaching outputs. No old storage access required. |

Use identical synthetic input records and independent implementations. Compare integer credits, affected date and slot IDs, reason codes, review scope, refusal behavior and persistence. Measure full versus incremental recomputation on each platform. This handoff supplies observations and proposed acceptance cases. Native execution, post-removal builds, real recovery outcomes and integrated acceptance are pending.
