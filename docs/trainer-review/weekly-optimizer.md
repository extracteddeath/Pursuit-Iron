# Phase 4.12 · Weekly optimizer

[292 candidate weeks](optimizer-cases.csv) · [Trainer review](trainer-quality.md) · [Generation cases](program-cases.csv) · [Progression](progression.md)

**Decision rule.** Keep the approved plan unless a candidate addresses a stated objective or repairs a binding conflict. If the user wants earlier priority work, first test reordering. If they want another exposure, redistribute the existing work before proposing additional volume. If they explicitly request more volume, preserve that objective and compare feasible increases.

This is a design specification and independent reference calculation using the synthetic plans from shared engine d4329cae. The proposed optimizer has not been added to either app.

## Earn the change

1. Load the saved recipe, accepted shortfalls, prior overrides, approval scope and current revisions. Reconstruct the unchanged plan before editing. If reconstruction fails, preserve the original and explain the failure. See G10, G39, G56, G63, G64, G81, G83, G98 and G99. Reuse an approved constraint policy only within its original scope.
2. Separate required limits, ranked preferences, editable fields and unknowns. A more specific override does not unlock another protected field. Allow the user to keep a preferred split and specify eligible destination days. Preserve a range such as 60–90 separately from an exact 75-minute ceiling. A reserve is optional. Show the selected and effective limits.
3. Evaluate unchanged, reorder, transfer sets between compatible visits, move a visit, exchange visits, and then reviewed substitutions or split changes. Include both orientations of pair edits only when allowed. Keep manual prescriptions, warm-ups, rest, actuals and unequal pairing rules. Do not silently change methods or use saved time to add sets.
4. Reject violations before comparing benefits. Check every affected week, transition into the next block, actual date gaps, protected primary positions, direct volume and frequency, equipment, setup, movement count, per-side execution, visit limits and duration. Lock started or completed work. Unknown setup is pending verification. Split, exercise identity, placement and load transfer need separate permissions.
5. Compare changes in the user's priority order. Show exact improvement, cost and displaced work. Remove an option only when another is at least as good on every selected criterion and strictly better on one. With equivalent benefit prefer fewer changed dates, moved visits and prescription edits, then stable IDs. Never break a meaningful choice by arbitrary catalog order. Keep explicit preferences ahead of tie breaking.
6. Return unchanged when nothing improves. Distinguish an exhausted search, a missing input, a verified contradiction and an out-of-scope change. Never call a bounded search proof that no program exists. Offer the smallest specific permission needed before retrying.

### Scope and consent

Support controls for the entire program, block, recurring day, movement, set and occurrence. Allow independent choices for target dose, frequency, order, grip, exercise selection, strength practice, advanced techniques, barbell cap, pairing, duration and time reserve. Expose inherited values and reset only the selected override. Permit fully manual use. Keep suggestions available without granting mutation rights.

Refresh should reproduce the approved baseline or explain material differences. Optimize should request a specific improvement and compare with that baseline. Neither action implies consent to a different weekly dose. For G73 and G74, adding 16 or nine sets across four weeks delivered zero additional direct side-delt sets. Report that fact even if another objective improved. Show the incumbent, smallest useful edit and meaningful alternatives with an explicit decline option.

## Reference A · Change order without adding work

Using G53, move machine-lat-raise to position two on day one, after the three chest-supported row sets. The earlier sets before the first direct side-delt visit change from 13, 13, 15 and 19 to three in each week. The first exercise, all modeled day times, direct set counts and fractional supporting totals remain identical under the saved additive timing model. This moves other work later, including pressing. Reject if any binding order is displaced. Reprice actual transitions and check performance on the displaced movements. Earlier placement is only helpful when it serves the selected objective.

## Reference B · Two weekly quad exposures without adding sets

Source G61 is a synthetic four-day advanced high-volume block. It has 13 direct quad sets on day three in every week. The source already fits the selected 90-minute ceiling. Its smallest margin is 30 seconds. The following requirements are deliberately chosen test inputs, not universal training recommendations.

- Keep all weekly direct and supporting totals, the four first exercises and the original visit and barbell limits. Require two direct quad days and no reduction in any other direct frequency.
- Require a three-minute reserve and at most 34 working sets per day for this fixture.
- For the final permission test only, allow a quad movement on day four and a cable triceps visit on day three. Every other day-role exception stays disabled. Without this explicit permission neither final exchange qualifies. The existing shoulders/arms template does not normally include quads.

### Exhaustive search within a limited menu

W00 is unchanged. For each of Bulgarian split squat, leg press and pendulum squat, test moving the entire day-three visit to day one, two or four. Compare a simple move and every exchange with one destination exercise present there in all four weeks. This yields nine moves and 63 swaps. Append incoming visits after the retained visits. Preserve the original prescription for each occurrence. Evaluate the same move across all four weeks. No search over arbitrary programs or permutations is claimed.

| Cumulative test | Choices remaining |
|---|---:|
| Original plus 72 edits | 73 |
| Two quad days, original time and visit limits, barbell caps | 52 |
| No lost direct training days for any reviewed muscle | 36 |
| Keep each first exercise | 18 |
| Reserve at least 180 seconds every session | 16 |
| Maximum 34 working sets per session | 16 |
| Only specified day-four and triceps exception | 2 |

All 292 rows preserved modeled weekly time, weekly direct totals across 20 views and the supporting totals calculated from fractional catalog credits. No duplicate exercise ID occurred within a day. These invariants were checked independently. They do not establish equal fatigue, anatomical equivalence or equal real execution time. Reordering the input rows with 20 deterministic shuffles preserved the same screening results.

### Results and rejected alternatives

| Choice | Result |
|---|---|
| W07 · move leg press alone | Time fits but day four needs eight visits and allows seven. |
| W08 · exchange leg press and machine crunch | Preserves sets but loses one direct core day. This narrows the earlier Phase 4.11 option when frequency is protected. |
| W05 · exchange leg press and cable reverse crunch | Leaves 455 seconds spare at worst but reduces core frequency. A time-only ranker can choose poorly. |
| W20 · exchange Bulgarian split squat and day-one machine crunch | Some weeks fit. The worst exceeds the cap by 105 seconds. |
| W70 · exchange Bulgarian split squat and cable triceps | Leaves 505 seconds spare but changes the first leg exercise and reaches 35 working sets in one session. |
| W40 / W55 | Exchange either leg press or pendulum squat for cable triceps. Both retain weekly volume and frequency, apart from the requested extra quad day. |

**W40 and W55 are tied on the measured time and set criteria.** They are not interchangeable for every lifter. Use availability, skill practice, setup and personal preferences. Locking leg press leaves W55. Locking both movements or disabling triceps on the lower day leaves neither under this policy. If day three and four are too close on the calendar, request another placement or keep the original. Do not infer calendar spacing from ordinal day IDs.

| Week | Day 3 before → after | Day 4 before → after | Quads after | Smallest daily margin after |
|---|---|---|---|---|
| 1 | 87:25 → 84:30 | 72:20 → 75:15 | 9 + 4 | 5:30 |
| 2 | 89:30 → 84:30 | 72:35 → 77:35 | 9 + 4 | 5:30 |
| 3 and 4 | 89:30 → 82:25 | 70:30 → 77:35 | 9 + 4 | 7:35 |

The quad visit costs 755 seconds. The return visit costs 580, 455, 330 and 330 seconds. Subtract the difference from day three and add it to day four. Check actual sequence separately. Appending demanding work after arm training may be undesirable. Require a reviewed position and verify both the prior and next exposure before application.

### CSV interpretation

Filter by action to see its four weeks. Destination is one-based. W00 uses its original day. Space-separated columns are ordered by session. Time and margin values are seconds. Lost dates count distinct planned sessions with direct credit, not elapsed calendar days. first_move means an original first exercise moved. flags records the week's basic failures. example_conflicts includes every failed rule across the block, even when an earlier screen already excluded the option. clear means only the modeled example checks cleared. Do not present it as app approval.

The reference uses saved setup + sets × active time + (sets − 1) × rest for each visit and 420 seconds overhead per day. All G61 sessions are unpaired. The independent calculation verifies original daily seconds before making any change. For paired programs run the actual group scheduler again, including transitions, final unpaired sets and required rest.

## Implementation and verification for web and native Kotlin

Keep search and validation in the shared engine. Both current hosts and any shared Compose screens should consume the same decision. Preserve stable exercise, slot, occurrence, group, block and station IDs in the serialized request. Include policy, catalog, workspace, plan and equipment revisions, evaluation instant, time zone, scope, original intent, overrides, selected priorities and explicit permissions. This is a field checklist, not a replacement wire format.

Return the baseline, proposed change list, affected dates, before/after dose and timings, unmet goals, exclusions, rationale, evidence gaps and approval fingerprint. Keep diagnostics local to the user. Show a simple explanation first, with a detailed diff available. Example: “Move four leg press sets to day four and cable triceps to day three. Quad work becomes 9 + 4. Weekly sets stay the same. The shortest time margin rises from 30 seconds to 5 minutes 30 seconds. Check both training dates before applying.”

1. Precompute legal exercise setups, direct and fractional credit vectors, calendar neighbors, locks and day costs. Discard invalid destinations before expanding variants. Reuse only entries whose policy and inventory revisions match.
2. Reprice touched visits and groups, then both affected days, target totals, neighboring exposures and dependent later phases. Keep changes reversible. Check the selected proposal with a separate full calculation before approval. Compare cached and full results on every reference case.
3. Bound search by candidate count and return explored count and remaining uncertainty. Use stable iteration and tie order. Discard stale asynchronous results. Measure cold and warm p50/p95, nodes visited, cache hits and first differing field on both hosts. No latency targets or measured speedups are claimed here.
4. Preview causes zero durable writes. Recheck revisions, locks and permissions at acceptance. Commit exactly once, persist before displaying success and support cold Undo. Preserve completed receipts and original prescriptions. On a later conflict refuse the stale proposal rather than overwrite a newer edit.
5. Test W00, W07, W08, W20, W40, W55 and W70 on both clients. Repeat with day-four equipment missing, locked leg press, both options locked, an explicit no-cross-day rule, adjacent days violating an authored gap, a changed gym after preview and an interrupted save. Compare the final issued workout as well as preview.
6. Add regression cases for G53 early placement, G73/G74 no target gain, manual pair protection, high-volume intent, exact strength anchors, phase reorder, distinct 60–90 and 75-minute choices, unchanged Refresh and reviewed constrained-plan reconstruction. Record outcomes in the existing register. The reference search is independent of runtime code. No on-device or browser UI acceptance has been performed here.
