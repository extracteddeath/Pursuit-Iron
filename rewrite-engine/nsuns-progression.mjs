import {validPercentagePrescription} from './percentage-prescription.mjs';
import {reviewPercentageLoading,estimateStrengthNumerator} from './strength-loading.mjs';
import {loadHundredths,resolveLoadInventory} from './load-inventory.mjs';
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const fail=reason=>({status:'nsuns_unresolved',reason});
// Conservative app-specific progression, not a canonical nSuns calculator.
// Position 3 is the heavy rep-out; position 9 is not the strength test.
export function reviewNsunsProgression({protocol,basis,working,inventory,increment}={}){
    const base=loadHundredths(basis?.load),stock=resolveLoadInventory(inventory);
    if(!validPercentagePrescription(protocol)||protocol.scheme!=='nsuns'||protocol.tier!=='t1'||
        protocol.weeks!==1||basis?.kind!=='training_max'||basis.approved!==true||
        stock.status!=='inventory_ready'||stock.unit!==basis.unit||!base||
        !Array.isArray(working)||working.length!==9)return fail('NSUNS_EXACT_EXPOSURE_REQUIRED');
    const issued=reviewPercentageLoading({basis,inventory,rows:protocol.rows});
    if(issued.status!=='progression_review')return fail('NSUNS_INVENTORY_REVIEW_REQUIRED');
    const rows=[...working].sort((a,b)=>a.position-b.position);
    for(const [i,r] of rows.entries()){
        const t=issued.targets[i],a=r.actual;
        if(r.position!==i+1||r.status!=='performed'||r.target?.owner!=='prescription'||
            !['load','reps','rir','amrap','permille','unit'].every(k=>r.issuedTarget?.[k]===t[k])||
            a?.load!==t.load||a?.unit!==stock.unit||!int(a?.reps,1,100)||!int(a?.rir,0,10)||
            a.pain||a.interrupted||a.nonComparable||a.techniqueBreakdown)
            return fail('NSUNS_COMPARABLE_COMPLETE_WORK_REQUIRED');
    }
    const top=rows[2].actual,estimate=estimateStrengthNumerator(top);
    if(rows.some(r=>r.actual.reps<r.issuedTarget.reps))
        return fail('NSUNS_FAILED_MINIMUM_REPS_REASSESSMENT_REQUIRED');
    if(estimate===null)return fail('NSUNS_RELIABLE_TOP_EFFORT_REQUIRED');
    const step=loadHundredths(increment);
    if(!step||step>(stock.unit==='lb'?1000:500)||step*100>base*5)
        return fail('NSUNS_BOUNDED_INCREMENT_REQUIRED');
    const proposed=base+step,cap=Math.floor(estimate*90/3000);
    let next=base,reason='NSUNS_HOLD_CAPACITY_OR_STOCK';
    if(rows.some(r=>r.actual.rir<r.issuedTarget.rir))reason='NSUNS_HOLD_EFFORT_SHORTFALL';
    else if(top.reps<3)reason='NSUNS_HOLD_TOP_REP_EVIDENCE';
    else if(proposed<=cap){
        const candidate=reviewPercentageLoading({basis:{...basis,load:proposed/100},inventory,rows:protocol.rows});
        if(candidate.status==='progression_review'&&candidate.targets.some((t,i)=>t.load>issued.targets[i].load)&&
            candidate.targets.every((t,i)=>{
                const n=estimateStrengthNumerator(rows[i].actual);
                // An unchanged row is not a new demand. Increased rows
                // must be supported by their own actual performance.
                return t.load===issued.targets[i].load||(n!==null&&loadHundredths(t.load)*(30+t.reps+t.rir)<=n);
            })){
            next=proposed;reason='NSUNS_EARNED_INCREMENT';
        }
    }
    return {status:'nsuns_review',policyVersion:'nsuns-progression-v1',reason,
        previousLoad:base/100,nextLoad:next/100,topReps:top.reps,topRir:top.rir,
        topEstimated1RM:estimate/3000,supportedTrainingMax:cap/100,
        referencePosition:3,completedWorkingSets:9,mayAutoApply:false};
}
