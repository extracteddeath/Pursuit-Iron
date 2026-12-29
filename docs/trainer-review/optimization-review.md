# Phase 4.23 · Weekly optimization and time constraints

[22 diagnostic cases](optimization-cases.csv) · [Selection audit](exercise-selection.md) · [Original days](quality-days.csv)

## Decision for the developers

Compare at least one candidate that retains the original day limits before settling on a tighter exercise count. Keep every user cap, manual prescription and exclusion binding. Show the cost of additional exercises. A larger set count alone cannot decide the winner.

## What produced the Q15 gap

Shared JS at d4329cae634d5d021ea5c414f0b6cce6a2da8cf0, Node 24.24.0, fresh creation and saved plan reopen. The example compares independent builds. No live replacement was performed.

| Stage | Ordinary | Exclude chest_supported_row | Difference |
|---|---:|---:|---:|
| Initial strict reference | 477 | 475 | 2 |
| After visit balancing and short-day adjustment, before range fill | 474 | 465 | 9 |
| Final | 560 | 465 | 95 |

In [automatic-intent.mjs](https://github.com/extracteddeath/Pursuit-Iron/blob/d4329cae634d5d021ea5c414f0b6cce6a2da8cf0/rewrite-engine/automatic-intent.mjs#L1113), capVisits tries a uniform exercise limit and returns the first acceptable path after further adjustments. Both initial plans had a busiest day of nine visits. The initial budget was ten. With the ordinary input, seven failed the preferred direct-work check (13,550 > 12,690), eight passed. With the exclusion, seven passed (8,860 ≤ 12,430). Those are internal search limits.

For strict plans the allowance is the reference shortfall plus 2,000 per week. Shortfall sums max(0, preferred − actual) over direct.* ledgers across weeks, including regional ledgers. These raw values are neither unique sets nor predicted training outcomes. The frequency check also applies.

The range pass tries all dates by day ID, then individual day IDs cumulatively if needed. With the exclusion, the 527-set all-day trial passed the frequency check but scored 13,290 against 12,430. The partial retries ended at 465. The ordinary range pass added 86 sets at unchanged direct shortfall. This accounts for 86 of the 95 sets in the observed gap. [construct-week.mjs](https://github.com/extracteddeath/Pursuit-Iron/blob/d4329cae634d5d021ea5c414f0b6cce6a2da8cf0/rewrite-engine/construct-week.mjs#L628) can add work above preferred targets within maxima to approach a duration floor. The range flag alone cannot establish that every day reached it.

## A feasible alternative and its costs

| Four-week measure | O02 ordinary exclusion | O20 diagnostic exclusion |
|---|---:|---:|
| Weekly working sets | 107 / 117 / 122 / 119 | 132 / 136 / 139 / 140 |
| Total | 465 | 547 |
| Preferred direct shortfall | 8,860 | 4,430 |
| Exercise visits / busiest day | 129 / 7 | 146 / 9 |
| Estimated time below 60 minutes | 8 days | 5 days |
| Longest estimate | 87m 10s | 88m 55s |
| Direct back / chest | 68 / 46 | 68 / 44 |
| Direct side delts / core / calves | 41 / 46 / 46 | 68 / 64 / 58 |

O20 retained the original day limits and bypassed both the uniform cap search and first-week visit hold. It took an estimated 149m 05s more across 20 days. The exclusion held and all week audits passed. Two further runs agreed after removing generated week IDs. Starting at eight alone yielded 462 (O04). Skipping only the uniform search yielded 465 (O16). Do not globally raise caps or disable stabilization. A user ceiling of seven visits would disqualify O20. A chest floor of 46 across the block would also disqualify it.

## Proposed common decision rules

1. Normalize scope and provenance. Separate fresh generation, a single session change, future plan repair and full regeneration. Preserve completed work and active logs. Carry manual exercise, order, pairing, technique, rest, load, volume and schedule locks at their authored scope. A conflicting lock and ban requires an explicit decision with zero writes.
2. Keep duration mode explicit. Store a preferred range such as 60–90 with a 5,400-second ceiling, an exact maximum such as 75 with no implied minimum, and open-ended 120+ separately. Keep the five-minute selector from 20. Preserve legacy values and record unknown intent. Never infer a midpoint. The tested JS helper infers a floor from the ceiling, including 60 at 90 and 90 at 95. The probes vary the numeric ceiling only. They do not validate UI range round trips.
3. Start with the current plan for edits. Try an eligible same-role replacement, then move unlocked work between compatible days, then compare whole-week candidates. For fresh builds compare the existing compact path with the original day limits. Keep the compact candidate if the alternative adds complexity without enough priority benefit. Recheck adjacent days, week boundaries, actual gym capabilities, rest, setup, warmups, paired timing and all locked limits after every move.
4. Reject hard violations first. Compare remaining candidates using a visible ordered policy covering protected priorities and weekly direct floors, preferred muscle deficits, recovery and exercise continuity, unrelated changes, duration fit and setup burden. Keep direct, regional and supporting exposure separate. Let users prioritize compact sessions, specialization or stable schedules and pin custom targets. Treat the lower time bound as a preference unless explicitly required. Avoid filling time solely to reach it.
5. Bound search by deterministic candidate counts. Reuse identical week evaluations keyed by complete normalized inputs and predecessor state. If a cap binds or preferred work drops, evaluate the original-limits path before spending additional retries. Record rejected alternatives and the first failed criterion. Distinguish exhausted search from proven infeasibility. Compare integer units, then stable day and exercise IDs. Measure cost on both clients before choosing production limits.
6. Independently reconstruct weekly totals and estimated seconds from the proposed prescriptions. Show per-muscle and per-day changes, ranges missed, changed visits and tradeoffs. Require review for relaxed goals or changed protected scope. Revalidate the saved revision on acceptance, refuse stale proposals, and support exact Undo. Never transfer load history to a different movement by default.

## Reproduction and acceptance

Use a clean workspace dated 2026-12-14. Call createPlanFromChoices with create_cycle, advanced, high_volume, bro, count 5, four weeks of hypertrophy_accumulation, barbellCap 2, warmups, bodyweight and lower-day triceps enabled, no supersets, automaticPairing none, strengthStyle top_backoff, empty priorities and anchors. Equipment IDs are barbell, bench, rack, dumbbell, machine, cable, smith, inclinebench and leg_press. Set minutes from the CSV and excludedExerciseIds to [] or [chest_supported_row]. Reopen the save and sum exercise sets in order. Direct muscle totals above count credit ≥ 1. Every row contains 20 day estimates in week-major order. below_60_min is a fixed comparator across cases.

Ten ordinary rows use the standard search. Twelve diagnostics use temporary in-memory Node instrumentation only. start_at_8 raises the lower bound of the uniform loop to eight. skip_uniform starts at nine, the busiest reference count, so the loop does not run. skip_uniform_and_hold also skips the final hold(input,weeks) branch. When range_pass_enabled is zero, return the incoming result at entry to ranged. An unspecified cap means no uniform or per-day value was captured. No production setting is implied.

| Shared acceptance case | Required result |
|---|---|
| O01 / O02 / O20 | Reproduce the historical baseline on the pinned version. A revised solver must expose both eligible tradeoffs or give specific rejection reasons. Do not hard-code set totals. |
| O02 plus seven-visit user limit | Reject every eight- or nine-visit day. Preserve the ban. |
| Manual lock on the banned movement | Explain the conflict, preserve the save and request a scoped resolution. |
| Explicit 60–90 vs exact 75 | 4,501 seconds fits the range and exceeds the exact cap. 5,400 fits the range and 5,401 fails. Report 3,599 as below preference. |
| O07–O14 and open 120+ | Test numeric boundaries separately from range intent. Preserve an absent upper bound through save, reopen and edit. |
| Edit, reject, retry, stale acceptance, Undo | Compare untouched sessions, logged sets and locks field by field. Repeated proposals have deterministic reasons and no duplicate writes. |

Run JS and native Kotlin independently from the same normalized inputs. Compare rejection codes, weekly ledgers, ordered exercise IDs, estimated seconds, decision order and final persistence after stripping generated IDs. Report implementation differences and runtime separately. These observations cover shared JS only. No Android execution, device timing, actual workout duration or training outcome was measured.
