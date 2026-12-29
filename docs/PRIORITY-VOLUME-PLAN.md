# Priority volume implementation plan

## Goal

Improve dedicated work for priority muscles within the existing split and available minutes. Use the athlete’s actual preferences and recovery history. Keep unmet preferences visible when the search cannot safely improve them.

## Coordinated trials

Use reviewBlockProgression with targets (one to four unique direct muscle IDs), current feedback and optional allowCompoundReplacement. The single target interface remains available. Performance gates are independent. Poor recovery prevents increases. A reduction requires evidence from the affected lift. Completed work, already scheduled changes, manual choices and future dose dependencies remain protected.

Search up to 128 combinations per weekly roster against the same clock and recovery budgets. Try up to three highest-slack combinations through prescription reconstruction per roster. Return a hold when the search cannot verify the complete set of earned edits. This bounded search cannot prove a split impossible.

Optional swaps use the default registered gym and the same movement family. Preserve direct, regional and secondary coverage. Reject added fatigue in any catalog category, existing duplicates, discouraged lifts and progressing slots. The only time saving comes from the builder's standard 70-second unilateral allowance becoming a 35-second bilateral allowance. Keep setup and rest intact. Catalog fatigue scores are estimates. Loads require separate review.

One approval covers the visible compound replacement in every remaining planned week of the same automatic block and the immediate week's set edits. The replacement and prescriptions are reconstructed and saved in one transaction. Later set changes require new observations and approval. Conditional projections do not change later prescriptions.

## Block progression

Call reviewAdaptiveWeek for the observed muscle targets and current revision. Pass a direct target and current muscle feedback to reviewBlockProgression. The host replays finished workouts from its own workspace, up to twelve consecutive same-phase weeks. It accepts no caller-supplied history or dose. Use the existing feedback fields planId, planRevision, weekId, target, recovery and discomfort. To request an increase, also set availableTime and wantsDoseExperiment to true.

- Keep productive volume. Sparse, mixed or stale evidence cannot justify an increase. A hold leaves authored programming intact. Check the weekly planned count against the observed goal when the ramp differs.
- Consider one additional direct set after four matched flat weeks with stable per-slot doses, reps in range, recorded reserve matching the prescription, adequate recovery, no discomfort and explicit athlete interest. Defer during recovery concerns, mixed performance or recent misses elsewhere.
- Consider removing one direct set after repeated misses or repeated regression and reported poor recovery without pain. Protect the floor. Only a matching affected isolation can give up a set. Reject losses of another muscle's direct or secondary work.
- Preserve paired, advanced, manual and protected lifts. Rebuild each candidate's weekly audit, including recovery windows and session seconds. Show candidate overruns in seconds. Preserve downstream predecessor constraints. A scheduled increase already at the goal needs no extra set.
- Each later week is conditional. Only the immediately upcoming week can receive a fingerprint after the existing prescription review. Call acceptBlockProgression with accepted true and that fingerprint. Rebuild and match the review before saving. Repeat after training. Do not copy the change across a deload or phase boundary. This is a reviewed prescription edit with existing ownership and Undo semantics.

Local simulations use synthetic workouts logged through the shared host. A four-week full-body scenario with six completed sessions and poor recovery reduced standing calf raises from three sets to two in week four. Weekly calves went from seven to six and the session from 4,775 to 4,650 seconds under a 4,800-second cap. Cold replay preserved every other muscle and prior weeks. In a separate five-week dumbbell block with eight sessions logged, both biceps additions failed time review by 20 and 35 seconds respectively.

An additional novice two-day dumbbell simulation used a nine-week block, a 105-minute cap and a registered dumbbell rack. Eight logged sessions at 50 lb, 12 reps and two reps in reserve yielded four comparable triceps weeks. With adequate recovery and explicit trial feedback, week five gained one Tate press set, from 5,275 to 5,400 session seconds. Weeks six through nine already had five triceps sets. Cold replay confirmed 4/4/4/4/5/5/5/5/5, all sessions within budget, all other weeks identical and every other muscle's direct work unchanged. These are test inputs, not universal training prescriptions.

## Frequency trials

For a matched plateau, try redistributing sets across existing training days when the largest and smallest direct sessions differ by two sets or more. With the same number of days, sort sessions by direct sets and compare cumulative totals from busiest to lightest. At least one total must fall and none can rise. This accepts 4/4/2 to 4/3/3 and rejects simply moving the busiest session. A new exposure still needs to reduce the peak.

For each other muscle with four weeks of history, preserve the lowest completed direct total during the ramp and reach at least the amount achieved in three of four weeks by the final week. For example, 8/10/10/10 protects 10 at exit while 8/9/9/10 protects 9. This is a conservative proposal filter. It cannot establish an individual's optimal volume.

The adaptive review treats reported poor recovery as a constraint even with sparse comparable performance. Defer added work, unrelated frequency trials and priority rotation. Preserve review of spacing for repeated misses with poor recovery. All proposals remain opt-in.

## Chest progression across phases

The 18-week builder regression uses an advanced five-day ULPPL cycle, 90 minutes, full equipment, balanced volume, two barbell movements per day at most, no supersets or bodyweight, chest and arm priorities, two bench exposures (one incline), squat, deadlift and overhead press. This is a generated comparison with the revised reference, not a transcription.

On the 3963cc6d baseline, direct chest work stayed at 11 sets and the strict audit failed in weeks 5 through 10. Adding work only during growth violated direct chest continuity in week 11. Adding a strength isolation alone then failed day balance. For this pattern, distribute chest isolation across existing press days, carry a minimum visit into strength and move a redundant triceps isolation to an eligible lower day. Replace a raise with a lower shoulder cost variant. Respect lower-day consent, equipment, set and clock limits. Reject any loss in direct or weighted volume or frequency, any higher modeled weekly fatigue axis or any changed peak session. The search is limited to eight trials.

The generated direct chest series becomes 11/11/12/12/13/13/14/14/15/15 and then eight per strength week. Each arm priority still lacks one preferred set in weeks nine and ten. Reopen the saved cycle and check every week, including the final four two-set lifts. The generated weekly totals start at 100, reach 121, hold at 69 in strength and taper through 35/28/8. The reference opens at 106, holds 76 in strength and opens peak at 28 plus an optional six. Remaining work includes matching block-specific lift placement, handling the optional speed day separately and verifying primer timing, rest and tests. No physical recovery measurements are inferred.

## Single weekly shortfalls

For eligible automatic three- and four-day hypertrophy plans, try a targeted correction when all strict violations identify one muscle and one rule. A weekly minimum or priority gap can use another set on an existing isolation or a new isolation on a day already training that muscle. A frequency gap needs a new direct exposure. Try a shorter setup, move spare isolation work or offset fatigue with a compatible variant. Screen up to 180 combinations and reconstruct up to 12 complete cycles. Preserve direct and weighted muscle volume, frequency, ledger limits, session caps and the seven weekly fatigue measures.

Against 5d66ee36 the 72-draft sweep improved from 67 to 70 strict passes. All 67 retained their reported gaps and rounded minutes. These intermediate four-week cases use balanced volume, full equipment, no bodyweight or supersets. All three still disclose preference gaps.

| Split and priorities | Result | Longest session |
| --- | --- | --- |
| Three-day Upper/Lower, 65 min, chest and quads | Spread core work across two days. Chest rises from eight to ten direct sets. | 3860 seconds |
| Three-day Full Body, 70 min, chest, biceps and triceps | Direct side delts rise from five to six sets. | 4170 seconds |
| Three-day Full Body, 70 min, chest and biceps | Direct triceps rise from four sets on one day to six across two. | 4160 seconds |

Upper/Lower still fails for three days at 65 minutes with back and biceps, and four days at 60 minutes with chest and quads. At the same caps the picker verified Full Body Patterns and PPL for the former with shortfalls, and Torso/Limbs for the latter with preferences met. Leave split changes to the athlete.

## Block-specific automatic extensions

Use optional inclusive startWeek and endWeek on automaticTechniques, numbered from one in each block. Use slotIds to distinguish separate appearances of the same lift. Eligibility still requires the ordinary effort, priority, time and recovery checks. Previously configured automatic policies keep their candidate pool. Newly supported partials for seated calf raise, rear delt fly and lying dumbbell extension require explicit slots in automatic mode.

The revised 10/5/3 reference is a comparison case, not a global prescription. Check the 106-set opening week, 76-set strength bridge and 28-set peak opening with an optional six-set speed day separately. Do not project opening totals onto the test week. The single-lift regression verifies a weeks 6–10 extension window, with no additional working sets. Full roster generation, optional pre-work singles, exact single drops and myo-rep match sets, and the final rest-to-test calendar remain independent acceptance items.

## Repeated rows and upper-back excess

Only consider this exchange on automatic three-day Full Body accumulation when upper-back credit exceeds the ceiling every week, pushes lag pulls, and the strict audit has no other issues. Leave explicit regional priorities alone. Require three row days before replacing one repeated row with a lat-focused vertical pull on a day without one. Restore rear-delt work on that day, free time with a lower-setup variant and put additional chest work on another existing chest day. Screen at most 96 combinations and rebuild at most 12 cycles.

Count the regional shift explicitly. Total back work, combined regional direct sets and all other muscle volumes and frequencies must hold or increase. Keep two direct upper-back days and meet the original audit target. The direct regional floors follow the new prior week's distribution. Do not carry the excessive prior row dose forward as a required minimum. Reject higher weekly fatigue on any tracked axis, violated limits or any remaining strict failure.

Compared with 4ca77b52, the intermediate 85-minute Full Body case with biceps, back and triceps priorities, balanced volume, full equipment, no bodyweight and no supersets moves from 12 upper-back and 4 lat direct sets to 8 and 8. Weighted regional sets change from 13.6 and 8.8 to 11.2 each. The upper-back ceiling stays at 13.4. Back stays at 16 direct sets. Direct chest goes from 9/9/10/11 to 11/11/12/13. The longest session is 5060 seconds. Excluding the reverse hyper retains the strict failures.

## Tight three-day exchanges

After the ordinary push/pull correction fails, a three-day chest deficit can trigger up to twelve reconstruction attempts. Look for a faster variant of the same movement, a lower shoulder load alternative and, where needed, up to two isolation sets transferred between existing exposures. Keep every original muscle's direct and weighted volume and frequency. Require no increase in any weekly fatigue axis and recheck the cycle, session limits and strict audit. Use the existing equipment catalog and exclusions. These are modeled constraints. No individual recovery observations are inferred.

Compared with a654d69e, the intermediate four-week full-equipment cases below use balanced volume, no supersets and no bodyweight. Both replace three hip thrust sets with reverse hypers and add two cable fly sets. The setup model saves 120 seconds on the replacement and spends 45 on the fly.

- Full Body at 70 minutes, back and biceps. Replace the rear delt row with a reverse pec deck. Direct chest increases from 9 to 11 each week. Longest session 4170 seconds. Excluding reverse hypers leaves the original imbalance visible.
- Upper/Lower at 80 minutes, biceps, back and triceps. Use a cable lateral raise and transfer one triceps set from the first to the second day in week four. Chest goes from 8 to 10 each week. Longest session 4775 seconds.
- The 65-minute Upper/Lower draft lacks sufficient time in this search. The 85-minute Full Body draft also exceeds the upper-back ceiling. Neither receives a strict pass.

## Push and pull balance

On automatic, single-block hypertrophy drafts with muscle priorities, check whether the only strict failures are push/pull imbalance in one direction. Try up to three extra sets per week on the underrepresented side, across existing exercises first. If necessary, try a new isolation only on a day already directly training that muscle. Search at most twelve orders including up to six isolation alternatives. Keep previous set counts as floors. This repair has its own budget and returns on success. The ordinary priority search still has six attempts.

Reconstruct each complete proposal with normal equipment, workload, set, timing and recovery checks. Reject any remaining strict violation, lost original set, changed prescription, lower muscle credit or relaxed ledger minimum. Keep the original path if the trial fails. This does not move work to new training days or change rest.

Four-week Upper/Lower regression fixtures use full equipment, balanced volume, no bodyweight and no supersets. The comparison is against 5f2959d6.

| Experience and priorities | Days and cap | Change | Longest session after |
| --- | --- | --- | --- |
| Intermediate, biceps/back/triceps | 4 × 75 min | One pec-deck set on day three in week four | 68m 10s |
| Advanced, biceps/back/triceps | 4 × 85 min | Machine press and incline Smith press across days one and three. Chest goes from 8/9/9/11 to 11/12/12/13 | 84m 55s |
| Advanced, back/biceps | 4 × 90 min | Two cable fly sets on day one each week | 83m |
| Intermediate, back/biceps | 3 × 65 min | Unchanged. Push 8.5 and pull 18.8 still fail | 63m 50s |

The 85-minute program keeps 20 direct back sets each week and 11/12/12/12 each for biceps and triceps. The remaining back preference gaps stay visible. The host entry with its prelude under Node and the web API agree on all four reopened weeks. This does not cover Android bundling or device execution.

## Shared program quality

Apply the same strict audit to every builder family, including drafts with limited time. Preserve the existing constrained review separately. Report direct priority gaps in hypertrophy and mixed accumulation weeks using the credit review's own rounded preferences, floors and flexible curl rule. Missing evidence is unverified. Strength and taper weeks do not inherit hypertrophy targets. A strict pass can coexist with a direct shortfall. Keep custom creation and explicit recovery approvals available.

Before finalizing eligible automatic programs, use at most six reconstruction attempts in total. Try one additional direct set for each of up to two distinct priorities on existing lifts from the first sustained deficit through the block's end. Prefer larger deficits and lower systemic fatigue. Keep days, other lifts, rest and prescriptions fixed. Reconstruct the complete cycle with the normal time, fatigue and dose limits, then reject any trial that changes preferred targets, lowers minimums, loses direct or weighted volume or fails the strict audit. A higher subsequent minimum can result from a higher prior dose. Authored pairings, manual choices, recovery transfers, locked weeks, custom allocations and personal phase sources retain their existing paths. The additional search is bounded and does not guarantee all preferences.

After a successful reconstruction, calculate remaining time and deficits from the accepted plan. Keep the first adjustment if the second fails. Recheck the complete cycle against the first result, including its new minimums.

With intermediate five-day ULPPL, full equipment, balanced volume, four weeks, 90 minutes, no supersets or bodyweight and side delts, rear delts and biceps prioritized, the second pass adds one machine curl set on day one in weeks three and four. Against c83f313f the longest session goes from 3065 to 3130 seconds. Biceps go from 9/9/9/9 to 9/9/10/10. Side delts stay at ten and rear delts at eight. The remaining rear-delt gaps are 1/1/2/2 after reopening.

A local comparison of 72 four-week drafts (Upper/Lower, Full Body and ULPPL, intermediate or advanced, 60 to 100 minutes) found 61 strict passes on each revision. Only the ULPPL example above changed reported gaps or rounded session minutes among passing drafts. Of the 11 existing failures, seven involved push/pull balance, two missed a focus target, one had low muscle volume and one had insufficient frequency. Reproduce the balance case with intermediate three-day Upper/Lower at 65 minutes, back and biceps, otherwise the same settings as above. Week one has 8.5 push and 18.8 pull. Check redistribution before suggesting a longer session.

The intermediate full-equipment four-day Upper/Lower biceps case at 90 minutes moves from 9/9/9/9 to 9/9/10/10. One extra preacher curl set costs 125 seconds in weeks three and four. The two-day dumbbell case at 60 minutes still has four direct chest and six direct biceps sets. Its weekly gaps remain visible after reopening. The shared JavaScript checks ran in a standalone V8 module harness during a workspace outage. Independent Kotlin generation and the Android bundle were not verified.

## Reproducible baseline at be039250

Use synthetic advanced high-volume Push/Pull/Legs with three days, 90 minutes per visit, chest, biceps and triceps prioritized, bodyweight and supersets disabled. Use four weeks of hypertrophy followed by four of mixed accumulation. Compare the flexible draft with daily 16:00 UTC availability starting 2026-12-28 for 56 days. These dates test the scheduler and are not user availability.

| Measure | Flexible draft | Dated proposal |
|---|---:|---:|
| Direct biceps sets per week | 6 | 9 |
| Biceps days per week | 1 | 2 |
| Weeks below the program audit’s combined biceps target | 3 | 0 |
| Weeks below the program audit’s combined chest target | 5 | 5 |

Nine dedicated sets still leave a gap against the rounded direct preferences of 13–14. Do not present combined credit as direct fulfillment. The longest dated session is 5,395 seconds. The five-second margin is an estimate.

## Phase 2 results for the dated, unpaired fixture

| Weeks | Direct chest before and after | Combined chest before and after | Longest modeled session |
|---|---|---|---|
| 1–4 | 10 to 12 | 12.5 to 14.5 | 90 min |
| 5–8 | 10 to 13 | 11.3 to 14.3 | 88 min 40 s |

All five combined chest misses cleared. Each week retains nine dedicated curl sets, including two rope hammer sets. The separate builder branch’s curlShare at aa410801 counts those as two of nine under Biceps. It does not create a second target. Both volume reports were compared independently with the prior dated cycle.

The proposal keeps the same exercises within each phase. It consolidates two squat variations into five Bulgarian split squat sets, exchanges one squat set for a leg extension, distributes extensions and reverse hypers between Push and Legs and splits cable flies over those days. The squat pattern remains above its preferred minimum. No changes to session caps, rest duration or credit weights. The first block has no time buffer on Legs.

Require at least 48 hours from session end for chest, quads and glutes as well as biceps, retaining longer requirements. Recheck the actual executable plan and dates before saving. Keep the prior proposal if the extra exposure cannot pass. The direct preferences and independent Kotlin verification remain open.

## Phase 3 flexible curl selection

The shared classifier comes from feat/builder-swaps at aa410801. Count noncompound elbow flexion with full biceps credit toward one direct target. For flexible advanced PPL and custom drafts, retain the existing best block first. The additional search protects both curl styles, ranks total dedicated gains first and favors a more even mix on ties. There is no fixed brachialis quota. The three-day coordinated pass below permits a one-set change of grip to open a second pattern. Row and pulldown credits still count toward the session ceiling.

For a new curl day, require an intervening session on both sides throughout the repeating schedule. With three days, raising frequency still requires a separate dated review. Reprice every session after changing variants or moving isolation sets. Keep protected lifts, explicit pairs and manual work out of this search.

| Four-day fixture | Direct sets before | Direct sets after | Brachialis-biased sets after |
|---|---:|---:|---:|
| PPL, 75 minutes | 6 | 9 | 5 |
| Custom, 90, 105 or 120 minutes | 11 | 13 | 4 |

Compared with 9c619961, the 16 unpaired three-day and four-day fixtures at 75, 90, 105 and 120 minutes held or improved weekly direct and combined credit in both reports. Weekly, peak-session and consecutive-session workload stayed within the prior modeled values on every axis. All 64 weeks fit their caps. Four further 90-minute five-day and six-day PPL and custom fixtures held their volumes and passed the same comparisons across 16 weeks. The two 75-minute four-day PPL misses cleared. No extra sets were accepted in the three-day cases. The 90-minute flexible three-day PPL case still has six dedicated sets. Use the dated proposal when actual windows permit it.

## Three-day compound and isolation exchanges

Compared with fbfbb24c, three of nine flexible, unpaired four-week drafts gained one dedicated curl each week. The remaining six kept their existing volume. Use the same advanced, high-volume settings as the original fixture with the following changes.

| Split and priorities | Cap | Weekly dedicated curls before | After | Brachialis-biased sets after |
|---|---:|---|---|---:|
| PPL, back and biceps | 100 min | 5 each week | 6 each week | 2 |
| Custom, chest and arms | 90 min | 9, 10, 10, 10 | 10, 11, 11, 11 | 2 |
| Custom, chest and arms | 105 min | 12 each week | 13 each week | 4 |

The PPL exchange uses a row with less biceps credit, changes curl and rear-delt variants and redistributes hinge and hip extension work. The combined biceps credit stays at ten. The 90-minute custom plan keeps a compound pulldown on the first day and uses straight-arm pulldowns on the third. It trades one conventional curl for a two-set hammer visit. The 105-minute plan also shifts one conventional set to introduce a second hammer visit. Preserve every muscle's direct and combined credit and both back regions. Keep compound vertical pulling at or above its preferred pattern floor.

Recheck session time, weekly and peak single and consecutive session costs, and adjacency across the week boundary. Do not assume a recovery interval from flexible day order. Use the existing dated review for additional adjacent exposures. The 90-minute custom fixture has zero audit findings. The 105-minute fixture retains the existing high lat volume flags. The 100-minute PPL fixture still misses combined back and biceps targets. The original flexible 90-minute PPL case remains at six direct sets.

## Flexible second exposure on base 11df534f

For the four-week, 90-minute advanced PPL baseline above, reviewWeeklyOptimization can propose five direct sets on Pull and three preacher curls on Legs. Two hammer sets remain. Weekly direct volume rises from six to eight and the residual direct gap falls from seven to five. The combined count reaches thirteen. Cable fly, row, triceps, rear delt and hip extension changes plus one hamstring set moved to Pull preserve other muscle totals in both reports. All twelve projected sessions fit. The longest remains 89 minutes 35 seconds.

Peak single-session modeled loads before and after were systemic 78 to 75, axial 20 to 14, lower back 24 to 21, grip 30 to 29, shoulder 34 to 32, elbow 18 to 17 and knee 37 to 36. Check weekly totals and peak loads across contiguous session counts. Flexible dates cannot establish 72-hour or 168-hour projections.

This is an optional shared-engine draft. Recheck revision, workload and interval on creation. On scheduled start, check performed sets from replayed history, including after reopening. A qualifying biceps session must wait at least 48 hours from the previous qualifying finish, longer where observed spacing requires it. Return eligibleAt on refusal. Keep the ordinary draft available for unrestricted scheduling. Test with node --test --test-name-pattern='flexible PPL' credit-host.test.mjs in rewrite-engine.

## Flexible third exposure on base 59ae206b

The same 90-minute fixture now offers nine direct sets in each of four weeks. Push has two preacher sets, Pull has two conventional and two hammer sets, Legs has three dumbbell curl sets. Combined credit reaches fourteen. The subsequent preference review accepts nine direct sets. The longest session is 89 minutes 35 seconds. Both volume reports preserve other muscle totals.

A lower-elbow-load incline press alone raised shoulder demand. Moving two lateral raise sets to the existing Y raise and changing Pull to seated leg curls qualified the rebuilt week. One core set moves from Push to Pull. Relative to the ordinary draft, weekly systemic workload drops by seven to eight model units, shoulder by eight, elbow by two and grip stays level. Relative to the two-day alternative, weekly systemic rises by three to four and grip by one, shoulder falls by one and elbow by two. No single-session or consecutive pair peak rises against either option. Weekly and longer contiguous peaks stay within the original draft. These are model scores.

The shared host reviews the two-day version first and returns it if three exposures fail. Pass allowThirdCurlDay=false to stop after two. A successful three-day review includes twoDayAlternative.draft and weekly workload differences. Neither is applied automatically. Recheck both baselines on creation. Reject three sessions whose durations and three required rest intervals cannot fit a recurring 168-hour week. Actual spacing still depends on logged finishes. The regression reopens between each visit, checks early starts on all three transitions and starts the next Push after recovery. A 55-hour interval cannot fit this fixture.

Run node --test --test-name-pattern='flexible PPL|a third PPL|verified PPL supersets' credit-host.test.mjs from rewrite-engine. Native issuance and presentation remain separate.

## Flexible PPL preference and setup review on base da4678c4

Nine direct sets satisfy the automatic preference for advanced high-volume unpaired flexible three-day PPL with biceps prioritized. Keep higher hard floors. The optimizer stops at nine and checks for a third day only when a gap remains. A suitable row may stay in place. The engine can combine a shorter hip extension with cheaper curl, extension, fly and rear delt choices. In the 75-minute chest, biceps and triceps fixture the old hip thrust setup takes 165 seconds. Reverse hyper and preacher curl each take 45 seconds. That saves 75 seconds of weekly setup, with full prescribed rests. The response includes setupSecondsSaved for every week.

The four-week sweep used 60, 70, 75, 80, 85, 90, 95, 100, 105 and 120 minutes, no bodyweight, no supersets. Eleven of forty cases improved from six direct sets with both muscle reports preserved, no final program audit violations and all sessions in budget. These are comparisons against ordinary generation. The previous 90-minute three-exposure success is included.

| Priorities | Eight direct sets at minutes | Nine direct sets at minutes |
| --- | --- | --- |
| Biceps | 80 | 70, 85, 90, 95, 100, 105, 120 |
| Chest, biceps, triceps | 75 | 80, 90 |
| Back, biceps | None | None |
| Chest, back, biceps, triceps, traps, forearms | None | None |

Keep the original or offer another reviewed split for the remaining cases. A failed transfer does not prove a split is impossible. A longer time budget can generate a different starting roster.

### Day picker contract

Call builderDayChoices with {draft} for ranked candidate IDs and candidateCount by training days. Custom stays in its own editor. Add verifyDays for the selected day count to build and audit those candidates. Show verifiedCount only after verification. A missing count means unchecked, zero means none passed. Keep unavailable reasons visible. Mark requiresRecoveryReview entries and request reviewWeeklyOptimization before accepting their special schedule. The query does not persist a plan. Avoid running full verification on every slider change.

For the chest, biceps and triceps fixture, three days has eleven candidates. At 20 minutes zero passed. At 90 minutes four passed directly and PPL required recovery review. No visible builder changes were made in this pass.

### Incremental verification and ranking on base 3673d79d

Use builderDayChoices with draft, verifyDays and a positive integer verifyLimit. Each call checks at most that many additional splits. Repeat in the same engine instance until pending is empty. Without a limit the selected count is fully checked. While pending is nonempty, display checkedCount out of candidateCount and provisional fits from verified. Only the completed result supplies verifiedCount and recommended. A completed zero has recommended set to null. The preview cannot start or approve a plan.

The host keeps up to four sets of summaries keyed by the draft settings, workspace revision and date. Switching selected days or split reuses those summaries. A check-in changes the revision. The host also checks for changed recovery context on history-dependent PPL trials. Rebuild the chosen draft through normal review before saving. Suggestions in unavailable are possible adjustments, never guarantees. Use the reported issue, deficits or capacity classification when present.

Among splits with comparable building weeks, prioritize the weakest direct-to-preferred ratio across selected muscles, then mean coverage, capped at full credit. No extra points for surplus sets. Break ties by recovery conditions, template fit and longest session. Methods with no comparable targets keep their template-order position within the original recovery grouping. Each priority shows the direct count, preference and week behind its weakest result. Expose longestSeconds and required recovery review.

In the advanced 90-minute chest, biceps and triceps fixture, Full Body Patterns ranked first. The three-day preview had 11 candidates and five fits including conditional PPL. A local run returned a cold preview in 125 ms, the first checked candidate in 4.57 s and all checks in 49.91 s across three batches. The completed repeat rounded to 0 ms. The original two uncached full checks took 41.92 and 42.22 s. This pass improves repeat and partial access. Cold full verification remains expensive. Avoid blocking the full picker on a complete sweep.

Run node --test --test-name-pattern='day picker|split ranking|verified day choices|builder day counts' credit-host.test.mjs from rewrite-engine.

### Initial construction and mandatory time on base a24dcc3c

Catalog credits are reused within one week contract, with equipment, recovery windows and fatigue still evaluated per visit. Internal audits reuse validated definitions and sum selected rows independently. Public audits still validate every supplied contract.

The picker screens unpaired building phases. Only mandatory primary lifts or the gym-available required patterns on days without anchors contribute to the time bound. Exclude optional secondary lifts. Keep equality eligible. PRIMARY_LIFTS_OVER_CAP and REQUIRED_PATTERNS_OVER_CAP include the day, minimum seconds and allowed seconds. The lower bound is not a guarantee that the plan fits at that duration.

Local Node 24 results for four-week fixed hypertrophy, no supersets or bodyweight, advanced high volume and otherwise balanced. The eight full reviews matched before early screening. No verified option was eliminated by screening.

| Experience | Equipment | Days | Minutes | Priorities | Verified |
| --- | --- | --- | --- | --- | --- |
| Novice | Dumbbells | 2 | 35 | Chest, biceps | 0 |
| Intermediate | Home | 3 | 60 | Back, biceps | 0 |
| Advanced | Full | 3 | 90 | Chest, biceps, triceps | 5 |
| Novice | Standard | 4 | 45 | Quads, glutes | 3 |
| Intermediate | Dumbbells | 5 | 45 | Side delts, triceps | 4 |
| Advanced | Home | 6 | 75 | Traps, forearms | 4 |
| Advanced | Full | 3 | 20 | Chest, biceps, triceps | 0 |
| Intermediate | Standard | 4 | 60 | Chest, triceps | 9 |

At 20 minutes the picker now checks four candidates instead of eleven. The seven early refusals previously failed construction. Two runs of createPlanFromDraft in reversed benchmark order returned byte-identical serialized results for all four fixtures. Mean batch time fell from 18.08 to 13.74 seconds. The 90-minute PPL build varied from 6.63 and 9.99 seconds before to 7.32 and 7.02 after. Treat timings as local observations. Full split review remains expensive. See credit-host.test.mjs for early day picker, builder time screen and catalog credit reuse checks.

## Equipment review

Follow-up to the first-build matrix. Both synthetic profiles use balanced hypertrophy for four weeks with bodyweight and supersets disabled. Full Body Patterns now checks the same required compound patterns as construction before spending time on a build. Neither profile has an eligible day-two vertical pull.

- Intermediate, home, three days at 60 minutes, back and biceps. Verified splits increase from zero to one. Upper/Lower had 5.5 weighted hamstring sets against a six-set floor. Replacing three goblet squat sets with two step-up sets and a fourth Bulgarian split squat set yields 6.25 weighted sets, including four direct sets as before. The lower session takes 3,570 seconds with both sides budgeted. Rebuild all weeks and retain the original if any muscle loses credit, working set totals change or fatigue increases. Excluding step-ups reproduces the shortfall. Creation and reopening preserve the revised visits.
- Novice, dumbbells and bench, two days at 35 minutes, chest and biceps. Zero verified splits. Upper/Lower has 65 seconds left on the upper day. Two fly sets cost 205 seconds and two press sets need at least 385 seconds. The picker reports the 115-second overrun for this substitution only. Full Body also fails required movement coverage. These failures do not establish a minimum viable session length.

The subsequent novice Full Body retry reserves two presses and two rows across the week, with a squat first on one day and a hinge on the other. It permits two-set compounds for this trial. It only replaces a failed ordinary draft after the full independent audit passes. A lower bound on required visits avoids unnecessary retries. The construction cache distinguishes the trial from ordinary builds.

With all other choices unchanged, the picker found zero fits from 35 through 55 minutes in five-minute steps. At 60 it found one fit across four weeks, with a longest session of 3,565 seconds. The new week contains 42 sets. Compared with the rejected 60-minute draft, direct chest and back each go from six to four, biceps from five to six, triceps from two to four, quads and hamstrings from three to four each. These meet the audit requirements but do not maximize chest priority. No existing accepted plan is replaced. This is the first tested passing cap in this sweep, not a proof of minimum duration. Nine focused shared-engine tests passed including save and reopen. Independent native generation remains unverified.

Run the two-day novice compound, home upper lower and novice bench tests in rewrite-engine/credit-host.test.mjs when changing eligibility, movement families or visit timing.

## Work in order

1. **Verify the dated cycle.** Rebuild the full phase sequence. Try a lower elbow-load press and curl when the first combination fails. Leave hamstring curls in place when only one day contains them. Require 24 sessions, 15 biceps gaps of at least 48 hours from session end, and nine direct biceps sets each week after save and cold reopen. Run the dated, superset, third-exposure, ordered-sequence and split comparison regressions.
2. **Chest gaps resolved for the dated fixture.** Investigate weeks 2, 3, 5, 6 and 7 first. Compare coordinated press, fly and triceps substitutions with transfers between existing exposure days. Require fewer chest misses, at least nine direct biceps sets in every dated week and zero losses against both volume reports. Keep the current candidate if none qualify.
3. **Improve flexible PPL and custom programs.** Search the existing exposure first. Test rows with less elbow flexion credit while preserving back work, then alternate curls and redistribution of isolation work. Respect the current ten-equivalent session limit. Never infer elapsed hours from day order. If dates are necessary, identify the specific spacing requirement and leave the draft unchanged until reviewed.
4. **Cover powerbuilding and pair modes.** Repeat three-day PPL, four-day PPL and three-day Full Body across 12-week cycles. Compare strength and peak prescriptions exactly. Test no pairs, generated supersets, ordered sequences and manually locked pairs. Validate actual pair membership, transitions, unequal sets and revocation. Include the four-day side-delt deficit. Keep authored work protected.
5. **Close verification gaps.** Compare the program audit and plan credit review separately, including the differing triceps credit of 17 versus 15.5 in week one. Document each weighting policy before changing either. Reproduce the six failing workflows from e1286885 on the parent and candidate where available. Cover shared feedback, physical gallery, ordinary reconstruction, catalog archive, high-volume topology and future renewal. Diagnose fixture drift versus behavioral changes before updating expected values. Run identical serialized fixtures through the web and independent Kotlin generators and record differences.

## Acceptance rules for every change

- Compare each muscle in each week against the reviewed starting plan. Preserve direct, combined and regional credit, required lifts, progression, equipment exclusions and authored choices.
- Compare session seconds against the actual cap, including setup, work, transitions and rest. Never assume pair savings. Count exercises only where an explicit limit applies.
- Reject increases in modeled weekly workload or rolling 72-hour and 168-hour peaks for dated transfers. Verify recovery across week and phase boundaries, including logged training. Hold stale or low-readiness requests.
- Try the existing split first. Only compare approved alternatives after bounded same-split trials. Show residual gaps and require a reviewed decision for schedule changes. No automatic increase in session length.
- Record the exact revision, fixture, before and after volumes, peak workload, longest session, failed checks and save/reopen result. Keep production and UI changes outside this work.
