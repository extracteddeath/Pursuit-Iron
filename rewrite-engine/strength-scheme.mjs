import {compileStrengthCurve,validStrengthCurve} from './strength-intensity-curve.mjs';
import {availableIncrease,availableDecrease,nonComparable} from './load-transition.mjs';
import {resolveLoadInventory,loadHundredths,loadAtOrBelow} from './load-inventory.mjs';
import {estimateStrengthNumerator} from './strength-loading.mjs';

const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const fail=(reason,detail=null)=>({status:'strength_scheme_unresolved',reason,detail});
const phases=new Set(['strength_accumulation','intensification','peak']);
const validBand=b=>Array.isArray(b)&&b.length===2&&int(b[0],1,8)&&int(b[1],b[0],8);

// Optional experienced primary-lift scheme, same number of straight sets.
// The first set has a different job from subsequent volume work. No
// accessory contraction, no extra sets and no implicit max testing.
export function compileTopBackoff({phase,role,sets,rir,experience,week,weeks,blockId}={}){
    if(!phases.has(phase)||role!=='primary_strength'||!['intermediate','advanced'].includes(experience)||
        !int(sets,2,6)||!int(rir,1,4))return null;
    const curve=compileStrengthCurve({phase,week,weeks,blockId});
    if(curve)return {policyVersion:'top-backoff-v2',kind:'top_backoff',phase,sets,curve,
        rows:Array.from({length:sets},(_,i)=>({position:i+1,kind:i===0?'top':'backoff',
            reps:i===0?[curve.topReps,curve.topReps]:[curve.backoffReps,curve.backoffReps],
            rir:i===0?curve.topRir:curve.backoffRir,loadPermille:i===0?1000:900}))};
    const top=phase==='peak'?[1,2]:phase==='intensification'?[2,4]:[3,5];
    const backoff=phase==='peak'?[2,4]:phase==='intensification'?[3,5]:[4,6];
    return {policyVersion:'top-backoff-v1',kind:'top_backoff',phase,sets,
        rows:Array.from({length:sets},(_,i)=>({position:i+1,kind:i===0?'top':'backoff',
            reps:i===0?top:backoff,rir:i===0?Math.max(1,rir):Math.min(5,rir+1),
            loadPermille:i===0?1000:900}))};
}
export function validStrengthScheme(s){
    return !!s&&['top-backoff-v1','top-backoff-v2'].includes(s.policyVersion)&&
        (s.policyVersion==='top-backoff-v1'?s.curve===undefined:validStrengthCurve(s.curve,s.phase)&&s.curve.exposure===undefined)&&s.kind==='top_backoff'&&phases.has(s.phase)&&
        int(s.sets,2,6)&&Array.isArray(s.rows)&&s.rows.length===s.sets&&s.rows.every((r,i)=>
            r.position===i+1&&r.kind===(i===0?'top':'backoff')&&validBand(r.reps)&&int(r.rir,1,s.curve?.stage==='taper'?10:5)&&
            r.loadPermille===(i===0?1000:900)&&(!s.curve||
                (r.reps[0]===r.reps[1]&&r.reps[0]===(i===0?s.curve.topReps:s.curve.backoffReps)&&
                    r.rir===(i===0?s.curve.topRir:s.curve.backoffRir))));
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
    const latest=matches[0];
    if(latest?.percentageProtocol!==undefined)return fail('PERCENTAGE_TRANSITION_REVIEW_REQUIRED',latest.receiptId);
    if(latest?.temporaryLoad!==undefined)return fail('TEMPORARY_RETURN_REVIEW_REQUIRED',latest.receiptId);
    if(basis===undefined&&latest?.strengthScheme)return autoTopBackoff(scheme,stock,latest,matches);
    const top=loadHundredths(basis?.load);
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

// The verified top set of an exposure, when it was performed as planned at
// a registered load and nothing about it was flagged.
function verifiedTop(record,stock){
    const prior=record?.strengthScheme;
    if(record?.verified!==true||!validStrengthScheme(prior)||!Array.isArray(record.sets))return null;
    const top=record.sets.find(r=>r?.position===1);
    const load=loadHundredths(top?.load);
    if(!top||top.status!=='performed'||nonComparable(top)||top.strengthSetKind!=='top'||
        load===null||!stock.loads.includes(load)||estimateStrengthNumerator(top)===null)return null;
    return {top,load,prior};
}
// A back-off set skipped, cut short or logged at another weight is not a
// reason to stop the lift. Repeat the last verified top set with planned
// back-offs and earn nothing; anything flagged (pain, interruption,
// technique) or a changed block still goes to review.
function incompleteTopBackoffHold(scheme,stock,latest,matches){
    if(latest.verified!==true||!Array.isArray(latest.sets)||latest.sets.some(r=>r?.pain===true||r?.interrupted===true||r?.techniqueBreakdown===true))
        return fail('COMPLETE_COMPARABLE_STRENGTH_EXPOSURE_REQUIRED');
    const prior=latest.strengthScheme;
    if(!validStrengthScheme(prior)||prior.sets!==scheme.sets||prior.phase!==scheme.phase)
        return fail('CHANGED_STRENGTH_SCHEME_BASIS_REVIEW_REQUIRED');
    if(prior.curve&&!scheme.curve||scheme.curve&&(!prior.curve||scheme.curve.blockId!==prior.curve.blockId||scheme.curve.stage==='taper'))
        return fail('CHANGED_STRENGTH_CURVE_REVIEW_REQUIRED');
    // This exposure's top set, or else the most recent verified one.
    const found=[latest,...matches.filter(r=>r!==latest)].map(r=>verifiedTop(r,stock)).find(Boolean);
    if(!found)return fail('COMPLETE_COMPARABLE_STRENGTH_EXPOSURE_REQUIRED');
    const top=found.load;
    if(top*(30+scheme.rows[0].reps[0]+scheme.rows[0].rir)>estimateStrengthNumerator(found.top))
        return fail('TOP_SET_CAPACITY_REVIEW_REQUIRED');
    const targets=[];
    for(const row of scheme.rows){
        const load=row.kind==='top'?top:loadAtOrBelow(stock.loads,Math.floor(top*row.loadPermille/1000));
        if(!load||(row.kind==='backoff'&&load>=top))return fail('BACKOFF_LOAD_UNAVAILABLE',row.position);
        targets.push({position:row.position,load:load/100,unit:stock.unit,reps:row.reps[0],
            rir:row.rir,repRange:[...row.reps],strengthSetKind:row.kind});
    }
    const missed=prior.rows.filter(r=>!latest.sets.some(x=>x?.position===r.position&&x.status==='performed')).length;
    return {status:'progression_review',reason:'TOP_BACKOFF_INCOMPLETE_HOLD',targets,referenceId:latest.receiptId,
        evidence:{priorTop:top/100,selectedTop:top/100,allReady:false,topEarned:false,hardMisses:0,missedSets:missed},mayAutoApply:false};
}
function autoTopBackoff(scheme,stock,latest,matches=[latest]){
    const prior=latest.strengthScheme;
    if(latest.verified!==true||latest.completed!==true||!validStrengthScheme(prior)||
        latest.plannedWorkingSets!==prior.sets||!Array.isArray(latest.sets)||latest.sets.length!==prior.sets||
        new Set(latest.sets.map(r=>r.position)).size!==prior.sets||
        latest.sets.some(r=>!int(r.position,1,prior.sets)||r.status!=='performed'||nonComparable(r)||
            r.strengthSetKind!==prior.rows[r.position-1].kind||estimateStrengthNumerator(r)===null))
        return incompleteTopBackoffHold(scheme,stock,latest,matches);
    const observed=[...latest.sets].sort((a,b)=>a.position-b.position);
    if(prior.sets!==scheme.sets||prior.phase!==scheme.phase)
        return fail('CHANGED_STRENGTH_SCHEME_BASIS_REVIEW_REQUIRED');
    const loads=observed.map(r=>loadHundredths(r.load)),baseline=loads[0];
    if(loads.some(n=>!stock.loads.includes(n))||
        loads.slice(1).some(n=>n>=baseline||n>Math.floor(baseline*900/1000)))
        return incompleteTopBackoffHold(scheme,stock,latest,matches);
    const proposed=(top)=>scheme.rows.map((r,i)=>i===0?top:loadAtOrBelow(stock.loads,Math.floor(top*r.loadPermille/1000)));
    const supported=(ns)=>ns.every((n,i)=>n>0&&n*100<=loads[i]*110&&
        n*(30+scheme.rows[i].reps[0]+scheme.rows[i].rir)<=estimateStrengthNumerator(observed[i]));
    // Ignore week metadata for genuinely identical productive targets.
    // A taper, changed rep target, or a new curve must use boundary review.
    const same=JSON.stringify(scheme.rows)===JSON.stringify(prior.rows);
    if(prior.curve&&!scheme.curve)return fail('CHANGED_STRENGTH_CURVE_REVIEW_REQUIRED');
    if(scheme.curve&&(!prior.curve||scheme.curve.blockId!==prior.curve.blockId||
        scheme.curve.weeks!==prior.curve.weeks||scheme.curve.week!==prior.curve.week+1||
        scheme.curve.stage==='taper'||!same||observed.some((r,i)=>r.rir<scheme.rows[i].rir)))
        return fail('CHANGED_STRENGTH_CURVE_REVIEW_REQUIRED');
    const allReady=observed.every((r,i)=>r.reps>=scheme.rows[i].reps[0]&&r.rir>=scheme.rows[i].rir);
    const topEarned=observed[0].reps>=scheme.rows[0].reps[1];
    const misses=observed.map((r,i)=>r.reps<scheme.rows[i].reps[0]&&r.rir<=scheme.rows[i].rir);
    let selected=[...loads],reason=same?'TOP_BACKOFF_HOLD':'TOP_BACKOFF_EFFORT_CHANGE_HOLD';
    // The lift can be fully logged inside a deliberately shortened
    // session. Preserve the linked verified loads, not an earned increase
    // or a new rep objective from that altered training exposure.
    const timeLimited=latest.timeLimitedSession===true;
    if(timeLimited){
        if(!supported(loads))return fail('TIME_LIMITED_STRENGTH_CAPACITY_REVIEW_REQUIRED',latest.receiptId);
        reason='TOP_BACKOFF_TIME_LIMITED_HOLD';
    }else if(same&&allReady&&topEarned){
        const step=availableIncrease(stock.loads,baseline,[observed[0]],scheme.rows[0].reps[0],scheme.rows[0].rir);
        if(step.load!==null&&supported(proposed(step.load))){
            selected=proposed(step.load);reason='TOP_BACKOFF_EARNED_INCREMENT';
        }else reason='TOP_BACKOFF_INCREMENT_NOT_SUPPORTED';
    }else if(same&&(misses[0]||misses.slice(1).filter(Boolean).length>=Math.ceil((scheme.sets-1)/2))){
        const step=availableDecrease(stock.loads,baseline),lower=step.load;
        const reduced=lower===null?null:proposed(lower);
        // No lighter weight near enough: the same weights again, never a locked day.
        if(!reduced||reduced.some((n,i)=>!n||n>loads[i]||n*100<loads[i]*80))reason=lower===null?step.reason:'TOP_BACKOFF_HOLD';
        else{selected=reduced;reason='TOP_BACKOFF_VERIFIED_HARD_MISS';}
    }else if(!same&&!supported(loads))return fail('CHANGED_STRENGTH_EFFORT_CAPACITY_REVIEW_REQUIRED');
    const targets=scheme.rows.map((r,i)=>({position:i+1,load:selected[i]/100,unit:stock.unit,
        reps:timeLimited||selected[i]!==loads[i]||!same?r.reps[0]:Math.max(r.reps[0],Math.min(r.reps[1],
            observed[i].reps+(observed[i].rir>r.rir?1:0))),
        rir:r.rir,repRange:[...r.reps],strengthSetKind:r.kind}));
    return {status:'progression_review',reason,targets,referenceId:latest.receiptId,
        evidence:{priorTop:baseline/100,selectedTop:selected[0]/100,allReady,topEarned,hardMisses:misses.filter(Boolean).length},mayAutoApply:false};
}
