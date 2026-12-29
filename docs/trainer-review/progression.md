# Phase 4.6 · Intelligent progression and long-term adaptation

Use [50 cases](progression-cases.csv) with [strength](strength.md), [recovery](recovery.md), [bodybuilding](bodybuilding.md) and the existing requirements register. Examples use synthetic histories. Treat the proposed review windows as editable examples. They are not training prescriptions.

## Separate the next target from the longer decision

The next exposure belongs to the selected progression method. A longer comparison can explain a constraint or propose a change of method. It must never replace a missed or incomplete latest exposure with an older success. A lift-specific decrease, a block-level recovery review and a change of long-term goals are three different decisions.

At [31e04a51](https://github.com/extracteddeath/Pursuit-Iron/tree/31e04a515cd70e1b36150d42c98bf7d206fbab6d/rewrite-engine):

- [Ordinary progression](../../rewrite-engine/double-progression.mjs) checks set positions, compatible history and actual effort. Double progression requires the upper rep bound for all sets to earn a load step. Linear uses the lower bound on this path. A qualifying hard miss count of at least ceil(planned sets / 2) can trigger a one-step decrease within one exposure. Two of four qualifies. Do not describe this as two failed workouts.
- [Load transition](../../rewrite-engine/load-transition.mjs) rejects increases above 10% on this path. Passing that limit still requires available stock and a capacity check against the weakest observed set. The 20% figure in strength S16 is a hypothetical preference. It does not relax this guard. A user may want a stricter ceiling. Show requested and effective values and explain any unsupported preference.
- [Continuous coaching](../../rewrite-engine/coach-assessment.mjs) reviews two adjacent completed productive weeks in the same phase under freshness and evidence checks. Each needs at least 80% performed of planned and 80% comparable of performed, with additional exclusions. A broad review needs at least 25% hard misses among comparable sets across at least two affected slots in each week. Permissions determine the available recommendations. Absence of this signal says nothing definitive about a single lift plateau.

## Editable policy

Resolve explicit settings at program, block, lift, exposure and set scope, with temporary session edits isolated. Show inherited and effective values. Let the user remove an override without deleting the parent. Keep manual entries, disabled automation, exact zero and unknown distinct. Preserve locks through Optimize, Refresh, swaps and renewal.

| Choice | Controls to preserve |
|---|---|
| Objective | Strength, rep performance, practice, maintenance, hypertrophy or user-defined goal. Rank goals and protect unrelated lifts or muscle floors. |
| Method | Manual, linear, double, positional, effort-led, percentage, top and back-off, staged or family-specific. Preserve method state through a pause. |
| Bounds | Reps, load basis, increments, rounding, jump ceiling, bridge permission, rest, effort, volume, frequency, minimum spacing and equipment. |
| Learning | Comparable exercise definitions, review cadence, required evidence, meaningful change, excluded periods, evaluation horizon and experiment expiry. |
| Authority | Off, advice, reviewed change or explicitly authorized automation within supported limits. Grant permission independently for load, reps, sets, frequency, exercise substitution and phase changes. |

Allow a fully manual plan. A restricted method should explain the conflict and retain the draft. Offer an editable copy where supported. A setting the current host cannot represent must not be silently flattened.

## Learn from comparable work

1. Start from verified performed positions. Capture receipt and revision, exercise, variant, slot, gym, equipment instance, attachment, load basis, range of motion, tempo, rest, order, effort, phase and role. Show missing fields. Keep an immutable original and a corrected view. Never count both versions.
2. Match by purpose. For a rep comparison fix load and positions. For load progression match rep and effort targets. For technique compare the same standard or start a new series. Show estimates separately from tested lifts. A user-approved practice equivalent does not authorize weight transfer between stacks, attachments or machines. See #1355.
3. Show the number eligible, excluded and missing, including why. Record calendar time and comparable exposures separately. Keep each direction of change visible. Avoid an overall score that hides poorer effort or incomplete work.
4. Estimate personal pace from a sequence of matched exposures. Show median eligible exposures between earned load steps, observed step sizes and the range of intervals. If steps occurred at exposures 2, 6, 11 and 17, intervals are 4, 5 and 6. Report median 5 and range 4–6. At exposure 20 the current interval is still open at 3. Exclude it from the median. With fewer than two steps report insufficient interval data. Do not promise a date, annualize the result or schedule a reset from this estimate.
5. Review recent performance against the preceding matched window and the last comparable productive block. Use independent windows. Exclude the temporary taper, interruption or equipment transition from that specific comparison while keeping it visible in history. A goal change starts a new interpretation.

### Worked comparison

Four matched baseline sessions total 24, 25, 25 and 26 reps at a fixed load over three positions. Four follow-ups total 26, 26, 27 and 27. The median rises from 25 to 26.5. Report +1.5 reps across the matched positions. If one follow-up used another attachment, show three eligible observations and defer a four-observation verdict. Count extra sets separately. This comparison cannot establish muscle growth or explain the cause of improvement.

## Choose a response

| Evidence | First option to review | What would change the decision |
|---|---|---|
| Advancing within range | Continue the existing method | All required positions earn the next available step |
| Stable performance during maintenance | Keep the plan | The user changes the objective or performance declines |
| Load flat, reps improving, stack exhausted | Label the stock constraint | Approved bridge, changed stock or recalibrated alternative |
| Better technique under a stricter standard | Preserve the technique milestone | Enough matched exposures under the new standard |
| Flat across repeated comparable windows | Check adherence, rest, order, load gaps and recovery before proposing one experiment | Insufficient coverage, phase change or contrary evidence |
| One exercise persistently limited | Offer an equivalent option with a fresh baseline and a return path | User lock, missing attachment, changed stimulus or unavailable setup |
| Broader decline | Use the recovery review and show affected work | Local evidence alone cannot justify a whole-program reset |

For load, use an achievable permitted step. For reps, change only eligible positions. For volume, compare the smallest user-permitted set change with unchanged programming. For frequency, redistribute existing work first and price the new visit. If the user wants greater volume, preview that separately. Keep high-volume plans when they remain feasible and serve the selected goal. Do not silently cut protected work or shorten rest to fit.

## Run a reversible trial

Before approval show baseline, one changed variable, matched outcome, protected outcomes, start, review date, stop criteria and fallback. Example: move eight sets from one date to four on each of two dates. Check the extra setup, recovery spacing, gym availability, direct work and displaced lifts. Preserve the original prescription. A rise in total work with weaker matched performance is a mixed result.

At review offer keep, revert, extend or modify. Require a new decision for a materially different proposal. When evidence is sparse, show what is missing. On expiry revalidate the saved baseline against intervening edits, stock and schedule. Keep completed history and never reset unrelated blocks. A declined proposal should stay dismissed for unchanged evidence.

## Six months through three years

- **26 weeks** — Compare early and recent matched windows within each lift. Show earned increments, skipped periods, load ceilings and actual time spent at each step. Keep a new lift independent of the account's age.
- **52 weeks** — Compare similar productive blocks by matched work, effort, completion, time cost and effect on other priorities. Separate a strength peak from ordinary volume work. Preserve gains and declines together. Rotate specialization only when authorized.
- **156 weeks** — Keep changes of gym, technique, goals and long interruptions as visible boundaries. Show current trajectory separately from lifetime bests. Restore prior preferences on request and recheck feasibility. Never extrapolate a short trend into a multi-year forecast.

## Reproduction and host acceptance

**A01–A13** are isolated Node probes of the shared JS function. Use the request helper in [double-progression.test.mjs](../../rewrite-engine/double-progression.test.mjs). D uses three performed sets of 12 at 155 lb with RIR 2, prescribed 8–12 at RIR 2, verified completion and a 5 lb grid. For A01–02 change actual load to 100 and use the exact stock pair. For A03–04 change both planned counts to four and add position four. Apply misses starting at position one.

For A05–13 create N distinct weekly receipts with the same D values and completion times i × 604800000 ms for i from 1 through N. Evaluate at (N + 1) × 604800000. In the skipped variant replace position two of the latest receipt with skipped. Compare reason, every target load and unchanged input. These deliberately repeated values test selection and ordering. They do not simulate years of physiological progress.

**A14–A20** are source expectations. W uses two adjacent completed productive weeks in one phase with valid chronological evidence, no intervening recovery, no interruptions and 20 planned, performed and comparable positions each. Use four slots of five sets. Split five misses as three plus two across two slots unless specified. Four misses split two plus two. Use valid below-range effort without rep flexibility. Change only the condition named.

**A21–A50** are proposed acceptance checks. Run identical serialized inputs on web and Android's bundled shared engine. Compare method and policy versions, source receipts, eligibility, exclusions, targets, reasons, load units, time, consent and proposal deltas. Check both editors, Today, logger, offline reopen and Undo. Persist once before success. Reject stale changes after corrections or gym edits.

For performance, index receipts by stable identity and time. Cache comparison windows by policy, history and equipment revision. On a correction invalidate affected windows and dependent decisions. Compare incremental results against full replay at each horizon and record latency and first divergence in the existing register. Never truncate evidence silently at a history limit. Mark unsupported, unrun and failed paths separately.
