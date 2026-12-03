import {reviewPercentageLoading} from './strength-loading.mjs';
import {loadHundredths} from './load-inventory.mjs';
const key=s=>typeof s==='string'&&s.length>0&&s.length<=160;
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const fields=['exerciseId','slotId','gymId','equipmentInstanceId','attachmentId'];
const same=(a,b)=>fields.every(k=>key(a?.[k])&&a[k]===b?.[k]);
const fail=reason=>({status:'percentage_unresolved',reason});
// Legacy-compatible main-lift loading tables; not complete branded programs.
// "+" means optional rep-out, with explicit reserve, never forced failure.
const waves=[[[650,5],[750,5],[850,5]],[[700,3],[800,3],[900,3]],
    [[750,5],[850,3],[950,1]],[[400,5],[500,5],[600,5]]];
export function compilePercentagePrescription({scheme,tier='t1',blockId,week,weeks,phase}={}){
    if(!['531','531beg'].includes(scheme)||!['t1','t2'].includes(tier)||
        (tier==='t2'&&scheme!=='531beg')||!key(blockId)||weeks!==4||!int(week,1,4)||
        phase!=='strength_accumulation')return null;
    const deload=week===4;
    const table=tier==='t2'?Array.from({length:5},()=>[waves[week-1][0][0],5]):
        waves[week-1].map(([p,r])=>[p,scheme==='531beg'?5:r]);
    return {policyVersion:'percentage-prescription-v1',scheme,tier,blockId,week,weeks,phase,
        basisKind:'training_max',deload,rows:table.map(([permille,reps],i)=>({position:i+1,permille,reps,
            rir:deload?5:scheme==='531'&&i===table.length-1?2:3,
            amrap:scheme==='531'&&!deload&&i===table.length-1}))};
}
export function validPercentagePrescription(p){
    const expected=compilePercentagePrescription(p);
    return !!expected&&JSON.stringify(expected)===JSON.stringify(p);
}
// Basis is explicit athlete approval for exact plan/block/lift/equipment.
// It is not automatically inferred from e1RM or rounded to a stock plate.
// A later session cannot silently change the block's basis.
export function reviewProtocolLoads({protocol,basis,identity,planId,inventory,history=[],asOf}={}){
    if(!validPercentagePrescription(protocol)||!key(planId)||!int(asOf,1,Number.MAX_SAFE_INTEGER)||
        !Array.isArray(history)||history.length>10000||!fields.every(k=>key(identity?.[k]))||
        !basis||basis.approved!==true||basis.planId!==planId||basis.blockId!==protocol.blockId||
        basis.kind!==protocol.basisKind||!same(basis.identity,identity)||!key(basis.revision)||
        !int(basis.approvedAt,1,asOf)||!loadHundredths(basis.load))
        return fail('EXACT_APPROVED_TRAINING_MAX_REQUIRED');
    const matching=history.filter(r=>r?.planId===planId&&r.percentageProtocol?.blockId===protocol.blockId&&same(r.identity,identity));
    if(matching.some(r=>!int(r.completedAt,1,asOf)||!key(r.receiptId)||r.unit!==basis.unit||
        r.verified!==true||r.completed!==true||!validPercentagePrescription(r.percentageProtocol)||
        r.percentageProtocol.scheme!==protocol.scheme||r.percentageProtocol.tier!==protocol.tier||
        JSON.stringify(r.percentageBasis)!==JSON.stringify(basis)))
        return fail('PERCENTAGE_BASIS_OR_HISTORY_CHANGED');
    const ordered=[...matching].sort((a,b)=>a.percentageProtocol.week-b.percentageProtocol.week);
    if(new Set(matching.map(r=>r.receiptId)).size!==matching.length||
        ordered.some((r,i)=>r.percentageProtocol.week!==i+1||i>0&&r.completedAt<=ordered[i-1].completedAt))
        return fail('PERCENTAGE_HISTORY_SEQUENCE_REVIEW_REQUIRED');
    const latest=ordered.at(-1);
    if(latest&&(latest.percentageProtocol.week!==protocol.week-1||
        !Array.isArray(latest.sets)||latest.sets.length!==latest.percentageProtocol.rows.length||
        new Set(latest.sets.map(s=>s.position)).size!==latest.sets.length||
        latest.sets.some(s=>{const t=latest.percentageProtocol.rows[s.position-1];
            return !t||s.status!=='performed'||s.pain||s.interrupted||s.techniqueBreakdown||
                s.percentageEdited||s.percentageAdverse||!int(s.reps,t.reps,100);
        })))return fail('PERCENTAGE_EXPOSURE_REVIEW_REQUIRED');
    const review=reviewPercentageLoading({basis,inventory,rows:protocol.rows});
    if(review.status!=='progression_review')return review;
    return {...review,referenceId:latest?.receiptId??null,targets:review.targets.map(t=>({...t,percentage:true})),
        evidence:{...review.evidence,protocol:structuredClone(protocol),basis:structuredClone(basis)}};
}
export function validateIssuedPercentage({protocol,basis,identity,planId,inventory,working,issuedAt}){
    const r=reviewProtocolLoads({protocol,basis,identity,planId,inventory,asOf:issuedAt});
    return r.status==='progression_review'&&Array.isArray(working)&&working.length===r.targets.length&&
        working.every((t,i)=>{const x=r.targets[i];return t.owner==='prescription'&&
            ['load','unit','reps','rir','amrap','permille','percentage'].every(k=>t[k]===x[k]);});
}
