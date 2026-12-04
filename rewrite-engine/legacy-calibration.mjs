import {reviewLegacyStartingLoad} from './legacy-starting-load.mjs';
import {reviewProgression} from './double-progression.mjs';
import {validProgressionContext} from './phase-load-continuity.mjs';
import {loadHundredths,resolveLoadInventory} from './load-inventory.mjs';
import {fingerprint} from './plan-operations.mjs';
const fail=(reason,detail=null)=>({status:'legacy_calibration_unresolved',reason,detail,proposal:null});
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const band=(v,min,max)=>{
    if(typeof v!=='string'||!/^\s*\d+\s*(?:[-–—]\s*\d+\s*)?$/.test(v))return null;
    const n=v.match(/\d+/g).map(Number),b=[n[0],n[1]??n[0]];
    return int(b[0],min,max)&&int(b[1],b[0],max)?b:null;
};
const roles=new Set(['primary_strength','secondary_strength','hypertrophy_compound','hypertrophy_isolation']);
const methods=new Set(['double','dynamic','linear','ladder']);

// Translate ONLY a uniform, observed, inventory-realizable load into
// ordinary explicit calibration. No positional history is manufactured.
// An explicit scalar RIR choice inside the saved band is required.
export function compileLegacyCalibration(reference,{phase,rir}={}){
    const r=reference?.proposal,c=r?.destinationPrescription,prior=r?.previousPrescription;
    if(reference?.status!=='legacy_starting_load_review'||!r||r.referenceOnly!==true||!c||!prior)
        return fail('LEGACY_STARTING_LOAD_REFERENCE_REQUIRED');
    const reps=band(c.reps,1,100),effort=band(c.rir,0,10);
    if(!reps||!effort||!int(rir,effort[0],effort[1]))
        return fail('EXPLICIT_RIR_WITHIN_SAVED_RANGE_REQUIRED');
    if(phase==='recovery'||!methods.has(c.progressionStyle)||!roles.has(c.role)||
        c.tech||c.effortProfile||prior.tech||prior.effortProfile||
        prior.progressionStyle!==c.progressionStyle||prior.role!==c.role)
        return fail('LEGACY_CALIBRATION_CONTEXT_REVIEW_REQUIRED');
    const context={phase,method:c.progressionStyle,sets:c.sets,reps,rir};
    if(!validProgressionContext(context)||!Array.isArray(r.observedSets)||
        !int(prior.sets,c.sets,20)||r.observedSets.length!==prior.sets||
        r.observedSets.some((s,i)=>s.position!==i+1||!int(s.reps,1,100)||!int(s.rir,0,10)))
        return fail('LEGACY_CALIBRATION_POSITIONAL_CONTEXT_REQUIRED');
    const loads=r.observedSets.map(s=>loadHundredths(s.load));
    if(loads.includes(null)||new Set(loads).size!==1)
        return fail('LEGACY_MIXED_LOAD_CALIBRATION_REVIEW_REQUIRED');
    const inventory=resolveLoadInventory(r.inventory);
    if(inventory.status!=='inventory_ready'||inventory.unit!==r.unit||!inventory.loads.includes(loads[0]))
        return fail('LEGACY_CALIBRATION_INVENTORY_MISMATCH');
    if(r.observedSets.some(s=>s.reps+s.rir<reps[0]+rir))
        return fail('LEGACY_CALIBRATION_CAPACITY_REVIEW_REQUIRED');
    const identity={exerciseId:r.destination.exerciseId,slotId:r.destination.slotId,
        gymId:r.equipment.gymId,equipmentInstanceId:r.equipment.machineInstanceId,attachmentId:r.equipment.attachmentId};
    const loadingMode=r.equipment.loadingMode==='bodyweight'?'bodyweight':'external_load';
    if((loadingMode==='bodyweight'?loads[0]!==0:loads[0]<=0))
        return fail('LEGACY_CALIBRATION_LOAD_INVALID');
    const calibrationLoad=loads[0]/100;
    const compiled=reviewProgression({identity,prescription:context,progressionContext:context,
        history:[],asOf:1,loadingMode,inventory:r.inventory,calibrationLoad});
    if(compiled.status!=='progression_review'||compiled.reason!=='EXPLICIT_CALIBRATION')
        return fail('LEGACY_CALIBRATION_POLICY_REFUSED',compiled);
    return {status:'legacy_calibration_compiled',identity,context,loadingMode,calibrationLoad,
        targets:compiled.targets,mayAutoApply:false};
}
export async function reviewLegacyCalibration(capture,current,request={}){
    const reference=await reviewLegacyStartingLoad(capture,current,request);
    if(reference.status!=='legacy_starting_load_review')return fail('LEGACY_REFERENCE_NOT_READY',reference);
    const phase=capture.packet.weeks[request.absoluteWeek-1].phase;
    const compiled=compileLegacyCalibration(reference,{phase,rir:request.rir});
    if(compiled.status!=='legacy_calibration_compiled')return compiled;
    const proposal={schemaVersion:1,referenceFingerprint:reference.reviewFingerprint,
        sourceRecordId:reference.proposal.sourceRecordId,destination:reference.proposal.destination,
        equipment:reference.proposal.equipment,inventory:reference.proposal.inventory,
        ...compiled,mayAutoApply:false};
    return {status:'legacy_calibration_review',proposal,approvalFingerprint:await fingerprint(proposal),mayAutoApply:false};
}
// Approval is not a workout write. Recompute the exact reference and
// candidate against current source; stale inventory/history requires review.
export async function acceptLegacyCalibration(capture,current,request,review,approval){
    try{
        if(review?.status!=='legacy_calibration_review'||approval?.accepted!==true||
            approval.fingerprint!==review.approvalFingerprint||
            await fingerprint(review.proposal)!==review.approvalFingerprint)return fail('LEGACY_CALIBRATION_APPROVAL_REQUIRED');
        const rebuilt=await reviewLegacyCalibration(capture,current,request);
        if(rebuilt.status!=='legacy_calibration_review'||rebuilt.approvalFingerprint!==review.approvalFingerprint)
            return fail('LEGACY_CALIBRATION_REVIEW_STALE',rebuilt);
        return {status:'legacy_calibration_binding_ready',binding:{
            identity:structuredClone(review.proposal.identity),context:structuredClone(review.proposal.context),
            inventory:structuredClone(review.proposal.inventory),calibrationLoad:review.proposal.calibrationLoad,
            loadingMode:review.proposal.loadingMode,sourceRecordId:review.proposal.sourceRecordId,
            approvalFingerprint:review.approvalFingerprint},mayAutoApply:false};
    }catch(error){return fail('LEGACY_CALIBRATION_APPROVAL_FAILED',String(error?.message??error));}
}
