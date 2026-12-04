import {estimateStrengthNumerator} from './strength-loading.mjs';
import {validProgressionContext} from './phase-load-continuity.mjs';
import {validStrengthScheme} from './strength-scheme.mjs';
import {loadHundredths,loadAtOrBelow} from './load-inventory.mjs';
import {nonComparable} from './load-transition.mjs';

const key=s=>typeof s==='string'&&s.length>0;
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const fields=['exerciseId','slotId','gymId','equipmentInstanceId','attachmentId'];
const day=86400000;
const fail=reason=>({status:'shared_strength_unresolved',reason});
const exact=(a,b)=>fields.every(k=>a?.[k]===b?.[k]);
const sameLift=(a,b)=>fields.filter(k=>k!=='slotId').every(k=>a?.[k]===b?.[k]);
function family(ex){
    const f=Object.entries(ex?.liftSpecificity??{}).filter(([,v])=>Number.isFinite(v)&&v>=.5&&v<=1)
        .sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
    return f.length&&!(f.length>1&&f[0][1]===f[1][1])?f[0][0]:null;
}
function sample(r){
    const c=r.strengthScheme??r.progressionContext,curve=r.strengthScheme?.curve??c?.straightCurve;
    if(r.clockInterruptedExposure||r.verified!==true||r.completed!==true||r.shortened||r.timeLimitedSession||r.temporarySession||
        r.temporaryLoad!==undefined||!c||c.phase==='recovery'||curve?.stage==='taper'||
        !(r.strengthScheme?validStrengthScheme(c):validProgressionContext(c))||
        r.plannedWorkingSets!==c.sets||!Array.isArray(r.sets)||r.sets.length!==c.sets||
        new Set(r.sets.map(s=>s.position)).size!==c.sets||
        r.sets.some(s=>!int(s.position,1,c.sets)||s.status!=='performed'||nonComparable(s)||
            estimateStrengthNumerator(s)===null||
            (r.strengthScheme&&s.strengthSetKind!==c.rows[s.position-1].kind)))return null;
    // Compare first working set rather than backoffs or most favorable
    // later sets. This is a capacity estimate, not a baseline transfer.
    const first=r.sets.find(s=>s.position===1);
    return {receiptId:r.receiptId,workoutId:r.workoutId,slotId:r.identity.slotId,
        exerciseId:r.identity.exerciseId,completedAt:r.completedAt,numerator:estimateStrengthNumerator(first),
        load:first.load,reps:first.reps,rir:first.rir};
}
export function reviewSharedStrength({identity,unit,history,asOf,catalog=[]}={}){
    if(!fields.every(k=>key(identity?.[k]))||!['lb','kg'].includes(unit)||
        !int(asOf,1,Number.MAX_SAFE_INTEGER)||!Array.isArray(history)||history.length>20000||
        !Array.isArray(catalog)||catalog.length>5000)return fail('INVALID_SHARED_STRENGTH_INPUT');
    const defs=new Map(catalog.map(e=>[e?.id,e]));
    if(defs.size!==catalog.length)return fail('AMBIGUOUS_SHARED_CATALOG');
    const targetFamily=family(defs.get(identity.exerciseId));
    const related=history.filter(r=>r?.unit===unit&&fields.every(k=>key(r.identity?.[k]))&&
        (sameLift(r.identity,identity)||(targetFamily&&r.identity.exerciseId!==identity.exerciseId&&
            family(defs.get(r.identity.exerciseId))===targetFamily)));
    if(related.some(r=>!key(r.receiptId)||!key(r.workoutId)||!int(r.completedAt,1,asOf))||
        new Set(related.map(r=>r.receiptId)).size!==related.length)
        return fail('AMBIGUOUS_SHARED_STRENGTH_HISTORY');
    const streams=new Map();
    for(const r of related){
        const k=JSON.stringify(fields.map(f=>r.identity[f]));
        const g=streams.get(k)??[];g.push(r);streams.set(k,g);
    }
    const exactSamples=[],variants=[],excluded=[],own=[];
    for(const g of streams.values()){
        g.sort((a,b)=>b.completedAt-a.completedAt||a.receiptId.localeCompare(b.receiptId));
        const newest=g[0];
        if(g[1]?.completedAt===newest.completedAt)return fail('AMBIGUOUS_SHARED_EXPOSURE');
        // Never look behind the newest unsuitable receipt in a stream.
        if(asOf-newest.completedAt>42*day)continue;
        const s=sample(newest);
        if(!s){excluded.push(newest.receiptId);continue;}
        if(exact(newest.identity,identity))own.push(s);
        else if(sameLift(newest.identity,identity))exactSamples.push(s);
        else variants.push({...s,estimated1RM:s.numerator/3000,transferAllowed:false});
    }
    exactSamples.sort((a,b)=>b.completedAt-a.completedAt||a.receiptId.localeCompare(b.receiptId));
    const seen=new Set(own.map(s=>s.workoutId)),peers=[];
    for(const s of exactSamples){
        if(seen.has(s.workoutId))continue;
        seen.add(s.workoutId);peers.push(s);
        if(peers.length===3)break;
    }
    // Two distinct peer sessions/slots needed for a numeric guard.
    // Different lifts (including incline/flat) are contextual only.
    const ordered=peers.map(s=>s.numerator).sort((a,b)=>a-b);
    const cap=ordered.length>=2?ordered[Math.floor((ordered.length-1)/2)]:null;
    return {status:'shared_strength_ready',policyVersion:'shared-strength-v1',family:targetFamily,
        sampleCount:peers.length,peerReceiptIds:peers.map(s=>s.receiptId),
        peerEstimated1RM:cap===null?null:cap/3000,peerNumerator:cap,
        ownReceiptId:own[0]?.receiptId??null,ownEstimate:own.length?own[0].numerator/3000:null,
        variants:variants.sort((a,b)=>b.completedAt-a.completedAt||a.receiptId.localeCompare(b.receiptId)).slice(0,12),
        excludedReceiptIds:excluded.sort(),reason:cap===null?'PEER_EVIDENCE_LIMITED':'PEER_CAPACITY_REVIEW'};
}
export function constrainSharedStrength(review,evidence,stock,baseline,scheme){
    if(review.status!=='progression_review'||evidence.status!=='shared_strength_ready'||
        evidence.peerNumerator===null||!baseline||baseline.receiptId!==review.referenceId||
        baseline.receiptId!==evidence.ownReceiptId)return review;
    const first=baseline.sets.find(r=>r.position===1&&r.status==='performed'),base=loadHundredths(first?.load);
    const top=review.targets[0],proposed=loadHundredths(top?.load);
    if(base===null||proposed===null||proposed<=base||review.targets.some(t=>t.repBridge!==undefined))return review;
    // Peer capacity cannot raise own target, lower own verified baseline,
    // or reverse an already proposed reduction. 5% headroom is provisional.
    const ceiling=Math.max(base,Math.floor(Math.floor(evidence.peerNumerator*105/100)/(30+top.reps+top.rir)));
    const selected=loadAtOrBelow(stock.loads,Math.min(ceiling,proposed));
    if(selected===null||selected<base||selected>=proposed)return review;
    const targets=review.targets.map((t,i)=>({...t,load:(scheme&&i>0?
        loadAtOrBelow(stock.loads,Math.min(loadHundredths(t.load),Math.floor(selected*900/1000))):
        Math.min(loadHundredths(t.load),selected))/100}));
    if(targets.some((t,i)=>{const prior=baseline.sets.find(r=>r.position===i+1&&r.status==='performed');
        return t.load<=0||t.load>review.targets[i].load||!prior||
            t.load<Math.min(prior.load,review.targets[i].load);
    })||
        (scheme&&targets.slice(1).some(t=>t.load>=targets[0].load)))return review;
    return {...review,reason:'SHARED_STRENGTH_LIMITED_INCREASE',targets,
        evidence:{...review.evidence,sharedStrength:{...evidence,limited:true,originalLoads:review.targets.map(t=>t.load)}}};
}
