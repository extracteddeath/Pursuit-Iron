# Evidence audit: automatic volume policy

Status: release candidate audit, not a clinical validation or measured individual MEV/MAV/MRV. Production remains frozen.

## Evidence and limits

- ACSM 2026 position stand, Currier et al., DOI 10.1249/MSS.0000000000003897 (https://pmc.ncbi.nlm.nih.gov/articles/PMC12965823/): higher weekly volume (at least ten sets per muscle group in the summarized comparisons) enhances hypertrophy, with individualization important for adherence and effectiveness. This is not a hard minimum for every muscle or every week.
- Pelland et al., DOI 10.1007/s40279-025-02344-w (https://pubmed.ncbi.nlm.nih.gov/41343037/): fractional accounting (direct 1, indirect 0.5) had strongest relative evidence in the meta-regression; volume response has diminishing returns. This does not validate exact per-exercise catalog coefficients, exact direct-to-fractional ratios, or individual hard minima.
- Baz-Valle et al., 2022 (https://pubmed.ncbi.nlm.nih.gov/35291645/): 12–20 weekly sets is a useful standard recommendation for young trained men, based on limited studies, not a universal floor or ceiling.
- Currier et al., 2023 (https://doi.org/10.1136/BJSPORTS-2023-106807): multiple resistance training prescriptions improve hypertrophy and strength. No single exact weekly count is necessary for all trainees.

## Audit of automatic-intent.mjs and phase-policy.mjs

| Mechanism | Current constants | Evidence status and disposition |
| --- | --- | --- |
| Experience reference bands | novice 4/6/10, intermediate 6/9/14, advanced 6/10/16 sets | Provisional engineering/coaching defaults. Population research informs direction but not these exact triplets. |
| Volume approach | 0.75/1/1.2 | User preference mapping; exact ratios not established by trials. |
| Muscle priority | 0.65/1/1.18/1.34/1.45 | Relative allocation heuristic, not a biological threshold. |
| Direct floor / preferred | focus 0.75/0.8; ordinary 0.45/0.65 of reference | Coaching preference for direct work, not research-established mandatory percentages. |
| Back regions | regional fractional 0.4/0.55; direct 0.3/0.45; advanced high-volume lats 12/14 direct sets before phase scaling | Deliberate regional coverage / high-volume product policy. Do not imply that exactly 12 direct sets are necessary. Preserve substantial lat training rather than substituting indirect credits. |
| Phase curves | hypertrophy 0.85–1; strength 0.75–0.85; peak 0.60–0.45; other phase curves in source | Taper and progression heuristics; no trial establishes these exact multipliers for all athletes. |
| Transition continuity | 0.65 total working sets and 0.7 focused direct work outside recovery (default); 0.45 total and 0.5 focused in recovery/peak | Product regression guardrails, not scientific minimum effective doses. Keep existing audited continuity; assess actual weeks before changing. |
| Exercise visit minimum | two sets for ordinary accessories | Explicit product quality preference, not a universal physiology rule. |
| Time, equipment, exclusions, anchor sets, authored/retained/locked claims, explicit reviewed dose | actual user/contract values | Strict. Do not relax to make generation pass. |

Example: advanced high-volume high-priority biceps reference direct floor is about 6.372 sets; at 0.95 phase scale this yields about 6.054. The extra 0.054 is multiplication precision, not a measured adaptation threshold. Seven executable direct sets are needed under strict ceiling arithmetic; an opt-in nearest-whole provisional reference trial can evaluate six, while leaving preferred volume unchanged.

## Acceptance strategy

1. Keep complete strict programs unchanged. Separate direct counts (whole sets) from indirect fractional credits; never round actual ledger credits.
2. Review estimated reference minima as coaching targets, not empirical eligibility criteria. Try exact construction, safe visit/set redistribution and sensible exercise placement first.
3. A provisional quantization experiment may use the nearest whole direct set for a measured near miss only; preserve explicit minimum/target curves, reviewed bounds, existing prescriptions and continuity, fractional credits and time/equipment caps. Do not call the tolerance science-derived. Log the selected reference target and actual achieved dose.
4. Do not arbitrarily reduce substantial lat or other focused volume. Material estimated target deficits require a review of split, available time, exercise efficiency and priorities. A candidate with compromises needs a clear pre-save review, not silent issuance or an assertion that it satisfies an original strict floor.
5. Compare actual output against known successful cases, checking per-phase and per-week dose, total sets, exercise selection, effort/reps, progression, anchor exposure, taper and session times. Preserve protected history. Test mobile offline review and no-state-change failure.
6. A bounded search failure is not proof of infeasibility; neither passing software tests nor matching a volume target proves hypertrophy outcomes. Do not certify empirical superiority without longitudinal evidence.

## Checkpoint evidence

At d8e77d0, compared logged weekly programming records for the 42 generated cases at 63df0b9 with matrix 47578366684: 42 matching record hashes, no missing or changed records, one additional four-day PPL 90-minute cycle, zero recorded prescription violations. This compares serialized reported weekly records, not all persisted data or outcomes. The remaining three-day PPL 90-minute quantized attempt has substantial direct lat deficit (10 vs 11.4) as well as small other reference deficits. No further lowering of lat floor is justified by that diagnostic alone.

## Short-session evidence and stopping rule (2026-12-05)

- Iversen et al. 2021, narrative review, https://doi.org/10.1007/s40279-021-01490-1: prioritize multi-joint pressing, pulling and lower-body work when time is limited; approximately four weekly sets per major muscle group is a practical minimum-dose recommendation, not an individualized biological threshold. Noncompeting paired sets can save time when equipment access and recovery permit. Do not shorten heavy-lift recovery indiscriminately.
- Jeff Nippard's publicly described Essentials approach: https://jeffnippard.com/blogs/news/the-best-science-based-minimalist-workout-plan-under-45-mins and https://jeffnippard.com/products/the-essentials-program. The three-day adaptation uses Full Body / Upper / Lower; the product is designed around 45-minute sessions, not unrestricted specialization.
- His publicly described Min-Max program https://jeffnippard.com/products/the-min-max-program uses one or two hard sets per exercise, four or five days weekly, at approximately 45 minutes. This establishes that one-set visits can be an intentional minimalist strategy, not that they should be silently used in this product's high-volume plans. Preserve the athlete's existing two-set ordinary-accessory preference unless a distinct policy is explicitly reviewed.

Actual matrix 47582845863: 45 standard, 24 constrained alternatives, 1 unresolved, zero recorded prescription violations. The 3 x 40 Full Body request contains four strength exposures including squat and bench on day one; that day has zero spare time in the observed allocation. Reserving back/rear-delt work displaces core and side-delt coverage. This does not prove every possible allocation impossible. Stop repeated search tweaking for this single extreme profile. Recommend review of lift distribution, 60-minute sessions, frequency, or fewer simultaneous focus priorities. No automatic changes to split, lift count, rest, equipment or time. In the same matrix the 3 x 60 Full Body configuration (same exposure arrangement) constructs 63 final hypertrophy-week working sets, 6 direct chest, 7 direct lats; 3 x 90 gives 108, 10, 11 respectively; 3 x 120 gives 134, 11, 14 respectively. A different split can have different requested lift placements and is not a controlled comparison.

Advisory screen: for each productive week, report major muscle fractional ledgers below four credited sets as an approximate coaching screen. Do not count direct and fractional totals together; applying this literature reference to catalog fractional credits is a product heuristic, not an empirically validated conversion. Report direct focus shortfalls separately. This advisory must not become another generation rejection condition or certify the dose as optimal. A time-efficient plan may be useful without meeting all high-volume preferences. Keep review/consent and protect existing plans.

The tested matrix explicitly disables supersets. Do not attribute time savings to them. Automatic suggestion and realization of noninterfering pairs when the athlete permits them must be separately verified before making capacity claims. No copied commercial program is used.

## Constrained quality review at d988010 (matrix 47593038465)

Read all 70 actual case records and independently aggregate the 24 constrained alternatives: all 24 have material direct-focus shortfalls in at least one hypertrophy week, 15 have at least one muscle below the rough four-credited-set reference in at least one hypertrophy week, five have flat peak dose with the reference taper unresolved, and none exceed the audited chosen session cap. The 45 standard fingerprints remain equal; this review is not a new baseline and does not establish measured recovery or equivalent hypertrophy. The table compares last hypertrophy week, first strength week, and actual three peak weeks; coverage and focus columns count affected hypertrophy weeks, not individual muscle deficits. Direct sets are chest/triceps/biceps/traps/forearms/lats/upper back, not fractional credits. Next standard is the smallest *tested* longer session cap with the same split/frequency that generated a standard plan, not a guarantee for a different athlete or inventory.

| Split / days x minutes | Last H sets | Last H direct sets (ordered as above) | First S sets | Coverage below | Focus shortfall | Peak sets | Next standard minutes |
| --- | ---: | --- | ---: | ---: | ---: | --- | ---: |
| full_body 3 x 60 | 63 | 6 / 6 / 6 / 6 / 6 / 7 / 2 | 63 | 4/4 | 4/4 | 44 / 38 / 32 | 120 |
| full_body 3 x 90 | 108 | 10 / 11 / 9 / 10 / 10 / 11 / 5 | 109 | 0/4 | 3/4 | 109 / 96 / 86 | 120 |
| full_body 4 x 40 | 47 | 6 / 6 / 3 / 4 / 5 / 4 / 3 | 48 | 4/4 | 4/4 | 47 / 47 / 47 (unresolved) | 90 |
| full_body 4 x 60 | 91 | 8 / 9 / 8 / 9 / 9 / 8 / 4 | 91 | 0/4 | 4/4 | 91 / 91 / 85 | 90 |
| full_body 5 x 40 | 67 | 6 / 7 / 7 / 7 / 7 / 7 / 3 | 67 | 3/4 | 4/4 | 67 / 67 / 66 | 60 |
| full_body 6 x 40 | 85 | 8 / 8 / 8 / 8 / 8 / 8 / 3 | 84 | 0/4 | 4/4 | 85 / 85 / 83 | 60 |
| ppl 3 x 40 | 41 | 5 / 7 / 2 / 2 / 3 / 4 / 2 | 41 | 4/4 | 4/4 | 41 / 41 / 41 (unresolved) | 90 |
| ppl 3 x 60 | 71 | 8 / 9 / 4 / 5 / 5 / 5 / 3 | 71 | 4/4 | 4/4 | 71 / 71 / 70 | 90 |
| ppl 4 x 40 | 53 | 10 / 8 / 2 / 3 / 3 / 4 / 2 | 52 | 4/4 | 4/4 | 52 / 52 / 52 (unresolved) | 90 |
| ppl 4 x 60 | 85 | 14 / 12 / 4 / 5 / 7 / 5 / 3 | 80 | 4/4 | 4/4 | 76 / 71 / 71 | 90 |
| ppl 5 x 40 | 71 | 10 / 8 / 6 / 7 / 8 / 7 / 2 | 70 | 4/4 | 4/4 | 70 / 69 / 66 | 90 |
| ppl 5 x 60 | 110 | 13 / 12 / 10 / 10 / 11 / 11 / 4 | 103 | 0/4 | 2/4 | 97 / 86 / 82 | 90 |
| ppl 6 x 40 | 84 | 10 / 11 / 6 / 7 / 8 / 7 / 2 | 84 | 0/4 | 4/4 | 83 / 83 / 80 | 60 |
| pplul 5 x 40 | 65 | 6 / 9 / 4 / 6 / 5 / 5 / 3 | 65 | 4/4 | 4/4 | 65 / 64 / 64 | 90 |
| pplul 5 x 60 | 117 | 11 / 12 / 8 / 9 / 9 / 8 / 4 | 114 | 0/4 | 4/4 | 107 / 97 / 84 | 90 |
| ulppl 5 x 40 | 65 | 9 / 9 / 4 / 5 / 5 / 5 / 3 | 65 | 4/4 | 4/4 | 45 / 39 / 33 | 90 |
| ulppl 5 x 60 | 115 | 11 / 12 / 8 / 8 / 9 / 8 / 4 | 111 | 0/4 | 4/4 | 106 / 93 / 85 | 90 |
| upper_lower 3 x 40 | 35 | 6 / 2 / 2 / 2 / 2 / 3 / 2 | 35 | 4/4 | 4/4 | 35 / 35 / 35 (unresolved) | 120 |
| upper_lower 3 x 60 | 68 | 6 / 8 / 6 / 6 / 6 / 6 / 3 | 68 | 1/4 | 4/4 | 47 / 41 / 35 | 120 |
| upper_lower 3 x 90 | 112 | 10 / 11 / 10 / 10 / 11 / 11 / 4 | 111 | 0/4 | 2/4 | 110 / 99 / 87 | 120 |
| upper_lower 4 x 40 | 48 | 6 / 7 / 2 / 2 / 3 / 4 / 2 | 48 | 4/4 | 4/4 | 48 / 48 / 48 (unresolved) | 90 |
| upper_lower 4 x 60 | 91 | 6 / 12 / 6 / 6 / 6 / 7 / 2 | 89 | 0/4 | 4/4 | 89 / 88 / 82 | 90 |
| upper_lower 5 x 40 | 66 | 6 / 7 / 5 / 7 / 7 / 8 / 2 | 66 | 4/4 | 4/4 | 46 / 40 / 34 | 60 |
| upper_lower 6 x 40 | 83 | 6 / 10 / 5 / 7 / 7 / 8 / 2 | 82 | 2/4 | 4/4 | 82 / 82 / 79 | 60 |

Quality decision: prefer the smallest suitable longer standard configuration when the athlete wants all reference focus targets; otherwise present the actual constrained review and require consent, including flat taper disclosure. In particular, five-day ULPPL 40 versus 60 minutes gives 65 versus 115 last hypertrophy working sets, direct lats 5 versus 8, and both still have material focus shortfalls. These comparisons are deterministic outputs for the tested athlete intent, not generic optimal prescriptions. Do not force acceptance of the 3 x 40 Full Body refusal. A constrained plan's near-flat peak volume is not an assurance of peak readiness; preserve the published warning and revisit with athlete-approved time or lift priorities rather than relaxing coverage silently.

## Paired incumbent comparison at 151cfdb (47594334902)

Actual paired benchmark jobs 145907691370 (90 min) and 145907691449 (120 min), ten cold and ten warm samples per engine, deterministic executable output, all 18 weeks and five days, expected phases, no estimated over-cap days or unknown/excluded movements. Volume policies remain incumbent standard vs rewrite balanced, with different anchor prescriptions, time estimators, soft duration minimum and legacy projection vs executable output. Do not infer high-volume equivalence or measured physiological superiority from this comparison.

| Cap | Engine | Warm median generation ms | Cold median generation ms | Last hypertrophy / first strength / last strength / peak weekly sets | Total single-set exercise visits | Mean hypertrophy direct chest / triceps / biceps / traps / forearms |
| --- | --- | ---: | ---: | --- | ---: | --- |
| 90 | incumbent | 1499.09 | 1886.59 | 120 / 127 / 110 / 78,74,70 | 28 | 14.7 / 9.8 / 7.4 / 6.6 / 5.9 |
| 90 | rewrite | 97.40 | 211.38 | 132 / 102 / 114 / 81,73,65 | 0 | 11.5 / 10.5 / 9.3 / 9.3 / 11.5 |
| 120 | incumbent | 519.09 | 771.35 | 123 / 128 / 111 / 83,78,73 | 44 | 15.7 / 8.9 / 7.9 / 7.5 / 6.9 |
| 120 | rewrite | 78.12 | 172.61 | 132 / 102 / 114 / 81,73,65 | 0 | 11.5 / 10.5 / 9.3 / 9.3 / 11.5 |

Decision: comparative engineering advantages include no single-set visits in these rewrite cycles, higher mean direct allocation for arms/traps/forearms, and faster generation in the measured CI environment. Chest direct dose and total productive volume can be lower in the balanced fixture; do not use this comparison to override the protected high-volume baseline or claim superiority for every athlete. The distinct isolated high-volume benchmark yields 154 to 124 first strength to 140 last strength to 103/91/80 peak at 90 min, and 159 to 125 to 142 to 103/91/80 at 120 min. Actual prescribed work and explicit review are the authority, not a benchmark's labels. Preserve all 45 standard fingerprints; no repeated tuning of constrained refusal.
