# Phase 4.22 · Exercise selection and substitution review

[384 catalog IDs](selection-catalog.csv) · [48 controlled changes](selection-probes.csv) · [Original 972 workout days](quality-days.csv) · [Independent program review](program-quality.md) · [Register](implementation-register.csv)

## First regression to investigate

Compare Q15, five-day bro split at high volume, with a fresh generation that excludes only chest_supported_row. The original used that exercise on four dates for 17 working sets. The replacement plan honored the ban and kept total direct back work unchanged. Other muscles lost substantial work.

| Four-week measure | Baseline | Exclusion |
|---|---:|---:|
| All working sets | 560 | 465 |
| Direct back | 68 | 68 |
| Direct side delts | 68 | 41 |
| Direct core | 70 | 46 |
| Direct calves | 67 | 46 |
| Direct triceps | 43 | 31 |
| Direct chest | 46 | 46 |

Weekly set counts were 138/139/141/142 and 107/117/122/119. Two additional fresh generations per condition reproduced the corresponding ordered session objects exactly. Separate controls excluding barbell_bench or machine-row left baseline sessions unchanged. Banning close-cable-row or neutral_pulldown separately changed the sessions but preserved all four weekly totals.

The same chest-supported row exclusion across 12 high-volume splits produced six increases and six decreases, ranging from −95 to +47 sets. This was a fresh build comparison, not a live swap. It establishes sensitivity to one input. The search path responsible and whether each change was justified remain open. No evidence here says 560 is better than 465.

**Proposed behavior.** Keep exclusions binding. On an edit, try to preserve unaffected visits first. If a local replacement cannot fit, compare regeneration to the approved plan by muscle, date, movement role, time, pairing and protected floors. Show the largest losses and gains before acceptance. For a new plan, compare against the user's goals. Never offer a prohibited exercise as a repair. Capture candidate rejection reasons, chosen search policy, binding limits and any relaxed soft target for Q15. Preserve completed work and manual locks.

## Which exercises the generator uses

The 36 matched plans Q01–36 provide the primary comparison. The 18 specialization plans deliberately repeat upper/lower, so their visits are reported separately. Across all 54 there were 6,769 exercise visits. A visit is one scheduled exercise on one day regardless of its set count.

| Stage | Distinct exercise IDs |
|---|---:|
| Full input catalog | 384 |
| Pass default equipment and bodyweight filter | 354 |
| Appear in at least one default automaticVisits result | 77 |
| Appear in a saved matched plan | 51 |
| Appear in any of the 54 saved plans | 60 |
| Appear after also including all controlled changes | 115 |

Of the 324 absent from the 54 plans, 30 failed the default equipment filter, 277 passed that filter but were absent from default candidate lists, and 17 reached a list without appearing in a saved session. A filter pass does not establish slot suitability. A default list is a separate diagnostic projection. It omits search fallbacks and cannot identify every rejection. The controlled changes surfaced another 55 IDs including Helms rows and barbell bench presses. Do not force rotation to increase catalog coverage.

| Exercise | Matched visits | First exercise of day |
|---|---:|---:|
| Chest-supported row | 244 | 187 |
| Cable triceps | 172 | 8 |
| Machine lateral raise | 165 | 0 |
| Machine triceps extension | 164 | 0 |
| Cable reverse crunch | 160 | 11 |
| Machine overhead press | 158 | 79 |

The ten most frequent IDs accounted for 1,664 of 4,340 visits across 684 matched days. Chest-supported row opened 187 days and appeared in every matched program. Incline dumbbell press appeared twice. Barbell bench was absent in matched plans and appeared 36 times in controlled changes. These are advanced hypertrophy plans without required strength lifts. Generalizing to powerlifting would be inappropriate.

Comparing each day ID with the following week, 420 of 513 adjacent day comparisons retained exactly the same exercise ID set, ignoring order. Of 3,253 earlier day/exercise memberships, 3,160 continued on that day. Preserve this continuity when useful. Let users retain familiar movements, request variety, specify rotation dates, lock main lifts and cap repeats independently.

## Why the shortlist matters

At [automatic-intent.mjs](https://github.com/extracteddeath/Pursuit-Iron/blob/d4329cae634d5d021ea5c414f0b6cce6a2da8cf0/rewrite-engine/automatic-intent.mjs#L159), a preference score starts at 100, adds ten times hypertrophy suitability, four times stability and twice loadability, then subtracts three times systemic fatigue and twice setup cost. The engine rounds and bounds it. The family shortlist ordinarily retains up to three choices with exceptions for protected work and additional fill candidates. Ties use stable IDs. Equipment, intent, explicit choices, family grouping, exposure policy and construction limits also affect selection.

Chest-supported row scores 200, machine-row 186 and Helms row 170. This helps explain shortlist pressure. It cannot establish why a final session selected a given visit. Expose factual reasons to users only when the generator captured them. Record the eligible set, applicable exclusions, anchor or preference, group cutoff and selected candidate. Keep optional details expandable and avoid invented muscle-growth estimates.

## Substitution and equipment findings

The [catalog discovery helper](https://github.com/extracteddeath/Pursuit-Iron/blob/d4329cae634d5d021ea5c414f0b6cce6a2da8cf0/rewrite-engine/exercise-alternatives.mjs#L153) returned 2,978 directed candidates for 332 source IDs without a gym. The other 52 had none. Seven of these appeared in the matched plans and accounted for 681 visits. They were chest_supported_row, leg_press, reverse-hyper, machine_ohp, straight-pulldown, bodyweight-reverse-nordic and adductor-sumo.

A zero means no result under this strict helper. It does not rule out a reviewed substitute or manual exercise. For example, the barbell row changes the barbell flag. The machine row assigns 0.25 each to biceps and rear delts versus 0.5 each on the chest-supported row. The close cable row keeps biceps at 0.5 but assigns 0.25 to rear delts. A shared movement name or family does not establish equal muscle credit or load transfer.

Offer three clearly differentiated choices when supported.

1. **Preserve the current exercise.** Wait, reorder, or defer the visit if allowed.
2. **Review a close substitute.** Preserve the source targets and check execution type, rep overlap, regional credits, setup and available load. The catalog-only result cannot confirm a real station.
3. **Choose a different exercise manually.** Show gained and lost work, bilateral versus unilateral execution, setup, active time, required supports, barbell count, progression compatibility and affected neighbors. Require consent for compensating edits. Do not transfer machine weights automatically. Keep session-only overrides separate from permanent edits.

All 48 controlled plans saved and reopened. All 6,365 visits across 912 days passed the same catalog filter for the supplied equipment, bodyweight setting and exclusions. This is internal rule consistency. In all 12 bench-and-dumbbell cases, incline_db_press and decline-situp appeared even though only generic bench capability was provided. The catalog accepts a bench for the former and a bench alternative for the latter. The latter has bodyweight false. Verify whether a particular bench supports each angle and the required positioning. Ask for clarification on loaded versus unweighted execution. Test a flat-only bench before declaring compatibility. Do not infer angle or foot support from a generic bench flag.

## Reproduction and acceptance

Use the shared snapshot d4329cae634d5d021ea5c414f0b6cce6a2da8cf0 and Phase 4.21 synthetic settings. Read saved sessions, count each exercise visit once and sum its sets. For each plan call editBuilderTopology on the initial choices with split cleared, normalizeBuilderChoices, attach EXERCISES to the input and call automaticVisits on the first phase without fallback flags. For every catalog entry call catalogExerciseEligible with the default equipment, bodyweight allowed and no exclusions. Call discoverCatalogAlternatives with only the catalog and source ID.

- selection-catalog.csv lists the primary equipment declaration. Alternatives participate in default_filter. shortlist_plans counts presence across 54 default projections. Matched columns use Q01–36 and focus_visits uses Q37–54. probe_visits covers all 48 changed plans. exact_source_dose counts candidates matching the source ledger dimensions only. No equipment or loading approval is implied.
- selection-probes.csv uses Q03, Q06 and every third case through Q36 as baselines. Each change starts fresh. no_row excludes chest_supported_row. exclude_five also excludes cable_triceps, machine-lat-raise, machine-ext and cable-reverse-crunch. no_machine_cable removes only generic machine and cable flags, retaining Smith and leg press. db_bench permits dumbbells and bench only with bodyweight disabled. lost_ids and new_ids compare distinct IDs across the block. direct_deltas shows changed direct sets only. Peak time is the maximum modeled day in seconds.
- In both clients replay Q15 before and after exclusion, Q03 under all four changes and a gym with confirmed flat-only support. Compare actual serialized inputs, committed sessions, first issuance, substitutions, corrected history and cold Undo. Add a locked opener, explicit muscle floor, optional training method and one-session exclusion. Verify that the accepted time range or exact ceiling survives. Check repeated Refresh independently of fresh generation.
- Attach results to I07, I10–I12, I21–I26 and I32. This audit covers generated plans and catalog discovery. No device run, individual technique assessment, injury prediction or clinical effectiveness claim is included.
