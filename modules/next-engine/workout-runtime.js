import { validateMixedLoadReceipt, mixedLoadReceiptPreview, mixedLoadTraceMatches } from './realizer-prescriptions.js';
import { reconcileRestoredLiveAdjustments } from './live-autoregulation.js';
import { selectProgressionStyle } from './progression-style.js';
import { workingSetRirRange } from './realizer-prescriptions.js';
import { availableLoadAtOrBelow, resolveLoadingMode } from './loading.js';
const numberPair = (value, fallback, minimum = 0) => {
    const valid = nums => nums.every(n => Number.isFinite(n) && n >= minimum);
    if (Array.isArray(value) && value.length >= 2) {
        const a = value[0] == null || String(value[0]).trim() === '' ? NaN : Number(value[0]);
        const b = value[1] == null || String(value[1]).trim() === '' ? NaN : Number(value[1]);
        if (valid([a, b]))
            return [Math.min(a, b), Math.max(a, b)];
    }
    if (typeof value === 'number' && valid([value]))
        return [value, value];
    const raw = String(value ?? '').trim();
    if (!raw) return fallback;
    const parts = raw.split(/[-–]/);
    if (parts.some(x => !x.trim()) || parts.length > 2) return fallback;
    const nums = parts.map(x => Number(x.trim()));
    if (!valid(nums)) return fallback;
    if (nums.length === 2)
        return [Math.min(nums[0], nums[1]), Math.max(nums[0], nums[1])];
    if (nums.length === 1)
        return [nums[0], nums[0]];
    return fallback;
};
export function freestyleCellForRepRange(repRange) {
    const lo = Number(repRange?.[0]), hi = Number(repRange?.[1]);
    const range = Number.isFinite(lo) && Number.isFinite(hi) ? [Math.max(1, Math.round(Math.min(lo, hi))), Math.max(1, Math.round(Math.max(lo, hi)))] : [8, 12];
    return {
        sets: 3,
        reps: range,
        rir: [2, 2],
        rest: 90,
        role: 'accessory',
        progressionStyle: 'freestyle',
        tech: null
    };
}
export function buildUserAddedSlotPrescriptions(args) {
    const base = freestyleCellForRepRange(args.repRange);
    const role = args.compound ? 'hypertrophy_compound' : 'hypertrophy_isolation';
    const out = {};
    for (let week = 1; week <= Math.max(1, Math.round(args.weeks || 1)); week++)
        out[week] = { ...base, role, progressionStyle: 'auto' };
    return out;
}
export function techniqueProtocolFromCell(cell) {
    const cue = String(cell.tech ?? '').toLowerCase();
    if (cue.includes('myo'))
        return { type: 'myo_reps', miniSets: { minimum: 3, maximum: 5, targetReps: 5, restSeconds: 15 } };
    if (cue.includes('drop'))
        return { type: 'drop_set', drops: [{ fraction: .8, restSeconds: 15 }, { fraction: .6, restSeconds: 15 }] };
    if (cue.includes('partial'))
        return { type: 'lengthened_partials', partials: { onLastSet: true, position: 'lengthened' } };
    return { type: null };
}
// Audits and history evaluation must see the same final-set protocol as Workout, including Off.
export function advancedTechniqueFromCell(cell, original) {
    const protocol = techniqueProtocolFromCell(cell);
    if (!protocol.type) return undefined;
    return { ...(original?.type === protocol.type ? original : {}), ...protocol,
        appliesTo: 'last_set', note: String(cell.tech) };
}
export function buildRuntimeSetTargets(args) {
    const { exerciseId, cell, loadingInventory, equipmentAvailable } = args;
    const reps = numberPair(cell.reps, [8, 12], 1);
    const rir = numberPair(cell.rir, [2, 2]);
    const workReps = args.suggestedReps && args.suggestedReps >= reps[0] && args.suggestedReps <= reps[1] ? Math.round(args.suggestedReps) : Math.round(reps[0]);
    const count = Math.max(1, Math.round(Number(cell.sets) || 1));
    const workingLoad = Number.isFinite(args.workingLoad) && Number(args.workingLoad) > 0 ? Number(args.workingLoad) : null;
    const targets = [];
    const role = String(cell.role ?? '');
    const strengthRole = role === 'primary_strength' || role === 'secondary_strength';
    const mode = resolveLoadingMode(exerciseId, equipmentAvailable, loadingInventory);
    if (args.includeWarmups !== false && strengthRole && workingLoad && mode !== 'bodyweight') {
        const ramps = role === 'primary_strength' ? [[.5, 5], [.7, 3], [.85, 1]] : [[.6, 5], [.8, 3]];
        let last = null;
        for (const [fraction, warmReps] of ramps) {
            const snapped = args.snapLoad ? args.snapLoad(workingLoad * fraction)
                : availableLoadAtOrBelow(exerciseId, workingLoad * fraction, loadingInventory, equipmentAvailable);
            if (snapped === null || snapped <= 0 || snapped >= workingLoad || snapped === last)
                continue;
            targets.push({ kind: 'warmup', weight: snapped, reps: warmReps, repRange: [warmReps, warmReps], rir: null });
            last = snapped;
        }
    }
    for (let i = 0; i < count; i++) {
        const target = args.setTargets?.[i];
        const rawWeight = Number.isFinite(target?.weight) ? target.weight : workingLoad;
        // Every automatic WORK row must pass the same physical equipment boundary
        // as warmups. Previously dynamic per-set targets bypassed this step and
        // leaked 115.5 / 99 lb onto a machine configured for 5 lb increments.
        const snapped = rawWeight > 0 ? (args.snapLoad
            ? args.snapLoad(rawWeight)
            : availableLoadAtOrBelow(exerciseId, rawWeight, loadingInventory, equipmentAvailable)) : null;
        const weight = Number.isFinite(snapped) && snapped > 0 ? snapped : null;
        const repTarget = Number.isFinite(target?.reps) ? Math.max(reps[0], Math.min(reps[1], Math.round(target.reps))) : workReps;
        targets.push({ kind: 'work', weight, reps: repTarget, repRange: reps, rir:workingSetRirRange(rir,i,count,cell.effortProfile,role,cell.ownership?.rir==='user') });
    }
    return targets;
}

/** Saved automatic entries must obey the current prescription. This only repairs pending app-owned
 * working rows; actual performance, manual entries, warmups, and technique extensions are immutable.
 * Loads are deliberately retained because the lifter may have adjusted them during the workout. */
export function reconcilePendingRepTargets(sets, cell) {
    if (!Array.isArray(sets) || !cell || cell.missing)
        return sets;
    const [lo, hi] = numberPair(cell.range ?? cell.reps, [8, 12], 1);
    if (!(lo > 0 && hi >= lo))
        return sets;
    const range = lo === hi ? String(lo) : `${lo}-${hi}`;
    let changed = false;
    const out = sets.map(s => {
        const prescriptionOwned = s?.valueOwner != null ? s.valueOwner === 'prescription' : s?.auto === true;
        if (!s || s.done || s.warm || s.sub || s.target?.decisionTrace?.mixedLoad || s.target?.decisionTrace?.mixedLoadReference || (s.target?.nextAction === 'percentage' && cell.ownership?.reps !== 'user') || !prescriptionOwned)
            return s;
        const r = Number(s.reps);
        const reps = String(s.reps ?? '').trim() && Number.isFinite(r)
            ? String(Math.max(Math.ceil(lo), Math.min(Math.floor(hi), Math.round(r)))) : s.reps;
        const suggested = s.suggested && Number.isFinite(Number(s.suggested.reps))
            ? { ...s.suggested, reps: String(Math.max(Math.ceil(lo), Math.min(Math.floor(hi), Math.round(Number(s.suggested.reps))))) }
            : s.suggested;
        if (String(reps) === String(s.reps) && s.target?.reps === range
            && (!s.suggested || String(suggested?.reps) === String(s.suggested.reps)))
            return s;
        changed = true;
        return { ...s, reps, ...(suggested ? { suggested } : {}), target: { ...s.target, reps: range } };
    });
    return changed ? out : sets;
}

// Refresh a resumed prescription only while BOTH values still equal the saved automatic prefill.
// Old snapshots without ownership metadata, manual/added rows and logged work are preserved.
// Reconcile only surplus untouched automatic working rows on resume. Explicit
// additions, completed work and edited values are receipts/athlete choices,
// not permission to silently change the scheduled dose. Never add sets here.
export function reconcileSurplusWorkingRows(sets, fresh) {
    if (!Array.isArray(sets) || !Array.isArray(fresh)) return sets;
    const freshCount = fresh.filter(s => s && !s.warm && !s.sub && !s.added).length;
    const work = sets.filter(s => s && !s.warm && !s.sub && !s.added);
    const first = work[0]?.target?.decisionTrace;
    const issuedCount = first?.issuedWorkingSetCount;
    // New snapshots carry a single occurrence-scoped issuance denominator.
    // Accept only a consistent cohort of unique, ordered source ordinals.
    // Legacy rows without this proof still use the existing surplus repair.
    const verified = first?.schemaVersion === 1 && Number.isInteger(issuedCount)
        && issuedCount > 0 && work.length <= issuedCount
        && work.every((row, i) => {
            const trace = row.target?.decisionTrace;
            return trace?.schemaVersion === 1 && trace.issuedWorkingSetCount === issuedCount
                && trace.programId === first.programId && trace.dayId === first.dayId
                && trace.exerciseId === first.exerciseId && trace.slot === first.slot
                && trace.weekIndex === first.weekIndex
                && Number.isInteger(trace.workingSetIndex)
                && trace.workingSetIndex >= 0 && trace.workingSetIndex < issuedCount
                && (i === 0 || trace.workingSetIndex > work[i - 1].target.decisionTrace.workingSetIndex);
        });
    if (verified) return sets;
    // A damaged mixed-load cohort is not authorization to discard a row.
    if (work.some(row=>row.target?.decisionTrace?.mixedLoad||row.target?.decisionTrace?.mixedLoadReference)) return sets;
    const count = freshCount;
    let ordinal = 0;
    const kept = sets.filter(s => {
        if (!s || s.warm || s.sub || s.added) return true;
        if (ordinal++ < count) return true;
        return s.done || s.valueOwner !== 'prescription' || s.auto !== true
            || s.liveAdjustment || s.target?.prefillReps == null
            || String(s.weight) !== String(s.target?.w)
            || String(s.reps) !== String(s.target.prefillReps);
    });
    return kept.length === sets.length ? sets : kept;
}

export function repairUnearnedIssuedIncrease(set, index) {
    if (!set || set.done || set.warm || set.sub || set.added || set.liveAdjustment
        || set.valueOwner !== 'prescription' || set.auto !== true || set.weightOwner === 'user') return set;
    const trace = set.target?.decisionTrace, source = trace?.source, issued = trace?.target;
    if (trace?.schemaVersion !== 1 || trace.ownership !== 'prescription'
        || trace.workingSetIndex !== index || !Number.isInteger(trace.issuedWorkingSetCount)
        || index >= trace.issuedWorkingSetCount || !source || source.summaryOnly
        || !(Number(source.load) > 0) || !(Number(source.reps) > 0)
        || source.unit !== issued?.unit || !(Number(issued.load) > Number(source.load))
        || String(set.weight) !== String(set.target?.w) || String(set.reps) !== String(set.target?.prefillReps)
        || Number(set.weight) !== issued.load || Number(set.reps) !== issued.reps) return set;
    const action = trace.evaluation?.action, reason = trace.evaluation?.reasonCode;
    const band = numberPair(set.target?.reps, null, 1);
    const hold = ['add_reps','hold','hold_load','review'].includes(action);
    const unearned = action === 'increase_load' && reason === 'per_set_progression_success'
        && band && Number(source.reps) < band[1];
    if (!hold && !unearned) return set;
    const weight = String(source.load);
    return { ...set, weight, suggested: undefined, hint: undefined,
        target: { ...set.target, w: weight, decisionTrace: { ...trace,
            evaluation: { ...trace.evaluation, correctedFromLoad: issued.load,
                safeguards: [...new Set([...(trace.evaluation?.safeguards || []), 'unearned_position_increase_repaired'])] },
            target: { ...issued, load: Number(source.load) } } } };
}

export function refreshPendingSetTargets(sets, fresh) {
    if (!Array.isArray(sets) || !Array.isArray(fresh)) return sets;
    sets = reconcileSurplusWorkingRows(reconcileRestoredLiveAdjustments(sets), fresh);
    const work = fresh.filter(s => !s.warm && !s.sub && !s.added);
    let ordinal = 0, changed = false;
    const out = sets.map(s => {
        if (!s || s.warm || s.sub || s.added) return s;
        const index = ordinal++;
        if (s.target?.decisionTrace?.mixedLoad||s.target?.decisionTrace?.mixedLoadReference) return s;
        const repaired = repairUnearnedIssuedIncrease(s, index);
        if (repaired !== s) { changed = true; return repaired; }
        const target = work[index];
        if (!target || s.done || s.liveAdjustment || s.valueOwner !== 'prescription' || s.auto !== true
            || s.target?.prefillReps == null
            || String(s.weight) !== String(s.target?.w)
            || String(s.reps) !== String(s.target.prefillReps)) return s;
        // A recorded issuance trace establishes an immutable session target,
        // not permission to regenerate it from a newly calculated recommendation.
        // Leave legacy or inconsistent rows to the existing recovery path.
        const issued = s.target?.decisionTrace;
        if (issued?.schemaVersion === 1 && issued.ownership === 'prescription'
            && Number.isFinite(issued.target?.load) && Number.isFinite(issued.target?.reps)
            && Number(s.weight) === issued.target.load && Number(s.reps) === issued.target.reps)
            return s;
        // A legacy snapshot with no original rep prefill cannot establish that
        // its current reps were not typed by the user. Fail closed instead of
        // regenerating unprovable values during resume.
        if (s.weight === target.weight && s.reps === target.reps
            && s.target?.prefillReps === target.target?.prefillReps) return s;
        changed = true;
        return { ...s, weight: target.weight, reps: target.reps, target: target.target };
    });
    return changed ? out : sets;
}

export function customProgramProgressionStyle(exercise, cell, requestedStyle, config = {}) {
    return selectProgressionStyle(exercise, cell?.role || 'accessory', {
        requestedStyle, experience: config.experience,
        blockWeeks: config.weeks, prescription: { reps: numberPair(cell?.reps, [8,12], 1) }
    }).style;
}

export function buildApprovedTopBackoffPreview({scheme,approval,context,loadAtOrBelow}) {
    if(scheme?.schemaVersion!==1||scheme.kind!=='top_backoff'||!Array.isArray(scheme.groups)||scheme.groups.length!==2
        ||!Number.isInteger(scheme.workingSets)||scheme.workingSets<3||scheme.workingSets>6
        ||!approval||approval.approved!==true||!context||context.existingSetTargets||context.userOwned||context.percentageLoading
        ||!['barbell_total','dumbbell_per_hand','machine_stack','smith_total','cable_stack'].includes(context.loadingMode)
        ||typeof loadAtOrBelow!=='function')return null;
    const fields=['programId','dayId','exerciseId','weekIndex','machineInstanceId','gymId','unit','slot','occurrenceId','loadingMode'];
    if(fields.some(k=>context[k]==null||context[k]===''||approval[k]!==context[k])||!['lb','kg'].includes(context.unit)
        ||!Number.isInteger(context.weekIndex)||context.weekIndex<1||!Number.isInteger(context.slot)||context.slot<0)return null;
    const [top,back]=scheme.groups;
    if(top.kind!=='top'||top.count!==1||back.kind!=='backoff'||back.count!==scheme.workingSets-1)return null;
    const validBand=(r,lo,hi)=>Array.isArray(r)&&r.length===2&&r.every(Number.isInteger)&&r[0]>=lo&&r[1]>=r[0]&&r[1]<=hi;
    if(!scheme.groups.every(g=>validBand(g.reps,1,12)&&validBand(g.rir,1,5)))return null;
    const {topLoad,backoffLoad}=approval;
    if(!Number.isFinite(topLoad)||!Number.isFinite(backoffLoad)||topLoad<=0||backoffLoad<=0||backoffLoad>=topLoad
        ||loadAtOrBelow(topLoad)!==topLoad||loadAtOrBelow(backoffLoad)!==backoffLoad)return null;
    return {previewOnly:true,mayIssueWorkout:false,scheme:'top_backoff_v1',scope:Object.fromEntries(fields.map(k=>[k,context[k]])),targets:scheme.groups.flatMap(g=>Array.from({length:g.count},()=>({
        kind:'work',group:g.kind,weight:g.kind==='top'?topLoad:backoffLoad,reps:g.reps[0],repRange:[...g.reps],rir:[...g.rir]
    }))).map((row,setIndex)=>({...row,setIndex}))};
}

export function assessMixedLoadResume({scope,receipt,preview,rows}) {
    const refuse=reason=>({status:'review',reason,mayRegenerate:false,rows});
    const verified=validateMixedLoadReceipt({scope,receipt,preview});
    if(!verified||!Array.isArray(rows))return refuse('unverified_receipt');
    const {fields,targets}=verified;
    const work=rows.filter(r=>r&&!r.warm&&!r.sub&&!r.added);
    if(work.length!==targets.length||new Set(work.map(r=>r.workingSetIndex)).size!==work.length)return refuse('missing_or_duplicate_positions');
    for(const r of work){if(!Number.isInteger(r.workingSetIndex))return refuse('invalid_position');const t=targets[r.workingSetIndex];if(!t||r.schemeGroup!==t.group||fields.some(k=>r.issuedScope?.[k]!==scope[k])||r.issuedWeight!==t.weight||JSON.stringify(r.issuedRepRange)!==JSON.stringify(t.repRange)||JSON.stringify(r.issuedRir)!==JSON.stringify(t.rir))return refuse('mismatched_issued_target');}
    return {status:'preserve',reason:'verified_issued_targets',mayRegenerate:false,rows};
}

// Live row traces own the approved work-set cohort. Reconstruct one receipt at
// Finish from all issued rows (including uncompleted positions); never infer
// a group from the observed weights or the mutable current Plan.
export function issuedMixedLoadReceipt(rows, scope) {
    if (!Array.isArray(rows)) return null;
    const work=rows.filter(r=>r&&!r.warm&&!r.sub&&!r.added);
    if (rows.some(r=>r?.sub||r?.added)) return null;
    const first=work[0]?.target?.decisionTrace;
    const meta=first?.mixedLoad;
    if (!meta || !scope || !Number.isFinite(meta.restSeconds) || meta.restSeconds<180
        || !Array.isArray(meta.baseReps)||!Array.isArray(meta.baseRir)
        || meta.baseReps.length!==2||meta.baseRir.length!==2
        || !meta.baseReps.every(Number.isInteger)||!meta.baseRir.every(Number.isInteger)
        || meta.baseReps[0]<1||meta.baseReps[1]<meta.baseReps[0]
        || meta.baseRir[0]<0||meta.baseRir[1]<meta.baseRir[0]||meta.baseRir[1]>6) return null;
    const fullScope={...scope,loadingMode:meta.loadingMode};
    const targets=work.map((row,i)=>{const trace=row.target?.decisionTrace;return {
        kind:'work',setIndex:i,group:trace?.mixedLoad?.group,weight:trace?.target?.load,
        reps:trace?.target?.reps,repRange:trace?.target?.repRange,rir:trace?.target?.rirRange};});
    const receipt={schemaVersion:1,kind:'top_backoff_v1',approvalVerified:true,issuedRepTargets:true,...fullScope,targets,
        restSeconds:meta.restSeconds,baseReps:meta.baseReps,baseRir:meta.baseRir,progressionStyle:meta.progressionStyle};
    const verified=validateMixedLoadReceipt({scope:fullScope,receipt,preview:mixedLoadReceiptPreview(receipt)});
    if(!verified||work.some((row,i)=>{
        const trace=row.target?.decisionTrace,t=targets[i],m=trace?.mixedLoad;
        return !mixedLoadTraceMatches(trace,fullScope,t,work.length)
            || m.restSeconds!==meta.restSeconds || m.progressionStyle!==meta.progressionStyle
            || JSON.stringify(m.baseReps)!==JSON.stringify(meta.baseReps)||JSON.stringify(m.baseRir)!==JSON.stringify(meta.baseRir)
            || t.repRange[0]<meta.baseReps[0]||t.repRange[1]>meta.baseReps[1]||t.rir[0]<meta.baseRir[0]
            || JSON.stringify(numberPair(row.target?.reps,null,1))!==JSON.stringify(t.repRange)
            || JSON.stringify(numberPair(row.target?.rir,null))!==JSON.stringify(t.rir)
            || (row.machineInstanceId!=null&&row.machineInstanceId!==fullScope.machineInstanceId);
    }))return null;
    return receipt;
}
