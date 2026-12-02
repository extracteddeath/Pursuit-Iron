# Engine decision ledger — phase projection and progression (S1)

Source revision 7a3b0c6500a679e61914602099434cd1509529dc. Companion to ENGINE_PROGRAMMING_SPEC.md. The following are current observed source rules, not proposed fitness advice. Rule IDs identify an owner and allow regression test linking. They are not a certification of every branch yet.

## Weekly projection: simulation.js

W01 — position p = (week − 1)/(totalWeeks − 1), or 1 when totalWeeks ≤ 1. Weekly progression-style position instead uses .5 for a one-week block and clamps to [0,1] otherwise. Do not confuse the two.

| Rule | Phase | Strength set factor | Accessory set factor | Rep shift (strength/accessory) | RIR shift (strength/accessory) |
|---|---|---|---|---|---|
| W02 | Foundation | .82 + .18p | same | 0/0 | p<.5 ? 1 : 0, same |
| W03 | Hypertrophy | .90 + .18p; .82 on final week of ≥5-week block without separately scheduled recovery | same | p>.65 ? −1 : 0 / 0 | first 2 weeks +1, otherwise 0, same |
| W04 | Mixed | 1 − .04p | .92 − .08p | p>.6 ? −1 : 0 / 0 | first week +1, otherwise 0, same |
| W05 | Strength | 1 − .08p | .92 − .20p | −round(2p)/0 | first week +1, otherwise 0, same |
| W06 | Intensification | .95 − .12p | .78 − .28p | −round(p)/0 | 0/+1 |
| W07 | Peak | 1 − .28p | .90 − .08p | −round(p)/0 | 0/+1 |
| W08 | Maintenance | .9 | .9 | 0/0 | +1/+1 |
| W09 | Recovery | .7 | .7 | 0/0 | +2/+2 |

W10 — allocateWeekSets: multiply base sets by max(.25, factor), minimum 2 for primary/secondary strength and 1 for other rows; cap at max(minimum, workingSetCap or infinity). Initial floor except strength anchors in strength/mixed accumulation use rounding. Round the nonfixed raw session sum once, subtract initial nonfixed sets, then allocate remainder in descending fractional order, stable index tie; repeat until exhausted or all caps reached. A minimum can make actual total exceed raw target; no negative remainder removal in this function. Peak pair preference trades one surplus (>2) nonstrength accessory set to a row that otherwise fell to one despite base≥2 and cap≥2, donor rest ≥ receiver rest, deterministic donor ranking. Preserve totals, no strength-support trade. Owner: simulation.js. Final shell audit remains authoritative.

W11 — rep range endpoints shift and clamp low≥1/high≥low. RIR shift clamps endpoints to [0,6]; novice compound and primary/secondary strength floor 2 and upper at least low+1. Base rest unchanged except later canonical compact fit or user ownership.

W12 — weekly style: manual, missing style, linear, nonaccumulation phases or noncompound/nonstrength roles retain base. Otherwise secondary switches to e1rm at position≥.65; primary ≤4-week block switches at .5; primary longer block uses wave at .35≤position<.75, e1rm at ≥.75. Catalog lookup currently uses EXERCISE_MAP in this helper; custom exercise identity parity must be explicitly verified (open question, not assumed).

W13 — projection returns new session/rows, prunes generated techniques against phase budget and experience, recalculates time. Synthetic initialLoad and performedSetsFor in simulation.js must never be used as actual starting-load history; they belong solely to runPowerbuildingSimulation. Tests: m194, m317, m214, m206, m303, m304.

## Clock model: realizer-time-budget.js

T01 — seconds = 420 + sum over rows (45 setup + 35×sets + max(0,sets−1)×restSeconds + techniqueExtraSeconds + role warmup). Role warmup primary 360, secondary or hypertrophy compound 120, others 0. For a group of exactly two paired rows subtract round(.75×min(total between-set rest of A, total between-set rest of B)). Round final seconds/60 once. This is a deterministic estimate, not measured elapsed time. It uses fixed 35s per work set, not rep-duration modeling; verify empirical clock calibration separately rather than claim exact real time.

T02 — compact fit attempted only for session cap≤45 min. Primary and secondary strength rest never compressed; compound floor 120s, other accessory 75s. Existing shorter rest stays shorter. Return compressed roster only if within max; otherwise null. User-owned rest and real runtime timer remain separate ownership boundaries. Tests: m317, m196, m197, m324.

## Style selection: progression-style.js (ordered rules)

Traits: barbell flag/equipment; bodyweight flag/equipment; quickChange = nonbarbell and selectable dumbbell/machine/cable/smith/selectorized/leg-press equipment. Stability default 6 compound/8 isolation, loadability default 6/4. Stable≥6; highly loadable≥7 or barbell; measurable = highly loadable and (stable or strength-role barbell). Novice linear eligible = compound, nonbodyweight, loadability≥5 and (stable or barbell). Accumulation default: bodyweight and not highly loadable → ladder; nonbarbell quick-change compound → dynamic; else double.

| Rule | First matching condition | Result |
|---|---|---|
| P01 | Explicit non-auto manual/requested style | Preserve with manual source |
| P02 | Recovery or maintenance | Accumulation default |
| P03 | Novice and linear eligible | Linear |
| P04 | Novice bodyweight width≥3 | Ladder |
| P05 | Novice quick-change compound | Dynamic |
| P06 | Remaining novice | Double |
| P07 | Experienced compound strength role, peak, measurable, high reps≤5 | e1rm; otherwise accumulation default |
| P08 | Experienced compound strength role, intensification, primary, measurable, high reps≤6, block≥5 | Wave |
| P09 | Intensification strength role, measurable, high reps≤5 | e1rm; otherwise accumulation default |
| P10 | Compound strength role in accumulation/foundation | Accumulation default |
| P11 | Other compound, bodyweight width≥4 | Ladder |
| P12 | Other barbell compound | Double |
| P13 | Other quick-change compound | Dynamic |
| P14 | Remaining exercise | Double |

Reselection ordered rules R01–R09: manual first; phase change reselects baseline if different except fatigue/technique-limited advanced baseline → simple accumulation style; otherwise require ≥3 comparable exposures and ≥2 style exposures; fatigue/technique-limited advanced current → simple, simple current → hold; linear stalls≥2 or failures≥2 without success → simple; advanced current with RIR coverage<.5 or e1RM samples<2 → simple; ≥2 inventory-blocked bodyweight exposures → ladder if different; repeated unresolved stalls/failures and different baseline → baseline; successful → hold; otherwise hold. Explicit global choice wins continuation; otherwise retained manually selected exercise method wins. Tests m189/m190/m192/m193/m194/m184.

## Workout progression: performance.js, history-contract.js, workout-runtime.js

Order matters. These conditions must not be simplified into a single average load/rep score.

| Rule | Evidence/condition | Decision and reason code |
|---|---|---|
| E01 | Mixed-load approved prescription | Review scoped receipt, every position, group, exact weight, completion, measured effort, no edited/noncomparable row; never auto-apply. Group increment review only, ≤110% prior and backoff<top |
| E02 | No completed sets | review / no_completed_sets |
| E03 | Noncomparable exposure | time-limited hold / time_limited_session, otherwise review / non_comparable_exposure |
| E04 | Bad readiness day | hold / readiness_limited_exposure |
| E05 | Interrupted incomplete | review / interrupted_exposure |
| E06 | Actual observed rep below floor, calibrated correction feasible | decrease_load / load_too_heavy; no missing-set inference |
| E07 | Extra sets, observed reps in range | hold / prescription_set_count_changed |
| E08 | Incomplete prescribed positions (including duplicates, skipped middle, extra/missing positions) | review if completion<.75 / incomplete_session; else hold / incomplete_prescription |
| E09 | Verified straight-set calibration | decrease_load / straight_set_calibration |
| E10 | Dynamic, not percentage, all observed at least floor | per-position earned increase only if positive load, reps≥ceiling, acceptable effort and available next increment; otherwise hold weight and progress own reps if effort allows. All earned but blocked → review / loading_inventory_blocked |
| E11 | Complete comparable top-range exposure and effort acceptable | smallest available load increase / progression_success; no available increment → review |
| E12 | Any reported RIR below floor | hold / effort_overshoot if ≥ceil(reported/2), else effort_below_target |
| E13 | Rep floor miss without feasible correction | hold / rep_floor_miss |
| E14 | Otherwise productive in range | add_reps / normal_progression |

Complete positions = unique indices exactly [0,N−1], actual count N. Explicit set-target comparison uses target reps and load tolerance .01; default requires each set at ceiling and shared representative load (maximum observed), not an average. Missing RIR alone does not prove high effort; confidence reduced. Explicit reported lower effort prevents progression. Dynamic targets independent by position. progressionSetTargets retains previous position load for holds/rep-only actions; same load gets previous reps plus one for add_reps, clamped; load changes restart at range floor, never infer max reps from a reduction. Mixed target receipts remain review only. Further numerical rules for belowRangeLoadCorrection, straightSetCalibration, estimate1RM, semantic references and exact loading modes require separate ledger and tests. Tests: m183, m220, m201, m225, progression-safety, shell-progression-safety, r11, r12, m232.

## Continuity guard: volume-repair.js

V01 — nonfinite or previous working sets<16 gives 0; ≥130 with at least five days each cap≥60, nonminimalist and response capacity≥.9 uses ceil(prior×.60) if all caps≥90, else ceil(prior×.55). Otherwise if prior<68 use ceil(.70×prior), else max(ceil(.70×67),ceil(.50×prior)). This minimum is not a recommended dose. Verify all boundary conditions and every actual work week.

## Verification and remaining inventory

Extend m194 with independent fixture arithmetic and m185/m317 with exact time/phase rules. Add per-decision branch test identifiers to this ledger as verified. The rule ledger intentionally exposes the two position definitions, fixed 35-second set-duration estimate and custom-style lookup question; these are not automatically defects until actual behavior is verified. Remaining work: exhaustive AST call/write inventory, all source-level volume/selection/retarget formulas, load recalibration, recovery, all technique branches, native counterparts. No claim of total coverage yet.
