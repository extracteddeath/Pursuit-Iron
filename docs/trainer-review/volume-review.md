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

### Build 1171 follow-up · restoring the five lat sets

At shared `38782ecae768cf05cc2ed6fe72c8135211408350`, the 3-day PPL/60 fixture still selects three close-pulldown sets in strength week 5. The previous five-set `bent-db-pullover` remains an eligible pull-day option (2–5 sets). In the exact weekly contract its setup is 45 s, active work 35 s per set and between-set rest 90 s. Adding five sets costs 580 s. **The first and only audit refusal was the visit limit.** Pull would take 58:15, under the hour, but nine visits exceed the eight allowed.

| Week-five scenario | Direct lats | Working sets | Push / Pull / Legs | Weekly audit |
|---|---:|---:|---|---|
| Current generated roster | 3 | 52 | 44:00 / 48:35 / 53:30 | Pass |
| Add pullover, hold all current rows | 8 | 57 | 44:00 / 58:15 / 53:30 | VISITS:d2 |
| Consolidate the two pull-day lateral-raise sets into the existing push-day lateral raise, then add pullover | 8 | 57 | 48:10 / 54:50 / 53:30 | Pass; visits 7/8/8 and barbell visits 1/0/1 |

The passing candidate preserves all weekly direct-muscle totals except lats and their parent back ledger, each up five. **It concentrates four direct side-delt sets onto one day instead of two.** Treat that frequency change as a visible tradeoff. Decline it if frequency or placement is locked. This case had no explicit recovery budgets or fatigue ledger targets; a passing contract audit cannot certify personal tolerance. The candidate passed with current equipment eligibility, no bodyweight, existing day options, time limits and target bounds. The prior week had 68 sets and the applicable minimum continuity ratio was 0.5 with no maximum; 57 also meets that week-total check. This experiment did not reconstruct subsequent weeks, test a saved edit, or establish a frequency-preserving optimum.

**Reproduce.** Use the preceding single-cell probe at the pinned SHA for `ppl 3`, 60 minutes. Observe `contract` and `result.proposal.rows` at the week-five `completed.push` in `constructCycleOnce`; match the selected proposal by its exact rows. Call `auditConstructedWeek(contract, rows)` as the passing control. Append `{optionId:'d2:bent-db-pullover',sets:5}` to a copy. For the third case remove `d2:machine-lat-raise` (2 sets) and increase `d1:machine-lat-raise` from 2 to 4. Compare all direct ledgers and direct days alongside time and visits. The diagnostic observed the constructor in memory and changed only disposable candidate rows. [Constructor](https://github.com/extracteddeath/Pursuit-Iron/blob/38782ecae768cf05cc2ed6fe72c8135211408350/rewrite-engine/construct-cycle.mjs) · [Independent week audit](https://github.com/extracteddeath/Pursuit-Iron/blob/38782ecae768cf05cc2ed6fe72c8135211408350/rewrite-engine/construct-week.mjs)

**Owner acceptance.** In the continuity branch, compare every protected muscle’s direct sets **and direct days** against the matched baseline before accepting a candidate. A chest comparison and phase-total ratio can both pass while another muscle loses exposure. Surface each shortfall with its binding constraint and a reviewed alternative. Apply that check separately to the six registered High-traps zero-direct cells (PPL 3/4/5 at 40 min, PPL 4 at 60, Upper/Lower 5/6 at 40). Four predate the recent regression. Their common output does not establish a common cause. This follow-up ran only the lat case.

### High-priority traps after the weekly redistribution changes

At shared `689196aaebe33f1dc7c5138029cd74d85018d114`, **five of the six previously zero-direct plans still assigned zero trap sets throughout**. Four-day PPL at 60 minutes now trains traps in all seven building weeks. These are synthetic generated prescriptions. Keep the comparison scoped to the [focused runner](https://github.com/extracteddeath/Pursuit-Iron/blob/689196aaebe33f1dc7c5138029cd74d85018d114/rewrite-engine/focused-release-quality.mjs) and its exact inputs. It uses advanced high volume, High traps, a two-barbell-visit cap, registered matrix equipment, no bodyweight, no supersets, no warmups and the original exclusions and main-lift anchors.

| Split / days / minute cap | Direct trap sets, weeks 1–4 / 5–7 / 8–10 | Longest generated session |
|---|---|---|
| PPL / 3 / 40 | 0,0,0,0 / 0,0,0 / 0,0,0 | 40:00 |
| PPL / 4 / 40 | 0,0,0,0 / 0,0,0 / 0,0,0 | 39:50 |
| PPL / 5 / 40 | 0,0,0,0 / 0,0,0 / 0,0,0 | 40:00 |
| Upper/lower / 5 / 40 | 0,0,0,0 / 0,0,0 / 0,0,0 | 39:55 |
| Upper/lower / 6 / 40 | 0,0,0,0 / 0,0,0 / 0,0,0 | 39:55 |
| PPL / 4 / 60 | 2,2,2,2 / 2,2,2 / 0,0,0 | 60:00 |
| PPL / 3 / 60 (duration control) | 0,0,0,0 / 2,2,2 / 2,2,0 | 59:55 |

**Single placement test.** In PPL / 3 / 40, hypertrophy week one, the direct trap minimum was 0, preference 1.378 and actual 0. Push/Pull/Legs measured 40:00 / 39:00 / 39:50, with four visits each. The generated contract allowed four visits per day. Appending two sets of any of its eligible pull-day options (`kelso-shrug`, `machine-shrug`, `smith-shrug`) preserved every original exercise, direct set and direct day but produced 42:25 and five pull visits. The week audit returned both TIME:d2 and VISITS:d2. Even removing the visit ceiling would leave a 145-second overrun.

Keeping the other days fixed, we replaced each pull visit in turn with two Kelso shrug sets. Replacing wrist curls removed the only two direct forearm sets and failed the fractional forearm floor. Replacing hammer curls removed the only two direct biceps sets and failed the direct biceps floor. Replacing the chest-supported row removed four direct upper-back sets and failed rear-delt dose and the row pattern. Replacing the close pulldown removed four direct lat sets and failed the lat floor and vertical-pull pattern. Each affected muscle also lost its exposure on that pull day. None of these swaps passed. No recovery budget was supplied. These checks establish the constraints on the simple placements, leaving multi-day, multi-exercise alternatives open.

**Reproduction and owner acceptance.** Use the preceding single-cell constructor probe against this SHA with the seven split/count/minutes tuples above. Read each selected week's `direct.traps.actual / 1000` and maximum audited day seconds. For PPL / 3 / 40, match week one's selected rows to the live `constructCycleOnce` contract. Append or replace the specified rows and call `auditConstructedWeek` without changing limits. The next test is a linked whole-week review: preserve other muscles’ direct sets **and days**, check movement coverage, setup, rest and hard time limits, and show any tradeoff before approval. Permit nine exercises where the actual contract and time permit them. If High traps remains unserved, surface the zero and the constraints; the zero minimum alone cannot justify calling the priority achieved. No saved-program, recovery-outcome, native or device claim follows from this check.

### Can a linked exchange rescue week one of three-day PPL at 40 minutes?

**The first structural constraint is placement.** In the exact selected week-one contract at `689196aaebe33f1dc7c5138029cd74d85018d114`, all eligible options giving full direct credit for upper back, lats, forearms, biceps or traps occur on Pull (d2). None covers two of those five direct targets. The original four visits supply 4/4/2/2 sets to the first four targets. Maintaining those exposures and adding two direct trap sets requires at least five Pull visits using this option pool. Moving a candidate to Push or Legs would require different placement authority.

**Linked substitutions.** Replace either pulling-day curl (wrist or hammer) with two Kelso shrug sets. For each, test the original other days and every single same-day Push or Legs substitution for an unrequired row with identical direct-credit keys, unchanged set count inside the replacement's bounds, and an unused eligible ID. That gave 19 distinct other-day changes per curl and two unchanged controls. Zero of 40 passed the exact weekly audit. For example, replacing five machine-extension sets on Push with five cross-body cable-extension sets retained the triceps dose. Replacing wrist curls on Pull still failed the fractional forearm floor and lost its two direct forearm sets and only direct day. Replacing hammer curls instead failed the direct biceps floor. Neither is a protected alternative.

**Quantified review option.** Keep Push and Legs intact. For the five Pull targets above, enumerate every admitted option at exactly 4/4/2/2/2 sets (3 × 6 × 3 × 6 × 3 = 972 combinations). Audit every row list with the unchanged contract. Of these, 108 preserved every other weekly direct total and passed all checks apart from day time or visits. The shortest among those took **42:25**. One such Pull day is chest-supported row ×4, close pulldown ×4, cable wrist curl ×2, cable curl ×2 and Kelso shrug ×2. Existing direct training days are preserved. The 40-minute audit explicitly refused both TIME:d2 and VISITS:d2. Permission for a fifth exercise alone leaves a 145-second overrun. A longer Pull day and a fifth visit are two choices to present for review; this pass did not approve either. No fatigue budget or individual recovery observation was available.

**Reproduction.** Reuse the previous probe with `node --input-type=module - ppl 3 --reviewed-release`, duration 40 and week index 0. From the captured contract, filter d2 options by `credits['direct.' + muscle] === 1000` and by the stated set bounds. Take the Cartesian product, retain the original d1/d3 rows, and call `auditConstructedWeek` for each. Compare each direct ledger and the day IDs that supplied it. Rank only candidates whose remaining issues are contained in TIME:d2 and VISITS:d2. This result covers the frozen contract and bounded substitutions. A newly reviewed schedule or wider exercise-placement policy needs its own construction and recovery checks.


### Ordered pairing and direct biceps priority across phases

Synthetic shared Builder probe at `6ed867ea910fb944859fa677ce40ce050f996d1e`. The paired eight-week cycle was accepted and saved in memory. Week 1 Push contained four persisted `ordered_sequence` groups, including pec-deck → machine-ext. A dated proposal scheduled all 24 sessions but its PPL priority-transfer attempt returned `PRIORITY_TRANSFER_UNAVAILABLE`. The accepted calendar contained seven biceps gaps (166.51–167.27 hours rounded, required 18 hours), with no priority trial flag. The matched four-week paired block had 12 sessions, three biceps gaps and no priority trial flag. These are planned intervals. No workout or recovery outcome was observed.

| Week | Direct biceps sets | Secondary biceps set equivalents | Direct chest / triceps | Longest session |
| --- | ---: | ---: | ---: | ---: |
| Hypertrophy 1 | 6 | 4 | 10 / 14 | 84:15 |
| Hypertrophy 2 | 6 | 4 | 10 / 14 | 87:20 |
| Hypertrophy 3 | 6 | 4 | 10 / 14 | 89:25 |
| Hypertrophy 4 | 6 | 4 | 10 / 14 | 89:35 |
| Strength 1–2, each | 6 | 3.75 | 8 / 7 | 63:40 |
| Peak 1 | 4 | 3 | 5 / 5 | 43:45 |
| Peak 2 | 3 | 2.5 | 3 / 3 | 36:25 |

The four hypertrophy rows matched across both paired drafts. The unpaired eight-week control matched every displayed dose and all session times. The source guards explain the scope: `priorityBlock` in `rewrite-engine/automatic-intent.mjs` returns its baseline for pairing permission or multiple phases. The host requires transfer evidence in every week for a timed priority trial. This probe identifies a missing reviewed hypertrophy opportunity when pairing is selected. It establishes neither room for extra sets nor a defect in the Peak taper.

**Replication.** From the repo root run `node --input-type=module`, import `createSharedEngine` from `./rewrite-engine/shared-host.mjs`, and initialize with today 2026-12-27 and now at midnight UTC. Call `creditReviewFromDraft` and `reviewWeeklyOptimization({draft,availability,splits:[]})` through the JSON host. Use state `{kind:1,goal:0,exp:2,split:'ppl',days:3,len:90,mus:{chest:1,biceps:1,triceps:1}}`, blocks hypertrophy_accumulation × 4, strength_accumulation × 2, peak × 2, and adv `{blockWeeks:4,volumeApproach:'high_volume',allowBodyweight:false,allowSupersets:true,automaticPairing:'ordered_sequence'}`. Provide 56 daily 90-minute windows starting 2026-12-28 at UTC hour `10+2*(i%7)`, zero-based, with anchorDate 2026-12-28 and minimumHours 18. For the single block use kind 0, omit blocks and provide 28 windows. For the cycle control use allowSupersets false and automaticPairing none. Inspect `weeks[].muscles`, `sessionFit`, calendar gaps and attempts. For actual groups inspect the synthetic `createPlanFromDraft` saved workspace.

**Owner acceptance.** Review a phase-scoped candidate preserving actual pair IDs/order, the 5,400-second ceiling, all other weekly direct totals and direct days, main prescriptions and rolling workload. Require dated evidence for an extra curl day across boundaries. Permit the agreed Strength and Peak doses to remain unchanged. Return the binding constraint when no candidate qualifies. Native execution, cold reopen and physiological outcomes remain unverified here.


### Web 1179 curl mix — matched six-day PPL control

Synthetic intermediate, six-day push/pull/legs Builder cycle, full gym, no priority overrides, 60-minute cap. At [web 1179](https://github.com/extracteddeath/Pursuit-Iron/blob/a83d82215fba00f682f23a452f632ab8527b86e1/rewrite-engine/automatic-intent.mjs#L1827), both constructions returned `cycle_constructed_for_review`. The reviewed mix returned `{accepted:true,turn:true,weeks:9}`. Each count below is per week.

| Weeks | Phase | Biceps-biased / brachialis-biased curl sets, control → mix | Direct / total credited biceps, both | Longest mixed session in each week |
|---|---|---|---|---|
| 1–3 | Hypertrophy accumulation | 5 / 0 → 2 / 3 | 5 / 11 | 45:25, 45:25, 47:30 |
| 4–5 | Hypertrophy accumulation | 6 / 0 → 3 / 3 | 6 / 12 | 47:30, 47:30 |
| 6–8 | Mixed accumulation | 5 / 0 → 2 / 3 | 5 / 11 | 42:00, 42:00, 42:00 |
| 9 | Mixed accumulation | 6 / 0 → 3 / 3 | 6 / 12 | 45:05 |

Compared the union of muscles in both weekly ledgers. Every direct count held in every week. The only credited change was forearms, 0 → 0.8 on the engine’s rounded weekly ledger, with zero direct forearm sets throughout. All 54 generated sessions fit the cap. This is evidence of preservation in one accepted recipe. Production reviews credited totals with a 1.01-set tolerance plus range and audit guards. The [shared priority-transfer review](https://github.com/extracteddeath/Pursuit-Iron/blob/11df534ff8ab28ee72b4e1201c9e6aa0e4df203c/rewrite-engine/program-options.mjs#L74) separately checks direct and combined dose. These are different operations. Retain this recipe as a positive control for future direct-volume protection. A separate accepted case with a direct-set decrease would be needed to demonstrate such a loss.

**Reproduce.** Use the six-day PPL recipe in [curl-mix.test.mjs](https://github.com/extracteddeath/Pursuit-Iron/blob/a83d82215fba00f682f23a452f632ab8527b86e1/rewrite-engine/curl-mix.test.mjs). At the release SHA, run Node in module mode from the repository root. Build `input={...reviewBuilderRequest(draft).normalized.input,catalog:EXERCISES}`; destructure `const {curlMix,...baseline}=input`. Call `planAutomaticCycle` on baseline and input. For corresponding weeks compare `weekDose(week,EXERCISES)` fields `direct` and `sets`, sum prescribed sets by `isCurl` and `brachialisCurl`, and take the maximum of `week.audit.days[].seconds`. This checks generated prescriptions only.
