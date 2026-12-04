import {clockInterruptedExposure} from './workout-clock.mjs';
import {restoreWorkout,workoutReceipts} from './session-runtime.mjs';
import {loadHundredths} from './load-inventory.mjs';

const fail=(reason,detail=null)=>({status:'clock_evidence_unresolved',reason,detail});
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
// Keep immutable stored receipts intact. Only replay workouts containing
// a clock recovery and only annotate the requested evidence history.
export function reviewClockTrainingHistory(history,snapshots){
    if(!Array.isArray(history)||!Array.isArray(snapshots))return fail('INVALID_CLOCK_TRAINING_HISTORY');
    const groups=new Map(),relevant=new Set(history.map(r=>r.workoutId));
    for(const s of snapshots)if(relevant.has(s?.workoutId)){
        const group=groups.get(s.workoutId)??[];group.push(s);groups.set(s.workoutId,group);
    }
    const verified=new Map(),out=[];
    for(const r of history){
        const matches=groups.get(r.workoutId)??[];
        if(!matches.some(s=>s.events?.some(e=>e.type==='recover_clock'))){out.push(r);continue;}
        if(matches.length!==1)return fail('AMBIGUOUS_CLOCK_EXPOSURE',r.receiptId);
        let replay=verified.get(r.workoutId);
        if(!replay){
            const result=restoreWorkout(matches[0]);
            if(result.status!=='session_ready'||result.state.status!=='finished')
                return fail('CLOCK_EXPOSURE_REPLAY_REQUIRED',r.receiptId);
            replay={state:result.state,receipts:new Map(workoutReceipts(result.state).receipts.map(x=>[x.receiptId,x]))};
            verified.set(r.workoutId,replay);
        }
        if(!same(replay.receipts.get(r.receiptId),r))return fail('CLOCK_EXPOSURE_RECEIPT_MISMATCH',r.receiptId);
        out.push(clockInterruptedExposure(replay.state,r.identity.slotId)?{...r,clockInterruptedExposure:true}:r);
    }
    return {status:'clock_evidence_ready',history:out};
}

// Specialized strength proposals must not use interrupted work to earn
// extra load or repetitions. Preserve a deliberate reduction and the
// original scheme roles; do not rewrite the plan or its earlier targets.
export function constrainClockStrengthProgression(review,history,inventory,scheme){
    if(review?.status!=='progression_review'||!review.referenceId)return review;
    const prior=history.find(r=>r.receiptId===review.referenceId&&r.clockInterruptedExposure===true);
    if(!prior)return review;
    const refusal=reason=>({status:'progression_unresolved',reason,detail:prior.receiptId});
    const rows=prior.sets;
    if(!Array.isArray(rows)||rows.length!==review.targets.length||
        rows.some(r=>r.status!=='performed'||r.pain||r.interrupted||r.nonComparable||r.techniqueBreakdown||
            r.recordIneligible||!Number.isInteger(r.reps)||r.rir===null))
        return refusal('CLOCK_INTERRUPTED_STRENGTH_BASELINE_REVIEW_REQUIRED');
    const targets=[];
    let limited=false;
    for(const [i,t] of review.targets.entries()){
        const actual=rows.find(r=>r.position===t.position);
        if(!actual||scheme&&actual.strengthSetKind!==scheme.rows[i].kind)
            return refusal('CLOCK_INTERRUPTED_STRENGTH_ROLE_REVIEW_REQUIRED');
        if(t.load<actual.load||t.load===actual.load&&t.reps<=actual.reps){targets.push({...t});continue;}
        const minimum=scheme?.rows[i]?.reps[0]??t.reps;
        const maximum=scheme?.rows[i]?.reps[1]??t.reps;
        if(!inventory.loads.includes(loadHundredths(actual.load))||actual.reps<minimum)
            return refusal('CLOCK_INTERRUPTED_STRENGTH_CAPACITY_REVIEW_REQUIRED');
        const next={...t,load:actual.load,reps:Math.min(t.reps,maximum,actual.reps)};
        if(next.reps<minimum)return refusal('CLOCK_INTERRUPTED_STRENGTH_CAPACITY_REVIEW_REQUIRED');
        delete next.repBridge;
        targets.push(next);limited=true;
    }
    if(scheme?targets.slice(1).some(t=>t.load>=targets[0].load||loadHundredths(t.load)>Math.floor(loadHundredths(targets[0].load)*900/1000)):
        new Set(targets.map(t=>t.load)).size!==1)
        return refusal('CLOCK_INTERRUPTED_STRENGTH_STRUCTURE_REVIEW_REQUIRED');
    return {...review,reason:limited?'HOLD_AFTER_CLOCK_INTERRUPTED_STRENGTH':review.reason,targets,
        evidence:{...review.evidence,clockStrengthGuard:{policyVersion:'clock-strength-guard-v1',receiptId:prior.receiptId,limited}}};
}
