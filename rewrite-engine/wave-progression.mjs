import {loadHundredths,resolveLoadInventory,nextLoadAbove} from './load-inventory.mjs';
import {reviewPercentageLoading} from './strength-loading.mjs';

// Explicit, approved wave definition. A cycle advances by actual ordered
// completed exposures, not calendar time or a fictional projected receipt.
// The basis can change only after an entire comparable wave is reviewed.
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const text=v=>typeof v==='string'&&v.trim().length>0&&v.length<=160;
const fields=['exerciseId','slotId','gymId','equipmentInstanceId','attachmentId'];
const validIdentity=v=>v&&fields.every(k=>text(v[k]));
const same=(a,b)=>validIdentity(a)&&fields.every(k=>a[k]===b[k]);
const refuse=(reason,detail=null)=>({status:'progression_unresolved',reason,detail,targets:null});
const result=(reason,targets,state,evidence)=>({status:'progression_review',reason,
    targets,proposedState:state,evidence,mayAutoApply:false});
function validate(input){
    if(!validIdentity(input?.identity)||!int(input.asOf,1,Number.MAX_SAFE_INTEGER)||
        !input.wave||!text(input.wave.id)||!text(input.wave.revision)||
        !Array.isArray(input.wave.exposures)||!int(input.wave.exposures.length,2,12)||
        !input.state||input.state.waveRevision!==input.wave.revision||
        !int(input.state.waveNumber,1,10000)||!input.state.basis||
        !Array.isArray(input.history)||input.history.length>10000)
        return refuse('INVALID_WAVE_CONTEXT');
    const inventory=resolveLoadInventory(input.inventory);
    if(inventory.status!=='inventory_ready')return refuse(inventory.reason);
    const exposures=[];
    for(const rows of input.wave.exposures){
        const review=reviewPercentageLoading({basis:input.state.basis,inventory:input.inventory,rows});
        if(review.status!=='progression_review')return review;
        exposures.push(review.targets);
    }
    return {status:'ready',inventory,exposures};
}
export function reviewWaveProgression(input){
    if(input?.manualTargets!==undefined)return refuse('MANUAL_WAVE_TARGET_REVIEW_REQUIRED');
    const validated=validate(input);
    if(validated.status!=='ready')return validated;
    const {inventory,exposures}=validated;
    const state=input.state,number=state.waveNumber;
    const records=input.history.filter(h=>h&&same(h.identity,input.identity)&&
        h.unit===inventory.unit&&h.waveRevision===input.wave.revision&&h.waveNumber===number&&
        int(h.completedAt,1,input.asOf)).sort((a,b)=>a.completedAt-b.completedAt);
    if(records.length>exposures.length)return refuse('WAVE_DUPLICATE_OR_EXCESS_EXPOSURES');
    const evidence=[],seen=new Set();
    for(let i=0;i<records.length;i++){
        const r=records[i],expected=exposures[i];
        if(!text(r.receiptId)||seen.has(r.receiptId)||r.verified!==true||r.completed!==true||
            r.basisRevision!==state.basis.revision||r.exposureIndex!==i+1||
            (i&&r.completedAt<=records[i-1].completedAt)||
            !Array.isArray(r.sets)||r.sets.length!==expected.length)
            return refuse('WAVE_EXPOSURE_NOT_COMPARABLE',{index:i+1});
        seen.add(r.receiptId);
        const sets=new Map();
        for(const row of r.sets){
            if(!row||!int(row.position,1,expected.length)||sets.has(row.position)||
                !['performed','skipped'].includes(row.status))
                return refuse('INVALID_WAVE_POSITION',{index:i+1});
            sets.set(row.position,row);
        }
        let passed=true;
        for(const target of expected){
            const actual=sets.get(target.position);
            if(actual.status!=='performed'){passed=false;continue;}
            if(loadHundredths(actual.load)!==loadHundredths(target.load)||
                !int(actual.reps,1,100)||!(actual.rir===null||int(actual.rir,0,10)))
                return refuse('WAVE_SET_NOT_COMPARABLE',{index:i+1,position:target.position});
            if(actual.reps<target.reps||actual.rir===null||actual.rir<target.rir)passed=false;
        }
        evidence.push({exposureIndex:i+1,receiptId:r.receiptId,passed});
    }
    // Within a wave, missed or skipped work prevents advancing. There is
    // no implicit retry/reset or deletion of actual receipts.
    const failed=evidence.find(e=>!e.passed);
    if(failed)return refuse('WAVE_MISSED_EXPOSURE_REVIEW_REQUIRED',failed);
    if(records.length<exposures.length)
        return result('NEXT_APPROVED_WAVE_EXPOSURE',exposures[records.length],
            {...structuredClone(state),nextExposureIndex:records.length+1},evidence);
    // An entire successful wave earns at most one inventory increment of
    // the approved basis. Review does not actually approve the new basis.
    const base=loadHundredths(state.basis.load);
    const next=nextLoadAbove(inventory.loads,base);
    const proposed=next!==null&&next*100<=base*105?next:base;
    const nextBasis={...structuredClone(state.basis),load:proposed/100,
        approved:false,revision:null};
    return result(proposed>base?'WAVE_COMPLETED_BASIS_INCREASE_REVIEW':'WAVE_COMPLETED_BASIS_HOLD_REVIEW',
        null,{waveRevision:input.wave.revision,waveNumber:number+1,nextExposureIndex:1,basis:nextBasis},
        {exposures:evidence,previousBasis:state.basis.load,proposedBasis:proposed/100,
            requiresApproval:true});
}
