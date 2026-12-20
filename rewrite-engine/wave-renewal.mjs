import {validPercentagePrescription,validPercentageLateEntry} from './percentage-prescription.mjs';
import {reviewPercentageLoading,estimateStrengthNumerator} from './strength-loading.mjs';
import {loadHundredths,resolveLoadInventory,nextLoadAbove} from './load-inventory.mjs';
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const fail=reason=>({status:'wave_renewal_unresolved',reason});
// Compare each wave ordinal to its corresponding prior exposure rather
// than comparing the last heavy week with the new lighter opening week.
// Conservative app-specific renewal, not a canonical named program.
export function reviewWaveRenewal({exposures,nextProtocols,basis,inventory,increment,verifiedLateEntry}={}){
    const base=loadHundredths(basis?.load),stock=resolveLoadInventory(inventory);
    if(!Array.isArray(exposures)||!Array.isArray(nextProtocols)||exposures.length!==nextProtocols.length||
        ![3,4].includes(exposures.length)||basis?.kind!=='training_max'||basis.approved!==true||
        stock.status!=='inventory_ready'||stock.unit!==basis.unit||!base)return fail('WAVE_COMPLETE_BLOCK_REQUIRED');
    const first=exposures[0]?.protocol,scheme=first?.scheme,tier=first?.tier;
    if(!['rippler','jt'].includes(scheme)||!['t1','t2'].includes(tier)||
        (scheme==='rippler'&&exposures.length!==3))return fail('WAVE_PRIMARY_PROTOCOL_REQUIRED');
    const step=loadHundredths(increment);
    if(!step||step>(stock.unit==='lb'?1000:500)||step*1000>base*25)return fail('WAVE_BOUNDED_INCREMENT_REQUIRED');
    const late=basis.discovery?.lateEntry;
    if(late!==undefined&&(!validPercentageLateEntry(late,first)||basis.discovery.policyVersion!=='same-workout-percentage-v1'||
        JSON.stringify(late)!==JSON.stringify(verifiedLateEntry)||
        exposures[0]?.omitted!==true||exposures[0]?.workoutId!==late.omittedWorkoutId||
        exposures[0]?.working!==undefined||exposures.slice(1).some(e=>e.omitted===true))||
        late===undefined&&verifiedLateEntry!==undefined)
        return fail('WAVE_EXACT_INITIAL_OMISSION_REQUIRED');
    const proposed=base+step, evidence=[];
    let adequate=true,supported=true,increased=false;
    for(const [i,e] of exposures.entries()){
        const p=e.protocol,next=nextProtocols[i];
        if(!validPercentagePrescription(p)||!validPercentagePrescription(next)||
            p.scheme!==scheme||next.scheme!==scheme||p.tier!==tier||next.tier!==tier||
            p.phase!==first.phase||next.phase!==p.phase||p.week!==i+1||next.week!==i+1||
            p.weeks!==exposures.length||next.weeks!==exposures.length||
            p.blockId!==first.blockId||next.blockId!==nextProtocols[0].blockId||
            JSON.stringify(p.rows)!==JSON.stringify(next.rows))return fail('WAVE_CORRESPONDING_ORDINAL_REQUIRED');
        const old=reviewPercentageLoading({basis,inventory,rows:p.rows});
        if(late&&i===0){
            // An omitted exposure cannot earn an increase. Confirm the
            // original stock can support the newly issued opening week.
            if(old.status!=='progression_review')return fail('WAVE_EXACT_ISSUED_ROWS_REQUIRED');
            continue;
        }
        const candidate=reviewPercentageLoading({basis:{...basis,load:proposed/100},inventory,rows:next.rows});
        if(old.status!=='progression_review'||!Array.isArray(e.working)||e.working.length!==p.rows.length)
            return fail('WAVE_EXACT_ISSUED_ROWS_REQUIRED');
        const work=[...e.working].sort((a,b)=>a.position-b.position);
        for(const [j,r] of work.entries()){
            const t=old.targets[j],a=r.actual;
            if(r.position!==j+1||r.status!=='performed'||r.target?.owner!=='prescription'||
                !['load','reps','rir','amrap','permille','unit'].every(k=>r.issuedTarget?.[k]===t[k])||
                a?.load!==t.load||a?.unit!==stock.unit||!int(a?.reps,1,100)||!int(a?.rir,0,10)||
                a.pain||a.interrupted||a.nonComparable||a.techniqueBreakdown)
                return fail('WAVE_COMPARABLE_COMPLETE_WORK_REQUIRED');
            if(a.reps<t.reps)return fail('WAVE_MINIMUM_REPS_REASSESSMENT_REQUIRED');
            if(a.rir<t.rir)adequate=false;
            if(candidate.status!=='progression_review'){supported=false;continue;}
            const c=candidate.targets[j],n=estimateStrengthNumerator(a);
            if(c.load>t.load){
                increased=true;
                if(n===null&&tier==='t2'){
                    // High-rep secondary work deliberately sits outside the
                    // reliable e1RM range. Use direct completed volume evidence
                    // instead: at least two spare repetitions at the required
                    // effort, at most one physical stock step and <=5% change.
                    // No fabricated estimate or extrapolated strength maximum.
                    const oldLoad=loadHundredths(t.load),newLoad=loadHundredths(c.load);
                    if(!(a.reps>=t.reps+2&&a.reps<=20&&a.rir>=t.rir&&a.rir<=4&&
                        (a.reps>10||a.reps+a.rir>12)&&newLoad===nextLoadAbove(stock.loads,oldLoad)&&
                        newLoad*100<=oldLoad*105))supported=false;
                }else if(n===null||loadHundredths(c.load)*(30+c.reps+c.rir)>n)supported=false;
            }
        }
        // Secondary waves have three sets; use the final comparable secondary set.
        // The original T1 evidence ordinal remains byte-for-byte unchanged.
        const primary=tier==='t2'?work.at(-1):scheme==='rippler'?work[2]:work[3],n=estimateStrengthNumerator(primary.actual);
        evidence.push({week:i+1,position:primary.position,actualLoad:primary.actual.load,
            actualReps:primary.actual.reps,actualRir:primary.actual.rir,estimated1RM:n===null?null:n/3000});
    }
    if(late&&!adequate)return fail('WAVE_LATE_ENTRY_EFFORT_REASSESSMENT_REQUIRED');
    const next=!late&&adequate&&supported&&increased?proposed:base;
    return {status:'wave_renewal_review',policyVersion:late?'late-entry-wave-hold-v1':tier==='t2'?'secondary-wave-renewal-v1':'wave-renewal-v1',scheme,
        reason:late?'WAVE_HOLD_INITIAL_OMISSION':next>base?'WAVE_EARNED_INCREMENT':!adequate?'WAVE_HOLD_EFFORT_SHORTFALL':'WAVE_HOLD_CAPACITY_OR_STOCK',
        previousLoad:base/100,nextLoad:next/100,completedExposures:evidence.length,
        ...(late?{omittedInitialExposure:structuredClone(late)}:{}),
        ...(tier==='t2'?{tier:'t2',secondaryEvidence:evidence}:{primaryEvidence:evidence}),mayAutoApply:false};
}
