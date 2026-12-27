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

## Two PPL prescriptions changed when assisted chin-ups became ineligible

**First change.** The direct trap and lat losses were present at `ccba55f0b0a11b29c5519778a519280fccea2c7a` and absent in its immediate parent `664fe994eb14639f02ceddbf07024192b9304e5e`. The change correctly honors “no bodyweight” for `assisted-chinup`, whose legacy flags previously let it through. On the parent, adding only that ID to the fixture’s explicit exclusions reproduced the child’s entire ordered exercise-ID/set list and both direct ledgers byte-for-byte in the two sampled weeks. The solver selected different work. Changing a display credit cannot explain this result. The later own-barbell warning inherited both outcomes. [Eligibility change](https://github.com/extracteddeath/Pursuit-Iron/commit/ccba55f0b0a11b29c5519778a519280fccea2c7a)

| Case | Matched source observations | Why zero violations is possible |
|---|---|---|
| Five days, 40 minutes | Direct traps went from 2 to 0 in each of weeks 1–7 (14 → 0 over the block). In hypertrophy week 1 the prior roster had two `kelso-shrug` sets, three `assisted-chinup` and three `neutral_pulldown`. The child had no Kelso shrug, three `close-pulldown` and three `neutral_pulldown`. Total working sets fell 61 → 60. Longest day rose from 39:50 to 40:00. | In week 1, high-priority traps had the same direct minimum 0 and preference 2.298 on both revisions. Actual fell 2 → 0, direct days 1 → 0. Passing a zero floor cannot certify that a priority was trained. [Before](https://github.com/extracteddeath/Pursuit-Iron/actions/runs/52084607871/job/161049085114) · [After](https://github.com/extracteddeath/Pursuit-Iron/actions/runs/52151871129/job/161264440511) |
| Three days, 60 minutes | Direct lats fell 8 → 3 in strength weeks 5–7 (block 52 → 37). In week 5, three `neutral_pulldown` plus five `bent-db-pullover` sets became three `close-pulldown` sets. Total working sets fell 57 → 52. Day times went from 48:10 / 55:35 / 54:15 to 44:00 / 48:35 / 53:30. | Direct lat minimum 2.520 and preference 2.940 were unchanged. Both outcomes meet the preference. Credited lats also fell, 9.2 → 4.2. The post-change days have spare time; that observation alone cannot prove that the old dose fits all placement and recovery constraints. [Before](https://github.com/extracteddeath/Pursuit-Iron/actions/runs/52084607871/job/161049084980) · [After](https://github.com/extracteddeath/Pursuit-Iron/actions/runs/52151871129/job/161264440581) |

**Reproduce only these cells.** In disposable checkouts of the parent and child, run the following from the repository root with Node 24. The probe takes the existing fixture through its first catalog-order construction. It prints actual rows and source ledgers without invoking the rest of the release matrix. For the counterfactual, repeat on the parent with `EXCLUDE_CHIN=1`. Preserve the original two exclusions. No tracked file is written.

```sh
cd rewrite-engine
for cell in '5 40 0' '3 60 4'; do
  set -- $cell
  python3 - "$2" "$3" <<'PY' | node --input-type=module - ppl "$1" --reviewed-release
import os, pathlib, sys
s = pathlib.Path('focused-release-quality.mjs').read_text().split('    const ordered=')[0]
s = s.replace('[40,60,90,120,150]', '[' + sys.argv[1] + ']')
if os.getenv('EXCLUDE_CHIN') == '1':
    s = s.replace("excludedExerciseIds:['conventional_deadlift'", "excludedExerciseIds:['assisted-chinup','conventional_deadlift'")
print(s)
print('const w=r.proposal.weeks[' + sys.argv[2] + '];')
print("console.log(JSON.stringify([w.sessions.map(d=>d.exercises.map(e=>[e.exerciseId,e.sets])),w.audit.ledgers.filter(t=>['direct.traps','direct.lats'].includes(t.id))]));}")
PY
done
```

**Owner acceptance.** Retain the correct no-bodyweight filter, original time limits, anchors and remaining eligibility rules. Compare an eligible shrug and an eligible lat alternative against the same week and all protected muscle doses; record the first binding constraint or show an audited feasible roster. If a focused muscle drops to zero, surface the goal shortfall explicitly. If a matched-week dose falls while still meeting its declared preference, explain which competing objective improves and show the tradeoff before treating it as accepted. The evidence isolates the eligibility trigger. It does not establish that zero traps was intended, that eight lat sets were a mandatory floor, or which internal search decision prevented a better allocation. Other fixtures, device behavior and release acceptance remain outside this diagnosis.
