# Phase 4.26 · When can Coach evaluate one extra set?

[I19 in the existing register](implementation-register.csv) · [30 plan summaries](volume-evidence.csv) · [35 roster checks](volume-roster.csv) · [Individual adaptation](individual-adaptation.md)

**Keep a valid progression running.** When effort or exercise selection changes across weeks, show the dose and actual performance history. Reserve a claim about a single planned change for a separately reviewed experiment. Even a clean comparison measures an association.

## Why a steady total is insufficient

I checked the saved V01–V30 summaries at d345db67. Five split families each have balanced and high volume in standard, flat and continuous modes. Across cases, 899 of 993 within-case slot identities appear in all four weeks. All 899 common slots change prescribed reps in reserve (RIR) at least once. Ten cases have constant weekly totals. Zero have a stable whole baseline. Holding RIR constant in the diagnostic leaves only V02, V05, V08, V11, V14 and V20 passing. Both positive control columns are 1 in all 30 rows. These are summary checks. Original generator inputs and individual receipts cannot be reconstructed from the CSV.

| Example | What the lifter sees | What to check |
|---|---|---|
| V22, high-volume ULPPL | 118, 118, 125, 124 sets | 28 of 32 slots recur. Several factors change. Report weekly totals and the changes together. |
| V23, flat high-volume ULPPL | 118, 116, 116, 116 sets | All 30 slots recur. Flat mode alone guarantees neither identical set counts nor equal effort targets. |
| V29, flat high-volume PPLUL | 112 every week | Only 30 of 32 slots recur. Fixing RIR alone still fails. |
| V20, flat balanced ULPPL | 107 every week | All 33 slots recur. Holding RIR fixed passes the diagnostic only. Never rewrite the original targets to manufacture eligibility. |

## Proposed review behavior for web and Kotlin

1. Show the specific differences by week, day, slot and field. Separate missing receipts from a programmed change. On a clean install show no comparison. Use only current-format data.
2. For V23 a suitable explanation is “Your weekly sets changed from 118 to 116, and your effort targets changed too. You can keep this plan. We don’t yet have four comparable weeks to evaluate an extra set.” Offer details and keep manual editing available. Do not reduce volume, disable ramps or reset the block.
3. For an opt-in trial, preview the selected muscle, slot, additional set, estimated time and competing work. Recheck locks, gym, duration, readiness and explicit current feedback. Keep refusal reasons separate. Do not force four identical weeks just to qualify. A future comparison across repeated cycles with matched phase positions would require its own reviewed rule.
4. Keep the added set in the dose ledger. Compare the original positions with the last baseline exposure. If three sets remain 10, 9, 8 and the added set contributes 7, total reps rise from 27 to 34 while matched reps stay at 27. That increase alone cannot justify escalation. Preserve declines alongside gains. Check protected lifts separately even when they do not train the target directly.
5. Recompute after a correction. A new skipped set in week seven invalidates a formerly clean comparison. Reject stale approvals, retain the corrected receipt through reopen and Undo, and verify incremental results against full replay. An accepted manual edit stays in place until separately changed.

## Reproduce T01–T35

I ran the unmodified identity, equality and two exported roster helpers in isolation from [shared JavaScript 6e227754](https://github.com/extracteddeath/Pursuit-Iron/blob/6e227754e88204d64a7c88b2d733c05fdd665f7b/rewrite-engine/observed-volume.mjs#L173-L204). All 35 pairs of expected booleans matched. These synthetic fragments omit upstream receipt validation. They exercise no persistence, generation or outcome calculation.

Start each row fresh. Use eight ordered weekly groups with day D, slot A curl and slot B press, gym G, instance E, null attachment, kg, foundation, double, 10 reps, RIR 2. A has three planned working sets for weeks 1–4 and four for weeks 5–8. B always has two. Each set is performed, numbered from one, with a working rest entry of 90. Select D/A/curl with beforeSets 3. Pass weeks 1–4 to stableExperimentBaseline and all eight to experimentRosterUnchanged. The two result columns encode true as 1.

- Apply exactly one row mutation in the indicated week. Change RIR to 1, second rest to 120 or equipment to F. Skip marks the first set skipped. Missing removes the last actual set only.
- Plus one adds one planned and performed set with the same rest. Duplicate replaces the other receipt with a copy of the indicated one. Swap order reverses the input array only. Receipt ordering here says nothing about actual exercise execution order.
- No increment restores A to three sets. Shift increment makes A and B three each. Rebuild corresponding rest arrays. T35 retains the same total while putting the extra work on the wrong exercise.

Run the same inputs independently in Kotlin and through full validated receipts on both platforms. Include the feedback gate, dose credits, matched performance, correction and cold replay in integration tests. Report the first divergent field against I19. Native, integrated and device checks remain open.
