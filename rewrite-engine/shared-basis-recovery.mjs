import {reviewPercentageLoading,estimateStrengthNumerator} from './strength-loading.mjs';
import {loadHundredths} from './load-inventory.mjs';
const fail=reason=>({status:'shared_recovery_unresolved',reason});
const sameRows=(a,b)=>JSON.stringify(a.rows)===JSON.stringify(b.rows);
const shortfall=r=>r.actual.reps<r.issuedTarget.reps||r.actual.rir<r.issuedTarget.rir;
const hard=r=>r.actual.reps<r.issuedTarget.reps&&r.actual.rir<=1||r.actual.rir+2<=r.issuedTarget.rir;
function supported(target,r){
    const n=estimateStrengthNumerator(r.actual);
    return n===null?target.load<=r.actual.load&&target.reps<=r.actual.reps&&target.rir<=r.actual.rir:
        loadHundredths(target.load)*(30+target.reps+target.rir)<=n;
}
// Called after group-specific exact replay and identity checks. No
// changes to historical bases, and never increases the shared reference.
export function reviewSharedBasisRecovery({completed,targetProtocols,inventory,load}={}){
    if(!Array.isArray(completed)||!completed.length||!Array.isArray(targetProtocols)||
        targetProtocols.length!==completed.length)return fail('SHARED_RECOVERY_COMPLETE_GROUP_REQUIRED');
    const old=loadHundredths(completed[0].basis.load),next=loadHundredths(load);
    if(!old||!next||next*100<old*85||next*100>old*95)return fail('SHARED_RECOVERY_BOUNDED_REDUCTION_REQUIRED');
    const hardPositions=[];
    let changed=false;
    const forecasts=[];
    for(const [i,c] of completed.entries()){
        const p=targetProtocols[i];
        if(!p||p.scheme!==c.protocol.scheme||p.tier!==c.protocol.tier||p.dayType!==c.protocol.dayType||
            p.phase!==c.protocol.phase||p.week!==c.protocol.week||!sameRows(p,c.protocol)||
            loadHundredths(c.basis.load)!==old)return fail('SHARED_RECOVERY_COMPATIBLE_GROUP_REQUIRED');
        if(c.work.some(shortfall)&&!c.work.some(hard))return fail('SHARED_RECOVERY_AMBIGUOUS_EFFORT');
        if(c.work.some(hard)){
            // A hard failed deload is not proof that a normal productive
            // opening week is appropriate, even after a small reduction.
            if(c.protocol.deload)return fail('SHARED_RECOVERY_FAILED_DELOAD_REPLAN_REQUIRED');
            hardPositions.push({workoutId:c.workoutId,week:p.week,tier:p.tier,dayType:p.dayType??null,
                positions:c.work.filter(hard).map(r=>r.position)});
        }
        const candidate=reviewPercentageLoading({basis:{...c.basis,load:next/100},inventory,rows:p.rows});
        if(candidate.status!=='progression_review'||candidate.targets.length!==c.work.length)
            return fail('SHARED_RECOVERY_STOCK_UNAVAILABLE');
        for(const [j,t] of candidate.targets.entries()){
            const r=c.work[j];
            if(t.load>r.issuedTarget.load||!supported(t,r))return fail('SHARED_RECOVERY_ROW_CAPACITY_REQUIRED');
            if(t.load<r.issuedTarget.load)changed=true;
        }
        forecasts.push({week:p.week,tier:p.tier,dayType:p.dayType??null,loads:candidate.targets.map(t=>t.load)});
    }
    if(!hardPositions.length)return fail('SHARED_RECOVERY_HARD_SHORTFALL_REQUIRED');
    if(!changed)return fail('SHARED_RECOVERY_STOCK_DECREASE_REQUIRED');
    // Compare the opening work of each slot to its latest productive
    // exposure too; a prior light opening is not proof of current capacity.
    for(const [i,c] of completed.entries()){
        if(c.protocol.week!==1)continue;
        const matching=completed.filter(x=>x.basis.identity.slotId===c.basis.identity.slotId&&!x.protocol.deload);
        const latest=matching.at(-1);
        const opening=reviewPercentageLoading({basis:{...c.basis,load:next/100},inventory,rows:targetProtocols[i].rows});
        if(!latest||opening.targets.some((t,j)=>!latest.work[j]||!supported(t,latest.work[j])))
            return fail('SHARED_RECOVERY_OPENING_CAPACITY_REQUIRED');
    }
    return {status:'shared_recovery_review',policyVersion:'shared-basis-recovery-v1',
        reason:'SHARED_RECOVERY_APPROVED_REDUCTION',previousLoad:old/100,nextLoad:next/100,
        hardPositions,forecasts,mayAutoApply:false};
}
