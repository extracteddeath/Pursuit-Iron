# Phase 4.11 · Independent trainer review

[433 weekly records](trainer-weeks.csv) · [Original inputs and outcomes](program-cases.csv) · [Generation audit](program-audit.md)

**Recommendation.** Show what a plan accomplishes for each requested priority before ranking it. The same weekly totals can hide a single concentrated day, late placement or extra work for a different muscle. Offer the unchanged plan alongside each edit.

## What was checked

Rebuilt all 91 previously saved synthetic cases from the Phase 4.10 inputs using the [shared source](https://github.com/extracteddeath/Pursuit-Iron/tree/d4329cae634d5d021ea5c414f0b6cce6a2da8cf0/rewrite-engine) under Node 24.24.0. Reopened each saved envelope and inspected 353 weeks, 1,437 sessions and 11,284 exercise slots. All weekly set totals, daily modeled seconds and direct quad and side-delt totals matched the prior case file. The earlier ten refused inputs were outside this saved-plan review.

A separate calculation walked the saved exercises in order. It counted working sets with catalog credit 1 as direct, tracked smaller positive credits separately and rederived full back subregion credit using movement family and legacy part. Direct totals matched all corresponding stored direct ledgers checked. This verifies accounting under current definitions. It does not validate anatomy, establish actual recovery or predict growth.

The review also generated 18 four-week individual specialization plans and inspected eight proposed weeks from two Optimize previews. Corresponding Refresh sessions matched those proposals. None of the proposals were applied. No human coach certification, browser or Android device acceptance is implied.

## How to read the CSV

G rows reference the original cases. S rows replace the entire G53 musclePriorities object with one named muscle at specialization. G95 is the matched advanced high-volume baseline without muscle priorities. G73optimize and G74optimize are proposed weeks. Counts of original weeks exclude these additional rows.

The final 20 columns use **direct sets / sessions with direct work / largest single-session dose**. Example 13/2/9 means 13 direct sets on two days with nine on the larger day. The 18 catalog muscles include aggregate back. Lats and upper back are two additional views. Never sum those views into aggregate back or physical sets. The first columns show space-separated session values in stored order. An x means no direct exposure. Supporting credit for S cases sums fractional contributions only. Sets before a target are earlier working positions in stored exercise order. Paired execution may interleave them. Do not infer elapsed time, fatigue or calendar gaps from that count.

## Decision 1 · Is day one overloaded?

Of 353 original weeks, day one was strictly longest in 117, had strictly most sets in 88 and met both conditions in 60. Exclude ties. In 76 weeks some session had less than one minute of modeled margin. In 83 sessions two or more exercises shared a movement family. These are review prompts, not defects or independent population estimates.

Check working time, effort, compound demand, priority placement, equipment transitions and the following session. Compare moving one visit against keeping it. Preserve a requested heavy first day. Never equalize set totals by removing protected work.

All 159 sessions containing a primary_strength role started with one. G75 kept back_squat first on day two through three hypertrophy weeks, two strength weeks and a peak. Its prescription changed from three sets at 5–6 reps to three at 3–6 and two at 3. This confirms role placement for those inputs. It does not test actual load issuance.

## Decision 2 · Which split serves the stated goal?

The five advanced four-day cases all use a 90-minute ceiling, high quad priority and side-delt specialization. Read all four weeks before recommending a split.

| Case | Direct quad sessions each week | Direct side-delt sessions each week | Week one quad distribution | Week one side-delt distribution | Tightest margin |
|---|---:|---:|---|---|---:|
| G53 upper/lower | 2 | 2 | 0, 6, 0, 8 | 10, 0, 3, 0 | 5 seconds |
| G55 full body | 3 | 4 | 0, 6, 3, 4 | 6, 2, 5, 5 | 35 seconds |
| G57 push/pull/legs | 1 | 2 | 0, 0, 13, 0 | 10, 0, 0, 5 | 30 seconds |
| G59 torso/limbs | 2 | 2 | 0, 8, 0, 5 | 10, 0, 3, 0 | 195 seconds |
| G61 push/pull/legs/arms | 1 | 2 | 0, 0, 13, 0 | 10, 0, 0, 5 | 30 seconds |

If the user requires at least two direct days for each priority and a three-minute reserve, G59 alone passes that particular screen. If 15 direct side-delt sets every week are also mandatory, none of these five passes. G57 and G61 achieve the set floor but concentrate all quad work on one day. Keep a single-day option for users who prefer it. Report unmet constraints before relaxing them.

### Independent reference edits

**G61, all four weeks.** The 13 quad sets on day three are five Bulgarian split squat, four leg press and four pendulum squat. A fourth-day leg press visit costs 755 seconds under the saved prescription. Simply moving it fits the clock but adds an eighth visit where only seven are permitted. Instead exchange it with day four's machine crunch, costing 330 seconds in week one and 580 thereafter.

| Week | Day 3 before → after | Day 4 before → after | New direct quads | New direct core |
|---|---|---|---|---|
| 1 | 87:25 → 80:20 | 72:20 → 79:25 | 0, 0, 9, 4 | 2, 4, 5, 0 |
| 2 | 89:30 → 86:35 | 72:35 → 75:30 | 0, 0, 9, 4 | 2, 2, 7, 0 |
| 3 and 4 | 89:30 → 86:35 | 70:30 → 73:25 | 0, 0, 9, 4 | 3, 2, 7, 0 |

Recomputed the exchanged rows outside the engine. Weekly physical sets, direct totals for all 20 columns, aggregate modeled time and visit counts stayed constant. This increases core concentration and introduces lower-body work on the shoulders/arms day. Reject when intent or locks prohibit it. Check actual dates on both sides, available equipment, per-day caps, order and transition costs. This is an arithmetic reference, not an engine-approved edit.

**G53, week one only.** With permission, reduce the five machine lateral raises on day one to three and raise the three behind-the-back lateral sets on day three to five. Each incremental set costs 35 seconds of execution and 90 seconds of rest. Direct side-delt distribution changes from 10/3 to 8/5. The two days change from 83:45 and 80:40 to 79:35 and 84:50. Both keep their existing visits. This trades two sets between different variants. Do not propagate the edit automatically when the receiving visit is already at its cap in later weeks.

## Decision 3 · Does specialization change the workout?

The baseline G95 and all individual tests share four upper/lower days, advanced experience, high volume, 90 minutes, the original six equipment choices and no automatic pairing. The only changed input is the priority map. All 18 catalog muscle keys saved and reopened. The additional lats and upper_back keys each returned INVALID_BUILDER_CHOICES in this field. Keep regional goals separate from the aggregate back choice. Expose supported alternatives explicitly on both clients.

| Target | Baseline direct sets, week 1 | Specialized direct sets, week 1 | Direct days | Earlier sets before first direct work on each target day |
|---|---:|---:|---:|---|
| Abductors | 0 | 10 | 2 | 9, 8 |
| Adductors | 3 | 10 | 2 | 0, 0 |
| Back | 17 | 23 | 2 | 0, 0 |
| Biceps | 7 | 10 | 2 | 15, 25 |
| Calves | 10 | 10 | 2 | 22, 15 |
| Chest | 11 | 14 | 2 | 6, 6 |
| Core | 10 | 10 | 2 | 11, 8 |
| Forearms | 0 | 10 | 2 | 16, 28 |
| Front delts | 3 | 10 | 2 | 3, 6 |
| Glutes | 7 | 11 | 2 | 3, 0 |
| Hamstrings | 8 | 11 | 2 | 0, 3 |
| Lower back | 0 | 5 | 1 | 25 |
| Neck | 0 | 10 | 2 | 22, 24 |
| Quads | 10 | 14 | 2 | 3, 0 |
| Rear delts | 8 | 8 | 2 | 26, 17 |
| Side delts | 10 | 13 | 2 | 11, 21 |
| Traps | 0 | 10 | 2 | 14, 26 |
| Triceps | 7 | 12 | 3 | 15, 13, 22 |

The calves and core cases produced identical session arrays to G95 across all four weeks. Ask whether the user wanted more volume, earlier placement, a different action or a protected maintenance floor. Show when current coverage already meets a target or when a limit binds. Do not infer the cause from equality alone. Rear delts rose to ten in weeks three and four.

In 36 of 72 specialization weeks every direct exposure followed at least ten working sets. Ten is a descriptive audit filter only. For S_biceps week one, machine curl and preacher curl follow 15 and 25 sets respectively. The ten direct sets also have seven supporting set equivalents from other work. Keep those figures separate. Offer an earlier placement trial on one day while preserving protected primary work. Compare matched performance and the displaced movements before retaining it. For S_lower_back, inspect the single five-set Superman visit and clarify the intended action before adding more work.

## Decision 4 · Did Optimize improve the program?

Both inputs requested side-delt specialization and high quad priority. The following deltas cover four weeks, not a single session.

| Measure | G73 supersets | G74 sequential groups |
|---|---:|---:|
| Physical sets | 481 → 497 | 481 → 490 |
| Direct side delts | 59 → 59 | 59 → 59 |
| Direct quads | 56 → 59 | 56 → 56 |
| Direct chest | 51 → 61 | 51 → 60 |
| Direct biceps | 28 → 31 | 28 → 28 |
| Added modeled time | 38 min 50 sec | 12 min 45 sec |
| Tightest session margin | 25 → 45 seconds | 5 → 45 seconds |

G73 adds some requested quad work. G74 adds nine direct chest sets while both measured priority totals stay constant. Both improve the smallest time margin but increase total time. A user prioritizing the longest day may accept that trade. A user seeking direct side-delt work receives no extra sets from either proposal. Show the benefit, cost and unchanged priorities before asking for approval. Refresh should explain any material change on a newly saved plan. Retain existing no-op, consent and dose-reduction safeguards.

## Implementation and acceptance

1. Preserve independent controls for direct sets, supporting credit, frequency, order, exact exercise, per-day limits, pairing and reserve. Distinguish required, preferred and unconfigured. Preserve 60–90 as a range and exact 75 as a separate selection.
2. Reject hard conflicts before ranking. For editable preferences compare the current plan, one minimal change and alternative splits. Explain the first unmet goal, affected days, elapsed time, displaced work and evidence gaps. Never award an opaque trainer score.
3. Generate the same review from the shared JS output on web and Kotlin. Test the adapter's actual serialized priorities, equipment, high volume and phase identities before comparing outputs. Reveal unsupported choices and retain the editable draft.
4. Replay G53, G61, G73, G74, G75, G95, S_calves, S_core, S_biceps and the two rejected regional keys. Include locks, user refusal, moved dates, new gym stock, stale acceptance and cold Undo. Verify preview does not write and actuals survive. Record the first divergent field in the existing register.
5. Validate real session order after pair expansion, warm-ups, exact readiness, actual equipment and calendar spacing before claiming host parity. This review uses synthetic prescriptions and modeled time only.
