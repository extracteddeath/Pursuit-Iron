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
