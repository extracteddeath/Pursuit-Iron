import {constructCycle} from './construct-cycle.mjs';

// Versioned, explicit phase-curve compiler. The athlete's reviewed bounds
// and block prescriptions are supplied once; every executable week derives
// its own targets before search. This is policy infrastructure, not a new
// empirical MEV/MAV/MRV model. No implicit defaults or observed-history claims.
const integer=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const key=s=>typeof s==='string'&&/^[A-Za-z0-9_.:-]{1,80}$/.test(s);
const validCurve=c=>c&&integer(c.entryPermille,0,2000)&&integer(c.exitPermille,0,2000);
const invalid=(reason,detail)=>({status:'policy_unresolved',reason,detail,proposal:null});
const phaseIds=new Set(['foundation','hypertrophy_accumulation','mixed_accumulation',
    'strength_accumulation','intensification','peak','maintenance','recovery']);
const lerp=(a,b,index,count)=>count===1?a:
    Math.round((a*(count-1-index)+b*index)/(count-1));

export function compileCyclePolicy(input){
    if(!input||input.policyVersion!=='explicit-phase-curves-v1'||
        !Array.isArray(input.athleteDoseBounds)||!integer(input.athleteDoseBounds.length,1,100)||
        !Array.isArray(input.phases)||!integer(input.phases.length,1,8))
        return invalid('INVALID_POLICY_INPUT',null);
    const bounds=input.athleteDoseBounds;
    if(bounds.some(t=>!t||!key(t.id)||!integer(t.max,0,600000)||
        !integer(t.min,0,t.max)||!integer(t.preferred,t.min,t.max)||
        !integer(t.weight,1,100))||new Set(bounds.map(t=>t.id)).size!==bounds.length)
        return invalid('INVALID_ATHLETE_DOSE_BOUNDS',null);
    // Explicit opt-in for provisional automatic reference floors only.
    // Strict default remains unchanged for reviewed or authored policies.
    const quantization=input.provisionalDirectFloorQuantization;
    if(quantization!==undefined&&(!quantization||quantization.kind!=='nearest_whole_reference_v1'||
        !Array.isArray(quantization.targetIds)||!quantization.targetIds.length||
        new Set(quantization.targetIds).size!==quantization.targetIds.length||
        quantization.targetIds.some(id=>!id.startsWith('direct.')||!bounds.some(t=>t.id===id))||
        input.predecessorWeek||input.retentionWeeks?.length||input.lockedWeeks?.length||input.swapRetentionWeeks?.length))
        return invalid('INVALID_PROVISIONAL_DIRECT_QUANTIZATION',null);
    const quantizedIds=new Set(quantization?.targetIds??[]);
    let total=0;
    const ids=new Set(),blocks=[];
    for(const phase of input.phases){
        if(!phase||!key(phase.id)||ids.has(phase.id)||!phaseIds.has(phase.phase)||
            !integer(phase.weeks,1,104)||!validCurve(phase.doseCurve)||
            !Array.isArray(phase.days)||!Array.isArray(phase.visits)||
            !integer(phase.minimumWorkingSets,0,3600)||
            !integer(phase.maximumWorkingSets,phase.minimumWorkingSets,3600)||
            !integer(phase.minimumPreviousSetRatioPermille,0,1000)||
            (phase.maximumPreviousSetRatioPermille!==null&&
                !integer(phase.maximumPreviousSetRatioPermille,phase.minimumPreviousSetRatioPermille,10000)))
            return invalid('INVALID_PHASE_POLICY',phase?.id??null);
        ids.add(phase.id);total+=phase.weeks;
        if(total>104)return invalid('CYCLE_TOO_LONG',phase.id);
        const overrides=phase.targetCurves??{};
        if(!overrides||typeof overrides!=='object'||Array.isArray(overrides)||
            Object.entries(overrides).some(([id,c])=>!bounds.some(t=>t.id===id)||!validCurve(c)))
            return invalid('INVALID_TARGET_CURVE',phase.id);
        // A reviewed phase may raise its minimum independently of its
        // preferred target. Keep the base athlete maximum and all other
        // target contracts unchanged; no implicit minimum override.
        const minimumCurves=phase.targetMinimumCurves??{};
        if(!minimumCurves||typeof minimumCurves!=='object'||Array.isArray(minimumCurves)||
            Object.entries(minimumCurves).some(([id,c])=>!bounds.some(t=>t.id===id)||!validCurve(c)))
            return invalid('INVALID_TARGET_MINIMUM_CURVE',phase.id);
        // One-week blocks cannot claim two different endpoint values.
        if(phase.weeks===1&&[phase.doseCurve,...Object.values(overrides),...Object.values(minimumCurves)]
            .some(c=>c.entryPermille!==c.exitPermille))
            return invalid('AMBIGUOUS_SINGLE_WEEK_CURVE',phase.id);
        const weeks=[];
        for(let index=0;index<phase.weeks;index++){
            const targets=[];
            for(const t of bounds){
                const c=Object.hasOwn(overrides,t.id)?overrides[t.id]:phase.doseCurve;
                const scale=lerp(c.entryPermille,c.exitPermille,index,phase.weeks);
                const minimum=minimumCurves[t.id]??c;
                const rawMin=Math.ceil(t.min*lerp(minimum.entryPermille,minimum.exitPermille,index,phase.weeks)/1000);
                // A provisional 6.054-set floor is six executable sets,
                // not seven. Leave explicit target curves, positive floor
                // identity, preferred dose, fractional ledgers and ceilings
                // intact. Never quantize a non-reference input implicitly.
                const min=quantizedIds.has(t.id)&&!Object.hasOwn(minimumCurves,t.id)&&!Object.hasOwn(overrides,t.id)&&rawMin>0?
                    Math.max(1000,Math.round(rawMin/1000)*1000):rawMin;
                const preferred=Math.max(min,Math.round(t.preferred*scale/1000));
                if(preferred>t.max)return invalid('PHASE_DOSE_EXCEEDS_REVIEWED_MAXIMUM',
                    {phaseId:phase.id,week:index+1,targetId:t.id,min,preferred,maximum:t.max});
                targets.push({...t,min,preferred});
            }
            weeks.push({days:structuredClone(phase.days),visits:structuredClone(phase.visits),
                ...(input.preserveRetainedFractionalDose===true?{preserveRetainedFractionalDose:true}:{}),
                ...(input.preserveAboveReferenceDose===true?{preserveAboveReferenceDose:true}:{}),
                ...(input.seedRetainedRoster===true?{seedRetainedRoster:true,seedAccessoryCap:input.seedAccessoryCap}:{}),
                targets,recoveryBudgets:structuredClone(phase.recoveryBudgets),
                muscleWindowBudgets:structuredClone(phase.muscleWindowBudgets),
                pairs:structuredClone(phase.pairs),allowSupersets:input.allowSupersets===true,
                automaticTechniques:structuredClone(phase.automaticTechniques),
                retainPreviousVisits:phase.retainPreviousVisits===true,
                preferRosterContinuity:phase.preferRosterContinuity===true,
                ...(phase.doseMatchedPeakRetry===true?{doseMatchedPeakRetry:true}:{}),
                minimumWorkingSets:phase.minimumWorkingSets,
                maximumWorkingSets:phase.maximumWorkingSets,
                minimumPreviousSetRatioPermille:phase.minimumPreviousSetRatioPermille,
                maximumPreviousSetRatioPermille:phase.maximumPreviousSetRatioPermille,
                minimumPreviousDoseRatios:structuredClone(phase.minimumPreviousDoseRatios??[])});
        }
        blocks.push({id:phase.id,phase:phase.phase,weeks,
            allowSplitChangeFromPrevious:phase.allowSplitChangeFromPrevious===true});
    }
    return {status:'policy_compiled',policyVersion:input.policyVersion,contract:{
        catalog:input.catalog,equipment:input.equipment,allowBodyweight:input.allowBodyweight,
        excludedExerciseIds:input.excludedExerciseIds,predecessorWeek:input.predecessorWeek,
        retentionWeeks:input.retentionWeeks,lockedWeeks:input.lockedWeeks,swapRetentionWeeks:input.swapRetentionWeeks,
        retainProtectedPredecessor:input.retainProtectedPredecessor===true,blocks}};
}
export function planCycle(input){
    const policy=compileCyclePolicy(input);
    if(policy.status!=='policy_compiled')return policy;
    const result=constructCycle(policy.contract);
    return {...result,policyVersion:policy.policyVersion};
}
