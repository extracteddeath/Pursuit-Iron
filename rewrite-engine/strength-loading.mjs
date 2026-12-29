import {availableIncrease,availableDecrease} from './load-transition.mjs';
import {loadHundredths,loadAtOrBelow,nextLoadAbove,resolveLoadInventory} from './load-inventory.mjs';

const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const refuse=(reason,detail=null)=>({status:'progression_unresolved',reason,detail,targets:null});
const make=(reason,targets,referenceId,evidence)=>({status:'progression_review',reason,
    targets,referenceId,evidence,mayAutoApply:false});

// Epley, adjusted for explicitly logged reserve. Integer numerator in
// hundredths of the load unit times 30. Reject high-rep/unknown-effort
// observations rather than treating extrapolated capacity as measured 1RM.
export function estimateStrengthNumerator(row){
    const load=loadHundredths(row?.load);
    if(load===null||load===0||!int(row.reps,1,10)||!int(row.rir,0,4)||row.reps+row.rir>12)
        return null;
    return load*(30+row.reps+row.rir);
}

// Called only after the shared progression authority validates identity,
// receipt, positions and manual ownership. One straight-load exposure,
// all sets observed, same number of sets, low-rep comparable effort.
export function reviewEstimatedStrength(request,receipt,positions,inventory){
    const p=request.prescription;
    if(p.reps[1]>8||p.rir>4)return refuse('E1RM_PRESCRIPTION_OUTSIDE_RELIABLE_RANGE');
    const observed=[...positions.values()];
    if(receipt.plannedWorkingSets!==p.sets||observed.some(r=>r.status!=='performed'))
        return refuse('E1RM_COMPLETE_EXPOSURE_REQUIRED');
    const loads=new Set(observed.map(r=>loadHundredths(r.load)));
    if(loads.size!==1)return refuse('E1RM_MIXED_LOAD_REVIEW_REQUIRED');
    const baseline=[...loads][0];
    if(!inventory.loads.includes(baseline))return refuse('VERIFIED_LOAD_NOT_AVAILABLE');
    const estimates=observed.map(estimateStrengthNumerator);
    if(estimates.some(e=>e===null))return refuse('E1RM_RELIABLE_EFFORT_REQUIRED');
    // Use the weakest working-set estimate, not a fresh top set, to
    // support every set at the planned effort. No automatic multi-step
    // jumps. This is a provisional conservative review policy.
    const weakest=Math.min(...estimates);
    const desired=Math.floor(weakest/(30+p.reps[0]+p.rir));
    let selected=baseline,reason='E1RM_HOLD_VERIFIED_LOAD';
    const next=availableIncrease(inventory.loads,baseline,observed,p.reps[0],p.rir).load;
    const completeAtEffort=observed.every(r=>r.reps>=p.reps[0]&&r.rir>=p.rir);
    const hardMisses=observed.filter(r=>r.reps<p.reps[0]&&r.rir<=p.rir);
    if(receipt.timeLimitedSession===true){
        // Complete protected strength sets are real work, but the altered
        // session is not comparable overload evidence. Keep a verified
        // realizable baseline only when the weakest set supports it.
        if(desired<baseline)return refuse('TIME_LIMITED_STRENGTH_CAPACITY_REVIEW_REQUIRED',receipt.receiptId);
        reason='E1RM_TIME_LIMITED_HOLD';
    }else if(completeAtEffort&&next!==null&&next<=desired&&next*100<=baseline*110){
        selected=next;reason='E1RM_EARNED_AVAILABLE_INCREMENT';
    }else if(hardMisses.length>=Math.ceil(p.sets/2)&&desired<baseline){
        const step=availableDecrease(inventory.loads,baseline),lower=step.load;
        if(lower===null)return refuse(step.reason,receipt.receiptId);
        selected=lower;reason='E1RM_VERIFIED_HARD_MISS';
    }
    return make(reason,Array.from({length:p.sets},(_,i)=>({
        position:i+1,load:selected/100,unit:inventory.unit,reps:p.reps[0],rir:p.rir
    })),receipt.receiptId,{weakestEstimated1RM:weakest/3000,
        desiredLoad:desired/100,baseline:baseline/100,model:'effort_adjusted_epley_v1',
        completeAtEffort,hardMissCount:hardMisses.length});
}

// Percentage rows use a caller-approved basis, not implicit history or a
// calculated max masquerading as an approved training max. No named
// program templates or progression of their basis is implemented here.
export function reviewPercentageLoading(input){
    const basis=input?.basis,inventory=resolveLoadInventory(input?.inventory);
    if(inventory.status!=='inventory_ready')return refuse(inventory.reason);
    const base=loadHundredths(basis?.load);
    if(!basis||base===null||base===0||basis.unit!==inventory.unit||
        !['training_max','one_rep_max','working_weight'].includes(basis.kind)||
        basis.approved!==true||typeof basis.revision!=='string'||!basis.revision.trim()||
        !Array.isArray(input.rows)||!int(input.rows.length,1,20))
        return refuse('APPROVED_PERCENTAGE_BASIS_REQUIRED');
    const seen=new Set(),targets=[];
    for(const row of input.rows){
        if(!row||!int(row.position,1,input.rows.length)||seen.has(row.position)||
            !int(row.permille,1,1000)||!int(row.reps,1,100)||!int(row.rir,0,10)||
            typeof row.amrap!=='boolean')return refuse('INVALID_PERCENTAGE_ROW');
        seen.add(row.position);
        const ceiling=Math.floor(base*row.permille/1000);
        // A light share of a small max can be less than an empty bar: the
        // bar (or lighter) stands in, unless it is more than the max.
        const lightest=inventory.loads.find(n=>n>0),bar=inventory.unit==='kg'?2000:4500;
        const load=loadAtOrBelow(inventory.loads,ceiling)||(lightest<=bar&&lightest*9<=base*10?lightest:null);
        if(load===null||load===0)return refuse('PERCENTAGE_LOAD_UNAVAILABLE',{position:row.position});
        targets.push({position:row.position,load:load/100,unit:inventory.unit,
            reps:row.reps,rir:row.rir,amrap:row.amrap,permille:row.permille});
    }
    return make('APPROVED_PERCENTAGE_ROWS',targets.sort((a,b)=>a.position-b.position),null,
        {basis:structuredClone(basis),rounding:'available_at_or_below',model:'percentage_rows_v1'});
}
