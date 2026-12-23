# Phase 4.24 · Independent trainer review and quality scoring

[102 case results](review-checks.csv) · [Original programs](program-quality.md) · [Equipment and exclusion probes](exercise-selection.md) · [Optimizer alternatives](optimization-review.md) · [Register I05 and I12](implementation-register.csv)

## What an independent check added

A separate Python calculation read saved JavaScript session objects and catalog data from the Phase 4.21–4.22 runs at d4329cae634d5d021ea5c414f0b6cce6a2da8cf0. It did not call the planner, consume its pass verdict as evidence or use its candidate scores. It shares the underlying catalog and the stated timing assumptions. It can detect inconsistent use of those inputs while errors common to both sources can survive.

All 102 four-week plans passed the scoped consistency checks across 408 weeks, 1,884 training days, 13,134 exercise visits and 47,450 working sets. All 14,688 comparisons of whole-muscle direct and fractional credits matched. Of the days, 508 had estimates below 60 minutes. These requests supplied a numeric 90-minute ceiling. The 60-minute comparison is descriptive only.

The strongest new finding concerns exercise order. All 1,884 days matched compound before isolation, then lexical slot ID within role. [The fresh prescription path](https://github.com/extracteddeath/Pursuit-Iron/blob/d4329cae634d5d021ea5c414f0b6cce6a2da8cf0/rewrite-engine/prescription-policy.mjs#L429-L434) uses that tie breaker. Retained rosters and explicit groups have separate handling. Slot IDs provide repeatability but say nothing about which muscle the user wants to train first.

## Specialization test

Q37–54 are 18 single-priority upper/lower programs. Their 288 days include 147 days with direct work for the selected muscle. Count every working set before the first visit with full catalog credit for that muscle. Days with no direct work are outside the median. Monitor frequency separately so omissions never improve a rank.

On copies, move only the first direct visit to the first position of its existing role, keeping every other visit in relative order. Recompute all checks. This changed 114 of 147 exposure days. Median preceding work fell from 13 sets to 6. The count with 20 or more preceding sets fell from 39 to zero. Twenty is a reporting threshold only. IDs of the first direct visits, set totals, weekly muscle credits and modeled seconds were unchanged. The timing formula cannot see order-dependent transitions. This experiment did not validate persistence or measure performance, fatigue or growth.

| Case | Observation | Review decision |
|---|---|---|
| Q38 calves | Eight exposures. First direct work followed 15–26 sets. Preview gives 6–12. | Offer earlier placement if desired. Same dose and equipment. |
| Q44 back | First direct work already opened all eight relevant days. | Preserve order. No benefit from the preview. |
| Q54 lower back | One direct exposure each week, five sets each. First direct work followed 25, 25, 26 and 25 sets. Preview gives 6, 6, 7 and 6. | Review target, catalog credit, recovery and sequencing separately. Moving a visit cannot close a volume gap. |

In 11 of 18 plans the selected muscle fell below its internal preferred direct target in all four weeks, 44 of 72 focus weeks overall. Preferred values come from the saved ledgers. They have not been independently established as appropriate targets. A soft shortfall deserves an explanation. Do not automatically increase sets or penalize user choices. In particular, check whether a hard limit, low available frequency, constrained exercise pool or an already high supporting dose accounts for the gap before suggesting a change.

## Proposed review contract for web and Kotlin

Review the original normalized request, current revision, authored overrides, catalog and gym versions, dated sessions and final prescriptions. Rebuild the facts first. Compare them with the saved report second. Keep findings separate from the optimizer's scoring function. Each finding carries a stable code, scope, expected and observed values with units, source of the requirement, evidence available, confidence limitation and a reversible proposed action when justified.

| Dimension | Measure | Decision |
|---|---|---|
| Validity | Hard violations by rule and scope, missing required inputs | Block invalid proposals. Request missing critical evidence. Never offset a violation with another score. |
| Goal coverage | Per muscle and week, report explicit floor, preferred and ceiling, direct and supporting work, exposure count and largest day | Protect authored priorities. Explain deficits and excesses separately. Report unknown for absent targets. |
| Placement | Preceding sets per priority exposure and changes to other protected roles | Compare current, earlier placement and unchanged options. Honor manual sequence, strength anchors and explicit preference to train a muscle late. |
| Recovery | Compare dated exposures, overlapping muscles, rest intervals and observed performance within comparable sessions | Without dates or comparable logs, mark recovery unknown. Adjacent session labels alone do not determine elapsed rest. |
| Efficiency | Seconds above hard limit, days below an explicit preferred range, visits, setup changes and repeated movement roles | Include warmups, transitions and extensions where applicable. Keep intentional repeats. Avoid extra sets solely to fill time. |
| Progression | Per stable slot compare planned reps, effort, load method, substitutions and progression or deload rules by block | Flag missing or contradictory prescriptions. Respect planned reductions, calibration and manually fixed work. |
| Stability | Changed locked fields, unaffected dates touched, displaced sets, added visits and time | Prefer a smaller edit when priority outcomes are tied. Preview and explain tradeoffs. |

Use an ordered scorecard. First eliminate hard violations and separate unresolved evidence. Compare priority deficits in the user's stated order, then exposure, placement, continuity and time costs under the selected preferences. Show alternatives when one improves a dimension at another's expense. Keep integer seconds and thousandths of set credit, preserve raw observations, and use stable IDs only to break remaining ties. Do not display a universal effectiveness percentage.

**Example.** O02 and O20 from Phase 4.23 both honor the ban. O20 cuts aggregate preferred shortfall but costs 17 extra visits and two direct chest sets. With a hard seven-visit maximum it fails. With a compactness preference it remains eligible. With a high-volume preference and no competing constraints, show the additional time and chest change alongside O02. Let the user choose.

Any reorder must respect dependencies, completed work, manual order, paired or sequential groups, fixed strength work, technique prerequisites, rest, progression identity and gym transitions. Allow keep, move earlier, move later, pin, change scope or dismiss. Recheck the complete affected week and neighbors, show the diff, verify revision on acceptance and preserve exact Undo. No silent application from a review result.

## Replication and fault detection

CSV Q numbers follow the original 54 cases. E prefixes use the original Q number followed by _0 for row exclusion, _1 for five exclusions, _2 for reduced equipment, _3 for dumbbells and bench. Pipe-separated weekly values follow week order. Exposure arrays follow week then session order, omitting days without a first direct visit. A dash marks an inapplicable field.

For this unpaired, unanchored hypertrophy fixture only, start each session at 420 seconds. Add 165 setup seconds per compound or 45 per isolation, 70 active seconds per unilateral set or 35 otherwise, and 150 or 90 seconds per between-set interval respectively for compounds or isolations. Compare each component with the prescription, then compare recomputed seconds with the day and the hard cap. Check split day count and unique day IDs, phase, slot identity, catalog membership, exclusions, equipment alternatives, bodyweight permission, barbell count and cap, role, positive set count, practical rep bounds, visits and weekly working sets. Count full credit as direct and sum all catalog credits for fractional totals. Compare 18 whole muscles in each ledger, excluding separate regional lats and upper-back rows. Generic equipment membership leaves physical setup unverified.

On an independent copy of each plan, apply each change below separately and require the named finding. Use the first week, day and visit where applicable. All 17 × 102 checks found the requested issue. Multiple findings were allowed. This measures the separate checker against known faults. Production refusal, malformed input coverage and Kotlin parity remain unverified.

| Requested finding | One change per copy |
|---|---|
| ban / gym / cap | Ban the first exercise / clear equipment / lower maximum to 20 minutes |
| weeks / days / phase | Drop last week / drop last session from week one / relabel first week peak |
| clock / total | Subtract one reported second / add one reported working set |
| direct / fractional | Add 1,000 to reported direct chest / add 500 to reported fractional back |
| slot / sets / catalog | Replace slot ID with x / zero sets / unknown exercise ID |
| reps / role | Reverse rep interval to [20,1] / relabel primary strength |
| clock_policy | Increase rest by 10 seconds and increase reported duration by 10 × (sets − 1) to hide the discrepancy |
| barbell_count | Increment reported barbell visits |

**Next acceptance gate.** Run independent JS and Kotlin reviewers against the same originals and changes. Compare ordered reason codes and locations, exact totals, preview diffs and refusal behavior. Add positive controls for authorized custom rest, locked late priorities, unequal pairs, mixed strength blocks and a true 60–90 range versus a 75-minute maximum. Reopening a declined suggestion must leave the original session untouched. Report unsupported modes explicitly until those tests exist.
