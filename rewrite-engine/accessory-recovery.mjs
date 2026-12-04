import {planWeekHistory} from './continuous-history.mjs';
import {restoreWorkout,workoutReceipts} from './session-runtime.mjs';
import {reviewBoundaryLoads} from './boundary-load.mjs';
import {nonComparable} from './load-transition.mjs';
import {validPercentagePrescription} from './percentage-prescription.mjs';

const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const fail=(reason,detail=null)=>({status:'accessory_recovery_unresolved',reason,detail});
const same=(a,b)=>['exerciseId','slotId','gymId','equipmentInstanceId','attachmentId'].every(k=>a?.[k]===b?.[k]);
const validTime=(t,asOf)=>Number.isSafeInteger(t)&&t>0&&t<=asOf&&asOf-t<=42*86400000;

export function validAccessoryRecoveryWeek(week){
    const ids=week.accessoryRecoverySlotIds;
    if(ids===undefined)return true;
    const rows=week.sessions.flatMap(s=>s.exercises);
    const main=rows.filter(e=>e.prescription.percentageProtocol);
    return Array.isArray(ids)&&ids.length>0&&new Set(ids).size===ids.length&&
        week.phase==='strength_accumulation'&&week.weekInBlock===4&&main.length>0&&
        main.every(e=>{const p=e.prescription.percentageProtocol;return validPercentagePrescription(p)&&
            p.scheme==='531'&&p.deload===true&&p.blockId===week.blockId&&p.week===4;})&&
        ids.every(id=>rows.filter(e=>e.slotId===id).length===1)&&
        rows.filter(e=>ids.includes(e.slotId)).every(e=>{
            const p=e.prescription;
            return !p.percentageProtocol&&!p.legacyPercentageReference&&!p.advancedTechnique&&!p.legacyEffortProfile&&
                !p.strengthScheme&&!p.straightCurve&&!p.manualRirRange&&p.owner!=='manual'&&
                !Object.values(p.ownership??{}).includes('user')&&!week.protectedSlotIds.includes(e.slotId)&&
                ['double','dynamic','linear'].includes(p.progressionMethod)&&p.loadingMode==='external_load'&&
                Number.isInteger(p.rir)&&p.rir>=4&&p.rir<=10;
        });
}

// No inferred recovery evidence. Verify the actual scheduled workout,
// replay its events and reconstruct the exact receipt from that replay.
function exactReceipt(workspace,plan,week,session,identity,receipt,asOf,recovery){
    if(!receipt||!validTime(receipt.completedAt,asOf)||receipt.planId!==plan.id||
        receipt.weekId!==week.id||receipt.dayId!==session.dayId||receipt.shortened||receipt.timeLimitedSession||
        receipt.temporaryLoad||receipt.temporarySession||receipt.interruptionReturn)return false;
    const entry=plan.calendar.entries.find(e=>e.weekId===week.id&&e.dayId===session.dayId);
    const matches=(workspace.finishedWorkouts??[]).filter(w=>w.workoutId===receipt.workoutId);
    if(entry?.status!=='completed'||entry.workoutId!==receipt.workoutId||matches.length!==1)return false;
    const snapshot=matches[0],replay=restoreWorkout(snapshot);
    if(replay.status!=='session_ready'||!eq(replay.state,snapshot)||snapshot.status!=='finished'||
        snapshot.issuance.planId!==plan.id||snapshot.issuance.weekId!==week.id||
        snapshot.issuance.dayId!==session.dayId||snapshot.finishedAt!==receipt.completedAt)return false;
    const rebuilt=workoutReceipts(replay.state).receipts?.find(r=>same(r.identity,identity));
    const prescription=session.exercises.find(e=>e.slotId===identity.slotId&&e.exerciseId===identity.exerciseId);
    const c=receipt.progressionContext;
    if(!eq(rebuilt,receipt)||!prescription||c?.phase!==(recovery?'recovery':week.phase)||
        c.sets!==prescription.sets||c.method!==prescription.prescription.progressionMethod||
        !eq(c.reps,prescription.prescription.reps)||c.rir!==prescription.prescription.rir)return false;
    const rows=snapshot.rows.filter(r=>r.kind==='working'&&same(r.identity,identity));
    return rows.length===prescription.sets&&rows.every(r=>r.status==='performed'&&
        r.actual.load===r.issuedTarget.load&&r.actual.reps>=r.issuedTarget.reps&&
        Number.isInteger(r.actual.rir)&&r.actual.rir>=r.issuedTarget.rir&&!nonComparable(r.actual)&&
        r.target.owner==='prescription');
}

// null: ordinary path unchanged. Mixed 5/3/1 weeks keep their strength
// phase for main lifts, but designated accessories use recovery context.
export function reviewAccessoryRecoveryBoundary({workspace,plan,week,session,exercise,identity,context,inventory,asOf,restoration}){
    const weeks=planWeekHistory(plan),i=weeks.findIndex(w=>w.id===week.id),prior=weeks[i-1],productive=weeks[i-2];
    const slot=exercise.slotId,entering=week.accessoryRecoverySlotIds?.includes(slot)===true,
        returning=prior?.accessoryRecoverySlotIds?.includes(slot)===true;
    if(!entering&&!returning)return null;
    if(!validAccessoryRecoveryWeek(week)||!prior||!validAccessoryRecoveryWeek(prior)||
        (entering?(prior.blockId!==week.blockId||prior.weekInBlock!==3||context.phase!=='recovery'):
            (!productive||productive.blockId!==prior.blockId||productive.weekInBlock!==3||week.weekInBlock!==1||
                week.blockId===prior.blockId||context.phase==='recovery')))
        return fail('EXACT_ACCESSORY_RECOVERY_BOUNDARY_REQUIRED',slot);
    const matching=(workspace.coachingReceipts??[]).filter(r=>same(r.identity,identity)&&r.unit===inventory.unit)
        .sort((a,b)=>b.completedAt-a.completedAt);
    const sourceWeek=entering?prior:productive,sourceSession=sourceWeek.sessions.find(s=>s.dayId===session.dayId);
    const source=matching[entering?0:1];
    if(!sourceSession||!exactReceipt(workspace,plan,sourceWeek,sourceSession,identity,source,asOf,false))
        return fail('VERIFIED_PRODUCTIVE_ACCESSORY_EXPOSURE_REQUIRED',slot);
    if(entering&&context.rir<=source.progressionContext.rir)return fail('ACCESSORY_RECOVERY_EFFORT_NOT_REDUCED',slot);
    if(returning){
        const previousSession=prior.sessions.find(s=>s.dayId===session.dayId),recovery=matching[0];
        if(!previousSession||!exactReceipt(workspace,plan,prior,previousSession,identity,recovery,asOf,true))
            return fail('ACCESSORY_RECOVERY_REASSESSMENT_REQUIRED',slot);
        if(restoration?.approved!==true||restoration.recoveryReceiptId!==recovery.receiptId||
            restoration.productiveReceiptId!==source.receiptId)
            return fail('ACCESSORY_RESTORATION_APPROVAL_REQUIRED',{slotId:slot,
                recoveryReceiptId:recovery.receiptId,productiveReceiptId:source.receiptId});
    }
    const reviewed=reviewBoundaryLoads({identity,context,inventory,history:matching,asOf,restoration,
        loadingMode:exercise.prescription.loadingMode,role:exercise.prescription.role});
    return reviewed.status==='progression_review'?reviewed:fail('ACCESSORY_RECOVERY_LOAD_UNRESOLVED',reviewed);
}
