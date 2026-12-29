# Phase 4.10 · Program generation and optimization audit

[101 synthetic creation cases](program-cases.csv) · [Customization](customization.csv) · [Catalog corrections](catalog-corrections.md) · [Recovery](recovery.md)

**First fix to investigate:** nine saved programs cannot reproduce their own sessions during Optimize or Refresh under the default reconstruction settings. Replaying the same saved recipe with the creation-time constrained review option enabled reproduced all nine sets of sessions exactly. Preserve the approved construction context and never infer permission to reduce protected work.

## Evidence and boundaries

Ran Node 24.24.0 against the unmodified shared JS modules from [d4329cae](https://github.com/extracteddeath/Pursuit-Iron/tree/d4329cae634d5d021ea5c414f0b6cce6a2da8cf0/rewrite-engine) in an isolated source subset. No production workspaces, real training records, app builds, screenshots or device runs. Cases include deliberate conflicts and matched repeats. Counts describe this suite only.

| Check | Result |
|---|---|
| Direct planAutomaticCycle path | 70 proposals in 80 cases including two inputs refused before construction. Direct build omitted for G80–G100. |
| Shared JSON host | 91 of 101 requests committed and reopened. Ten refused without a saved envelope. |
| Coverage | All 51 registered split and day-count combinations across 26 families including custom had at least one successful case after input adjustments. |
| Saved plans inspected | 353 weeks and 1,437 scheduled sessions. All checked hard limits and timing arithmetic reconciled. |
| Optimize and Refresh | 91 reviews each. Per operation, 79 unchanged, two change proposals, nine construction failures and one dose-reduction review requirement. No review wrote a saved envelope. |

Independent checks recomputed session seconds from 420 seconds overhead + sum of setup, active time per set and between-set rest, less the generated groups' reported savings. Checked against stored seconds and the requested ceiling in every week. Counted barbell flags, explicit exclusions, bodyweight rules, declared equipment alternatives, pairing kinds, day count, total working sets, direct quad and side-delt counts, repeated IDs within each day and selected preferences after reopen. No duplicate exercise IDs within a day were found. No independent reconstruction of the group scheduler, individual warm-up execution, physical stock, adjacent-day recovery or every muscle credit is claimed. Catalog eligibility inherits known metadata gaps.

## Reproduction

Use the CHOICES fixture in [shared-engine.test.mjs](https://github.com/extracteddeath/Pursuit-Iron/blob/d4329cae634d5d021ea5c414f0b6cce6a2da8cf0/native-engine/shared-engine.test.mjs). Shallow-merge each CSV input_overrides_json object over this base. Array and nested object overrides replace their base values.

```json
{"name":"Shared","operation":"create_cycle","experience":"intermediate","volumeApproach":"balanced","minutes":60,"barbellCap":2,"equipment":["barbell","bench","rack","dumbbell","machine","cable"],"musclePriorities":{},"allowBodyweight":true,"allowTricepsOnLower":true,"allowSupersets":false,"includeWarmups":true,"automaticPairing":"none","strengthStyle":"top_backoff","split":"upper_lower","count":4,"phases":[{"phase":"hypertrophy_accumulation","weeks":4}],"anchors":[],"excludedExerciseIds":[]}
```

1. G00–G50 enumerate Builder splits at 90 minutes with cap 12. Seed editBuilderTopology from a null prior split and normalize choices. Family defaults can change phases, anchors and lengths. G51–G79 vary constraints. G80–G100 add controls. For direct builds pass normalized input plus EXERCISES to planAutomaticCycle with default options.
2. Give each case a fresh createSharedEngine instance, synthetic calendar date 2026-12-14 and unique IDs. Call createPlanFromChoices with the merged JSON. Reopen the returned saved envelope in another instance. Read view.plan. Compare by semantic fields rather than generated IDs across runs.
3. For each saved case independently reopen its original envelope before each reviewReconstruction request. Supply the current workspaceRevision and operation optimize or refresh. Inspect status, proposed weeks and whether a new saved envelope was emitted. No proposal was accepted.
4. In the CSV, pipes separate weeks and spaces separate days in session order. Durations are integer seconds. Groups and savings span the whole program. Blank output metrics on refused inputs are unavailable. Zero counts on those rows are empty accumulators. first_longest_weeks_including_ties counts weeks where day one shares the maximum. Reasons include nested detail codes. A blank independent_flags field means no discrepancy in the listed checks only.

## P0 · Preserve the reviewed recipe

**G10, G39, G56, G63, G64, G81, G83, G98, G99.** Both reviews returned CONSTRUCTION_UNRESOLVED with MINIMUM_DOSE_UNRESOLVED. G63 and G64 are advanced four-day upper/lower at 40 and 60 minutes. The originals were 58/58/58/58 and 98/95/95/95 weekly sets. G64 first fails in week three. Testing week one alone misses the problem.

In [plan-operations.mjs](https://github.com/extracteddeath/Pursuit-Iron/blob/d4329cae634d5d021ea5c414f0b6cce6a2da8cf0/rewrite-engine/plan-operations.mjs), fresh creation can pass allowConstrainedReview while ordinary rebuilds do not consistently do so. For each of these nine cases pass the reopened constructionRecipe.input plus the identical catalog to [planAutomaticCycle](https://github.com/extracteddeath/Pursuit-Iron/blob/d4329cae634d5d021ea5c414f0b6cce6a2da8cf0/rewrite-engine/automatic-intent.mjs). False failed all nine. True reproduced every week's sessions array byte-for-byte under JSON.stringify.

Persist the reviewed policy version, eligible fallback and accepted shortfalls. For unchanged inputs reconstruct the approved baseline first. Return an unchanged result when appropriate. Revalidate revised constraints and require fresh consent for additional shortfalls. Do not globally enable softer bounds. G100 is a distinct DOSE_REDUCTION_REQUIRES_REVIEW result. Keep that safeguard.

## P0 · Separate a permission ceiling from required work

Texas Method G89 and G90 committed at 90 minutes with barbell limits 2 and 6. G91, G92 and G19 failed INVALID_WEEK_CONTRACT at 7, 8 and 12. G93 at 120 minutes with 6 succeeded while G82 with 12 failed. The Texas recovery day limits visits to six. [construct-week.mjs](https://github.com/extracteddeath/Pursuit-Iron/blob/d4329cae634d5d021ea5c414f0b6cce6a2da8cf0/rewrite-engine/construct-week.mjs) requires maxBarbellVisits no greater than maxVisits. Test deriving the effective daily ceiling as the smaller bound while preserving the authored maximum. Rerun all seven cases and verify anchor placement. Relaxing a ceiling should not invalidate the previous feasible plan.

G76 is different. PHUL seeds two required barbell visits on a day limited to one. G84 succeeds with two. Explain the exact conflict and offer a reviewed move, different eligible method or cap edit. Never change the cap silently. G15 succeeds as G80 after changing to a finite program. G78 correctly rejects automatic supersets when disabled. G62, G86 and G97 are unresolved minimum-dose searches. Do not label them mathematical impossibilities.

## Rank complete weeks before recommending a split

The following are measured alternatives for the same synthetic four-day advanced profile, 90-minute limit, high volume, high quads and side-delt specialization. This table is a comparison by the reviewer. It is not a ranking returned by the app.

| Case | Split | Weekly sets | Minimum direct quads / side delts across weeks | Longest session | Smallest margin |
|---|---|---|---|---|---|
| G53 | Upper/lower | 119, 120, 119, 123 | 13 / 13 | 89:55 | 0:05 |
| G55 | Full body | 125, 128, 130, 133 | 13 / 14 | 89:25 | 0:35 |
| G57 | Push/pull/legs | 121, 117, 122, 122 | 13 / 15 | 89:30 | 0:30 |
| G59 | Torso/limbs | 118, 122, 121, 126 | 13 / 13 | 86:45 | 3:15 |
| G61 | Push/pull/legs/arms | 119, 120, 121, 121 | 13 / 15 | 89:30 | 0:30 |

For a minimum of 15 direct side-delt sets and 13 quad sets in every week, G57 and G61 pass this illustrative screen. G61 used 2,225 fewer modeled seconds over the four weeks. If a three-minute time reserve takes priority and the 15-set floor is optional, G59 is the only one of these five to fit that reserve. With both requirements binding, none of the five qualifies. Search further or explain the tradeoff. Do not quietly relax either choice.

1. Remove ineligible calendars, missing equipment, locked conflicts and hard timing violations. Keep manual split choice available. Build all relevant weeks before recommending an option. Check later intensity phases and the next week's dates.
2. Compare protected direct targets and strength practice separately from supporting credit. Count actual exposure dates and inspect consecutive work, grip, trunk and joint demands. Avoid crediting redundant patterns as different required actions.
3. Compare peak daily duration, day-one load, spread, repeated transitions, competing equipment and rest. G53 week one had 33/25/29/32 sets. A heavier first day warrants inspection when effort or timing is constrained. Equal set counts alone are insufficient. Across all 91 saved cases, 35 had less than a minute spare at least once and four touched the ceiling. Offer a user-selected reserve without silently shrinking the time range.
4. Keep feasible candidates with meaningful tradeoffs. Rank by the user's stated priorities, then lower disruption and stable IDs. Display the best few, differences and any unmet goals. If no choice was made, do not preselect by list index. Cache by complete constraints, gym revision and policy. Report search limits separately.
5. Run a separate final reviewer on the generated and edited weeks. Recalculate time, set counts, locked dates, muscle totals and inventory. Show the user exact changes before committing a compromise.

## Customization and cross-platform priorities

- **High volume.** G52 versus G53 changed week one from 100 to 119 sets by switching balanced to high volume. G94 and G95 without muscle priorities changed from 101 to 111. [EngineBuilder.kt](https://github.com/extracteddeath/Pursuit-Iron/blob/a091571e34758fe0e2e3b1f468c226701af1945d/native/app/src/main/java/io/github/extracteddeath/pursuitiron/engine/EngineBuilder.kt) maps non-minimalist choices to balanced on the inspected path. Preserve the selected mode and compare transmitted JSON. These are JS comparisons, not observations of Android-generated set counts.
- **Full customization.** That adapter maps ten named splits, merges adjacent phases of the same type and takes eight. G79 preserves two separate equal-type blocks in shared JS. [SharedToday.kt](https://github.com/extracteddeath/Pursuit-Iron/blob/a091571e34758fe0e2e3b1f468c226701af1945d/native/engine-js/src/main/kotlin/iron/shared/SharedToday.kt) sends empty priorities, anchors and exclusions, enables warm-ups and uses no automatic pairing in BuilderChoices serialization. The adapter also relies on default equipment. Compare against the actual gym, preserve custom days and per-block overrides, and surface unsupported combinations without discarding the draft. Never mistake an unmapped split preview for engine acceptance.
- **Time.** [Web choices](https://github.com/extracteddeath/Pursuit-Iron/blob/0291f27fa95a82d53283c3c710dda8908b828491/rewrite-engine/browser-builder-choices.mjs) and the inspected Kotlin path use numeric minutes for the ceiling. Keep range identity separately. G65 is an explicitly supplied 75. G67 uses 90. A 60–90 selection must never become 75. Preserve exact 20-minute and five-minute controls, open-ended choices and manual edits. Verify actual warm-up and transition execution on devices.
- **Pairing.** G73 had 17 superset groups with 6,870 seconds modeled savings across four weeks. G74 had 31 sequential groups with zero time discount. Both began with 119/120/119/123 sets. Optimize and Refresh each proposed 122/124/124/127 for G73 and 121/123/123/123 for G74. Show these volume increases before approval. Preserve manual pairs, uneven sets, disabled pairing, rest and order. Test confirmed changes, stale refusal and Undo separately.
- **Lifecycle.** G75 includes hypertrophy, strength and peak with a named anchor. G87 exercises continuous creation. Neither proves a completed cycle or renewal. Test real equipment registration, substitutions, protected prescriptions, logged history, rescheduling, approval, failed writes, recovery and cold Undo on both clients. Capture the first differing field and revision in the existing register.

This is planning and isolated shared-engine evidence. Browser UI, packaged Kotlin execution, real gym issuance and end-to-end training outcomes remain open.
