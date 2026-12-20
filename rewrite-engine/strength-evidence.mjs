import {validProgressionContext} from './phase-load-continuity.mjs';
import {validStrengthScheme} from './strength-scheme.mjs';
import {loadHundredths,loadAtOrBelow} from './load-inventory.mjs';
import {nonComparable} from './load-transition.mjs';
import {estimateStrengthNumerator} from './strength-loading.mjs';

const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const key=s=>typeof s==='string'&&s.length>0;
const fields=['exerciseId','slotId','gymId','equipmentInstanceId','attachmentId'];
const same=(a,b)=>fields.every(k=>key(a?.[k])&&a[k]===b?.[k]);
const context=r=>r.strengthScheme??r.progressionContext;
const curve=r=>r.strengthScheme?.curve??r.progressionContext?.straightCurve;
const scope=r=>r.strengthScheme?'top_backoff':'straight';
const exposure=r=>curve(r)?.exposure??'heavy';
const median=a=>[...a].sort((x,y)=>x-y)[1];
const day=86400000;
const windowDays=42;
function observation(r){
    const c=context(r);
    if(r.clockInterruptedExposure||r.verified!==true||r.completed!==true||!key(r.receiptId)||r.shortened||r.timeLimitedSession===true||r.temporaryLoad!==undefined||r.temporarySession===true||
        !c||!(r.strengthScheme?validStrengthScheme(c):validProgressionContext(c))||c.phase==='recovery'||curve(r)?.stage==='taper'||
        !int(c.sets,1,20)||r.plannedWorkingSets!==c.sets||!Array.isArray(r.sets)||r.sets.length!==c.sets||
        new Set(r.sets.map(s=>s.position)).size!==c.sets||
        r.sets.some(s=>!int(s.position,1,c.sets)||s.status!=='performed'||nonComparable(s)||
            estimateStrengthNumerator(s)===null))return null;
    const rows=[...r.sets].sort((a,b)=>a.position-b.position);
    if(r.strengthScheme&&(rows.length<2||rows.some((s,i)=>s.strengthSetKind!==(i===0?'top':'backoff'))))return null;
    if(!r.strengthScheme&&new Set(rows.map(s=>s.load)).size!==1)return null;
    const estimates=rows.map(estimateStrengthNumerator);
    return {receiptId:r.receiptId,completedAt:r.completedAt,rows,
        first:r.strengthScheme?estimates[0]:Math.min(...estimates),
        backoff:r.strengthScheme?Math.min(...estimates.slice(1)):null};
}

// Three recent complete exposures, exact exercise/slot/equipment identity.
// Do not leap over a recovery, taper, incompatible scheme or poor-quality
// receipt to manufacture corroboration. A median is an estimate, not a PR.
export function reviewStrengthEvidence({identity,unit,history,asOf,scheme,progressionContext}={}){
    if(!Array.isArray(history)||history.length>10000||!int(asOf,1,Number.MAX_SAFE_INTEGER)||
        !fields.every(k=>key(identity?.[k])))return {status:'evidence_unresolved',reason:'INVALID_STRENGTH_EVIDENCE'};
    const matches=history.filter(r=>same(r?.identity,identity)&&r.unit===unit).sort((a,b)=>b.completedAt-a.completedAt);
    if(matches.some(r=>!int(r.completedAt,1,asOf)||!key(r.receiptId))||
        new Set(matches.map(r=>r.receiptId)).size!==matches.length||
        matches.some((r,i)=>i>0&&r.completedAt===matches[i-1].completedAt))
        return {status:'evidence_unresolved',reason:'AMBIGUOUS_STRENGTH_EVIDENCE'};
    const kind=scheme?'top_backoff':'straight',targetExposure=(scheme?.curve??progressionContext?.straightCurve)?.exposure??'heavy';
    const selected=[],workouts=new Set();
    for(const r of matches.slice(0,3)){
        if(asOf-r.completedAt>windowDays*day||scope(r)!==kind||exposure(r)!==targetExposure)break;
        const o=observation(r);
        if(!o||r.workoutId&&workouts.has(r.workoutId))break;
        if(r.workoutId)workouts.add(r.workoutId);
        selected.push(o);
    }
    if(selected.length!==3)return {status:'evidence_limited',reason:'THREE_COMPARABLE_EXPOSURES_REQUIRED',
        sampleCount:selected.length,receiptIds:selected.map(o=>o.receiptId)};
    const first=median(selected.map(o=>o.first)),backoff=kind==='top_backoff'?median(selected.map(o=>o.backoff)):null;
    return {status:'evidence_ready',policyVersion:'strength-evidence-v1',
        sampleCount:3,windowDays,receiptIds:selected.map(o=>o.receiptId),latest:selected[0],
        medianFirstNumerator:first,medianBackoffNumerator:backoff,
        medianEstimated1RM:first/3000,latestEstimated1RM:selected[0].first/3000};
}

// Only constrain automatic upward proposals; never reverse a reduction
// from the latest exposure or raise a target based on older better history.
// Three percent provisional trend headroom permits gradual adaptation.
// Stock rounding and every original target's upper bound remain authoritative.
export function constrainStrengthIncrease(review,evidence,stock,scheme){
    if(review.status!=='progression_review'||evidence.status!=='evidence_ready')return review;
    if(review.referenceId!==evidence.latest.receiptId)return review; // e.g. recovery restoration
    const original=review.targets,rows=evidence.latest.rows;
    const bounds=original.map((t,i)=>{
        const proposed=loadHundredths(t.load);
        const previous=rows[i];
        if(!previous||proposed===null)return proposed;
        const baseline=loadHundredths(previous.load);
        if(proposed<=baseline)return proposed;
        const n=scheme&&i>0?evidence.medianBackoffNumerator:evidence.medianFirstNumerator;
        const cap=Math.floor(Math.floor(n*103/100)/(30+t.reps+t.rir));
        return Math.min(proposed,Math.max(baseline,cap));
    });
    if(bounds.some(n=>n===null))return {status:'progression_unresolved',reason:'INVALID_STRENGTH_TREND_TARGET'};
    let loads=original.map((t,i)=>loadAtOrBelow(stock.loads,bounds[i]));
    if(scheme){
        const top=loads[0];
        loads=loads.map((n,i)=>i===0?n:top===null?null:loadAtOrBelow(stock.loads,Math.min(bounds[i],Math.floor(top*900/1000))));
    }else{
        const uniform=loadAtOrBelow(stock.loads,Math.min(...bounds));
        loads=loads.map(()=>uniform);
    }
    if(loads.some((n,i)=>n===null||n<=0||n>loadHundredths(original[i].load))||
        (scheme&&loads.slice(1).some(n=>n>=loads[0])))
        return {status:'progression_unresolved',reason:'STRENGTH_TREND_STOCK_REVIEW_REQUIRED'};
    const limited=loads.some((n,i)=>n<loadHundredths(original[i].load));
    return {...review,reason:limited?'STRENGTH_TREND_LIMITED_INCREASE':review.reason,
        targets:original.map((t,i)=>({...t,load:loads[i]/100})),
        evidence:{...review.evidence,strengthTrend:{policyVersion:evidence.policyVersion,
            sampleCount:evidence.sampleCount,receiptIds:evidence.receiptIds,
            medianEstimated1RM:evidence.medianEstimated1RM,latestEstimated1RM:evidence.latestEstimated1RM,
            limited,originalReason:review.reason,originalLoads:original.map(t=>t.load)}}};
}
