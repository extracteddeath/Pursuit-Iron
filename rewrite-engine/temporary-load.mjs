import {loadHundredths,loadAtOrBelow,resolveLoadInventory} from './load-inventory.mjs';
import {nonComparable} from './load-transition.mjs';

const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const key=s=>typeof s==='string'&&s.length>0;
const fields=['exerciseId','slotId','gymId','equipmentInstanceId','attachmentId'];
const same=(a,b)=>fields.every(k=>key(a?.[k])&&a[k]===b?.[k]);
const fail=(reason,detail=null)=>({status:'temporary_load_unresolved',reason,detail});
const simple=t=>({position:t.position,load:t.load,reps:t.reps,rir:t.rir,unit:t.unit,
    ...(t.strengthSetKind?{strengthSetKind:t.strengthSetKind,repRange:[...t.repRange]}:{})});

// Reduce external weight only, never modify reps, rest, set count,
// exercise identity, ownership or the source prescription. Round downward
// to actual stock; refuse coarse reductions beyond the requested bounds.
export function reviewTemporaryLoads({targets,inventory,referenceId=null,topBackoff=false}={}){
    const stock=resolveLoadInventory(inventory);
    if(stock.status!=='inventory_ready')return fail(stock.reason);
    if(!Array.isArray(targets)||!int(targets.length,1,20)||
        !(referenceId===null||key(referenceId))||typeof topBackoff!=='boolean'||
        targets.some((t,i)=>t.position!==i+1||t.unit!==stock.unit||
            !stock.loads.includes(loadHundredths(t.load))||t.load<=0||
            !int(t.reps,1,100)||!int(t.rir,0,10)||t.repBridge!==undefined||
            t.amrap||t.percentage||t.failure||t.owner==='manual'||
            (topBackoff?(t.strengthSetKind!==(i===0?'top':'backoff')||
                !Array.isArray(t.repRange)||t.repRange.length!==2):t.strengthSetKind!==undefined)))
        return fail('TEMPORARY_LOAD_TARGETS_NOT_SUPPORTED');
    const originals=targets.map(simple),loads=originals.map(t=>loadHundredths(t.load));
    let reduced=loads.map(n=>loadAtOrBelow(stock.loads,Math.floor(n*950/1000)));
    if(topBackoff&&reduced[0]!==null)reduced=reduced.map((n,i)=>i===0?n:
        n===null?null:loadAtOrBelow(stock.loads,Math.min(n,Math.floor(reduced[0]*900/1000))));
    if(reduced.some((n,i)=>n===null||n<=0||n*100<loads[i]*90||n>=loads[i])||
        (topBackoff&&reduced.slice(1).some(n=>n>=reduced[0])))
        return fail('TEMPORARY_LOAD_STOCK_STEP_UNAVAILABLE');
    return {status:'temporary_load_review',policyVersion:'temporary-load-v1',referenceId,
        reductionPermille:950,topBackoff,inventory:structuredClone(inventory),
        originalTargets:originals,targets:originals.map((t,i)=>({...t,load:reduced[i]/100}))};
}
export function validTemporaryLoad(review,working,topBackoff){
    if(!review||review.status!=='temporary_load_review'||review.policyVersion!=='temporary-load-v1'||
        review.topBackoff!==topBackoff||!Array.isArray(working))return false;
    const rebuilt=reviewTemporaryLoads({targets:review.originalTargets,inventory:review.inventory,
        referenceId:review.referenceId,topBackoff});
    return JSON.stringify(rebuilt)===JSON.stringify(review)&&
        JSON.stringify(working.map((t,i)=>simple({...t,position:i+1})))===JSON.stringify(review.targets);
}

// A temporary receipt is real performance, but cannot become a new
// ordinary baseline. Explicit return review is required. A failed lighter
// exposure cannot be skipped to resurrect an older, heavier prescription.
export function temporaryReturnHistory({identity,unit,history,asOf}={}){
    if(!Array.isArray(history)||!int(asOf,1,Number.MAX_SAFE_INTEGER))return fail('INVALID_TEMPORARY_RETURN_HISTORY');
    const matching=history.filter(r=>same(r?.identity,identity)&&r.unit===unit);
    if(!matching.some(r=>r.temporaryLoad!==undefined))return {status:'ordinary_history',history};
    if(matching.some(r=>!key(r.receiptId)||!int(r.completedAt,1,asOf))||
        new Set(matching.map(r=>r.receiptId)).size!==matching.length)
        return fail('AMBIGUOUS_TEMPORARY_RETURN_HISTORY');
    matching.sort((a,b)=>b.completedAt-a.completedAt);
    if(matching.some((r,i)=>i&&r.completedAt===matching[i-1].completedAt))
        return fail('AMBIGUOUS_TEMPORARY_RETURN_HISTORY');
    if(!matching[0]?.temporaryLoad)return {status:'ordinary_history',history};
    const temporary=[];
    for(const r of matching){
        if(!r.temporaryLoad)break;
        const q=r.temporaryLoad;
        if(r.verified!==true||r.completed!==true||r.shortened||
            asOf-r.completedAt>42*86400000||
            !Array.isArray(r.sets)||!Array.isArray(q.targets)||r.plannedWorkingSets!==q.targets.length||
            r.sets.length!==q.targets.length||new Set(r.sets.map(s=>s.position)).size!==q.targets.length||
            !validTemporaryLoad(q,q.targets,!!r.strengthScheme)||
            r.sets.some(s=>{
                const t=q.targets[s.position-1];
                return !t||s.status!=='performed'||nonComparable(s)||s.load!==t.load||
                    !int(s.reps,t.reps,100)||!int(s.rir,t.rir,10);
            }))return fail('TEMPORARY_EXPOSURE_REASSESSMENT_REQUIRED',r.receiptId);
        temporary.push(r);
    }
    const baseline=matching[temporary.length]??null;
    if(baseline&&asOf-baseline.completedAt>42*86400000)
        return fail('TEMPORARY_BASELINE_STALE',baseline.receiptId);
    if(temporary.some(r=>r.temporaryLoad.referenceId!==(baseline?.receiptId??null)))
        return fail('TEMPORARY_BASELINE_REFERENCE_MISMATCH');
    const ids=new Set(temporary.map(r=>r.receiptId));
    return {status:'temporary_return_review',history:history.filter(r=>!ids.has(r.receiptId)),
        temporaryReceiptIds:[...ids],baselineReceiptId:baseline?.receiptId??null,
        originalTargets:structuredClone(temporary[0].temporaryLoad.originalTargets)};
}
