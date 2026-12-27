# Exercise catalog review · 384 registered exercises

Reviewed against [shared engine fc37a5e](https://github.com/extracteddeath/Pursuit-Iron/commit/fc37a5e681f7805a06ec8305cda437620dab24f0) on 2026-12-26. Companion to [programming specification §1H](ENGINE_PROGRAMMING_SPEC.md). This is a snapshot and a correction queue. It does not change any runtime credits, authorizations or records.

The [prospective credit review](#prospective-credit-review) below records the December 27 follow-up to this snapshot. It keeps original entries for comparison. See [§1L](ENGINE_PROGRAMMING_SPEC.md#1l-direct-set-floors-and-individual-exercise-quality) for scope and validation.

## What the audit established

The 384 distinct IDs were grouped by intended function into 90 comparison groups. The group note is part of each row's review. Review covered each registered primary, secondary and minor credit, movement and regional intent, required setup and alternatives, seven fatigue dimensions and possible substitutions. There are 385 primary assignments, 78 secondary assignments and 294 minor assignments. The extra primary assignment comes from conventional_deadlift. Those numbers describe metadata, not training volume.

| Disposition | Rows | Meaning |
|---|---:|---|
| Hold | 86 | Resolve the identified issue before relying on this row for the affected automatic decision. Includes missing side timing, setup ambiguity, unclear movement or explicit opt-in. This is a proposed gate, not a ban on manual use. |
| Check | 226 | Confirm a setup, credit, execution detail or fatigue assumption. Some checks depend on the gym or exercise variant. |
| Base | 72 | No additional row-specific discrepancy identified in this pass. The group note, individual fit and normal eligibility checks still apply. |

These classifications are engineering triage. They are not counts of incorrect exercises. Multiple flags can overlap. Exact fractional weights and fatigue magnitudes are not independently validated physiology.

## Reading the tables

- **P / S / M** lists existing primary (1), secondary (0.5) and minor (0.25) assignments. A dash means none. Only primary work can meet a direct minimum. For entries with a back credit, **L/U** gives current direct lat and upper-back sets from one set. Do not add those counts to the parent. The movement family after the ID is the stored value. A different group heading identifies an intended function for comparison.
- **Setup** reproduces catalog tokens. A plus means all components, “or” separates listed setups. Notes after the dot identify checks. A broad machine token does not prove a specific station exists. Separate gear guards still apply. “Per side” indicates the current flag. Confirm how alternating reps are entered before changing the clock.
- **Fatigue** gives the seven stored ratings in this order, systemic, axial, lower back, grip, shoulder, elbow, knee. Each runs from 0 to 10. “Systemic only” means all six local fields are zero. A zero is not proof of no stress. The model has no separate neck, ankle or wrist joint dimension. Do not manufacture missing ratings.
- **Candidate IDs** are up to two comparisons for an unlocked slot, filtered within the intended group by primary coverage, compound status, effective bodyweight class, overlapping practical reps and target review status. They are not approved swaps. Verify exact purpose, grip, angle, support, assistance, restrictions, loading, fatigue and time using §1G. “Review” means no candidate endorsed by this screen. It does not prove that none exists. In particular, keep a unique function rather than silently changing the exercise's purpose.
- For the source data see [curated catalog](../modules/next-engine/exercise-db.js), [extended catalog](../modules/next-engine/extended-exercise-catalog.js), [catalog revision](../rewrite-engine/catalog-revision.mjs), [regional logic](../rewrite-engine/catalog-contract.mjs) and [weekly review](../rewrite-engine/program-audit.mjs).

## Highest-priority decisions

| Case | Required correction or review | Alternatives to test after review |
|---|---|---|
| Jefferson curl in knee flexion | Remove automatic knee-curl equivalence. Define spinal and hip action before assigning direct credits. | For a missing knee curl use seated_leg_curl or lying-curl if eligible. Do not present them as the same movement. |
| Tibialis raises counted as calves | Preserve the lower-leg display group if useful, separate dorsiflexion from plantar flexion for protected targets. | Compare the two dorsiflexion variants with appropriate resistance. Use standing_calf for a straight-knee calf slot. |
| Front raises and Y raises in vertical press | Require a real pressing action for strength practice. Separate shoulder flexion and scapular rotation. | Compare cable and dumbbell front raises for flexion. Never replace a locked overhead press with either. |
| Reverse EZ curl and reverse-grip barbell curl | Resolve conflicting neutral/pronated tags and differing forearm credits. Retain a separate wrist requirement. | Compare pronated curls only when equipment permits. For wrist extension inspect reverse-wrist-curl. |
| Deadlift and squat variants | Review contribution by execution and preserve variant-specific history. A deadlift with a pause cannot lose its lower-body review simply because it is paused. | No automatic change to competition identity. For unlocked assistance compare technique, ROM, equipment and remaining direct work. |
| Named one-sided rows | Correct per-side execution metadata after confirming rep convention. Regenerate estimates before offering a swap. | Compare single-cable-raise with cable_lateral_raise and single-lying-curl with lying-curl under the actual clock. |
| Specialty implements | Require the real trap bar, secured landmine, bench position, support or attachment. Preserve broad discovery as unverified if necessary. | A straight-bar alternative needs a separate ID and fresh calibration. A flat bench cannot guarantee an incline. |

## Individual records

### Flat press

Chest. Check triceps and anterior delt secondary consistency across implements.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Barbell Bench Press (barbell_bench) · horizontal_press | chest / triceps,front_delts / – | barbell+bench+rack | 3 1 0 1 3 2 0 | smith-bench, db-bench | Base |
| Machine Chest Press (machine_press) · horizontal_press | chest / triceps,front_delts / – | machine · verify specific station | 2 0 0 0 2 1 0 | barbell_bench, db-bench | Check · compare anterior delt and triceps weights with base bench |
| Dumbbell Bench Press (db-bench) · horizontal_press | chest / triceps / front_delts | dumbbell+bench | 4 0 0 0 3 1 0 | smith-bench, cable-press | Check · compare anterior delt and triceps weights with base bench |
| Smith Machine Bench Press (smith-bench) · horizontal_press | chest / triceps / front_delts | smith+bench | 4 0 0 0 3 1 0 | db-bench, cable-press | Check · compare anterior delt and triceps weights with base bench |
| Standing Cable Press (cable-press) · horizontal_press | chest / – / triceps,front_delts | cable | 4 0 0 0 3 1 0 | db-bench, smith-bench | Check · compare anterior delt and triceps weights with base bench |
| Neutral-Grip Dumbbell Bench Press (db-neutral-press) · horizontal_press | chest / – / triceps,front_delts | dumbbell+bench | 4 0 0 0 3 1 0 | db-bench, smith-bench | Check · compare anterior delt and triceps weights with base bench |
| Banded Horizontal Chest Press (bands-chest-press) · horizontal_press | chest / – / triceps,front_delts | bands | 4 0 0 0 3 1 0 | db-bench, cable-press | Check · compare anterior delt and triceps weights with base bench |
| Larsen Press (larsen-press) · horizontal_press | chest / – / front_delts | barbell+rack · bench missing from setup | 4 0 0 0 3 1 0 | Review | Hold · Triceps absent. Compare with base bench. |

### Paused press

Chest. Restore review of triceps contribution on paused and Spoto variants. Preserve pause and depth.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Paused Bench Press (paused_bench) · horizontal_press | chest / triceps,front_delts / – | barbell+bench+rack | 3 1 0 1 3 2 0 | Review | Check · check related IDs before duplicating or pooling history |
| Spoto Press (spoto-press) · horizontal_press | chest / – / front_delts | barbell+rack · bench missing from setup | 4 0 0 0 3 1 0 | Review | Hold · Triceps absent. Compare with base bench. |
| 3s Paused Bench Press (pause-bench) · horizontal_press | chest / – / front_delts | barbell+rack · bench missing from setup | 4 0 0 0 3 1 0 | Review | Hold · Triceps absent. Compare with base bench. · check related IDs before duplicating or pooling history |

### Limited press

Chest. Check elbow extension demand, lockout emphasis and exact range.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Floor Press (floor-press) · horizontal_press | chest / triceps / front_delts | barbell | 4 0 0 0 3 1 0 | Review | Base |
| Dumbbell Floor Press (db-floor-press) · horizontal_press | chest / – / triceps,front_delts | dumbbell | 4 0 0 0 3 1 0 | Review | Check · compare anterior delt and triceps weights with base bench |
| Board Press (board-press) · horizontal_press | chest / – / front_delts | barbell+rack · confirm rack configuration and stops, bench missing from setup, board required | 4 0 0 0 3 1 0 | Review | Hold · Triceps absent. Compare with base bench. |
| Pin Press (Bench) (pin-bench) · horizontal_press | chest / – / front_delts | barbell+rack · confirm rack configuration and stops, bench missing from setup | 4 0 0 0 3 1 0 | Review | Hold · Triceps absent. Compare with base bench. |

### Incline press

Chest with angle emphasis. Compare triceps and front delts. Steeper angles need individual review.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Incline Smith Press (incline_smith) · horizontal_press | chest / triceps,front_delts / – | smith+bench · verify incline adjustment | 2 0 0 0 2 1 0 | incline_db_press, high-inc-db-press | Check · check related IDs before duplicating or pooling history |
| Incline Dumbbell Press (incline_db_press) · horizontal_press | chest / triceps,front_delts / – | dumbbell+bench · verify incline adjustment | 2 0 0 1 2 1 0 | low-incline-db, incline_smith | Check · check related IDs before duplicating or pooling history |
| Incline Barbell Press (inc-bb-bench) · horizontal_press | chest / triceps,front_delts / – | barbell+inclinebench+rack or barbell+bench · verify incline adjustment, retain rack and correct bench angle in every setup | 4 0 0 0 3 0 0 | incline_db_press, incline_smith | Check · check related IDs before duplicating or pooling history |
| Low-Incline Barbell Press (low-inc-bb-bench) · horizontal_press | chest / triceps,front_delts / – | barbell+inclinebench+rack or barbell+bench · verify incline adjustment, retain rack and correct bench angle in every setup | 4 0 0 0 3 0 0 | low-incline-db, incline_db_press | Check |
| High-Incline Barbell Press (high-inc-bb-bench) · horizontal_press | chest / triceps,front_delts / – | barbell+inclinebench+rack or barbell+bench · verify incline adjustment, retain rack and correct bench angle in every setup | 4 0 0 0 3 0 0 | high-inc-db-press | Check |
| Incline Machine Press (incline-machine-press) · horizontal_press | chest / – / triceps,front_delts | machinepress or machine · verify specific station | 4 0 0 0 3 0 0 | high-inc-db-press, incline-cable-press | Check · compare anterior delt and triceps weights with base bench |
| Incline Cable Press (incline-cable-press) · horizontal_press | chest / – / triceps,front_delts | cable | 4 0 0 0 3 0 0 | high-inc-db-press, low-inc-bb-bench | Check · compare anterior delt and triceps weights with base bench |
| Smith Machine Incline Press (smith-incline) · horizontal_press | chest / triceps / front_delts | smith+inclinebench or smith+bench · verify incline adjustment | 4 0 0 0 3 0 0 | high-inc-db-press, incline-cable-press | Check · check related IDs before duplicating or pooling history |
| Low-Incline Dumbbell Press (low-incline-db) · horizontal_press | chest / triceps,front_delts / – | dumbbell+inclinebench or dumbbell+bench · verify incline adjustment | 4 0 0 0 3 0 0 | low-inc-bb-bench, incline_db_press | Check |
| High-Incline Dumbbell Press (high-inc-db-press) · horizontal_press | chest / triceps,front_delts / – | dumbbell+inclinebench | 4 0 0 0 3 0 0 | high-inc-bb-bench | Base |

### Decline press

Chest. Retain triceps and check anterior delt exposure.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Decline Barbell Press (decline-bench) · horizontal_press | chest / triceps / front_delts | barbell+declinebench+rack or barbell+bench · retain rack and correct bench angle in every setup, verify decline support | 4 0 0 0 3 1 0 | decline-db-press | Check |
| Decline Dumbbell Press (decline-db-press) · horizontal_press | chest / triceps / front_delts | dumbbell+declinebench or dumbbell+bench · verify decline support | 4 0 0 0 3 1 0 | decline-bench | Check |

### Chest dip

Chest emphasis depends on execution. Check triceps, shoulder demand and assistance.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Chest Dip (dips-chest) · horizontal_press | chest / triceps / front_delts | dip or dip+bodyweight · verify bodyweight, assistance or external load rules | 4 0 0 0 3 1 0 | assisted-dip | Check |
| Assisted Dip (assisted-dip) · horizontal_press | chest / triceps / front_delts | assisted or machine or machine+bodyweight · generic station alternative needs exact identity, verify bodyweight, assistance or external load rules | 4 0 0 0 3 1 0 | dips-chest | Check |
| Machine Chest Dip (machine-dip) · horizontal_press | chest / triceps / front_delts | machinepress or machine or machine+bodyweight · generic station alternative needs exact identity, verify bodyweight, assistance or external load rules, distinguish seated machine from assisted bodyweight | 4 0 0 0 3 1 0 | Review | Hold · verify assist and bodyweight semantics |

### Push-up

Chest. Preserve elevation, assistance and range. Check elbow extension and front delts.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Push-Up (pushup) · horizontal_press | chest / – / triceps,front_delts | bodyweight | 4 0 0 0 3 1 0 | decline-pushup, band-pushup | Check · compare anterior delt and triceps weights with base bench |
| Incline Push-Up (incline-pushup) · horizontal_press | chest / – / triceps,front_delts | bodyweight · verify support surface | 4 0 0 0 3 0 0 | Review | Check · Elevated hands do not establish incline bench equivalence. · compare anterior delt and triceps weights with base bench |
| Decline Push-Up (decline-pushup) · horizontal_press | chest / – / triceps,front_delts | bodyweight · verify support surface | 4 0 0 0 3 1 0 | pushup, band-pushup | Check · compare anterior delt and triceps weights with base bench |
| Banded Push-Up (band-pushup) · horizontal_press | chest / – / triceps,front_delts | bands or bands+bodyweight · verify bodyweight, assistance or external load rules | 4 0 0 0 3 1 0 | pushup, decline-pushup | Check · compare anterior delt and triceps weights with base bench |
| Deficit Push-Up (bodyweight-deficit-pushup) · horizontal_press | chest / – / triceps,front_delts | bodyweight · confirm support and clearance | 4 0 0 0 3 1 0 | pushup, decline-pushup | Check · compare anterior delt and triceps weights with base bench |

### Fly

Chest adduction. Preserve arm path and range. Do not award triceps extension.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Cable Fly (cable_fly) · chest_adduction | chest / – / – | cable | 1 0 0 0 1 0 0 | inc-cable-fly, pec-deck | Base |
| Low-to-High Cable Fly (inc-cable-fly) · chest_adduction | chest / – / – | cable | 2 0 0 0 2 0 0 | pec-deck, db-fly | Base |
| Pec Deck (pec-deck) · chest_adduction | chest / – / – | pecdeck or machine · verify specific station | 2 0 0 0 2 0 0 | inc-cable-fly, db-fly | Check |
| Dumbbell Fly (db-fly) · chest_adduction | chest / – / – | dumbbell+bench | 2 0 0 0 2 0 0 | inc-cable-fly, high-cable-fly | Base |
| High-to-Low Cable Fly (high-cable-fly) · chest_adduction | chest / – / – | cable | 2 0 0 0 2 0 0 | inc-cable-fly, db-fly | Base |
| Cable Crossover (cable-crossover) · chest_adduction | chest / – / – | cable · verify dual handles and cable layout | 2 0 0 0 2 0 0 | inc-cable-fly, db-fly | Check |
| Incline Dumbbell Fly (db-incline-fly) · chest_adduction | chest / – / – | dumbbell+inclinebench or dumbbell+bench · verify incline adjustment | 2 0 0 0 2 0 0 | inc-cable-fly, db-fly | Check |
| Bottom-Half Dumbbell Fly (bottom-half-db-fly) · chest_adduction | chest / – / – | dumbbell+bench | 2 0 0 0 2 0 0 | Review | Base |

### Squeeze press

Chest. Separate active pressing from an isometric squeeze. Check triceps if extending elbows.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Dumbbell Squeeze Press (squeeze-press) · chest_adduction | chest / – / triceps,front_delts | dumbbell+bench | 4 0 0 0 2 0 0 | Review | Hold · confirm execution and role before automation |
| Svend Press (svend-press) · chest_adduction | chest / – / – | bodyweight · confirm squeeze implement, check true load basis before automatic issuance, bodyweight flag differs from setup | 2 0 0 0 2 0 0 | Review | Hold |

### Supported row

Upper back with elbow flexors and rear delts. Verify support and elbow path.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Chest-Supported Row (chest_supported_row) · horizontal_pull | back / biceps,rear_delts / – · L/U 0/1 | dumbbell+bench or machine · verify specific station | 2 0 0 2 0 1 0 | inc-db-row, machine-row | Check · Reconcile row secondary roles by execution. · upper-back role subject to elbow path · check related IDs before duplicating or pooling history |
| Machine Row (machine-row) · horizontal_pull | back / – / biceps,front_delts,traps,rear_delts · L/U 0/1 | machinerow or machine · verify specific station | 4 0 0 3 0 1 0 | wide-machine-row, neutral-machine-row | Check · Check anterior delt minor credit against actual row path. · upper-back role subject to elbow path |
| Seal Row (seal-row) · horizontal_pull | back / – / biceps,front_delts,traps,rear_delts · L/U 0/1 | barbell+bench · verify elevated seal bench clearance | 4 3 4 3 0 1 0 | wide-machine-row, neutral-machine-row | Check · Check anterior delt minor credit against actual row path. · preserve support, stance and start position · upper-back role subject to elbow path · verify support before spinal cost |
| Incline Dumbbell Row (inc-db-row) · horizontal_pull | back / – / biceps,traps,rear_delts · L/U 0/1 | dumbbell+inclinebench or dumbbell+bench · verify incline adjustment | 4 0 0 3 0 1 0 | wide-machine-row, neutral-machine-row | Check · upper-back role subject to elbow path · verify support before spinal cost |
| Wide-Grip Machine Row (wide-machine-row) · horizontal_pull | back / – / biceps,front_delts,traps,rear_delts · L/U 0/1 | machinerow or machine · verify specific station | 4 0 0 3 0 1 0 | neutral-machine-row, cs-db-row | Check · Check anterior delt minor credit against actual row path. · upper-back role subject to elbow path |
| Neutral-Grip Machine Row (neutral-machine-row) · horizontal_pull | back / – / biceps,traps,rear_delts · L/U 0/1 | machinerow or machine · verify specific station | 4 0 0 3 0 1 0 | cs-db-row, helms-row | Check · upper-back role subject to elbow path |
| Chest-Supported Dumbbell Row (cs-db-row) · horizontal_pull | back / – / biceps,traps,rear_delts · L/U 0/1 | dumbbell+bench | 4 0 0 3 0 1 0 | helms-row, t-bar-chest-supported | Check · Reconcile row secondary roles by execution. · upper-back role subject to elbow path · check related IDs before duplicating or pooling history · verify support before spinal cost |
| Helms Dumbbell Row (helms-row) · horizontal_pull | back / – / biceps,traps,rear_delts · L/U 1/0 | dumbbell+bench | 4 0 0 3 0 1 0 | cs-db-row, t-bar-chest-supported | Check · upper-back role subject to elbow path · verify support before spinal cost |
| Chest-Supported T-Bar Row (t-bar-chest-supported) · horizontal_pull | back / – / biceps,traps,rear_delts · L/U 0/1 | machinerow or machine · verify specific station | 4 0 0 3 0 1 0 | cs-db-row, helms-row | Check · upper-back role subject to elbow path · verify support before spinal cost |

### Free row

Upper back. Check trunk demands, lat emphasis and elbow flexion.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Barbell Row (barbell_row) · horizontal_pull | back / biceps,rear_delts / – · L/U 0/1 | barbell | 4 4 5 3 0 1 0 | underhand-row, yates-row | Check · upper-back role subject to elbow path |
| T-Bar Row (tbar-row) · horizontal_pull | back / – / biceps,front_delts,traps,rear_delts · L/U 0/1 | barbell · confirm T-bar pivot and handle | 5 3 4 3 0 1 0 | pendlay-row, underhand-row | Check · Check anterior delt minor credit against actual row path. · preserve support, stance and start position · upper-back role subject to elbow path · check unsupported trunk demand |
| Pendlay Row (pendlay-row) · horizontal_pull | back / – / biceps,front_delts,traps,rear_delts · L/U 0/1 | barbell | 5 3 4 3 0 1 0 | underhand-row, yates-row | Check · Check anterior delt minor credit against actual row path. · preserve support, stance and start position · upper-back role subject to elbow path · check unsupported trunk demand |
| Meadows Row (meadows-row) · horizontal_pull | back / – / biceps,front_delts,traps,rear_delts · L/U 0/1 | landmine or barbell · require secured landmine pivot and bar, check per-side clock | 4 0 0 3 0 1 0 | Review | Hold · Check anterior delt minor credit against actual row path. · upper-back role subject to elbow path · check unsupported trunk demand |
| Kroc Row (kroc-row) · horizontal_pull | back / – / biceps,traps,rear_delts · L/U 0/1 | dumbbell · check per-side clock | 4 0 0 3 0 1 0 | underhand-row, yates-row | Check · preserve support, stance and start position · upper-back role subject to elbow path · check unsupported trunk demand |
| Underhand-Grip Barbell Row (underhand-row) · horizontal_pull | back / biceps / traps,rear_delts · L/U 0/1 | barbell | 5 3 4 3 0 1 0 | pendlay-row, yates-row | Check · upper-back role subject to elbow path · check unsupported trunk demand |
| Wide-Grip T-Bar Row (wide-tbar-row) · horizontal_pull | back / – / biceps,front_delts,traps,rear_delts · L/U 0/1 | barbell · confirm T-bar pivot and handle | 5 3 4 3 0 1 0 | pendlay-row, underhand-row | Check · Check anterior delt minor credit against actual row path. · preserve support, stance and start position · upper-back role subject to elbow path · check unsupported trunk demand |
| Yates Row (yates-row) · horizontal_pull | back / – / biceps,traps,rear_delts · L/U 0/1 | barbell | 5 3 4 3 0 1 0 | pendlay-row, underhand-row | Check · upper-back role subject to elbow path · check unsupported trunk demand |
| Kettlebell Gorilla Row (kb-gorilla-row) · horizontal_pull | back / – / biceps,traps,rear_delts · L/U 0/1 | kettlebell or dumbbell | 4 0 0 3 0 1 0 | pendlay-row, underhand-row | Check · preserve support, stance and start position · upper-back role subject to elbow path · check unsupported trunk demand |
| Deficit Pendlay Row (deficit-pendlay-row) · horizontal_pull | back / – / biceps,front_delts,traps,rear_delts · L/U 0/1 | barbell · deficit platform | 5 3 4 3 0 1 0 | pendlay-row, underhand-row | Check · Check anterior delt minor credit against actual row path. · preserve support, stance and start position · upper-back role subject to elbow path · check unsupported trunk demand |

### Cable row

Upper back. Check biceps, posterior shoulder and grip. Do not assume anterior delt credit.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Seated Cable Row (seated-row) · horizontal_pull | back / – / biceps,front_delts,traps,rear_delts · L/U 0/1 | cable | 4 0 0 3 0 1 0 | close-cable-row, wide-cable-row | Check · Check anterior delt minor credit against actual row path. · upper-back role subject to elbow path |
| Single-Arm Cable Row (single-cable-row) · horizontal_pull | back / – / biceps,traps,rear_delts · L/U 0/1 | cable · check per-side clock | 4 0 0 3 0 1 0 | Review | Hold · upper-back role subject to elbow path |
| Close-Grip Seated Cable Row (close-cable-row) · horizontal_pull | back / biceps / traps,rear_delts · L/U 1/0 | cable | 4 0 0 3 0 1 0 | seated-row, wide-cable-row | Check · upper-back role subject to elbow path |
| Wide-Grip Seated Cable Row (wide-cable-row) · horizontal_pull | back / – / biceps,front_delts,traps,rear_delts · L/U 0/1 | cable | 4 0 0 3 0 1 0 | seated-row, close-cable-row | Check · Check anterior delt minor credit against actual row path. · upper-back role subject to elbow path |
| Underhand Seated Cable Row (underhand-cable-row) · horizontal_pull | back / biceps / traps,rear_delts · L/U 1/0 | cable | 4 0 0 3 0 1 0 | seated-row, close-cable-row | Check · upper-back role subject to elbow path |
| Rope Seated Cable Row (rope-cable-row) · horizontal_pull | back / – / biceps,front_delts,traps,rear_delts · L/U 0/1 | cable · verify rope attachment | 4 0 0 3 0 1 0 | seated-row, close-cable-row | Check · Check anterior delt minor credit against actual row path. · upper-back role subject to elbow path |
| Dual-Handle Seated Cable Row (dual-cable-row) · horizontal_pull | back / – / biceps,front_delts,traps,rear_delts · L/U 0/1 | cable · verify dual handles and cable layout | 4 0 0 3 0 1 0 | seated-row, close-cable-row | Check · Check anterior delt minor credit against actual row path. · upper-back role subject to elbow path |

### Body row

Upper back and elbow flexors. Verify grip and body angle.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Inverted Row (inv-row) · horizontal_pull | back / – / biceps,traps,rear_delts · L/U 0/1 | bodyweight · confirm stable inverted-row support, require verified load-rated support, bodyweight flag differs from setup | 4 0 0 3 0 1 0 | Review | Hold · upper-back role subject to elbow path |
| Bodyweight Doorway Row (bodyweight-doorway-row) · horizontal_pull | back / – / biceps,traps,rear_delts · L/U 0/1 | bodyweight · verify rated anchor, no automatic doorway assumption, require verified load-rated support | 4 0 0 3 0 1 0 | Review | Hold · upper-back role subject to elbow path |

### Single row

Check elbow trajectory, unilateral timing and trunk stabilization.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| One-Arm Dumbbell Row (one_arm_db_row) · horizontal_pull | back / biceps / rear_delts · L/U 0/1 | dumbbell+bench [per side] · price both sides where applicable | 2 1 2 2 0 1 0 | Review | Check · Reconcile row secondary roles by execution. · preserve support, stance and start position · upper-back role subject to elbow path |
| Renegade Row (renegade-row) · horizontal_pull | back / – / biceps,core,traps,rear_delts · L/U 0/1 | dumbbell | 4 0 0 3 0 1 0 | Review | Check · preserve support, stance and start position · upper-back role subject to elbow path · check unsupported trunk demand |

### Pulldown

Lats with elbow flexors. Reconcile grip-dependent secondary credit.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Neutral-Grip Pulldown (neutral_pulldown) · vertical_pull | back / biceps / – · L/U 1/0 | cable or machine · generic station alternative needs exact identity | 2 0 0 2 0 1 0 | lat-pulldown, close-pulldown | Check |
| Lat Pulldown (lat-pulldown) · vertical_pull | back / biceps / traps · L/U 1/0 | cable | 4 0 0 3 0 1 0 | wide-pulldown, close-pulldown | Base |
| Wide-Grip Lat Pulldown (wide-pulldown) · vertical_pull | back / – / biceps,traps · L/U 1/0 | cable | 4 0 0 3 0 1 0 | lat-pulldown, close-pulldown | Base |
| Close-Grip Pulldown (close-pulldown) · vertical_pull | back / biceps / traps · L/U 1/0 | cable | 4 0 0 3 0 1 0 | lat-pulldown, wide-pulldown | Base |
| Single-Arm Lat Pulldown (one-arm-pulldown) · vertical_pull | back / – / biceps,traps · L/U 1/0 | cable · check per-side clock | 4 0 0 3 0 1 0 | Review | Hold |
| Underhand-Grip Lat Pulldown (underhand-pulldown) · vertical_pull | back / biceps / traps · L/U 1/0 | cable | 4 0 0 3 0 1 0 | lat-pulldown, wide-pulldown | Base |
| Banded Lat Pulldown (band-pulldown) · vertical_pull | back / – / biceps,traps · L/U 1/0 | bands | 4 0 0 3 0 1 0 | lat-pulldown, wide-pulldown | Base |

### Pull-up

Lats and elbow flexors. Preserve assistance and grip conditions.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Pull-Up (pullup) · vertical_pull | back / biceps / – · L/U 1/0 | pullup_bar+bodyweight | 3 0 0 3 0 1 0 | chinup, assisted-pullup | Base |
| Chin-Up (chinup) · vertical_pull | back / biceps / – · L/U 1/0 | pullup or pullup_bar or pullup_bar+bodyweight · verify bodyweight, assistance or external load rules | 4 0 0 3 0 1 0 | assisted-pullup, pullup | Check |
| Assisted Chin-Up (assisted-chinup) · vertical_pull | back / biceps / – · L/U 1/0 | assisted or machine · generic station alternative needs exact identity, verify bodyweight, assistance or external load rules | 4 0 0 3 0 1 0 | Review | Hold · verify assist and bodyweight semantics |
| Assisted Pull-Up (assisted-pullup) · vertical_pull | back / biceps / traps · L/U 1/0 | assisted or machine or machine+bodyweight · generic station alternative needs exact identity, verify bodyweight, assistance or external load rules | 4 0 0 3 0 1 0 | chinup, pullup | Check |

### Straight-arm pull

Shoulder extension with lat intent. Check chest involvement and range. No required bent-arm pull credit.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Straight-Arm Pulldown (straight-pulldown) · vertical_pull | back / – / – · L/U 1/0 | cable | 2 0 0 3 0 1 0 | Review | Hold · Separate straight-arm shoulder extension from compound pulling. · review function before direct credit |
| Dumbbell Pullover (db-pullover) · shoulder_extension | back / – / chest · L/U 1/0 | dumbbell+bench | 2 0 0 0 0 0 0 | floor-db-pullover, bent-db-pullover | Check · check shoulder and grip cost · systemic only |
| Floor Dumbbell Pullover (floor-db-pullover) · shoulder_extension | back / – / chest · L/U 1/0 | dumbbell | 2 0 0 0 0 0 0 | db-pullover, bent-db-pullover | Check · check shoulder and grip cost · systemic only |
| Bent-Over Dumbbell Pullover (bent-db-pullover) · shoulder_extension | back / – / chest · L/U 1/0 | dumbbell | 2 0 0 0 0 0 0 | db-pullover, floor-db-pullover | Check · check shoulder and grip cost · systemic only |
| Cable Lat Pullover (cable-pullover) · shoulder_extension | back / – / – · L/U 1/0 | cable | 2 0 0 0 0 0 0 | db-pullover, floor-db-pullover | Check · check shoulder and grip cost · systemic only |
| Machine Pullover (machine-pullover) · shoulder_extension | back / – / – · L/U 1/0 | machinepullover or machine · verify specific station | 2 0 0 0 0 0 0 | db-pullover, floor-db-pullover | Check · check shoulder and grip cost · systemic only |

### Rear delt fly

Rear delts. Scapular retraction may add upper-back exposure.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Reverse Pec Deck (rear_delt_fly) · rear_delt | rear_delts / – / back · L/U 0/0 | machine · verify specific station | 1 0 0 0 1 0 0 | db_rear_delt_raise, rear-fly | Check |
| Dumbbell Rear-Delt Raise (db_rear_delt_raise) · rear_delt | rear_delts / – / back · L/U 0/0 | dumbbell | 1 0 1 1 1 0 0 | rear_delt_fly, rear-fly | Base |
| Rear Delt Fly (rear-fly) · rear_delt | rear_delts / – / – | dumbbell | 2 0 0 0 2 0 0 | cable-rear-fly, rear-band-pull-apart | Base |
| Cable Rear Delt Fly (cable-rear-fly) · rear_delt | rear_delts / – / – | cable | 2 0 0 0 2 0 0 | rear-fly, rear-band-pull-apart | Base |
| Band Pull-Apart (rear-band-pull-apart) · rear_delt | rear_delts / – / – | bands | 2 0 0 0 2 0 0 | rear-fly, cable-rear-fly | Base |
| Prone Rear Delt Raise (prone-rear-delt-raise) · rear_delt | rear_delts / – / traps | bodyweight | 1 0 0 0 1 0 0 | Review | Base |
| Prone Incline Bench Rear Delt Fly (prone-db-rear-fly) · rear_delt | rear_delts / – / – | dumbbell+inclinebench or dumbbell+bench · verify incline adjustment | 2 0 0 0 2 0 0 | rear-fly, cable-rear-fly | Check |
| Seated Dumbbell Rear Delt Fly (seated-rear-fly) · rear_delt | rear_delts / – / – | dumbbell+bench | 2 0 0 0 2 0 0 | rear-fly, cable-rear-fly | Base |
| Single-Arm Cable Rear Delt Fly (single-cable-rear-fly) · rear_delt | rear_delts / – / – | cable [per side] · price both sides where applicable | 2 0 0 0 2 0 0 | rear-fly, cable-rear-fly | Check |
| Chest-Supported Dumbbell Rear Delt Fly (chest-supported-rear-fly) · rear_delt | rear_delts / – / – | dumbbell+inclinebench | 2 0 0 0 2 0 0 | rear-fly, cable-rear-fly | Base |

### Rear delt pull

Check posterior shoulder, retraction, rotation and elbow flexion separately.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Face Pull (face-pull) · rear_delt | rear_delts / – / – | cable | 2 0 0 0 2 0 0 | bands-face-pull, low-to-high-face-pull | Base |
| Standing Cable Rear Delt Row (cable-rear-delt-row) · rear_delt | rear_delts / – / back · L/U 0/0 | cable | 2 0 0 0 2 0 0 | Review | Hold · confirm execution and role before automation |
| Banded Face Pull (bands-face-pull) · rear_delt | rear_delts / – / back · L/U 0/0 | bands | 2 0 0 0 2 0 0 | face-pull, low-to-high-face-pull | Base |
| Low-to-High Face Pull (low-to-high-face-pull) · rear_delt | rear_delts / – / – | cable | 2 0 0 0 2 0 0 | face-pull, bands-face-pull | Base |

### Lateral raise

Side delts. Verify plane, support and usable range.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Cable Lateral Raise (cable_lateral_raise) · lateral_raise | side_delts / – / – | cable [per side] · price both sides where applicable | 1 0 0 0 1 0 0 | db_lateral_raise, band_lateral_raise | Check |
| Band Lateral Raise (band_lateral_raise) · lateral_raise | side_delts / – / – | bands [per side] · price both sides where applicable, confirm bilateral or sequential setup | 1 0 0 0 1 0 0 | db_lateral_raise, cable_lateral_raise | Check |
| Dumbbell Lateral Raise (db_lateral_raise) · lateral_raise | side_delts / – / – | dumbbell | 1 0 0 1 1 0 0 | seated-db-lat-raise, machine-lat-raise | Base |
| Machine Lateral Raise (machine-lat-raise) · lateral_raise | side_delts / – / – | machinelatraise or machine · verify specific station | 2 0 0 0 2 0 0 | seated-db-lat-raise, chest-supported-lat-raise | Check |
| Leaning Cable Lateral Raise (leaning-lat-raise) · lateral_raise | side_delts / – / – | cable · check per-side clock, confirm bilateral or sequential setup | 2 0 0 0 2 0 0 | seated-db-lat-raise, chest-supported-lat-raise | Check |
| Side-Lying Lateral Raise (side-lying-raise) · lateral_raise | side_delts / – / – | dumbbell+bench · check per-side clock | 2 0 0 0 2 0 0 | seated-db-lat-raise, chest-supported-lat-raise | Check |
| Single-Arm Cable Lateral Raise (single-cable-raise) · lateral_raise | side_delts / – / – | cable · check per-side clock | 2 0 0 0 2 0 0 | Review | Hold |
| Behind-the-Back Cable Lateral Raise (cable-behind-back-lateral) · lateral_raise | side_delts / – / – | cable · check per-side clock, confirm bilateral or sequential setup | 2 0 0 0 2 0 0 | seated-db-lat-raise, chest-supported-lat-raise | Check |
| Seated Dumbbell Lateral Raise (seated-db-lat-raise) · lateral_raise | side_delts / – / – | dumbbell+bench | 2 0 0 0 2 0 0 | chest-supported-lat-raise, machine-lat-raise | Base |
| Single-Arm Dumbbell Lateral Raise (single-db-lat-raise) · lateral_raise | side_delts / – / – | dumbbell [per side] · price both sides where applicable | 2 0 0 0 2 0 0 | seated-db-lat-raise, chest-supported-lat-raise | Check |
| Chest-Supported Dumbbell Lateral Raise (chest-supported-lat-raise) · lateral_raise | side_delts / – / – | dumbbell+inclinebench | 2 0 0 0 2 0 0 | seated-db-lat-raise, machine-lat-raise | Base |
| Seated Cable Lateral Raise (seated-cable-lat-raise) · lateral_raise | side_delts / – / – | cable+bench · confirm bilateral or sequential setup | 2 0 0 0 2 0 0 | seated-db-lat-raise, chest-supported-lat-raise | Check |
| Cuff Cable Lateral Raise (cuff-cable-lat-raise) · lateral_raise | side_delts / – / – | cable [per side] · cuff attachment, price both sides where applicable | 2 0 0 0 2 0 0 | seated-db-lat-raise, chest-supported-lat-raise | Check |

### Complex raise

Multi-plane shoulder work. Check front delts and traps before treating as pure abduction.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Lu Lateral Raise (db-lu-raise) · lateral_raise | side_delts / – / – | dumbbell | 2 0 0 0 2 0 0 | Review | Hold · confirm execution and role before automation |
| Dumbbell 6-Way Lateral Raise (db-6-way-raise) · lateral_raise | side_delts / – / – | dumbbell | 2 0 0 0 2 0 0 | Review | Hold · confirm execution and role before automation |

### Upright row

Side delts and upper traps. Check elbow flexor contribution and tolerated path.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Upright Row (upright-row) · lateral_raise | side_delts / – / traps | barbell | 4 0 0 0 2 0 0 | Review | Check · Upright row needs compound and elbow-demand review. · check elbow and grip |
| Dumbbell Upright Row (db-upright-row) · lateral_raise | side_delts / – / traps | dumbbell | 4 0 0 0 2 0 0 | Review | Check · Upright row needs compound and elbow-demand review. · check elbow and grip |
| Cable Upright Row (cable-upright-row) · lateral_raise | side_delts / – / traps | cable | 4 0 0 0 2 0 0 | Review | Check · Upright row needs compound and elbow-demand review. · check elbow and grip |

### Overhead press

Front delts and triceps. Check side-delt exposure and lockout role.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Machine Shoulder Press (machine_ohp) · vertical_press | front_delts / triceps / side_delts | machine · verify specific station | 2 0 0 0 3 2 0 | seated-db-press, db-shoulder | Check |
| Barbell Overhead Press (barbell_ohp) · vertical_press | front_delts / triceps / side_delts | barbell+rack | 4 2 1 1 4 2 0 | machine_ohp, db-shoulder | Check · Compare overhead press identities and side-delt credits. · check overhead bracing |
| Overhead Press (ohp) · vertical_press | front_delts / triceps / – | barbell+rack | 5 0 0 0 3 1 0 | db-shoulder, arnold | Check · Compare overhead press identities and side-delt credits. · check related IDs before duplicating or pooling history · check overhead bracing |
| Dumbbell Shoulder Press (db-shoulder) · vertical_press | front_delts / – / triceps | dumbbell | 4 0 0 0 3 1 0 | arnold, seated-ohp | Base |
| Arnold Press (arnold) · vertical_press | front_delts / – / triceps | dumbbell | 4 0 0 0 3 1 0 | db-shoulder, seated-ohp | Base |
| Seated Barbell Press (seated-ohp) · vertical_press | front_delts / triceps / – | barbell+bench+rack | 4 0 0 0 3 1 0 | db-shoulder, arnold | Check · check overhead bracing |
| Seated Dumbbell Press (seated-db-press) · vertical_press | front_delts / – / triceps | dumbbell+bench | 4 0 0 0 3 1 0 | db-shoulder, arnold | Base |
| Smith Machine Shoulder Press (smith-ohp) · vertical_press | front_delts / – / triceps | smith | 4 0 0 0 3 1 0 | db-shoulder, arnold | Base |
| Z Press (z-press) · vertical_press | front_delts / triceps / – | barbell+rack | 5 0 0 0 3 1 0 | db-shoulder, arnold | Check · check overhead bracing |
| Bradford Press (bradford-press) · vertical_press | front_delts / triceps / – | barbell+rack | 5 0 0 0 3 1 0 | db-shoulder, arnold | Check · check overhead bracing |
| Pin Press (Overhead) (pin-press-ohp) · vertical_press | front_delts / – / – | barbell+rack · confirm rack configuration and stops | 5 0 0 0 3 1 0 | Review | Hold · Check triceps as in other overhead presses. · check overhead bracing |

### Angled press

Anterior shoulder and triceps. Verify pressing angle and chest exposure.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Landmine Press (landmine-press) · vertical_press | front_delts / – / triceps,chest | landmine or barbell · require secured landmine pivot and bar | 4 0 0 0 3 1 0 | Review | Hold |
| Viking Press (viking-press) · vertical_press | front_delts / – / triceps | machineshoulder or machine · confirm Viking attachment, verify specific station | 4 0 0 0 3 1 0 | Review | Hold |

### Unspecified AD press

Require execution definition before assigning a region or permitting a swap.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| AD Press (Barbell) (ad-press-barbell) · vertical_press | front_delts / triceps / – | barbell+inclinebench+rack | 4 0 0 0 3 1 0 | Review | Hold · Confirm exact press definition before automated selection. · check overhead bracing |
| AD Press (Smith Machine) (ad-press-smith) · vertical_press | front_delts / – / triceps | smith+inclinebench | 4 0 0 0 3 1 0 | Review | Hold · Confirm exact press definition before automated selection. · check overhead bracing |

### Pike press

Front delts and triceps. Preserve body angle.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Pike Push-Up (pike-pushup) · vertical_press | front_delts / – / triceps | bodyweight | 4 0 0 0 3 1 0 | Review | Base |

### Push press

Front delts and triceps plus leg drive. Never replace strict practice automatically.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Barbell Push Press (push-press) · vertical_press | front_delts / – / triceps | barbell+rack | 5 0 0 0 3 1 0 | Review | Check · check overhead bracing |

### Front raise

Shoulder flexion. Keep anterior delt target separate from overhead pressing.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Front Raise (front-raise) · vertical_press | front_delts / – / – | dumbbell | 2 0 0 0 3 0 0 | Review | Hold · Front raise classified as vertical press. Split flexion from pressing. · review function before direct credit · check shoulder versus pressing model |
| Cable Front Raise (cable-front-raise) · vertical_press | front_delts / – / – | cable | 2 0 0 0 3 0 0 | Review | Hold · Front raise classified as vertical press. Split flexion from pressing. · review function before direct credit · check shoulder versus pressing model |
| Plate Front Raise (plate-front-raise) · vertical_press | front_delts / – / – | dumbbell · plate required, dumbbell token not proof | 2 0 0 0 3 0 0 | Review | Hold · Front raise classified as vertical press. Split flexion from pressing. · review function before direct credit · check shoulder versus pressing model |

### Y raise

Check lower trapezius and scapular rotation. Side-delt-only credit needs review.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Cable Y-Raise (cable-y-raise) · vertical_press | side_delts / – / – | cable | 2 0 0 0 0 0 0 | Review | Hold · Scapular rotation coded as pressing. Do not count as pressing practice. · review function before direct credit · systemic only |
| Prone Y-Raise (prone-y-raise) · vertical_press | side_delts / – / – | inclinebench or bench | 2 0 0 0 0 0 0 | Review | Hold · Scapular rotation coded as pressing. Do not count as pressing practice. · review function before direct credit · systemic only |

### Curl

Biceps emphasis. Preserve shoulder position, support and grip if prescribed.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Preacher Curl (preacher_curl) · elbow_flexion | biceps / – / – | machine or dumbbell+bench · generic station alternative needs exact identity | 1 0 0 1 0 1 0 | cable_curl, db_curl | Check |
| Cable Curl (cable_curl) · elbow_flexion | biceps / – / – | cable | 1 0 0 1 0 1 0 | db_curl, preacher_curl | Base |
| Dumbbell Curl (db_curl) · elbow_flexion | biceps / – / – | dumbbell | 1 0 0 1 0 1 0 | cable_curl, bb-curl | Base |
| Incline Dumbbell Curl (inc-curl) · elbow_flexion | biceps / – / – | dumbbell+inclinebench or dumbbell+bench · verify incline adjustment | 2 0 0 1 0 2 0 | seated-incline-curl, bayesian-curl | Check |
| Bayesian Cable Curl (bayesian-curl) · elbow_flexion | biceps / – / – | cable · check per-side clock | 2 0 0 1 0 2 0 | seated-incline-curl, inc-curl | Check |
| EZ-Bar Curl (ez-curl) · elbow_flexion | biceps / – / – | ezbar or barbell | 2 0 0 1 0 2 0 | band-curl, machine-curl | Check · Retain implement and grip differences. |
| Barbell Curl (bb-curl) · elbow_flexion | biceps / – / – | barbell | 2 0 0 1 0 2 0 | band-curl, machine-curl | Check · Retain implement and grip differences. |
| Band Curl (band-curl) · elbow_flexion | biceps / – / – | bands | 2 0 0 1 0 2 0 | machine-curl, drag-curl | Base |
| Concentration Curl (concentration-curl) · elbow_flexion | biceps / – / – | dumbbell · check per-side clock | 2 0 0 1 0 2 0 | band-curl, machine-curl | Check |
| Spider Curl (spider-curl) · elbow_flexion | biceps / – / – | dumbbell+inclinebench or dumbbell+bench · verify incline adjustment | 2 0 0 1 0 2 0 | band-curl, machine-curl | Check |
| Machine Curl (machine-curl) · elbow_flexion | biceps / – / – | machinecurl or machine · verify specific station | 2 0 0 1 0 2 0 | band-curl, drag-curl | Check |
| Drag Curl (drag-curl) · elbow_flexion | biceps / – / – | barbell | 2 0 0 1 0 2 0 | band-curl, waiter-curl | Base |
| Single-Arm Cable Curl (single-cable-curl) · elbow_flexion | biceps / – / – | cable · check per-side clock | 2 0 0 1 0 2 0 | Review | Hold |
| EZ-Bar Cable Curl (ez-cable-curl) · elbow_flexion | biceps / – / – | cable · verify EZ attachment | 2 0 0 1 0 2 0 | band-curl, drag-curl | Check |
| Waiter Curl (waiter-curl) · elbow_flexion | biceps / – / – | dumbbell | 2 0 0 1 0 2 0 | band-curl, drag-curl | Base |
| Seated Incline Cable Curl (seated-incline-curl) · elbow_flexion | biceps / – / – | cable+inclinebench or cable+bench | 2 0 0 1 0 2 0 | inc-curl, bayesian-curl | Check · Verify shoulder position before replacing incline curl. |
| Behind-the-Back Cable Bicep Curl (cable-behind-back-curl) · elbow_flexion | biceps / – / – | cable · check per-side clock | 2 0 0 1 0 2 0 | seated-incline-curl, inc-curl | Check · Verify shoulder position before replacing incline curl. |

### Neutral curl

Elbow flexors including brachialis and brachioradialis. Check forearm exposure. No dedicated wrist credit.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Hammer Curl (hammer) · elbow_flexion | biceps / – / forearms | dumbbell | 2 0 0 1 0 2 0 | rope-hammer-curl, cross-hammer | Base |
| Cable Rope Hammer Curl (rope-hammer-curl) · elbow_flexion | biceps / – / forearms | cable · verify rope attachment | 2 0 0 1 0 2 0 | hammer, cross-hammer | Check |
| Cross-Body Hammer Curl (cross-hammer) · elbow_flexion | biceps / – / forearms | dumbbell · check per-side clock | 2 0 0 1 0 2 0 | hammer, rope-hammer-curl | Check |
| Incline Hammer Curl (incline-hammer) · elbow_flexion | biceps / – / – | dumbbell+inclinebench or dumbbell+bench · verify incline adjustment | 2 0 0 1 0 2 0 | hammer, rope-hammer-curl | Check · Hammer grip conflicts with generic curl pattern. |
| Pinwheel Curl (pinwheel-curl) · elbow_flexion | biceps / – / – | dumbbell · check per-side clock | 2 0 0 1 0 2 0 | hammer, rope-hammer-curl | Check · Pinwheel grip needs neutral-pattern review. |

### Pronated curl

Review biceps-only emphasis and brachioradialis contribution. No wrist flexion equivalence.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Reverse EZ-Bar Curl (reverse-curl) · elbow_flexion | biceps / forearms / – | ezbar | 2 0 0 1 0 2 0 | Review | Check · Reconcile pronated curl roles. No wrist-flexor quota. · Retain implement and grip differences. |
| Reverse-Grip Barbell Curl (rev-grip-curl) · elbow_flexion | biceps / – / – | barbell | 2 0 0 1 0 2 0 | Review | Hold · Reconcile pronated curl roles. No wrist-flexor quota. · Reverse grip marked neutral. Confirm pronation. · Retain implement and grip differences. |

### Rotating curl

Separate lifting and lowering grips. Check forearm exposure.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Zottman Curl (zottman-curl) · elbow_flexion | biceps / forearms / – | dumbbell | 2 0 0 1 0 2 0 | Review | Base |

### Body curl

Elbow flexors. Verify pulling angle and anchorage.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Doorway Biceps Curl (doorway-biceps-curl) · elbow_flexion | biceps / – / forearms | bodyweight · verify rated anchor, no automatic doorway assumption, require verified load-rated support | 1 0 0 3 0 2 0 | Review | Hold |

### Arm-side extension

Triceps. Preserve arm path and handle preference. Verify unspecified machines.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Cable Triceps Extension (cable_triceps) · elbow_extension | triceps / – / – | cable | 1 0 0 0 0 1 0 | pushdown, machine-ext | Base |
| Tricep Pushdown (Bar) (pushdown) · elbow_extension | triceps / – / – | cable | 2 0 0 0 0 2 0 | underhand-pushdown, rope-pushdown | Base |
| Rope Pushdown (rope-pushdown) · elbow_extension | triceps / – / – | cable · verify rope attachment | 2 0 0 0 0 2 0 | pushdown, underhand-pushdown | Check |
| EZ-Bar Pushdown (ez-pushdown) · elbow_extension | triceps / – / – | cable · verify EZ attachment | 2 0 0 0 0 2 0 | pushdown, underhand-pushdown | Check |
| V-Bar Pushdown (v-bar-pushdown) · elbow_extension | triceps / – / – | cable · verify V handle | 2 0 0 0 0 2 0 | pushdown, underhand-pushdown | Check |
| Straight-Bar Pushdown (straight-bar-pushdown) · elbow_extension | triceps / – / – | cable · verify straight handle | 2 0 0 0 0 2 0 | pushdown, underhand-pushdown | Check |
| Dual-Rope Pushdown (dual-rope-pushdown) · elbow_extension | triceps / – / – | cable · verify rope attachment | 2 0 0 0 0 2 0 | pushdown, underhand-pushdown | Check |
| Single-Arm Pushdown (single-pushdown) · elbow_extension | triceps / – / – | cable · check per-side clock | 2 0 0 0 0 2 0 | Review | Hold |
| Machine Triceps Extension (machine-ext) · elbow_extension | triceps / – / – | machineext or machine · verify specific station | 2 0 0 0 0 2 0 | pushdown, underhand-pushdown | Check |
| Reverse-Grip Pushdown (underhand-pushdown) · elbow_extension | triceps / – / – | cable | 2 0 0 0 0 2 0 | pushdown, rope-pushdown | Base |
| Cross-Body Cable Tricep Extension (cable-cross-body-extension) · elbow_extension | triceps / – / – | cable · check per-side clock | 2 0 0 0 0 2 0 | pushdown, underhand-pushdown | Check |

### Overhead extension

Triceps with overhead angle. No extra long-head set credit.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Overhead Cable Triceps Extension (overhead_cable_triceps) · elbow_extension | triceps / – / – | cable | 1 0 0 0 1 1 0 | db_overhead_triceps, ez-oh-ext | Check · check related IDs before duplicating or pooling history |
| Dumbbell Overhead Triceps Extension (db_overhead_triceps) · elbow_extension | triceps / – / – | dumbbell | 1 0 0 1 1 1 0 | overhead_cable_triceps, ez-oh-ext | Check · check related IDs before duplicating or pooling history |
| Overhead Cable Extension (oh-cable-ext) · elbow_extension | triceps / – / – | cable | 2 0 0 0 0 2 0 | db_overhead_triceps, ez-oh-ext | Check · check related IDs before duplicating or pooling history |
| DB Overhead Extension (db-oh-ext) · elbow_extension | triceps / – / – | dumbbell | 2 0 0 0 0 2 0 | overhead_cable_triceps, ez-oh-ext | Check · check related IDs before duplicating or pooling history |
| EZ-Bar Overhead Extension (ez-oh-ext) · elbow_extension | triceps / – / – | ezbar or barbell | 2 0 0 0 0 2 0 | bands-tricep-ext, leaning-cable-ohext | Base |
| Banded Overhead Tricep Extension (bands-tricep-ext) · elbow_extension | triceps / – / – | bands | 2 0 0 0 0 2 0 | ez-oh-ext, leaning-cable-ohext | Base |
| Leaning Cable Overhead Triceps Extension (leaning-cable-ohext) · elbow_extension | triceps / – / – | cable | 2 0 0 0 0 2 0 | ez-oh-ext, bands-tricep-ext | Base |

### Lying extension

Triceps. Preserve shoulder position and elbow path.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Skull Crusher (skullcrusher) · elbow_extension | triceps / – / – | ezbar+bench or barbell+bench | 2 0 0 0 0 2 0 | lying-db-ext, tate-press | Base |
| Tate Press (tate-press) · elbow_extension | triceps / – / chest | dumbbell | 2 0 0 0 0 2 0 | lying-db-ext, skullcrusher | Base |
| Lying Dumbbell Extension (lying-db-ext) · elbow_extension | triceps / – / – | dumbbell+bench | 2 0 0 0 0 2 0 | tate-press, skullcrusher | Base |

### Pullover extension

Triceps emphasis. Verify shoulder extension contribution and exact range.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| PJR Pullover (pjr-pullover) · elbow_extension | triceps / – / – | ezbar+bench or barbell+bench | 2 0 0 0 0 2 0 | Review | Base |
| Barbell Skullover (barbell-skullover) · elbow_extension | triceps / – / – | barbell · confirm lying support | 2 0 0 0 0 2 0 | Review | Check |

### Kickback

Triceps. Preserve upper-arm support.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Tricep Kickback (tricep-kickback) · elbow_extension | triceps / – / – | dumbbell · check per-side clock | 2 0 0 0 0 2 0 | cable-tri-kickback | Check |
| Cable Triceps Kickback (cable-tri-kickback) · elbow_extension | triceps / – / – | cable · check per-side clock | 2 0 0 0 0 2 0 | tricep-kickback | Check |

### Triceps press

Triceps with chest and anterior shoulder involvement. Check compound classification.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Close-Grip Bench Press (cgbp) · elbow_extension | triceps / – / chest,front_delts | barbell+bench+rack | 4 0 0 0 0 2 0 | jm-press, california-press | Check · check shoulder costs of pressing |
| JM Press (jm-press) · elbow_extension | triceps / – / chest | barbell+bench+rack | 4 0 0 0 0 2 0 | cgbp, california-press | Check · check shoulder costs of pressing |
| California Press (california-press) · elbow_extension | triceps / – / chest | ezbar+bench or barbell+bench | 4 0 0 0 0 2 0 | cgbp, jm-press | Check · check shoulder costs of pressing |

### Body triceps press

Triceps with chest and shoulder involvement. Preserve dip versus push-up role.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Triceps Dip (dips-tri) · elbow_extension | triceps / – / chest,front_delts | dip or dip+bodyweight · verify bodyweight, assistance or external load rules | 4 0 0 0 0 2 0 | diamond-pushup, bench-dip | Check · check shoulder costs of pressing |
| Diamond Push-Up (diamond-pushup) · elbow_extension | triceps / – / chest | bodyweight | 4 0 0 0 0 2 0 | dips-tri, bench-dip | Check · check shoulder costs of pressing |
| Bench Dip (bench-dip) · elbow_extension | triceps / – / chest | bodyweight · verify support surface | 4 0 0 0 0 2 0 | diamond-pushup, dips-tri | Check · check shoulder costs of pressing |

### Squat

Quads. Reconcile glute exposure across depth, stance and bar position. Preserve exact practice.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Back Squat (back_squat) · squat | quads / glutes / – | barbell+rack | 5 5 4 1 0 0 4 | high-bar-squat, low-bar-squat | Base |
| Front Squat (front-squat) · squat | quads / – / glutes,hamstrings | barbell+rack | 5 5 3 0 0 0 4 | smith-squat, goblet | Check · separate supported and loaded axial demand |
| Smith Machine Squat (smith-squat) · squat | quads / – / glutes,hamstrings | smith | 4 2 3 0 0 0 4 | front-squat, goblet | Check · separate supported and loaded axial demand |
| Goblet Squat (goblet) · squat | quads / – / glutes | dumbbell | 4 2 3 0 0 0 4 | front-squat, smith-squat | Check · separate supported and loaded axial demand |
| Bodyweight Squat (bw-squat) · squat | quads / – / glutes | bodyweight | 4 2 3 0 0 0 4 | Review | Check · separate supported and loaded axial demand |
| Box Squat (box-squat) · squat | quads / glutes / hamstrings | barbell+rack · box or depth stop | 5 5 3 0 0 0 4 | front-squat, smith-squat | Check |
| Cyclist Squat (cyclist-squat) · knee_extension | quads / – / glutes | barbell+rack | 5 0 0 0 0 0 3 | Review | Hold · Cyclist squat needs squat-pattern review. |
| Spanish Squat (spanish-squat) · squat | quads / – / – | bands | 2 2 3 0 0 0 4 | Review | Base |
| Zercher Squat (zercher-squat) · squat | quads / glutes / hamstrings,core | barbell+rack | 5 5 3 0 0 0 4 | front-squat, smith-squat | Base |
| Landmine Squat (lm-squat) · squat | quads / – / glutes,hamstrings | landmine or barbell · require secured landmine pivot and bar | 5 5 3 0 0 0 4 | Review | Hold |
| Heels-Elevated Goblet Squat (heels-up-goblet) · squat | quads / – / glutes | dumbbell | 4 2 3 0 0 0 4 | smith-squat, goblet | Check · separate supported and loaded axial demand |
| Banded Resistance Squat (bands-squat) · squat | quads / – / glutes | bands | 4 2 3 0 0 0 4 | goblet, heels-up-goblet | Base |
| High-Bar Back Squat (high-bar-squat) · squat | quads / – / – | barbell+rack | 5 5 3 0 0 0 4 | back_squat, front-squat | Check · Glute contribution absent. Compare with base squat. · Preserve bar position when comparing to base squat. · review bar position and tempo |
| Low-Bar Back Squat (low-bar-squat) · squat | quads / – / – | barbell+rack | 5 5 3 0 0 0 4 | back_squat, front-squat | Check · Glute contribution absent. Compare with base squat. · Preserve bar position when comparing to base squat. · review bar position and tempo |
| Paused Squat (paused-squat) · squat | quads / – / – | barbell+rack · confirm rack configuration and stops | 5 5 3 0 0 0 4 | Review | Check · Glute contribution absent. Compare with base squat. · review bar position and tempo |
| Pin Squat (pin-squat) · squat | quads / – / – | barbell+rack · confirm rack configuration and stops | 5 5 3 0 0 0 4 | Review | Check · Glute contribution absent. Compare with base squat. · review bar position and tempo |
| Tempo Squat (tempo-squat) · squat | quads / – / – | barbell+rack | 5 5 3 0 0 0 4 | Review | Check · Glute contribution absent. Compare with base squat. · review bar position and tempo |

### Machine squat

Quads. Check hip contribution and support before assigning spinal demand.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Hack Squat (hack_squat) · squat | quads / glutes / – | machine · verify specific station | 3 0 0 0 0 0 3 | pendulum-squat, belt-squat | Check |
| Pendulum Squat (pendulum-squat) · squat | quads / – / glutes,hamstrings | hacksquat or machine · verify specific station | 4 2 3 0 0 0 4 | belt-squat, v-squat | Check · separate supported and loaded axial demand |
| Belt Squat (belt-squat) · squat | quads / – / glutes | beltsquat or machine · verify specific station | 4 2 3 0 0 0 4 | v-squat, pendulum-squat | Check · separate supported and loaded axial demand |
| V-Squat Machine (v-squat) · squat | quads / – / glutes | hacksquat or machine · verify specific station | 4 2 3 0 0 0 4 | pendulum-squat, belt-squat | Check · separate supported and loaded axial demand |

### Split stance

Knee and hip extension. Recheck quad versus glute emphasis, stance and support.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Dumbbell Split Squat (db_split_squat) · squat | quads / glutes / – | dumbbell [per side] · price both sides where applicable | 3 0 1 2 0 0 3 | bulgarian, walking-lunge | Check |
| Bulgarian Split Squat (bulgarian) · squat | quads / glutes / hamstrings | dumbbell · verify support surface, specify alternating versus per-side reps | 4 0 0 0 0 0 3 | walking-lunge, split-squat | Check · review stability, knee and trunk cost |
| Walking Lunge (walking-lunge) · squat | quads / glutes / hamstrings | dumbbell · specify alternating versus per-side reps | 4 0 0 0 0 0 3 | bulgarian, split-squat | Check · review stability, knee and trunk cost |
| Bodyweight Lunge (bw-lunge) · squat | quads / – / glutes | bodyweight · specify alternating versus per-side reps | 4 0 0 0 0 0 3 | bw-bulgarian | Check · review stability, knee and trunk cost |
| BW Bulgarian Split Squat (bw-bulgarian) · squat | quads / glutes / – | bodyweight · verify support surface, specify alternating versus per-side reps, bodyweight flag differs from setup | 4 0 0 0 0 0 3 | bw-lunge | Check · review stability, knee and trunk cost |
| Split Squat (split-squat) · squat | quads / – / glutes,hamstrings | dumbbell · specify alternating versus per-side reps | 4 0 0 0 0 0 3 | bulgarian, walking-lunge | Check · review stability, knee and trunk cost |
| Dumbbell Step-Up (step-up) · squat | quads / glutes / hamstrings | dumbbell+bench · step platform, specify alternating versus per-side reps | 4 0 0 0 0 0 3 | bulgarian, walking-lunge | Check · review stability, knee and trunk cost |
| Reverse Lunge (reverse-lunge) · squat | quads / glutes / hamstrings | dumbbell · specify alternating versus per-side reps | 4 0 0 0 0 0 3 | bulgarian, walking-lunge | Check · review stability, knee and trunk cost |
| Curtsy Lunge (curtsy-lunge) · hip_extension | glutes / – / hamstrings | dumbbell · specify alternating versus per-side reps | 4 0 0 0 0 0 0 | Review | Hold · Protect knee and hip work in lunge variants. · review stability, knee and trunk cost · systemic only |
| Pistol Squat (pistol-squat) · squat | quads / – / glutes | bodyweight · specify assisted versus free, specify alternating versus per-side reps, bodyweight flag differs from setup | 4 0 0 0 0 0 3 | Review | Hold · review stability, knee and trunk cost |
| Step-Through Lunge (step-through-lunge) · hip_extension | glutes / – / quads,hamstrings | dumbbell · specify alternating versus per-side reps | 4 0 0 0 0 0 0 | Review | Hold · Protect knee and hip work in lunge variants. · review stability, knee and trunk cost · systemic only |
| Deficit Dumbbell Reverse Lunge (db-deficit-lunge) · squat | quads / – / glutes,hamstrings | dumbbell · deficit platform, specify alternating versus per-side reps | 4 0 0 0 0 0 3 | bulgarian, walking-lunge | Check · review stability, knee and trunk cost |
| Smith Machine Reverse Lunge (smith-reverse-lunge) · squat | quads / – / glutes,hamstrings | smith · specify alternating versus per-side reps | 4 0 0 0 0 0 3 | bulgarian, walking-lunge | Check · review stability, knee and trunk cost |
| Deficit Dumbbell Step-Up (db-deficit-step-up) · squat | quads / – / glutes,hamstrings | dumbbell+bench · step platform, deficit platform, specify alternating versus per-side reps | 4 0 0 0 0 0 3 | bulgarian, walking-lunge | Check · review stability, knee and trunk cost |

### Wide stance

Check quads, glutes and adductors together. Stance alone does not establish an isolated target.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Sumo Squat (sumo-squat) · squat | glutes / – / quads,hamstrings | dumbbell | 4 2 3 0 0 0 4 | Review | Base |
| Cossack Squat (cossack-squat) · hip_adduction | adductors / – / glutes,quads | dumbbell · specify alternating versus per-side reps | 4 0 0 0 0 0 0 | Review | Hold · Compound squat cannot automatically replace isolated adduction. · review function before direct credit · review stability, knee and trunk cost · systemic only |
| Wide-Stance Sumo Squat (adductor-sumo) · hip_adduction | adductors / – / glutes,quads,hamstrings | dumbbell | 4 0 0 0 0 0 0 | Review | Hold · Compound squat cannot automatically replace isolated adduction. · review function before direct credit · systemic only |
| Barbell Jefferson Squat (jefferson-squat) · squat | quads / glutes / hamstrings,lower_back | barbell | 5 5 3 0 0 0 4 | Review | Base |

### Leg press

Quads and glutes. Preserve range and platform setup.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Leg Press (leg_press) · leg_press | quads / glutes / – | leg_press or machine · generic station alternative needs exact identity | 3 0 0 0 0 0 2 | Review | Check |
| Single-Leg Press (single-leg-press) · squat | quads / – / glutes | legpress or machine · check per-side clock, verify specific station | 4 2 3 0 0 0 4 | Review | Hold · Use leg-press setup and movement rather than squat practice. · review function before direct credit · separate supported and loaded axial demand |

### Knee extension

Quads. Distinguish machine extension and supported bodyweight variations.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Leg Extension (leg_extension) · knee_extension | quads / – / – | machine · verify specific station | 1 0 0 0 0 0 1 | Review | Check |
| Sissy Squat (sissy-squat) · knee_extension | quads / – / – | bodyweight · bodyweight flag differs from setup | 2 0 0 0 0 0 3 | bodyweight-reverse-nordic | Check |
| Bodyweight Reverse Nordic Curl (bodyweight-reverse-nordic) · knee_extension | quads / – / – | bodyweight | 2 0 0 0 0 0 3 | Review | Base |

### Static squat

Isometric quads. Not direct core flexion.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Wall Sit (wall-sit) · core | quads / – / – | bodyweight · verify seconds rather than reps, bodyweight flag differs from setup | 2 0 0 0 0 0 0 | Review | Hold · Wall sit classified as core despite quad primary. · review function before direct credit · systemic only |

### Hip hinge

Hamstrings and glute contribution. Check spinal demands, support and grip.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Romanian Deadlift (rdl) · hip_hinge | hamstrings / glutes / back · L/U 0/0 | barbell | 5 5 5 3 0 0 0 | db_rdl, cable-rdl | Base |
| Dumbbell Romanian Deadlift (db_rdl) · hip_hinge | hamstrings / glutes / back · L/U 0/0 | dumbbell | 3 2 3 2 0 0 0 | rdl, cable-rdl | Check · Compare duplicate DB hinge records for consistent secondary roles. · check related IDs before duplicating or pooling history |
| Dumbbell RDL (db-rdl) · hip_hinge | hamstrings / glutes / lower_back,traps | dumbbell | 4 2 5 3 0 0 0 | cable-rdl, rdl | Check · Compare duplicate DB hinge records for consistent secondary roles. · check related IDs before duplicating or pooling history |
| Good Morning (good-morning) · hip_hinge | hamstrings / – / glutes,lower_back,traps | barbell+rack | 5 5 5 3 0 0 0 | stiff-deadlift, pull-through | Base |
| Single-Leg RDL (slrdl) · hip_hinge | hamstrings / glutes / traps | bodyweight · check per-side clock, bodyweight flag differs from setup | 4 2 5 3 0 0 0 | Review | Hold |
| Stiff-Leg Deadlift (stiff-deadlift) · hip_hinge | hamstrings / – / glutes,lower_back,traps | barbell | 5 5 5 3 0 0 0 | good-morning, cable-rdl | Base |
| Cable Pull-Through (pull-through) · hip_hinge | hamstrings / glutes / lower_back,traps | cable | 4 2 5 3 0 0 0 | good-morning, cable-rdl | Base |
| Cable Romanian Deadlift (cable-rdl) · hip_hinge | hamstrings / glutes / lower_back,traps | cable | 4 2 5 3 0 0 0 | db-rdl, rdl | Base |
| Banded Good Morning (band-good-morning) · hip_hinge | hamstrings / – / glutes,lower_back,traps | bands | 4 2 5 3 0 0 0 | good-morning, pull-through | Base |
| Deficit Dumbbell Romanian Deadlift (deficit-db-rdl) · hip_hinge | hamstrings / glutes / lower_back,traps | dumbbell · deficit platform | 4 2 5 3 0 0 0 | cable-rdl, db-rdl | Check |
| Dumbbell Good Morning (db-good-morning) · hip_hinge | hamstrings / – / glutes,lower_back,traps | dumbbell | 4 2 5 3 0 0 0 | good-morning, stiff-deadlift | Base |

### Deadlift

Review glutes, hamstrings, quads and spinal erectors together. Preserve exact lift. Separate bracing from direct extension.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Conventional Deadlift (conventional_deadlift) · hip_hinge | hamstrings,glutes / back / – · L/U 0/0 | barbell | 7 7 7 5 0 1 1 | Review | Check · check related IDs before duplicating or pooling history · compare spinal, knee and grip costs by variant |
| Deadlift (deadlift) · hip_hinge | lower_back / hamstrings,glutes / traps | barbell | 5 5 5 3 0 0 0 | Review | Hold · Reconcile deadlift primary roles with conventional_deadlift. Do not transfer automatically. · check related IDs before duplicating or pooling history · compare spinal, knee and grip costs by variant |
| Sumo Deadlift (sumo-dl) · hip_extension | glutes / – / lower_back,quads,hamstrings | barbell | 5 0 0 0 0 0 0 | Review | Hold · Sumo deadlift needs hinge review, not a thrust substitute. · review function before direct credit · compare spinal, knee and grip costs by variant · systemic only |
| Trap Bar Deadlift (trap-bar-deadlift) · hip_hinge | lower_back / – / traps,hamstrings,glutes,quads | trapbar or barbell · trap bar required, reject straight-bar fallback | 5 5 5 3 0 0 0 | Review | Hold · Verify knee and hip extension roles, not lower back alone. · compare spinal, knee and grip costs by variant |
| Snatch-Grip Deadlift (snatch-deadlift) · hip_hinge | lower_back / – / traps,hamstrings,glutes | barbell | 5 5 5 3 0 0 0 | Review | Check · compare spinal, knee and grip costs by variant |
| Deficit Barbell Deadlift (deficit-barbell-deadlift) · hip_hinge | hamstrings / glutes / lower_back,traps | barbell · deficit platform | 5 5 5 3 0 0 0 | conventional_deadlift | Check · compare spinal, knee and grip costs by variant |
| Paused Deadlift (paused-deadlift) · hip_hinge | lower_back / – / traps | barbell | 5 5 5 3 0 0 0 | Review | Hold · Reconcile deadlift primary roles with conventional_deadlift. Do not transfer automatically. · compare spinal, knee and grip costs by variant |

### Partial pull

Check pin height, hip contribution, erectors and grip. No full-range deadlift credit.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Rack Pull (rack-pull) · hip_hinge | lower_back / – / traps,hamstrings,glutes | barbell+rack | 5 5 5 3 0 0 0 | Review | Hold · compare spinal, knee and grip costs by variant |

### Swing

Ballistic hip extension. Check glutes and grip. No slow hinge equivalence.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Kettlebell Swing (kb-swing) · hip_hinge | hamstrings / – / glutes,lower_back | kettlebell or dumbbell | 4 2 5 3 0 0 0 | Review | Base |

### Leg curl

Hamstring knee flexion. Preserve position and hip angle when required.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Seated Leg Curl (seated_leg_curl) · knee_flexion | hamstrings / – / – | machine · verify specific station | 1 0 0 0 0 0 1 | lying-curl, band-leg-curl | Check |
| Lying Leg Curl (lying-curl) · knee_flexion | hamstrings / – / – | legcurl or machine · verify specific station | 2 0 0 0 0 0 1 | band-leg-curl, standing-curl | Check |
| Standing Leg Curl (standing-curl) · knee_flexion | hamstrings / – / – | legcurl or machine · check per-side clock, verify specific station | 2 0 0 0 0 0 1 | band-leg-curl, lying-curl | Check |
| Banded Leg Curl (band-leg-curl) · knee_flexion | hamstrings / – / – | bands | 2 0 0 0 0 0 1 | lying-curl, standing-curl | Base |
| Slider Leg Curl (slider-curl) · knee_flexion | hamstrings / – / – | bodyweight · sliders or suitable surface, check true load basis before automatic issuance, bodyweight flag differs from setup | 2 0 0 0 0 0 1 | Review | Check |
| Single-Leg Lying Curl (single-lying-curl) · knee_flexion | hamstrings / – / – | legcurl or machine · check per-side clock, verify specific station | 2 0 0 0 0 0 1 | Review | Hold |

### Anchored knee flexion

Hamstrings. Check knee flexion, assistance and hip extension separately.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Nordic Curl (nordic) · knee_flexion | hamstrings / – / – | bodyweight · verify secure ankle restraint, bodyweight flag differs from setup | 2 0 0 0 0 0 1 | Review | Check · review eccentric, trunk and knee costs |
| Glute-Ham Raise (ghr) · hip_hinge | hamstrings / – / glutes,calves | bodyweight · glute-ham developer or secured support, bodyweight flag differs from setup | 4 2 5 3 0 0 0 | Review | Hold · Do not omit knee flexion from glute-ham raise. · review function before direct credit · review eccentric, trunk and knee costs |

### Loaded spinal flexion

Review controlled spinal movement and hamstring lengthening. No knee curl credit.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Jefferson Curl (jefferson-curl) · knee_flexion | hamstrings / – / glutes,lower_back | dumbbell | 2 0 0 0 0 0 1 | Review | Hold · Jefferson curl is not a knee curl. Remove knee-flexion equivalence. · review function before direct credit · review eccentric, trunk and knee costs |

### Back extension

Check trunk versus hip movement and erector emphasis. Separate holds and reps.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Superman Hold (superman) · hip_hinge | lower_back / – / – | bodyweight · verify seconds rather than reps, bodyweight flag differs from setup | 2 4 5 3 0 0 0 | Review | Hold · Hold is not dynamic loaded hinging. · review function before direct credit · grip rating on unloaded hold needs review |
| 45° Back Extension (back-ext-45) · hip_hinge | lower_back / glutes / hamstrings,traps | bench · 45-degree back extension station | 4 4 5 3 0 0 0 | Review | Hold |

### Reverse hyper

Hip extension. Check glute, hamstring and erector roles.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Reverse Hyperextension (reverse-hyper) · hip_extension | glutes / – / hamstrings,lower_back | reversehyper or machine · verify specific station | 2 0 0 0 0 0 0 | Review | Check · systemic only |

### Hip thrust

Glutes. Check support, range and hamstring contribution.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Hip Thrust (hip_thrust) · hip_extension | glutes / – / hamstrings | barbell+bench or smith+bench or machine · generic station alternative needs exact identity, verify thrust support, pad and load basis | 3 2 1 1 0 0 0 | db-hip-thrust, machine-hip-thrust | Check · compare setup, compound and loading flags with related hip-extension variants |
| Barbell Hip Thrust (hip-thrust) · hip_extension | glutes / – / hamstrings | barbell+bench · verify thrust support, pad and load basis | 4 0 0 0 0 0 0 | db-hip-thrust, machine-hip-thrust | Check · compare setup, compound and loading flags with related hip-extension variants · check related IDs before duplicating or pooling history · systemic only |
| Dumbbell Hip Thrust (db-hip-thrust) · hip_extension | glutes / – / hamstrings | dumbbell+bench · verify thrust support, pad and load basis | 4 0 0 0 0 0 0 | machine-hip-thrust, smith-hip-thrust | Check · systemic only |
| Single-Leg Hip Thrust (sl-hip-thrust) · hip_extension | glutes / – / hamstrings | bodyweight · verify support surface, check per-side clock, check true load basis before automatic issuance, bodyweight flag differs from setup | 4 0 0 0 0 0 0 | Review | Hold · systemic only |
| Machine Hip Thrust (machine-hip-thrust) · hip_extension | glutes / – / hamstrings | hipthrustmachine or machine · verify thrust support, pad and load basis, verify specific station | 4 0 0 0 0 0 0 | db-hip-thrust, smith-hip-thrust | Check · systemic only |
| Smith Machine Hip Thrust (smith-hip-thrust) · hip_extension | glutes / – / hamstrings | smith+bench · verify thrust support, pad and load basis | 4 0 0 0 0 0 0 | db-hip-thrust, machine-hip-thrust | Check · systemic only |
| B-Stance Hip Thrust (bstance-hip-thrust) · hip_extension | glutes / – / hamstrings | dumbbell+bench · check per-side clock, verify thrust support, pad and load basis | 4 0 0 0 0 0 0 | db-hip-thrust, machine-hip-thrust | Check · systemic only |
| Kas Glute Bridge (kas-glute-bridge) · hip_extension | glutes / – / hamstrings | barbell+bench · verify thrust support, pad and load basis | 4 0 0 0 0 0 0 | db-hip-thrust, machine-hip-thrust | Check · systemic only |
| Banded Hip Thrust (band-hip-thrust) · hip_extension | glutes / – / hamstrings | bands · verify support surface, check true load basis before automatic issuance | 4 0 0 0 0 0 0 | db-hip-thrust, bstance-hip-thrust | Check · systemic only |

### Bridge

Glutes. Preserve floor support and loading type.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Glute Bridge (glute-bridge) · hip_extension | glutes / – / hamstrings | bodyweight · check true load basis before automatic issuance, bodyweight flag differs from setup | 4 0 0 0 0 0 0 | Review | Hold · compare setup, compound and loading flags with related hip-extension variants · systemic only |
| Frog Pump (frog-pump) · hip_extension | glutes / – / – | bodyweight · bodyweight flag differs from setup | 2 0 0 0 0 0 0 | bodyweight-floor-glute-bridge | Check · systemic only |
| Bodyweight Floor Glute Bridge (bodyweight-floor-glute-bridge) · hip_extension | glutes / – / hamstrings | bodyweight | 2 0 0 0 0 0 0 | frog-pump | Check · compare setup, compound and loading flags with related hip-extension variants · systemic only |

### Hip kickback

Confirm rearward hip extension versus lateral abduction. Do not infer abductor coverage.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Cable Kickback (cable-kickback) · hip_abduction | glutes / – / – | cable · check per-side clock | 2 0 0 0 0 0 0 | Review | Hold · Kickback classified as abduction. Verify direction before credit. · review function before direct credit · systemic only |
| Glute Kickback Machine (glute-kickback-machine) · hip_abduction | glutes / – / – | kickback or machine · verify specific station | 2 0 0 0 0 0 0 | Review | Hold · Kickback classified as abduction. Verify direction before credit. · review function before direct credit · systemic only |

### Hip abduction

Hip abductors including gluteal contributors. Avoid duplicate parent credit.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Hip Abduction Machine (hip-abduction) · hip_abduction | abductors / – / glutes | abduction or machine · verify specific station | 2 0 0 0 0 0 0 | lateral-walk, band-abduction | Check · systemic only |
| Cable Hip Abduction (cable-abduction) · hip_abduction | abductors / – / glutes | cable · check per-side clock | 2 0 0 0 0 0 0 | lateral-walk, band-abduction | Check · systemic only |
| Banded Lateral Walk (lateral-walk) · hip_abduction | abductors / – / glutes | bands | 2 0 0 0 0 0 0 | band-abduction, hip-abduction | Check · systemic only |
| Standing Cable Hip Abduction (standing-cable-abduction) · hip_abduction | abductors / – / glutes | cable · check per-side clock | 2 0 0 0 0 0 0 | lateral-walk, band-abduction | Check · systemic only |
| Side-Lying Hip Abduction (side-lying-abduction) · hip_abduction | abductors / – / glutes | bodyweight · check per-side clock, bodyweight flag differs from setup | 2 0 0 0 0 0 0 | Review | Check · systemic only |
| Seated Banded Abduction (band-abduction) · hip_abduction | abductors / – / glutes | bands | 2 0 0 0 0 0 0 | lateral-walk, hip-abduction | Check · systemic only |

### Hip adduction

Adductors. Check isometric and trunk demands separately.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Copenhagen Plank (copenhagen) · hip_adduction | adductors / – / core | bodyweight · verify raised support | 2 0 0 0 0 0 0 | Review | Check · systemic only |
| Hip Adduction Machine (adduction-machine) · hip_adduction | adductors / – / – | adduction or machine · verify specific station | 2 0 0 0 0 0 0 | cable-adduction | Check · systemic only |
| Cable Hip Adduction (cable-adduction) · hip_adduction | adductors / – / – | cable · check per-side clock | 2 0 0 0 0 0 0 | adduction-machine | Check · systemic only |
| Banded Hip Adduction (band-adduction) · hip_adduction | adductors / – / – | bands | 2 0 0 0 0 0 0 | Review | Hold · systemic only |

### Straight-knee calf

Plantar flexors. Verify knee angle and support.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Standing Calf Raise (standing_calf) · calf | calves / – / – | machine · verify specific station | 1 0 0 0 0 0 1 | smith-calf, db_calf_raise | Check |
| Dumbbell Calf Raise (db_calf_raise) · calf | calves / – / – | dumbbell | 1 0 0 1 0 0 1 | standing_calf, smith-calf | Base |
| Smith Calf Raise (smith-calf) · calf | calves / – / – | smith | 2 0 0 0 0 0 0 | donkey-calf, db_calf_raise | Check · systemic only |
| Bodyweight Calf Raise (bw-calf) · calf | calves / – / – | bodyweight | 2 0 0 0 0 0 0 | Review | Check · systemic only |
| Donkey Calf Raise (donkey-calf) · calf | calves / – / – | calfmachine or machine · verify specific station | 2 0 0 0 0 0 0 | smith-calf, db_calf_raise | Check · systemic only |
| Single-Leg Calf Raise (single-calf) · calf | calves / – / – | dumbbell · check per-side clock | 2 0 0 0 0 0 0 | Review | Hold · systemic only |
| Single-Leg BW Calf Raise (bw-single-calf) · calf | calves / – / – | bodyweight · check per-side clock, bodyweight flag differs from setup | 2 0 0 0 0 0 0 | Review | Hold · systemic only |

### Seated calf

Bent-knee plantar flexion. Preserve knee position.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Seated Calf Raise (seated-calf) · calf | calves / – / – | calfmachine or machine · verify specific station | 2 0 0 0 0 0 0 | Review | Check · systemic only |

### Platform calf

Plantar flexors. Check actual knee position rather than inferring bent knee from machine.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Leg Press Calf Raise (leg-press-calf) · calf | calves / – / – | legpress or machine · require actual leg press, verify specific station | 2 0 0 0 0 0 0 | Review | Hold · Verify bent-knee label against actual knee angle. · systemic only |
| Hack Squat Calf Raise (hack-calf) · calf | calves / – / – | hacksquat or machine · verify specific station | 2 0 0 0 0 0 0 | Review | Hold · Verify bent-knee label against actual knee angle. · systemic only |
| Single-Leg Press Calf Raise (single-leg-press-calf) · calf | calves / – / – | legpress or machine · check per-side clock, require actual leg press, verify specific station | 2 0 0 0 0 0 0 | Review | Hold · Verify bent-knee label against actual knee angle. · systemic only |

### Tibialis

Anterior shin dorsiflexion. Exclude from plantar-flexor minimum.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Banded Tibialis Raise (banded-tib-raise) · dorsiflexion | calves / – / – | bands | 2 0 0 0 0 0 0 | Review | Hold · Dorsiflexion receives calf credit. Separate anterior shin. · review function before direct credit · systemic only |
| Tibialis Raise (tibialis-raise) · dorsiflexion | calves / – / – | bodyweight · bodyweight flag differs from setup | 2 0 0 0 0 0 0 | Review | Hold · Dorsiflexion receives calf credit. Separate anterior shin. · review function before direct credit · systemic only |

### Elevation

Upper traps. Check line of pull, support and grip.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Barbell Shrug (bb-shrug) · shrug | traps / – / – | barbell | 2 0 0 0 0 0 0 | db-shrug, cable-shrug | Check · check grip, shoulder and axial demand · systemic only |
| Dumbbell Shrug (db-shrug) · shrug | traps / – / – | dumbbell | 2 0 0 0 0 0 0 | bb-shrug, cable-shrug | Check · check grip, shoulder and axial demand · systemic only |
| Cable Shrug (cable-shrug) · shrug | traps / – / – | cable | 2 0 0 0 0 0 0 | bb-shrug, db-shrug | Check · check grip, shoulder and axial demand · systemic only |
| Smith Machine Shrug (smith-shrug) · shrug | traps / – / – | smith | 2 0 0 0 0 0 0 | bb-shrug, db-shrug | Check · check grip, shoulder and axial demand · systemic only |
| Machine Shrug (machine-shrug) · shrug | traps / – / – | machineshrug or machine · verify specific station | 2 0 0 0 0 0 0 | bb-shrug, db-shrug | Check · check grip, shoulder and axial demand · systemic only |
| Behind-the-Back Shrug (behind-shrug) · shrug | traps / – / – | barbell+rack | 2 0 0 0 0 0 0 | bb-shrug, db-shrug | Check · check grip, shoulder and axial demand · systemic only |
| Trap Bar Shrug (trap-bar-shrug) · shrug | traps / – / – | trapbar or barbell · trap bar required, reject straight-bar fallback | 2 0 0 0 0 0 0 | Review | Hold · check grip, shoulder and axial demand · systemic only |
| Incline Dumbbell Shrug (incline-shrug) · shrug | traps / – / – | dumbbell+inclinebench or dumbbell+bench · verify incline adjustment | 2 0 0 0 0 0 0 | Review | Check · check grip, shoulder and axial demand · systemic only |
| Incline Bench Dumbbell Shrug (db-incline-shrug) · shrug | traps / – / back · L/U 0/0 | dumbbell+inclinebench or dumbbell+bench · verify incline adjustment | 2 0 0 0 0 0 0 | Review | Check · check grip, shoulder and axial demand · systemic only |

### Scapular shrug

Check retraction versus elevation. Do not assume upper-trap equivalence.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Kelso Shrug (kelso-shrug) · shrug | traps / – / – | machineshrug or machine · verify specific station | 2 0 0 0 0 0 0 | Review | Hold · Retraction is not necessarily upper-trap elevation. · check grip, shoulder and axial demand · systemic only |
| Cable Face Shrug (cable-face-shrug) · shrug | traps / – / – | cable | 2 0 0 0 0 0 0 | Review | Hold · check grip, shoulder and axial demand · systemic only |

### Power shrug

Upper traps and explosive leg drive. Check axial and grip demands.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Power Shrug (power-shrug) · shrug | traps / – / back · L/U 0/0 | barbell | 2 0 0 0 0 0 0 | Review | Hold · check grip, shoulder and axial demand · systemic only |

### Wrist flexion

Wrist flexors. Distinguish grip from dynamic wrist motion.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Wrist Curl (wrist-curl) · wrist_flexion | forearms / – / – | dumbbell | 2 0 0 1 0 0 0 | behind-wrist-curl, cable-wrist-curl | Base |
| Behind-Back Wrist Curl (behind-wrist-curl) · wrist_flexion | forearms / – / – | barbell | 2 0 0 1 0 0 0 | wrist-curl, cable-wrist-curl | Base |
| Cable Wrist Curl (cable-wrist-curl) · wrist_flexion | forearms / – / – | cable | 2 0 0 1 0 0 0 | wrist-curl, behind-wrist-curl | Base |

### Wrist extension

Wrist extensors. Not pronated elbow flexion.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Reverse Wrist Curl (reverse-wrist-curl) · wrist_extension | forearms / – / – | dumbbell | 2 0 0 1 0 0 0 | Review | Base |

### Radial deviation

Radial deviation. Preserve direction.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Hammer Radial Wrist Deviation (hammer-radial-dev) · wrist_deviation | forearms / – / – | bodyweight · lever implement missing, check true load basis before automatic issuance, bodyweight flag differs from setup | 2 0 0 1 0 0 0 | Review | Hold |
| Cable Radial Wrist Deviation (cable-radial-dev) · wrist_deviation | forearms / – / – | cable | 2 0 0 1 0 0 0 | Review | Base |

### Ulnar deviation

Ulnar deviation. Preserve direction.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Hammer Ulnar Wrist Deviation (hammer-ulnar-dev) · wrist_deviation | forearms / – / – | bodyweight · lever implement missing, check true load basis before automatic issuance, bodyweight flag differs from setup | 2 0 0 1 0 0 0 | Review | Hold · Preserve ulnar direction independently of radial deviation. |
| Band Ulnar Wrist Deviation (band-ulnar-dev) · wrist_deviation | forearms / – / – | bands | 2 0 0 1 0 0 0 | Review | Base |

### Loaded carry

Grip and trunk demands. Preserve side and distance.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Farmer's Carry (farmers) · grip | forearms / – / traps | dumbbell · verify distance or time | 4 0 0 3 0 0 0 | Review | Check · check axial and trunk cost |
| Suitcase Carry (suitcase-carry) · grip | forearms / – / traps,core | dumbbell · check per-side clock, verify distance or time | 4 0 0 3 0 0 0 | Review | Check · check axial and trunk cost |

### Grip hold

Grip. Preserve pinch versus hanging support.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Plate Pinch Hold (plate-pinch) · grip | forearms / – / – | dumbbell · plate required, dumbbell token not proof, verify seconds rather than reps | 2 0 0 3 0 0 0 | Review | Hold |
| Dead Hang (dead-hang) · grip | forearms / – / – | pullup or pullup_bar or pullup_bar+bodyweight · verify seconds rather than reps, verify bodyweight, assistance or external load rules | 2 0 0 3 0 0 0 | towel-hang | Check · hanging grip and shoulder support |
| Towel Dead Hang (towel-hang) · grip | forearms / – / – | pullup or pullup_bar or pullup_bar+bodyweight · towel plus hanging station, verify seconds rather than reps, verify bodyweight, assistance or external load rules | 2 0 0 3 0 0 0 | dead-hang | Check · hanging grip and shoulder support |

### Wrist roller

Wrist flexors or extensors by direction plus grip.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Wrist Roller (wrist-roller) · grip | forearms / – / – | bodyweight · require wrist roller, special gear guard exists outside base token, bodyweight flag differs from setup | 2 0 0 3 0 0 0 | Review | Hold |

### Gripper

Crushing grip. Not interchangeable with wrist motion.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Hand Gripper (gripper) · grip | forearms / – / – | bodyweight · require gripper, special gear guard exists outside base token, bodyweight flag differs from setup | 2 0 0 3 0 0 0 | Review | Hold |

### Neck extension

Extensors. Explicit opt-in, direction and resistance required.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Weighted Neck Extension (neck-extension) · neck | neck / – / – | bodyweight · weighted name needs explicit resistance, bodyweight flag differs from setup | 2 0 0 0 0 0 0 | Review | Hold · no neck-specific fatigue dimension · systemic only |
| Neck Harness Raise (neck-harness) · neck | neck / – / – | bodyweight · require neck harness and resistance, bodyweight flag differs from setup | 2 0 0 0 0 0 0 | Review | Hold · no neck-specific fatigue dimension · systemic only |

### Neck flexion

Flexors. Explicit opt-in and load review.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Weighted Neck Curl (neck-curl) · neck | neck / – / – | bodyweight · weighted name needs explicit resistance, bodyweight flag differs from setup | 2 0 0 0 0 0 0 | Review | Hold · no neck-specific fatigue dimension · systemic only |

### Neck lateral

Lateral flexors. Explicit opt-in and side review.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Lateral Neck Raise (neck-lateral) · neck | neck / – / – | bodyweight · check per-side clock, bodyweight flag differs from setup | 2 0 0 0 0 0 0 | Review | Hold · no neck-specific fatigue dimension · systemic only |

### Trunk flexion

Abdominals. Check pelvic movement and hip-flexor contribution.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Cable Crunch (cable_crunch) · core | core / – / – | cable | 1 0 0 0 0 0 0 | dumbbell_crunch, machine-crunch | Check · systemic only |
| Dumbbell Crunch (dumbbell_crunch) · core | core / – / – | dumbbell | 1 0 0 0 0 0 0 | cable_crunch, machine-crunch | Check · systemic only |
| Bodyweight Crunch (bodyweight_crunch) · core | core / – / – | bodyweight | 1 0 0 0 0 0 0 | reverse-crunch, situp | Check · check related IDs before duplicating or pooling history · systemic only |
| Crunch (crunch) · core | core / – / – | bodyweight · bodyweight flag differs from setup | 2 0 0 0 0 0 0 | reverse-crunch, situp | Check · check related IDs before duplicating or pooling history · systemic only |
| Machine Crunch (machine-crunch) · core | core / – / – | machinecrunch or machine · verify specific station | 2 0 0 0 0 0 0 | cable-reverse-crunch, decline-situp | Check · systemic only |
| Decline Sit-Up (decline-situp) · core | core / – / – | declinebench or bench · verify decline support | 2 0 0 0 0 0 0 | cable-reverse-crunch, machine-crunch | Check · systemic only |
| Reverse Crunch (reverse-crunch) · core | core / – / – | bodyweight · bodyweight flag differs from setup | 2 0 0 0 0 0 0 | situp, crunch | Check · systemic only |
| Cable Reverse Crunch (cable-reverse-crunch) · core | core / – / – | cable | 2 0 0 0 0 0 0 | machine-crunch, decline-situp | Check · systemic only |
| Sit-Up (situp) · core | core / – / – | bodyweight · bodyweight flag differs from setup | 2 0 0 0 0 0 0 | reverse-crunch, crunch | Check · systemic only |
| Incline Dumbbell Weighted Crunch (db-weighted-crunch) · core | core / – / – | dumbbell+inclinebench or dumbbell+bench · verify incline adjustment | 2 0 0 0 0 0 0 | cable-reverse-crunch, machine-crunch | Check · systemic only |

### Leg raise

Check pelvic curl versus isolated hip flexion, hanging grip and support.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Hanging Leg Raise (hanging-raise) · core | core / – / – | pullup or pullup_bar or pullup_bar+bodyweight · verify bodyweight, assistance or external load rules | 2 0 0 0 0 0 0 | Review | Check · Confirm pelvic movement before assigning abdominal credit. · hanging grip and shoulder support · systemic only |
| Lying Leg Raise (leg-raise) · core | core / – / – | bodyweight · bodyweight flag differs from setup | 2 0 0 0 0 0 0 | Review | Check · Confirm pelvic movement before assigning abdominal credit. · systemic only |
| Hanging Knee Raise (hanging-knee) · core | core / – / – | pullup or pullup_bar or pullup_bar+bodyweight · verify bodyweight, assistance or external load rules | 2 0 0 0 0 0 0 | Review | Check · Confirm pelvic movement before assigning abdominal credit. · hanging grip and shoulder support · systemic only |
| Toes to Bar (toes-to-bar) · core | core / – / – | pullup or pullup_bar or pullup_bar+bodyweight · verify bodyweight, assistance or external load rules | 2 0 0 0 0 0 0 | Review | Check · Confirm pelvic movement before assigning abdominal credit. · hanging grip and shoulder support · systemic only |
| V-Up (v-up) · core | core / – / – | bodyweight · bodyweight flag differs from setup | 2 0 0 0 0 0 0 | Review | Check · systemic only |

### Oblique flexion

Check lateral flexion and rotation. Distinguish resisted movement from stabilization.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Bicycle Crunch (bicycle) · core | core / – / – | bodyweight · bodyweight flag differs from setup | 2 0 0 0 0 0 0 | oblique-crunch, hanging-oblique | Check · systemic only |
| Oblique Crunch (oblique-crunch) · core | core / – / – | bodyweight · bodyweight flag differs from setup | 2 0 0 0 0 0 0 | hanging-oblique, bicycle | Check · Check anti-rotation tag against actual movement. · systemic only |
| Hanging Oblique Raise (hanging-oblique) · core | core / – / – | pullup or pullup_bar or pullup_bar+bodyweight · verify bodyweight, assistance or external load rules | 2 0 0 0 0 0 0 | oblique-crunch, bicycle | Check · Check anti-rotation tag against actual movement. · hanging grip and shoulder support · systemic only |
| Cable Side Bend (cable-side-bend) · core | core / – / – | cable · check per-side clock | 2 0 0 0 0 0 0 | Review | Check · systemic only |

### Rotation

Check active trunk rotation versus anti-rotation intent.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Russian Twist (russian-twist) · core | core / – / – | bodyweight · bodyweight flag differs from setup | 2 0 0 0 0 0 0 | Review | Hold · Check anti-rotation tag against actual movement. · systemic only |
| Cable Woodchopper (cable-woodchop) · core | core / – / – | cable | 2 0 0 0 0 0 0 | woodchopper | Check · Check anti-rotation tag against actual movement. · systemic only |
| Low-to-High Cable Chop (woodchopper) · core | core / – / – | cable | 2 0 0 0 0 0 0 | cable-woodchop | Check · Check anti-rotation tag against actual movement. · systemic only |
| Hanging Windshield Wiper (windshield-wiper) · core | core / – / – | pullup or pullup_bar or pullup_bar+bodyweight · verify bodyweight, assistance or external load rules | 2 0 0 0 0 0 0 | Review | Hold · Check anti-rotation tag against actual movement. · hanging grip and shoulder support · systemic only |

### Anti-rotation

Resist trunk rotation. No automatic dynamic chop substitute.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Pallof Press (pallof) · core | core / – / – | cable | 2 0 0 0 0 0 0 | Review | Check · systemic only |

### Anti-extension

Trunk bracing. Verify dynamic or timed work and shoulder demands.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Plank (plank) · core | core / – / – | bodyweight · verify seconds rather than reps | 2 0 0 0 0 0 0 | Review | Check · systemic only |
| Ab Wheel Rollout (ab-wheel) · core | core / – / – | bodyweight · require ab wheel, special gear guard exists outside base token, bodyweight flag differs from setup | 2 0 0 0 0 0 0 | Review | Hold · check shoulder support · systemic only |
| Dead Bug (dead-bug) · core | core / – / – | bodyweight · bodyweight flag differs from setup | 2 0 0 0 0 0 0 | plank, hollow-hold | Check · systemic only |
| Hollow Body Hold (hollow-hold) · core | core / – / – | bodyweight · verify seconds rather than reps, bodyweight flag differs from setup | 2 0 0 0 0 0 0 | Review | Check · systemic only |
| Dragon Flag (dragon-flag) · core | core / – / – | bodyweight · confirm support and clearance, bodyweight flag differs from setup | 2 0 0 0 0 0 0 | Review | Hold · check shoulder support · systemic only |
| Weighted Plank (weighted-plank) · core | core / – / – | dumbbell or dumbbell+bodyweight · confirm loading implement, verify seconds rather than reps, verify bodyweight, assistance or external load rules, check true load basis before automatic issuance | 2 0 0 0 0 0 0 | Review | Check · check shoulder support · systemic only |
| Stir the Pot (stir-pot) · core | core / – / – | bodyweight · confirm stability ball, bodyweight flag differs from setup | 2 0 0 0 0 0 0 | Review | Hold · check shoulder support · systemic only |

### Lateral stability

Anti-lateral flexion and shoulder support.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Side Plank (side-plank) · core | core / – / – | bodyweight · check per-side clock, verify seconds rather than reps | 2 0 0 0 0 0 0 | Review | Check · check shoulder support · systemic only |

### Serratus

Review scapular protraction. Do not assume direct abdominal work.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Serratus Push-Up (serratus-pushup) · core | core / – / – | bodyweight | 2 0 0 0 0 0 0 | Review | Hold · Serratus coded as core. Separate scapular role. · review function before direct credit · check shoulder support · systemic only |
| Cable Serratus Pull (cable-serratus) · core | core / – / – | cable | 2 0 0 0 0 0 0 | Review | Hold · Serratus coded as core. Separate scapular role. · review function before direct credit · systemic only |

### Mountain climber

Verify hip-flexion and conditioning role before awarding direct trunk work.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| Mountain Climber (mountain-climber) · core | core / – / – | bodyweight · bodyweight flag differs from setup | 2 0 0 0 0 0 0 | Review | Check · systemic only |

### L-sit

Hip flexion plus trunk and shoulder support. Check hold duration.

| Exercise and stable ID | Current credits P / S / M | Setup and checks | Fatigue | Candidate IDs | Disposition and concerns |
|---|---|---|---|---|---|
| L-Sit Hold (l-sit) · core | core / – / – | bodyweight · confirm support and clearance, verify seconds rather than reps, bodyweight flag differs from setup | 2 0 0 0 0 0 0 | Review | Hold · check shoulder support · systemic only |


## Prospective credit review

Generated from [muscle-credit-review.mjs](../rewrite-engine/muscle-credit-review.mjs) at ccba55f0. The table compares built-in source credits with the proposed projection. Unchanged means this pass makes no numerical adjustment. It does not certify a record's anatomical accuracy. The earlier tables retain individual concerns and setup notes. Never add parent back and regional totals together.

- A value of 1 contributes a direct set. Values below 1 contribute only to the secondary estimate. The proposed 0.25 press factor is a conservative product choice. It can change without rewriting historical logs. A projection marked Review is unresolved.
- Growth and strength are existing preferred rep ranges. A dash means no strength preference was supplied. A hold or carry needs a time or distance prescription. Check working range, load increment and actual performance before progression.
- Recorded means at least one non-systemic fatigue field was populated. Review means all six non-systemic fields were zero. Do not infer low joint or grip cost. The screen withholds optional technique candidates in those cases.
- Check partner means a potential alternating-superset member only. Require consent, an eligible partner, compatible doses, non-overlapping demands, sufficient recovery, station access and a positive timing result. Ordered sequences remain independent.
- Extensions list candidates from the existing technique compiler for an advanced growth block after the review screen. No automatic permission follows. A fresh exercise, poor readiness, protected work, an unverified attachment, a conflicting pair or a time overrun can still rule one out. A missing entry never erases performed work.

### Credit review 1–48

| Exercise ID | Original → proposed credits | Growth | Strength | Local fatigue | Pair | Possible extensions |
|---|---|---|---|---|---|---|
| barbell_bench | chest 1, triceps 0.5, front_delts 0.5 → chest 1, triceps 0.25, front_delts 0.5 | 6–10 | 3–6 | Recorded | — | — |
| paused_bench | chest 1, triceps 0.5, front_delts 0.5 → chest 1, triceps 0.25, front_delts 0.5 | 5–10 | 3–7 | Recorded | — | — |
| incline_smith | chest 1, triceps 0.5, front_delts 0.5 → chest 1, triceps 0.25, front_delts 0.5 | 8–12 | — | Recorded | — | drop set, rest pause |
| machine_press | chest 1, triceps 0.5, front_delts 0.5 → chest 1, triceps 0.25, front_delts 0.5 | 8–15 | — | Recorded | — | drop set, rest pause |
| cable_fly | Unchanged | 12–20 | — | Recorded | Check partner | myo reps, drop set, lengthened partials, rest pause |
| chest_supported_row | Unchanged | 6–12 | 5–10 | Recorded | — | drop set, rest pause |
| barbell_row | Unchanged | 6–12 | 4–8 | Recorded | — | — |
| neutral_pulldown | Unchanged | 8–12 | — | Recorded | — | drop set, rest pause |
| pullup | Unchanged | 5–12 | 3–8 | Recorded | — | — |
| rear_delt_fly | Unchanged | 12–20 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| cable_lateral_raise | Unchanged | 12–20 | — | Recorded | Check partner | myo reps, drop set, lengthened partials, rest pause |
| band_lateral_raise | Unchanged | 15–30 | — | Recorded | — | — |
| machine_ohp | Unchanged | 8–15 | — | Recorded | — | drop set, rest pause |
| preacher_curl | Unchanged | 8–15 | — | Recorded | Check partner | myo reps, drop set, lengthened partials, rest pause |
| cable_curl | Unchanged | 10–15 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| cable_triceps | Unchanged | 10–15 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| overhead_cable_triceps | Unchanged | 10–15 | — | Recorded | Check partner | myo reps, drop set, lengthened partials, rest pause |
| back_squat | Unchanged | 5–8 | 3–6 | Recorded | — | — |
| hack_squat | Unchanged | 6–12 | — | Recorded | — | drop set, rest pause |
| leg_press | Unchanged | 10–15 | — | Recorded | — | drop set, rest pause |
| leg_extension | Unchanged | 10–20 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| rdl | Unchanged | 6–10 | 4–8 | Recorded | — | — |
| seated_leg_curl | Unchanged | 8–15 | — | Recorded | Check partner | myo reps, drop set, lengthened partials, rest pause |
| hip_thrust | Unchanged | 8–12 | — | Recorded | — | — |
| standing_calf | Unchanged | 8–15 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| cable_crunch | Unchanged | 10–20 | — | Review | — | — |
| incline_db_press | chest 1, triceps 0.5, front_delts 0.5 → chest 1, triceps 0.25, front_delts 0.5 | 8–12 | 5–8 | Recorded | — | — |
| one_arm_db_row | Unchanged | 8–15 | — | Recorded | — | rest pause |
| db_lateral_raise | Unchanged | 12–25 | — | Recorded | — | — |
| db_rear_delt_raise | Unchanged | 12–25 | — | Recorded | — | — |
| db_curl | Unchanged | 8–15 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| db_overhead_triceps | Unchanged | 10–18 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| db_split_squat | Unchanged | 8–15 | — | Recorded | — | — |
| db_rdl | Unchanged | 8–12 | — | Recorded | — | — |
| db_calf_raise | Unchanged | 10–20 | — | Recorded | — | — |
| dumbbell_crunch | Unchanged | 10–20 | — | Review | — | — |
| bodyweight_crunch | Unchanged | 15–30 | — | Review | — | — |
| conventional_deadlift | Unchanged | 4–6 | 2–5 | Recorded | — | — |
| barbell_ohp | Unchanged | 5–10 | 3–6 | Recorded | — | — |
| inc-bb-bench | chest 1, triceps 0.5, front_delts 0.5 → chest 1, triceps 0.25, front_delts 0.5 | 6–10 | 5–8 | Recorded | — | — |
| low-inc-bb-bench | chest 1, triceps 0.5, front_delts 0.5 → chest 1, triceps 0.25, front_delts 0.5 | 6–10 | 5–8 | Recorded | — | — |
| high-inc-bb-bench | chest 1, triceps 0.5, front_delts 0.5 → chest 1, triceps 0.25, front_delts 0.5 | 6–10 | 5–8 | Recorded | — | — |
| db-bench | chest 1, triceps 0.5, front_delts 0.25 → chest 1, triceps 0.25, front_delts 0.25 | 8–12 | 5–8 | Recorded | — | — |
| dips-chest | Unchanged | 6–12 | 5–8 | Recorded | — | — |
| assisted-dip | Unchanged | 8–12 | 5–8 | Recorded | — | — |
| inc-cable-fly | Unchanged | 12–20 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| pec-deck | Unchanged | 12–20 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| smith-bench | chest 1, triceps 0.5, front_delts 0.25 → chest 1, triceps 0.25, front_delts 0.25 | 6–10 | 5–8 | Recorded | — | drop set, rest pause |

### Credit review 49–96

| Exercise ID | Original → proposed credits | Growth | Strength | Local fatigue | Pair | Possible extensions |
|---|---|---|---|---|---|---|
| db-fly | Unchanged | 12–18 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| pushup | Unchanged | 10–20 | 5–8 | Recorded | — | — |
| lat-pulldown | Unchanged | 8–12 | 5–8 | Recorded | — | drop set, rest pause |
| seated-row | Unchanged | 8–12 | 5–8 | Recorded | — | drop set, rest pause |
| tbar-row | Unchanged | 8–12 | 5–8 | Recorded | — | — |
| machine-row | Unchanged | 8–12 | 5–8 | Recorded | — | drop set, rest pause |
| deadlift | lower_back 1, hamstrings 0.5, glutes 0.5, traps 0.25 → hamstrings 1, glutes 1, back 0.5 | 4–6 | 4–6 | Recorded | — | — |
| straight-pulldown | Unchanged | 12–20 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| inv-row | Unchanged | 8–15 | 5–8 | Recorded | — | — |
| superman | Unchanged | 12–20 | — | Recorded | — | — |
| ohp | front_delts 1, triceps 0.5 → front_delts 1, triceps 0.5, side_delts 0.25 | 5–10 | 5–8 | Recorded | — | — |
| db-shoulder | Unchanged | 8–12 | 5–8 | Recorded | — | — |
| rear-fly | rear_delts 1 → rear_delts 1, back 0.25 | 12–20 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| face-pull | Unchanged | 12–20 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| arnold | Unchanged | 8–12 | 5–8 | Recorded | — | — |
| front-raise | Unchanged | 10–15 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| pike-pushup | Unchanged | 8–15 | 5–8 | Recorded | — | — |
| inc-curl | Unchanged | 8–12 | — | Recorded | Check partner | myo reps, drop set, lengthened partials, rest pause |
| bayesian-curl | Unchanged | 10–15 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| ez-curl | Unchanged | 8–12 | — | Recorded | — | — |
| hammer | Unchanged | 10–15 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| bb-curl | Unchanged | 8–12 | — | Recorded | — | — |
| chinup | Unchanged | 6–12 | 5–8 | Recorded | — | — |
| assisted-chinup | Unchanged | 8–12 | 5–8 | Recorded | — | — |
| band-curl | Unchanged | 12–20 | — | Recorded | — | — |
| oh-cable-ext | Unchanged | 10–15 | — | Recorded | Check partner | myo reps, drop set, lengthened partials, rest pause |
| pushdown | Unchanged | 10–15 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| rope-pushdown | Unchanged | 10–15 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| ez-pushdown | Unchanged | 10–15 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| cgbp | Unchanged | 6–10 | 5–8 | Recorded | — | — |
| skullcrusher | Unchanged | 8–12 | — | Recorded | — | — |
| db-oh-ext | Unchanged | 10–15 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| dips-tri | Unchanged | 8–12 | 5–8 | Recorded | — | — |
| diamond-pushup | Unchanged | 10–20 | 5–8 | Recorded | — | — |
| bench-dip | Unchanged | 10–20 | 5–8 | Recorded | — | — |
| front-squat | Unchanged | 5–8 | 5–8 | Recorded | — | — |
| bulgarian | Unchanged | 8–12 | 5–8 | Recorded | — | — |
| smith-squat | Unchanged | 8–12 | 5–8 | Recorded | — | drop set, rest pause |
| goblet | Unchanged | 8–15 | 5–8 | Recorded | — | — |
| walking-lunge | Unchanged | 10–15 | 5–8 | Recorded | — | — |
| bw-squat | Unchanged | 15–25 | 5–8 | Recorded | — | — |
| bw-lunge | Unchanged | 12–20 | 5–8 | Recorded | — | — |
| bw-bulgarian | Unchanged | 10–20 | 5–8 | Recorded | — | — |
| lying-curl | Unchanged | 10–15 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| db-rdl | hamstrings 1, glutes 0.5, lower_back 0.25, traps 0.25 → hamstrings 1, glutes 0.5, back 0.25 | 8–12 | 5–8 | Recorded | — | — |
| good-morning | Unchanged | 8–12 | 5–8 | Recorded | — | — |
| slrdl | Unchanged | 10–15 | 5–8 | Recorded | — | — |
| nordic | Unchanged | 5–10 | — | Recorded | — | — |

### Credit review 97–144

| Exercise ID | Original → proposed credits | Growth | Strength | Local fatigue | Pair | Possible extensions |
|---|---|---|---|---|---|---|
| hip-thrust | Unchanged | 8–12 | 5–8 | Review | — | — |
| db-hip-thrust | Unchanged | 10–15 | 5–8 | Review | — | — |
| cable-kickback | Unchanged | 12–20 | — | Review | — | — |
| sl-hip-thrust | Unchanged | 10–15 | 5–8 | Review | — | — |
| glute-bridge | Unchanged | 12–20 | 5–8 | Review | — | — |
| sumo-dl | Unchanged | 4–8 | 4–8 | Review | — | — |
| seated-calf | Unchanged | 12–20 | — | Review | — | — |
| smith-calf | Unchanged | 10–15 | — | Review | — | — |
| bw-calf | Unchanged | 15–25 | — | Review | — | — |
| hanging-raise | Unchanged | 8–15 | — | Review | — | — |
| leg-raise | Unchanged | 10–20 | — | Review | — | — |
| crunch | Unchanged | 12–25 | — | Review | — | — |
| bicycle | Unchanged | 15–25 | — | Review | — | — |
| russian-twist | Unchanged | 15–25 | — | Review | — | — |
| plank | Unchanged | hold | — | Review | — | — |
| cable-woodchop | Unchanged | 12–20 | — | Review | — | — |
| oblique-crunch | Unchanged | 15–25 | — | Review | — | — |
| hanging-oblique | Unchanged | 10–15 | — | Review | — | — |
| serratus-pushup | core 1 → serratus_anterior 1 | 12–20 | — | Review | — | — |
| cable-serratus | core 1 → serratus_anterior 1 | 12–20 | — | Review | — | — |
| banded-tib-raise | calves 1 → tibialis_anterior 1 | 15–25 | — | Review | — | — |
| bb-shrug | Unchanged | 10–15 | — | Review | — | — |
| db-shrug | Unchanged | 12–20 | — | Review | — | — |
| cable-shrug | Unchanged | 12–20 | — | Review | — | — |
| wrist-curl | Unchanged | 12–20 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| reverse-curl | Unchanged | 10–15 | — | Recorded | — | — |
| farmers | Unchanged | carry | — | Recorded | — | — |
| decline-bench | chest 1, triceps 0.5, front_delts 0.25 → chest 1, triceps 0.25, front_delts 0.25 | 6–10 | 5–8 | Recorded | — | — |
| decline-db-press | chest 1, triceps 0.5, front_delts 0.25 → chest 1, triceps 0.25, front_delts 0.25 | 8–12 | 5–8 | Recorded | — | — |
| incline-machine-press | Unchanged | 8–12 | 5–8 | Recorded | — | drop set, rest pause |
| floor-press | chest 1, triceps 0.5, front_delts 0.25 → chest 1, triceps 0.25, front_delts 0.25 | 6–10 | 5–8 | Recorded | — | — |
| machine-dip | Unchanged | 8–12 | 5–8 | Recorded | — | — |
| high-cable-fly | Unchanged | 12–20 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| incline-pushup | Unchanged | 12–20 | 5–8 | Recorded | — | — |
| decline-pushup | Unchanged | 10–20 | 5–8 | Recorded | — | — |
| cable-press | Unchanged | 10–15 | 5–8 | Recorded | — | drop set, rest pause |
| pendlay-row | Unchanged | 5–8 | 5–8 | Recorded | — | — |
| meadows-row | Unchanged | 8–12 | 5–8 | Recorded | — | — |
| seal-row | Unchanged | 8–12 | 5–8 | Recorded | — | — |
| inc-db-row | Unchanged | 8–12 | 5–8 | Recorded | — | — |
| wide-pulldown | Unchanged | 8–12 | 5–8 | Recorded | — | drop set, rest pause |
| close-pulldown | Unchanged | 8–12 | 5–8 | Recorded | — | drop set, rest pause |
| one-arm-pulldown | Unchanged | 10–15 | 5–8 | Recorded | — | drop set, rest pause |
| assisted-pullup | Unchanged | 8–12 | 5–8 | Recorded | — | — |
| rack-pull | Unchanged | 4–8 | 4–8 | Recorded | — | — |
| kroc-row | Unchanged | 10–20 | 5–8 | Recorded | — | — |
| db-pullover | Unchanged | 10–15 | — | Review | — | — |
| floor-db-pullover | Unchanged | 10–15 | — | Review | — | — |

### Credit review 145–192

| Exercise ID | Original → proposed credits | Growth | Strength | Local fatigue | Pair | Possible extensions |
|---|---|---|---|---|---|---|
| bent-db-pullover | Unchanged | 12–15 | — | Review | — | — |
| seated-ohp | Unchanged | 6–10 | 5–8 | Recorded | — | — |
| seated-db-press | Unchanged | 8–12 | 5–8 | Recorded | — | — |
| smith-ohp | Unchanged | 8–12 | 5–8 | Recorded | — | drop set, rest pause |
| landmine-press | Unchanged | 8–12 | 5–8 | Recorded | — | — |
| machine-lat-raise | Unchanged | 12–20 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| leaning-lat-raise | Unchanged | 12–20 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| cable-rear-fly | Unchanged | 12–20 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| cable-front-raise | Unchanged | 10–15 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| upright-row | Unchanged | 8–12 | 5–8 | Recorded | — | — |
| db-upright-row | Unchanged | 10–15 | 5–8 | Recorded | — | — |
| concentration-curl | Unchanged | 10–15 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| spider-curl | Unchanged | 10–15 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| machine-curl | Unchanged | 10–15 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| rope-hammer-curl | Unchanged | 10–15 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| cross-hammer | Unchanged | 10–15 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| zottman-curl | Unchanged | 10–15 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| drag-curl | Unchanged | 10–15 | — | Recorded | — | — |
| v-bar-pushdown | Unchanged | 10–15 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| straight-bar-pushdown | Unchanged | 10–15 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| dual-rope-pushdown | Unchanged | 10–15 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| single-pushdown | Unchanged | 12–20 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| jm-press | Unchanged | 6–10 | 5–8 | Recorded | — | — |
| tricep-kickback | Unchanged | 12–20 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| machine-ext | Unchanged | 10–15 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| ez-oh-ext | Unchanged | 10–15 | — | Recorded | — | — |
| pendulum-squat | Unchanged | 8–12 | 5–8 | Recorded | — | drop set, rest pause |
| belt-squat | Unchanged | 10–15 | 5–8 | Recorded | — | drop set, rest pause |
| box-squat | Unchanged | 5–8 | 5–8 | Recorded | — | — |
| split-squat | Unchanged | 8–12 | 5–8 | Recorded | — | — |
| step-up | Unchanged | 10–15 | 5–8 | Recorded | — | — |
| reverse-lunge | Unchanged | 10–15 | 5–8 | Recorded | — | — |
| single-leg-press | Unchanged | 10–15 | 5–8 | Recorded | — | drop set, rest pause |
| sissy-squat | Unchanged | 10–20 | — | Recorded | — | — |
| stiff-deadlift | Unchanged | 6–10 | 5–8 | Recorded | — | — |
| standing-curl | Unchanged | 10–15 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| ghr | Unchanged | 6–12 | 5–8 | Recorded | — | — |
| pull-through | Unchanged | 12–20 | 5–8 | Recorded | — | drop set, rest pause |
| kb-swing | Unchanged | 12–20 | 5–8 | Recorded | — | — |
| machine-hip-thrust | Unchanged | 8–12 | 5–8 | Review | — | — |
| smith-hip-thrust | Unchanged | 8–12 | 5–8 | Review | — | — |
| hip-abduction | Unchanged | 12–20 | — | Review | — | — |
| cable-abduction | Unchanged | 12–20 | — | Review | — | — |
| reverse-hyper | Unchanged | 10–15 | — | Review | — | — |
| frog-pump | Unchanged | 15–25 | — | Review | — | — |
| leg-press-calf | Unchanged | 10–15 | — | Review | — | — |
| donkey-calf | Unchanged | 12–20 | — | Review | — | — |
| single-calf | Unchanged | 12–20 | — | Review | — | — |

### Credit review 193–240

| Exercise ID | Original → proposed credits | Growth | Strength | Local fatigue | Pair | Possible extensions |
|---|---|---|---|---|---|---|
| ab-wheel | Unchanged | 8–15 | — | Review | — | — |
| hanging-knee | Unchanged | 10–20 | — | Review | — | — |
| machine-crunch | Unchanged | 12–20 | — | Review | — | — |
| decline-situp | Unchanged | 12–20 | — | Review | — | — |
| toes-to-bar | Unchanged | 8–15 | — | Review | — | — |
| side-plank | Unchanged | hold | — | Review | — | — |
| pallof | Unchanged | 12–20 | — | Review | — | — |
| woodchopper | Unchanged | 12–20 | — | Review | — | — |
| v-up | Unchanged | 12–20 | — | Review | — | — |
| mountain-climber | Unchanged | 20–40 | — | Review | — | — |
| smith-shrug | Unchanged | 12–20 | — | Review | — | — |
| machine-shrug | Unchanged | 12–20 | — | Review | — | — |
| behind-shrug | Unchanged | 12–20 | — | Review | — | — |
| reverse-wrist-curl | Unchanged | 12–20 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| behind-wrist-curl | Unchanged | 15–20 | — | Recorded | — | — |
| wrist-roller | Unchanged | 10–15 | — | Recorded | — | — |
| hammer-radial-dev | Unchanged | 12–20 | — | Recorded | — | — |
| hammer-ulnar-dev | Unchanged | 12–20 | — | Recorded | — | — |
| cable-radial-dev | Unchanged | 12–20 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| band-ulnar-dev | Unchanged | 15–25 | — | Recorded | — | — |
| plate-pinch | Unchanged | hold | — | Recorded | — | — |
| push-press | Unchanged | 4–8 | 4–8 | Recorded | — | — |
| side-lying-raise | Unchanged | 12–20 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| single-cable-raise | Unchanged | 12–20 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| underhand-row | Unchanged | 8–12 | 5–8 | Recorded | — | — |
| underhand-pulldown | Unchanged | 8–12 | 5–8 | Recorded | — | drop set, rest pause |
| single-cable-row | Unchanged | 10–15 | 5–8 | Recorded | — | drop set, rest pause |
| close-cable-row | Unchanged | 8–12 | 5–8 | Recorded | — | drop set, rest pause |
| wide-cable-row | Unchanged | 10–15 | 5–8 | Recorded | — | drop set, rest pause |
| underhand-cable-row | Unchanged | 8–12 | 5–8 | Recorded | — | drop set, rest pause |
| rope-cable-row | Unchanged | 10–15 | 5–8 | Recorded | — | drop set, rest pause |
| dual-cable-row | Unchanged | 8–12 | 5–8 | Recorded | — | drop set, rest pause |
| wide-machine-row | Unchanged | 10–15 | 5–8 | Recorded | — | drop set, rest pause |
| neutral-machine-row | Unchanged | 8–12 | 5–8 | Recorded | — | drop set, rest pause |
| wide-tbar-row | Unchanged | 8–12 | 5–8 | Recorded | — | — |
| kelso-shrug | Unchanged | 12–20 | — | Review | — | — |
| single-cable-curl | Unchanged | 10–15 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| incline-hammer | biceps 1 → biceps 1, forearms 0.25 | 10–15 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| neck-extension | Unchanged | 12–20 | — | Review | — | — |
| neck-curl | Unchanged | 12–20 | — | Review | — | — |
| neck-harness | Unchanged | 12–20 | — | Review | — | — |
| neck-lateral | Unchanged | 12–20 | — | Review | — | — |
| cable-crossover | Unchanged | 12–20 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| squeeze-press | Unchanged | 10–15 | 5–8 | Recorded | — | — |
| tate-press | Unchanged | 10–15 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| z-press | Unchanged | 5–10 | 5–8 | Recorded | — | — |
| cable-y-raise | Unchanged | 12–20 | — | Review | — | — |
| bstance-hip-thrust | Unchanged | 10–15 | 5–8 | Review | — | — |

### Credit review 241–288

| Exercise ID | Original → proposed credits | Growth | Strength | Local fatigue | Pair | Possible extensions |
|---|---|---|---|---|---|---|
| curtsy-lunge | Unchanged | 10–15 | 5–8 | Review | — | — |
| lateral-walk | Unchanged | 15–25 | — | Review | — | — |
| band-leg-curl | Unchanged | 12–20 | — | Recorded | — | — |
| jefferson-curl | hamstrings 1, glutes 0.25, lower_back 0.25 → Review | 8–12 | — | Recorded | — | — |
| bw-single-calf | Unchanged | 15–25 | — | Review | — | — |
| trap-bar-shrug | Unchanged | 10–15 | — | Review | — | — |
| power-shrug | Unchanged | 6–10 | — | Review | — | — |
| dead-hang | Unchanged | hold | — | Recorded | — | — |
| suitcase-carry | Unchanged | carry | — | Recorded | — | — |
| dead-bug | Unchanged | 10–20 | — | Review | — | — |
| hollow-hold | Unchanged | hold | — | Review | — | — |
| dragon-flag | Unchanged | 5–12 | — | Review | — | — |
| cable-side-bend | Unchanged | 12–20 | — | Review | — | — |
| copenhagen | Unchanged | hold | — | Review | — | — |
| cyclist-squat | Unchanged | 8–12 | 5–8 | Recorded | — | — |
| spanish-squat | Unchanged | 12–20 | — | Recorded | — | — |
| incline-cable-press | Unchanged | 10–15 | 5–8 | Recorded | — | drop set, rest pause |
| smith-incline | chest 1, triceps 0.5, front_delts 0.25 → chest 1, triceps 0.25, front_delts 0.5 | 6–10 | 5–8 | Recorded | — | drop set, rest pause |
| low-incline-db | chest 1, triceps 0.5, front_delts 0.5 → chest 1, triceps 0.25, front_delts 0.5 | 8–12 | 5–8 | Recorded | — | — |
| band-pushup | Unchanged | 10–20 | 5–8 | Recorded | — | — |
| svend-press | Unchanged | 12–20 | — | Recorded | — | — |
| yates-row | Unchanged | 8–12 | 5–8 | Recorded | — | — |
| cs-db-row | Unchanged | 8–12 | 5–8 | Recorded | — | — |
| cable-pullover | Unchanged | 12–20 | — | Review | — | — |
| machine-pullover | Unchanged | 10–15 | — | Review | — | — |
| trap-bar-deadlift | Unchanged | 4–8 | 4–8 | Recorded | — | — |
| snatch-deadlift | Unchanged | 4–6 | 4–6 | Recorded | — | — |
| renegade-row | Unchanged | 8–12 | 5–8 | Recorded | — | — |
| band-pulldown | Unchanged | 12–20 | 5–8 | Recorded | — | — |
| cable-upright-row | Unchanged | 10–15 | 5–8 | Recorded | — | drop set, rest pause |
| bradford-press | Unchanged | 8–12 | 5–8 | Recorded | — | — |
| viking-press | Unchanged | 8–12 | 5–8 | Recorded | — | drop set, rest pause |
| rear-band-pull-apart | Unchanged | 15–25 | — | Recorded | — | — |
| plate-front-raise | Unchanged | 12–20 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| prone-y-raise | Unchanged | 12–20 | — | Review | — | — |
| ez-cable-curl | Unchanged | 10–15 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| waiter-curl | Unchanged | 10–15 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| seated-incline-curl | Unchanged | 10–15 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| rev-grip-curl | biceps 1 → biceps 1, forearms 0.5 | 10–15 | — | Recorded | — | — |
| pinwheel-curl | biceps 1 → biceps 1, forearms 0.25 | 10–15 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| underhand-pushdown | Unchanged | 12–20 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| pjr-pullover | Unchanged | 8–12 | — | Recorded | — | — |
| lying-db-ext | Unchanged | 10–15 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| cable-tri-kickback | Unchanged | 12–20 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| california-press | Unchanged | 8–12 | 5–8 | Recorded | — | — |
| zercher-squat | Unchanged | 6–10 | 5–8 | Recorded | — | — |
| lm-squat | Unchanged | 8–12 | 5–8 | Recorded | — | — |
| heels-up-goblet | Unchanged | 10–15 | 5–8 | Recorded | — | — |

### Credit review 289–336

| Exercise ID | Original → proposed credits | Growth | Strength | Local fatigue | Pair | Possible extensions |
|---|---|---|---|---|---|---|
| wall-sit | Unchanged | hold | — | Review | — | — |
| pistol-squat | Unchanged | 5–12 | 5–8 | Recorded | — | — |
| v-squat | Unchanged | 8–12 | 5–8 | Recorded | — | drop set, rest pause |
| cable-rdl | Unchanged | 10–15 | 5–8 | Recorded | — | drop set, rest pause |
| slider-curl | Unchanged | 8–15 | — | Recorded | — | — |
| band-good-morning | Unchanged | 12–20 | 5–8 | Recorded | — | — |
| single-lying-curl | Unchanged | 10–15 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| kas-glute-bridge | Unchanged | 10–15 | 5–8 | Review | — | — |
| band-hip-thrust | Unchanged | 15–25 | 5–8 | Review | — | — |
| glute-kickback-machine | Unchanged | 12–20 | — | Review | — | — |
| sumo-squat | Unchanged | 10–15 | 5–8 | Recorded | — | — |
| step-through-lunge | Unchanged | 10–15 | 5–8 | Review | — | — |
| hack-calf | Unchanged | 10–15 | — | Review | — | — |
| tibialis-raise | calves 1 → tibialis_anterior 1 | 15–25 | — | Review | — | — |
| single-leg-press-calf | Unchanged | 12–20 | — | Review | — | — |
| reverse-crunch | Unchanged | 12–20 | — | Review | — | — |
| cable-reverse-crunch | Unchanged | 12–20 | — | Review | — | — |
| l-sit | Unchanged | hold | — | Review | — | — |
| weighted-plank | Unchanged | hold | — | Review | — | — |
| windshield-wiper | Unchanged | 8–15 | — | Review | — | — |
| stir-pot | Unchanged | 10–20 | — | Review | — | — |
| incline-shrug | traps 1 → traps 1, back 0.25 | 12–20 | — | Review | — | — |
| cable-face-shrug | Unchanged | 12–20 | — | Review | — | — |
| cable-wrist-curl | Unchanged | 12–20 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| gripper | Unchanged | 10–20 | — | Recorded | — | — |
| towel-hang | Unchanged | hold | — | Recorded | — | — |
| back-ext-45 | Unchanged | 12–20 | 5–8 | Recorded | — | — |
| situp | Unchanged | 15–25 | — | Review | — | — |
| adduction-machine | Unchanged | 12–20 | — | Review | — | — |
| cable-adduction | Unchanged | 12–20 | — | Review | — | — |
| band-adduction | Unchanged | 15–25 | — | Review | — | — |
| cossack-squat | Unchanged | 10–15 | 5–8 | Review | — | — |
| adductor-sumo | Unchanged | 10–15 | 5–8 | Review | — | — |
| standing-cable-abduction | Unchanged | 12–20 | — | Review | — | — |
| side-lying-abduction | Unchanged | 15–25 | — | Review | — | — |
| band-abduction | Unchanged | 15–25 | — | Review | — | — |
| db-floor-press | Unchanged | 8–12 | 5–8 | Recorded | — | — |
| db-neutral-press | Unchanged | 8–12 | 5–8 | Recorded | — | — |
| db-incline-fly | Unchanged | 10–15 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| bodyweight-deficit-pushup | Unchanged | 10–20 | 5–8 | Recorded | — | — |
| helms-row | Unchanged | 8–12 | 5–8 | Recorded | — | — |
| kb-gorilla-row | Unchanged | 8–12 | 5–8 | Recorded | — | — |
| t-bar-chest-supported | Unchanged | 8–12 | 5–8 | Recorded | — | drop set, rest pause |
| bodyweight-doorway-row | Unchanged | 12–20 | 5–8 | Recorded | — | — |
| doorway-biceps-curl | Unchanged | 10–20 | — | Recorded | — | — |
| prone-rear-delt-raise | Unchanged | 12–25 | — | Recorded | — | — |
| db-lu-raise | Unchanged | 12–15 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| prone-db-rear-fly | Unchanged | 12–20 | — | Recorded | Check partner | myo reps, drop set, rest pause |

### Credit review 337–384

| Exercise ID | Original → proposed credits | Growth | Strength | Local fatigue | Pair | Possible extensions |
|---|---|---|---|---|---|---|
| cable-behind-back-lateral | Unchanged | 12–15 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| db-6-way-raise | Unchanged | 10–12 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| cable-rear-delt-row | Unchanged | 12–15 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| bands-face-pull | Unchanged | 15–20 | — | Recorded | — | — |
| db-deficit-lunge | Unchanged | 8–12 | 5–8 | Recorded | — | — |
| smith-reverse-lunge | Unchanged | 8–12 | 5–8 | Recorded | — | drop set, rest pause |
| db-deficit-step-up | Unchanged | 10–12 | 5–8 | Recorded | — | — |
| jefferson-squat | Unchanged | 6–10 | 5–8 | Recorded | — | — |
| bodyweight-reverse-nordic | Unchanged | 8–12 | — | Recorded | — | — |
| bands-squat | Unchanged | 15–25 | 5–8 | Recorded | — | — |
| deficit-db-rdl | Unchanged | 8–12 | 5–8 | Recorded | — | — |
| db-good-morning | Unchanged | 10–15 | 5–8 | Recorded | — | — |
| deficit-barbell-deadlift | Unchanged | 4–6 | 4–6 | Recorded | — | — |
| cable-behind-back-curl | Unchanged | 12–15 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| cable-cross-body-extension | Unchanged | 12–15 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| bands-tricep-ext | Unchanged | 15–20 | — | Recorded | — | — |
| db-weighted-crunch | Unchanged | 10–15 | — | Review | — | — |
| bands-chest-press | Unchanged | 12–15 | 5–8 | Recorded | — | — |
| db-incline-shrug | Unchanged | 12–15 | — | Review | — | — |
| high-bar-squat | Unchanged | 5–8 | 5–8 | Recorded | — | — |
| low-bar-squat | Unchanged | 4–8 | 4–8 | Recorded | — | — |
| paused-squat | Unchanged | 3–6 | 3–6 | Recorded | — | — |
| pin-squat | Unchanged | 3–6 | 3–6 | Recorded | — | — |
| tempo-squat | Unchanged | 4–8 | 4–8 | Recorded | — | — |
| spoto-press | chest 1, front_delts 0.25 → chest 1, front_delts 0.25, triceps 0.25 | 3–6 | 3–6 | Recorded | — | — |
| larsen-press | chest 1, front_delts 0.25 → chest 1, front_delts 0.25, triceps 0.25 | 4–8 | 4–8 | Recorded | — | — |
| board-press | chest 1, front_delts 0.25 → chest 1, front_delts 0.25, triceps 0.25 | 3–6 | 3–6 | Recorded | — | — |
| pin-bench | chest 1, front_delts 0.25 → chest 1, front_delts 0.25, triceps 0.25 | 3–6 | 3–6 | Recorded | — | — |
| pause-bench | chest 1, front_delts 0.25 → chest 1, front_delts 0.25, triceps 0.25 | 3–6 | 3–6 | Recorded | — | — |
| paused-deadlift | Unchanged | 3–6 | 3–6 | Recorded | — | — |
| pin-press-ohp | Unchanged | 4–8 | 4–8 | Recorded | — | — |
| barbell-skullover | Unchanged | 8–12 | — | Recorded | — | — |
| seated-db-lat-raise | Unchanged | 12–20 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| single-db-lat-raise | Unchanged | 12–20 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| chest-supported-lat-raise | Unchanged | 12–20 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| seated-cable-lat-raise | Unchanged | 12–20 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| cuff-cable-lat-raise | Unchanged | 12–20 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| seated-rear-fly | Unchanged | 12–20 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| single-cable-rear-fly | Unchanged | 12–20 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| chest-supported-rear-fly | Unchanged | 12–20 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| high-inc-db-press | chest 1, triceps 0.5, front_delts 0.5 → chest 1, triceps 0.25, front_delts 0.5 | 8–12 | 5–8 | Recorded | — | — |
| bottom-half-db-fly | Unchanged | 12–18 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| deficit-pendlay-row | Unchanged | 5–8 | 5–8 | Recorded | — | — |
| low-to-high-face-pull | Unchanged | 12–20 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| leaning-cable-ohext | Unchanged | 10–15 | — | Recorded | Check partner | myo reps, drop set, rest pause |
| ad-press-barbell | Unchanged | 8–12 | 6–10 | Recorded | — | — |
| ad-press-smith | front_delts 1, triceps 0.25 → front_delts 1, triceps 0.5 | 8–12 | 6–10 | Recorded | — | drop set, rest pause |
| bodyweight-floor-glute-bridge | Unchanged | 12–20 | — | Review | — | — |

