# Phase 4.30 · Which recommendations reached each app?

[38-row source comparison](adoption-checks.csv) · [Original register](implementation-register.csv) · [Prior audit](implementation-audit.md) · December 22, 2026

**Developers explicitly used the register.** [#1369](https://github.com/extracteddeath/Pursuit-Iron/pull/1369) names the planning PR and six register items. [#1377](https://github.com/extracteddeath/Pursuit-Iron/pull/1377) brought those shared fixes into web build 1128. Native proposals also cite register IDs. A match in unrelated source demonstrates behavior only. It does not identify who originated an idea.

## How to read the comparison

The CSV annotates the existing I01–I38 requirements, including 15 P0 checks. Each row has one primary classification. Six merged rows have a specific shared fix, eight proposed rows have an unmerged change, fourteen partial rows have some implementation, six gap rows have a specific missing mapping or behavior, one risk row has a reproduced proposal defect and three unverified rows need more evidence. These counts are not a completion percentage. A host fix can coexist with a client gap. See the last column for the remaining check.

| Pin | Scope | Revision |
|---|---|---|
| M | Main web build 1128 | [11cf1d04f4](https://github.com/extracteddeath/Pursuit-Iron/tree/11cf1d04f46c5e5f6807d9fc413bcabfa040cca2) |
| S | Shared engine | [6e227754e8](https://github.com/extracteddeath/Pursuit-Iron/tree/6e227754e88204d64a7c88b2d733c05fdd665f7b) |
| K | Native baseline | [30e5da399c](https://github.com/extracteddeath/Pursuit-Iron/tree/30e5da399cc0b2a1945e054e09e8edd385804fe1) |
| N | Top of native stack #1379 | [02f554b87c](https://github.com/extracteddeath/Pursuit-Iron/tree/02f554b87c8e6910ecddb1cd39bd1ba05b46b51b) |
| W | Older web/next branch | [0291f27fa9](https://github.com/extracteddeath/Pursuit-Iron/tree/0291f27fa95a82d53283c3c710dda8908b828491) |
| G | Shared gear #1375 | [3f96e65b7e](https://github.com/extracteddeath/Pursuit-Iron/tree/3f96e65b7e597f2a73cac8f5323dc30f7243941a) |
| F | Web gym refit #1382 | [a06566bd23](https://github.com/extracteddeath/Pursuit-Iron/tree/a06566bd23cba39877b0c6edbb26027298143ef8) |
| L | Shared lift defaults #1383 | [1804b29860](https://github.com/extracteddeath/Pursuit-Iron/tree/1804b298603a06be285aad3bc942e3a6a165543d) |
| B | Web back rows #1381 | [a503a3d024](https://github.com/extracteddeath/Pursuit-Iron/tree/a503a3d02469fa601429d437adc0da2639f8a240) |

Compared the pinned source paths from all 38 original rows. The native baseline has not moved since that audit. For native changes compare K with N, which includes six stacked proposals. For web use M as the current reference. The older W branch does not represent the live build. Source comparisons and local synthetic probes do not establish installed-client behavior.

## Preserve these choices through integration

| Area | Merged or present | Still needed |
|---|---|---|
| Setup and time | Web stores experience, edits gym inventory before generation, ranks splits and offers 20–240 minutes in five-minute steps. Native has range presets. | Keep range identity alongside the hard maximum. Verify the exact draft after reopen, editing and gym change. |
| Customization | [Web Builder](https://github.com/extracteddeath/Pursuit-Iron/blob/11cf1d04f46c5e5f6807d9fc413bcabfa040cca2/ui-next/adapters/Builder.js#L223-L244) passes high volume, priorities, exclusions, barbell limit, pairing, direct caps, ramp and per-phase loading. Rotating powerbuilding includes Peak. | [Native proposal](https://github.com/extracteddeath/Pursuit-Iron/blob/02f554b87c8e6910ecddb1cd39bd1ba05b46b51b/native/app/src/main/java/io/github/extracteddeath/pursuitiron/engine/EngineBuilder.kt#L145-L176) still selects minimalist or balanced and sends manual for non-hypertrophy Auto Coach. Weekday choices and per-block loading are absent at this boundary. Explain unsupported combinations before creation and keep them editable. |
| Native program creation | [#1365](https://github.com/extracteddeath/Pursuit-Iron/pull/1365) adds priorities, distinct blocks and deloads. It refuses over eight blocks explicitly. [#1370](https://github.com/extracteddeath/Pursuit-Iron/pull/1370) and [#1376](https://github.com/extracteddeath/Pursuit-Iron/pull/1376) target the active gym. | Check late completion after Undo. Keep custom target choices independent of the combined shoulder label. Verify the dependency on [#1375](https://github.com/extracteddeath/Pursuit-Iron/pull/1375) before claiming native integration. |
| Logging | Shared fixes cover positions, unknown effort and exact same-unit loads. [#1366](https://github.com/extracteddeath/Pursuit-Iron/pull/1366), [#1371](https://github.com/extracteddeath/Pursuit-Iron/pull/1371) and [#1379](https://github.com/extracteddeath/Pursuit-Iron/pull/1379) address native positions, 2.5 lb steps, rated effort and per-set rest. | Added sets can remain phone-only. PR notes identify residual whole-pound history and unrated effort display risks. Verify recap and subsequent prescriptions with actual receipts, including amplifier segment IDs. |
| Rebuilding and analysis | [#1369](https://github.com/extracteddeath/Pursuit-Iron/pull/1369) includes G10 constrained Optimize/Refresh and B076/B077 paired Refresh regressions. [#1381](https://github.com/extracteddeath/Pursuit-Iron/pull/1381) proposes separate back regions. | Repeat the other constrained failures. Regional display alone cannot verify programming credit. Preserve manual overrides and block identity across refresh. |
| Long histories | Shared archive code exists. The [renewal reproduction](long-history.md) still applies to the unchanged calendar source. | Fix the shifted, entirely skipped week. Check restored dates, corrections and stale approvals on both clients. |

## Findings to resolve before integration

### Gym changes can lose explicit bans · I07, I26

In [#1382](https://github.com/extracteddeath/Pursuit-Iron/pull/1382), [choicesForGym](https://github.com/extracteddeath/Pursuit-Iron/blob/a06566bd23cba39877b0c6edbb26027298143ef8/ui-next/models/gym-fit.mjs) assumes an exclusion list above 12 entries came from equipment. [draftExclusions](https://github.com/extracteddeath/Pursuit-Iron/blob/a06566bd23cba39877b0c6edbb26027298143ef8/ui-next/screens/builder-equipment.js) combines manually banned IDs and unavailable gear in one list. With the Home preset, a manual barbell_bench exclusion plus 27 equipment exclusions produced 28 IDs. Switching to Full produced zero exclusions. The single manual ID survived when tested alone.

To repeat, use the proposal’s 384-entry catalog and gear helpers. Supply a five-day ULPPL preference with one four-week accumulation phase, no percentage anchors and an empty week list. For each ID outside both gear exclusion lists, prepend that ID to the original gear exclusions, then rebuild choices for Full. Count whether the ID remains excluded. The following are transformation tests. Some IDs may not be usable in the source gym for other reasons. These are not counts of affected users or generated workouts.

| Original preset | Equipment exclusion IDs | Synthetic manual IDs dropped / tested |
|---|---:|---:|
| Standard | 36 | 348 / 348 |
| Home | 27 | 357 / 357 |
| Dumbbell | 16 | 368 / 368 |

Keep authored restrictions and derived inventory restrictions separately. Recompute only the latter. If provenance is unknown, show the previous list for confirmation. A newly unavailable required lift needs a visible conflict before removal. Native EngineGym.fit also constructs exclusions from the gym. Test manual IDs there before enabling this flow. Never replace a saved plan without a reviewed diff.

### Invalid set positions can go unreported · I28, I34

I ran the [shared recordWorkout helper](https://github.com/extracteddeath/Pursuit-Iron/blob/6e227754e88204d64a7c88b2d733c05fdd665f7b/rewrite-engine/shared-host.mjs#L233-L285) against a simulated active session with three pending working rows in one slot. The mock accepted valid-looking events. The helper tests isolate mapping and finish behavior. They bypass the real persistence, review and receipt layers.

- All 112 valid combinations preserved issued positions and effort. Cross lb/kg with explicit positions or placeholders, RIR 0, 2, null or omitted, and seven nonempty subsets of three rows. Use load 12.5 plus position and reps 6 plus position.
- Two sets of six reps at 100 and 101 lb with positions [1,1] or [1,4] returned workout_recorded, one completion, two skips and no refused item. The control [1,3] returned two completions and one skip. The helper can leave input unconsumed. Whether an ordinary client can send malformed positions is unverified.
- Before writes, require unique slot and working-position mappings. Report unmatched input. Preserve intentional extra work separately and preserve the draft on refusal. Check retries, stale plans and replaced exercises.

### Default anchors can change under a cap · I09, I14

Compared main web placement with [#1383](https://github.com/extracteddeath/Pursuit-Iron/pull/1383) using the web topology table and builderDays function. Across 47 automatic split/day combinations, six caps in minutes (20, 55, 60, 75, 90, 240) and two goals, all 564 default anchor arrays matched before barbell filtering. With a synthetic eligible catalog of the four main barbell lifts and a cap of one, 132 combinations retained fewer default anchors. This is a default-selection tradeoff. Required manual exposures must remain binding.

For 75-minute ULPPL the candidate retained bench on days 1 and 3, squat on day 2 and deadlift on day 5. For two-day full body at 20 minutes it retained both bench visits and lost squat and deadlift. Disclose the actual exposures. Keep a no-deadlift choice and an incline second bench available. An anchor check alone cannot prove session duration or dose. Run the [full constraint scenarios](constraint-review.md) through both clients.

### Additional controls

Six isolated attachment checks passed, covering rope rejection, equivalent handles and bars, exact rope, none and incompatible grip. The helper still treats none as open. Sixteen ordered comparisons of 9–12 reps at 100 lb matched the estimate cutoff in the shared comparator. No estimate gain was awarded when either side exceeded ten reps. These checks do not replace mounted tests.

## Workflow evidence

At inspection, all five returned main push checks and all three returned #1369 PR checks succeeded. The native [50979301370](https://github.com/extracteddeath/Pursuit-Iron/actions/runs/50979301370) linked by #1379 had a successful build and skipped web job. Separate failures remain visible in #1366 [50968006197](https://github.com/extracteddeath/Pursuit-Iron/actions/runs/50968006197) mobile persistence, #1381 [50988605870](https://github.com/extracteddeath/Pursuit-Iron/actions/runs/50988605870) package verification, and #1382 [50989825702](https://github.com/extracteddeath/Pursuit-Iron/actions/runs/50989825702) package verification and [50989825649](https://github.com/extracteddeath/Pursuit-Iron/actions/runs/50989825649) browser verification. #1383 kernel [50992322114](https://github.com/extracteddeath/Pursuit-Iron/actions/runs/50992322114) was in progress. These are snapshots for different revisions. No workflow was cancelled or rerun. No physical phone, Kotlin runtime, complete browser flow or integrated build was tested during this audit.

For Phase 4.31, close a row only with the exact client and engine revisions, input, expected result, observed result and remaining exceptions. Prioritize loss of user choices and workout data, then verify the 75-minute ULPPL journey with and without deadlift through cold reopen and the next prescription.
