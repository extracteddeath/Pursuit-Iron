// M230 canonical prescriptions stage. Stage context is local to one realization.
import { phasePolicyFor } from './phase-policy.js';
import { progressionInstruction, selectProgressionStyle } from './progression-style.js';

export /* M230:PRESERVE:top.repsForPhase:BEGIN */
function repsForPhase(ex, role, policy) {
    if (role === 'primary_strength' || role === 'secondary_strength') {
        const base = ex.preferredReps.strength ?? [4, 8];
        if (policy.strengthRepBias === 'hypertrophy') {
            const hypertrophy = ex.preferredReps.hypertrophy ?? [5, 10];
            const low = Math.max(ex.practicalReps[0], Math.min(hypertrophy[0], role === 'primary_strength' ? 5 : 6));
            const cap = role === 'primary_strength' ? (ex.fatigue.systemic >= 6 ? 6 : 8) : 10;
            const high = Math.max(low, Math.min(ex.practicalReps[1], hypertrophy[1], cap));
            return [low, high];
        }
        if (policy.strengthRepBias === 'peak') {
            const low = Math.max(ex.practicalReps[0], role === 'primary_strength' ? 1 : 2);
            const high = Math.max(low, Math.min(base[1], role === 'primary_strength' ? 3 : 4));
            return [low, high];
        }
        if (policy.strengthRepBias === 'lower') {
            const low = Math.max(ex.practicalReps[0], role === 'primary_strength' ? 2 : 3);
            const high = Math.max(low, Math.min(base[1], role === 'primary_strength' ? 5 : 6));
            return [low, high];
        }
        return base;
    }
    return ex.preferredReps.hypertrophy ?? (ex.flags.compound ? [6, 12] : [10, 20]);
}
/* M230:PRESERVE:top.repsForPhase:END */

export /* M230:PRESERVE:top.rirForPhase:BEGIN */
function rirForPhase(role, policy) {
    const base = role === 'primary_strength' || role === 'secondary_strength' ? [2, 3] : role === 'hypertrophy_compound' ? [1, 2] : [0, 2];
    const shift = role === 'primary_strength' || role === 'secondary_strength' ? policy.strengthRirShift : policy.hypertrophyRirShift;
    return [Math.min(5, base[0] + shift), Math.min(6, base[1] + shift)];
}
/* M230:PRESERVE:top.rirForPhase:END */

/**
 * Novice effort floor (Training Variables by Lifter Experience, 2026): novices misjudge proximity to
 * failure and lack technical stability under fatigue, so multi-joint lifts stay at 2–3 RIR. Isolation
 * work keeps its normal target — occasional 0 RIR on a stable single-joint lift is how a novice
 * calibrates effort. Applied by the executable week projection, which is the one place every week
 * cell, the deload week and the simulator read; the role base from `rirForPhase` is unchanged so
 * intermediate and advanced prescriptions cannot move.
 */
export const NOVICE_COMPOUND_RIR_FLOOR = 2;
const COMPOUND_ROLES = new Set(['hypertrophy_compound', 'primary_strength', 'secondary_strength']);
export function applyExperienceRirFloor(rir, role, experience) {
    if (experience !== 'novice' || !COMPOUND_ROLES.has(role))
        return rir;
    const low = Math.max(NOVICE_COMPOUND_RIR_FLOOR, rir[0]);
    return [low, Math.max(low + 1, rir[1])];
}

export /* M230:PRESERVE:top.restForExercise:BEGIN */
function restForExercise(role, ex) { return role === 'primary_strength' ? 240 : role === 'secondary_strength' ? 180 : ex.flags.compound ? 150 : 90; }
/* M230:PRESERVE:top.restForExercise:END */

export /* M230:PRESERVE:top.progressionStyleForExercise:BEGIN */
function progressionStyleForExercise(ex, role, policy, experience = 'intermediate') {
    return selectProgressionStyle(ex, role, {
        phase: policy.phase,
        experience,
        blockWeeks: policy.blockWeeks,
        requestedStyle: policy.requestedProgressionStyle
    }).style;
}
/* M230:PRESERVE:top.progressionStyleForExercise:END */

export /* M230:PRESERVE:top.progressionForExercise:BEGIN */
function progressionForExercise(ex, role, policy = phasePolicyFor('mixed_accumulation'), experience = 'intermediate') {
    return progressionInstruction(progressionStyleForExercise(ex, role, policy, experience));
}
/* M230:PRESERVE:top.progressionForExercise:END */

export /* M230:PRESERVE:top.makePlanned:BEGIN */
function makePlanned(ex, role, sets, policy, experience = 'intermediate') {
    // The allocation expresses why work exists; the final exercise role should describe the movement that
    // was actually selected. Large-muscle claims may legitimately resolve to a fly/extension, and labeling
    // that isolation as a compound distorts RIR semantics and coach-facing output.
    const realizedRole = (role === 'hypertrophy_compound' || role === 'hypertrophy_isolation')
        ? (ex.flags.compound ? 'hypertrophy_compound' : 'hypertrophy_isolation')
        : role;
    const prescription = { reps: repsForPhase(ex, realizedRole, policy), rir: rirForPhase(realizedRole, policy), restSeconds: restForExercise(realizedRole, ex) };
    const progressionSelection = selectProgressionStyle(ex, realizedRole, {
        phase: policy.phase,
        experience,
        blockWeeks: policy.blockWeeks,
        requestedStyle: policy.requestedProgressionStyle,
        prescription
    });
    const progressionStyle = progressionSelection.style;
    return {
        exerciseId: ex.id, name: ex.name, role: realizedRole, sets, prescription,
        progression: progressionInstruction(progressionStyle), progressionStyle,
        progressionSelection: {
            source: progressionSelection.source,
            confidence: progressionSelection.confidence,
            reason: progressionSelection.reason
        }
    };
}
/* M230:PRESERVE:top.makePlanned:END */

export function workingSetRirRange(base, ordinal, count, profile, role, userOwned=false) {
    if (profile !== 'progressive_rir_v1' || userOwned || count < 2 || !Number.isInteger(ordinal)
        || ordinal < 0 || ordinal >= count || !Array.isArray(base) || base.length !== 2
        || !base.every(Number.isFinite) || base[0] < 0 || base[1] < base[0]) return base;
    // Do not force failure; strength prescriptions remain unchanged for now.
    if (role !== 'hypertrophy_isolation' && role !== 'hypertrophy_compound') return base;
    return ordinal === count-1 ? [Math.max(base[0],Math.min(1,base[1])),base[1]]
        : [Math.min(base[1],Math.max(1,base[0])+1),base[1]];
}

// All consumers resolve set effort from the same immutable prescription.
export function prescribedWorkingSetRir(exercise, ordinal) {
    const p = exercise?.prescription ?? {};
    return workingSetRirRange(p.rir, ordinal, exercise.sets, p.effortProfile, exercise.role);
}

export function proposeStrengthSetScheme({phase, experience, role, sets, practicalReps, progression, fatigueLimited=false}) {
    if (!['strength_accumulation','intensification'].includes(phase)
        || !['intermediate','advanced'].includes(experience) || role !== 'primary_strength'
        || !Number.isInteger(sets) || sets < 3 || sets > 6 || fatigueLimited
        || ['manual','freestyle','percentage'].includes(progression)
        || !Array.isArray(practicalReps) || practicalReps.length !== 2
        || !practicalReps.every(Number.isInteger) || practicalReps[0]<1 || practicalReps[1]<practicalReps[0]) return null;
    const top = phase==='intensification'?[1,3]:[3,5];
    const back = phase==='intensification'?[3,5]:[4,6];
    const intersect = band => [Math.max(practicalReps[0],band[0]),Math.min(practicalReps[1],band[1])];
    const topReps=intersect(top),backoffReps=intersect(back);
    if(topReps[0]>topReps[1]||backoffReps[0]>backoffReps[1])return null;
    return {schemaVersion:1,kind:'top_backoff',phase,workingSets:sets,groups:[
        {kind:'top',count:1,reps:topReps,rir:[2,3]},
        {kind:'backoff',count:sets-1,reps:backoffReps,rir:[2,3]}
    ]};
}

export const MIXED_LOAD_SCOPE_FIELDS=Object.freeze(['programId','dayId','exerciseId','weekIndex','machineInstanceId','gymId','unit','slot','occurrenceId','loadingMode']);
// Historical records contain the issued targets, not a second mutable preview.
export function mixedLoadReceiptPreview(receipt) {
    if (!receipt) return null;
    return {previewOnly:true,mayIssueWorkout:false,scheme:'top_backoff_v1',
        scope:Object.fromEntries(MIXED_LOAD_SCOPE_FIELDS.map(k=>[k,receipt[k]])),targets:receipt.targets};
}
export function mixedLoadTraceMatches(trace,scope,target,count) {
    return trace?.schemaVersion===1 && trace.ownership==='prescription'
        && trace.mixedLoad?.kind==='top_backoff_v1' && trace.mixedLoad.group===target.group
        && MIXED_LOAD_SCOPE_FIELDS.every(k=>(['machineInstanceId','gymId','occurrenceId','loadingMode'].includes(k)?trace.mixedLoad[k]:k==='unit'?trace.target?.unit:trace[k])===scope[k])
        && trace.workingSetIndex===target.setIndex && trace.issuedWorkingSetCount===count
        && trace.target?.load===target.weight && trace.target?.reps===target.reps
        && JSON.stringify(trace.target.repRange)===JSON.stringify(target.repRange)
        && JSON.stringify(trace.target.rirRange)===JSON.stringify(target.rir);
}
export function validateMixedLoadReceipt({scope, receipt, preview} = {}) {
    const fields=MIXED_LOAD_SCOPE_FIELDS;
    if(!scope||receipt?.schemaVersion!==1||receipt?.kind!=='top_backoff_v1'||receipt.approvalVerified!==true
        ||fields.some(k=>scope[k]==null||scope[k]===''||receipt[k]!==scope[k])
        ||!Number.isInteger(scope.slot)||scope.slot<0||!Number.isInteger(scope.weekIndex)||scope.weekIndex<1
        ||!['lb','kg'].includes(scope.unit)||!['barbell_total','dumbbell_per_hand','machine_stack','smith_total','cable_stack'].includes(scope.loadingMode))return null;
    if(preview?.previewOnly!==true||preview.mayIssueWorkout!==false||preview.scheme!=='top_backoff_v1'
        ||fields.some(k=>preview.scope?.[k]!==scope[k])||!Array.isArray(preview.targets)||!Array.isArray(receipt.targets))return null;
    const band=(v,min,max)=>Array.isArray(v)&&v.length===2&&v.every(Number.isInteger)&&v[0]>=min&&v[1]>=v[0]&&v[1]<=max;
    const targets=receipt.targets;
    if(targets.length<3||targets.length>6||preview.targets.length!==targets.length||Array.from(targets).some((t,i)=>!t||t.kind!=='work'||t.setIndex!==i||t.group!==(i===0?'top':'backoff')
        ||!Number.isFinite(t.weight)||t.weight<=0||!band(t.repRange,1,12)||!band(t.rir,1,5)
        ||!Number.isInteger(t.reps)||t.reps<t.repRange[0]||t.reps>t.repRange[1]
        ||(receipt.issuedRepTargets!==true&&t.reps!==t.repRange[0])
        ||(i>0&&(t.weight>=targets[0].weight||t.weight!==targets[1].weight))))return null;
    // Compare explicit fields rather than property order in JSON. Never allow
    // a second unvalidated target representation to become authoritative.
    if(Array.from(preview.targets).some((p,i)=>!p||['kind','setIndex','group','weight','reps'].some(k=>p[k]!==targets[i][k])
        ||!band(p.repRange,1,12)||!band(p.rir,1,5)||p.repRange.some((x,j)=>x!==targets[i].repRange[j])||p.rir.some((x,j)=>x!==targets[i].rir[j])))return null;
    return {fields,targets};
}
