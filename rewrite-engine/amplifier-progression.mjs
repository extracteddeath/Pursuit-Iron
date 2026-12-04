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
    if(!snapshot.issuance?.exercises?.some(e=>e.identity?.slotId===identity.slotId&&e.technique))
        return reviewed;
    const replay=restoreWorkout(snapshot);
    if(replay.status!=='session_ready'||replay.state.status!=='finished')
        return fail('AMPLIFIER_PROGRESSION_REPLAY_REQUIRED',baseline.receiptId);
    const result=workoutReceipts(replay.state),receipt=result.receipts?.find(r=>r.receiptId===baseline.receiptId);
    if(!same(receipt,baseline))return fail('AMPLIFIER_PROGRESSION_RECEIPT_MISMATCH',baseline.receiptId);
    const exposure=amplifierExposure(replay.state,receipt);
    if(!exposure.adverse)return reviewed;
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
    return {...reviewed,reason:limited?'HOLD_AFTER_ADVERSE_AMPLIFIER':reviewed.reason,targets,
        evidence:{...reviewed.evidence,amplifierGuard:{policyVersion:'amplifier-progression-v1',
            receiptId:receipt.receiptId,exposure,limited}}};
}
