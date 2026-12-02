import { defaultLoadingInventoryFor, loadingInventoryInUnit } from './loading.js';
import { validateEngineProgram } from './domain-contracts.js';
import { NextShellAdapterError, canonicalRepRange, canonicalShellSetCount, clearUserPrescriptionOverride, cloneNextDayPrescriptions, getNextShellCell, markUserPrescriptionOverride, nextExerciseIdForShellExercise, norm, range, remapNextShellRoster, removeNextSlotPrescription, resolveLegacyExercise, resolveLegacyExerciseByIdentity, resolveNextShellExerciseId, shellPrescriptionFieldOwner, shellPrescriptionOwners, snapshotNextShellPrescription, snapshotIssuedShellRoster, swapNextSlotPrescriptions } from './shell-projection.js';
import { firstPassingCapacityProgram, alternateSeedCandidates } from './capacity-generation.js';
import { generateProgram } from './generate.js';
import { EXERCISE_MAP } from './exercise-db.js';
import { buildGenerationRecoveryPlan } from './generation-recovery.js';
import { prescriptionForSimulationWeek } from './simulation.js';
import { applyExperienceRirFloor } from './realizer-prescriptions.js';
import { createInitialCycleState } from './cycles.js';
import { SUPPORTED_PHASES } from './phase-policy.js';
import { filterFeasibleLiftPriorities } from './prescription.js';
import { finalizeFreshGeneratedProgram, captureShellBaseProgram, repairProductivePhaseCoverage } from './volume-repair.js';
import { shellExercisePerformableFor as performableFor } from './shell-equipment.js';
export { setShellEquipmentExpander } from './shell-equipment.js';
const DAY_ORDER = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const DAY_SETS = {
    1: ['monday'], 2: ['monday', 'friday'], 3: ['monday', 'wednesday', 'friday'], 4: ['monday', 'wednesday', 'friday', 'sunday'],
    5: ['monday', 'tuesday', 'thursday', 'friday', 'sunday'], 6: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'sunday'], 7: DAY_ORDER
};
const DAY_TO_JS = { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 };
const SESSION_BANDS = {
    s20: { minMinutes: 0, maxMinutes: 20 }, s40: { minMinutes: 20, maxMinutes: 40 }, s60: { minMinutes: 40, maxMinutes: 60 },
    s90: { minMinutes: 60, maxMinutes: 90 }, s120: { minMinutes: 90, maxMinutes: 120 }, s120p: { minMinutes: 120, maxMinutes: 150 }
};
// Preserve the proven session-complexity expectations from the production generator while letting
// Engine 0.56 own the exercise choices and dosage. The old app treated the lower edge as the promise
// and the upper edge as allowance; M48 accidentally collapsed that contract to an upper cap only.
const SESSION_EXERCISES = {
    s20: { hypertrophy: 2, strength: 2, mixed: 2 }, s40: { hypertrophy: 3, strength: 3, mixed: 3 },
    s60: { hypertrophy: 5, strength: 5, mixed: 5 }, s90: { hypertrophy: 7, strength: 6, mixed: 6 },
    s120: { hypertrophy: 9, strength: 8, mixed: 8 }, s120p: { hypertrophy: 11, strength: 10, mixed: 11 }
};
const SUPPORTED_SPLITS = new Set(['full_body', 'upper_lower', 'ppl', 'ulppl', 'pplul', 'custom', 'hybrid', 'phul', 'phat', 'bro', 'arnold', 'five_three_one', 'five31_beginner', 'strength_fb', 'academy_prep', 'texas', 'gzclp', 'rippler', 'jt', 'glute_focus', 'full_body_patterns', 'torso_limbs', 'ppla', 'ula', 'sbd_power', 'upper_lower_alt']);
const STRENGTH_STRUCTURES = new Set(['five_three_one', 'five31_beginner', 'strength_fb', 'academy_prep', 'texas', 'gzclp', 'rippler', 'jt', 'sbd_power']);
const OHP_STRUCTURES = new Set(['five_three_one', 'five31_beginner', 'gzclp', 'rippler', 'jt']);


function experienceOf(value) {
    if (value === 'none' || value === 'beginner')
        return 'novice';
    return value === 'advanced' ? 'advanced' : 'intermediate';
}
function goalOf(value) { return value === 'strength' ? 'strength' : value === 'both' ? 'mixed' : 'hypertrophy'; }
function splitOf(value) { return SUPPORTED_SPLITS.has(value) ? value : 'full_body'; }
export function muscleId(value) {
    const map = {
        chest: 'chest', back: 'back', lats: 'back', upper_back: 'back', lower_back: 'lower_back', shoulders: 'side_delts', side_delts: 'side_delts', rear_delts: 'rear_delts', front_delts: 'front_delts',
        biceps: 'biceps', triceps: 'triceps', quads: 'quads', hamstrings: 'hamstrings', glutes: 'glutes', calves: 'calves', abs: 'core', core: 'core', traps: 'traps', forearms: 'forearms',
        adductors: 'adductors', abductors: 'abductors', neck: 'neck'
    };
    return map[value];
}
function musclePriorities(config) {
    const out = {};
    const high = (m, p) => { const rank = { maintenance: 0, normal: 1, high: 2, specialization: 3, primary: 4 }; if (!out[m] || rank[p] > rank[out[m]])
        out[m] = p; };
    for (const raw of config.reduce ?? []) {
        const m = muscleId(raw);
        if (m)
            out[m] = 'maintenance';
    }
    for (const raw of config.focusList ?? []) {
        const m = muscleId(raw);
        if (m)
            high(m, 'high');
    }
    for (const [raw, value] of Object.entries(config.focus ?? {})) {
        const points = Math.max(0, Math.round(Number(value) || 0));
        if (!points)
            continue;
        const m = muscleId(raw);
        if (m)
            high(m, points >= 2 ? 'specialization' : 'high');
    }
    // The legacy `shoulders` priority represented the whole delt complex. Keep that intent explicit.
    if (config.focus?.shoulders || config.focusList?.includes('shoulders')) {
        high('side_delts', 'specialization');
        high('rear_delts', 'high');
        high('front_delts', 'normal');
    }
    return out;
}
function liftPriorities(config) {
    // Preserve the shell's established strength/powerbuilding intent, then filter those automatic
    // priorities against the completed request below. Full-equipment behavior stays byte-for-behavior
    // compatible while restricted equipment no longer creates impossible automatic lift claims.
    const split = String(config.split || '');
    const goal = goalOf(config.goal);
    const out = {};
    if (STRENGTH_STRUCTURES.has(split) || goal === 'strength') {
        out.bench_press = 'high';
        out.back_squat = 'high';
        out.deadlift = 'high';
        out.overhead_press = OHP_STRUCTURES.has(split) ? 'high' : 'normal';
    }
    else if (goal === 'mixed') {
        out.bench_press = 'normal';
        out.back_squat = 'normal';
        out.deadlift = 'normal';
        out.overhead_press = 'normal';
    }
    return out;
}
function loadingInventoryOf(config) {
    const explicit = config.loadingInventory;
    if (explicit)
        return loadingInventoryInUnit(explicit, config.unit || explicit.unit || 'lb');
    return defaultLoadingInventoryFor(config.unit);
}
function equipmentOf(config) {
    const set = new Set((config.equipment ?? []).filter(Boolean));
    if (!config.noBodyweight)
        set.add('bodyweight');
    else
        set.delete('bodyweight');
    /* A barbell implies a rack unless the gym says "No squat rack" ("no-rack"). Before this, a rack was always assumed, so a
       home barbell without one was programmed squats and bench from the rack. */
    if (set.has('barbell') && !set.has('no-rack'))
        set.add('rack');
    set.delete('no-rack');
    if (set.has('pullup'))
        set.add('pullup_bar');
    if (set.has('legpress'))
        set.add('leg_press');
    return [...set];
}
function scheduleOf(config) {
    const count = Math.max(1, Math.min(7, Math.round(Number(config.days) || 4)));
    const days = DAY_SETS[count] ?? DAY_SETS[4];
    const session = String(config.session || 's60');
    const band = SESSION_BANDS[session] ?? SESSION_BANDS.s60;
    const goal = goalOf(config.goal);
    const targetExercises = SESSION_EXERCISES[session]?.[goal] ?? SESSION_EXERCISES.s60[goal];
    return { days: days.map(day => ({ day, minMinutes: band.minMinutes, maxMinutes: band.maxMinutes, targetExercises })) };
}
function mapBanned(banned, legacy) {
    const byId = new Map(legacy.map(ex => [ex.id, ex]));
    const out = new Set();
    for (const id of banned) {
        out.add(id);
        const ex = byId.get(id);
        if (!ex)
            continue;
        const nk = norm(ex.name);
        for (const [nextId, def] of EXERCISE_MAP)
            if (norm(def.name) === nk)
                out.add(nextId);
    }
    return [...out];
}
export function shellConfigToNextRequest(config, banned = [], legacyExercises = [], seed) {
    const split = splitOf(config.split);
    const avoided = new Set(mapBanned(banned, legacyExercises));
    const canPerform = performableFor(config);
    const byId = new Map(legacyExercises.map(ex => [ex.id, ex]));
    const byName = new Map();
    for (const ex of legacyExercises) {
        const key = norm(ex.name);
        byName.set(key, [...(byName.get(key) ?? []), ex]);
    }
    // A generic engine equipment alternative must not invent a specific machine
    // the athlete left unticked. Filter at selection time so cycle coverage and
    // volume are audited on the same exercise identities the app will display.
    for (const [exerciseId, def] of EXERCISE_MAP) {
        // Provisional explicitly-selected variants are intentionally outside
        // the automatic generator's certified candidate pool. Do not add
        // their IDs to persisted avoided lists or frozen request snapshots.
        if (def.source === 'pursuit_requested_variant_20261117') continue;
        const shell = resolveLegacyExerciseByIdentity({ exerciseId, name: def.name }, legacyExercises, byId, byName);
        if (shell && !canPerform(shell)) avoided.add(exerciseId);
    }
    // Omitted configuration retains existing defaults. An explicit selection
    // is a complete athlete-owned focus list, including excluded strength lifts.
    const selected = config.strengthPreferences;
    const explicitStrength = selected != null;
    const liftKeys = ['bench_press','back_squat','deadlift','overhead_press'];
    const priorities = explicitStrength ? Object.fromEntries(liftKeys.map(lift => [lift, 'maintenance'])) : liftPriorities(config);
    const frequencies = {}, variants = {};
    if (explicitStrength) {
        if (typeof selected !== 'object' || Array.isArray(selected))
            throw new Error('Strength preferences must be a map of lifts.');
        for (const [lift, row] of Object.entries(selected)) {
            if (!liftKeys.includes(lift) || !row || typeof row !== 'object' || Array.isArray(row))
                throw new Error('Invalid strength preference: ' + lift);
            const priority = row.priority;
            if (!['primary','high','normal','excluded'].includes(priority))
                throw new Error('Invalid strength priority: ' + lift);
            priorities[lift] = priority === 'excluded' ? 'maintenance' : priority;
            if (priority === 'excluded') {
                if (row.frequency != null || row.secondaryExerciseId != null)
                    throw new Error('Excluded lifts cannot request a frequency or variation: ' + lift);
                continue;
            }
            if (row.frequency != null) frequencies[lift] = row.frequency;
            if (row.secondaryExerciseId != null) variants[lift] = row.secondaryExerciseId;
        }
        if (['five_three_one','five31_beginner','gzclp','rippler','jt','sbd_power','texas'].includes(split)
            && Object.entries(liftPriorities(config)).some(([lift, priority]) => priority === 'high' && priorities[lift] === 'maintenance'))
            throw new Error('This named strength system requires its main lifts. Choose a flexible split to exclude a required lift.');
    }
    // A preferred pressing exercise is distinct from excluding a strength
    // target: selecting a bench replacement also removes compound overhead
    // presses from the generated roster, including hypertrophy accessories.
    // No default changes for previously saved requests without this choice.
    const pressing = config.pressingPreference;
    if (pressing != null && !['barbell_ohp','inc-bb-bench','barbell_bench'].includes(pressing))
        throw new Error('Choose overhead press, incline bench or flat bench.');
    if (pressing && avoided.has(pressing))
        throw new Error('The selected pressing exercise is unavailable with your gym or exercise exclusions. Change your pressing preference or gym equipment.');
    const pressingAvoidedExercises = [];
    if (pressing && pressing !== 'barbell_ohp') {
        if (explicitStrength && priorities.overhead_press && priorities.overhead_press !== 'maintenance')
            throw new Error('The selected bench replacement conflicts with your explicit overhead press strength priority. Exclude that target or change the pressing preference.');
        if (OHP_STRUCTURES.has(split))
            throw new Error('This named strength system requires overhead press. Choose a flexible split for a bench replacement.');
        for (const [id, def] of EXERCISE_MAP)
            if (def.movementFamily === 'vertical_press' && def.flags.compound && !avoided.has(id)) {
                avoided.add(id);
                pressingAvoidedExercises.push(id);
            }
        if (Object.keys(priorities).length || goalOf(config.goal)!=='hypertrophy') {
            priorities.overhead_press = 'maintenance';
            delete frequencies.overhead_press;
            delete variants.overhead_press;
            if (priorities.bench_press && priorities.bench_press !== 'maintenance') {
                frequencies.bench_press = frequencies.bench_press ?? Math.min(2, Number(config.days)||4);
                variants.bench_press = pressing;
            }
        }
    }
    const request = {
        athlete: { experience: experienceOf(config.experience) },
        goal: { type: goalOf(config.goal), musclePriorities: musclePriorities(config), liftPriorities: priorities,
            ...(explicitStrength ? { liftFrequency: frequencies, explicitStrengthSelection: true } : Object.keys(frequencies).length ? {liftFrequency:frequencies} : {}) },
        schedule: scheduleOf(config),
        equipment: { available: equipmentOf(config), bodyweight: config.noBodyweight ? 'exclude' : 'allow', loading: loadingInventoryOf(config) },
        restrictions: {
            maxBarbellMovementsPerDay: Number.isFinite(config.barbellCap) ? Math.max(0, Math.round(config.barbellCap)) : 3,
            allowSupersets: !config.noSupersets
        },
        preferences: {
            preferredSplit: split, lockedSplit: split, avoidedExercises: [...avoided],
            ...(explicitStrength || Object.keys(variants).length ? { preferredStrengthVariants: variants } : {}),
            ...(pressing ? { preferredPressingExercise: pressing, preferredExercises: [pressing], pressingAvoidedExercises } : {}),
            volumeApproach: config.volumeApproach === 'minimalist' ? 'minimalist' : 'standard',
            // Persist the user's global method choice in the immutable request snapshot so later
            // blocks cannot silently fall back to Auto after honoring the choice at creation.
            progressionStyle: config.progressionStyle ?? 'auto'
        },
        seed: seed ?? Math.max(1, Math.floor(Date.now() % 2147483647))
    };
    // Named strength structures are literal lift contracts; impossible equipment must fail closed.
    // Generic strength/mixed shell defaults remain equipment-aware so they do not invent impossible lifts.
    if (!explicitStrength && !STRENGTH_STRUCTURES.has(split))
        request.goal.liftPriorities = filterFeasibleLiftPriorities(request, request.goal.liftPriorities ?? {});
    return request;
}
/** Which of a named strength structure's contract lifts can this gym NOT perform? Empty for every non-contract split.
 * The wizard used to let a lifter pick 5/3/1 with a dumbbell-only gym and then fail with "could not be built safely
 * (NEXT_ENGINE_REJECTED)". Measured across three restricted gyms: every one of the 27 dumbbell/kettlebell refusals, and
 * 9 of the 15 bodyweight ones, were exactly this — a contract split whose lifts need a barbell. Refusing is right (the
 * contract is the point of those programs); discovering it AFTER the choice is not. This asks the engine's OWN
 * feasibility filter — the one it deliberately skips for contract splits, which is why they fail later — so the
 * wizard can say so up front without running a generation and without keeping a second list. */
export function splitContractGaps(config, legacyExercises = []) {
    const split = splitOf(config.split);
    if (!STRENGTH_STRUCTURES.has(split))
        return [];
    const request = shellConfigToNextRequest(config, [], legacyExercises, 1);
    const wanted = request.goal.liftPriorities ?? {};
    const feasible = filterFeasibleLiftPriorities(request, wanted);
    return Object.keys(wanted).filter(k => !(k in feasible));
}
/** Next-owned recommendation boundary for the program builder. The UI must never rank splits with
 * a stale parallel scorer: build the same request contract, unlock split selection, and let the
 * current allocator/topology engine choose among its automatic candidate families. */
export function recommendNextSplitForShell(config, banned = [], legacyExercises = [], seed = 63063) {
    try {
        const request = shellConfigToNextRequest(config, banned, legacyExercises, seed);
        request.preferences = { ...request.preferences };
        delete request.preferences.lockedSplit;
        delete request.preferences.preferredSplit;
        return generateProgram(request).program.split.family;
    }
    catch {
        return null;
    }
}
function techniqueCue(type, note) {
    if (!type)
        return null;
    if (type === 'myo_reps')
        return note || 'Last set: myo-reps — activation set, then short-rest mini-sets';
    if (type === 'drop_set')
        return note || 'Last set: drop set — reduce load and continue';
    return note || 'Last set: lengthened partials — extra reps in the stretched position';
}

export { resolveLegacyExercise };

export { nextExerciseIdForShellExercise };
// The visible roster owns movement identity. A slot's saved engine ID is valid only while its
// shell identity still matches; old cycle propagation could leave this metadata pointing at a
// different lift. Resolve the current catalog identity before trusting unbound legacy metadata.
export { resolveNextShellExerciseId };

// Propagating a roster edit into another phase must keep THAT phase's prescriptions attached to
// its surviving movements. Match existing identities first, then reuse vacant slots for genuine
// substitutions. This copies no prescriptions from the edited phase and leaves the base immutable.
export { remapNextShellRoster };


/** Canonicalize every shell-facing working-set count to one scalar.
 * Persisted/imported programs can contain array-shaped values (for example [3,3]); React
 * renders those as repeated digits and numeric consumers turn them into NaN. That made the
 * same corrupted prescription look multiplied on Home, Program, Plan and Workout.
 *
 * Equal arrays collapse to their shared value. A disagreeing/malformed array uses the
 * engine-authored fallback when available; otherwise the first valid value is safer than
 * concatenating or summing it. Set counts are deliberately bounded to the shell's editable
 * 1–20 working-set range so corrupt state cannot create a dose explosion. */
export { canonicalShellSetCount };

function legacyTypeForIntent(intent) { return intent || 'generated'; }

/* M204 — prescription ownership is explicit at the shell boundary. The executable week cell is the
 * owner for generated plans; overrides may replace individual fields only when that field is
 * explicitly user-owned. Older manual-mode programs and the long-standing rest/tech overrides are
 * recognized for backwards compatibility, but engine metadata living in `overrides` no longer
 * silently freezes sets/reps/RIR/role/progression across later weeks. */



export { shellPrescriptionFieldOwner };
export { shellPrescriptionOwners };
export { markUserPrescriptionOverride };
export { clearUserPrescriptionOverride };
export { getNextShellCell };
// A completed exposure owns its historical target. Later plan edits must not rewrite the question
// that the lifter was asked to complete; this snapshot is history, never a current-plan override.
export { snapshotNextShellPrescription, snapshotIssuedShellRoster };
export { cloneNextDayPrescriptions };
export { swapNextSlotPrescriptions };
export { removeNextSlotPrescription };
export { NextShellAdapterError };
/* PERCENT-SCHEME LIFTS PROGRESS BY e1RM, EVERY WEEK (v661: "percent-scheme program — load is matched to %TM, not to a rep
   range"). Main-Lift Waves otherwise inherited the generic block schedule (double, then e1RM). Narrowed deliberately to the
   lifts the scheme governs — the strength-role lifts; v661 applied it to every exercise, but accessories are not loaded
   from the training max, so they keep the table (dynamic / double). */
function schemeStyle(config, role, style) {
    if (config?.percentScheme && (role === 'primary_strength' || role === 'secondary_strength'))
        return 'e1rm';
    return style;
}
function progressionPlanItem(config, exercise) {
    const style = schemeStyle(config, exercise.role, exercise.progressionStyle ?? 'auto');
    const rawPrevious = exercise.progressionSelection?.previousStyle ?? null;
    const previousStyle = rawPrevious ? schemeStyle(config, exercise.role, rawPrevious) : null;
    return {
        exerciseId: exercise.exerciseId, exerciseName: exercise.name, role: exercise.role, style,
        source: exercise.progressionSelection?.source ?? 'auto',
        confidence: exercise.progressionSelection?.confidence ?? 'moderate',
        reason: exercise.progressionSelection?.reason ?? 'Auto selected a progression that matches this exercise and block.',
        // Carry the comparison result through the shell snapshot. Recompute only the display-level
        // percent-scheme normalization; the actual transition decision remains engine-owned.
        previousStyle,
        changed: previousStyle !== null ? previousStyle !== style : false
    };
}
/* ⚠ THE EXERCISE THE LIFTER IS SHOWN DECIDES HOW ITS LOAD IS COUNTED. Several engine exercises have more than one setup —
   Chest-Supported Row is dumbbells + bench OR a machine; Preacher Curl a machine OR dumbbells + bench — and the engine loads the
   FIRST setup the gym can do. The app shows the v661 exercise the engine exercise maps to, which can be the other setup: a full gym
   saw the MACHINE Chest-Supported Row while every suggestion was computed per hand for dumbbells, capped at the heaviest dumbbell
   ("no heavier selectable load exists" at 130 lb; a re-prescription to 100). Record the displayed setup's mode when it is one of
   the engine exercise's own setups; sourceSnapshot applies it (a lifter's own override still wins). */
function displayedLoadingMode(engineId, legacy) {
    const def = EXERCISE_MAP.get(engineId);
    if (!def)
        return null;
    const eq = new Set((legacy.equip || []));
    const shown = eq.has('barbell') || eq.has('ezbar') || eq.has('trapbar') ? 'barbell' : eq.has('dumbbell') ? 'dumbbell' : eq.has('smith') ? 'smith' : eq.has('cable') ? 'cable'
        : [...eq].some(x => /^machine|legpress|hacksquat|pecdeck|legcurl|legext|calfmachine|stack/.test(x)) ? 'machine' : null;
    if (!shown)
        return null;
    const setups = [def.equipment, ...(def.equipmentAlternatives ?? [])];
    const has = (k) => setups.some(st => st.some(x => k === 'machine' ? (x === 'machine' || x === 'leg_press') : x === k));
    if (!has(shown))
        return null; // the displayed implement is not one of this exercise's setups: leave the engine's mode alone
    return shown === 'barbell' ? 'barbell_total' : shown === 'dumbbell' ? 'dumbbell_per_hand' : shown === 'smith' ? 'smith_total' : shown === 'cable' ? 'cable_stack' : 'machine_stack';
}
export function nextProgramToShellProgram(nextProgram, config, legacyExercises, makeId = () => `next-${Math.random().toString(36).slice(2, 10)}`, options = {}) {
    const canPerform = performableFor(config);
    if (nextProgram?.audit?.result !== 'pass')
        throw new NextShellAdapterError('NEXT_ENGINE_NOT_PASS', `Pursuit Engine ${nextProgram?.engineVersion ?? 'unknown'} returned ${nextProgram?.audit?.result ?? 'no audit'}.`);
    nextProgram = validateEngineProgram(nextProgram);
    const overrides = {};
    const displayLoadingModes = {};
    const progStyle = {};
    const ss = {};
    const nextWeekPrescriptions = {};
    const totalWeeks = Math.max(1, Math.round(Number(config.weeks) || 4));
    // Record the projection policy so a later set repair can replay the dose
    // without reinterpreting already saved plans that used consolidation.
    const scheduledRecovery = !!config.deload && nextProgram.phase === 'hypertrophy_accumulation';
    const projection = { experience: experienceOf(config.experience), scheduledRecovery };
    const planned=options.plannedWorkWeeks;
    // Experimental prospective construction only; never accept arbitrary
    // saved-plan or user-owned prescriptions through this optional path.
    if(planned!==undefined&&(nextProgram.phase!=='strength_accumulation'||config.progression==='manual'||
        config.percentScheme||!Array.isArray(planned)||planned.length!==totalWeeks||
        planned.some((w,i)=>w.week!==i+1||w.valid!==true||w.audit!=='pass'||
            !Array.isArray(w.sessions)||w.sessions.length!==nextProgram.sessions.length)))
        throw new NextShellAdapterError('NEXT_CONSTRUCTION_WEEK_INVALID','Prospective strength weeks are incomplete or not eligible for materialization.');

    const effortProfile = config.generatedSetEffort === 'progressive_rir_v1' && !config.percentScheme && config.progression !== 'manual' && projection.experience !== 'novice' && ['hypertrophy_accumulation','mixed_accumulation'].includes(nextProgram.phase) ? 'progressive_rir_v1' : undefined;
    const days = nextProgram.sessions.map((session, dayIndex) => {
        const id = `next-${dayIndex + 1}-${session.day}`;
        // M317: a simulation projects the *entire session*. Previously every
        // exercise in that session re-simulated every week, multiplying work by
        // the number of slots. Project once per session/week and read by slot.
        // Each saved cell below is still a fresh object, so edits never alias.
        const simulatedWeeks = Array.from({ length: totalWeeks }, (_, index) => {
            const ordinary=prescriptionForSimulationWeek(session,nextProgram.phase,index+1,totalWeeks,projection).exercises;
            if(!planned)return ordinary;
            const selected=planned[index].sessions[dayIndex];
            if(selected.day!==session.day||selected.id!==session.id||selected.exercises.length!==ordinary.length||
                selected.exercises.some((e,i)=>{
                    const baseline=ordinary[i];
                    const {sets,...fields}=e,{sets:originalSets,...originalFields}=baseline;
                    return !Number.isSafeInteger(sets)||sets<1||
                        JSON.stringify(fields)!==JSON.stringify(originalFields)||
                        (!['hypertrophy_compound','hypertrophy_isolation'].includes(e.role)&&sets!==originalSets)||
                        (e.advancedTechnique&&sets!==originalSets);
                }))
                throw new NextShellAdapterError('NEXT_CONSTRUCTION_WEEK_INVALID','Prospective allocation changes a protected roster or non-set prescription.');
            return selected.exercises;
        });
        const simulatedDeload = config.deload
            ? prescriptionForSimulationWeek(session, 'recovery', 1, 1, projection).exercises
            : null;
        const mapped = session.exercises.map((exercise, slot) => {
            const legacy = resolveLegacyExercise(exercise, legacyExercises, canPerform);
            if (!legacy)
                throw new NextShellAdapterError('UNMAPPED_EXERCISE', `Could not map ${exercise.name} (${exercise.exerciseId}) into the app's exercise catalog.`);
            const shownMode = displayedLoadingMode(exercise.exerciseId, legacy);
            if (shownMode && !(exercise.exerciseId in displayLoadingModes))
                displayLoadingModes[exercise.exerciseId] = shownMode;
            const key = `${id}:${slot}`;
            // The override map owns slot identity and explicit user edits only. Generated role/style and
            // progression-selection metadata already live in the engine program/week cell; duplicating them
            // here creates a stale second source of truth after phase transitions or repairs.
            overrides[key] = {
                nextEngine: true, nextExerciseId: exercise.exerciseId, legacyExerciseId: legacy.id
            };
            // Manual mode is an explicit request to own the prescription in the shell. Seed the editable
            // values from week 1; auto mode stores metadata only so later weeks use the generated cells.
            if (config.progression === 'manual')
                Object.assign(overrides[key], {
                    sets: canonicalShellSetCount(exercise.sets), reps: range(exercise.prescription.reps), rir: range(applyExperienceRirFloor(exercise.prescription.rir, exercise.role, projection.experience)), rest: exercise.prescription.restSeconds,
                    prescriptionOwners: { sets: 'user', reps: 'user', rir: 'user', rest: 'user' }
                });
            nextWeekPrescriptions[key] = {};
            for (let week = 1; week <= totalWeeks; week++) {
                const weekly = simulatedWeeks[week - 1][slot];
                nextWeekPrescriptions[key][week] = { sets: canonicalShellSetCount(weekly.sets), reps: range(weekly.prescription.reps), rir: range(weekly.prescription.rir), rest: weekly.prescription.restSeconds,
                    role: weekly.role, progressionStyle: schemeStyle(config, weekly.role, weekly.progressionStyle ?? 'auto'), tech: techniqueCue(weekly.advancedTechnique?.type, weekly.advancedTechnique?.note), ...(effortProfile && ['hypertrophy_compound','hypertrophy_isolation'].includes(weekly.role) ? {effortProfile} : {}) };
            }
            // The shell treats a requested deload as a real executable week after the configured work weeks.
            // M60 omitted this cell entirely, causing every deload slot to become an engine-missing/bad-sets
            // failure. Materialize an engine-owned recovery prescription and suppress intensity techniques.
            if (config.deload) {
                const deload = simulatedDeload[slot];
                nextWeekPrescriptions[key][totalWeeks + 1] = { sets: canonicalShellSetCount(deload.sets), reps: range(deload.prescription.reps), rir: range(deload.prescription.rir), rest: deload.prescription.restSeconds,
                    role: deload.role, progressionStyle: schemeStyle(config, deload.role, deload.progressionStyle ?? 'auto'), tech: null };
            }
            /* Engine styles are NOT written into progStyle: that map is the lifter's explicit choices, and an entry there makes the
               shell skip auto — which hid the per-week block schedule and every v661 adaptive rule. The shell reads the engine's
               style per slot and week from nextWeekPrescriptions instead (07-progression nextEngineStyleFor). */
            return legacy.id;
        });
        // v661 links adjacent exercise slots: true at slot N means N and N+1 are a group. New-engine
        // supersets are also adjacent after realization, so preserve only verified adjacent group mates.
        for (let slot = 0; slot < session.exercises.length - 1; slot++) {
            const a = session.exercises[slot]?.supersetGroup, b = session.exercises[slot + 1]?.supersetGroup;
            if (a && a === b)
                ss[`${id}:${slot}`] = true;
        }
        const primaryIndex = Math.max(0, session.exercises.findIndex((x) => x.role === 'primary_strength'));
        return { id, label: session.name, type: legacyTypeForIntent(session.intent), focus: session.intent, exercises: mapped, primaryIndex };
    });
    const weekPlan = Array(7).fill(null);
    const schedule = {};
    nextProgram.sessions.forEach((session, index) => { const js = DAY_TO_JS[session.day]; if (Number.isInteger(js)) {
        weekPlan[js] = index;
        schedule[js] = days[index].id;
    } });
    return {
        id: makeId(), name: config.name || nextProgram.split?.displayName || 'Pursuit Program', createdAt: Date.now(), seed: nextProgram.seed,
        // Keep v661 engineV for legacy shell feature gates. Provenance has its own explicit version fields.
        engineV: 33, engineSource: 'pursuit-next', engineSourceVersion: nextProgram.engineVersion,
        config: { ...config }, weeks: totalWeeks, days, overrides, progStyle, ss, nextWeekPrescriptions, weekPlan, schedule, scheduleBase: { ...schedule },
        nextEngine: {
            displayLoadingModes, version: nextProgram.engineVersion, phase: nextProgram.phase, split: nextProgram.split, audit: nextProgram.audit, rationale: nextProgram.rationale, explainability: nextProgram.explainability, sourceProgramId: nextProgram.id,
            progressionPlan: nextProgram.sessions.flatMap(session => session.exercises.map(exercise => progressionPlanItem(config, exercise))),
            ...(scheduledRecovery ? { scheduledRecoveryDose: true } : {})
        }
    };
}

/** The engine's own recovery suggestions carried by a refusal (buildGenerationRecoveryPlan), best first. The engine knows
 *  what would fix a refusal — more time, another day, a lower lift priority — and the app used to show only the code. */
export function refusalFixes(err) {
    const plan = err?.recovery;
    const list = Array.isArray(plan?.suggestions) ? plan.suggestions : [];
    return list.filter(x => x && x.code !== 'report_issue' && typeof x.title === 'string').map(x => String(x.title)).slice(0, 2);
}


function generationOptions(config) {
    return {
        blockWeeks: Math.max(1, Math.round(Number(config?.weeks) || 4)),
        progressionStyle: config?.progressionStyle
    };
}

function rejectionRecovery(result, request) {
    try {
        return buildGenerationRecoveryPlan(result.program.audit, request);
    }
    catch {
        return undefined;
    }
}

// A lifter can move sessions after generation. Use their saved weekdays for
// a refresh when every requested day shares the same gym and time policy.
export function effectiveRefreshRequest(source) {
    const request = source.nextEngine.request;
    const sessions = source.nextEngine.program.sessions;
    const entries = Object.entries(source.schedule ?? {}).filter(([,id]) => id !== null);
    const assigned = new Map(entries.map(([key,id]) => [id,Object.keys(DAY_TO_JS).find(day => String(DAY_TO_JS[day]) === key)]));
    const days = request.schedule?.days;
    if (!Array.isArray(days) || entries.length !== source.days?.length || assigned.size !== entries.length ||
        sessions?.length !== days.length || days.length !== entries.length) return request;
    const mapping = new Map();
    for (const [i,day] of source.days.entries()) {
        const weekday = assigned.get(day.id), session = sessions[i];
        if (!weekday || session?.intent !== (day.focus ?? day.type) || mapping.has(session.day)) return request;
        mapping.set(session.day, weekday);
    }
    if (!days.every(d => mapping.has(d.day)) || days.every(d => mapping.get(d.day) === d.day)) return request;
    const commonLimits = d => JSON.stringify([d.minMinutes,d.maxMinutes,d.maxBarbellMovements,d.equipmentOverride,d.targetExercises]);
    if (days.some(d => commonLimits(d) !== commonLimits(days[0]))) return request;
    return { ...request, schedule: { ...request.schedule, days: days.map(d => ({ ...d, day: mapping.get(d.day) })) } };
}

export function generateNextProgramForShell(options) {
    // Refresh uses the saved, phase-specific request rather than reconstructing
    // a cycle block from the standalone goal. The same generator and capacity
    // finalizer still own all decisions.
    const source = options.refreshSource;
    if (source && (!source.nextEngine?.request || !source.nextEngine?.program?.phase))
        throw new NextShellAdapterError('NEXT_REFRESH_REVIEW_UNAVAILABLE', 'The saved phase request is unavailable.');
    // A refresh is a same-phase review, not permission to run split
    // selection again. Older cycle snapshots may carry the entry split or
    // an unlocked adaptive request. The realized phase owns its topology.
    const savedSplit=source?.nextEngine?.program?.split?.family;
    if(source&&!SUPPORTED_SPLITS.has(savedSplit))
        throw new NextShellAdapterError('NEXT_REFRESH_REVIEW_UNAVAILABLE','The saved training split cannot be verified.');
    const originalRequest = source ? {
        ...JSON.parse(JSON.stringify(effectiveRefreshRequest(source))),
        seed: options.seed ?? source.seed,
        preferences: {
            ...source.nextEngine.request.preferences,
            lockedSplit:savedSplit,preferredSplit:savedSplit,
            avoidedExercises: [...new Set([...(source.nextEngine.request.preferences?.avoidedExercises ?? []),
                ...mapBanned(options.banned ?? [], options.legacyExercises ?? [])])]
        }
    } : shellConfigToNextRequest(
        options.config,
        options.banned ?? [],
        options.legacyExercises,
        options.seed
    );
    if(options.migrationPhase!=null&&(source||!SUPPORTED_PHASES.includes(options.migrationPhase)))
        throw new NextShellAdapterError('NEXT_REFRESH_REVIEW_UNAVAILABLE','The migration phase cannot be verified.');
    const phase=source?.nextEngine?.program?.phase??options.migrationPhase;
    // A saved cycle strength forecast was built with phase-transition
    // variety continuity, not as a standalone strength-only plan. Reapply
    // the same capacity option when reviewing this unissued phase instead
    // of multiplying its established movement budget by the phase taper.
    const preservePriorExerciseVariety=phase==='strength_accumulation'&&
        !!source?.cycleId&&source.nextEngine?.cycleTemplate?.preview===true&&
        source.nextEngine.program.sessions?.some(session=>
            new Set(session.exercises.filter(ex=>ex.sets>0).map(ex=>ex.exerciseId)).size>=4);
    const genOptions = {...generationOptions(options.config), ...(phase ? {phase} : {}),
        ...(preservePriorExerciseVariety?{preservePriorExerciseVariety:true}:{})};
    const first = firstPassingCapacityProgram(
        originalRequest,
        options.config,
        genOptions
    );
    if (first.result.program.audit.result !== 'pass') {
        throw new NextShellAdapterError(
            'NEXT_ENGINE_REJECTED',
            `Pursuit Engine ${first.result.program.engineVersion} could not safely satisfy this request.`,
            rejectionRecovery(first.result, originalRequest)
        );
    }

    const materialize = attempt => {
    const { request, result } = attempt;
    // Every fresh standalone, migration and refresh candidate receives the
    // same productive phase review. A predecessor is optional evidence, not
    // a prerequisite or an Auto Coach entitlement. Refresh ownership is
    // still enforced by the subsequent protected review.
    const next = repairProductivePhaseCoverage(result.program,request,genOptions.blockWeeks,
        source ? captureShellBaseProgram(source,options.legacyExercises) : null);
    const legacyProgram = nextProgramToShellProgram(
        next,
        options.config,
        options.legacyExercises,
        () => 'unissued-generation-candidate'
    );

    legacyProgram.nextEngine = {
        ...legacyProgram.nextEngine,
        request: JSON.parse(JSON.stringify(request)),
        baseRequest: JSON.parse(JSON.stringify(request)),
        program: JSON.parse(JSON.stringify(next)),
        cycleState: JSON.parse(JSON.stringify(createInitialCycleState(request.goal.type, request.schedule.days.length))),
        historySchemaVersion: 1,
        ...(attempt.adjusted ? {
            capacityAdjustment: {
                policy: 'soft-capacity-band',
                session: options.config?.session ?? 's60',
                requestedTargetExercises: attempt.requestedTarget,
                effectiveTargetExercises: attempt.effectiveTarget,
                requestedMinimumMinutes: attempt.requestedMinimumMinutes,
                effectiveMinimumMinutes: attempt.effectiveMinimumMinutes,
                maxMinutes: request.schedule?.days?.[0]?.maxMinutes,
                requestedSeed: attempt.requestedSeed,
                effectiveSeed: attempt.effectiveSeed
            }
        } : {})
    };

    const finalProgram = finalizeFreshGeneratedProgram(legacyProgram, options.legacyExercises);
    if(source&&finalProgram.nextEngine.program.split?.family!==savedSplit)
        throw new NextShellAdapterError('NEXT_REFRESH_REVIEW_UNAVAILABLE','The refreshed candidate would change the saved training split.');
    return {
        program: finalProgram,
        nextProgram: finalProgram.nextEngine.program,
        request,
        diagnostics: result.diagnostics
    };
    };
    let originalError;
    const finish = result => ({...result, program: {...result.program, id: (options.makeId ?? (() => `next-${Math.random().toString(36).slice(2,10)}`))()}});
    try {
        const initial = materialize(first);
        const dose = initial.program.nextEngine.regionalDose;
        if (!source && options.migrationPhase == null && first.effectiveTarget >= 2 && first.effectiveTarget < 12 &&
            dose.remaining.some(issue => issue.status === 'under')) {
            // The exercise-count hint can squeeze out distinct muscle work
            // even when the same time budget fits a better distribution.
            // Try one wider layout with the same seed and hard constraints.
            const effectiveTarget = first.effectiveTarget + 1;
            const schedule = first.request.schedule;
            const request = { ...first.request, schedule: { ...schedule, days: schedule.days.map(day =>
                day.targetExercises == null ? day : { ...day, targetExercises: day.targetExercises + 1 }) } };
            const result = generateProgram(request, genOptions);
            if (result.program.audit.result === 'pass' && result.program.split.family === initial.nextProgram.split.family) {
                try {
                    const wider = materialize({ ...first, request, result, effectiveTarget, adjusted: true });
                    if (wider.program.nextEngine.regionalDose.status !== 'partial') return finish(wider);
                } catch (error) {
                    if (!['NEXT_GENERATED_WEEK_REJECTED','NEXT_WEEK_CAPACITY_EXCEEDED'].includes(error.code)) throw error;
                }
            }
        }
        return finish(initial);
    } catch(error) {
        if (!['NEXT_GENERATED_WEEK_REJECTED','NEXT_WEEK_CAPACITY_EXCEEDED'].includes(error.code)) throw error;
        originalError=error;
    }
    // A passing base may fail only after week projection. Retry a bounded set
    // of deterministic layouts under the SAME request; never weaken lift, time
    // or dose requirements and never consume IDs for discarded candidates.
    for (const seed of alternateSeedCandidates(first.request,5)) {
        const request={...first.request,seed};
        const result=generateProgram(request,genOptions);
        if(result.program.audit.result!=='pass')continue;
        try{return finish(materialize({...first,request,result,adjusted:true,effectiveSeed:seed}));}
        catch(error){if(!['NEXT_GENERATED_WEEK_REJECTED','NEXT_WEEK_CAPACITY_EXCEEDED'].includes(error.code))throw error;}
    }
    throw originalError;
}

export function splitBuildability(config, legacyExercises = []) {
    // Wizard feasibility must stay CHEAP. This function runs once for every split/time card while
    // the athlete is tapping through the builder. Running the full generator here blocks React's
    // event loop and turns one unlucky random roll into a false "missing upper pull work" refusal.
    // Hard named-lift contracts are deterministic and cheap, so keep those up-front. Everything
    // else is validated by the real capacity-aware generator only when the athlete creates the plan.
    const gaps = splitContractGaps(config, legacyExercises);
    if (gaps.length)
        return { ok: false, kind: 'lifts', items: gaps.map(g => g.replace(/_/g, ' ')) };

    const request = shellConfigToNextRequest(config, [], legacyExercises, 1);
    const usable = Array.isArray(request?.equipment?.available) ? request.equipment.available : [];
    if (!usable.length)
        return {
            ok: false,
            kind: 'coverage',
            items: ['usable equipment'],
            fixes: ['Enable bodyweight exercises or add available equipment']
        };

    return { ok: true };
}

export { canonicalRepRange };
