import {validPercentagePrescription} from './percentage-prescription.mjs';
import {reviewPercentageLoading,estimateStrengthNumerator} from './strength-loading.mjs';
import {loadHundredths,resolveLoadInventory} from './load-inventory.mjs';
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const fail=reason=>({status:'ramp_volume_unresolved',reason});
// Loading-reference renewal, not a claim that measured 1RM has changed.
// GVT is assessed by repeated-set completion and reserve, not high-rep e1RM.
export function reviewRampVolumeProgression({protocol,basis,working,inventory,increment}={}){
    const base=loadHundredths(basis?.load),stock=resolveLoadInventory(inventory);
    if(!validPercentagePrescription(protocol)||!['madcow','gvt'].includes(protocol.scheme)||
        protocol.tier!=='t1'||protocol.weeks!==1||basis?.kind!==protocol.basisKind||
        basis.approved!==true||stock.status!=='inventory_ready'||stock.unit!==basis.unit||!base||
        !Array.isArray(working)||working.length!==protocol.rows.length)return fail('EXACT_RAMP_VOLUME_EXPOSURE_REQUIRED');
    const old=reviewPercentageLoading({basis,inventory,rows:protocol.rows});
    if(old.status!=='progression_review')return fail('RAMP_VOLUME_INVENTORY_REVIEW_REQUIRED');
    const rows=[...working].sort((a,b)=>a.position-b.position);
    for(const [i,r] of rows.entries()){
        const t=old.targets[i],a=r.actual;
        if(r.position!==i+1||r.status!=='performed'||r.target?.owner!=='prescription'||
            !['load','reps','rir','amrap','permille','unit'].every(k=>r.issuedTarget?.[k]===t[k])||
            a?.load!==t.load||a?.unit!==stock.unit||!int(a?.reps,1,100)||!int(a?.rir,0,10)||
            a.pain||a.interrupted||a.nonComparable||a.techniqueBreakdown)
            return fail('RAMP_VOLUME_COMPARABLE_COMPLETE_WORK_REQUIRED');
    }
    if(rows.some(r=>r.actual.reps<r.issuedTarget.reps))return fail('RAMP_VOLUME_MINIMUM_REPS_REASSESSMENT_REQUIRED');
    const gvt=protocol.scheme==='gvt',step=loadHundredths(increment);
    if(!step||step>(stock.unit==='lb'?1000:500)||step*1000>base*(gvt?50:25))
        return fail('RAMP_VOLUME_BOUNDED_INCREMENT_REQUIRED');
    const proposed=base+step;
    const candidate=reviewPercentageLoading({basis:{...basis,load:proposed/100},inventory,rows:protocol.rows});
    const sufficientEffort=rows.every(r=>r.actual.rir>=r.issuedTarget.rir+(gvt?1:0));
    let reason='RAMP_VOLUME_HOLD_CAPACITY_OR_STOCK',next=base;
    if(!sufficientEffort)reason='RAMP_VOLUME_HOLD_EFFORT_SHORTFALL';
    else if(candidate.status==='progression_review'&&candidate.targets.some((t,i)=>t.load>old.targets[i].load)){
        const supported=candidate.targets.every((t,i)=>{
            const prior=old.targets[i],actual=rows[i].actual;
            if(t.load===prior.load)return true;
            if(gvt)return actual.reps>=10&&actual.rir>=3&&loadHundredths(t.load)*100<=loadHundredths(prior.load)*105;
            const n=estimateStrengthNumerator(actual);
            return n!==null&&loadHundredths(t.load)*(30+t.reps+t.rir)<=n;
        });
        if(supported){next=proposed;reason='RAMP_VOLUME_EARNED_INCREMENT';}
    }
    return {status:'ramp_volume_review',policyVersion:'ramp-volume-progression-v1',scheme:protocol.scheme,
        reason,previousLoad:base/100,nextLoad:next/100,completedSets:rows.length,
        completedReps:rows.reduce((n,r)=>n+r.actual.reps,0),
        minimumReserve:Math.min(...rows.map(r=>r.actual.rir)),
        evidenceModel:gvt?'complete_volume_with_reserve':'per_row_effort_capacity',
        priorTopEstimate:gvt?null:(estimateStrengthNumerator(rows.at(-1).actual)??0)/3000||null,
        mayAutoApply:false};
}
