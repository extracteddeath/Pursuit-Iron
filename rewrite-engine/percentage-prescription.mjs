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
const additional={
    madcow:{basisKind:'working_weight',rows:[[500,5],[625,5],[750,5],[875,5],[1000,5]]},
    nsuns:{basisKind:'training_max',rows:[[750,5],[850,3],[950,1,true],[900,3],[850,3],[800,5],[750,5],[700,5],[650,5,true]]},
    texas:{basisKind:'working_weight',days:{
        tx_volume:Array.from({length:5},()=>[900,5]),tx_recovery:[[800,5],[800,5]],tx_intensity:[[1000,5,true]]}},
    gzclp:{basisKind:'working_weight',rows:[[1000,3],[1000,3],[1000,3],[1000,3],[1000,3,true]]},
    gvt:{basisKind:'one_rep_max',rows:Array.from({length:10},()=>[600,10])},
    rippler:{basisKind:'training_max',waves:[
        [[700,5],[750,5],[800,5],[750,5],[700,5,true]],
        [[725,4],[800,3],[850,2],[800,3],[750,4,true]],
        [[750,3],[825,2],[900,1],[825,2],[775,3,true]]],t2:[[650,8],[700,6],[650,8,true]]},
    jt:{basisKind:'training_max',rows:[[700,5],[800,3],[875,2],[925,1,true],[825,3],[750,5,true]],
        t2:[[650,10],[700,8],[700,6,true]]}
};
// Rest each scheme is written with, where it is shorter than a main lift's
// default: GVT is 10x10 on 60-90 s, nSuns back-off sets run on ~2-3 min.
// Used only when a lift's scheme is chosen per lift (anchor restSeconds);
// saved whole programs keep the rest they were built with.
export const SCHEME_REST_SECONDS=Object.freeze({gvt:90,nsuns:150,madcow:180,rippler:180,jt:180});
// V2 owns the exact loading shape, not automatic weekly basis creep or
// failure-stage advancement. A fixed reviewed basis avoids compounding an
// unearned increase. Named whole-program constraints remain separate.
function compileAdditional({scheme,tier,blockId,week,weeks,phase,dayType,stage}){
    const spec=Object.hasOwn(additional,scheme)?additional[scheme]:null;
    if(!spec||!key(blockId)||!int(weeks,1,12)||!int(week,1,weeks)||
        !['t1','t2'].includes(tier)||(tier==='t2'&&!spec.t2&&!(scheme==='gzclp'&&stage!==undefined))||
        (scheme==='gvt'?!['hypertrophy_accumulation','mixed_accumulation'].includes(phase):
            !['strength_accumulation','intensification','mixed_accumulation'].includes(phase))||
        (scheme==='texas'?(!Object.hasOwn(spec.days,dayType)||tier!=='t1'):dayType!==undefined))return null;
    if(stage!==undefined&&(scheme!=='gzclp'||weeks!==1||!int(stage,1,3)))return null;
    const staged=stage===undefined?null:tier==='t2'?Array.from({length:3},()=>[1000,[10,8,6][stage-1]]):
        Array.from({length:[5,6,10][stage-1]},(_,i)=>[1000,4-stage,i===[5,6,10][stage-1]-1]);
    const table=staged??(tier==='t2'?spec.t2:spec.days?spec.days[dayType]:spec.waves?spec.waves[(week-1)%spec.waves.length]:spec.rows);
    return {policyVersion:stage===undefined?'percentage-prescription-v2':'percentage-prescription-v3',scheme,tier,blockId,week,weeks,phase,
        ...(stage!==undefined?{stage}:{}),
        ...(dayType!==undefined?{dayType}:{}),basisKind:spec.basisKind,deload:false,
        rows:table.map(([permille,reps,amrap=false],i)=>({position:i+1,permille,reps,
            rir:dayType==='tx_recovery'?4:amrap?1:2,amrap}))};
}
export function compilePercentagePrescription({scheme,tier='t1',blockId,week,weeks,phase,dayType,stage}={}){
    if(!['531','531beg'].includes(scheme))
        return compileAdditional({scheme,tier,blockId,week,weeks,phase,dayType,stage});
    if(dayType!==undefined||stage!==undefined)return null;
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
// A late-entry basis is limited to an explicitly omitted week-one exposure.
export function validPercentageLateEntry(entry,protocol){
    return !!entry&&Object.keys(entry).sort().join(',')==='fromWeek,omissionEventId,omittedWorkoutId,policyVersion'&&
        entry.policyVersion==='percentage-late-entry-v1'&&entry.fromWeek===2&&key(entry.omittedWorkoutId)&&key(entry.omissionEventId)&&
        ['rippler','jt'].includes(protocol?.scheme)&&protocol.weeks>=2&&protocol.basisKind==='training_max';
}
// Basis is explicit athlete approval for exact plan/block/lift/equipment.
// It is not automatically inferred from e1RM or rounded to a stock plate.
// A later session cannot silently change the block's basis.
export function reviewProtocolLoads({protocol,basis,identity,planId,inventory,history=[],asOf,requireHistory=false,basisHistory}={}){
    if(!validPercentagePrescription(protocol)||!key(planId)||!int(asOf,1,Number.MAX_SAFE_INTEGER)||
        !Array.isArray(history)||history.length>10000||!fields.every(k=>key(identity?.[k]))||
        !basis||basis.approved!==true||basis.planId!==planId||basis.blockId!==protocol.blockId||
        basis.kind!==protocol.basisKind||!same(basis.identity,identity)||!key(basis.revision)||
        !int(basis.approvedAt,1,asOf)||!loadHundredths(basis.load))
        return fail('EXACT_APPROVED_TRAINING_MAX_REQUIRED');
    const late= (basisHistory?.[0]?.basis??basis).discovery?.lateEntry;
    if(late!==undefined&&(!validPercentageLateEntry(late,protocol)||protocol.week<late.fromWeek||
        (basisHistory?.[0]?.basis??basis).discovery.policyVersion!=='same-workout-percentage-v1'))
        return fail('INVALID_PERCENTAGE_LATE_ENTRY');
    const firstWeek=late?.fromWeek??1;
    const timeline=basisHistory??[{fromWeek:firstWeek,basis}];
    if(!Array.isArray(timeline)||!timeline.length||timeline[0].fromWeek!==firstWeek||
        timeline.some((x,i)=>!x?.basis||!int(x.fromWeek,1,protocol.weeks)||
            (i>0&&(x.fromWeek<=timeline[i-1].fromWeek||!key(x.receiptId)))||
            x.basis.planId!==planId||x.basis.blockId!==protocol.blockId||!same(x.basis.identity,identity)||
            x.basis.kind!==basis.kind||x.basis.unit!==basis.unit)||
        JSON.stringify(timeline.filter(x=>x.fromWeek<=protocol.week).at(-1)?.basis)!==JSON.stringify(basis))
        return fail('INVALID_PERCENTAGE_BASIS_HISTORY');
    const matching=history.filter(r=>r?.planId===planId&&r.percentageProtocol?.blockId===protocol.blockId&&same(r.identity,identity));
    if(matching.some(r=>!int(r.completedAt,1,asOf)||!key(r.receiptId)||r.unit!==basis.unit||
        r.verified!==true||r.completed!==true||!validPercentagePrescription(r.percentageProtocol)||
        r.percentageProtocol.scheme!==protocol.scheme||r.percentageProtocol.tier!==protocol.tier||
        r.percentageProtocol.stage!==protocol.stage||r.percentageProtocol.dayType!==protocol.dayType||r.percentageProtocol.weeks!==protocol.weeks||
        JSON.stringify(r.percentageBasis)!==JSON.stringify(timeline.filter(x=>x.fromWeek<=r.percentageProtocol.week).at(-1)?.basis)))
        return fail('PERCENTAGE_BASIS_OR_HISTORY_CHANGED');
    const ordered=[...matching].sort((a,b)=>a.percentageProtocol.week-b.percentageProtocol.week);
    if(new Set(matching.map(r=>r.receiptId)).size!==matching.length||
        ordered.some((r,i)=>r.percentageProtocol.week!==i+firstWeek||i>0&&r.completedAt<=ordered[i-1].completedAt))
        return fail('PERCENTAGE_HISTORY_SEQUENCE_REVIEW_REQUIRED');
    const latest=ordered.at(-1);
    if(requireHistory&&ordered.length!==protocol.week-firstWeek)return fail('PERCENTAGE_HISTORY_SEQUENCE_REVIEW_REQUIRED');
    const acknowledged=latest&&timeline.some(x=>x.fromWeek===protocol.week&&x.receiptId===latest.receiptId);
    if(latest&&!acknowledged&&(latest.percentageProtocol.week!==protocol.week-1||
        !Array.isArray(latest.sets)||latest.sets.length!==latest.percentageProtocol.rows.length||
        new Set(latest.sets.map(s=>s.position)).size!==latest.sets.length||
        latest.sets.some(s=>{const t=latest.percentageProtocol.rows[s.position-1];
            return !t||s.status!=='performed'||s.pain||s.interrupted||s.techniqueBreakdown||
                s.percentageEdited||s.percentageAdverse||!int(s.reps,t.reps,100)||
                (protocol.policyVersion!=='percentage-prescription-v1'&&(!int(s.rir,t.rir,10)||s.load!==s.issuedLoad));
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
