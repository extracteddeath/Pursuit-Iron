import {resolveLoadInventory,loadHundredths,loadAtOrBelow,nextLoadAbove} from './load-inventory.mjs';

// First independent progression authority: straight-set double progression.
// Only explicit completed, verified, compatible working-set evidence can
// authorize a change. No fabricated history, implicit unit conversion or
// borrowing from a different gym, machine, attachment or exercise slot.
// Unsupported methods and mixed-load schemes are explicit review boundaries.
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const text=v=>typeof v==='string'&&v.trim().length>0&&v.length<=160;
const identityFields=['exerciseId','slotId','gymId','equipmentInstanceId','attachmentId'];
const validIdentity=x=>x&&identityFields.every(k=>text(x[k]));
const sameIdentity=(a,b)=>identityFields.every(k=>a[k]===b[k]);
const refused=(reason,detail=null)=>({status:'progression_unresolved',reason,detail,targets:null});
const review=(reason,rows,referenceId)=>({status:'progression_review',reason,
    referenceId,targets:rows,mayAutoApply:false});
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));

export function reviewDoubleProgression(request){
    const p=request?.prescription;
    if(!validIdentity(request?.identity)||!p||!int(p.sets,1,20)||
        !Array.isArray(p.reps)||p.reps.length!==2||!int(p.reps[0],1,100)||
        !int(p.reps[1],p.reps[0],100)||!int(p.rir,0,10)||
        !int(request.asOf,1,Number.MAX_SAFE_INTEGER)||!Array.isArray(request.history)||
        request.history.length>10000||!['external_load','bodyweight'].includes(request.loadingMode))
        return refused('INVALID_PROGRESSION_REQUEST');
    if(p.method!=='double')return refused('METHOD_NOT_IMPLEMENTED',p.method);
    if(request.loadingMode!=='external_load')return refused('BODYWEIGHT_POLICY_REQUIRED');
    const inventory=resolveLoadInventory(request.inventory);
    if(inventory.status!=='inventory_ready')return refused(inventory.reason);
    const [minReps,maxReps]=p.reps;
    const rows=(loads,reps)=>loads.map((load,i)=>({
        position:i+1,load:load/100,unit:inventory.unit,reps:reps[i],rir:p.rir
    }));
    // Explicit manual prescription is never changed by a progression review.
    if(request.manualTargets!==undefined){
        const m=request.manualTargets;
        if(!Array.isArray(m)||m.length!==p.sets)return refused('INVALID_MANUAL_TARGETS');
        const seen=new Set();
        for(const row of m){
            if(!row||!int(row.position,1,p.sets)||seen.has(row.position)||
                row.unit!==inventory.unit||!int(row.reps,minReps,maxReps)||
                !int(row.rir,0,10)||!inventory.loads.includes(loadHundredths(row.load)))
                return refused('MANUAL_TARGET_REVIEW_REQUIRED');
            seen.add(row.position);
        }
        return review('MANUAL_TARGETS_PRESERVED',structuredClone(m).sort((a,b)=>a.position-b.position),null);
    }
    // History is a typed receipt; a malformed compatible newest receipt
    // cannot be bypassed to award progression from older, better results.
    const matching=request.history.filter(h=>h&&validIdentity(h.identity)&&
        sameIdentity(h.identity,request.identity)&&h.unit===inventory.unit&&
        int(h.completedAt,1,request.asOf));
    matching.sort((a,b)=>b.completedAt-a.completedAt);
    if(matching.length>1&&matching[0].completedAt===matching[1].completedAt)
        return refused('AMBIGUOUS_LATEST_RECEIPT');
    const h=matching[0];
    if(!h){
        const baseline=loadHundredths(request.calibrationLoad);
        if(baseline===null||!inventory.loads.includes(baseline))
            return refused('CALIBRATION_REQUIRED');
        return review('EXPLICIT_CALIBRATION',rows(Array(p.sets).fill(baseline),Array(p.sets).fill(minReps)),null);
    }
    if(h.verified!==true||h.completed!==true||!text(h.receiptId)||
        !int(h.plannedWorkingSets,1,20)||!Array.isArray(h.sets))
        return refused('LATEST_RECEIPT_NOT_VERIFIED');
    const positions=new Map();
    for(const row of h.sets){
        if(!row||!int(row.position,1,h.plannedWorkingSets)||positions.has(row.position)||
            !['performed','skipped'].includes(row.status))
            return refused('INVALID_RECEIPT_POSITION');
        if(row.status==='performed'&&(!int(row.reps,1,100)||
            loadHundredths(row.load)===null||
            !(row.rir===null||int(row.rir,0,10))))
            return refused('INVALID_PERFORMED_SET');
        positions.set(row.position,row);
    }
    if(positions.size!==h.plannedWorkingSets)return refused('INCOMPLETE_RECEIPT');
    const performed=[...positions.values()].filter(r=>r.status==='performed');
    if(!performed.length)return refused('NO_PERFORMED_WORK');
    const uniqueLoads=new Set(performed.map(r=>loadHundredths(r.load)));
    if(uniqueLoads.size!==1)return refused('MIXED_LOAD_POLICY_REQUIRED');
    const baseline=[...uniqueLoads][0];
    if(!inventory.loads.includes(baseline))return refused('VERIFIED_LOAD_NOT_AVAILABLE');
    const allComplete=performed.length===h.plannedWorkingSets&&h.plannedWorkingSets===p.sets;
    const earned=allComplete&&performed.every(r=>r.reps>=maxReps&&r.rir!==null&&r.rir>=p.rir);
    if(earned){
        const next=nextLoadAbove(inventory.loads,baseline);
        if(next!==null)return review('ALL_SETS_EARNED_NEXT_INCREMENT',
            rows(Array(p.sets).fill(next),Array(p.sets).fill(minReps)),h.receiptId);
    }
    // A reduction requires explicit difficult below-range performance,
    // not merely an incomplete session or absent RIR. One available
    // step down at most; do not jump to theoretical loads or max reps.
    const hardMisses=performed.filter(r=>r.reps<minReps&&r.rir!==null&&r.rir<p.rir);
    if(hardMisses.length>=Math.ceil(p.sets/2)){
        const lower=loadAtOrBelow(inventory.loads,baseline-1);
        if(lower!==null)return review('REPEATED_VERIFIED_HARD_MISS',
            rows(Array(p.sets).fill(lower),Array(p.sets).fill(minReps)),h.receiptId);
        return refused('HARD_MISS_AT_MINIMUM_LOAD',h.receiptId);
    }
    const repTargets=Array.from({length:p.sets},(_,i)=>{
        const observed=positions.get(i+1);
        if(observed?.status!=='performed')return minReps;
        const canAdvance=observed.rir!==null&&observed.rir>p.rir&&observed.reps>=minReps;
        return clamp(observed.reps+(canAdvance?1:0),minReps,maxReps);
    });
    return review(earned?'EQUIPMENT_MAXIMUM_REACHED':allComplete?'HOLD_VERIFIED_LOAD':'HOLD_INCOMPLETE_EXPOSURE',
        rows(Array(p.sets).fill(baseline),repTargets),h.receiptId);
}
