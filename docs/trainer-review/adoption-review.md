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

## Phase 4.31 · Consolidated acceptance and developer handoff

Use [A01–A07 in the adoption register](adoption-checks.csv) to assign and reproduce the outstanding cases. I01–I38 retain the Phase 4.30 evidence. The 63-file planning collection already supplies [editable choices](customization.csv), [program examples](program-cases.csv), [volume examples](volume-roster.csv), [edit cases](edit-cases.csv) and [independent review criteria](independent-review.md). Reuse their IDs. This handoff closes the documentation phase. Runtime acceptance remains open.

**Developer order.** Start with the saved duration discrepancy and direct-dose negative. The shared owner handles construction and audit rules. Web and native owners test their actual editor, persistence and issuance for the same input. Preserve each authored choice and its scope, including custom templates, exercises, order, sets, reps, rest, effort, phase, progression and optional work. Show a specific conflict and feasible alternatives before asking for approval. A refusal leaves the saved revision and history intact.

| Case | Synthetic input and action | Evidence required to close |
|---|---|---|
| D · Priority dose | In a building week, spread four direct biceps and four direct triceps sets across two visits each. Repeat with six each. Add eligible indirect work to meet credited totals. Use an explicit fixture-only direct minimum of eight per muscle and compare eight direct across two visits. Repeat independently for high-priority traps and forearms with incidental work and zero direct. | Report direct, fractional, direct days, requested minimum and preferred target per muscle. Four and six miss the explicit minimum. Eight satisfies that predicate only. Inspect roster, time and other constraints before accepting the week. No default eight-set policy follows from this example. The shared audit's W2 list omits traps and forearms. No actual saved workout was sampled. |
| E · Own work over cap | Generate with a 75-minute hard cap and reject any automatically generated day over 4,500 seconds. Separately open a synthetic 58-minute base under a 60-minute cap. Explicitly add three neck sets totaling 330 seconds. | Base 3,480 + extra 330 = 3,810 seconds, 210 over. Preview, saved summary, cold reopen and next issue must agree on base, addition, total and over-limit flag. Preserve explicit over-cap consent and original base roster. Deduplicate the same occurrence on replay. Remove it and expect 3,480 seconds, zero over and no issued extra. The reported reproduction showed the extra in preview and issuance while the saved summary stayed at 58 minutes. Source independently confirms the summary calculation. |
| M · Backoff and speed primers | Hold the synthetic ULPPL roster, phase selections, stock and lift pattern fixed. Cross daily minute/barbell limits 75/1, 75/2, 90/1 and 60/2 with backoff alone, each of the two offered speed-primer selections separately, and neither as control. Capture actual option IDs. | For every cell record exercise count, distinct barbell visits, exposure IDs, working sets, direct muscle dose and seconds per day. Track each selection through review, save and next issue. Skip optional work and verify the next issue, unchanged prior receipts and no invented work. Disclose any infeasible cell. Repeat the 75-minute journey with and without deadlift. |
| C · Edit and recover | Use Change anything on a saved plan with synthetic history. Attempt a conflicting change, then approve one feasible change. Cold reopen after save, Undo and cold reopen again. | Compare stable plan, block, day, occurrence and completed receipt IDs plus prescriptions and history payloads at each step. Refusal writes nothing. Save changes only approved scope. Undo restores that scope. Check next issue. Repeat the old 11→10 triceps swap refusal both with and without an own lift. Keep ordinary swap Refresh/Restart as a distinct positive. |

**Evidence boundary.** The register points to exact shared, production and native snapshots. Shared gallery, feedback, advanced high-volume and renewal-topology broad checks were reported failing at handoff. Their failures remain open. Android run 51992015762 covers compilation with APK and device walk skipped. Record emulator journeys separately from a physical-device run. Independent source inspection here covers the dose predicates, saved time calculation and Peak assertion scope. The other runtime observations are inherited owner or synthetic evidence. For closure attach client and engine SHAs, fixture and option IDs, entry point, expected and observed values, first differing field and execution surface. Use only disposable plans.

### Phase 5 · Programming specification scope

1. **Inventory every program, cycle, split and template.** Join the actual Builder, gallery, saved custom and renewal entry points to stable IDs in the existing program and cycle tables. For each record specify supported frequencies, day order, session intent, equipment eligibility, dose, progression method, phase sequence, transition, termination and editable fields. Track aliases, unsupported combinations and missing definitions explicitly. Reconcile both client inventories against the shared registry by ID.
2. **Define phase and dose rules.** For every supported family describe building, strength, Peak and recovery where applicable, including optional phases and genuinely two-block selections. Specify direct minima, preferred targets, fractional credits, frequency, exceptions and constrained behavior separately. Distinguish automatic limits from reviewed manual extras. Require an explicit unknown wherever a rule lacks an owner-approved definition.
3. **Qualify each definition.** Use matching feasible, constrained and refused examples, comparing Builder preview, save, cold reopen, next issued prescription and immutable history across web and native. Add a transition and renewal example for each applicable method. An independent reviewer checks exercise eligibility, progression, effort, timing and direct-dose arithmetic against the declared rules. Publish coverage counts only with their enumerated denominator and unresolved records. Registry population, rule approval, cross-client execution and independent review remain pending.

### Phase 5.1–5.3 · What can a lifter actually select?

Use the [source inventory and definition contract](program-inventory.json) to look up an ID, its ordered days and the source that owns it. It distinguishes a program's lifetime (mode), its training purpose (goal), its weekly schedule (split), its ordered blocks (cycle), its loading rules (method) and a starting selection (template). The denominator below is the declared choice set on each named surface. A lifter's saved programs and custom day sequences have no fixed denominator.

| Source surface | Count and meaning |
|---|---|
| Builder modes and goals | Three operations map to three native modes. Web offers three goals. Native adds General Fitness, mapped to a foundation block. Auto Coach has two shared permission presets. A preset alone cannot authorize a change to prior work. |
| Weekly topology | All 25 automatic family IDs and 47 explicit family/frequency pairs are enumerated with ordered intents. Native's 25 mapped enum entries agree on each ID and frequency range. The shared authored custom split adds four frequencies (3–6) and requires an explicit sequence. Both ranked lists omit custom. Two additional native enum entries, AnteriorPosterior and UpperFocused, have no engine ID and cannot enter the mapped picker. |
| Named methods and loading | Nine of the 25 families have a named Pursuit interpretation. The slot picker separately declares 15 option keys across nine percentage schemes. For example, five_three_one identifies a four-day family, while 531 identifies a slot scheme. An nSuns slot does not establish a standalone nSuns family. Full Body Patterns adds a movement-pattern rotation despite sharing Full Body's intent labels. Hybrid and ULPPL also keep distinct IDs despite matching five-day order. |
| Cycles | Eight shared phase IDs, three ordinary web goal-indexed finite cycle defaults, three reviewed Coach goal strategies and five independently listed native cycle presets (including editable custom). These are different denominators. For example, the ordinary web Powerbuilding default is 5/4/2 weeks, native Powerbuilding starts at 6/5/3, and editable custom can initially have that same sequence. Retain the selected identity and approved durations. Native resolves phase by name, then focus, then falls back to the goal phase. Cold-reopen equivalence for custom names remains open. |
| Templates | The web Templates tab opens Builder for each of 25 automatic split IDs. Android's Every split list references the same 25 IDs, alongside seven separately selectable ProgramCatalog template IDs. The gallery manifest has 12 distinct share codes. Keep its code identity even where the label resembles a native template. The manifest count alone does not establish current template-button reachability or decoded roster parity. |

The common engine supplies the ranked Builder guide and validates construction. Android also maintains its own enums, template constraints, cycle labels and phase mapping before issuing requests. Matching IDs settle the option-list comparison only. Native's weekly minima and set-limit controls have narrower eligibility in EngineBuilder. Its ordinary set contains six split IDs, and limits depend on mode, phase, goal and deload. A user selecting unavailable controls needs a scoped explanation before approval.

**How to use the inventory.** Start with the three synthetic variants keyed to [G00, G16 and G33](program-cases.csv). They compare repeated full-body days, four-day PHUL and five-day ULPPL. Apply an explicit constraint or exclusion, preserve the requested day and exercise identities, and record feasibility or refusal. The variants are proposed checks. Compare cycle transitions against [existing cycle cases](cycle-cases.csv) and scope each customization through the [existing acceptance rows](adoption-checks.csv). Use A02 for a separately approved manual extra that takes a saved session over its cap. Keep the automatic generator cap binding throughout construction.

**Remaining definition work.** Populate per-family direct-dose minima versus preferences, variation boundaries, phase-specific progression, reset and renewal only from the responsible policy or an approved decision. Next trace one named block and one custom cycle through reviewed issuance using the same synthetic inputs on both clients. Record first differing field, current revision and evidence surface. No training outcome, device result or runtime acceptance was measured in this inventory.
