import {resolveLoadInventory,loadHundredths,loadAtOrBelow} from './load-inventory.mjs';
import {estimateStrengthNumerator} from './strength-loading.mjs';

const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const fail=(reason,detail=null)=>({status:'strength_scheme_unresolved',reason,detail});
const phases=new Set(['strength_accumulation','intensification','peak']);
const validBand=b=>Array.isArray(b)&&b.length===2&&int(b[0],1,8)&&int(b[1],b[0],8);

// Optional experienced primary-lift scheme, same number of straight sets.
// The first set has a different job from subsequent volume work. No
// accessory contraction, no extra sets and no implicit max testing.
export function compileTopBackoff({phase,role,sets,rir,experience}={}){
    if(!phases.has(phase)||role!=='primary_strength'||!['intermediate','advanced'].includes(experience)||
        !int(sets,2,6)||!int(rir,1,4))return null;
    const top=phase==='peak'?[1,2]:phase==='intensification'?[2,4]:[3,5];
    const backoff=phase==='peak'?[2,4]:phase==='intensification'?[3,5]:[4,6];
    return {policyVersion:'top-backoff-v1',kind:'top_backoff',phase,sets,
        rows:Array.from({length:sets},(_,i)=>({position:i+1,kind:i===0?'top':'backoff',
            reps:i===0?top:backoff,rir:i===0?Math.max(1,rir):Math.min(5,rir+1),
            loadPermille:i===0?1000:900}))};
}
export function validStrengthScheme(s){
    return !!s&&s.policyVersion==='top-backoff-v1'&&s.kind==='top_backoff'&&phases.has(s.phase)&&
        int(s.sets,2,6)&&Array.isArray(s.rows)&&s.rows.length===s.sets&&s.rows.every((r,i)=>
            r.position===i+1&&r.kind===(i===0?'top':'backoff')&&validBand(r.reps)&&int(r.rir,1,5)&&
            r.loadPermille===(i===0?1000:900));
}
const fields=['exerciseId','slotId','gymId','equipmentInstanceId','attachmentId'];
const sameIdentity=(a,b)=>fields.every(k=>typeof a?.[k]==='string'&&a[k]===b?.[k]);
export function reviewTopBackoff({scheme,inventory,identity,basis,history=[],asOf}={}){
    if(!validStrengthScheme(scheme)||!int(asOf,1,Number.MAX_SAFE_INTEGER)||
        !Array.isArray(history)||history.length>10000)return fail('INVALID_STRENGTH_SCHEME');
    const stock=resolveLoadInventory(inventory);
    if(stock.status!=='inventory_ready')return fail(stock.reason);
    const matches=history.filter(r=>sameIdentity(r?.identity,identity)&&r.unit===stock.unit);
    if(matches.some(r=>!int(r.completedAt,1,asOf)))return fail('INVALID_STRENGTH_HISTORY_TIME');
    matches.sort((a,b)=>b.completedAt-a.completedAt);
    if(matches.length>1&&matches[0].completedAt===matches[1].completedAt)return fail('AMBIGUOUS_STRENGTH_HISTORY');
    const latest=matches[0],top=loadHundredths(basis?.load);
    // Calibration and later changes must be reviewed; never infer a new
    // top-set load from a mixed-load exposure's heaviest set.
    if(!basis||basis.approved!==true||!sameIdentity(basis.identity,identity)||basis.unit!==stock.unit||
        basis.referenceReceiptId!==(latest?.receiptId??null)||top===null||top<=0||!stock.loads.includes(top))
        return fail('APPROVED_TOP_SET_BASIS_REQUIRED');
    if(latest){
        if(latest.verified!==true||latest.completed!==true||!Array.isArray(latest.sets)||
            latest.sets.some(r=>r.pain||r.interrupted||r.techniqueBreakdown))return fail('STRENGTH_EXPOSURE_REVIEW_REQUIRED');
        const observed=latest.sets.filter(r=>r.status==='performed'&&!r.nonComparable);
        const first=observed.find(r=>r.position===1),previous=loadHundredths(first?.load);
        const estimate=estimateStrengthNumerator(first);
        if(previous===null||estimate===null||top*100>previous*110||
            top*(30+scheme.rows[0].reps[0]+scheme.rows[0].rir)>estimate)
            return fail('TOP_SET_CAPACITY_REVIEW_REQUIRED');
    }
    const targets=[];
    for(const row of scheme.rows){
        const load=loadAtOrBelow(stock.loads,Math.floor(top*row.loadPermille/1000));
        if(!load||(row.kind==='backoff'&&load>=top))return fail('BACKOFF_LOAD_UNAVAILABLE',row.position);
        targets.push({position:row.position,load:load/100,unit:stock.unit,reps:row.reps[0],
            rir:row.rir,repRange:[...row.reps],strengthSetKind:row.kind});
    }
    return {status:'progression_review',reason:'REVIEWED_TOP_BACKOFF_LOADS',targets,
        referenceId:latest?.receiptId??null,mayAutoApply:false};
}
