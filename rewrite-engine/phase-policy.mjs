import {constructCycle,sharedCycle} from './construct-cycle.mjs';
import {copyOf} from './pure-memo.mjs';
import {ALTERNATING_UPPER_LOWER,alternatingUpperLowerDays} from './automatic-topologies.mjs';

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

const memoOf=make=>{const kept=new Map();return x=>{if(!kept.has(x))kept.set(x,make(x));return kept.get(x);};};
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
    // Evidence-bounded numerical reference review, never an adjustment
    // to a measured or explicitly reviewed hard floor. Each entry binds
    // an exact failed week, exact old minimum and observed achieved dose.
    const near=input.provisionalNearMissReview;
    if(near!==undefined&&(!near||near.kind!=='observed_reference_near_miss_v1'||
        !Array.isArray(near.entries)||!integer(near.entries.length,1,24)||
        new Set(near.entries.map(e=>e?.absoluteWeek+':'+e?.id)).size!==near.entries.length||
        near.entries.some(e=>!e||!integer(e.absoluteWeek,1,104)||!key(e.id)||!bounds.some(t=>t.id===e.id)||
            !integer(e.actual,1,600000)||!integer(e.minimum,e.actual+1,600000)||
            (e.id.startsWith('direct.')?(e.actual%1000!==0||e.minimum-e.actual>500):
                e.id.startsWith('fractional.')?(e.minimum-e.actual>250):true))||
        input.predecessorWeek||input.retentionWeeks?.length||input.lockedWeeks?.length||input.swapRetentionWeeks?.length))
        return invalid('INVALID_PROVISIONAL_NEAR_MISS_REVIEW',null);
    const nearByWeek=new Map((near?.entries??[]).map(e=>[e.absoluteWeek+':'+e.id,e]));
    const consumed=new Set();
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
        // A phase-wide minimum curve: building blocks hold every muscle at
        // the block's full minimum from the first week while the preferred
        // dose ramps (start at the minimum effective dose, then add).
        if(phase.minimumDoseCurve!==undefined&&!validCurve(phase.minimumDoseCurve))
            return invalid('INVALID_MINIMUM_DOSE_CURVE',phase.id);
        // One-week blocks cannot claim two different endpoint values.
        if(phase.weeks===1&&[phase.doseCurve,...Object.values(overrides),...Object.values(minimumCurves)]
            .some(c=>c.entryPermille!==c.exitPermille))
            return invalid('AMBIGUOUS_SINGLE_WEEK_CURVE',phase.id);
        const beginner=phase.terminalMainLiftDeload==='named-531beg-deload-v1';
        if(phase.terminalMainLiftDeload!==undefined&&(!['named-531-deload-v1','named-531beg-deload-v1'].includes(phase.terminalMainLiftDeload)||
            phase.phase!=='strength_accumulation'||phase.weeks!==4||phase.visits.filter(v=>v.requiredSets>0).length!==(beginner?6:4)||
            phase.visits.filter(v=>v.requiredSets>0).some(v=>beginner?(v.percentage?.scheme!=='531beg'||!['t1','t2'].includes(v.percentage?.tier)||v.requiredSets!==(v.percentage.tier==='t1'?3:5)):(v.percentage?.scheme!=='531'||v.percentage?.tier!=='t1'||v.requiredSets!==3))))
            return invalid('INVALID_NAMED_531_DELOAD',phase.id);
        const alternate=phase.alternatingUpperLower;
        if(alternate!==undefined&&(input.split!=='upper_lower_alt'||input.phases.length!==1||
            alternate?.policyVersion!==ALTERNATING_UPPER_LOWER||!Array.isArray(alternate.visits)||
            !alternatingUpperLowerDays(phase.days,1)||phase.phase!=='hypertrophy_accumulation'||
            phase.weeks<2||phase.weeks%2||input.predecessorWeek||phase.retainPreviousVisits===true))
            return invalid('INVALID_ALTERNATING_UPPER_LOWER_POLICY',phase.id);
        const weeks=[];
        // One copy for the weeks that use the visits as they are; nothing changes them later.
        const visitsOf=memoOf(v=>copyOf(v));
        for(let index=0;index<phase.weeks;index++){
            const deload=phase.terminalMainLiftDeload!==undefined&&index===3;
            const targets=[];
            for(const t of bounds){
                const c=Object.hasOwn(overrides,t.id)?overrides[t.id]:phase.doseCurve;
                const scale=deload?Math.round(lerp(c.entryPermille,c.exitPermille,index,phase.weeks)*.55):lerp(c.entryPermille,c.exitPermille,index,phase.weeks);
                const minimum=minimumCurves[t.id]??(Object.hasOwn(overrides,t.id)?c:phase.minimumDoseCurve??c);
                const rawMin=Math.ceil(t.min*lerp(minimum.entryPermille,minimum.exitPermille,index,phase.weeks)*(deload?.5:1)/1000);
                // A provisional 6.054-set floor is six executable sets,
                // not seven. Leave explicit target curves, positive floor
                // identity, preferred dose, fractional ledgers and ceilings
                // intact. Never quantize a non-reference input implicitly.
                let min=quantizedIds.has(t.id)&&!Object.hasOwn(minimumCurves,t.id)&&!Object.hasOwn(overrides,t.id)&&rawMin>0?
                    Math.max(1000,Math.round(rawMin/1000)*1000):rawMin;
                const nearKey=(total-phase.weeks+index+1)+':'+t.id;
                const observed=nearByWeek.get(nearKey);
                if(observed){
                    if(Object.hasOwn(minimumCurves,t.id)||Object.hasOwn(overrides,t.id)||min!==observed.minimum)
                        return invalid('PROVISIONAL_NEAR_MISS_CONFLICT',{phaseId:phase.id,targetId:t.id});
                    min=observed.actual;consumed.add(nearKey);
                }
                const unfloored=min,floored=phase.weeklyFloor?.ids?.includes(t.id)?Math.max(min,Math.min(phase.weeklyFloor.milliSets,t.max)):min;
                min=floored;
                if(phase.protectedDirect&&t.id.startsWith('direct.')){
                    const n=phase.protectedDirect[index]?.[t.id.slice(7)]??0;
                    if(!integer(n,0,100))return invalid('INVALID_PROTECTED_DIRECT');
                    min=Math.max(min,n*1000);
                }
                const preferred=Math.max(min,observed?rawMin:min,Math.round(t.preferred*scale/1000));
                if(preferred>t.max)return invalid('PHASE_DOSE_EXCEEDS_REVIEWED_MAXIMUM',
                    {phaseId:phase.id,week:index+1,targetId:t.id,min,preferred,maximum:t.max});
                // A focus-raised target also carries its ordinary dose, scaled
                // the same way, for construct-week's floor-first fallback.
                const basePreferred=Number.isInteger(t.basePreferred)?Math.min(preferred,Math.max(min,Math.round(t.basePreferred*scale/1000))):undefined;
                // floorMin: the week's own minimum, for a week whose sessions
                // cannot also fit the Builder's 4-set floor (construct-week).
                targets.push({...t,min,preferred,...(basePreferred!==undefined?{basePreferred}:{}),
                    ...(floored>unfloored&&min===floored?{floorMin:unfloored,
                        floorPreferred:Math.min(preferred,Math.max(unfloored,observed?rawMin:unfloored,Math.round(t.preferred*scale/1000)))}:{})});
            }
            // A full-body peak runs its main lifts at three sets in the first
            // week and two after (Haiden's SekuFit plan: 3 x 2-3, then 2 x 1-2).
            const own=alternate&&index%2?alternate.visits:phase.visits,changed=phase.mainLiftTaperSets!==undefined;
            let weekVisits=changed?copyOf(own):visitsOf(own);
            let weekDays=copyOf(alternate?alternatingUpperLowerDays(phase.days,index):phase.days);
            if(phase.mainLiftTaperSets!==undefined){
                if(!integer(phase.mainLiftTaperSets,1,3)||phase.phase!=='peak')return invalid('INVALID_MAIN_LIFT_TAPER',phase.id);
                if(index>0)for(const v of weekVisits)if(['primary_strength','secondary_strength'].includes(v.role)&&v.percentage===undefined&&v.requiredSets>phase.mainLiftTaperSets)
                    v.requiredSets=v.minimumVisitSets=v.maximumSets=phase.mainLiftTaperSets;
            }
            // A test week (Haiden's SekuFit plan, week 3 of the peak): each main
            // lift's primer on its own day and no accessories, then rest before
            // the test. Muscle doses are not held up in it.
            const primer=phase.terminalPrimer!==undefined&&index===phase.weeks-1&&phase.weeks>=2;
            if(phase.terminalPrimer!==undefined&&(phase.terminalPrimer!==true||phase.mainLiftTaperSets===undefined))
                return invalid('INVALID_TERMINAL_PRIMER',phase.id);
            if(primer){
                weekVisits=weekVisits.filter(v=>v.role==='primary_strength'&&v.percentage===undefined);
                const kept=new Set(weekVisits.map(v=>v.dayId));
                weekDays=weekDays.filter(d=>kept.has(d.id)).map(d=>{
                    const n=weekVisits.filter(v=>v.dayId===d.id).length,{minimumSeconds,coverMuscles,...rest}=d;
                    return {...rest,minVisits:n,maxVisits:n,maxBarbellVisits:Math.min(rest.maxBarbellVisits??n,n)};});
                if(!weekVisits.length)return invalid('INVALID_TERMINAL_PRIMER',phase.id);
                for(const t of targets){t.min=0;t.preferred=0;delete t.basePreferred;}
            }
            weeks.push({days:weekDays,visits:weekVisits,
                ...(phase.weekly?{weekly:{...phase.weekly,...(phase.weekly.budgets?{seconds:phase.weekly.budgets[index]}:{}),roster:phase.weekly.roster[index],reserve:phase.weekly.reserve[index]}}:{}),...(primer?{terminalPrimer:true}:{}),
                ...(deload?{terminalMainLiftDeload:phase.terminalMainLiftDeload,allocationPolicy:'capacity_balanced_v1'}:{}),
                ...(phase.texasRecoveryDay?{texasRecoveryDay:phase.texasRecoveryDay}:{}),
                ...(input.preserveRetainedFractionalDose===true?{preserveRetainedFractionalDose:true}:{}),
                ...(input.preserveAboveReferenceDose===true?{preserveAboveReferenceDose:true}:{}),
                ...(input.seedRetainedRoster===true?{seedRetainedRoster:true,seedAccessoryCap:input.seedAccessoryCap}:{}),
                targets,recoveryBudgets:copyOf(phase.recoveryBudgets),
                muscleWindowBudgets:primer?copyOf(phase.muscleWindowBudgets)?.filter(b=>(b.dayIds??[]).every(id=>weekDays.some(d=>d.id===id)))
                    .map(b=>b.minimumMilliSets!==undefined?{...b,minimumMilliSets:0}:b):
                    copyOf(phase.muscleWindowBudgets),
                pairs:copyOf(phase.pairs),allowSupersets:input.allowSupersets===true,
                automaticTechniques:deload||phase.texasRecoveryDay?false:copyOf(phase.automaticTechniques),
                retainPreviousVisits:phase.retainPreviousVisits===true,
                preferRosterContinuity:phase.preferRosterContinuity===true,
                ...(phase.varyExercises===true?{varyExercises:true}:{}),
                ...(phase.distinctVerticalPulls===true?{distinctVerticalPulls:true}:{}),
                ...(phase.distinctRows===true?{distinctRows:true}:{}),
                ...(phase.exerciseOrder?{exerciseOrder:copyOf(phase.exerciseOrder)}:{}),
                ...(phase.rosterFirst===true?{rosterFirst:true}:{}),
                ...(phase.rosterFirstSoft===true?{rosterFirstSoft:true}:{}),
                ...(phase.doseMatchedPeakRetry===true?{doseMatchedPeakRetry:true}:{}),
                ...(phase.semanticPeakSlotRetry===true?{semanticPeakSlotRetry:true}:{}),
                minimumWorkingSets:primer?0:phase.minimumWorkingSets,
                maximumWorkingSets:phase.maximumWorkingSets,
                minimumPreviousSetRatioPermille:deload?450:primer?0:phase.minimumPreviousSetRatioPermille,
                maximumPreviousSetRatioPermille:deload?750:phase.maximumPreviousSetRatioPermille,
                minimumPreviousDoseRatios:deload||primer?[]:copyOf(phase.minimumPreviousDoseRatios??[])});
        }
        blocks.push({id:phase.id,phase:phase.phase,weeks,
            ...(alternate?{alternatingUpperLower:ALTERNATING_UPPER_LOWER}:{}),
            allowSplitChangeFromPrevious:phase.allowSplitChangeFromPrevious===true});
    }
    if(consumed.size!==nearByWeek.size)return invalid('PROVISIONAL_NEAR_MISS_WEEK_UNAVAILABLE',null);
    return {status:'policy_compiled',policyVersion:input.policyVersion,contract:{
        catalog:input.catalog,equipment:input.equipment,allowBodyweight:input.allowBodyweight,
        excludedExerciseIds:input.excludedExerciseIds,predecessorWeek:input.predecessorWeek,
        retentionWeeks:input.retentionWeeks,lockedWeeks:input.lockedWeeks,swapRetentionWeeks:input.swapRetentionWeeks,
        retainProtectedPredecessor:input.retainProtectedPredecessor===true,
        retainExactMaintenancePredecessor:input.retainProtectedPredecessor===true&&input.retainExactMaintenancePredecessor===true,
        carryPairPredecessor:input.carryPairPredecessor===true,blocks}};
}
// shared: the caller only reads the answer (the builder's own tries).
export function planCycle(input,{reviewedPersonalPairPeakTaper=false,shared=false}={}){
    const policy=compileCyclePolicy(input);
    if(policy.status!=='policy_compiled')return policy;
    const result=(shared?sharedCycle:constructCycle)(policy.contract,{reviewedPersonalPairPeakTaper});
    return {...result,policyVersion:policy.policyVersion};
}
