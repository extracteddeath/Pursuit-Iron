# Pursuit Iron — canonical programming engine engineering specification

**Status:** normative engineering plan and source-mapped inventory; implementation and branch-by-branch certification remain open.  
**Baseline:** Build 1095 / engine 0.65.26, `be9aea34bb67f8b59cd823ed6150fb574db9e6a6`.  
**Reviewed candidate:** draft PR #1279 / Build 1096 / engine 0.65.27, `b36e34e36cb3987572a927f8e5c75451020595bb`.  
**Release policy:** no main merge, deploy, APK/AAB or submission during consolidation. This document does not authorize release. Kotlin native must implement the same canonical contract, with no hidden JavaScript fallback, after web certification.

## 1. Objective and non-negotiable principles

Build a predictable coaching engine: for a given version, canonical inputs, seed, equipment, history, time and explicit decisions, the same action produces the same audited executable programming. Every material choice, fallback, set/rep/load edit and refusal must have an owner, a reason, an input provenance, a bounded search, and executable tests. A passing aggregate audit alone is not proof of high-quality programming. Every saved week must be feasible and useful for the intended athlete.

Priority order (lexicographic, not an arbitrary weighted trade):
1. Data integrity, equipment, safety, recovery, and explicit exclusions; protect completed/issued work and manual prescriptions.
2. Accuracy: correct phase, exercise identity, actual weekly direct and fractional dose, lift practice, rep/RIR/rest/loading rules, realistic time, and consistent projection.
3. Productive, individualized programming: stable split and preferences, enough direct work, maintain movement coverage, preserve productive predecessor dose, purposeful progression and taper, no filler.
4. Performance: minimize candidate searches, allocations, repeated projections and audits; maintain responsiveness. Never trade away 1–3 merely to meet a timing target.
5. Explainability: decision provenance, understandable adjustments, transparent comparison, recoverable errors and user consent.

Terminology: **base** is the generated phase template; **executable week** is the resolved saved week-local prescription plus valid ownership edits; **issued** is a materialized workout receipt/roster; **observed** is actually completed training. These are different objects. A planned set is not history; an indirect set is not a direct set; elapsed workout time is not available capacity; a projected peak is not an observed adaptation.

### 1.1 Source of truth / precedence

| Field | Canonical writer | Read authority / precedence |
|---|---|---|
| Athlete, gym, schedule, split, goals, lift claims, exclusions, equipment | normalized request built from explicit configuration | immutable request snapshot per transaction; later preferences are new input |
| Cycle phase, block length, order, adaptation and recovery decision | cycle policy and cycle runtime | explicit custom specs or approved adaptive transition; fixed split preserved unless authorized |
| Exercise identity, role, order, superset, technique | generated roster and week-local roster transaction | issued roster first for issued workouts; explicit user roster/retention/finisher next; audited engine roster for unissued work |
| Working sets, rep/RIR range, rest, progression style | canonical phase realization and week projection | issued receipt for issued work; user-owned field on future work; engine-owned week cell; documented compatibility projection only |
| Planned load | history-based progression, percent scheme, gym loading resolver | valid scoped manual/approved target; verified same-machine positional reference; allowed semantic reference; safe no-reference behavior |
| Completed reps, RIR, load, skipped/added sets, techniques | athlete logging and explicit history correction | immutable original receipt; corrections append/replace through explicit revision contract, never generated forecast |
| Weekly muscle dose, regional dose, time, strength frequency | deterministic derived ledger and clock | recompute from resolved executable rows; never store an independently mutable total |
| UI labels, explanations, comparisons | read models | derive from exact same executable/issued authority; no UI-side programming decisions |

No module may write a downstream owner’s field merely because it can calculate an alternative. No hidden fallbacks, fake history, random exercise swaps, automatic manual-ownership changes, stale base/week overlay, or silent volume deletion. Reconcile deliberate user edits with warnings; do not reject the existence of logged historic work just because a current engine would prescribe differently.

## 1A. Programming quality standard for every generated plan

**Revision 2026-12-26 · required design and acceptance criteria · implementation open.** Applies to new programs, individual blocks, cycles, Coach renewals, edits, substitutions, Optimize, Refresh and Restart. Use the prescriptions the athlete will actually see. A valid schedule can still be poor coaching.

At shared revision [283f72f](https://github.com/extracteddeath/Pursuit-Iron/commit/283f72f005bc8f9e2da609d74e7454c8b95bcecb), preserve the gains in [focus progression](../rewrite-engine/focus-volume.test.mjs), [split balance](../rewrite-engine/generation-balance.test.mjs) and [stable block lineups](../rewrite-engine/dumbbell-block-lineup.test.mjs). The [audit](../rewrite-engine/program-audit.mjs) already computes direct counts. Its W1b comparison uses fractional targets and spare time, and W2 checks presence for selected muscles. Neither establishes sufficient direct work. Keep those diagnostics and add the independent test below. This incorporates the Dec 23 [coordination addendum](https://github.com/extracteddeath/Pursuit-Iron/issues/1336#issuecomment-8019825019).

### What earns a recommendation

| Unit | Required outcome | Reason to return for review |
|---|---|---|
| Exercise | Named purpose, eligible equipment, practical reps, load or calibration, effort, rest, progression and fallback | Duplicate work displaces a needed function, or the load cannot be issued |
| Session | Important skill or priority gets quality work early, useful sequence, recoverable overlap, feasible elapsed time | One crowded Upper and unused compatible Push or Pull capacity |
| Week | Exact lift exposures, distinct movement functions, protected direct work, manageable adjacent days | A high aggregate hides a missing muscle, practice day or overloaded joint |
| Block | Comparable lifts, achievable progression, explicit end condition and fatigue response | Unexplained churn, arbitrary set inflation or unchanged work despite repeated misses |
| Cycle | Each block prepares the next, transitions carry real performance, end serves the declared goal | Peak without a purpose, identical loading rules copied through phases, or renewal resets progress |

Before selection, resolve goal, calendar, phase dates, experience by movement, ranked muscles and lifts, recent comparable completions, recovery, available stations and increments, exclusions, pairing rules, hard minutes and locks. Ask only for consequential missing choices. When history is absent, use a conservative first exposure and record uncertainty. Never infer experience, recovery or capacity from demographics alone.

### Direct work and the minimum for each muscle

These are **editable product starting values for healthy adults**, in direct working sets per seven-day building week. They are hypotheses for testing. Research does not establish a separate biological threshold for every muscle and experience level. Each growth cell gives **review floor / initial target**. Maintenance is a provisional retention floor when that region is being maintained. The last column replaces the ordinary growth cell for an advanced high-priority region, with the lower endpoint as floor and upper as a planning option. Do not add columns together or prescribe every row at its maximum.

| Region | Maintain | Novice | Intermediate | Advanced | Advanced focus | Exercise function to check |
|---|---:|---:|---:|---:|---:|---|
| Chest | 3 | 4/6 | 6/8 | 8/10 | 11–16 | Horizontal press, incline or adduction as needed |
| Lats | 2 | 2/4 | 4/6 | 6/8 | 8–14 | Shoulder adduction or extension with a lat emphasis |
| Upper back | 2 | 2/4 | 4/6 | 6/8 | 8–14 | Row with deliberate scapular retraction |
| Lower back | 0 | 0/0 | 0/2 | 0/2 | 2–4 | Trunk extension if requested, track hinge fatigue separately |
| Front delts | 0 | 0/0 | 0/2 | 0/2 | 4–8 | Shoulder flexion or targeted press |
| Side delts | 2 | 2/4 | 4/6 | 6/8 | 8–14 | Abduction |
| Rear delts | 2 | 2/3 | 3/5 | 4/6 | 6–12 | Horizontal abduction |
| Biceps | 2 | 2/4 | 4/6 | 6/8 | 10–14 | Direct elbow flexion, include supinated work when appropriate |
| Triceps | 2 | 2/4 | 4/6 | 6/8 | 10–14 | Elbow extension, vary shoulder position when tolerated |
| Forearms | 0 | 0/0 | 0/2 | 0/3 | 4–8 | Choose grip, wrist or reverse curl work by intent |
| Traps | 0 | 0/0 | 0/2 | 0/3 | 4–10 | Target the requested region, e.g. elevation for upper traps |
| Quads | 3 | 4/6 | 6/8 | 8/10 | 10–16 | Knee-dominant compound, optional extension |
| Hamstrings | 2 | 2/4 | 4/6 | 6/8 | 8–14 | Knee flexion and hip hinge across the week if feasible |
| Glutes | 2 | 2/4 | 4/6 | 6/8 | 8–14 | Loaded hip extension |
| Calves | 2 | 2/4 | 4/6 | 6/8 | 8–14 | Plantar flexion, vary knee bend as useful |
| Core | 0 | 0/2 | 2/4 | 2/4 | 4–8 | Trunk flexion, bracing or rotation control per goal |
| Adductors | 0 | 0/0 | 0/2 | 0/2 | 4–8 | Hip adduction |
| Abductors | 0 | 0/0 | 0/2 | 0/2 | 4–8 | Hip abduction |
| Neck | 0 | 0/0 | 0/0 | 0/0 | Opt-in only | Require explicit exercise and dose approval, no automatic ramp |

1. Assign each region one role per block. Balanced growth covers chest, both pulling regions, quads, hamstrings, glutes, side and rear delts, arms and calves. Other rows are optional unless selected. Zero means no compulsory dedicated sets. For an explicit growth request on a zero-floor row, start with 2 direct sets and review tolerance, except neck. Excluded rows get no prescription. If an exclusion conflicts with a required lift, resolve before generation.
2. For novice and intermediate focus, protect at least the ordinary target and propose 1 or 2 additional sets respectively if recoverable. For advanced focus start at the lower endpoint, or the higher proven sustainable dose within the chosen bounds. High volume moves the target toward the upper end after checking history. Minimalist settings prioritize fewer functions and disclose reductions. Never multiply these direct values again by the fractional audit factors.
3. Prefer a recent sustainable dose from comparable weeks with completed work, stable technique and tolerable recovery. Use the median of up to three such weeks as a reference. If below the proposed floor, show a staged approach with a review date. If above the band, preserve the reviewed prescription and flag it for reassessment. Never silently cut successful work. A manual target, explicit flat progression or reviewed recovery plan takes precedence. Retain the default comparison and reason.
4. For each prescribed working set count once per catalog-confirmed primary muscle. Separate raw secondary exposures, estimated fractional totals, lift practice and fatigue. A standard bench set gives chest direct work and triceps secondary exposure. A pulldown gives no direct curl sets. A compound can have multiple real primary movers. Deduplicate by set ID for session totals and parent regions. Treat legacy back as a rollup, never a third quota alongside lats and upper back. Show the two regions individually.
5. Exclude warmups, speed primers, skipped work and incidental stabilizers from growth credit. Record difficult partial completions separately. Count a drop or myo-rep sequence by its qualifying base set, record extensions and their time separately. Keep planned, issued and completed counts distinct. Missing catalog mapping means unknown, never an invented credit.
6. Compute **shortfall = max(0, resolved direct floor − actual direct sets)** for every muscle and week, including full days. A target miss above the floor is a separate advisory. Secondary estimates cannot erase a shortfall. Compare focus on/off with identical inputs and seed. Any fall in that muscle's direct work needs explicit explanation and review. A higher secondary total cannot win this comparison.

### Build the week before filling individual days

Rank every supported split using feasible weeks under the actual constraints. Prefer coverage and recovery, then athlete preference among equally viable candidates, then fewer transitions. Show the best fit and the next viable choice with the actual tradeoff. Preserve a selected split, stable A–E order, rest days and non-alternating weeks where requested. Check the last session against next week's first.

| Availability or template | Construction rule | Alternative if coverage fails |
|---|---|---|
| 2 days | Full body, cover knee, hip, press and pull across both visits. Rotate emphasis within a fixed week. | For one day, disclose that no current automatic family qualifies. Offer a manual session or another training day. |
| 3 days | Full body with different leading lifts or upper/lower/full for repeat exposure | PPL if chosen, disclose once-weekly coverage and concentration |
| 4 days | Upper/lower twice, or PHUL with distinct heavier and higher-rep visits | Full body patterns for shorter days or frequent practice |
| 5 days | ULPPL or PPLUL distributes pressing, rowing and legs over two visits each. PHAT preserves its power and hypertrophy roles. | Move compatible accessories off crowded days, retain selected ordering |
| 6 days | PPL twice or Arnold-style split, distinguish effort or exercise emphasis across repeats | Reduce overlap of arm and pressing days or offer fewer visits |
| Named strength methods | Preserve the method's training max, waves, tiers, resets, assistance and deload rules for the selected variant | Change assistance first. Offer a different method if mandatory work cannot fit. |
| Custom, home, dumbbell, bands or bodyweight | Resolve actual resistance, progression steps, station availability and allowed movement families before ranking | Offer a supported variant or explain the missing function |

Require a versioned record for **every registered family × split × allowed phase**, including custom variants. Record eligibility, day roles, mandatory and optional slots, frequency, movement alternatives, set/rep/load/rest rules, progression, miss/reset behavior, exit condition and incompatible options. Enumerate from the live registry in tests. Unmapped combinations require review, never silent generic fallback. For example, retain the selected 5/3/1 wave and optional FSL work, GZCLP tier-specific failure transitions, and Texas Method volume/recovery/intensity order. Do not overlay generic double progression on these main lifts.

- Reserve locked lifts and exact exposures first. Distribute direct floors, then targets, then optional variety. Prefer two useful exposures for concentrated priorities when feasible. For more than six direct sets of one muscle in one visit, first try moving some to another compatible day. This is a search trigger, not a hard limit. Check grip, elbow, shoulder and spinal fatigue across adjacent days.
- Start with one effective exercise per required function, usually 2–4 sets each. Add a second angle or resistance profile only when it serves a distinct purpose or spreads fatigue. Use roughly 3–5 exercises for a short session, 4–7 for a standard one and 5–9 for a long one as diagnostics. Actual timing decides. Never fill spare minutes automatically.
- Count setup, ramp sets, reps at realistic tempo, both sides of unilateral work, prescribed rests, station changes and finishers. Simulate paired work on one clock. Keep minimum rest and no-pairing choices. Apply each day's actual maximum. A custom 75 minutes means 4,500 seconds and is one option on a 20-minute minimum, five-minute step control. Never infer it from a range.
- If over budget, move a compatible slot, exchange for a lower-setup equivalent, or remove redundant optional work. Recalculate the entire week after each change. Offer extra time, a different split or a smaller explicitly reviewed scope if necessary. Distinguish search exhaustion from proven impossibility.

**Worked five-day allocation.** For a 75-minute ULPPL with one barbell movement per session, no bodyweight and no supersets, reserve flat bench on Upper, squat on Lower, incline barbell bench on Push and deadlift on Legs if those variants were accepted. Pull can use supported rows to spare the lower back. If two flat bench practices were requested, incline cannot replace one. Arrange rest before Legs if needed. Start 11 chest sets as 5 Upper + 6 Push, 10 biceps as 4 Upper + 6 Pull, 10 triceps as 4 Upper + 6 Push. If Upper is crowded, test moving two curls to Lower only when allowed. Otherwise try a faster setup or a different approved distribution. These are allocation examples. They still need lower-body and pulling coverage, actual timing and recovery checks before acceptance.

### Prescribe the work for the lifter and goal

RIR means estimated repetitions left with good technique. Treat estimates as uncertain, especially on unfamiliar lifts. All ranges below are adjustable product defaults for ordinary templates. Apply the most specific selected method first.

| Experience | Entry and exercise choice | Advancement |
|---|---|---|
| Novice or new lift | Stable repeatable movements, 1–3 work sets per exercise, typically 6–12 reps at 2–4 RIR. Teach consistent range before adding complexity. | Add a rep or smallest feasible load after clean completion. Keep the roster stable. Avoid required max tests and intensity techniques. |
| Intermediate | 2–4 sets, separate heavier practice and moderate-rep volume where helpful, usually 1–3 RIR | Use rep-range progression and compare across weeks. Add work selectively when performance and recovery support it. |
| Advanced | Use lift-specific history, weak regions, precise variants, top sets or straight sets per block, fatigue-managed assistance | Compare repeated exposures and block outcomes. Allow selected final-set techniques on suitable accessories. No automatic failure or volume escalation. |
| Returning after a break | Keep prior skill classification. Recalibrate loads, start below prior work with extra reserve and no catch-up quota. | Restore one variable at a time after successful exposures. Resume the former path only when comparable performance returns. |

| Purpose | Typical working prescription | Success criterion |
|---|---|---|
| General fitness or foundation | 1–3 × 6–15, 2–4 RIR, 1–3 min rest | Repeatable technique, adherence and broad coverage |
| Hypertrophy | Compounds 2–4 × 6–12, accessories 2–4 × 10–20, usually 1–3 RIR. Rest 2–3 min on demanding lifts and 1–2 on isolation, longer if needed. | More clean reps or load at comparable effort while recovering |
| Strength | Selected main lift 2–5 × 2–6, 1–3 RIR, 3–5 min rest. Include heavier practice around or above 80% of a reliable current max when appropriate. | Specific performance improves under comparable conditions |
| Powerbuilding | Strength prescription for declared anchors, growth prescription for target muscles. Count eligible anchor sets once. | Both lift practice and direct targets survive within the phase budget |
| Power or speed | 2–4 × 2–5 crisp reps, moderate load, full recovery. Stop when speed or technique deteriorates. | Repeatable quality, no invented velocity readings |
| Endurance | 2–3 × 12–25, 2–3 RIR with enough rest to preserve execution | More repetitions at the same load, technique and rest |
| Maintenance or reduced availability | Keep familiar meaningful loading and selected skills, reduce redundant sets and frequency first | Check retention using comparable exposures and revise the floor if performance declines |

**Substitution order.** Filter exclusions and gym stock first, then preserve mandatory identity, function, direct region, practical reps, tolerability and progression potential. Compare time, fatigue and setup among survivors. A cable lateral raise can become a dumbbell lateral raise. A press cannot silently replace it. A seated curl can replace another knee curl, while a hinge alone loses that function. A chest-supported row can spare spinal fatigue but cannot satisfy a locked deadlift. When equipment tops out, try reps within range, an approved harder variation or unilateral work after retiming. Never transfer kilograms across unrelated machines. Keep history by variant and station. A one-session swap expires after that visit. A permanent swap requires review of affected future weeks.

### Progress an exposure, block and cycle

1. **First exposure.** Use the latest comparable clean work at the same station and rep range, rounded to available stock. Otherwise warm up gradually and find a load that leaves the prescribed reserve. Store measured performance separately from estimates. Without a reliable max, use reps and effort instead of fabricated percentages.
2. **Next exposure.** For 3 × 8–12 at 2 RIR, 12/11/10 with good form suggests trying 12/11/11 at the same load. At 12/12/12 with at least 2 RIR, increase by the smallest practical step and restart near 8–10. If the next step breaks the lower bound, hold and offer microloading or a reviewed range change. A heavy top set and its back-offs progress separately. Never increase load solely because a week elapsed.
3. **Miss or fatigue.** One isolated miss prompts a repeat or adjustment to restore the intended reserve. Two comparable misses trigger a check of rest, fatigue, setup and load increments. Reduce one step or remove one optional set if appropriate. When several lifts decline together and recovery is poor, propose an easier week with roughly 40–60% fewer work sets and extra reserve. Keep method-specific deloads separate. Pain or loss of control stops that movement for review. Missing logs supply no evidence of failure.
4. **Block progression.** Keep each day's core roster consistent. Advance reps or load first. At each two-week review, allow one extra weekly set for a priority if planned, the previous dose was completed, recovery is acceptable and all future weeks fit. Hold when progress is already sufficient or data are uncertain. Lower volume when justified and reviewed. Recheck time, direct floors, total fatigue and downstream blocks after every change. Flat blocks stay flat.
5. **Calendar interruption.** Keep completed work immutable. Shift a missed visit only if the new ordering respects recovery and the calendar. Otherwise show lost practice and dose and resume the next feasible exposure. Do not double the next day. A shortened session affects completed dose only unless future changes are approved.

**Example of a 14-week powerbuilding cycle with an explicit peak.** These are illustrative direct chest sets for an advanced focus and one main bench prescription per week. The second bench visit is lighter technique or volume work. Include both visits in the chest total when they qualify. Reduce assistance before losing specific practice. No automatic max test.

| Weeks | Chest by week | Main bench progression | Transition decision |
|---|---|---|---|
| 1–6 growth | 11, 11, 12, 12, 13, 13 | 3 × 6–10 at 3 toward 1–2 RIR, earn load increases | Hold at 11 or 12 if recovery or time limits further sets |
| 7–9 strength | 9, 9, 8 | 4 × 5, 4 × 4, 4 × 3 at about 2 RIR | Use recent good reps to set load, review lower assistance targets in advance |
| 10–11 intensification | 7, 6 | 3 × 3 then 3 × 2 at 1–2 RIR, longer rests | If readiness falls, hold or recover instead of forcing a peak |
| 12–14 peak and taper | 5, 3, 2 | 2 × 2, then 2 × 1, then one controlled single plus optional light practice | Use a submaximal benchmark or approved test. Record performance and recovery before renewal. |

Resolve each muscle's **phase target and floor before building any week**. Use the building table in hypertrophy, retain growth roles in mixed blocks where intended, and explicitly assign retained, reduced or suspended accessory roles in strength, peak and recovery. For retained work use the maintenance floor as a starting check. For deliberately reduced or suspended work record exact values, reason, approval and restoration week. Keep the existing fractional phase factors separate. The example's final two sets assume one qualifying single and one qualifying practice set. If the latter is omitted, report one completed set. A speed primer never fills the gap.

**Choose the ending by goal.** A novice can repeat a four-week foundation with progressively better reps. A hypertrophy specialist can follow six growth weeks with a recovery week if needed, then another growth block retaining productive movements. A strength athlete can enter directly at strength if prepared. Powerbuilding offers growth → strength → peak when selected. A dumbbell-only plan without a suitable test lift should offer a repeatable rep benchmark or an exit without a peak. Preserve earlier blocks and explain any change. Never silently revert the whole cycle to another constructor.

At each boundary compare initial and final comparable exposures, achieved versus planned direct work, interruptions and tolerance. Retain productive movements and feasible preferences. Carry forward the last sustainable building dose and current lift evidence, excluding taper lows and unusually high outliers from automatic baselines. Restore reduced regions explicitly. Offer repeat, extend, rotate focus, recover or finish with a reason. Recompute affected future weeks only. Refresh and Restart must show reductions by region and week, honor locks and require approval of the exact proposal. Reject stale approval and keep Undo available.

### Independent acceptance before calling a plan good

Trainer Review must reconstruct actual exercise rows, primary mappings, loading, elapsed time and calendar from the executable plan and catalog. Derive expected targets from the original request, reviewed overrides and versioned policy independently of the generator's ledger. Report by week and muscle the role, floor, target, direct count, indirect estimate, gap, responsible lifts and smallest feasible correction. Return **recommended**, **review required**, **infeasible** or **unverified**. A user-authored exception stays visible and editable. Never badge an unresolved deficit as recommended.

| Test input or mutation | Required observation |
|---|---|
| Advanced arm focus, 6 direct and 12 secondary sets, floor 10 | Gap 4 even if fractional total equals 12. Inflating credits changes no direct decision. |
| Same secondary work with 10 direct sets | Gap 0. Time, fatigue and other muscles still need review. |
| Six sets in novice growth, maintenance or reviewed taper | Resolve the phase and role first. No advanced focus penalty. |
| Twice-weekly bench with chest focus on/off | Compare direct counts every building week, verify initial 11 when applicable. Remove one required direct set on a full day and still expose the shortfall. |
| Five-day example at 20, 75 and 120 minutes, pairing off | Recompute each day. Show conflicts and viable alternatives. No hidden pairing, extra barbell, fabricated stock or day over cap. |
| Balanced back total with zero lat work, or knee curl replaced by hinge | Detect the specific missing region or function. |
| Flat, rising, interrupted and fatigued blocks | No automatic set increase on flat, no forced catch-up, explain each reduction and verify next block entry. |
| Dumbbell-only 6 + 5 + 3 cycle, restart after permanent swap | Stable roster within each block, no phantom barbell primer, retained swap, exact before/after reductions and stale refusal. |
| Registry sweep and repeated renewal | Exercise every supported template and boundary. Check at least two cycles for runaway volume, lost locks, stale maxima and taper-based resets. |

Run the same serialized scenarios through web and Android's shared engine, then independent portable Kotlin where available. Compare decisions, prescriptions, evidence and refusal reasons. Shared execution alone cannot certify an independent port. Include manual trainer review of complete emitted weeks and mutation tests that delete a floor, count primers or suppress time failures. Report unsupported paths separately. This specification change supplies expected outcomes, not runtime certification.

### Evidence and uncertainty

- [ACSM overview of 137 reviews, 2026](https://pubmed.ncbi.nlm.nih.gov/41843416/) supports heavier strength practice and higher weekly volume for hypertrophy. The roughly ten-set finding does not establish ten direct sets as a universal minimum.
- [Pelland et al., 2026](https://pubmed.ncbi.nlm.nih.gov/41343037/) supports diminishing returns and fractional accounting at population level. Exact secondary coefficients for particular lifts and people remain uncertain.
- [Remmert et al., 2026](https://pubmed.ncbi.nlm.nih.gov/43155272/) informs distribution across visits. Avoid turning a modeled session estimate into a hard ceiling.
- [Robinson et al., 2024](https://pubmed.ncbi.nlm.nih.gov/38970765/) informs effort selection. Estimated proximity to failure is imprecise. Failure is never compulsory.
- [Moesgaard et al., 2022](https://pubmed.ncbi.nlm.nih.gov/35044672/) supports periodization for maximal strength more clearly than for volume-equated hypertrophy.

Version the defaults separately from the evidence. Reassess them against comparable completed blocks and new reviews. Preserve original policy versions on saved plans until an explicit review. The exact muscle table, effort ranges, session distribution trigger, progression increments and example cycle are coaching policies subject to validation.

## 1B. Program eligibility by available time and calendar

**Planning requirement · 2026-12-26.** Recommend only a version of the program that can deliver its intended training. There is no requirement to generate every combination. A correct explanation that a program cannot fit is a successful outcome. This section governs eligibility where the general split examples in §1A are broader than the current Builder.

### Decide before ranking

1. Resolve exact available days, fixed dates, whether all available days must be used, hard maximum per visit, weeks to the goal and allowed block boundaries. Four available days can host a three-day plan only if the fourth may remain free. A day with 30 minutes and a day with 90 minutes are not two 60-minute days. A range supplies an upper limit unless the athlete separately set a hard cap, in which case respect both. A preferred lower endpoint never requires filler.
2. Match the registered family, frequency, operation, phase, block length, lift requirements, equipment and exclusions. A mismatch is **ineligible for this request**. Report all independent blockers even if adding time would solve one. Do not propose extra time for a missing rack or an incompatible schedule.
3. Price the mandatory work on its actual dates. Include locked work and all inviolable method requirements. Reject on time only when no legal placement or allowed pairing can fit. For flexible slots, one expensive arrangement does not prove impossibility. Use an optimistic lower bound or exhaust valid arrangements before declaring that none fits.
4. Construct and independently review **every week**, including the largest planned doses, peak, recovery and any prescribed stages. Check both session time and §1A quality. A valid warm-up plus main lift with no room for required assistance fails. Return the first failing week and day plus the worst overrun. No time can be borrowed across days. Moving work is allowed only when compatible with the split and recovery.
5. Rank complete fits first. Keep unavailable programs discoverable with the reason and a feasible alternative if verified. A smaller goal, different method, relaxed lock or longer session is a new proposal requiring consent. Preserve the original draft. If only a different program works, name it accurately. Never assign the original name to a stripped-down substitute.

### Calendar and program identity matrix

Derived from [the topology registry](../rewrite-engine/automatic-topologies.mjs) and [Builder rules](../rewrite-engine/browser-builder-choices.mjs) at fbd0380b. These are Pursuit Iron variants. A day count absent from a row is unsupported for that family. A permitted count is only the first check. “Flexible” means no extra fixed wave length specified here. Apply all operation, phase, method and equipment checks. The automatic Builder has no one-day entry. Manual one-off sessions remain separate.

| Family ID | Days/week | Block requirements | Protect when time is tight, or offer another plan |
|---|---|---|---|
| full_body | 2,3,4,5,6 | Flexible | Preserve lower, press and pull coverage. Spread leading lifts across visits. At two days, test the larger per-day workload before recommending. |
| full_body_patterns | 2,3,4,5,6 | Flexible | Preserve each ordered lower and upper pattern pair plus required coverage. Offer ordinary full body if a required pattern cannot be placed. |
| upper_lower | 2,3,4,5,6 | Flexible | Keep upper and lower identities. For odd counts show actual exposure imbalance. For two short days compare full body. |
| upper_lower_alt | 3 | One finite hypertrophy program, even weeks ≥2 | Alternate U/L/U with L/U/L. No fixed-week request, authored anchors, personal exercise IDs or automatic pairing. Check both weeks. |
| phul | 4 | Mixed accumulation | First two days require primary strength work, then upper and lower growth days. Keep both purposes or offer ordinary upper/lower. |
| phat | 5 | Mixed accumulation | First two power days, then back, legs and chest emphasis. If power days overrun, test ULPPL with separately reviewed priorities. |
| five_three_one | 4 | Strength, exactly 4 weeks per wave | Press, deadlift, bench, squat in order. Three main sets per visit. Preserve all wave weeks. |
| texas | 3 | Strength, 1-week unit | Squat and bench on each day. Preserve volume, recovery, intensity order. Volume day determines the first time screen. |
| five31_beginner | 3 | Strength, exactly 4 weeks per wave | Each visit has a three-set main lift and five-set First Set Last secondary lift. Dropping FSL changes the method. |
| rippler | 4 | Strength, exactly 3 weeks per wave | Five primary and three secondary sets per visit. Preserve both lift bases and the wave. |
| jt | 4 | Strength, 3 or 4 weeks per block | Six primary and three secondary sets per visit. A two-week deadline cannot host this variant. |
| gzclp | 4 | Strength, 1-week stage units | Preserve independent tier stages. Check primary sets 5/6/10 and secondary sets 3. Recheck before a conditional stage advance. |
| strength_fb | 3 | Strength, ≥2 weeks | Two different anchors each day, 2–5 sets each, at least two distinct primaries across the week. |
| academy_prep | 3,4 | Strength, ≥2 weeks | Preserve the first three strength full-body days. The optional fourth full-body day cannot replace one. |
| sbd_power | 3,4 | Strength, ≥2 weeks | Four sets each on squat, bench and deadlift days. Fourth day adds three secondary bench sets. No deadlift makes this variant unavailable. |
| ppl | 3,4,5,6 | Flexible | Repeat push, pull, legs in order. Four or five visits can leave unequal frequencies. Show them before selection. |
| ulppl | 5 | Flexible | Upper, lower, push, pull, legs. Relieve Upper through compatible push and pull visits, preserving protected work. |
| pplul | 5 | Flexible | Push, pull, legs, upper, lower. Check carryover into Upper and the next week's Push. |
| arnold | 6 | Flexible | Chest/back, shoulders/arms, legs twice. Test chest/back without assuming paired work. Five days requires another split. |
| hybrid | 5 | Flexible | Keep upper/lower/push/pull/legs and authored lift roles. An identical day order does not authorize dropping strength practice. |
| bro | 5,6 | Flexible | Chest, back, shoulders, legs, arms, optional second legs. Check concentrated single-day volume. Offer distributed work when it exceeds the cap. |
| glute_focus | 3,4,5 | Flexible | Two glute visits separated by upper work. Fourth adds upper and fifth adds core. Do not fill all visits with extra hip work. |
| torso_limbs | 4,5 | Flexible | Alternate torso and limbs, fifth is torso. Check competing arm and leg work on limbs days. |
| ppla | 4,5 | Flexible | Push, pull, legs and dedicated shoulders/arms. Five days inserts Upper before shoulders/arms. Protect the extra focus day. |
| ula | 5 | Flexible | Upper/lower twice, then arms. Four days cannot retain this identity. Offer upper/lower with a reviewed arm distribution. |
| custom | 3,4,5,6 | Explicit allowed day intents | Validate actual authored days and locks. A custom label never bypasses calendar, time or direct-dose review. |

The Builder accepts 1–8 blocks and at most 104 total weeks, with one block for a standalone program. A one-week unit describes the prescription unit, not mastery or automatic progression. A finite cycle must be expressible in **complete supported units** under the selected operation. For example, six weeks cannot be represented as one and a half four-week waves. Offer a complete four-week plan ending early only if the user allows an earlier finish. Do not pad the remaining weeks or insert an unsupported phase into a named family. Validate continuity separately for ongoing plans. The current Builder rejects authored percentage anchors in continuous creation.

A loading scheme is distinct from a family. In the current Builder, per-lift Madcow, nSuns and German Volume Training options use one-week entries of 5, 9 and 10 sets respectively. Validate the allowed phase, reps, load and scheme-specific rest using the [percentage prescription](../rewrite-engine/percentage-prescription.mjs). A single such slot does not establish eligibility for an entire branded program. Equipment profiles such as dumbbell-only and garage gym constrain the rows above. They do not confer extra days or shorten a wave.

### How much time rules out a session

The following are reproducible **mandatory-work examples** for the shared Builder's default serial clock. They are lower bounds for the indicated rows, not measured workout durations or promises of a full program. Recompute when the actual recipe, rests, allowed pairing, setup or timing policy differs. No universal minute cutoff is justified by the split name alone.

The [Builder](../rewrite-engine/browser-builder-choices.mjs) reserves 420 seconds per day. In [automatic intent](../rewrite-engine/automatic-intent.mjs) and [prescription policy](../rewrite-engine/prescription-policy.mjs), a bilateral strength anchor reserves 405 seconds setup, 35 seconds per set and 240 seconds between primary sets or 180 between secondary sets. Ordinary compound and isolation examples use setup of 165 and 45 seconds and rest of 150 and 90 respectively. Use 70 seconds active for default unilateral work. Include actual overrides, extensions and any additional required time once. The [week constructor](../rewrite-engine/construct-week.mjs) charges no trailing rest after a row's last set.

For the examples, elapsed seconds = 420 + sum of (setup + sets × active + (sets − 1) × rest). P, S, C and I mean primary, secondary, compound and isolation. Each term is one separate exercise. The first possible cap rounds **up** to the next available five-minute choice. Compare exact seconds before rounding for display.

| Configuration | Required rows | Seconds | First possible cap (min) | Ineligible caps (min) for these rows |
|---|---|---:|---:|---|
| 5/3/1 main lift | P3 | 1410 | 25 | 20 |
| SBD primary day | P4 | 1685 | 30 | 20–25 |
| Strength Full Body or Academy, smallest anchor pair | P2+S2 | 1790 | 30 | 20–25 |
| Strength Full Body or Academy, five sets each | P5+S5 | 3260 | 55 | 20–50 |
| PHUL or PHAT default power day | P3+S3 | 2280 | 40 | 20–35 |
| Beginner 5/3/1 with FSL | P3+S5 | 2710 | 50 | 20–45 |
| Rippler or GZCLP primary stage 1 | P5+S3 | 2830 | 50 | 20–45 |
| J&T or GZCLP primary stage 2 | P6+S3 | 3105 | 55 | 20–50 |
| Texas volume | P5+P5 | 3500 | 60 | 20–55 |
| Texas recovery | P2+P2 | 1850 | 35 | 20–30 |
| Texas intensity | P1+P1 | 1300 | 25 | 20 |
| GZCLP primary stage 3 | P10+S3 | 4205 | 75 | 20–70 |
| Full body with three required two-set compounds | C2+C2+C2 | 1575 | 30 | 20–25 |
| Full body with three required three-set compounds | C3+C3+C3 | 2130 | 40 | 20–35 |
| Two compounds and two isolations, three sets each | C3+C3+I3+I3 | 2220 | 40 | 20–35 |
| Three compounds and two isolations, three sets each | C3+C3+C3+I3+I3 | 2790 | 50 | 20–45 |
| Main lift, two compounds and two isolations | P3+C3+C3+I3+I3 | 3210 | 55 | 20–50 |
| Beginner 5/3/1 plus two required isolations | P3+S5+I3+I3 | 3370 | 60 | 20–55 |

For a uniform cap take the **largest** required visit across the calendar, never the average. Texas needs at least 60 minutes on its volume day in this example, even though the intensity work fits in 25. At 60 minutes only 100 seconds remain on the volume day. If another mandatory row takes longer, the full plan still fails. A day-specific 60/35/25 schedule clears just these three screens where variable caps are supported. Never silently replace it with a uniform cap.

### What to show on a failed fit

- **45-minute Beginner 5/3/1.** “The two required lifts take 45 min 10 sec before assistance. This version exceeds your limit by 10 seconds. The next cap to check is 50 minutes.” If two three-set isolations are also locked, the example takes 56 min 10 sec and the next cap to check is 60. Do not promise either cap without rebuilding.
- **60-minute GZCLP.** Stage 1 and 2 anchor pairs clear the time screen. Stage 3 takes 70 min 5 sec. If stage 3 is scheduled, the cycle fails. If performance determines advancement, show the future limitation up front, allow only a separately accepted feasible horizon and recheck before transition. Never silently remove stage sets or claim uninterrupted compatibility.
- **75-minute ULPPL.** Demand five actual days. A required Upper of 4,501 seconds fails even if Pull has 15 minutes spare. Test a legal move and repeat all checks. If none fits, offer the smallest verified new cap or an eligible alternative. A one-barbell limit independently rules out the standard two-barbell Texas day even at 120 minutes.
- **Shortened workout today.** A 20-minute fallback during an existing cycle can be valid as a partial visit. It cannot prove the entire program is eligible at 20 minutes. Track lost work and preserve the original program.

### Required regression checks

Generate a coverage report from the live registry. This snapshot has 25 automatic families and 47 family/day combinations, plus four Custom day counts. Test every supported count and adjacent unsupported counts, wrong phase, wrong operation and incompatible block lengths. A new unmapped family is unverified until reviewed.

For each time example test the prior five-minute step and the first possible step, then exact seconds at limit − 1, limit and limit + 1 in the timing layer. Test the 20–240 minute Builder range, hard caps inside common ranges, unequal days, no supersets, longer rest, unilateral work, limited equipment, protected direct sets, a later week that exceeds time and changing only the number of available weeks. A longer cap cannot invalidate the identical already-feasible schedule merely because a preferred time range changed.

Store requested limits, actual seconds per day, binding rows, weekly shortfall, reason, first failing day, alternative tested and whether its whole plan passed. Separate unsupported structure, proven time conflict, quality shortfall, missing data and search timeout. A timeout is unverified. A lower bound is never enough to return “recommended.” Re-run the same decisions on creation, edit, Refresh, Restart, phase changes and renewal, including portable Kotlin parity when available.

## 1C. Block blueprints and transition tests

**Design examples for review, 2026-12-26.** These synthetic prescriptions test §1A and §1B. They are not generated-plan evidence. Use rows in order, with the P/S/C/I clock in §1B, bilateral equipment and no pairing. P and S identify anchor timing, not an instruction to train heavy during growth. Each number is the work sets for the corresponding exercise. Use the actual catalog to verify prime movers, loading, station inventory and time. Exercise labels here describe intended movements. All examples assume healthy adults who can perform the listed exercises.

### Which block to use

| Situation | First choice | Reasons to offer something else |
|---|---|---|
| Learning lifts, limited comparable history | Repeatable full-body foundation | Use fewer technical lifts if calibration consumes the budget. No automatic peak. |
| Intermediate, four predictable visits, needs more practice and size | Upper/lower with a different emphasis on the second visit | If only three days are reliable, compare three full-body days. Never quietly drop Lower B. |
| Experienced, five reliable visits, several growth priorities | ULPPL accumulation with a protected weekly allocation | If a priority must be crowded into one day, compare different distribution or rotate the focus next block with approval. |
| Stronger performance on named lifts is now primary | Keep the split if it works, or preview PPLUL to distinguish volume and heavy exposures | If a split lock or fatigue conflict prevents a useful change, preserve the lock and offer revised placement. |
| A dated performance goal and reliable lift history | Specific practice followed by a short taper | Without a test goal or eligible lift, offer a rep benchmark, continued growth or maintenance. A peak is optional. |

### Foundation and four-day progression

| Day | Exercises in order | Rows | Sets | Estimated time |
|---|---|---|---:|---:|
| Full A | Leg press, machine press, pulldown, hip thrust, leg curl, curl | C2+C2+C2+C2+I2+I2 | 12 | 39m 30s |
| Full B | Dumbbell hinge, supported row, incline press, calf raise, pressdown | C2+C2+C2+I2+I2 | 10 | 33m 5s |
| Full C | Goblet squat, pulldown, machine press, lateral raise, reverse fly | C2+C2+C2+I2+I2 | 10 | 33m 5s |
| Upper A | Bench, supported row, pulldown, lateral raise, curl, extension | P3+C3+C3+I2+I2+I2 | 15 | 52m 45s |
| Lower A | Squat, hip thrust, leg curl, calf raise | P3+C3+I3+I3 | 12 | 44m 0s |
| Upper B | Incline press, pulldown, row, reverse fly, lateral raise, curl, pressdown | C3+C3+C3+I3+I2+I2+I2 | 18 | 51m 15s |
| Lower B | Romanian deadlift, leg press, leg curl, calf raise | P3+C3+I3+I3 | 12 | 44m 0s |

**Three-day Full Body, novice.** Use A/B/C on separated days for a four-week trial. Budget 45 minutes to allow for practice. The 39m 30s opening day rules out this exact version at 35. Week 1 starts compounds at 8–12 and isolation work at 10–15 with about 3 reps in reserve. Week 2 repeats the setup and adds a clean rep where possible. Week 3 increases load only on earned exercises. Week 4 checks range, control and repeatability. Keep sets level. If hip-hinge technique is limiting, choose a supported alternative and retain knee flexion. At renewal, progress the familiar plan if still productive. Moving to four days requires a reason and availability.

**Four-day Upper/Lower, intermediate.** Use Upper A, Lower A, rest, Upper B, Lower B, then recovery days. Budget 60 minutes. The opening week needs at least 55 on a uniform five-minute scale. Use 3 × 5–8 for P, 3 × 8–12 for C and 10–20 reps for I. Begin near 3 RIR and approach 1–2 RIR selectively. Weeks 1–2 establish rep baselines, weeks 3–4 advance reps or load, weeks 5–6 add one set to each chest press only if chest growth is selected and both sessions still fit. That raises direct chest from 6 to 8 and adds 275 seconds to Upper A and 185 to Upper B. Upper A becomes 57m 20s. A 55-minute opening fit therefore cannot authorize that planned progression. Keep the six-set option only if it meets the agreed goal. If chest is protected at eight from the start, price eight immediately. For a time-limited athlete, evaluate machine pressing when lift identity is flexible and keep a locked bench when it is not.

### Five-day worked cycle with optional split changes

One illustrative 18-week path uses 10 weeks of growth, 5 of strength and 3 of peaking. Block lengths are choices. This is a proposed cross-block planning capability. The current Builder takes a common split and day list and has a conditional full-body peak transformation. Do not advertise arbitrary per-block split switching as implemented. Provide both a fixed-layout proposal and an explicitly approved change where supported. Never silently restart the whole program to obtain another split.

Use a 75-minute limit, one barbell movement per day, no bodyweight or pairing, machine or cable accessories and a confirmed gym. The example prioritizes chest and direct arm work in growth. The strength objective is bench and squat twice and deadlift once. A peak can change frequency only when the new goal allows it.

| Block | Day | Exercises in order | Rows | Sets | Estimated time |
|---|---|---|---|---:|---:|
| Growth | Upper | Incline bench, lat pulldown, supported row, lateral raise, supinated curl, overhead extension | P4+C3+C3+I3+I4+I4 | 21 | 67m 45s |
| Growth | Lower | Squat, hip thrust, leg curl, calf raise, trunk flexion | P3+C4+I3+I4+I3 | 17 | 54m 40s |
| Growth | Push | Flat bench, machine chest press, lateral raise, overhead extension, pressdown | P4+C3+I3+I3+I3 | 16 | 54m 5s |
| Growth | Pull | Pulldown, supported row, preacher curl, cable curl, reverse fly, shrug | C3+C3+I3+I3+I4+I3 | 19 | 50m 5s |
| Growth | Legs | Deadlift, leg press, leg curl, calf raise, bilateral hip extension machine | P3+C4+I3+I3+I3 | 16 | 52m 35s |
| Strength | Push | Bench volume, lateral raise, pressdown | S3+I3+I3 | 9 | 32m 30s |
| Strength | Pull | Deadlift, supported row, reverse fly, curl | P3+C3+I3+I3 | 12 | 44m 0s |
| Strength | Legs | Squat practice, leg curl, calf raise | S3+I3+I3 | 9 | 32m 30s |
| Strength | Upper | Heavy bench, pulldown, supported row, curl, extension | P4+C3+C2+I3+I2 | 14 | 52m 55s |
| Strength | Lower | Heavy squat, hip thrust, leg curl, calf raise | P3+C3+I2+I2 | 10 | 39m 50s |
| Peak | A | Squat, supported row, leg curl | P3+C2+I2 | 7 | 33m 20s |
| Peak | B | Bench, pulldown, pressdown | P3+C2+I2 | 7 | 33m 20s |
| Peak | C | Deadlift, machine chest press, curl | P2+C2+I2 | 6 | 28m 45s |
| Peak | D | Bench speed practice, reverse fly | S3+I2 | 5 | 24m 55s |
| Peak | E | Squat speed practice, calf raise | S3+I2 | 5 | 24m 55s |

**Growth entry, 89 work sets.** Chest 4 + 4 + 3 = 11, biceps 4 + 3 + 3 = 10 and triceps 4 + 3 + 3 = 10. Lat and row slots each contribute six intended primary sets. Quads have seven obvious knee-dominant sets, one under the advanced growth floor of eight. If that role applies, add one leg-press set immediately, bringing Legs to 55m 40s and the week to 90. This intentional negative test must be detected even when chest and arms pass. Verify every other region separately. Count hip extension by actual catalog primary status. Never infer that all targets passed from the weekly sum.

**Strength entry, 54 work sets.** Two bench visits serve different purposes. A lighter squat practice follows the deadlift day only after adequate recovery. One calendar is Push Monday, Pull Tuesday, rest Wednesday, Legs Thursday, Upper Friday, Lower Saturday, rest Sunday. Review the transition from the previous Legs day before scheduling the next heavy pull. Supported rows avoid another unsupported hinge. Chest pressing and triceps work are counted separately. Biceps move from 10 direct sets to 6 and triceps from 10 to 5. Require an explicit change to maintenance or a new allocation if growth is still protected.

**Peak entry, 30 working and practice sets.** Six speed sets are practice, never six added hypertrophy sets. There is one heavy exposure per named lift. D and E are conditional technique sessions when the athlete wants five visits and speed practice is justified. They must not be confused with two additional heavy attempts. If exact practice counts disallow them or if fatigue limits recovery, propose a revised calendar. Never add overhead pressing, a fourth test lift or optional speed work merely to fill a day. Compare actual emitted primer placement against the requested lift, especially when only one barbell movement is allowed.

### What changes each week

| Weeks | Main work | Assistance and progression decision |
|---|---|---|
| 1–2 | Growth P 6–10, hinge 4–6, C 8–12, I 10–20. Start at 2–3 RIR. | Establish comparable loads and validate the corrected floor. Keep exercise identity steady. |
| 3–4 | Earn reps or a stock increment. | If warranted add one machine press set on Push. Chest reaches 12. |
| 5–6 | Continue double progression. | If warranted add one cable curl set on Pull. Biceps reach 11. Recheck elbow fatigue. |
| 7–8 | Maintain clean compound reps, selected isolation work can approach 1 RIR. | If warranted add one overhead extension set on Push. Triceps reach 11. Hold earlier additions only if productive. |
| 9–10 | Consolidate. Compare like-for-like exposures and fatigue. | No automatic final overload. Reduce fatigue if required and record the actual exit week. |
| 11–12 | Heavy bench 4 × 4, squat and deadlift 3 × 4, practice 3 × 5–6. Leave about 2–3 RIR. | Assistance C 6–12 and I 10–15 around 2–4 RIR. Recalibrate flat bench using flat history only. |
| 13–14 | Main lifts 3–4 × 3 at about 2 RIR, practice 3 × 4–5. | Progress load only if the rep and effort targets were met. Hold assistance or trim the specific fatigue source. |
| 15 | Main lifts 2–3 × 2–3 with reserve. | Compare performance to the agreed test criterion. Delay the peak if repeated misses remain unresolved. |
| 16 | Use the peak entry rows with controlled doubles, 1–2 RIR. Speed work uses easy, crisp triples. | Keep C and I work easy at 8–15 reps, about 3–5 RIR. No amplifiers. |
| 17 | Reduce heavy work to 1–2 singles per test lift with reserve. | Remove optional assistance first. Reduce or omit primers if no longer useful. |
| 18 | Schedule the agreed submaximal benchmark or test by lift and date. | Allow recovery before testing. Do not require five sessions or a maximal attempt. Capture outcome and next-block decision. |

A long strength phase and a short taper have different jobs. Compare the last ordinary strength weeks to the taper by lift, work sets, reps, loading and effort. A smaller number of sets alone does not establish reduced fatigue. The [review of maximal-strength tapering](https://pmc.ncbi.nlm.nih.gov/articles/PMC7552788/) informs the direction of the change. The particular weeks and set counts above are design examples.

### Replanning at 60 minutes

For the growth example, moving the four curl sets alone leaves Upper at 60m 10s. That candidate fails. The following alternative maintains the target arm work and the corrected quad floor under the example clock.

| Action | New session | Result |
|---|---|---|
| Move the three lateral raises from Upper to Pull and two of four overhead extensions from Upper to Legs | Upper P4+C3+C3+I4+I2 | 58m 05s |
| Leave Lower as prescribed | Lower P3+C4+I3+I4+I3 | 54m 40s |
| Include the possible extra machine press and extension sets by week 7 | Push P4+C4+I3+I4+I3 | 59m 15s |
| Include the moved lateral raises and the extra cable curl | Pull C3+C3+I3+I4+I4+I3+I3 | 57m 40s |
| Include the fifth leg press set and the moved extensions | Legs P3+C5+I3+I3+I3+I2 | 59m 05s |

This passes the arithmetic only. It needs permission for triceps on Legs, room for seven exercises on Pull, recovery between shoulder exposures, enough setup time and validated per-visit set limits. Five sets of leg press may breach a chosen cap. If permission is off, keep it off and try another placement. A serial estimate with 45 seconds to spare deserves a practical timing check. If all legal distributions fail, decline this version. Neither a forced superset nor deleting a growth priority is an acceptable repair.

### Transition contract and failure cases

1. Store separate choices for split, days, target lift and variant, heavy versus practice frequency, loading style, direct role per region, ceiling on accessories, rest, methods and goal date per block. Inherit unchanged choices visibly. Distinguish a lock for one block from a cycle-wide lock. A stable-week preference prohibits alternating weeks. A separate split lock across blocks prohibits a phase change of layout.
2. Compare **actual final productive week → first proposed week** for every transition. If the last week was a deload, display that as well. When only first-week snapshots are available, label them as such. Do not infer the missing progression, completed work, readiness or percentage reduction at the boundary.
3. Map by lift, variant, equipment and training purpose, never by day letter. If Upper becomes Push, retain compatible bench history and move the relevant notes. Keep incline and flat exposures distinct. A newly introduced lift starts with calibration. Refuse ambiguous transfers and preserve completed history.
4. Preview the before/after calendar, exact workload changes, exercise removals, new roles, any suspended priorities and the week they resume. If the new block cannot fit, retain the accepted block and offer an independently checked alternative. Never treat a failed peak as permission to replace the earlier blocks.
5. Validate a locked ULPPL cycle, approved ULPPL → PPLUL → full-body proposal, a refused split change, no primary lift, percentage-based lift, missing station, renamed day, missed final week and return to growth. Check that a time limit still applies to every block. A peak with shorter days need not use every available minute. Renewal must restore the last sustainable growth reference with a recovery check instead of carrying forward taper volume.

**Implementation boundary.** Inspect [Builder normalization](../rewrite-engine/browser-builder-choices.mjs) and [automatic intent](../rewrite-engine/automatic-intent.mjs). The current special peak conversion checks eligible splits, session budgeting, at least four days, a primary anchor and no percentage anchors. It caps visits at three on anchored days and two on other days. Its speed-primer logic may offer the same movement on multiple free days. Verify actual emitted exposures. These mechanisms alone do not prove the requested calendar, approval flow or independent Kotlin behavior.

## 1D. Reference weeks for all registered families

**Design and test inputs · 2026-12-26.** The 51 examples below cover the 47 automatic family/frequency combinations and four Custom frequencies at revision 897cf5c0. Use them to test selection, rejection and repair. They intentionally include underdosed, asymmetric and time-limited cases. Never seed a user's plan from this table without the checks in §§1A–1C. No personal histories are required.

### Read a week

Choose the family and frequency below. Look up each session in order in the exercise table. Each exercise takes the corresponding set count, rest and rep rule. Place rest days around the most demanding overlaps before accepting a calendar. Repeated codes mean separate visits. Preserve exercise identity for comparison, with a lighter second exposure where indicated. Codes identify sessions here only.

| Row | Ordinary starting reps | Starting reserve | Rest between sets | Progression |
|---|---|---|---|---|
| P primary | 3–6 | 2–3 | 240 s | Increase by a stock step when all sets reach the top cleanly |
| S secondary | 5–8 | 3 | 180 s | Progress technique and reps independently of the heavy slot |
| C compound | 6–12 | 2–3 | 150 s | Add a rep before load, retain a practical range for the exercise |
| I isolation | 10–20 | 1–3 | 90 s | Keep execution consistent, increase load when the range is earned |

For named waves the selected protocol owns loading, reps, reserve and failure handling. Use the corresponding P/S clock unless the reviewed recipe explicitly changes it. “Extension” alone means elbow extension. Leg and trunk extensions are named separately. Assume familiar bilateral equipment, no supersets, and §1B setup. Recalculate for real variants and any additional warm-up, time or recovery needs.

**Time interpretation.** The cap is the first five-minute setting accommodating this exact opening roster under the default serial clock. Every smaller cap fails that roster. The cap can increase after supplying missing direct work, applying constraints or advancing the block. It is neither a recommended duration nor a universal minimum for a family. Do not promote a time-only pass to an eligible plan. For instance, TX1 reaches 64m 45s with a pulldown even though the lifts alone clear 60 minutes. Leave out the pulldown only if coverage permits.

### Opening-week schedules

| Family | Days | Sessions in order | Sets | Longest session codes | Cap in minutes |
|---|---:|---|---:|---|---:|
| full_body | 2 | F1 → F2 | 20 | F1, F2 | 35 |
| full_body | 3 | F1 → F2 → F3 | 30 | F1, F2, F3 | 35 |
| full_body | 4 | F1 → F2 → F3 → F4 | 38 | F1, F2, F3 | 35 |
| full_body | 5 | F1 → F2 → F3 → F4 → F5 | 46 | F1, F2, F3 | 35 |
| full_body | 6 | F1 → F2 → F3 → F4 → F5 → F6 | 54 | F1, F2, F3 | 35 |
| full_body_patterns | 2 | F1 → F2 | 20 | F1, F2 | 35 |
| full_body_patterns | 3 | F1 → F2 → F3 | 30 | F1, F2, F3 | 35 |
| full_body_patterns | 4 | F1 → F2 → F3 → F4 | 38 | F1, F2, F3 | 35 |
| full_body_patterns | 5 | F1 → F2 → F3 → F4 → F5 | 46 | F1, F2, F3 | 35 |
| full_body_patterns | 6 | F1 → F2 → F3 → F4 → F5 → F6 | 54 | F1, F2, F3 | 35 |
| upper_lower | 2 | U → L | 27 | U | 50 |
| upper_lower | 3 | U → L → V | 42 | U, V | 50 |
| upper_lower | 4 | U → L → V → M | 54 | U, V | 50 |
| upper_lower | 5 | U → L → V → M → U | 69 | U, V | 50 |
| upper_lower | 6 | U → L → V → M → U → L | 81 | U, V | 50 |
| upper_lower_alt | 3 | U → L → V | 42 | U, V | 50 |
| phul | 4 | PU → PL → V → M | 49 | PU | 55 |
| phat | 5 | PU → PL → K → C → H | 59 | PU | 55 |
| five_three_one | 4 | W1 → W2 → W3 → W4 | 36 | W1, W2, W3, W4 | 40 |
| texas | 3 | TX1 → TX2 → TX3 | 22 | TX1 | 65 |
| five31_beginner | 3 | B1 → B2 → B3 | 30 | B1, B2 | 55 |
| rippler | 4 | R1 → R2 → R3 → R4 | 40 | R1, R2, R3, R4 | 55 |
| jt | 4 | J1 → J2 → J3 → J4 | 44 | J1, J2, J3, J4 | 60 |
| gzclp | 4 | G1 → G2 → G3 → G4 | 40 | G1, G2, G3, G4 | 55 |
| strength_fb | 3 | S1 → S2 → S3 | 24 | S1, S2, S3 | 45 |
| academy_prep | 3 | S1 → S2 → S3 | 24 | S1, S2, S3 | 45 |
| academy_prep | 4 | S1 → S2 → S3 → F3 | 34 | S1, S2, S3 | 45 |
| sbd_power | 3 | SB1 → SB2 → SB3 | 28 | SB2 | 45 |
| sbd_power | 4 | SB1 → SB2 → SB3 → SB4 | 37 | SB2 | 45 |
| ppl | 3 | A → B → C | 42 | A, B, C | 45 |
| ppl | 4 | A → B → C → D | 54 | A, B, C | 45 |
| ppl | 5 | A → B → C → D → E | 66 | A, B, C | 45 |
| ppl | 6 | A → B → C → D → E → G | 78 | A, B, C | 45 |
| ulppl | 5 | U → L → A → B → C | 69 | U | 50 |
| pplul | 5 | A → B → C → U → L | 69 | U | 50 |
| arnold | 6 | X → Y → C → Z → Y → G | 78 | X | 45 |
| hybrid | 5 | PU → PL → D → E → G | 58 | PU | 55 |
| bro | 5 | H → K → O → C → R | 60 | C | 45 |
| bro | 6 | H → K → O → C → R → G | 72 | C | 45 |
| glute_focus | 3 | J → U → N | 37 | U | 50 |
| glute_focus | 4 | J → U → N → V | 52 | U, V | 50 |
| glute_focus | 5 | J → U → N → V → Q | 60 | U, V | 50 |
| torso_limbs | 4 | T → W → T → W | 60 | T | 45 |
| torso_limbs | 5 | T → W → T → W → T | 74 | T | 45 |
| ppla | 4 | A → B → C → Y | 56 | A, B, C | 45 |
| ppla | 5 | A → B → C → U → Y | 71 | U | 50 |
| ula | 5 | U → L → V → M → R | 66 | U, V | 50 |
| custom | 3 | U → L → F3 | 37 | U | 50 |
| custom | 4 | U → L → F3 → A | 51 | U | 50 |
| custom | 5 | U → L → F3 → A → B | 65 | U | 50 |
| custom | 6 | U → L → F3 → A → B → G | 77 | U | 50 |

### Exercise table

| Code | Exercise sequence | Rows in order | Sets | Time |
|---|---|---|---:|---:|
| F1 | Squat, bench, pulldown, leg curl, lateral raise | C2+C2+C2+I2+I2 | 10 | 33m 5s |
| F2 | Romanian deadlift, pulldown, incline press, calf raise, curl | C2+C2+C2+I2+I2 | 10 | 33m 5s |
| F3 | Leg press, supported row, machine press, reverse fly, extension | C2+C2+C2+I2+I2 | 10 | 33m 5s |
| F4 | Romanian deadlift, overhead press, supported row, leg extension | C2+C2+C2+I2 | 8 | 29m 40s |
| F5 | Squat, pulldown, incline press, calf raise | C2+C2+C2+I2 | 8 | 29m 40s |
| F6 | Leg press, bench, cable row, leg curl | C2+C2+C2+I2 | 8 | 29m 40s |
| U | Bench, supported row, pulldown, lateral raise, curl, extension | C3+C3+C3+I2+I2+I2 | 15 | 45m 45s |
| V | Incline press, pulldown, cable row, reverse fly, curl, pressdown | C3+C3+C3+I2+I2+I2 | 15 | 45m 45s |
| L | Squat, hip thrust, leg curl, calf raise | C3+C3+I3+I3 | 12 | 37m 0s |
| M | Romanian deadlift, leg press, leg extension, calf raise | C3+C3+I3+I3 | 12 | 37m 0s |
| PU | Bench, barbell row, pulldown, curl, pressdown | P3+S3+C2+I2+I2 | 12 | 51m 15s |
| PL | Squat, Romanian deadlift, leg curl, calf raise | P3+S3+I2+I2 | 10 | 44m 50s |
| A | Bench, machine shoulder press, lateral raise, extension, fly | C3+C3+I3+I3+I2 | 14 | 40m 25s |
| B | Pulldown, supported row, reverse fly, curl, shrug | C3+C3+I3+I3+I2 | 14 | 40m 25s |
| C | Leg press, Romanian deadlift, leg curl, calf raise, leg extension | C3+C3+I3+I3+I2 | 14 | 40m 25s |
| D | Incline press, machine press, lateral raise, pressdown | C3+C3+I3+I3 | 12 | 37m 0s |
| E | Cable row, neutral pulldown, reverse fly, preacher curl | C3+C3+I3+I3 | 12 | 37m 0s |
| G | Squat, hip thrust, leg curl, calf raise | C3+C3+I3+I3 | 12 | 37m 0s |
| X | Bench, supported row, incline press, pulldown | C3+C3+C3+C3 | 12 | 45m 0s |
| Y | Machine shoulder press, lateral raise, reverse fly, curl, extension | C2+I3+I3+I3+I3 | 14 | 35m 25s |
| Z | Pulldown, incline press, cable row, fly | C3+C3+C3+I3 | 12 | 41m 0s |
| H | Bench, incline press, fly, pressdown | C3+C3+I2+I3 | 11 | 34m 55s |
| K | Pulldown, supported row, reverse fly, curl | C3+C3+I3+I3 | 12 | 37m 0s |
| O | Overhead press, lateral raise, reverse fly, shrug | C3+I3+I3+I2 | 11 | 30m 55s |
| R | Curl, extension, hammer curl, pressdown | I3+I3+I3+I3 | 12 | 29m 0s |
| J | Hip thrust, squat, leg curl, hip abduction | C3+C3+I3+I2 | 11 | 34m 55s |
| N | Romanian deadlift, leg press, hip abduction, calf raise | C3+C3+I3+I2 | 11 | 34m 55s |
| Q | Machine crunch, trunk extension, calf raise | I3+I2+I3 | 8 | 21m 25s |
| T | Bench, supported row, pulldown, lateral raise, reverse fly | C3+C3+C3+I3+I2 | 14 | 44m 25s |
| W | Leg press, Romanian deadlift, leg curl, curl, extension, calf raise | C3+C3+I2+I3+I3+I2 | 16 | 43m 50s |
| S1 | Squat, bench, supported row | P3+S3+C2 | 8 | 44m 25s |
| S2 | Deadlift, overhead press, pulldown | P3+S3+C2 | 8 | 44m 25s |
| S3 | Bench, squat, cable row | P3+S3+C2 | 8 | 44m 25s |
| SB1 | Squat, leg curl, supported row | P4+I3+C2 | 9 | 40m 0s |
| SB2 | Bench, pulldown, extension | P4+C3+I3 | 10 | 43m 5s |
| SB3 | Deadlift, leg press, curl | P4+C2+I3 | 9 | 40m 0s |
| SB4 | Bench, cable row, lateral raise | S3+C3+I3 | 9 | 36m 30s |
| TX1 | Squat, bench, pulldown | P5+P5+C2 | 12 | 64m 45s |
| TX2 | Squat, bench, supported row | P2+P2+C2 | 6 | 37m 15s |
| TX3 | Squat, bench, leg curl | P1+P1+I2 | 4 | 25m 5s |
| W1 | Overhead press, pulldown, lateral raise | P3+C3+I3 | 9 | 38m 30s |
| W2 | Deadlift, leg press, leg curl | P3+C3+I3 | 9 | 38m 30s |
| W3 | Bench, supported row, extension | P3+C3+I3 | 9 | 38m 30s |
| W4 | Squat, hip thrust, calf raise | P3+C3+I3 | 9 | 38m 30s |
| B1 | Squat, bench, pulldown | P3+S5+C2 | 10 | 51m 35s |
| B2 | Bench, deadlift, supported row | P3+S5+C2 | 10 | 51m 35s |
| B3 | Deadlift, squat, leg curl | P3+S5+I2 | 10 | 48m 35s |
| R1 | Squat, Romanian deadlift, pulldown | P5+S3+C2 | 10 | 53m 35s |
| R2 | Bench, overhead press, cable row | P5+S3+C2 | 10 | 53m 35s |
| R3 | Deadlift, squat, pulldown | P5+S3+C2 | 10 | 53m 35s |
| R4 | Overhead press, bench, supported row | P5+S3+C2 | 10 | 53m 35s |
| J1 | Squat, Romanian deadlift, pulldown | P6+S3+C2 | 11 | 58m 10s |
| J2 | Bench, overhead press, cable row | P6+S3+C2 | 11 | 58m 10s |
| J3 | Deadlift, squat, pulldown | P6+S3+C2 | 11 | 58m 10s |
| J4 | Overhead press, bench, supported row | P6+S3+C2 | 11 | 58m 10s |
| G1 | Squat, Romanian deadlift, pulldown | P5+S3+C2 | 10 | 53m 35s |
| G2 | Bench, overhead press, cable row | P5+S3+C2 | 10 | 53m 35s |
| G3 | Deadlift, squat, pulldown | P5+S3+C2 | 10 | 53m 35s |
| G4 | Overhead press, bench, supported row | P5+S3+C2 | 10 | 53m 35s |

### Programming decisions by family

Use the following with the hard calendar rules in §1B. The durations below are starting options for review. Experience determines the appropriate version and first dose. No automatic escalation follows from a label.

**Foundation and repeatable practice**

- **Full Body.** For a novice trial of four weeks, repeat F1–F3 with simple movements and 3 RIR. Two days require a separate check for horizontal pulling, knee work and arms. F1/F2 both use pulldowns, so exchange the second for a supported row if permitted. For four to six days rotate the lead pattern, spread the weekly budget and review consecutive hinges. Do not simply multiply the three-day dose.
- **Full Body Patterns.** Preserve each leading pair in the registered rotation. F2 requires a hinge and vertical pull. The ordinary full-body row exchange above would break it. Add or relocate a row elsewhere, or offer ordinary full body. Progress repeat exposures to the same movement, not the previous day's unrelated lift.
- **Upper/Lower.** Use four to six weeks with U/L before V/M. A stronger athlete may use §1C anchors instead. Two days give one visit per region. On five or six days review repeated U and L for fatigue and cap the extra visit at the remaining weekly allocation.
- **Alternating Upper/Lower.** Follow U/L/V with L/U/M (39 sets, longest U at 45m 45s). Repeat complete pairs of weeks. Show each week separately. Week two has one upper visit and cannot hide a weekly direct deficit in a two-week average. Offer fixed Upper/Lower or Full Body if alternation is unwelcome.
- **Custom.** The example is one authored sequence per count. Preserve exact day intents, manual sets and protected movements. Check every edit for overlap with the previous and next day. If several intents compete, explain which lock would have to change. Keep the last approved version intact.

**Growth and specialization**

- **PPL.** Start with four to six weeks. A/B/C concentrates each region into one session. The four-day version adds only Push, the five-day version also adds Pull. If legs are a priority, compare ULPPL or a second legs visit. On six days use D/E/G as complementary exposures with effort held further from failure when recovery is limiting.
- **ULPPL.** Use U and L for repeatable practice and A/B/C for extra targeted work. Price the crowded U first. Add direct work on compatible specialist days before adding a third press to Upper. Use the §1C advanced allocation when its higher floors apply.
- **PPLUL.** Use A/B/C for fresh priority work. Keep the later U/L exposures technically comparable. Inspect lower-body carryover from C into L and pressing from U into the next A. Move a rest day or reduce optional overlap before adding load.
- **Arnold.** For experienced six-day trainees, X and Z alternate the first movement. Y follows chest/back twice. Check elbow and shoulder recovery, especially when presses limit the next day's triceps work. Price X serially when pairing is disabled. Choose fewer days if six reliable visits are unavailable.
- **Bro split.** Use H/K/O/C/R for concentrated regional work. Six days adds G, not a second arm day. Audit single-day crowding and coverage after a missed session. If the chest floor cannot fit H without degrading later sets, offer a distributed split.
- **Glute focus.** Preserve J and N as complementary extension and hinge sessions. Count only catalog-confirmed primary work. A fifth day Q adds trunk work and cannot repair missing glute sets. If the first three days cannot retain upper priorities, compare the four-day version.
- **Torso/Limbs.** Protect upper pulling in T and knee, hip and arm work in W. Alternate the first priority within compatible slots when repeating T or W. A fifth T increases torso opportunities only. If arm work is crowded out by lower work, compare ULA.
- **PPLA.** Keep Y distinct from A. In the five-day variant check U immediately before Y. Reduce overlapping shoulder assistance or separate the visits. Preserve direct triceps and biceps targets independently.
- **ULA.** Budget R after counting direct sets on U and V. In this example each arm receives four direct sets before R. Six more curl sets count toward biceps only to the extent the catalog confirms primary credit. Swap a nonqualifying variation if necessary. Protect the previous lower session from added grip fatigue.

**Mixed goals**

- **PHUL.** For an intermediate four-to-six-week mixed block, use PU and PL for power practice, V and M for moderate-rep growth. Put recovery between pairs. Advance the strength pair by load or reps, the growth pair by double progression. A one-barbell cap conflicts with the default power pair. Test an allowed secondary alternative before changing methods.
- **PHAT.** Retain PU/PL and separate K/C/H growth visits. Protect the later back and chest emphasis. Review total rowing and pressing fatigue across the boundary. A fifth short day cannot compensate for an overlong power day.
- **Hybrid.** Use the power pair followed by D/E/G when stronger anchors and separate push, pull and leg visits are desired. Advance only the declared main lifts on the strength path. A plain ULPPL schedule without those lifts cannot stand in for this request.

**Strength practice and fixed loading**

- **Strength Full Body.** Begin with a four-week trial of S1/S2/S3 for a lifter ready for repeated barbell practice. Separate heavy hinge and squat work. Use S slots to practice without chasing another heavy result. After repeated misses check fatigue and the lift-specific load step before increasing volume.
- **Academy Prep.** Start with the same three practice days. F3 is optional only at selection of the four-day version. Keep its effort conservative and check subsequent squat quality. If the trainee cannot recover, propose the three-day variant before trimming required anchors.
- **SBD Power.** Reserve SB1/SB2/SB3 for the requested competition movements. SB4 is a secondary bench exposure. Use a strength block of at least two weeks, calibrate each main lift independently and use a separate approved test plan when required. A press substitution cannot satisfy an exact bench request.
- **5/3/1.** Each W session recurs across all four weeks. Run the selected training-max wave of fives, threes, then 5/3/1 and the registered lighter fourth week. Optional rep-outs retain prescribed reserve. Do not raise a training max after each good set. Review completed exposures at the wave boundary.
- **5/3/1 Beginner.** B1–B3 rotate the two lifts. The registered primary work uses fives and the second lift takes five sets of five at its own first-set percentage. Keep the lighter fourth week. Verify two barbell slots, stock and a separate reviewed basis for each lift. If three long sessions are unsuitable, compare simpler foundation training.
- **Texas Method.** For a lifter able to recover between sessions, TX1 uses five sets of five per main lift, TX2 two lighter sets of five and TX3 one intensity set of five each. Evaluate the intensity result alongside volume-day completion. A failed intensity set after poor recovery does not justify another automatic load increase.
- **Rippler.** R1–R4 recur for three weeks. Primary work uses five sets with central heavier fives, doubles and singles respectively. Secondary work keeps its separate three-set wave. Review the complete wave before renewal. Never substitute the primary max as the secondary basis.
- **J&T.** J1–J4 use the registered six-set primary ladder and three secondary sets over three or four weeks. Respect the separately authored secondary basis and optional rep-out rules. Keep the same basis until a reviewed decision changes it. Do not invent a weekly percentage increase.
- **GZCLP.** G1–G4 show primary stage one. Track each lift and tier independently. Primary stages are 5 × 3, 6 × 2 and 10 × 1. Secondary stages are 3 × 10, 3 × 8 and 3 × 6. Apply the registered failure and reset decision only to the affected slot. With the C2 assistance retained, the three example clocks are 53m 35s, 58m 10s and 76m 30s. A 75-minute cap fails the last by 90 seconds. Recheck before advancing. A missing log is not a failed attempt.

For all percentage prescriptions use the [registered loading tables](../rewrite-engine/percentage-prescription.mjs) and reviewed basis for the selected variant. Block names alone never authorize a change in loading.

### Acceptance cases for the reference weeks

- **Reject false balance.** A/B/C gives three direct curl sets and three elbow-extension sets. For intermediate growth with a floor of four each, the deficits are one per muscle. Adding one set to each respective exercise adds 125 seconds to A and B separately. Both become 42m 30s and still fit 45 minutes. Do not declare the week complete until all other checks pass.
- **Reject false specialization.** U/L/A/B/C provides five direct sets per arm before any extra work. At an advanced arm priority floor of ten, the gap is five per muscle. Adding all ten sets to U alone would add 1,250 seconds even before checking per-exercise limits. Price a distributed plan and show deficits if no placement works. Compare with §1C.
- **Check progression, not just entry.** TX1 cannot fit 60 minutes as written. GZCLP stage three cannot fit 75 as written. Increasing available minutes cannot cure the wrong frequency, an excluded anchor or missing equipment.
- **Preserve user control.** A user may deliberately retain a small custom week. Save the exception and the original comparison. Do not silently convert the plan into an automatically endorsed growth program.

Coverage at this revision means day-intent matching and arithmetic on these rows. Actual catalog identity, phase validation, constraints, direct-dose outcomes, recovery, construction, persistence and web/Kotlin parity require separate execution.

## 1E. Advanced specialization without neglecting the rest of the body

**Planning requirement · 2026-12-26.** Evaluate what the athlete can train productively together. Do not cap the number of selected priorities by an arbitrary count. Equally, five selected muscles do not imply five simultaneous maximum-volume prescriptions. Make the tradeoffs visible before approval. This section supplements the direct floors in §1A and the schedule rules in §1B.

### Reserve the rest of the program first

1. **Build a matched comparison week.** Keep the goal, experience, equipment, schedule, anchors, locks, seed, recovery state and block phase fixed. Remove the proposed priority increases only. Record direct work by muscle, practice exposures, functions, effort and time. Compare separately with the last sustainable comparable week. If no such week exists, use the §1A starting policy and mark history unknown.
2. **Assign a role to every region.** Keep all ordinary growth regions on growth unless the athlete has selected a different role. Preserve existing maintenance commitments, regional preferences, exact exposures, reviewed personal minimums and exclusions. Grouped back never replaces either pulling region. Optional regions with no dedicated target still receive a visible status. Do not introduce a neck prescription or turn every stabilizer into an isolation quota.
3. **Protect coverage before allocating extras.** For each selected muscle keep its ordinary floor and apply the higher agreed priority floor. An exact set request is binding. A preferred target is advisory above the floor. Keep the distinction in the draft and output. A user-selected lower dose remains available with its own comparison. If a maximum is below a required minimum, report both numbers before constructing a week.
4. **Test the entire set of commitments together.** Preserve distinct exercise functions, direct days, exercise quality, recoverable spacing and minimum rest as well as counts. A week can meet six hamstring sets and still lose required knee flexion. One overloaded session cannot replace required distributed practice. Count compound primary movers once per eligible region and charge their physical set and elapsed time once. Recalculate secondary effort and fatigue separately.
5. **Detect deterioration above the floor.** For every non-priority region, report the change from the matched week and the sustainable reference. A decline from ten to eight direct quad sets meets an eight-set floor but is still a reduction. Prefer an equally feasible plan that keeps ten. Require review before reducing previously accepted work. Never reduce a protected region to maintenance just to improve a focus score. Carry reductions forward against the original approved reference to catch repeated one-set cuts.
6. **Protect the next block.** Each temporary concession needs an affected region, amount, reason, end date and restoration target. Re-evaluate the restoration before accepting the change. An interruption, deload or peak cannot silently establish a lower growth baseline.

### Allocate the remaining time

Use this ordering for whole-week candidates. A better result lower in the list cannot compensate for an earlier failure.

| Order | Decision | Failure handling |
|---|---|---|
| 1 | Respect exercise eligibility, manual prescriptions, locked day roles, session caps and recovery limits. | Explain the conflict without changing the draft. |
| 2 | Meet every required direct minimum, practice exposure, distinct function and exact request simultaneously. | Preserve the vector of deficits by muscle and day. Do not average the gaps away. |
| 3 | Preserve previously productive work and minimize new shortfalls against ordinary targets. | Expose lost sets, exposure days and meaningful substitutions. |
| 4 | Advance priority targets in declared rank order. Within a tied group first improve the least satisfied share of the requested increase. | Avoid spending all available time on the first listed muscle. Explicitly identify blocked targets. |
| 5 | Prefer sustainable spacing, less overlap, stable exercises and more usable time margin. | Keep spare minutes when extra work has no purpose. |

For a tied priority with a preferred target above its floor, use the fraction of the gap already filled, bounded to [0,1]. Recompute after every change. For example, 12 of a requested 14 chest sets from a floor of 11 fills one third of its gap. Eleven of 12 biceps sets from a floor of 10 fills one half. With equal rank and capacity, test chest next. Skip zero-width gaps. Do not compare absolute set counts across different muscles. Resolve exact ties consistently by recovery, added seconds, then stable ID. Display the actual sets to the athlete.

Search for a complete solution before reporting a compromise. Try redistributing existing work, different compatible exercises, approved day placements and useful multi-joint work. Preserve a movement's function and direct credit. Recompute rest, setup, unilateral work, barbell count and fatigue after each move. A new station can cost more than an extra set. A smaller optional increase is preferable to taking protected work away. Search exhaustion is unverified. A proven conflict applies only to the choices actually ruled out.

### Five concurrent priorities under a hard cap

Synthetic advanced growth week with chest, biceps, triceps, traps and forearms selected. Fixed ULPPL, five visits, no pairing or bodyweight, at most one barbell exercise per visit, bilateral variants and the §1B clock. Core is explicitly included. The following allocation retains ordinary growth floors and includes 84 physical working sets. Each number corresponds to the exercise in the same position. Use §1C growth reps and effort. The four barbell movements use the anchor clock, all other rows use the catalog compound or isolation clock.

| Day | Catalog exercise IDs in order | Sets | Estimated duration | Margin at 60 min |
|---|---|---|---:|---:|
| Upper | inc-bb-bench, neutral_pulldown, chest_supported_row, db_lateral_raise, db_curl, overhead_cable_triceps | 4, 3, 3, 2, 3, 2 | 59m 25s | 35s |
| Lower | back_squat, db-hip-thrust, seated_leg_curl, standing_calf, cable_crunch, wrist-curl | 4, 3, 3, 3, 2, 4 | 59m 35s | 25s |
| Push | barbell_bench, machine_press, db_lateral_raise, overhead_cable_triceps, cable_triceps | 4, 3, 2, 4, 4 | 56m 10s | 230s |
| Pull | neutral_pulldown, chest_supported_row, preacher_curl, cable_curl, rear_delt_fly, db-shrug | 3, 3, 4, 3, 4, 4 | 54m 15s | 345s |
| Legs | conventional_deadlift, leg_press, standing_calf | 3, 4, 3 | 41m 35s | 1,105s |

| Role | Direct working sets reconstructed from the catalog |
|---|---|
| Priorities | Chest 11, biceps 10, triceps 10, traps 4, forearms 4 |
| Other upper body growth | Lats 6, upper back 6, side delts 4, rear delts 4 |
| Lower body growth | Quads 8, hamstrings 6, glutes 6, calves 6 |
| Selected trunk work | Core 2 |

The deadlift contributes three primary sets to both hamstrings and glutes. The regional back counts derive from the vertical and horizontal pulls. Check for grip fatigue between Pull and Legs, direct elbow work after pressing and pulling, and whether the two curl slots serve distinct purposes. The last 25 seconds on Lower do not guarantee a practical fit. If the athlete routinely needs longer transitions, use the measured allowance and recheck. These are floor-level examples. A higher sustainable baseline still requires comparison.

### What actually fits when requests rise

Freeze the listed exercise identities and day placements. Vary the three curl slots and three extension slots independently over two to four integer sets per exercise. Each muscle must total its requested count exactly. For 12 chest sets raise machine press from three to four. For five trap or forearm sets raise the corresponding isolation row to five, only where allowed. Keep all other sets fixed. These are alternative requests, not an automatic progression.

| Chest / biceps / triceps / traps / forearms | Allocations tried | ≤55 min | 60 min | 65 min | 70 min | 75 min | Shortest achievable longest day |
|---|---:|---:|---:|---:|---:|---:|---:|
| 11 / 10 / 10 / 4 / 4 | 36 | 0 | 5 | 27 | 36 | 36 | 59m 35s |
| 12 / 11 / 11 / 4 / 4 | 9 | 0 | 0 | 5 | 9 | 9 | 61m 30s |
| 12 / 12 / 12 / 5 / 5 | 1 | 0 | 0 | 0 | 1 | 1 | 65m 40s |

**Total-time failure.** The first roster costs 16,260 seconds, or 271 minutes per week. Five 50-minute visits are short by 21 minutes even with perfect distribution of these fixed costs. Five 55-minute visits have enough aggregate minutes, but the locked Lower day alone exceeds 55 minutes by 4m 35s. These are different reasons for rejection.

**Placement failure with a viable change.** At the middle request, use 3/4/4 for curls and 3/4/4 for extensions. Upper needs 61m 30s. If the athlete allows side delts on Legs, moving the two-set lateral raise there saves 205 seconds on Upper and adds 205 to Legs. The new times are 58m 05s, 59m 35s, 59m 15s, 56m 20s and 45m 00s. All direct counts survive. Recheck day eligibility, shoulder spacing and recovery across the week boundary. If the move is disallowed, do not apply it. The next uniform cap to test with the original placements is 65 minutes.

**Competing mandatory requests.** For the highest row, even 65 minutes misses Upper by 40 seconds. If all requests and placements are locked, report that this version cannot fit. If extra sets were preferences, show the smaller feasible allocations and every remaining deficit. Never quietly replace the request with the first row.

### When specialization must rotate

If the original request remains infeasible, present the smallest verified change for each realistic option. State which constraint changes and what stays protected. Offer a different placement, a longer binding visit, a different supported split or a reduced optional target. A different training day count requires availability. Extra time on Legs alone cannot fix a locked Upper.

For equally important goals, offer an explicit two-block rotation only after pricing both blocks. For example, emphasize chest and arms first and traps and forearms second. In the second block retain chest and arms at their approved ordinary growth doses, with maintenance only by explicit choice. Keep prior lift practice and all unrelated floors. Show the exact decrease from block one and the restoration plan. If concurrent minimums are mandatory, rotation does not satisfy them. Decline the original combination rather than labeling the rotation equivalent.

### Independent acceptance

- Recompute from executable rows with [catalog primary roles](../modules/next-engine/exercise-db.js), [regional credit](../rewrite-engine/catalog-contract.mjs), [weekDose](../rewrite-engine/program-audit.mjs) and actual elapsed times. The current limited-week fractional fair-share comparison and spare-time focus warning are supplemental. Never scale down a protected direct floor because time is short.
- Remove one set from each non-priority region in separate trials. Flag every resulting shortfall even on full days. Replace a vertical pull with a row, delete knee flexion, inflate secondary arm credit and reclassify an unapproved growth region as maintenance. Each must be detected independently.
- Permute equal ranks and exercise input order. Verify deterministic results. Add a sixth priority. Require either a feasible redistribution with existing protections intact or an explicit conflict. Check exact, preferred and explicitly lowered requests separately.
- Test 50, 55, 60, 65, 70 and 75 minutes, extra setup on Lower, one-sided substitutions, no pairing, a four-set accessory maximum and the approved versus prohibited lateral-raise move. Recheck every planned week, including late additions and return from taper.
- Record the same decision, direct gaps, timing, authorization and restoration behavior across creation, edits, Optimize, Refresh, Restart and renewal. Compare shared web and independent Kotlin results. This section supplies reproducible expected outcomes. It does not certify runtime enforcement.

## 1F. Adaptive volume, progression and session time

**Proposed shared behavior · 2026-12-26.** Make one auditable decision per exercise exposure and one per muscle at weekly review. A stronger bench can earn more weight while chest volume stays flat. A fatigued triceps slot can lose a set in the same week. Additional time is never evidence that additional sets will help.

### Three distinct time choices

At engine revision 69237e6 and web main d219f8e the web Builder presents five ranges and a custom cap. [Builder request](../rewrite-engine/builder-request.mjs) passes a numeric length to [normalization](../rewrite-engine/browser-builder-choices.mjs). Days receive a finite maximum. [Automatic intent](../rewrite-engine/automatic-intent.mjs) infers a preferred range floor from that maximum. This loses the distinction between a 90-minute hard cap and a 60–90 choice. True uncapped construction requires implementation.

| Athlete choice | Stored intent | Construction and review |
|---|---|---|
| Time range | range, preferred minimum and hard maximum | Preserve 20–40, 40–60, 60–90, 90–120 and the current 120+ option with its 150-minute maximum disclosed. Prefer a good distribution in the range. A productive shorter session passes. |
| Exact cap | cap, maximum only | 20–240 minutes in five-minute steps. No lower target. A 75-minute maximum allows a 48-minute session. |
| No time limit | work_first, neither bound | Complete the recoverable work justified by goals, evidence and chosen method. Show estimated duration before approval. No time-based refusal, filler or forced pairing. |

Use “No time limit” with the explanation “Plan the work I need and show me how long it should take.” Keep equal access to all three choices in creation, edit, review, Coach renewal and each supported day or block override. Resolve explicit day choice before block choice before plan default. Show inherited restrictions. A separate hard availability constraint remains binding until the athlete changes it. A shortened visit today does not change future intent.

- Persist the mode with the draft, executable recipe, review fingerprint, backup and restore. A saved explicit range or exact flag wins. For a legacy numeric limit without reliable provenance preserve its ceiling and existing plan, label it as an existing limit and offer a choice on edit. Never infer unlimited from missing or corrupt data.
- For a range, enforce the high endpoint in seconds on every day. Prefer the lower endpoint only among otherwise equivalent useful plans. Do not turn recovery days into normal sessions to reach it. Do not reinterpret the midpoint as a cap.
- For work_first, remove time-derived visit budgets, range floors, compact-session fallbacks, underfill bonuses, cap-based split ranking and overrun penalties. Do not pass zero, infinity, 240 minutes or a large sentinel into finite arithmetic. Keep the duration estimator, normal rests, exercise and dose limits, fatigue checks, exact lift requirements, stock, protected roles and exclusions. Bound the search by eligible exercises, reviewed set ceilings and deterministic search budgets. Resource exhaustion returns unverified. An unsupported client must preserve the mode and refuse lossy regeneration.
- Minimize unnecessary setup and redundancy after satisfying the work. Never assume the athlete wants maximum volume, automatically lengthen rest, add techniques or override no-pairing. Show the longest day, week total and which work drives duration. A reviewed estimate can exceed 240 minutes without a time error. Review excessive fatigue and quality independently.

### What counts as evidence

Read the current authoritative performed-set records and [rolling plan history](../rewrite-engine/continuous-history.mjs), including archived blocks and the latest valid corrections. [Coach block totals](../rewrite-engine/coach-view.mjs) are context only. Reconcile the final performed set against the prescription at issuance. Keep planned, issued, performed, missed, intentionally shortened and unknown distinct.

| Evidence | Required treatment |
|---|---|
| Load and reps | Normalize units and per-side conventions. Match lift, variant, machine or station, assistance, range, method, set role and comparable effort. Compare the same number of work sets. Extra sets do not establish rep improvement. |
| Effort and quality | Use reported RIR separately from prescribed or estimated RIR. Missing RIR stays unknown. At equal load, more reps at substantially lower reserve may reflect effort alone. Check technique, rest, order and assistance before crediting progress. |
| Muscle work | Rebuild actual direct sets from exercise identity and primary regions using §1A. Keep fractional exposure and fatigue separately. Include eligible extra work and permanent or temporary swaps exactly once. Never count warmups, skipped sets or primers as growth work. |
| Recovery | Use available local soreness or readiness reports, how the next comparable exposure went, repeated misses, technique changes and known disruptions. Missing reports are unknown. A single poor night or a generic readiness score cannot dictate every muscle's volume. |
| Context | Separate planned taper, deload, return after interruption, illness, lack of time, equipment changes and logging gaps from ordinary training. Imported work with verified identity and units can inform a baseline. Incomplete imports cannot authorize precise progression. |

For each region, inspect up to three recent comparable, completed ordinary weeks in the current training context. Use the median of sustainable actual direct sets as a starting reference, retaining the underlying weeks and any deviations from the approved plan. A week is sustainable only when the work was tolerated and subsequent observations support it. A just-completed high week remains provisional. Keep unsuccessful weeks in the fatigue and adherence review. Excluding them from the baseline must never erase a decline. Look across a block boundary for the last relevant growth weeks, never through a material layoff without recalibration.

For each exercise compare the latest two matched exposures for immediate direction and three for a possible plateau. One reliable exposure can inform calibration. With no comparable history begin at the conservative end of §1A, maintain an approved existing plan and earn progression through observed work. No automatic set escalation on sparse evidence. A new machine can reset the load comparison while retaining verified muscle work. Expire stale evidence after a material change in readiness, equipment or training context and explain what changed.

### Exercise decision at the next exposure

Preserve [the selected progression method](../rewrite-engine/progression-selection.mjs), manual locks and named-method rules first. The following defaults apply to ordinary double progression. Use distinct heavy, secondary and back-off histories. Evaluate in order.

| Observation | Next prescription |
|---|---|
| Pain, loss of control or unsafe execution | Stop the affected movement for review. Do not prescribe a harder set, forced retry or automatic diagnostic conclusion. |
| Session cut short, station unavailable, missed log or conflicting data | Preserve the unresolved target. Record the cause. Do not infer failure or add catch-up volume. |
| One miss, unusually low reserve or disrupted rest | Hold or make the immediate load adjustment needed for clean execution. Restore ordinary conditions and reassess. No automatic weekly volume cut. |
| Repeated comparable misses isolated to one lift, other regional work stable | Review technique, load step, exercise order and equipment. Reduce one available load step or follow the method reset. Keep the region's work steady unless separate fatigue evidence supports a reduction. |
| Clean sets within range at target effort | Add one total rep to a suitable set next time. Preserve load, set count, intended reserve and technique. Stop at the upper bound. |
| Every work set at the top with intended reserve and consistent form | Take the smallest practical available increase and return toward the lower end. If the jump would miss the range, hold and offer a smaller increment or reviewed alternative. |
| Apparently better numbers with worse effort or uncertain comparability | Hold and repeat under comparable conditions. Do not count a change in machine, extra assistance or a rep-out as a new baseline. |

For example, at 25 kg, 3 × 8–12 with 2 RIR, 12/11/10 supports a target of 12/11/11. At 12/12/12 with reserve and a viable 26 kg step, issue 26 kg toward 8–10. At 12/12/12 with unexpected failure on the final rep, repeat without raising weight. If RIR is absent, use the selected method's objective completion rules where defined. Do not manufacture a reserve value.

### Weekly decision per muscle

Use the following as versioned starting policies for testing. They are not individual physiological thresholds. Review every week but separate a decision to hold from a failure to evaluate.

| State | Evidence gate | Action |
|---|---|---|
| Productive | Clean reps, load or comparable execution improving and recovery acceptable | Keep direct sets level. Advance the appropriate exercise only. |
| Under-delivered | Actual sets below plan due to schedule, adherence, substitutions or gym access | Fix the delivery problem first. Retain the planned target visibly. Do not add sets on top of uncompleted work. |
| Below agreed floor | A feasible prescribed correction is needed and the athlete can tolerate it | Restore required work before optional increases. If tolerance is uncertain, propose a staged return or reviewed exception. Distinguish repair from earning extra volume. |
| Possible plateau | Three matched exposures without meaningful progress and no recent set increase | Check effort, rest, load granularity, technique, exercise choice and adherence. A flat strength metric alone does not prove absent hypertrophy. |
| Eligible for a trial increase | Growth role, plateau or explicit planned ramp, two comparable weeks delivered, positive recovery evidence, no repeated misses, room below the reviewed ceiling and no unresolved competing fatigue | Trial one additional weekly direct set on the best eligible exercise. Keep its load and rep target stable. Review the next two comparable exposures before another increase. |
| Local recovery problem | Repeated deterioration across relevant exposures with corroborating local recovery concerns under comparable conditions | Remove one low-value optional set from the implicated region or reverse its recent increase. Prefer a change with little effect on other muscles. Schedule reassessment. |
| Broad recovery problem | Decline across unrelated patterns with corroborating fatigue, independent of obvious schedule or equipment causes | Pause increases and review a lighter week under §1A or the named recovery method. Never automatically reset the entire cycle after one bad workout. |
| Maintenance, peak or deliberate recovery | Phase-specific role governs the week | No growth ramp. Protect required practice, preserve the intended reduction and restore the reviewed role at the agreed boundary. |

A planned ramp is conditional. Reaching week three alone earns nothing. If an increase produces worse performance or unresolved fatigue, undo that increase first and retain the last tolerated reference. After recovery, restore one step at a time. Do not bank missed sets or jump straight back to the highest historical volume. Never lower a protected floor silently. If recovery and a floor conflict, suspend the affected advancement, flag the shortfall and request a reviewed temporary target with an expiry. Safety takes precedence over filling a quota.

### Resolve competing changes together

1. Form one proposal from all regional decisions. Check cumulative changes against the approved baseline. An added compound set can affect multiple regions and a new load can increase secondary fatigue. Recalculate direct sets, secondary work, practice exposures, recovery windows and time from the resulting rows. Prefer an isolation change if the compound would overload another recovering area.
2. Treat an ordinary exercise's load, reps, sets and intensity technique as separate levers. Change one upward at a time for a controlled trial. Do not couple another upward change to the same muscle during that trial without method-specific justification. Several regions can progress independently. If they compete for a day, apply §1E before approving any increases.
3. Use available time as a feasibility constraint only. In §1E the 84-set example has ten direct biceps sets. Increasing Upper dumbbell curls from three to four makes Upper **61m 30s**. Increasing Pull cable curls from three to four instead makes Pull **56m 20s**, keeps Upper at **59m 25s** and leaves the longest day at **59m 35s**. Both variants deliver eleven direct biceps sets with all other direct totals unchanged. At a 60-minute cap only the latter clears time. Under 60–90 or No time limit both clear time. Check local concentration, grip fatigue and the following deadlift before choosing. With poor recovery neither increase is justified.
4. If the trial cannot fit any eligible placement, hold the current productive dose and disclose the blocked increase. A mandatory deficit still requires review. Never cut calves, quads or another unrelated muscle to force the change. Offer verified alternatives with their exact impact.
5. Rebuild affected future weeks only. Enforce plan permissions separately for volume, exercises and phase changes. Keep issued work, locks, named methods and accepted exceptions intact. Corrected logs, Undo, changed gym or time mode invalidate stale proposals. A repeated review of the same input must not add the set twice.

### Worked review across muscles

Assume the examples below have approved floors allowing the stated changes. Each row is a separate decision in one review. Numbers are synthetic.

| Region | Recent observations | Decision and follow-up |
|---|---|---|
| Chest | 11 direct sets each week. Same bench load and 2 RIR, 10/9/8 then 10/10/8 | Hold 11, try another clean rep. Do not add a set just because chest is prioritized. |
| Biceps | 10 direct sets completed twice. Three matched curl exposures at 10/10/9 with 2 RIR, rest and technique stable, recovered, no attainable load step yet | After checking the plateau, trial 11 if allowed. Reassess the first three sets independently of the new fourth set. |
| Triceps | 10 → 11 sets followed by two poorer extension exposures and persistent local fatigue while pressing is stable | Return to 10. Recheck pressing overlap. Hold off on advancing shared presses if recovery would be compromised. |
| Quads | Eight planned, five completed because the gym closed | Retain eight for the next feasible ordinary week. Do not prescribe eleven to catch up or treat five as the athlete's capacity. |
| Calves | Six direct sets, all three sets of a calf exercise reach the top of the range at intended reserve | Hold six sets and try the smallest viable weight increase. |
| Lats | New pulldown station, incomparable stack, no reported effort | Retain direct work, calibrate the station, withhold any inferred strength gain or loss. |

### Required evidence and acceptance

Every decision records the muscle and affected slots, plan and history revisions, comparable exposure IDs, excluded observations and reasons, actual versus planned sets, load/reps/effort evidence, recovery source or unknown, old and proposed targets, phase role, time mode, daily seconds before/after, conflicts, consent and next review trigger. Show a plain reason such as “Keep 10 biceps sets. You added two clean reps at the same weight, and your last session ran short.” Avoid invented fatigue percentages or estimated personal maximum recoverable volume.

Test identical preferences with different histories. A progressing athlete holds sets, an eligible plateau can earn one and a deteriorating athlete receives a recovery review. Replay absent RIR, a late correction, duplicate import, rest change, machine swap, rep-out, novice calibration, interruption, plateau after a single missed visit, and a muscle under a method-specific lock. Confirm scratch rebuild and incremental replay agree. Run through two block transitions and renewal, including a decline after an increase, partial recovery and a successful restoration. Use actual emitted prescriptions and approvals on web, Android and independent Kotlin where supported.

For time modes test 60–90 at 48, 60, 75, 90 and 90 minutes plus one second. Only the last exceeds its time ceiling. At a 75-minute cap, 75 minutes plus one second fails. A 151-minute estimate fails the current 120+ range and may pass a 155-minute cap. A 241-minute estimate exceeds every current custom cap. No time limit must return no time rejection for either long estimate, while retaining independent quality review. Check that toggling to work_first cannot add sets without performance justification and that returning to a cap re-evaluates the whole week before saving.

**Evidence boundary.** [Plotkin et al.](https://pubmed.ncbi.nlm.nih.gov/36199287/) compared progression by reps and load. [Hickmott et al.](https://pubmed.ncbi.nlm.nih.gov/35038063/) reviewed load and volume autoregulation. These inform the choice of levers. The history windows, one-set trials, conflict ordering and time semantics here are product policies requiring prospective testing. This section does not certify a live adaptive controller or an uncapped application mode.

## 1G. Exercise selection, complementary movements and individual fit

**Shared design and acceptance requirements · 2026-12-26.** A good selection explains why this movement belongs here, what it adds to the week, why the athlete can perform it and what would be lost in a swap. Apply on generation, live substitutions, editing, Optimize, Refresh and renewal. Preserve manual authoring and all previous protections.

### Start with the job of each exercise

Before ranking names, create a short description of the slot. Include the required lift or permitted movement functions, primary regions and direct sets, phase, practice role, allowed rep and load ranges, effort, day and order constraints, equipment, fatigue limits and whether the slot is mandatory. Mark each property as required, preferred or unknown. Store the reason for an extra slot.

| Purpose | First choice criterion | Candidate that can look good but fails |
|---|---|---|
| Competition or skill practice | Exact lift, rules, variant and progression basis | Machine press credited to chest in place of a locked bench exposure |
| Growth | Direct target, useful function and repeatable work at intended effort | A second row where vertical pulling is still missing |
| Specialization | The remaining regional or functional gap after the rest of the week | More pressing to close a direct triceps deficit |
| Maintenance | Familiar low-cost exposure that preserves selected functions | Removing all knee flexion because hinge sets already cover the numerical goal |
| Recovery or taper | Preserve the required skill with manageable overlap and familiar execution | Introducing an unfamiliar demanding variation immediately before a test |

Use the existing [candidate generator](../rewrite-engine/automatic-intent.mjs), [catalog contract](../rewrite-engine/catalog-contract.mjs), [recovery budgets](../rewrite-engine/recovery-policy.mjs) and [swap regressions](../rewrite-engine/swap-options.test.mjs). The current general ranking includes hypertrophy suitability, stability, loadability, systemic fatigue and setup cost. Existing family exceptions already distinguish some complementary variations. Retain those capabilities. A static equipment or exercise score cannot establish individual fit or the value of the next slot.

### Candidate selection in order

1. **Resolve constraints.** Check active gym and location, exclusions, tolerated movements, day locks, bodyweight policy, equipment, barbell count, technique eligibility, session mode, progression scheme and mandatory identity. Conflicting requirements produce a reason before ranking. Preserve an excluded locked lift in the saved plan until reviewed, without automatically issuing it.
2. **Reserve scarce choices.** Place exact anchors and functions with few eligible alternatives before flexible accessories. Keep at least one candidate per feasible required function, approved personal variant and materially different setup through pruning. An early shortlist of similar presses must not eliminate the only feasible alternative.
3. **Evaluate what changes.** Tentatively insert each eligible candidate at a specific day, position and dose. Rebuild the week's primary sets, regional functions, practice days, local and systemic fatigue, setup and elapsed time. Check the preceding and following visit, including the next week's first day. Retain a removal or redistribution candidate when no new exercise is needed.
4. **Compare complete schedules.** First satisfy §§1A–1F. Among valid schedules favor the requested lift or emphasis, productive history, expressed preferences and a distinct useful function. Resolve ties using tolerability, less interference with priority work, practical progression, fewer station changes and stable identity. If two candidates compete, compare both against the same baseline. Do not award a bonus for novelty alone.
5. **Explain and verify.** Return the accepted movement, its purpose, alternatives that really fit, the binding reason for each rejected alternative and any uncertainty. Report a missing option or exhausted search honestly. Recompute after edits. Never quietly apply the second-ranked candidate if approval covered the first.

### Complementary exercise guide

Use these as candidate examples conditional on the goal. The right column describes a failure to detect. Do not force every pairing or create unsupported anatomical quotas.

| Target | Complementary choices across the week | Review trigger |
|---|---|---|
| Chest | Flat practice for specificity, an incline press for an approved angle emphasis, a fly when adduction work fits better than more pressing | Flat barbell, flat dumbbell and flat machine presses in the same session with no distinct job |
| Lats and upper back | Vertical pull or suitable shoulder extension for lats plus a row emphasizing upper-back work | A combined back total hides zero direct lat work. A pullover alone cannot satisfy a required vertical pull. |
| Traps and rear delts | Elevation for upper traps, retraction for a selected upper-back goal, horizontal abduction for rear delts | Shrugs, rows and reverse flies treated as interchangeable |
| Side and front delts | Direct abduction for side delts, optional overhead work when pressing skill or front-delt emphasis warrants it | Three lateral-raise implements chosen only because all are available, or extra front raises despite adequate pressing and no requested need |
| Biceps and elbow flexors | Supinated curl on one exposure, neutral-grip hammer curl on another when desired | Two near-identical cable curls displace a requested grip or fatigue elbow flexors before the main pull |
| Triceps | Tolerated overhead extension and arm-at-side pressdown distributed according to priorities and recovery | Several pressdown handles treated as distinct functions or bench sets substituted for direct extensions |
| Forearms and grip | Wrist flexion, wrist extension or loaded grip work chosen for the specific goal. An optional reverse curl may serve an elbow-flexor preference. | Counting reverse curls as direct wrist work solely from their name or exhausting grip before deadlifts |
| Quads | Squat or leg press with knee extension where helpful, unilateral work for an explicit need | Multiple high-fatigue squat variants displace hamstrings or consume a second prohibited barbell slot |
| Hamstrings | Combine hip hinging and knee flexion where required and tolerated | Extra deadlifts erase the only curl or an additional hinge duplicates spinal loading |
| Glutes and hips | Hip extension, a knee-dominant movement and abduction or adduction when separately requested | Hip thrusts and abduction credited to the same functional requirement |
| Calves | Straight- and bent-knee plantar flexion when both are useful and available | Losing a selected knee position in a silent swap |
| Trunk and lower back | Select trunk flexion, bracing, rotation control or extension by intent | Counting incidental bracing as direct trunk work or adding unsupported extension work near heavy hinges |
| Neck | Explicitly opted-in exercise and dose only | Automatic neck work based on trap priority or unused time |

**Regional evidence boundary.** Maintain separate levels for catalog-confirmed direct roles, reviewed regional or technique emphasis, and unknown attributes. A confirmed primary role can earn direct sets. A reviewed angle or grip can guide selection without creating an extra set. An unknown head, length profile, resistance curve or range cannot earn a quantified regional bonus. Do not invent percentages for upper chest, individual triceps heads or similar subdivisions. One physical set cannot become multiple sets for its parent muscle.

### Redundancy, order and fatigue

Compare movement function, primary region, direction, grip, joint position, support, relevant range, execution, loading and purpose. Unknown attributes remain unknown. Different IDs, brands, attachments or stations alone do not establish distinct work.

- **Repeat intentionally** for skill, reliable overload, distributing a large dose or a requested favorite. The same bench twice per week can serve a heavy day and a volume day. Keep separate targets and compare each exposure with its own history.
- **Require a reason for overlap.** For a second movement in the same session, test removing it and placing the necessary sets on another existing compatible exercise. If all goals remain satisfied with less fatigue or setup and no lock is lost, prefer the simpler plan. Do not consolidate beyond a per-exercise limit or turn a useful second exposure into one crowded day.
- **Retain real differences.** For example, a preacher curl and cable curl may differ in support or loading. Keep both only when the distinction is known and useful. If grip variety is explicitly preferred, test a hammer curl. Grip alone never guarantees a different direct muscle credit.
- **Sequence by what needs freshness.** Put the selected strength skill early. When arm performance is the priority, an earlier curl on a day without heavy pulls can be appropriate. Place grip work after grip-dependent lifts, avoid exhausting triceps before heavy bench and consider a supported row before a demanding hinge day. Respect explicit order locks and no-pairing settings.
- **Evaluate fatigue in context.** Charge the candidate's dose against all available fatigue dimensions, including grip, elbow, shoulder, knee, axial, lower-back and systemic costs. Check both local and adjacent-day limits. A supported row may reduce trunk demands but still uses grip. Use actual effort and §1F recovery evidence before changing tolerated training. Catalog ratings are planning inputs, not measured fatigue. Missing ratings never default to zero when a recovery budget requires them.

### Preferences, equipment and real training history

| Input | Required treatment |
|---|---|
| Locked lift or exact practice frequency | Preserve identity and count. Show the conflict if impossible. A preferred variant cannot consume a required exact exposure. |
| Hard exclusion or reported movement intolerance | Remove from automatic candidates in scope, including known aliases of the same movement when the exclusion covers the movement. Do not expand a station-only exclusion to all similar exercises. |
| Favorite, preferred grip or requested pairing | Favor among suitable options. Preserve a stated order such as hammer curls then optional reverse curls when feasible. Explain any omission. Never turn an optional finisher into a mandatory quota. |
| Avoid if possible | Use an otherwise comparable alternative. If avoidance is the only blocker, explain and offer a decision. Do not infer exclusion from one missed visit. |
| Completed history | Match exercise, execution, station, load basis, phase and role. Use comparable actual sets, reps, reported reserve, tolerability and recent progression. Prefer a productive incumbent over an untested, slightly higher-ranked catalog candidate. |
| Repeated substitutions | Record scope and explicit reason. A crowded station can justify an available alternative today. Repeated preference-based swaps can prompt a permanent choice. Neither changes the saved program without permission. |
| New, imported or custom lift | Preserve exact user identity. Require sufficient reviewed equipment, movement, target and loading data for automatic credit. Mark unresolved attributes. Permit manual use without inventing equivalence. |

Resolve equipment in two stages. First verify at least one complete setup, including attachments, support surfaces and special gear. Then verify the specific station, usable range, increments, minimum load and next achievable step. Separate an unconfirmed gym from a confirmed absence. A cable stack at one gym does not establish the load on another. If the athlete reaches the top of the dumbbell rack, check earned reps, a reviewed range adjustment or a supported alternative with room to progress. Do not change a successful lift simply because a barbell is available.

At each review apply a stability rule. Keep a productive, allowed movement unless the goal changes, the athlete asks, the setup becomes unavailable, a verified deficit requires a change or comparable evidence supports a trial. A single poor exposure prompts a context check. Repeated difficulty after controlling for rest, order, loading and effort can justify changing one accessory while keeping its intended dose and other comparable work stable. Review at the next two comparable exposures. If results are uncertain, say so. Do not infer muscle growth from a heavier machine stack or diagnose pain from logs.

### Swap and review contract

For every candidate show **what stays**, **what changes** and **what needs confirmation**. Preserve distinction between an equivalent option, a change of training purpose requiring review and an incompatible option. Keep useful alternatives discoverable when barbell status, unilateral execution or minor credits differ. Enforce actual constraints after repricing. Keep the [existing swap protections](../rewrite-engine/swap-options.test.mjs) for loading type, isolation roles, primary dose and practical reps. A rep-range tolerance during discovery cannot justify issuing unsupported reps.

For a session-only change, recompute remaining time and fatigue around already completed sets. Attribute actual work to the performed variant. Expire the override after the visit. A persistent change rechecks every affected future week and phase, including methods, regional minimums, peak specificity, equipment, unilateral time and progression. Preserve old records, require exact reviewed approval, reject stale changes and support Undo. Do not substitute across an active set or rewrite historical records.

### Reference cases and required failures

These examples use the 384-entry catalog at 9c4dd0d. They distinguish current metadata and arithmetic from proposed ranking decisions. Re-evaluate the expectations when catalog evidence changes.

| Input or change | Expected finding | Required decision |
|---|---|---|
| Three neutral pulldowns and three chest-supported row sets versus three chest-supported and three barbell row sets | Both have six parent back sets. Direct lats / upper back change from 3 / 3 to 0 / 6. | Reject the second as an equivalent solution to a three-set lat minimum. |
| Three seated leg curl sets exchanged for three Romanian deadlift sets | Both give three direct hamstring sets. Knee flexion becomes a hip hinge. | Preserve a mandatory knee-flexion slot or offer a true curl alternative. |
| Barbell row versus chest-supported dumbbell row before a heavy deadlift | Catalog lower-back rating 5 versus 0, grip 3 versus 2. Both train upper back. | Prefer support when trunk fatigue binds and the row is flexible. Require dumbbells and bench. Never replace a locked barbell row. |
| Three reverse curls instead of three wrist curls | Current reverse-curl primary credit is biceps. Direct forearm work from that slot drops from three to zero. | Keep dedicated wrist work when required. Do not silently relabel the catalog. |
| Three preacher curl sets and three hammer curl sets | Six direct biceps sets, with a neutral-grip second variation | Consider for a grip preference. Check elbow tolerance, grip recovery and actual equipment. |
| Three overhead extension sets plus three pressdown sets | Six direct triceps sets. Three machine chest press sets instead provide zero direct triceps sets. | Do not close a direct triceps gap with secondary pressing. |
| Seated calf raise in a gym listing machine equipment | Catalog includes a machine alternative. Dumbbells alone do not meet that registration. | Offer for setup confirmation. A generic gym category cannot guarantee a specific machine. |
| §1E Upper replaces two bilateral dumbbell lateral raise sets with the registered unilateral cable version | At equal setup and rest the two sets add 70 seconds. The estimate rises from 59m 25s to 60m 35s. | Reject that exact arrangement at 60 minutes. Recheck other placements. At 60–90, time alone permits the swap if cable access is confirmed and the exercise is allowed. |

Run paired-history scenarios with the same goal and gym. In one, the athlete is progressing on the supported row. In another, the station is unavailable today. In a third, the athlete has permanently excluded it. Require respectively retention, a temporary feasible alternative and a persistent exclusion with a new review. Repeat with missing history and a changed station. Verify that reordering the catalog cannot change the winner, inflating minor credits cannot rescue a lost primary function, and a successful manual choice survives renewal. Inspect the emitted exercise IDs, order, direct sets, fatigue dimensions, clock and reason for each decision independently on web and Kotlin.

### Research and limits

- [Exercise variation review](https://pubmed.ncbi.nlm.nih.gov/35438660/) informs purposeful variation and the case against indiscriminate rotation.
- [Exercise order meta-analysis](https://pubmed.ncbi.nlm.nih.gov/32077380/) supports putting important strength tasks early. Do not claim a universal hypertrophy advantage for one order.
- [Overhead versus neutral-arm cable extension trial](https://pubmed.ncbi.nlm.nih.gov/35819335/) supports considering shoulder position when selecting triceps work. It does not require every lifter to perform both variants.

The decision order, review windows, proposed comparisons and placement rules are testable product policy. Catalog checks alone do not establish individual response, clinical suitability or end-to-end runtime acceptance.

## 1H. Individual exercise catalog and muscle-credit audit

See the [384-exercise audit and alternative matrix](ENGINE_EXERCISE_CATALOG_AUDIT.md). This is a proposed correction plan for the shared engine, dated 2026-12-26. Preserve existing exercise IDs and saved prescriptions. Do not treat the matrix as an approved replacement catalog.

### Findings and scope

At fc37a5e all 384 IDs were reviewed across 90 movement groups. The matrix identifies 86 holds on particular automatic decisions, 226 entries needing context or metadata checks and 72 with no extra row-specific flags. These are review priorities, not error rates. The screen returned 464 candidate links for 242 exercises. The other 142 require manual assessment or a better-supported alternative. Do not force a swap for a unique movement.

The planner and weekly audit agree on direct credits for 384 × 20 muscle keys, including the parent back key. Both consult shared definitions, so the 7,680 comparisons cannot establish their anatomical validity. Each catalog ID passed the eligibility helper with its listed equipment and special guards supplied, and was rejected when explicitly excluded. At the same time six permissive setup cases below passed the isolated helper. Recheck the entire user path before classifying any as a shipped recommendation defect.

### Correction order and acceptance

| Priority | Finding | Required acceptance |
|---|---|---|
| P0 | Equipment fallback can change the lift | Reject trap-bar deadlift and trap-bar shrug with only a straight bar, landmine press with only a bar, pin bench with bar and rack but no bench, incline barbell bench with only bar and unspecified bench, and single-leg press calf raise with only generic machine access. A confirmed equivalent station may qualify separately. |
| P0 | Twelve names explicitly include Single-Arm or Single-Leg without the unilateral flag | Determine sides, simultaneous versus sequential execution and rep convention for each. For sequential work time both sides without doubling direct weekly sets. Re-evaluate day caps, rest, paired order, elapsed time and shortened sessions. |
| P0 | A movement can satisfy the wrong target | Dorsiflexion cannot fill a plantar-flexor floor. Jefferson curl cannot replace a leg curl. A front raise is not overhead press practice. Scapular protraction alone cannot satisfy direct abdominal flexion. Keep manual history accessible during taxonomy changes. |
| P0 | Similar IDs yield different direct totals | Compare conventional_deadlift, deadlift and paused-deadlift with matched setup. Review engine-specific prime mover policy and bracing separately. Reconcile bench, overhead press, squat, curl and hinge variations without silently merging identities. |
| P1 | Secondary and regional precision | Preserve historical values separately. Require a reason for role differences across execution-equivalent IDs. Check lat and upper-back credits, pronated grip, knee position, stance and angle. Do not turn fractional exposure into a guaranteed direct set. |
| P1 | 100 records have only systemic fatigue populated | Review actual joint and support demands, especially loaded shrugs, hangs, carries, neck exercises and hinges. Distinguish an explicitly reviewed zero from missing information. Do not invent ratings for unmeasured dimensions. |
| P1 | Swap equivalence and user history | Rebuild both sides of each candidate independently. Test direct floors, movement function, equipment, exact lift, time, fatigue, exclusions, consent, progression and station-specific calibration. A useful A → B suggestion does not authorize B → A. |

For each correction retain the source version, ID, old and proposed values, evidence, confidence, affected consumers and a negative fixture. Audit generated, manually composed and imported plans. Preserve past performed facts and issued prescriptions, explain revised projected credits and require review of affected future work. Re-run construction, independent Trainer Review, swap search, workout issuance, history and web/Kotlin parity before declaring the change complete. A new or removed ID invalidates the coverage report until reconciled.

### Evidence and uncertainty

- [Tibialis anterior anatomy](https://pubmed.ncbi.nlm.nih.gov/30020676/) and [standing versus seated calf training](https://pubmed.ncbi.nlm.nih.gov/38156065/) inform the distinction between ankle action and knee position.
- [Deadlift variation review](https://pubmed.ncbi.nlm.nih.gov/32107499/) and [squat muscle function](https://pubmed.ncbi.nlm.nih.gov/19075302/) support examining execution and joint contributions before assigning credit.
- [Bench angle and upper-extremity activation](https://pubmed.ncbi.nlm.nih.gov/25799093/) supports distinguishing press variants. Activation measurements cannot establish universal set-equivalence coefficients.

These sources support selected functional distinctions. The audit does not establish individualized regional growth, exact fractional weights or measured fatigue for each variant. Runtime corrections and independent coaching validation remain open.

## 1I. Optional pairing, final-set techniques and exercise identity

**Design and acceptance requirements · 2026-12-27.** The complete ordinary prescription is the starting point. Every optional method needs an athlete choice, a reason for this exercise and a feasible alternative if skipped. Never make opting out a reason to reduce a protected muscle target without review.

### Independent controls and ownership

- Provide independent Off, Manual only and Allow suggestions settings for alternating supersets, ordered sequences, myo-reps, drop sets and lengthened partials. Initial automatic selection is off. An experienced athlete choosing high volume, short workouts or No time limit has not consented to any technique. A general “No pairing” disables both pair types. “No supersets” forbids alternating work without invalidating a separately authorized ordered sequence.
- Permit block, day and exercise restrictions. Most restrictive applicable prohibition wins. A manual-only choice cannot be converted into recurring automatic programming. A one-workout override expires. Preserve explicit existing prescriptions when reading older plans. Review conflicts before changing future work. Allow skip, remove, replace, unpair and Undo with exact consequences.
- Keep ordinary working sets, technique stages, pairing order and rest timing separate. A permission to suggest is not approval to save. Recheck changed equipment, exercise, loads, technique permission and history before applying. If an athlete disables an active method, keep performed records and stop or remove only unperformed stages after confirmation.

### Selection by goal and readiness

| Situation | Pairing | Final-set work |
|---|---|---|
| New lifter, new movement, return after a layoff | Prefer independent sets. An ordered sequence can establish an easy-to-follow order. No automatic alternating until both movements are familiar. | No automatic extensions. Establish technique and calibration first. |
| Intermediate growth block | Suggest a simple compatible pair after checking prior performance and the gym layout. | Start with one eligible isolation slot for one priority in the week. Review two subsequent comparable exposures before expanding. |
| Advanced growth or mixed block | Consider pairs for efficiency or explicit preference. Preserve strength anchors, practice quality and full recovery. | Use the smallest justified trial. Multiple permissions do not imply multiple simultaneous techniques. |
| Strength or intensification | Preserve heavy-lift order and rest. Consider independent accessory pairing only if explicitly permitted and interference is low. | No automatic extensions on strength work or in these blocks. |
| Peak, recovery, deload, poor readiness or acute symptoms | Remove optional density. A plain ordered list may remain when useful. | Suspend suggestions and active escalation. An early stop is not a failed ordinary set. |

Keep experience local to the movement. Review recent execution, effort, actual rest, missed targets, reported discomfort, grip, joint and next-day demands under §1F. Missing fatigue budgets disable automatic additions. Uncertain readiness favors the straight prescription. A hard miss, technique breakdown or worsening discomfort ends the extension. Repeated deterioration after adding a technique warrants withdrawing it before reducing previously tolerated base work.

### Pairing decisions

**Ordered sequence** means finish every set of A, then perform B. Retain each independent load, rep range, rest and progression. Unequal counts and same-muscle finishers are valid when both movements are otherwise allowed. For example, three hammer curl sets then two reverse EZ-bar curl sets can be an optional ordered finisher. Verify the EZ bar, elbow tolerance and barbell count. Provide a separate remove-finisher action. Never assume this covers direct wrist work or saves time.

**Alternating superset** means A1, B1, A2, B2 and so forth. Use the [pair policy](../rewrite-engine/pair-policy.mjs). The present planned path requires equal, fixed counts of at least two, eligible stable isolation exercises, no overlapping material credits, no conflicting extensions and positive time savings. Do not generalize unequal live execution to planned savings. An authorized live 3 + 2 pairing leaves A3 with its required recovery. Reversing counts leaves B3. Never invent a matching set.

| Consider | Avoid or re-evaluate |
|---|---|
| Curl and pressdown using genuinely available setups | Two curls, two elbow extensions, or grip work before a key pull |
| Leg curl and extension with separate accessible equipment | A single selectorized station requiring lengthy reconfiguration |
| Rear-delt isolation and calves if transitions are practical | A nominally unrelated pair competing for the same station, grip, joint or next lift |
| Straight sets when preferred | Pairing just to increase volume or because a schedule otherwise fails |

Check station identity, exclusive use, attachment changes, walking, setup, per-side work and unilateral transitions. Preserve minimum recovery for **both** exercises. Compute the savings from the actual timeline, with no setup discount. At three sets each, 35 seconds of work per set, 90 seconds of rest and 15 seconds each way, wait another 25 seconds between B and the return transition. The pair uses 125 seconds of rest and transitions versus 360 seconds of serial rest. It saves 235 seconds while preserving 90 seconds between same-exercise efforts. A 63-minute serial workout becomes 59m 05s only if these assumptions hold. When unpaired under a 60-minute cap, disclose the original three-minute overrun and reprice legal alternatives.

### Final working set only

The [technique compiler](../rewrite-engine/technique-policy.mjs) defines the following candidate protocols. Treat the numbers as engine presets subject to review, not universal optimal doses. Never force a trainee to finish every stage.

| Option | Current prescription after the last ordinary set | Added clock | Conditions |
|---|---|---:|---|
| Myo-reps | Up to three mini-sets of 3–5 at the same load, 20 seconds before each | 120 s | Stable familiar isolation, repeatable movement and control |
| Drop set | Up to two reductions, 6–10 reps each, 10 seconds before each | 90 s | Resolve at or below 80% and 60% of the performed base load. Require distinct decreasing available loads. |
| Lengthened partials | One extension of 4–6 controlled partial reps at the same load | 25 s | Reviewed exercise and a clearly defined lengthened segment. Stop on lost position. |
| Rest-pause | Two clusters of 2–4 reps at the same load, 15 seconds before each | 60 s | Separate explicit method supported by the compiler. Do not activate through the myo-rep setting. |

1. Build and audit a valid ordinary roster first. Automatic selection uses the [weekly selector](../rewrite-engine/automatic-techniques.mjs). Restrict suggestions to allowed intermediate or advanced growth or mixed phases, priority isolation work with at least two sets, prescribed reserve at most two, eligible stability, applicable recovery budgets and available daily and weekly allowances. Respect user-owned, paired, suspended, protected and reviewed-rest slots. A compiler accepting a method alone does not establish automatic suitability.
2. Require one verified final working-set receipt at the correct slot and position. Use its actual load, units and reported effort. The current load review requires 0–2 RIR. Never use the first top set, an unperformed suggestion or another extension. At 25 kg with 15/20/25 kg available, a drop sequence uses 20 then 15 kg. With only 20/25 kg, refuse the unavailable sequence. Do not improvise a second 20 kg drop.
3. Count the qualifying base set once. Extensions add no ordinary sets or direct-dose credit. Charge actual stage time and fatigue. Never replace missing direct sets with mini-sets. Do not stack myo-reps, partials and drops on the same base. Do not raise the base load because extension repetitions were completed.
4. The current partials allowlist resolves seven catalog IDs, including two related overhead cable extension IDs. The listed calf_raise ID is absent in the reviewed catalog. Do not grant eligibility to every calf lift by name. Review each variant and execution range separately. A separately authored partial-range exercise is distinct from an extension.
5. For each optional method show added time, affected muscle, actual rest and the reason it was proposed. A 59m 20s workout under 60 minutes can accommodate the 25-second example but neither the 90- nor 120-second example. At 60–90 minutes each clears time independently. In work-first mode a fatigue or eligibility refusal still stands. Never shorten prescribed rest or silently enable a superset to make room.
6. Store each completed stage with its own identity linked to the base receipt. On interruption restore the next unperformed stage, actual load, side and remaining rest once. Skip closes remaining stages without phantom reps. Correcting or undoing the base invalidates dependent pending work, requires reconciliation of logged stages and preserves the audit trail. Avoid duplicate timers, notifications and history on reopen.

### Exercise names, variants and coverage

The [directory audit](ENGINE_EXERCISE_DIRECTORY.md) lists every original ID and its searchable display choices. The new shared-host exerciseDirectory method returns stable variant IDs, source IDs, labels, exact setup tokens and configured station options. Keep catalog() as the historical source. Use the directory for discovery only. A display alias never changes the selected exercise's progression, attachments or technique eligibility. A new grip or handle is not another primary muscle. Show unavailable setups distinctly from unconfirmed ones. Check the selected setup again on issuance and swap.

### Acceptance and evidence

- Compare identical plans with all methods off, manual only, each suggestion independently enabled and all permitted. With all off, enforce no paired time credit, extensions, extra timers or technique-dependent volume. Reopen after opt-out and verify the decision persists.
- Test equal and unequal schedules in both directions, a gym change, attachment conflict, manual removal, one side completed, changed rest, daily limits, non-priority deficits, late-block fatigue, missing RIR, missing drop loads, corrected and stale receipts and renewal. Confirm no automatic method appears on a protected or prohibited slot.
- [Focused tests](../rewrite-engine/exercise-directory.test.mjs) cover directory identity, exact attachment matching, pair consent, unequal tails, time accounting, phase and experience gates and final-set loading. Live, browser and Android acceptance remain separate.
- [Superset review](https://pubmed.ncbi.nlm.nih.gov/39903375/) and [drop-set review](https://pubmed.ncbi.nlm.nih.gov/37523092/) inform efficiency tradeoffs. A study comparing training formats cannot justify assuming that an extension added to an unchanged workout saves time. Keep protocol defaults and experience gates versioned as product policy.

## 1J. Variation selection and history continuity

The [source-by-source map](ENGINE_EXERCISE_DIRECTORY.md) covers 384 IDs. Treat its 491 display choices as alternatives. The default generator must not sample every label as an independent ticket. Otherwise expanding the handle list would make cable work more likely without any change to the athlete's needs.

### Select a movement before a variation

1. Protect the block's lift practice, primary muscle floors, regional needs and remaining recovery budget. Respect manual choices. Filter exclusions across all aliases and require verified equipment, including support, grip capability, attachment count, range and station. Unknown setup is a review state. Detailed gym inventory and actual station must agree.
2. Group eligible candidates by function and selectionGroup. Prefer one per group per session. The directory accepts selectedVariantIds and returns repeatsSelection for comparison. Adding an alias, angle or attachment must not increase the group's probability, credit or time savings. Consider another within-group slot only for explicit athlete intent, required practice, or a documented function still missing. Repeating a stable lift across days for practice is valid.
3. Within the group prefer the existing tolerated setup, consistent comparable performance, athlete preference and lower setup cost. Reject worsening symptoms or poor execution. Respect the current effort and fatigue rules. Missing evidence is neutral. Never infer a superior muscle stimulus from a grip label. Preserve the chosen execution through a block unless a justified substitution is needed.
4. Recompute direct and secondary credit, fatigue, time, attachment conflicts and progression after a swap. A single-arm variation needs both sides timed and logged. A set per side counts once toward a bilateral target. Recheck pair eligibility if a universal cuff must move between wrist and ankle.
5. If no suitable choice fits, show the missing setup or time, then offer a function-preserving alternative, redistribution or explicit target review. Never unlock an excluded source through an alias.

### History and transitions

Keep original source ID, execution variant, gym, equipment instance, attachment, unit, loading mode, side and setup ID per performed set. The setup ID must distinguish relevant bench angle, cable height, pulley ratio, handle spacing, assistance, support, range, stance and grip where applicable. Use stable IDs independent of translated labels. Retain the original label in historical receipts.

| Change | Next prescription |
|---|---|
| Rename only, all identity fields unchanged | Compare qualifying work and apply §1F. No reset for a spelling correction. |
| Deadlift stored under the old ID | Show within Conventional Deadlift history. Continue the original ID for an unchanged slot. Require review across IDs and count each receipt once. |
| Different pulley, station, grip, angle, side, attachment or loading convention | Show related history as context. Calibrate a separate working load and progression series. Never copy a PR, plateau or missed-target penalty. |
| Return to a previously trained execution | Retrieve its own comparable series, then check recency, recovery and achievable stock. |
| Missing identity, old ambiguous cuff, or an alias with contradictory setup | Preserve the log, request confirmation and keep automatic carryover off. |
| Temporary substitution, correction or Undo | Keep performed sets on the actual setup. Restore future prescriptions without reassigning past work. |

The exported variationHistoryScope helper distinguishes comparable, review and unrelated records. Comparable is necessary for direct carryover and insufficient on its own. Verify completed work, actual effort, recency and valid load increments. The app must persist the execution and setup fields before using this rule. Do not infer them from exercise names.

### Acceptance examples

- A rope pushdown already selected makes the V-bar and Double Rope options repeated work. An overhead extension remains a separate candidate. Neither attachment change fills a missing long-length exercise by itself.
- A more reclined Anterior Deltoid Press remains a separate execution from an overhead press. Keep both within the pressing redundancy check. Preserve prescribed overhead press practice.
- Confirm that a single rope excludes Double Rope, wrist-only gear excludes ankle exercises, and a universal cuff supports both selections independently. A station missing the matching attachment cannot supply a load.
- Test editing, copy, restart, swap, restore, correction, import, offline replay and renewal in both apps. Require unchanged original records and independently verify that one missing identity field prevents direct progression transfer.

The directory, inventory checks and comparison helper are shared-engine components. Automatic ranking, persisted execution history, UI adoption and independent Kotlin parity require downstream acceptance.

## 1K. Biomechanics and substitution quality

### Runtime boundary

[Movement profiles](../rewrite-engine/substitution-purpose.mjs) compare 384 exercise IDs across 72 actions. The [directory](ENGINE_EXERCISE_DIRECTORY.md) shows the comparison fields alongside all 491 choices. Eighty-three source IDs have a specific position or grip tag. Other positions remain unclassified. A missing tag never establishes identical biomechanics.

The host applies this comparison to swapOptions after session review of the existing first 20 candidates and to workoutSwapOptions after live review. The live comparison uses the pending working rows for this slot, excluding performed rows. Both paths preserve offered choices, equipment data and allowed loads. The result provides a purpose field. Ordering is stable inside each tier so that upstream individual ranking survives ties. The comparison cannot authorize a swap or infer a starting load.

| Tier | Meaning | Required decision |
|---|---|---|
| similar | No difference flagged by the available checks | Verify setup and current training tolerance. Compare progression separately under §1J. |
| review | Changed known position, practical rep conflict, increased fatigue rating, lower stability, uncertain direction or non-rep dose | Show the specific tradeoff. Recheck execution, recovery, time and dose. |
| changed | Different action or dose unit, lost direct target, or a planned strength scheme changing lifts | Keep manual options. Do not silently satisfy the original objective. Recalculate the remaining work or seek a different swap. |
| unknown | Missing profile or custom source | Retain manual control. Require review before treating this as equivalent. |

A strength scheme protects the planned slot. The live comparison cannot establish that protection from a pending row alone. Keep the existing live acceptance and strength checks authoritative. The broad source muscle ledger remains unchanged. A generic back credit cannot prove lat or upper-back preservation. A similar tier is only a first comparison, especially for custom setup variants.

### What has to survive a replacement

| Intended work | Compare first | Review or reject as an automatic equivalent |
|---|---|---|
| Direct triceps in an overhead position | Cable, dumbbell or EZ-bar overhead extension within a tolerated range | Pushdowns change arm position. Close-grip pressing also changes action and fatigue. |
| Supinated biceps work | Curl with similar grip, arm position and support | Hammer and reverse curls can complement it. Do not collapse the planned exposures. |
| Seated leg curl | Another hip-flexed knee curl | Prone curls change position. Jefferson curls and hinges cannot replace knee flexion. |
| Straight-knee calf work | Another straight-knee plantar-flexion setup | Seated work changes knee angle. A tibialis raise reverses the action. |
| Overhead press practice | Same lift with the prescribed setup | Anterior Deltoid Press changes recline. Front raises remove pressing. |
| Supported row | Supported row preserving elbow path, support and pull direction | A hinged barbell row adds trunk demand. Check the next squat or hinge. |
| Chest dip | Parallel bars plus bodyweight permission | Bench, assisted and machine dips require their own setup and loading basis. Triceps dips can lose the direct chest target. |
| Trap elevation | Shrug with comparable line of pull | Kelso shrugs emphasize retraction. Carries can be limited by grip. |
| Timed trunk hold | Same trunk action and duration | A crunch, cable rotation or leg raise cannot inherit seconds as repetitions. |

### Resistance, region and fatigue review

Use separate fields for position of the target muscle and external resistance. A longer muscle position alone cannot identify the hardest portion of a rep. For each execution record the relevant joint, start and end positions, support, working side, implement and resistance source. If the geometry is insufficient, record unknown.

- For free weights inspect the line of gravity relative to the joint through the actual range. A dumbbell fly and cable fly can share chest work while differing near closure.
- For cables verify pulley height, athlete distance, attachment point and path. A wrist cuff changes the point of application. Recalibrate the load. A rope alone establishes no regional advantage.
- For machines obtain the actual lever or cam information before assigning a resistance profile. Do not infer it from a stack label. For bands verify anchor and pretension. For assistance distinguish increasing resistance from reducing assistance.
- Preserve a deliberate lengthened, mid-range or shortened emphasis only when supported by the selected setup. If evidence is incomplete, offer a positional alternative with a review flag. Never add a regional set on top of its parent set.
- Compare systemic, axial, lower-back, grip, shoulder, elbow and knee ratings independently. A lower systemic demand does not cancel a higher local demand. These are ordinal programming estimates. They do not diagnose injury. Current symptoms, prior failed execution, fatigue limits and recovery rules take precedence.
- Keep the block's target range inside the candidate's practical envelope. A wider envelope does not justify raising reps. Recheck the actual implement increment, working-side convention, set duration, setup delay and rest. If a two-sided swap no longer fits, show the time difference and alternatives before accepting. Do not shorten protected rest.
- Separate permission to perform a movement from permission to progress it. A replacement uses its own comparable records. Recheck muscle floors, exposure spacing, technique permissions, equipment conflicts and the next session before commitment.

### Evidence and remaining acceptance

Three comparisons motivate the position flags. [Overhead cable elbow extensions](https://pubmed.ncbi.nlm.nih.gov/35819335/) produced greater triceps growth than neutral-arm extensions in the tested protocol. [Seated leg curls](https://pubmed.ncbi.nlm.nih.gov/33009197/) showed a growth advantage over prone curls for the biarticular hamstrings. [Standing calf raises](https://pubmed.ncbi.nlm.nih.gov/38156065/) favored gastrocnemius growth over seated raises, with similar soleus growth. Keep both choices available. Do not convert group differences into set multipliers, guaranteed individual gains or exact subregion credits.

A source-level sweep across 8,526 ordered, distinct pairs within the same original family returned 1,473 similar, 3,486 review and 3,567 changed. It did not apply a specific gym, athlete, time limit, rep request or protected lift. These are classifier outputs, not counts of accepted or rejected workouts. Check real UI and Kotlin parity, exercise-specific resistance curves, movement history, retained pairing, duration and regional outcomes separately. The current ranking does not evaluate all those conditions.

## 1L. Direct-set floors and individual exercise quality

### Priority exposure reconstruction

For fresh high-volume Builder plans with a single hypertrophy or mixed accumulation block and supersets off, consider a further direct isolation when a priority falls short by at least one set. Rank eligible choices by recovered volume, spacing, low fatigue, existing joint load and available time. A new exposure needs an intervening session on each side, including the weekly wrap. An existing direct day may take a different pattern if capacity permits. The ordinary eligibility rules, exclusions and recovery budgets apply. A flexible calendar supplies no measured recovery hours.

Try at most twelve candidates for one additional slot across the block. Reconstruct and realize each week with the original prescriptions intact. Reject any loss of direct, fractional or regional credit, changed preferred target, hard visit limit violation, recovery violation or time overrun. Keep the original proposal if reconstruction fails. History-based allocation, protected replay, authored exercise intents and multiphase plans keep their existing paths.

Compared with 2b899156, the advanced 90-minute high-volume sweep with high chest, biceps and triceps priorities, no bodyweight and no supersets covered 51 combinations and 202 weeks. Core passes rose from 41 to 46 and full passes from 34 to 39. Only the five rows below changed their violation reports.

| Split | Added work in successive weeks | Focus misses cleared |
| --- | --- | ---: |
| Bro 5 | Day 4 cable fly, 2/3/3/4 sets | 4 |
| Bro 6 | Day 4 cable fly, 2/3/3/4 sets | 4 |
| PPLA 4 | Day 3 cable fly, 2/3/3/4 sets | 4 |
| PPL 4 | Day 4 preacher curl, 4/4/4/5 sets | 4 |
| PHAT 5 | Day 3 cable fly, two sets each week | 1 |

Four misses remained at 56437af9. Three-day PPL has 11.3 of 13 chest sets in week one and 10 of 13 and 13.5 biceps sets in weeks one and two. Three-day custom has 11.3 of 13 chest sets in week one. These are rounded fractional totals. PPL is already at the relevant session ceilings and custom has only 45 seconds free per day at the end of its block. The search did not establish infeasibility. Test coordinated replacements with unchanged muscle totals before escalating time or changing splits. The audit thresholds remain unchanged.

### Coordinated three-day exchanges

The 90-minute fixture above now passes 47 of 51 core and 40 of 51 complete audits on flexible calendars. Only three-day custom and PPL findings changed. The custom plan moves two first-week triceps sets from day three to days one and two. Low-cost curl and extension alternatives offset the change in catalog fatigue. Tate presses contribute the existing quarter-set chest credit. Both plans retain ten direct chest sets. Custom reaches 13 chest equivalents and PPL reaches 12.5 against 13, inside the existing tolerance.

Flexible PPL still reports two biceps misses. Every other session is adjacent to the single pull exposure on at least one side of the weekly wrap. Never infer recovery hours from that ordering. With dated availability, reviewWeeklyOptimization and reviewProgramOptions try a separately reviewed PPL candidate before changing splits. For this trial the host uses a conservative 48-hour minimum for biceps and honors longer individual requirements. The calendar counts from session end and incorporates the logged recovery clock. The 48 hours are a scheduling guard for this trial, not a measured personal recovery duration.

In the four-week fixture, a close cable row replaces the Helms row, the reverse hyper replaces the hip thrust, and one hamstring curl set moves from legs to pull each week. Pull trades one curl set for increased row credit. Legs gains three preacher curl sets. Weekly biceps volume rises from six direct plus four secondary to eight direct plus five secondary. Both reported gaps clear at 13 against 13 and 13.5. Check each weekly muscle ledger and the catalog fatigue axes, plus the rolling 72-hour and 168-hour maxima on the available calendar. Save requires a fresh check of fixed dates, revision and recovery. A failed trial leaves the ordinary plan available for review.

Regression fixture in credit-host.test.mjs uses 28 daily 90-minute windows from 2026-12-28 at 16:00 UTC. The dated PPL audit passes for all four weeks, including 12 sessions. A short pull-to-legs interval must hold the save. Blocked biceps and inadequate spacing must keep the new exposure out. These are synthetic schedules, separate from the 51-case flexible sweep.

### Advanced direct biceps priority

For a fresh building block with advanced experience and biceps at high, primary or specialization priority, compare dedicated curl sets with each week's existing rounded direct preference. Pulls still count toward the fractional ledger, session ceilings and fatigue. Their secondary credit cannot satisfy the direct preference. Keep reviewed allocations, retained history, personal phase work, flat ramps and explicitly authored pairs on their existing paths.

For eligible automatic cycles, try priority changes in hypertrophy and mixed accumulation. Rebuild the entire sequence using absolute week positions. Reject new adjacent priority exposures across phase boundaries, lower weekly credit or target values, and any change to untouched sessions including strength and peak. If the joint change fails, retry blocks individually while retaining accepted changes. Generated sequences and supersets use the resulting prescriptions. Assume no time savings before constructing a schedule.

For dated three-day PPL with explicit automatic superset permission, try retaining two biceps exposures before adding a third. Reserve eligible pairs at their actual set counts, substitute a lower-elbow-load incline press when available and test one more curl set per week. Require measured schedule fit in the model, the existing workload comparisons and at least 48 hours between biceps exposures. Recheck authorization and schedule on save. The equal-time synthetic case reaches nine dedicated sets on two days. Without usable dates the flexible case still has six.

The direct search works from the ordinary reviewed result. It can increase an existing curl, pair different curl patterns on an existing exposure day, redistribute isolation sets between existing days, and substitute lower-cost variants. It checks the original direct, fractional and regional ledgers and the day limits. Weekly, highest-session and highest consecutive-session-pair catalog loads must not increase on any fatigue axis. Try undoing substitutions individually to keep the smallest necessary change. Keep the original plan when the search cannot improve it safely. The direct target is a preference. Preserve an unmet remainder in credit review.

For three-day high-volume PPL, first obtain the ordinary timed two-exposure proposal. A third exposure may be proposed only if it increases direct work again in every week. Rebalance core work and the incline press alongside curl placement. Validate actual elapsed hours from the preceding session end, including week boundaries and logged work. The dated path compares weekly and rolling 72/168-hour workloads with the original program, as well as with its workload on the candidate dates. Recheck the fixed schedule and workspace revision before saving. The existing two-exposure proposal remains available when the third trial fails.

The regression uses synthetic availability at 10:00 UTC on the first day of each week and two hours later on each successive day. All 11 biceps intervals across 12 sessions clear the 48-hour trial minimum. Nine dedicated sets and five secondary equivalents survive cold reopen. The equal-time calendar without supersets retains eight direct sets. Flexible PPL without verified dates keeps six. None of these numbers should be substituted for individual history or treated as universal prescriptions.

Use the [384-entry credit review](ENGINE_EXERCISE_CATALOG_AUDIT.md#prospective-credit-review) with the [shared projection](../rewrite-engine/muscle-credit-review.mjs). Historical records, raw catalog values and issued prescriptions stay intact. The proposed accounting is versioned separately as prospective-direct-v1. These checks describe planned work. They cannot establish what the athlete actually performed or recovered from.

### What the engine now does

- The coached Builder filters out Jefferson curls as a default knee-curl solution and protraction exercises as a default core solution. Explicit exercise choices remain subject to the ordinary checks. A Jefferson curl alone cannot make a knee-flexion requirement available. Assisted chin-ups require bodyweight permission, consistent with assisted dips and pull-ups.
- Read the active plan through planCreditReview, Builder choices through creditReviewFromChoices, or a draft through creditReviewFromDraft. The two Builder calls use their existing plan review paths and propagate refusals. No review writes a workout or edits the plan.
- Return the original and proposed direct and secondary totals separately, each exercise's basis, the original slot identity and the known movement action. Compare direct totals with the specific week's recorded direct minimum. A missing minimum is unknown. Zero is a real minimum. An incomplete credit mapping withholds shortfalls for that week. Never replace a missing floor with a generic hypertrophy target, especially during recovery and taper weeks.
- Report the additional whole sets required as max(0, ceil(minimum in thousandths / 1000) − direct). This is a deficit, not permission to add sets. A direct floor of 4.5 needs five qualifying sets. Eight bench sets plus three rope pushdowns yield three direct triceps sets and a two-set shortfall. The conservative helper estimate adds two secondary equivalents only. Drop stages, partials, mini-sets and paired scheduling add no direct sets.
- A revised credit is an estimate. Keep the 0.25 triceps allowance on ordinary chest presses as a conservative product assumption. Retain direct credit for dedicated triceps work, including close-grip bench in the current ledger. [Dose-response research](https://pubmed.ncbi.nlm.nih.gov/41343037/) supports distinguishing direct and indirect work but does not determine an exact exercise-specific fraction. [Combined pressing and extension research](https://pubmed.ncbi.nlm.nih.gov/32149887/) informs the need to preserve exercise selection as well as total sets.
- Show regional and parent counts in parallel. Never sum lats, upper back and their parent back ledger. Dorsiflexion goes to tibialis anterior and protraction to serratus in the projection. Jefferson curls retain their logs and require manual review. Shared credit bases do not merge load records, transfer progression or assert identical technique between implements.

### Compare focus choices and protect other muscles

Call compareDraftCredits with before and after drafts. Rebuild each independently against the same workspace revision. Reject unmatched counts, phases or positions within a block, and withhold comparisons with unknown credits. Inspect the direct difference for every muscle, changes in recorded floors, and each movement's contribution. A muscle losing work deserves review even above its minimum. A change of movement can matter when total volume stays identical.

1. Match the exact intended progression week. Check other muscles first for new deficits and lost movement functions. Show previous and proposed direct work and whether the floor itself was lowered.
2. Identify a priority whose added volume came only from an overlapping movement. For a requested upper-trap bias, preserve elevation practice separately from scapular retraction. A five-set Kelso shrug allocation does not establish five sets of upper-trap elevation. Avoid automatic subregion credits from action names alone.
3. Where time is tight, try moving a compatible exercise to another day, exchanging a redundant accessory, or reducing unprotected surplus work. Re-evaluate actual seconds, recovery, preferred equipment, direct targets and protected lifts. Never increase training density without permission.
4. If a meaningful deficit remains, show the affected muscles and the closest feasible alternatives. A hard cap remains binding. With a time range, compare the actual longest day against its upper end. In an unlimited session still enforce recovery, progression and movement quality. A longer allowance cannot by itself guarantee a larger focus dose.

### Reproducible Builder example

Synthetic advanced, four-week, five-day ULPPL hypertrophy plan, high weekly volume, no bodyweight movements, no supersets, up to one barbell exercise a day. High priorities were chest, biceps, triceps, forearms and traps. The clock figures are engine estimates rounded up to minutes. This is a regression example, not a personal volume recommendation.

| Week | Upper / Lower / Push / Pull / Legs (minutes) | Working sets | Chest | Biceps | Triceps | Forearms | Traps | Lats | Upper back |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | 69 / 66 / 63 / 67 / 67 | 130 | 13 | 12 | 13 | 7 | 5 | 11 | 6 |
| 2 | 71 / 68 / 68 / 69 / 69 | 136 | 13 | 12 | 14 | 8 | 6 | 11 | 6 |
| 3 | 73 / 70 / 70 / 69 / 71 | 140 | 13 | 12 | 14 | 9 | 6 | 11 | 6 |
| 4 | 75 / 72 / 74 / 73 / 75 | 148 | 14 | 12 | 14 | 10 | 7 | 11 | 6 |

| Week-four comparison | Direct traps | Kelso / machine shrugs | Direct biceps | Direct triceps | Direct quads | Longest day |
|---|---:|---:|---:|---:|---:|---:|
| 75 minutes, no trap priority | 0 | 0 / 0 | 13 | 15 | 13 | 75 min |
| 75 minutes, all five priorities | 7 | 5 / 2 | 12 | 14 | 11 | 75 min |
| 90 minutes, all five priorities | 7 | 5 / 2 | 13 | 15 | 11 | 84 min |
| 120 minutes, all five priorities | 7 | 2 / 5 | 13 | 15 | 11 | 86 min |

The fixture met the saved direct floors. The 75-minute comparison still lost one direct set each for biceps, triceps, lats, hamstrings and calves and two for quads in week four. The Builder scales trap targets to 40% before applying its other factors. Treat that as a provisional policy to evaluate against history and the intended region. Neither a floor pass nor reaching the time limit constitutes proof of a good plan.

### Trap emphasis with weekly safeguards

The shared Builder now accepts optional `adv.trapEmphasis` (choice field `trapEmphasis`). Omit for ordinary selection. Use `elevation` for conventional shrug work or `retraction` for Kelso shrugs. Require an existing high, specialization or primary trap priority, an ordinary single hypertrophy program, no automatic pairing and no personal exercises. Unsupported combinations refuse explicitly. An emphasis is a preference, never a required lift or an anatomical percentage.

Build the ordinary reference first. If that fails, preserve its refusal. Repeat with a 50-point preference bonus for the selected action at the existing exercise tie-break. The elevation list includes standard dumbbell, barbell, behind-the-back, Smith, cable, machine and trap-bar shrugs. Leave explosive, incline and face shrugs unscored for this preference. Each exercise retains its own load history.

- Both plans must pass every weekly audit with the same blocks, phases, days, slots and exercise identities. Keep each other exercise's sets unchanged. Maintain the same combined weekly sets across the two targeted actions. Require no loss of the requested action in any week and a gain in at least one. If any condition fails, return the reference. Read the decision in construction assumptions under `trapAllocation`.
- In the five-priority example, conventional sets changed from 2/2/2/2 to 3/4/4/5 at both 75 and 90 minutes. Kelso sets became 2/2/2/2. At 120 minutes the original allocation already provided 3/4/4/5 conventional sets. Reversing that distribution failed the weekly guard. These are fixed-cap construction tests, not time bucket boundaries.
- This protects the five-priority baseline when changing emphasis. It does not restore sets lost when going from four priorities to five. Preserve the separate draft comparison. The app still needs to expose this control and show when the original allocation was retained.

### Regional preferences and adding priorities

In the four-week advanced ULPPL rehearsal, begin with chest, biceps, triceps and forearms. Adding traps at 75 minutes failed all three attempts. The final candidate delivered nine of ten protected week-four forearm sets. At 90 minutes, relative to the four-priority 90-minute reference, week four gained five trap sets and one set each for biceps and triceps without any weekly direct losses. These are separate fixed caps. Neither establishes a universal time threshold.

Use the shared host method `reviewPriorityChange` with the original Builder draft **before** editing priorities. Supply the names to add, optional focus choices and optional literal weekly direct minima. A caller that submits an already edited draft to ordinary creation alone has no prior comparison. The supported scope is an ordinary finite hypertrophy block with catalog exercises. Do not reuse these floors on recovery, peak or different length blocks.

```js
await call('reviewPriorityChange', {
    draft, add: ['traps'], focus: {traps: 'elevation'}, minimum: {biceps: 12}
})
```

Read [the movement list](../rewrite-engine/regional-allocation.mjs) for all 60 options across 18 Builder groups. Count a set only when the prospective ledger assigns the muscle direct credit and the action, position or listed variation matches. A movement preference is a programming proxy. Do not estimate regional hypertrophy percentages, transfer loads between variants or multiply a set across parent and child totals.

| Group | Examples of choices |
|---|---|
| Chest and back | Incline or flat pressing, adduction, lat or upper-back work, vertical or horizontal pulling |
| Three deltoid groups | Raises, overhead presses, face pulls and rear rows |
| Biceps and triceps | Supinated, neutral or pronated curls, arm position, overhead or arm-at-side extension |
| Quads, hamstrings and glutes | Knee extension, squat, split squat, hinge, curl position, hip extension or kickback |
| Calves and forearms | Bent or extended knee, grip, wrist flexion, extension or deviation |
| Core and lower back | Rotation, anti-rotation, flexion, bracing, back extension or floor pull |
| Traps and neck | Elevation, retraction, neck flexion, extension or lateral work |
| Adductors and abductors | Dynamic or isometric adduction, hip abduction |

1. Construct the reference under the original constraints. Keep the same schedule, equipment, time, effort and pairing permissions. Refuse missing evidence, unmatched weeks or a changed workspace. A preference alone must preserve all original weekly direct counts. Report matched sets before and after, including ties. A tie is not an improvement.
2. For a new priority first try protecting all direct work, then rebuild with priority constraints and finally with explicit surplus limits. Require every old priority to retain each week's direct sets, including both back regions when back is prioritized. Require a direct gain for each newly added priority in at least one week. Respect the larger of the previous floor and requested minimum and recheck the actual candidate against its own floors.
3. As a provisional product rule, other muscles retain at least 80 percent of each week's direct work rounded up. This is a limit on proposed tradeoffs, not a biological minimum. Present every loss and the complete comparison for approval. A regional request also requires at least one matching set and no weekly decline in that action. The method does not guarantee preservation of every unrequested movement pattern or exercise identity.
4. Only a `priority_proposal` returns a candidate draft. Show the differences before sending that exact draft through ordinary reviewed creation. On `NO_VERIFIED_FIT`, retain the original, show each failed attempt and any measured deficits. Offer to retry with a longer permitted session, additional training day or fewer concurrent priorities. Ask before changing constraints. A bounded search failure does not prove impossibility. Never silently change the cap, enable supersets or use secondary credit to fill a direct deficit.

### Reviewing a second block and alternative session lengths

Call `reviewPriorityOptions` with the **original** Builder draft, a nonempty list of new priorities in `add`, optional `focus` and `minimum`, and two optional lists. For example, to explore adding traps after a four-week block with four priorities:

```js
await call('reviewPriorityOptions', {
    draft, add: ['traps'], rotate: ['forearms'], minutes: [80, 85, 90]
})
```

- Start from the unchanged plan at its chosen limit. Freeze the default main lifts at this duration. Compare every trial to this one reference, including the original weekly direct sets. Do not regenerate a more demanding reference at each longer duration.
- First test the full request at the current cap. If it passes, return it for review. If it fails with measured shortfalls or no verified fit, assess any nominated rotation at that same cap. A rotation preview shows the original block followed by a separately constructed block. Only the named priorities can return to ordinary status. Keep the earlier direct floors and the 80 percent retention safeguard. Preserve explicit minimums, regional choices and main-lift priorities. Decline a rotation that conflicts with those selections.
- A rotation is a two-block preview, never automatic activation. Surface every change, including reductions outside the nominated muscles. Before transition, recheck completed volume, effort, recovery, movement tolerance, current equipment and available time. Review loads against the exact exercise history. Do not carry a planned performance forward as a logged result. These lifetime and recovery checks are still the responsibility of the transition flow.
- Consider at most four supplied longer limits on the five-minute grid, through 240 minutes. Sort and deduplicate. Retain shorter options with disclosed losses. Stop after the first verified option preserving every weekly direct count. A shorter option with losses may still be preferable to the athlete. Show failed limits and individual shortfalls. No selection is applied automatically.
- Check every scheduled day against its own cap using whole estimated seconds. Require a passing audit and one measurement per day. Report the busiest session and all day estimates. A duration bucket can supply candidate limits inside the bucket. This method does not choose the midpoint, change a hard cap or implement unlimited time.
- A changed workspace invalidates the comparison. Separate the saved program from preview data. Run this bounded search on demand because it may involve several full rebuilds. Unverified alternatives never supply a replacement draft.

In the synthetic five-day example, the four-priority 75-minute draft was the fixed reference. Neither a forearm rotation nor a biceps rotation met the safeguards at 75 minutes. At 80 minutes the longest estimate was 78:50, with losses including two quad sets in week four. At 85 minutes the longest estimate was 84:25 and there were no direct losses. Both options added five trap sets each week. Search stopped before 90 minutes. Saving and reopening the 85-minute example preserved all four trap counts and all 20 sessions were within the limit. This measures predicted duration, not observed workout time.

### Weekly set redistribution before longer sessions

Call reviewWeeklyOptimization with the finite hypertrophy Builder draft. Optional blocked lists muscles that cannot take additional work. Optional feedback uses the same plan, week and revision checks as reviewAdaptiveWeek. Show the edits, remaining direct gaps and day estimates before submitting the returned draft to normal plan creation. The review does not rewrite a saved plan.

For priority changes, reviewPriorityChange and reviewPriorityOptions first try full protection, priority protection and guarded surplus. When those attempts miss the requested work and a complete candidate exists, try weekly redistribution on the last such candidate before suggesting rotation or longer sessions. For an existing priority with a higher minimum, retry the original reviewed roster when enforcing the minimum prevented construction and the time, rotation and regional request are unchanged. Without a complete roster there is nothing to exchange. Failure does not prove impossibility.

1. Start with the exact reviewed roster and set counts. Preserve training days, visit counts and total weekly working sets. Skip paired contracts. Exclude required, manually protected, custom and extended work. Limit this pass to new hypertrophy accumulation drafts. Keep saved history, progression and completed sessions separate.
2. Look for surplus above direct targets, reserves and priority counts. Retain at least 80 percent of each nonpriority muscle's starting direct work. Protect explicit regional choices from cuts. Prefer taking a set from a repeated movement when its action, position, direct credit and catalog subregion match. A repeated movement can serve frequency, so the weekly total alone cannot justify removing it.
3. Rank recipients by weighted direct shortfall. Prefer a single same-day trade at comparable benefit. If a higher-value target is constrained, test linked moves on two or three days. For example, take one surplus side-delt set from A, add a forearm set on B, then exchange a forearm set for a lat set on C. Match the entire direct muscle list for the two forearm entries. Recalculate the actual secondary work. Keep each lift's own load and progression. Evaluate both moves together. A failed check discards both.
   - Bound the search to six accepted steps per week and 512 linked candidates per step. Audit the exact final seconds including rest and setup, visits, barbell limits, dose windows and configured recovery budgets. Unused minutes on one day cannot pay for an overrun on another.
   - When no set trade succeeds, compare a single replacement with up to 2,048 pairs of replacements. If none passes, try one deficit-closing replacement with two supporting changes. Bound the triple search to 4,096 loop iterations per step, counting helper pairs and target checks. Each change uses a qualified unused lift on the original day at the original set count. An optional compound may replace an isolation or vice versa. Exclude required, retained, paired, protected, extended, custom, barbell, balance-only and fill-only replacements. Protect explicit regional choices. Keep a matching movement elsewhere and maintain direct exposure to every donor muscle on that day. Each new lift must have a distinct pattern.
   - Score the combined change in direct credit. A neutral swap can release grip capacity or setup time for another change. Require a net reduction in weighted shortfalls, preserving all protected floors. Do not count secondary work toward direct targets or overshoot a recipient target to fill a slot. Prefer fewer changes, fewer changes of exercise type and established exposure days at equal benefit. Check all timing and recovery limits against the final roster. Reject the entire exchange on failure.
   - An extra exposure means training an already trained muscle on another eligible scheduled day. Never add a workout. Require at least four ordered sessions and an intervening session on either side, including the weekly wrap. Screen adjacent sessions for direct work and secondary credit of at least 0.5 for that muscle. Recheck the actual neighboring weeks at review. This conservative ordering rule cannot establish elapsed recovery hours. Continue to enforce the athlete's readiness restrictions, session windows and fatigue limits.
   - Group replacements by week and step. Show exerciseId and replacementExerciseId, fromCompound and toCompound, and the muscles in addedExposure. Check slot identities against weeklyReallocation evidence. Each new exercise uses its own progression history. A draft review requires user acceptance.
4. Keep weekly systemic and axial fatigue scores from increasing. Keep every day's systemic, axial, lower-back, grip, shoulder, elbow and knee scores at or below the prior weekly peak for that dimension. These are catalog estimates. A low daily check-in holds the review. Current recovery restrictions block additional work involving the affected muscle, including secondary contributions in the exchange. New athletes may review drafts without personal evidence.
5. Check the original workspace revision, roster, set totals, time and protected work after reconstruction. Require fewer missing direct sets for a standalone proposal. Recheck before acceptance if recovery or history changes.

In the five-priority 75-minute ULPPL example, week four kept 148 sets. Upper moved one set from chest-supported lateral raises (3 to 2) to dumbbell pullovers (2 to 3). Direct side-delt work fell from 13 to 12 against a preference of 8. Lats reached 12 from 11. Biceps stayed at 12 against 14. A direct curl addition exceeded the grip budget. Moving a wrist curl to Upper freed room on Pull, but a machine curl still exceeded the Pull session biceps window. Keep the gap visible. A separate controlled transfer from Upper to Pull fit at 300 seconds and failed at 299. An exhausted recovery window or a protected slot also blocked that transfer.

Controlled checks also covered a full 480-second day C in the three-day exchange. Day B needed 300 seconds. At 299 seconds the entire week stayed unchanged. In the replacement case, two repeated machine lateral raise sets funded two dumbbell pullover sets. Side delts retained eight direct sets and lats reached four. One extra second of setup, blocked secondary chest work or missing swap evidence prevented approval.

In a controlled 20-set week, exchanging two neutral-grip pulldown sets for two dumbbell pullover sets freed grip capacity for two rope hammer curl sets in place of repeated lateral raises. Biceps rose from six to eight direct sets. Lats stayed at four, side delts retained eight and another pulldown remained. Blocking secondary chest work, requiring the original pulldown or adding one second above the day limit rejected the pair. A separate four-session example accepted a new lat exposure on A opposite C and refused it when the preceding week ended with lat work.

### Recovery hours and calendar optimization

For a finite draft with a stable split, reviewWeeklyOptimization, reviewPriorityChange and reviewPriorityOptions accept optional availability. Without it, preserve the ordinary ordered-session checks. A date alone cannot establish elapsed hours. Keep the existing exposure spacing and joint limits in force even when a clock is present.

| Field | Meaning |
| --- | --- |
| anchorDate | Local ISO date for offset zero of week one |
| windows | One entry per available civil date across the whole block. Supply start with a UTC offset or Z, integer minutes and optional dayIds restricting eligible sessions. Omitted dates are unavailable. |
| minimumHours | Explicit recovery policy in hours, greater than zero and at most 168 |
| byMuscle | Optional per-muscle overrides in the same range. Use ledger keys such as biceps and lats. |

These are planner constraints. Meeting them does not establish physiological recovery. Check-ins, history, performance, pain and existing window budgets still apply.

1. Replay recent finished workouts from the local workspace. Only performed work starts a clock. Use the workout finish as a conservative end for each exercised muscle. Refuse unverifiable recent snapshots, future finish times and an active workout. Distinguish logged from planned intervals. No prior observation means no measured interval.
2. Enumerate increasing offsets in a seven-day pattern. Preserve day identities and split order, including strength anchors. Move training and rest dates inside supplied availability. Keep the same weekdays throughout the reviewed block. Check each occurrence independently using its absolute start, audited duration including setup and rest, and the tighter of the original time cap and that date's window.
3. For each direct or substantial secondary exposure (credit at least 0.5), subtract the last finish from this start in elapsed milliseconds. Test the configured hours without rounding, including between weeks and across daylight-saving changes. Among feasible patterns for a roster, maximize the smallest recovery margin. Break ties by earliest pattern. Count each muscle once per session, reporting directDays and secondaryOnlyDays separately.
4. Try the weekly volume exchanges and eligible replacements before asking for more time. If the roster overflows the available dates, feed the least total overrun pattern back into construction. Move a set of an existing exercise to a longer eligible session already containing it, even if weekly targets are met. Preserve identity, weekly volume and all fatigue limits. Check the complete calendar again. A rejected increase can trigger a retry without the conflicting muscle. A calendar-only proposal keeps unresolved gaps visible. A failed bounded search cannot establish infeasibility.
5. Review the timeline, intervals, frequency, edits and residual gaps. Pass the reviewed draft unchanged to createPlanFromDraft. Recheck the workspace revision, history, dates and exact windows before acceptance. The strict calendar persists selected dates. Times and interval evidence are review inputs and estimates. They do not schedule alarms or enforce live workout start times. Review again after availability or execution changes.

In the synthetic spring-forward check, two 09:00 starts on consecutive dates left 22 hours after a one-hour session. A 23-hour test requirement moved the second workout to the following date. In the four-week 75-minute five-day test, seven available dates per week and an illustrative 18-hour constraint selected Monday, Wednesday, Friday, Saturday and Sunday. Those hours and dates are fixture inputs, not athlete defaults.

### Builder pattern reservations and time audits

A compound reserved by Full Body Patterns occupies its movement family and, when present, its specific line within that family. Exclude that line from the optional shortlist before sorting candidates. Retain distinct eligible alternatives. Never rely on a duplicate-identity refusal followed by fallback construction to select the program.

Recompute each day's effective cap using the tightest applicable limit from the selected duration, explicit audit limits and that week's construction limits. Use the same cap for focus-work headroom. Require exactly one positive integer duration in seconds per session. Flag missing or ambiguous evidence as DAY_TIMING_UNVERIFIED and a measured excess as DAY_OVER_TIME. Compare seconds before rounding for display.

### Whole-program calendar review

For finite programs and cycles, call reviewProgramOptions with the builder draft, availability and up to five acceptable split IDs. A cycle with availability also takes this path through reviewWeeklyOptimization. This review compares complete constructions. The fixed-program weekly exchange path remains available separately. Never silently extend a session or accept a draft.

Keep every phase, week within phase, number of training sessions, weekly working-set count and main strength prescription. Use each original week's direct work as the minimum per muscle. Keep the original focus targets for measuring shortfalls. Compare peak weeks against their own prescribed work so a taper never inherits the building week's volume. Only peak or recovery weeks may omit sessions from the recurring pattern. The remaining day IDs must form an ordered subset and retain their original weekday offsets.

For each scheduled session, sum ordinary working sets times the exercise catalogue costs separately for systemic, axial, lower back, shoulder, elbow, knee and grip demand. Refuse unknown costs and unmodeled advanced techniques. Require no weekly cost increase on any axis. Evaluate peak sums in trailing 72-hour and 168-hour windows at each planned start, excluding a start exactly one window old. Keep windows continuous across block boundaries. Compare with the original calendar when it fits. Otherwise project original session costs in order onto the candidate start times for comparison only. These relative costs are scheduling heuristics. They do not measure fatigue, estimate recovery time or replace the logged recovery clock.

Choose the greatest minimum recovery margin within each construction. For equal margins prefer workload reductions that do not raise another peak. Among passing constructions, minimize missing direct focus sets. Prefer the current split at equal coverage, then greater recovery margin and shorter longest session. Return the weekly focus counts, exposure gaps, time estimates, workload peaks, other passing summaries and explicit reasons for rejected candidates. All proposals require review and the normal approval and persistence path.

### Personalized recovery and frequency trials

reviewAdaptiveWeek returns a frequency review per direct muscle. Reconcile finished workouts against their receipts before counting performed sets. Group by local date where recorded and by workout when dates are unavailable. Count a day with direct work once. Count substantial secondary work separately on days without direct work. For each direct exposure, measure the time from the preceding involved workout's finish to the current issuance, including intervening secondary load. Report the shortest observed interval per training week. This cannot establish an individual's optimal frequency or a causal recovery threshold.

| Observed pattern | Review |
| --- | --- |
| Progress on matched work | Keep the productive frequency. |
| Sparse or inconsistent evidence, stale history, low readiness, discomfort or simultaneous volume trial | Hold frequency changes. Resolve the limiting issue first. |
| Repeated misses or regression with current poor recovery and no pain | Review spacing and the existing dose reduction decision. With two usable weekly shortest gaps, test a gap one minute beyond the longer of those two, solely to require a strictly longer interval at minute resolution. Never shorten the requested minimum. Report spacingTrials with the old and proposed limits. |
| At least four matched plateau weeks with stable direct volume and frequency, adequate recovery, no pain and confirmed capacity | First distribute work more evenly if the busiest day exceeds the rounded-up mean. Otherwise consider one extra exposure if each day can receive at least two sets. Keep the weekly dose unchanged. |

These are conservative trial rules. A change is a review proposal, never automatic. Reassess actual performance, recovery and adherence at the next clean boundary. Do not label an untested frequency superior.

Call reviewFrequencyOptions with target (for example direct.biceps), current finite hypertrophy draft, availability, revision-matched feedback and up to five acceptable alternative split IDs in splits. Try the current split first. For a five-set and three-set distribution, test four and four while retaining the direct credit and checking fatigue, time and recovery. When a one-set move cannot pass alone, try returning a set of a different exercise already present on both days. Move that exercise only from a higher to a lower set count. Evaluate both moves together against visit limits, protected work, direct floors, fatigue and time. Retain both edits in the same audit step or neither. Limit the search to 512 candidate exchanges per step. A failed search only rules out the candidates checked. Consider other splits only after block completion. Preserve training-day count, duration budget, phases and weekly target-muscle dose. Protect every other muscle's direct work and require equal total working sets in each corresponding week. Do not automatically remap protected lifts or explicit regional preferences. Require a lower peak dose and the proposed number of exposures in the exit week. Review the attempts and calendar before submitting a returned draft. If none qualify, keep the current plan. Split comparison uses the supplied draft as the baseline and cannot infer a missing alternative.

#### Reconstructing a week after a substitution

An approved draft can inherit an earlier substitution as the block progresses. When a generated roster differs from the reviewed baseline, check the preceding week of the same block for the exact replacement. Every new identity must be retained on the expected day and every other identity must match. Refuse a new exposure, an unexplained substitution, a protected change or a historical source.

Rebuild from the current week's reviewed counts. Recheck the original roster under the current contract, then require the identical substitution to pass the full exchange audit. Preserve generated exercise order. If replay fails, leave the generated week untouched and run the ordinary full-plan checks before offering any recommendation. Never copy the preceding week's dose or assume a failed search proves that a longer session is necessary.

#### Capped visits and ranked alternatives

If normal set moves and two-way exchanges fail, check unused eligible lifts on the receiving day. A capped exercise can share the target dose with a second movement. A new exposure must also pass spacing checks. Keep one direct exposure to the displaced muscle on its original day and restore all displaced sets to the same exercise elsewhere. Transfer sets from the busiest day, trimming a second existing target visit only when required to meet the new lift's minimum. Reject an incomplete exchange. Recheck the entire roster, joint and systemic fatigue, protected slots, recovery exclusions, calendar and session limits. Check up to 512 candidate combinations per step.

Use four matched weeks with consistent performed counts before proposing a frequency change. Retain the target's planned weekly progression and match the observed exit dose. For every other muscle, preserve at least the lowest direct count performed over those four weeks in each proposed week, in addition to the draft's dose. This guards against an underfilled draft. Stale history, changed workspace revision, poor recovery and low readiness hold the trial.

If the current split fits, keep it. Otherwise rank passing alternatives by the target's lowest peak daily sets in the exit week, then the largest minimum recovery margin above required hours across logged and planned intervals. Preserve supplied order for ties. Return source weeks, weekly working sets, daily target counts, edits, recovery margin, other passing summaries and refusal reasons. Review only. A ranking cannot establish a physiological optimum.

### Nine exercises and time fit

A nine-exercise session is acceptable when the work serves the program and fits its timing, recovery and equipment constraints. Nine is neither a quota nor a universal maximum. Preserve explicit exercise limits, split rules, phase requirements, warm-ups, transitions, rest and pairing permissions. Do not shorten rest or insert techniques just to fit. Evaluate every week including peak accumulation.

When the busiest day has nine exercises and a shorter alternative reduces that maximum, compare each muscle to the reference week's direct targets. Reject a compact alternative that turns any achieved target into a deficit. Extra sets elsewhere cannot compensate. Keep the shorter version eligible if the targets survive. An estimate exactly on the limit fits. An extra second fails. Missing timing evidence stays unknown.

Read sessionFit and directTargets in the weekly credit review. Each day reports exercise count, working sets, seconds and time fit. Compare weekly direct counts to whole-set preferences rounded to the nearest set, bounded below by the rounded-up hard minimum. A scaled preference of 14.003 means 14. A hard minimum of 14.003 requires 15. Missing exercise credits withhold deficit estimates. Gaps are advisory and do not authorize automatic set additions.

### Adaptive weekly review and rotation

Call reviewAdaptiveWeek without feedback to obtain the current plan, revision, completed week and per-muscle evidence. Return those exact identifiers with each report. The host reads the selected plan, saved daily readiness and engine clock. The caller cannot provide performance history through this method.

```js
const report = await call('reviewAdaptiveWeek', {})
const {planId, planRevision, weekId} = report
const decision = await call('reviewAdaptiveWeek', {feedback: [
  {planId, planRevision, weekId, target: 'direct.traps',
   recovery: 'adequate', discomfort: 'none', availableTime: true,
   wantsDoseExperiment: true}
]})
```

Replay finished sessions chronologically and reconcile receipts against storage. Use up to six consecutive completed weeks from the same productive phase. Refuse an active session, a partially resolved next week, a roster mismatch or inconsistent evidence. Count performed work. Compare each muscle's direct movements independently by slot, gym, equipment, attachment, load unit, method, effort target, rest and technique. A scheduled effort change resets plateau comparison. Assess hard misses against each exposure's own prescription, including approved below-range adjustments.

| Evidence | Decision |
|---|---|
| Improving performance | Maintain current volume and leave rep and load progression to the established exercise rules. |
| Mixed trend, a single decline or missing recovery evidence | Hold volume. Show the per-exercise evidence. |
| Pain | Request discomfort review and block increases. |
| Repeated comparable declines or repeated hard misses plus poor local recovery without discomfort | Review a one-set reduction. If it crosses the direct minimum or the floor is unknown, request recovery review instead. |
| Four stable comparable weeks, a plateau, confirmed time, good recovery, no discomfort, one requested experiment | Check continuous plan permissions, whole-roster stability, prior experiments and eligible unprotected isolation work at the completed block boundary. A one-set proposal still requires construction and time audits. |
| Current low readiness or evidence older than ten days | Withhold increases and rotation. Ten days is a provisional freshness rule. |
| Completed block, progressing priority with its goal met and explicit permission to rotate, one requested stalled muscle ready for more work | Require four comparable weeks for both. Propose one exchange for review against the original schedule. Hold priorities during recovery review or a competing trial request. |

Pass a proposed rotation through reviewPriorityOptions and show the actual time and volume tradeoffs. A muscle-level reduction is a review of one set in total. Do not remove one set from every overlapping exercise. Recommendations cannot edit plans or transfer historical loads.

### Acceptance and limits

- Test draft, choices, plan and cold replay with [credit-host.test.mjs](../rewrite-engine/credit-host.test.mjs). Test missing baselines, unmatched weeks, above-floor losses, technique accounting and action changes with [muscle-credit-review.test.mjs](../rewrite-engine/muscle-credit-review.test.mjs).
- Keep exercise choices stable through a productive block when the previous roster passes the new week's complete audit. A retained exercise's secondary movement grouping belongs to its original family. Removing only the family during a compact retry can create a false conflict. Maintain the normal audit for time, equipment, dose, groups and rest.
- For Optimize and Refresh, a coverage share derived during construction is an output. Repeat the original request at approval, compare the complete fingerprint and keep the calculated share in the saved recipe. Never bypass changed-review refusal.
- The proposed accounting and comparison do not automatically revise solver targets or apply adjustments. They do not infer an athlete's individual limits. The app still needs to present these differences, confirm edits, test independent Kotlin behavior and verify actual training outcomes. Keep the 100 incomplete local-fatigue profiles open.

## 2. Entry point and lifecycle map

The worker is transport only. `modules/generation-worker.js:executeGenerationTask` validates the operation, replaces the worker-local catalog from request data, installs loading/rest/gym settings, allocates IDs and calls the canonical engine. `generationReply` returns a typed error with code/message/recovery instead of swallowing a refusal. `modules/engine-api.js` is the public facade. `generation-runtime.js` manages transport; UI may not invent substitute training.

| User journey | Current source entry / owner | Required behavior |
|---|---|---|
| Recommend split | worker recommend_split → recommendNextSplitForShell | rank valid topology against schedule, goals, availability; explain feasibility |
| New standalone | worker program → generateNextProgramForShell → generateProgram | one normalized request, audited projected weeks |
| Refresh standalone | same entry with refreshSource; effectiveRefreshRequest | use saved effective split, preserve ownership, separately review before apply |
| New standard/custom cycle | worker cycle → generateNextCycleForShell | phase-specific request, actual predecessor exit for continuity, stable block IDs/calendar |
| Custom cycle | customCycleSpecs / customFutureCycleSpecs / requestForBlock | 2–8 blocks, ≤104 weeks in existing custom validator; explicit phase/days/split/lifts, no invented phase |
| Convert existing | worker convert_cycle → convertProgramToNextCycleForShell | preserve source/issued history; future previews distinct, verified migration |
| Restart/duplicate | repeatCycleOptions + conversion/generation + review/staging | new independent identities, week 1 start, original frozen; no accidental history or active-pointer migration |
| Forecast Refresh/Optimize | worker program with forecastPredecessor → generateForecastRefreshForShell | preceding staged executable exit; candidate enumeration, audited week coverage/dose, stable saved split |
| Optimize selected/current/remaining/all | reviewCompatibleProgramOptimization, reviewRemainingProgramRefresh, stageRemainingRefreshRevision | same programming authority as creation; preserve earlier/issued work and field ownership, selected scope, atomic group apply, no-op/version awareness |
| Adaptive preview | worker refresh_cycle → refreshAdaptiveCyclePreviews | preserve explicit future split and customization; re-evaluate only eligible previews |
| Cycle advance | worker advance_cycle → advanceNextCycleForShell | current boundary and actual history; approval when required; no early rollover |
| Auto Coach / Endless | autoCoachNextRoundSettings, queueAutoCoachNextRoundSettings, repeatCycleOptions, endlessWaveBoundary, generateNextBlockFromShellHistory | distinct preferences, explicit rollover/renewal, real completed evidence; replay dates and recover interruptions |
| Remove scheduled deload | reviewScheduledDeloadRemoval → stageScheduledDeloadRemoval | remove only eligible planned recovery, no consecutive duplicate deloads or shift of issued work |
| Session shortener | planShorterSession | 45/30/20 minutes, scoped to today's workout, protect anchors/issued work, don't silently change future plan |
| Post-workout set edit | reviewWeekPrescriptionEdit / stageWorkoutSetReview | only eligible future workouts, consent, atomic paired edits, preserve history |
| Swap/add/remove/manual edit | shell projection roster/field ownership helpers; program exercise options and manual-target surfaces | exact slot/week identity, verify equipment and safety, explicit scope, no orphaned superset |
| Issue, resume, log, undo, finish, edit history | workout-runtime, workout-history-adapter, live-autoregulation, history-contract, app storage | stable issue receipt, separate pending vs completed, idempotent finish, replay and undo within boundary |

Any additional caller (including import/export, cold reopen, repair, migration, desktop/mobile, offline, restore, synthetic tests, coaching and native) must be registered with its actual function, input/output, invariants, write set and tests. An unregistered caller is a certification blocker.

## 3. Programming pipeline: exact responsibility boundaries

Current source: `generate.js:generateProgram` → normalize → phase policy → capacity sizing → muscle/strength claims → provisional allocation and topology → realize actual strength anchors → reallocate remaining dose using anchor events → realize sessions → bounded repairs → audit → explainability → validation. Its retry removes station-spread preference only on TIME_LIMIT, not safety constraints. `capacity-generation.js` and `generation-recovery.js` own deterministic capacity retries; keep the original requested time band separately from the effective fallback.

### 3.1 Inputs and normalization

`prescription.js:normalizeRequest`, `app-shell-adapter.js:shellConfigToNextRequest`, domain-contracts and config are schema authorities. Record explicit vs default vs historical vs inferred values. Validate units, exact split identifiers, weekday ordering, positive weeks, goal, muscle priorities, experience, preferred/locked split, time bands, allowable equipment, custom exercise catalog, bodyweight and superset restrictions, barbell cap, load inventory, lift priorities/frequency/variants, response and progression preferences. Reject invalid/unknown inputs instead of coercing to a plausible unrelated goal. No stale request can change the saved split on a same-phase Refresh. Support both ULPPL and PPLUL distinctly. Preserve user-selected pressing variants (including incline/flat alternative to OHP), excluded deadlift/OHP, optional third exposure, and per-day lower-day triceps preference. Distinguish optional maintenance default from explicit reduced target; no silent priority promotion.

Existing time band inputs: s20 0–20, s40 20–40, s60 40–60, s90 60–90, s120 90–120, s120p 120–150 minutes. Upper limit is a hard constraint; minimum is a productive-use preference, not a quota. Experience capacity multiplier .75 novice / .9 intermediate / 1 advanced; exercise cap 6/8/12. Phase and response also affect capacity. Predecessor-verified strength continuity may retain variety multiplier 1 rather than .78. Full-body structural exercise floor is three, others ordinarily two, with explicit micro-session exceptions. Do not round these into a false promise of minimum elapsed time.

### 3.2 Phase policy (actual current constants, not a new recommendation)

| Phase | Accessory volume multiplier | Strength volume multiplier | Session complexity multiplier | RIR shift accessory/strength | Technique budget |
|---|---:|---:|---:|---|---:|
| Foundation | .82 | .82 | .80 | +1/+1 | 0 |
| Hypertrophy accumulation | 1 | .90 | 1 | 0/0 | 2 |
| Mixed accumulation | .96 | 1 | .95 | 0/0 | 1 |
| Strength accumulation | .80 | .96 | .78 | +1/0 | 0 |
| Intensification | .72 | .86 | .76 | +1/+1 | 0 |
| Peak | .40 | .78 | .50 | +2/−1 | 0 |
| Maintenance | .62 | .66 | .68 | +1/+1 | 0 |
| Recovery | .55 | .58 | .55 | +2/+2 | 0 |

Owner: phase-policy.js. These factors are used in base generation and phase retargeting, NOT an instruction to multiply already projected weeks again. A phase change modifies goal, reps, specificity, intensity, effort, recovery and sets independently. Document and test every modifier, including the weekModifier schedule in simulation.js. Do not equate strength accumulation with a final-week peak. A peak starts below strength exit then progressively reduces useful work; maintain lift practice, reduce fatigue and avoid needless single-set fragmentation. Recovery policy must not create two consecutive accidental deloads. Exact current focused fixture benchmark 71 strength exit → 60/54/49 peak remains a required regression until a deliberate, evidence-backed spec change is approved.

### 3.3 Split, lift claims, exercise selection and ordering

Owners: topology, allocator, strength realization, semantic graph, catalog, ranking, exercise-economy, functional/arm coverage, setup economy, sequence. Define feasible split families by frequency and intent; a fixed split must survive all weeks and same-phase operations; adaptive between-phase split changes require permission and comparison. Match days by actual intent/ordinal/calendar rather than array position. Explicit lift priority/frequency/secondary variant outranks optional hypertrophy selections. Reserve appropriate time/rest for anchors; count actual anchor contribution before allocating residual hypertrophy work. Exercise selection filters unknown/avoided/unavailable equipment/bodyweight/barbell limits/injury constraints first; then eligible movement/role, target muscle/region, specificity, stability, fatigue, skill, overlap, preference, retained roster, time, station/setup and recovery. Record ranking components and deterministic tie break (stable candidate identity/seed); don't choose a duplicate stimulus merely to fill a slot. Rank substitutions on semantic compatibility but never transfer unrelated loads or histories.

Verify muscle patterns across the week (horizontal/vertical pull, press angle, knee flexion/extension/hinge, calf, core, shoulder/arm work), not just label. Separate lats and upper back. Keep biceps curls and hammer emphasis separated when authored, retain reverse curl finisher, avoid unnecessary duplicated or conflicting exercises. Supersets only if allowed and physiologically compatible; maintain pair linkage or retire both links transactionally; don't hide advanced technique extensions as regular sets. Authored exercise order, retained identity, and user-selected variants cannot be overwritten by a ranking score.

### 3.4 Volume and set allocation

Owners: prescription, allocator, events, ledgers, public-mev, realizer-dose-ledger, dose-reconciliation, volume-repair, weekly-recovery. For each muscle publish MEV/minimum, preferred/MAV, upper/MRV and separate direct minimum/preferred; record experience, phase, focus/reduced, response, exercise contribution and capacity effects. Sum fractional credit as actual positive working sets × catalog credit; direct work counts only the defined direct credit, with separate regional mapping. Do not add warmups, skipped sets, or technique extensions into straight working-set totals. Produce ledger from canonical set events and exact week roster, including custom catalog. Estimate clock from actual sets/reps/rest, setup and supersets; validate each day's cap. Do not cap volume solely to fit a generic template if established productive work fits.

Stage: allocate after reserved strength → choose realized exercises and initial integer doses → reconcile ledger deficits → apply week projection once → audit actual week → apply bounded, engine-owned repairs only → rederive ledger and clock → final audit. Prefer productive second/third sets to one-set proliferation; same-muscle dose-neutral trade before adding work; explicit final peak/recovery exceptions only when they have a fatigue purpose. Do not silently cut a focused muscle just because indirect pressing/pulling credit meets a generic floor. Preserve strong direct triceps and biceps doses, traps/forearms focus, and independent hamstring/quadriceps balance. Measure before/after absolute sets and regional ratios, exercise coverage and time for every week. Current continuity guard: large verified ≥130-set predecessor with ≥5 capable days and ordinary recovery uses 60% floor when all caps ≥90 minutes (55% for ≥60), otherwise ordinary 70% below 68 sets, or max(ceil(67×.70),ceil(prior×.50)); inspect exact implementation for boundary qualifications. This is a minimum safety guard, not ideal programming. Soft useful carryover is distinct. No lower floor because a new candidate fails. Unachievable target must return structured evidence and feasible alternatives.

### 3.5 Reps, RIR, rest, week projection, progression method

Current authority realizer-prescriptions.js. For primary/secondary strength, preferred strength reps (fallback 4–8) with phase biases: hypertrophy primary cap 6 or 8 depending fatigue, secondary cap 10, practical bounds; lower phase primary 2–5/secondary 3–6 subject to exercise bounds; peak primary 1–3/secondary 2–4 subject to exercise bounds. Accessory preferred hypertrophy range or compound 6–12 / isolation 10–20. Roles are realized from actual compound/isolation identity. Base strength RIR 2–3, compound 1–2, isolation 0–2, plus phase shifts and bounds; novice compound floor 2; projected effort 0–6. Actual code uses capped endpoints and valid ordered range, not blindly target failure. Base rest primary 240s, secondary 180s, compound 150s, isolation 90s; approved overrides/rest scaling must agree in clock and timer. `progressive_rir_v1` changes eligible engine-owned accessory RIR by set ordinal, never manual/strength rows. Supported progression styles: auto, double, dynamic, ladder, linear, wave, e1rm; selection based on phase, experience, exercise, role, block length and requested style. Explain chosen style and any fallback. No unsupported style or stale display style.

simulation.js: `prescriptionForSimulationWeek` applies role-specific week modifiers, allocates integer sets via floor/remainder with stable ordering (anchors fixed during strength/mixed, minimum 2; others minimum 1; working-set cap respected); peak prefers productive pairs via dose-neutral exchange. Clamp reps/RIR, choose weekly style, prune techniques, recalculate time. Recovery week is separate. Shell projection saves each week cell once; the simulation/preview/workout/Plan/Program/volume comparison must read the same resolved values. Re-projection must not replace deliberate edits or reapply taper. Exact per-week modifiers and every alternative require formula-table extraction + tests; see §8.

### 3.6 Load choice and set-level runtime

Owners: performance, workout-history-adapter, history-contract, loading, percentage-protocols, progression-style, workout-runtime, workout-replay, live-autoregulation, machine-instances, semantic graph. Resolve current scoped exercise and equipment; canonicalize units/inventory, bar/smith weight, plate pairs, dumbbell increments, machine A/B, cable attachment and settings. Preserve historical load in original unit and convert once. Select last verified positional work-set history with compatible program/slot, prescription, machine/gym and date; skipped positions remain skipped (not shifted). Explicit assignment may identify old unlabelled machine history; never assume another machine is same. Eligible semantic starting reference is an explicitly explained transfer, not a fabricated PR or history. No reference → safe user-entered/calibration baseline, never arbitrary progression.

`nextWorkoutSuggestionForShell` / `represcribeForWeek` / `nextWorkoutSuggestionFromPerformedShell` → `evaluateWorkoutProgression` / `progressionSetTargets` → `buildRuntimeSetTargets`: distinguish planned range, issued target, actual completed rep/load/RIR, pending advice and approved changes. Double progression only increases load after earned criteria and available increment; dynamic/ladder/wave/linear/e1rm use their exact policy and tested decision tables. Below-range correction uses verified actual evidence and safe inventory; no random drop, no max-rep suggestion after dropping weight without rationale, no unearned increased target on resume. History-derived e1RM is a projection, not measured one-rep record. Percentage schemes use training max/tier/day/phase/week, adapt set budget, approved mixed-load top/backoff receipt. Loading resolver snaps to physical realizability, uses exact next increment, bounded plate inventory search; never invent a fractional plate or below-machine minimum. No advice for wrong exercise or stale slot. Test 38.5/159.5, min DB, kg/lb, bar weight, plate inventory extremes and history gaps.

Issued work is a receipt; remaining rows may only reconcile pending fields via `reconcilePendingRepTargets`, `reconcileSurplusWorkingRows`, `repairUnearnedIssuedIncrease`, `refreshPendingSetTargets`; protect completed and user-owned values. Live autoregulation needs verified triggering set, consent/settings, bounded adjustment and explicit rollback; no ghost adjustments after undo/reopen. Advanced techniques have canonical base-set identity, generated extensions/rest, and separate logged row semantics; myorep/drop load uses last completed base set, descending drops, no orphaned technique on uncheck. Long-length partials explicitly supported/verified or documented unsupported. Timer and UI read actual rest/rows. A shortened workout or user-added exercise never rewrites the full future plan implicitly.

## 4. Cycle and Optimize candidate protocol

Use a single transaction: freeze source/program/cycle/history/config/gym/ownership snapshot → resolve actual predecessor exit (or observed activated block) → enumerate lawful candidates (authored capacity, canonical adaptive phase transition, compatible matched roster; fixed-roster retarget only where feasible) → audit base → materialize all weeks → reconcile productive carryover and phase coverage → validate each week → rank only lawful finalists → show exact diff and reason → explicit accept/apply atomically → compare stored readback → scoped undo. Review and apply consume the same candidate fingerprint; on source/version/issued-state change refuse and re-review, never silently rebuild. Retention selected by stable day/slot/exercise ID, not display name or array position. Preview no-op must converge and disappear after successful application; new current-version programs must not offer fictitious upgrades. Distinguish Optimize from Refresh, copy, restart, advance and measured adaptation; each has an explicit mutation scope and consent boundary.

Current rank uses `scoreFinalizedStrengthCandidate` and `selectRealizedStrengthCandidate`, actual worst-week coverage/practice, focused/supporting regional carryover, useful time and continuity. `preservesFocusedForecastDose` is currently reference-candidate protection, capped at preferred targets. Improvement needed: compare all lawful candidates against source-established productive targets bounded by phase/recovery, not just the first; enforce direct-dose eligibility before expensive search where provable. Never rank by total sets alone. Do not discard an eligible stronger candidate based on heuristic timing; prune only when provably ineligible or dominated under the same contract.

Peak: current forecast entry cap .85 of actual preceding exit; minimum and monotone/final taper check in `reviewForecastExecutableWeeks`. Multi-week retained accessory projection once; audit reductions, pairs, focused work, and coverage. Prefer retaining useful paired work; if a later peak needs more fatigue reduction, choose audited low-value redundancy removal or explicit intentional small-dose taper instead of random single sets. Consolidation itself is dose-neutral. Peak/strength-specific constraints remain authoritative across creation, refresh, Optimize, adaptive preview, and conversion.

## 5. State, mutation and recovery contract

Every write transaction has an ID, source revision/fingerprint, engine/schema/catalog versions, request seed, operation, target scope, per-field owner, expected old values, candidate changes, reason codes, measured provenance, audit evidence and postcondition. Read models are pure. No direct mutation of a shared object across blocks/copies, no cross-cycle IDs, no stale calendar pointers. User edits to schedule, manual targets, exercise swaps, finisher, supersets, sets/reps/RIR/rest/load, missed sessions, added sets, training maxes, equipment, deload and block/cycle preferences have an explicit write whitelist; issue state prevents retroactive changes. Imports/migrations validate schema and ownership; preserve historical references; unsupported records fail closed or migrate losslessly with a report. Persist atomically (including active program, cycle index, preview links and undo) and verify cold reload. Replays must preserve history, load continuity, time, results and receipts; restore/undo may not resurrect stale advice or overwrite newly issued work. Distinguish calendar missed/rescheduled/rest days and expected week vs actual completed work; no phantom workout completion.

## 6. Full engine module accountability inventory

The reviewed manifest lists 76 canonical runtime modules. This inventory groups **every manifest entry** by its intended responsibility; exact call edges and all field writes must be proven in the executable inventory (§8), not inferred from filenames alone. Paths below are relative to modules/next-engine/.

| Responsibility group | Modules |
|---|---|
| Schema / policy / request | config, domain-contracts, prescription, phase-policy, capacity-policy, focus-intent, method-policy |
| Catalog / exercise identity & choice | exercise-db, extended-exercise-catalog, semantic-exercise-graph, exercise-selection-intelligence, exercise-economy, shell-equipment, setup-economy |
| Allocation / topology / candidate generation | generate, allocator, topology, engine-context, candidate-optimization, capacity-generation, generation-recovery |
| Session realization | realizer, realizer-strength, realizer-hypertrophy, realizer-ranking, realizer-prescriptions, realizer-session-builder, realizer-sequence, realizer-time-budget, realizer-math, realizer-pairing |
| Realization repair and coverage | realizer-arm-repair, realizer-capacity-repair, realizer-dose-ledger, realizer-dose-repair, realizer-fragment-repair, realizer-public-dose-repair, realizer-structure-repair, arm-coverage, functional-coverage, functional-coverage-repair |
| Dose / recovery / audit / explanation | events, ledgers, public-mev, dose-reconciliation, volume-repair, arbiter, weekly-recovery, recovery-realization, recovery, explainability, techniques |
| Phase / cycle / projection / refresh | cycles, phase-transition, cycle-runtime-adapter, adaptive-cycle-upgrade, simulation, app-shell-adapter, shell-projection, program-refresh-review, session-shortening |
| History / performance / adaptation / loading | history, history-contract, workout-history-adapter, workout-replay, workout-runtime, progression-style, performance, loading, percentage-protocols, live-autoregulation, machine-instances, athlete-response, observed-volume-response, response, coach-regression |

External adapters: engine-api, generation-worker/runtime, engine-shell, training-domain/programs/history-import, app-storage-ownership, App, program-review/surfaces, cycle-plan-surfaces, auto-coach-surfaces, cycle-setup-drafts, program-duration/volume/load-wave/manual-targets/training-maxes, workout-context/session-controls/machine-runtime/readiness/PR, history-editor, import/share/restore. Inventory every direct or indirect writer here too. UI owns presentation and user intent, not training logic.

## 7. Performance architecture and proposed budgets

Measure unmodified baseline and exact candidate using the same input/catalog/seed/actual predecessor, same hardware and alternating order. Report cold/warm median and p95 over ≥10 paired runs (more for p95), max, sample count, deterministic output hashes, failure/refusal rate, stage timing, candidate count, audit count, projection count, allocations and memory. Measure worker, end-to-end mobile UI, and slower Android/native hardware separately. No comparison that substitutes early terminal refusal for successful optimization. No global state caches; immutable request-local catalog/prescriptions/audit inputs, stable fingerprinted memoization only when all semantic inputs equal; cache results not partial decisions, invalidate on history/ownership/config/equipment changes. Avoid repeatedly building catalogs, resolving the same week or auditing an identical proposal. Pre-filter impossible static topology/exposure/equipment candidates; use bounded deterministic beam/shortlist, safe pruning and audit every materialized finalist. If time cap hit, return the best fully audited lawful candidate or typed refusal, never unaudited output. Keep worker isolated; cancel stale request, no stale results applied; observable progress for lengthy operations, no UI thread blockage.

Proposed acceptance budgets (engineering targets, not claims): normal warm standalone ≤150 ms median / ≤300 ms p95; fixed/Auto Coach cycle ≤1 s / ≤2 s; focused 18-week cycle ≤1 s / ≤2 s; saved phase forecast ≤500 ms / ≤1 s; complete difficult multi-block Optimize ≤2 s median / ≤5 s p95 on CI reference, investigate >5 s; mobile interaction feedback within 100 ms, no long main-thread computation, responsive cancellation. No >10% material paired median regression for equivalent correct outputs without written reason and explicit mitigation; complex quality-improving differences need documented tradeoff rather than hiding speed. Constrain candidate and repair budgets explicitly; instrument all fallback loops; never weaken a correctness check to reach time targets.

Actual run 46968885251 (two paired warm samples, not p95): focused saved strength 271.5 ms old → 1624 ms new, fixed 482.5→480.5, Auto Coach 502→458, focused cycle 567→600.5, peak forecast 74→152. Candidate diagnostics strength authored build/review 53/201 ms; canonical 139/278; matched roster 25/1104, rejected on focused dose. Investigate expensive review, early provable focused ineligibility and reuse exact projection/audit work; never assume faster from different runner comparisons. Previous run 46966688971 showed standalone single-set rows 8→0, fixed peak 18→8, focused saved strength 4→0, focused saved peak 12→6. Fresh focused strength 354→364 sets over five weeks; old saved-strength 379→364, final 71 unchanged, final biceps/triceps/traps/forearms 6/6/4/5→7/6/5/5. Not universally superior: some earlier accessory dose declined, forecast latency regressed. Actual legacy 137→83/83/83/83 and mixed 79→65/64/62/59 are synthetic fixtures, not user backup certification.

## 8. Implementation and certification plan — no unidentified decisions

**S0 — freeze / inventory.** Establish exact baseline and candidate revisions. Produce generated AST/import/call graph of all 76 runtime modules and all public/exported and internal selection/mutation functions; include dynamic dispatch, worker operations, persistence writers, native equivalents, all phase and week rules, caps/floors/weights/ties/retries, and read-model consumers. Enumerate every writer of exercise ID, role, sets, reps, RIR, rest, progression, load, technique, superset, calendar, history and identity; annotate source file/function/line, caller, conditions/formula, inputs, output, owner, provenance, maximum work, expected error, and test IDs. A changed module/decision without owner/fixture fails CI. No filename inference or regex-only inventory considered complete.

**S1 — canonical math and policy tables.** Extract executable rule tables for every phase/week, experience/priority/response, split, role, set/rep/RIR/rest, every progression action and load source, technique, time estimator, direct/fractional and region credit. Verify numerical edge cases with property/metamorphic tests; assert immutable inputs, exact units, rounding, monotonicity, safe ranges and deterministic seed/tie. Compare generated read models against independently calculated expected ledger/time. Preserve valid golden outputs; any changed golden requires reviewed explanation and actual quality evidence.

**S2 — generation and selection.** Map full search topology, candidate order/score and fallback limits. Resolve repeated projection and static retarget costs; prove safe pruning equivalence; instrument each stage. Verify same request/seed identical on cold/warm and independent transactions, all legal goals/splits/day counts/time tiers/equipment/preferences/response, invalid combinations fail with reason. Assert every executable week, not just first/base. Compare direct muscles and lats/upper back independently, focused/reduced, anchor exposures, time, movement coverage, fragmentation, week-to-week and phase-to-phase dose. Do not lower standards to obtain pass.

**S3 — transitions / optimization.** Unify creation, custom/standard/Endless/Auto Coach, conversion, refresh/Optimize/restart/duplicate/advance on same reviewed executor. Test legacy mixed and 137-set high-volume, focused 10/5/3 ULPPL and PPLUL, both 10-week blocks, 60/90/120+ minutes, no supersets, retained finisher, manual prescriptions, selected vs whole cycle, repeated no-op, current/finished/future/issued, cold reopen and failure/retry. Preserve current 83-set minimum and focused 71 exit; peak 60/54/49 benchmark still open. Verify actual user-shaped (anonymized) histories and avoid claims about real backup not replayed.

**S4 — runtime / progression / state.** Decision-table coverage every progression method with earned increase/hold/decrease/invalid/insufficient data, exact rep/RIR/load targets, independent day/slot, sparse/skip/added/partial, changed rep range, units/inventory, machines, approved percentage, technique base/rest, autoregulation on/off/rollback, session shorten, live timer, history edit, imported/replayed/restore, issue/finish atomicity. Assert completed rows immutable, no stale suggestions, no random PR. Test every command and cancellation with failpoint before/after write, repeated apply and cold recovery. Race test changes during asynchronous review.

**S5 — quality and performance differential.** Run exact-tree old/new worker benchmark, ≥10 alternating paired runs, p95 and deterministic outputs. Include broad scenario matrix, focused, migrated defective/large, real saved review/apply, no-op, complete cycle Optimize and independent candidate stage timings. Test desktop/mobile browser UI with real cold persisted state and full interaction, offline, accessibility, dark/light, 320/390/900 width; compare actual Plan/Program/Today same week and volume comparison. Include all source, generation, adaptation, quality, independent engine, core, phone/offline, release integrity and hosted-candidate checks as applicable without deploying production. Require all relevant checks at identical head, no skips mistaken for passes. Keep draft while staging verification artifacts; do not release automatically.

**S6 — native Kotlin parity then superiority.** Port verified rule tables, types and transactions to Kotlin only; no hidden JS fallback. Run identical fixture JSON, golden decisions, weekly rows, load and history replays; compare by normalized stable identity, not UI label. Match engine behavior and safety first; then optimize native execution and Compose Material 3 Expressive UI. Complete onboarding → plan → workout issue/log/complete → history → Optimize/Auto Coach/restart and cold reopen before APK. APK/AAB/submission remain frozen until explicit release gate approval.

### Required decision record schema (one per rule/branch)

```json
{
  "id": "stable-rule-id",
  "authority": {"module": "file", "function": "symbol", "revision": "sha"},
  "operation": "create|refresh|advance|issue|log|edit|restore|...",
  "reads": ["typed field and provenance"],
  "writes": ["field, owner, scope"],
  "condition": "executable predicate reference",
  "rule": "formula/rank/tie-break/allowed fallback",
  "budget": "maximum candidates/iterations; measured cost",
  "invariants": ["hard bounds and ownership"],
  "errors": ["typed refusal with recovery"],
  "fixtures": ["positive, boundary, negative, replay, parity test IDs"],
  "verification": "mapped|implemented|tested|certified"
}
```

Every reachable branch must have test evidence or explicit impossibility proof. Required coverage is decisions and mutation edges, not line percentage alone. CI detects missing rule IDs, schema changes, writes outside ownership allowlist, unreachable or duplicate rules, unbounded loops, changed policy without approved fixture update. Keep a versioned manifest and provenance trace for every actual plan. No undocumented default or fallback. A failed rule must map to actionable issue, owner and exact reproducible case.

## 9. Open evidence / decisions (blockers, not hidden assumptions)

- Latest exact revision b36e34e: all 7 browser shards and 3 programming audits passed; integration 139/140. Focused peak 60/55/52 vs 60/54/49; almost all surviving accessories at two sets, so further trim needs intentional fatigue/coverage trade, not blind set deletion. Preserve the current regression.
- Focused matched-roster forecast spends ~1.1s in review and loses eligibility; investigate actual inner stage timing and lawful prechecks. Do not treat cross-run speed difference as controlled proof.
- All-week quality on high-volume migrated cases beyond minimum (regional balance, direct work, soft time utilization) needs comparison; 83 is floor, not optimum. No certification of actual user data without replay.
- Complete numeric rule extraction, all mutation/call-site graph, ownership whitelist, every progression branch, exact adaptation thresholds, all recovery/technique branches, UI persistence and Kotlin parity remain to be verified. This is a comprehensive specification and explicit inventory, not a claim that every private helper is already understood.
- Release identity/hashes must be regenerated only after candidate certification, then reverify identical-head full gates. Draft checks which skip independent/core/phone/release jobs are not full production certification. Retain release freeze.

## 10. Definition of done

Zero known reproducible correctness, ownership, volume-collapse, retention, taper or performance blockers. Every decision and mutation registered, explained and tested; all relevant acceptance tests pass at exact candidate commit; independent actual-week differential and repeatable performance comparison with no unapproved tradeoff; verified real mobile persistence, no hidden fallback, no duplicate authority; documented parity plan for Kotlin. Publish final old/new evidence including regressions, not just improvements. Obtain explicit release decision separately. Until then this is an engineering draft, not a production release.


## S7 — construction-first strength authority (priority revision, 2026-12-02)

User direction: the original application generated complete strength programs without the current repair burden. Stop treating accumulated post-generation fixes as the target architecture. Preserve verified behavior and protections, but make generation satisfy programming intent from the start.

Current authority chain: capacity-generation/generateProgram → transition or static retarget → protectStrengthEntry / repairAuthoredStrengthCoverage → repairProductivePhaseCoverage → shell projection / reconcileShellWeekDose / enforceShellWeekCapacity / rounded entry restore → consolidateGeneratedAccessoryPairs → optional base volume repair → rebalanceFocusedStrengthEntry → preserveStrengthWeekContinuity → further direct accessory pairing → executable review → score / focused eligibility. The matched candidate spends 863ms in week continuity and 507ms in fresh finalization in measured CI; neither entry rebalancing nor whole-block regional repair explains that fixture. An ineligible candidate consumes most of the search. Do not remove it by identity or assume legacy output is the correct physiological target.

Construction contract v1 (5c12194, 9462bdfe, 9ce075bc): extract existing floor, carryover preference, phase prescriptions, regional target creation, independent direct and fractional targets, actual prior ledger, and day soft-minimum authority to strength-construction-contract.js. Existing continuity and public volume target readers delegate to it. Authored strength capacity determines large carryover classification before selecting a candidate. All existing formulas/thresholds remain unchanged. The contract is request-local and read-only by caller convention, no mutation of actual prior evidence. This is a foundation, NOT a completed new allocator. Do not claim repair elimination yet.

Target pipeline:
1. Normalize intent and actual predecessor once; freeze effective request, catalog, equipment, recovery, split, explicit preference and protected identity constraints.
2. Establish per-week hard bounds versus productive soft targets before selecting the roster. Distinguish muscle direct/fractional and public regions; physical sets are not the sum of fractional credits. Separate expected taper from an unexplained strength cliff.
3. Reserve requested lift exposures and full rest, then required productive movement coverage. Retain authored/issued/manual/history boundaries as immutable. Allocate meaningful direct accessories rather than one-set filler; use compatible movements and existing paired structure when beneficial.
4. Solve bounded integer dose allocation on a stable roster with exact executable per-day time and weekly dose evidence. Build weeks from planned curves, not repeated independent reconstruction. Use explicit deterministic scoring and typed infeasibility; no hidden quota, no arbitrary cap on search, no invented history. Shared objective and acceptance criteria for generation, custom/fixed cycles, Auto, Optimize and Refresh; distinct apply/ownership scopes.
5. Materialize once for each lawful finalist; audit complete executable weeks and protected fields. Repair only enumerated exceptions, return typed refusal if genuinely infeasible. Measure correction count, audit calls, candidate projections, elapsed cold/warm latency and memory alongside programming quality. Candidate dominance allowed only with exact proof; no heuristic rejection of useful programs.
6. Compare old/current/new under identical normalized inputs, actual predecessor and saved manual/retention fixtures. Assert stable split, bench/squat practice including incline and optional third exposure, no unrequested lifts, no accidental volume cliffs, direct-work quality, phase taper, actual time caps, recovery, identity, history and deterministic reload. Every mutation-path test needs an accepted positive control. Existing exact taper goldens remain active until evidence-supported explicit policy decision, not silently rebaselined.

Next implementation slices: pure construction intent and per-week target fixture; pre-roster claim reservation; canonical integer dose allocation for strength with exact time/ledger deltas; run in isolated shadow mode on actual executable fixture matrices; promote only after quality and performance acceptance, then retire overlapping repair authorities one at a time with explicit decision inventory and equivalence. Never add another hidden production repair layer. Release and Kotlin parity remain gated.


### S7.1 — first construction-first shadow experiment (9f5bc52, 9faeb85, 95c3fed)

Important discovery: generate.js already reserves actual strength anchors and recomputes residual dose before realization. Reuse that existing architecture rather than build a competing generator. Opt-in strengthConstructionPrior is a reviewed planned predecessor snapshot, not completed training; generateProgramOnce derives the construction contract from effective request and forwards it to both provisional and actual-anchor allocation. The allocator keeps existing hard claims and mandatory floor reservations, then reserves feasible predecessor-aware soft fractional/direct dose before optional marginal bidding and accessory selection. Priority-weighted score = PRIORITY_UTILITY × (fractional gap + 2 × direct gap); direct gap only for existing small-muscle direct allocation policy. Every award consumes the existing minute/fatigue pressure state and obeys combined upper limit; no ordinary front-delt or maintenance filler. Deterministic muscle-name tie break. This initial experiment uses existing approximate weekly minute budget; per-day exact time, movement coverage and weekly audit remain the downstream truth. No normal caller opts in, no production activation, no claim of improvement yet.

The adaptation differential now measures both ordinary and experimental generation on identical requests and actual predecessor across five scenarios. Project each into real shell cells with no shell finalization, then read every week and record full exercise roster, actual sets, muscle and region ledgers, floor and focus deficits, single-set accessory counts, time overruns and independent audit; record reservation count and elapsed generation/readback time. Require same split, no predecessor mutation, no accidental ordinary opt-in, all five observations. Passing-before-repair count is diagnostic, not production certification. If results are inferior, fix the construction objective/allocator, not the tests or add another corrective pass. Next: implement per-day integer weekly set solution and compare to fully finalized reference as well as unrepaired ordinary generation; preserve retained identities and verify actual mutation paths before enabling anything.

Prior exact-head 2c56169 adaptation passed ten full rebalancing comparisons (five changed inputs), four whole-block repairs (two changed), and ten strength continuity comparisons (five changed). Underfilled continuity 60/90/120 ms 870→765, 1325→1091, 1580→1316; PPLUL 1265→1061; UL 591→502. Rebalancing 61→30,142→57,185→64,144→52,43→13. These are single-case diagnostic timings; worker ten-pair warm ratios fixed .877, Auto .909, focused cycle .933, standalone1.072, strength refresh1.114, forecast1.879, focused strength4.717, peak2.563. Progress but remaining regression not acceptable. Existing taper assertions unchanged. Release frozen.


### S7.2 — prospective integer week construction, isolated 26ce150 / ecbac3b / 697363c

The shadow solver starts from the existing weekly simulation on a selected stable roster. Anchors, other non-accessory roles, rest, reps, RIR, progression, technique, pairs and identity remain unchanged. Initial accessory counts are min(2, simulated sets), except technique rows which remain fixed. Award integer sets toward actual prior-aware direct/fractional and independent regional targets using the exact session clock and complete ordered event/region ledger; eligible row caps bounded by original simulated sets (or a meaningful second set), working-set cap and experience/volume policy. Physical target max(original projected weekly sets, continuity floor) is a ceiling on discretionary awards, not a command to add filler. Rank weighted dose-gap improvement first, ordinary productive dose second, second-set preference and actual incremental clock cost last; stable existing order breaks ties. Stop on exhausted productive options, never force more sets to fill time. Independently audit every planned week, reject time/floor/recovery violations and audit failures explicitly. This is a deliberately conservative feasibility prototype, not a complete constrained optimizer: it cannot change roster or exceed the initial curve caps, so may refuse even where a better construction exists. It currently recomputes complete ledgers for trial evidence; do not claim speed improvement until measured. Next optimize with exact day/row contributions and validate against full ledger, expand bounded choices only using measured deficits.

Opt-in fifth argument to shell converter allows complete valid prospective strength weeks only for auto non-percent programs, with exact roster/non-set field equality and immutable strength/technique sets; default and recovery projection remain unchanged. No real caller activates it. Shadow tests compare every proposed week with existing fully finalized strength reference, independently re-read the selected cells and full audit for accepted materialization. This path does not modify saved programs, history or overrides. Test rejection and missing/invalid cases independently before any production promotion. Current ebf6028 verification must finish before integration. No taper golden or release gate relaxed.


### S7.3 — first verified pre-roster construction evidence, ebf6028

Actual unrepaired work weeks, same effective requests and predecessor (46985484425 adaptation passed):
| scenario | ordinary sets W1–W5 | construction sets W1–W5 | final focused gap old→new | final one-set accessories old→new |
|---|---|---|---|---|
| ULPPL 60 | 58/57/55/51/49 | 59/58/55/53/49 | 4.375→4.5 | 4→3 |
| ULPPL 90 | 63/60/58/55/52 | 68/65/63/59/57 | 9→3.5 | 3→4 |
| ULPPL 120 | 62/59/57/54/51 | 71/69/65/63/58 | 11.7→8.45 | 3→4 |
| PPLUL 90 | 62/61/58/55/53 | 67/65/62/58/56 | 8→5.5 | 2→3 |
| UL 90 | 59/57/55/52/50 | 61/58/56/53/50 | 8.675→5.675 | 2→3 |

All 25 construction weeks passed independent audit, hard physical floor and exact time cap before shell repair; ordinary compact final week required repair. Existing construction contract equality checks and mutation differential passed. This is not full equivalence to finalized strength: remaining focused deficit and single-set fragmentation are real, and the modeled hard floor (47–49) is not sufficient evidence of preferred dose. Do not promote this experiment on audit pass alone. Compare with fully finalized reference and use productive multi-set visits; assess whether late strength curve should retain more accessory volume instead of premature taper, with explicit phase policy and recovery constraints. Do not tune to fixture counts. Preload mismatch B1035 from new dependency: update graph order and offline list in isolated commits 2cfbadc / 6f7fb12; final build hashes/cache identity deliberately remain unfinalized until release acceptance. Integer construction trial optimization d95b5cd precomputes static credits, sums in exact existing ordered set/row order, never adds rounded deltas; independent full event/region equality final gate and verifyEveryTrial positive checks. 79ac299 adds deterministic full trial equality and invalid/modified-rest/manual refusal controls. New integer solver and dependency fixes still require exact-head execution.


### S7.4 — shadow productive strength continuity curve

Existing strength base policy applies a volumeMultiplier of .80, then simulation further scales accessories .92→.72 while strength anchor factor goes 1→.92. This is intentional in the old phase curve, but actual S7.3 evidence shows late focused dose and productive multi-set visits can suffer. Do not change the production phase default or assert the full historical reduction is caused solely by those multipliers.

Isolated f8d4cba adds a separately named prospective solver alternative: productive_continuity (only non-minimalist with response capacity ≥.9). Work budget max(reference sets, hard floor, existing carryover preference). For an eligible stable-roster accessory with direct credit to an unreduced productive muscle, cap at max(projected count, meaningful second set, originally selected base count), bounded by the existing working-set and volume caps; no new arbitrary prescription maximum. Keep barbell accessory starting dose fixed in this alternative. Each award must still independently improve continuity or ordinary preferred dose, stay within exact session time and weekly muscle/region ceilings; focused direct second-set benefit is explicitly weighted before selection. Final audit, hard floor and recovery non-regression remain required. Original reference_bounded solver is unchanged apart from diagnostic labels/single-count readout. This is a comparison experiment, not an approved new phase curve, and cannot guarantee a feasible solution.

c421f62 compares both curves on the same actual predecessor, generated roster and full finalized reference; full ordered ledger parity on every trial and real shell readback for passing constructed blocks. Assert minimalist and recovery-limited requests fall back to reference_bounded. Measure every week, including deficits, fragmentation, clock, strength anchor retention and refusal reasons. All release gates frozen. Current 87a6918 exact-head workflow 46986615209 must complete before isolated changes can advance; no results for the new integer solver yet.


### S7.5 — verified integer feasibility is not quality acceptance

87a6918 / 46986615209 adaptation passed, including every-trial exact ordered ledger, deterministic equality, invalid/manual/rest guards and actual materialization for all five blocks (25 work weeks). Solver-only elapsed 24/20/16/11/13 ms for ULPPL60/90/120, PPLUL90, UL90 respectively, single CI measurements, not whole Optimize latency.
| scenario | constructed weekly physical sets | fully finalized reference |
|---|---|---|
| ULPPL60 | 58/57/55/53/49 | 63/62/61/59/60 |
| ULPPL90 | 67/64/63/59/57 | 74/74/73/72/71 |
| ULPPL120 | 70/68/64/63/58 | 77/76/74/74/73 |
| PPLUL90 | 66/64/62/58/56 | 74/71/71/70/69 |
| UL90 | 61/58/56/53/50 | 74/71/69/68/66 |

Final-week single accessory rows 1/3/2/3/2. No time or dose trial refusals in these fixtures; caps and useful-target saturation—not exhausted session time—constrain the conservative solver. Final ULPPL120 days 59/40/26/32/27 minutes versus actual reference 61/47/33/39/31; even the reference is under the authored 90–120 minute band. This is a separate capacity/quality issue; never fill solely for clock, but investigate worthwhile direct dose and roster coverage. Do not equate floor compliance with user acceptance or compare solver-only timing to entire previous Optimize. The S7.4 alternative still awaits testing.

B1035 preload graph now passed. M236 correctly refuses unreachable production solver, so move it intact to verification/strength-week-construction.mjs (b0e1673,c2ef788,7518162), remove from offline assets (52a7af3); do not add artificial production import or weaken reachability. Contract remains real runtime authority, solver stays experimental. 177a55b/2bbc83a extend evidence to exact per-muscle direct/fractional deficits versus finalized reference, authored-minimum underfill and spare capacity. No new production allocator behavior. Existing taper tests and release freeze retained.


### S7.6 — productive capacity objective (experimental, e292abb / f042d74)

The verified reference-bounded solver passes execution but undershoots the finalized reference by 11–16 physical sets in week 5; no time/dose rejections were observed. S7.4 tests whether the selected base prescription supplies sufficient headroom. A third shadow-only alternative, productive_capacity, explicitly targets existing preferred fractional dose, focused preferred direct work independent of a low predecessor direct ledger, and existing regional continuity/preference targets. This does not use finalized reference counts as an optimization target. Unreduced low-fatigue non-barbell isolation rows may use existing working-set/volume ceilings; other eligible rows retain S7.4 base cap. Finite sum of eligible row headroom bounds awards, not a required total. Stop at zero productive marginal benefit. For a potentially winning trial enforce actual recovery collision count no worse than original projected week; final full audit and exact time/ledger constraints remain mandatory. No new exercise selection or changes to required strength practice, non-set prescriptions or stable roster. Minimalist and response-capacity <.9 fall back to reference_bounded.

Compare all three objectives against actual finalized reference on the same roster and predecessor; independently recheck every event/region ledger and materialized cells, exact focused direct/fractional gaps, time underfill, single-set rows, recovery, trial count and solver elapsed time. This is a candidate-search experiment, not a completed replacement, and can be inferior or infeasible. Review actual findings before selecting a policy or expanding roster. No production caller opts in. All releases frozen.

87a6918 completed all seven browser shards and all three audit groups; only old taper and experimental solver reachability failed source contracts. 00e6980 fast-forwarded by exact expected head, ten commits ahead and zero behind. Latest ten-pair warm ratios fixed .871, Auto .892, focused cycle .939, standalone1.045, saved strength1.097, phase forecast1.870, focused strength4.587, peak2.652; performance acceptance remains open.
