import {clockInterruptedExposure} from './workout-clock.mjs';
import {exerciseFeedbackIndex,summarizeExerciseFeedback} from './exercise-feedback.mjs';
import {restoreWorkout,workoutReceipts} from './session-runtime.mjs';
import {amplifierExposure} from './exercise-effectiveness.mjs';
import {loadHundredths} from './load-inventory.mjs';

const fail=(reason,detail=null)=>({status:'progression_unresolved',reason,detail,targets:null});
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const fields=['exerciseId','slotId','gymId','equipmentInstanceId','attachmentId'];
// Extensions never award ordinary load/rep progression. A verified adverse
// extension may conservatively limit an otherwise earned increase for one
// exposure. It cannot itself trigger a reduction or borrow another slot's load.
export function constrainAmplifierProgression({workspace,reviewed,identity,unit,context,inventory}={}){
    if(reviewed?.status!=='progression_review'||!reviewed.referenceId||
        !['double','dynamic','linear','ladder'].includes(context?.method)||
        !['hypertrophy_accumulation','mixed_accumulation','strength_accumulation','intensification'].includes(context.phase))
        return reviewed;
    const baseline=(workspace.coachingReceipts??[]).find(r=>r.receiptId===reviewed.referenceId&&
        r.unit===unit&&fields.every(k=>r.identity?.[k]===identity[k]));
    if(!baseline)return reviewed;
    const snapshots=(workspace.finishedWorkouts??[]).filter(s=>s.workoutId===baseline.workoutId);
    if(!snapshots.length)return reviewed; // legacy receipts have no extension replay authority
    if(snapshots.length!==1)return fail('AMBIGUOUS_AMPLIFIER_HISTORY',baseline.receiptId);
    const snapshot=snapshots[0];
    const hasTechnique=snapshot.issuance?.exercises?.some(e=>e.identity?.slotId===identity.slotId&&e.technique)||snapshot.events?.some(e=>e.type==='start_manual_amplifier'&&e.review?.slotId===identity.slotId);
    const hasRecovery=snapshot.events?.some(e=>e.type==='recover_clock');
    if(!hasTechnique&&!hasRecovery)return reviewed;
    const replay=restoreWorkout(snapshot);
    if(replay.status!=='session_ready'||replay.state.status!=='finished')
        return fail('AMPLIFIER_PROGRESSION_REPLAY_REQUIRED',baseline.receiptId);
    const result=workoutReceipts(replay.state),receipt=result.receipts?.find(r=>r.receiptId===baseline.receiptId);
    if(!same(receipt,baseline))return fail('AMPLIFIER_PROGRESSION_RECEIPT_MISMATCH',baseline.receiptId);
    const exposure=amplifierExposure(replay.state,receipt);
    const clockInterrupted=clockInterruptedExposure(replay.state,identity.slotId);
    if(!exposure.adverse&&!clockInterrupted)return reviewed;
    if(exposure.pain)return fail('AMPLIFIER_DISCOMFORT_LOAD_REVIEW_REQUIRED',baseline.receiptId);
    if(receipt.sets.length!==context.sets||reviewed.targets.length!==context.sets||
        receipt.sets.some(s=>s.status!=='performed'||s.pain||s.interrupted||s.nonComparable||s.techniqueBreakdown||s.recordIneligible))
        return fail('AMPLIFIER_PROGRESSION_BASELINE_REVIEW_REQUIRED',baseline.receiptId);
    let limited=false;
    const targets=[];
    for(const t of reviewed.targets){
        const actual=receipt.sets.find(s=>s.position===t.position);
        if(!actual||!inventory.loads.includes(loadHundredths(actual.load)))
            return fail('AMPLIFIER_PROGRESSION_LOAD_UNAVAILABLE',baseline.receiptId);
        if(t.load<actual.load){targets.push(structuredClone(t));continue;}
        if(t.load===actual.load&&t.reps<=actual.reps){targets.push(structuredClone(t));continue;}
        const reps=Math.min(context.reps[1],actual.reps);
        if(reps<context.reps[0])return fail('AMPLIFIER_PROGRESSION_REP_REVIEW_REQUIRED',baseline.receiptId);
        const target={...structuredClone(t),load:actual.load,reps};
        delete target.repBridge;
        targets.push(target);limited=true;
    }
    // Common-load/rung methods must not accidentally become positional.
    if(context.method!=='dynamic'&&new Set(targets.map(t=>t.load)).size!==1)
        return fail('AMPLIFIER_PROGRESSION_MIXED_LOAD_REVIEW_REQUIRED',baseline.receiptId);
    if(context.method==='ladder'){
        const reps=Math.min(...targets.map(t=>t.reps));
        for(const t of targets){if(t.reps!==reps){t.reps=reps;delete t.repBridge;limited=true;}}
    }
    return {...reviewed,reason:limited?(exposure.adverse?'HOLD_AFTER_ADVERSE_AMPLIFIER':'HOLD_AFTER_CLOCK_INTERRUPTION'):reviewed.reason,targets,
        evidence:{...reviewed.evidence,amplifierGuard:{policyVersion:'amplifier-progression-v1',
            receiptId:receipt.receiptId,exposure,limited,...(clockInterrupted?{clockInterrupted:true}:{})}}};
}

// Runtime hold is not a permanent plan edit. Follow the exact local
// receipt chain until two consecutive tolerated held exposures exist.
// Missing feedback keeps the optional extension off, not the workout.
export function reviewAutomaticAmplifierHold({workspace,identity,unit,context,asOf,type,guard}={}){
    const hold=id=>({policyVersion:'amplifier-exposure-hold-v1',type,
        receiptId:id,reason:'ADVERSE_PREVIOUS_EXTENSION'});
    if(guard?.exposure?.adverse===true)return {status:'hold_review',hold:hold(guard.receiptId)};
    const matching=(workspace.coachingReceipts??[]).filter(r=>r.unit===unit&&
        fields.every(k=>r.identity?.[k]===identity[k])&&r.completedAt<=asOf)
        .sort((a,b)=>b.completedAt-a.completedAt);
    const latest=matching[0];
    if(!latest)return {status:'hold_review',hold:null};
    const replayFor=r=>{
        const candidates=(workspace.finishedWorkouts??[]).filter(s=>s.workoutId===r.workoutId);
        if(candidates.length!==1)return null;
        const replay=restoreWorkout(candidates[0]);
        if(replay.status!=='session_ready'||replay.state.status!=='finished')return null;
        const receipt=workoutReceipts(replay.state).receipts?.find(x=>x.receiptId===r.receiptId);
        return same(receipt,r)?replay.state:null;
    };
    const issuedFor=state=>state?.issuance.exercises.find(e=>e.identity.slotId===identity.slotId);
    // An ordinary straight visit (e.g. a block with extensions disabled)
    // cannot silently clear a recorded local suspension. Follow the exact
    // physical receipt stream back to its latest hold or explicit reentry.
    // Only the two most recent actual held exposures may earn reentry.
    const snapshotsByWorkout=new Map();
    for(const snapshot of workspace.finishedWorkouts??[]){
        const group=snapshotsByWorkout.get(snapshot.workoutId)??[];
        group.push(snapshot);snapshotsByWorkout.set(snapshot.workoutId,group);
    }
    let marker=null,marked=null;
    for(const r of matching){
        const candidates=snapshotsByWorkout.get(r.workoutId)??[];
        const markedExercises=candidates.flatMap(s=>s.issuance?.exercises??[])
            .filter(e=>e.identity?.slotId===identity.slotId&&(e.amplifierHold||e.amplifierReentry));
        const hasTechnique=candidates.some(s=>s.issuance?.exercises?.some(e=>e.identity?.slotId===identity.slotId&&e.technique)||
            s.events?.some(e=>e.type==='start_manual_amplifier'&&e.review?.slotId===identity.slotId));
        if(!markedExercises.length&&!hasTechnique)continue;
        if(candidates.length!==1||markedExercises.length>1)
            return fail('AMPLIFIER_HOLD_LINEAGE_REVIEW_REQUIRED',r.receiptId);
        const state=replayFor(r);
        if(!state)return fail('AMPLIFIER_HOLD_LINEAGE_REVIEW_REQUIRED',r.receiptId);
        // A fresh adverse extension supersedes an older hold or reentry,
        // even if no subsequent workout was issued with a hold marker.
        if(hasTechnique&&amplifierExposure(state,r).adverse)return {status:'hold_review',hold:hold(r.receiptId)};
        const e=markedExercises[0];
        if(!e)continue;
        if(!same(issuedFor(state)?.amplifierHold,e.amplifierHold)||
            !same(issuedFor(state)?.amplifierReentry,e.amplifierReentry))
            return fail('AMPLIFIER_HOLD_LINEAGE_REVIEW_REQUIRED',r.receiptId);
        if(e.amplifierReentry){
            const resolution=e.amplifierReentry;
            const adverse=matching.find(x=>x.receiptId===resolution.adverseReceiptId);
            const held=resolution.heldReceiptIds.map(id=>matching.find(x=>x.receiptId===id));
            const adverseState=adverse&&replayFor(adverse);
            if(!adverseState||!amplifierExposure(adverseState,adverse).adverse||
                held.some(x=>!x||x.completedAt<=adverse.completedAt||x.completedAt>=r.completedAt||
                    issuedFor(replayFor(x))?.amplifierHold?.receiptId!==adverse.receiptId)||
                held[0].completedAt>=held[1].completedAt)
                return fail('AMPLIFIER_HOLD_LINEAGE_REVIEW_REQUIRED',r.receiptId);
            return {status:'hold_review',hold:null};
        }
        marker=e.amplifierHold;marked=r;break;
    }
    if(!marker)return {status:'hold_review',hold:null};
    const prior=matching.find(r=>r.receiptId===marker.receiptId),origin=prior&&replayFor(prior);
    if(!origin||prior.completedAt>=marked.completedAt||!amplifierExposure(origin,prior).adverse)
        return fail('AMPLIFIER_HOLD_LINEAGE_REVIEW_REQUIRED',marker.receiptId);
    const retained={status:'hold_review',hold:hold(prior.receiptId)};
    if(amplifierExposure(origin,prior).pain)return retained;
    const recent=matching.slice(0,2);
    if(recent.length!==2||recent[0].completedAt<=recent[1].completedAt||
        recent.some(r=>r.completedAt<=prior.completedAt||asOf-r.completedAt>42*86400000))
        return retained;
    const states=recent.map(replayFor);
    if(states.some(state=>!state||issuedFor(state)?.amplifierHold?.receiptId!==prior.receiptId||
        issuedFor(state)?.technique||clockInterruptedExposure(state,identity.slotId)))return retained;
    // A fully performed held slot in an altered session is still actual
    // work, but not a comparable full exposure for re-enabling an
    // optional intensity technique. Do not leap over it to older work.
    const comparable=recent.every(r=>!r.shortened&&!r.timeLimitedSession&&!r.temporarySession&&
        r.temporaryLoad===undefined&&!r.interruptionReturn&&!r.mixedEquipment&&!r.manualEffort&&
        same(r.progressionContext,context)&&r.plannedWorkingSets===context.sets&&
        r.sets.length===context.sets&&r.sets.every(s=>s.status==='performed'&&!s.pain&&!s.interrupted&&
            !s.nonComparable&&!s.techniqueBreakdown&&!s.recordIneligible&&s.rir!==null&&s.rir>=context.rir&&
            s.reps>=context.reps[0]));
    if(!comparable)return retained;
    const events=workspace.exerciseFeedbackEvents??[];
    if(exerciseFeedbackIndex(events).status!=='feedback_index_ready')return retained;
    const index=exerciseFeedbackIndex(events.filter(e=>e.at<=asOf));
    if(recent.some(r=>{
        const f=summarizeExerciseFeedback(index,[r],asOf);
        return f.discomfort.none!==1||f.fatigue.low+f.fatigue.moderate!==1||f.preference.avoid>0;
    }))return retained;
    return {status:'hold_review',hold:null,reentry:{policyVersion:'amplifier-reentry-v1',
        adverseReceiptId:prior.receiptId,heldReceiptIds:recent.map(r=>r.receiptId).reverse()}};
}
