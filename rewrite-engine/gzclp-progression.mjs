import {loadHundredths,resolveLoadInventory,loadAtOrBelow,nextLoadAbove} from './load-inventory.mjs';
import {estimateStrengthNumerator} from './strength-loading.mjs';
import {validPercentagePrescription} from './percentage-prescription.mjs';
const fail=reason=>({status:'gzclp_unresolved',reason});
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
// A review of a completed exact exposure, not an automatic rewrite.
// Never infer failed reps from skipped rows, manual edits or pain.
export function reviewGzclpProgression({protocol,working,basis,inventory,increment,resetLoad}={}){
    const stock=resolveLoadInventory(inventory),base=loadHundredths(basis?.load);
    if(!validPercentagePrescription(protocol)||protocol.scheme!=='gzclp'||protocol.stage===undefined||
        stock.status!=='inventory_ready'||basis?.kind!=='working_weight'||basis.unit!==stock.unit||
        !base||!stock.loads.includes(base)||!Array.isArray(working)||working.length!==protocol.rows.length)
        return fail('GZCLP_EXACT_EXPOSURE_REQUIRED');
    const seen=new Set();
    for(const r of working){
        const t=protocol.rows[r.position-1];
        if(!t||seen.has(r.position)||r.status!=='performed'||r.target?.owner!=='prescription'||
            r.issuedTarget?.load!==base/100||r.issuedTarget?.reps!==t.reps||
            r.issuedTarget?.rir!==t.rir||r.actual?.load!==base/100||r.actual?.unit!==stock.unit||
            !int(r.actual?.reps,1,100)||!int(r.actual?.rir,0,10)||
            r.actual.pain||r.actual.interrupted||r.actual.nonComparable||r.actual.techniqueBreakdown)
            return fail('GZCLP_COMPARABLE_COMPLETE_WORK_REQUIRED');
        seen.add(r.position);
    }
    const stage=protocol.stage,misses=working.filter(r=>r.actual.reps<r.issuedTarget.reps);
    const hard=misses.length>0&&misses.every(r=>r.actual.rir<=1);
    if(misses.length&&!hard)return fail('GZCLP_AMBIGUOUS_REP_MISS_REVIEW_REQUIRED');
    let nextStage=stage,load=base,reason;
    if(hard&&stage<3){
        if(resetLoad!==undefined)return fail('GZCLP_RESET_NOT_AVAILABLE');
        nextStage=stage+1;reason='GZCLP_STAGE_ADVANCE_SAME_LOAD';
    }else if(stage===3&&resetLoad!==undefined){
        // Runtime cannot log zero-rep attempts. A reset is a separate
        // athlete-directed decision after a completed but overly hard
        // singles exposure; never interpret skipped sets as failure.
        if(!working.some(r=>r.actual.rir<r.issuedTarget.rir))
            return fail('GZCLP_RESET_REQUIRES_DIFFICULT_SINGLES');
        const reset=loadHundredths(resetLoad);
        const estimates=working.map(r=>estimateStrengthNumerator(r.actual));
        if(!reset||!stock.loads.includes(reset)||reset*100<base*70||reset*100>base*90||
            estimates.some(n=>n===null)||reset*35>Math.min(...estimates))
            return fail('GZCLP_RESET_LOAD_REVIEW_REQUIRED');
        nextStage=1;load=reset;reason='GZCLP_APPROVED_CONSERVATIVE_RESET';
    }else{
        if(resetLoad!==undefined)return fail('GZCLP_RESET_NOT_AVAILABLE');
        if(working.some(r=>r.actual.rir<r.issuedTarget.rir)){
            reason='GZCLP_HOLD_EFFORT_SHORTFALL';
        }else{
            const step=loadHundredths(increment);
            if(!step||step>(stock.unit==='lb'?1000:500)||step*100>base*5)
                return fail('GZCLP_BOUNDED_INCREMENT_REQUIRED');
            const next=nextLoadAbove(stock.loads,base);
            const estimates=working.map(r=>estimateStrengthNumerator(r.actual));
            const cap=estimates.some(n=>n===null)?null:Math.min(...estimates.map((n,i)=>
                Math.floor(n/(30+working[i].issuedTarget.reps+working[i].issuedTarget.rir))));
            if(next!==null&&next<=base+step&&cap!==null&&next<=cap){
                load=next;reason='GZCLP_EARNED_INCREMENT';
            }else reason='GZCLP_HOLD_CAPACITY_OR_STOCK';
        }
    }
    return {status:'gzclp_review',policyVersion:'gzclp-progression-v1',reason,
        previousStage:stage,nextStage,previousLoad:base/100,nextLoad:load/100,
        hardMissCount:misses.length,previousSets:protocol.rows.length,nextSets:[5,6,10][nextStage-1],
        mayAutoApply:false};
}
