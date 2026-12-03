import {planWeekHistory} from './continuous-history.mjs';
import {restoreWorkout,workoutReceipts} from './session-runtime.mjs';
import {validPercentagePrescription} from './percentage-prescription.mjs';
import {reviewPercentageLoading,estimateStrengthNumerator} from './strength-loading.mjs';
import {loadHundredths} from './load-inventory.mjs';
const fields=['exerciseId','slotId','gymId','equipmentInstanceId','attachmentId'];
const key=s=>typeof s==='string'&&s.length>0&&s.length<=160;
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const same=(a,b)=>fields.every(k=>key(a?.[k])&&a[k]===b?.[k]);
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const fail=(reason,detail=null)=>({status:'percentage_recalibration_unresolved',reason,detail});
const slots=(plan,blockId,identity)=>planWeekHistory(plan).filter(w=>w.blockId===blockId).flatMap(w=>
    w.sessions.flatMap(s=>s.exercises.filter(e=>e.slotId===identity.slotId&&e.exerciseId===identity.exerciseId)
        .map(e=>({week:w,session:s,exercise:e,protocol:e.prescription?.percentageProtocol}))));
export function percentageBasisHistory(plan,blockId,identity){
    const initial=(plan.trainingMaxBases??[]).find(b=>b.blockId===blockId&&same(b.identity,identity));
    if(!initial)return [];
    return [{fromWeek:1,basis:initial},...(plan.percentageRecalibrations??[])
        .filter(r=>r.blockId===blockId&&r.slotId===identity.slotId)
        .sort((a,b)=>a.fromWeek-b.fromWeek).map(r=>({fromWeek:r.fromWeek,basis:r.basis,receiptId:r.receiptId}))];
}
export function validPercentageRecalibrations(plan){
    if(plan.percentageRecalibrations===undefined)return true;
    if(!Array.isArray(plan.percentageRecalibrations)||plan.percentageRecalibrations.length>2000)return false;
    const keys=new Set();
    for(const r of plan.percentageRecalibrations){
        if(!r||r.policyVersion!=='percentage-recalibration-v1'||!key(r.blockId)||!key(r.slotId)||
            !int(r.fromWeek,2,12)||!key(r.receiptId)||!key(r.previousRevision)||!r.basis)return false;
        const b=r.basis,base=(plan.trainingMaxBases??[]).find(x=>x.blockId===r.blockId&&x.identity.slotId===r.slotId);
        if(!base||base.sharedGroup!==undefined||!same(b.identity,base.identity)||b.planId!==plan.id||
            b.blockId!==r.blockId||b.kind!==base.kind||b.unit!==base.unit||b.approved!==true||
            b.sharedGroup!==undefined||!key(b.revision)||!int(b.approvedAt,1,Number.MAX_SAFE_INTEGER))return false;
        const k=JSON.stringify([r.blockId,r.slotId,r.fromWeek]);
        if(keys.has(k))return false;keys.add(k);
        const all=slots(plan,r.blockId,base.identity),h=percentageBasisHistory(plan,r.blockId,base.identity);
        const index=h.findIndex(x=>x.fromWeek===r.fromWeek),prior=h[index-1]?.basis;
        if(!prior||r.fromWeek>all.length||!all.every(x=>validPercentagePrescription(x.protocol))||
            r.previousRevision!==prior.revision||b.revision===prior.revision||b.approvedAt<=prior.approvedAt||
            h.filter(x=>x.basis.revision===b.revision).length!==1)return false;
        const old=loadHundredths(prior.load),next=loadHundredths(b.load);
        if(!old||!next||next*100<old*85||next*100>old*95)return false;
    }
    return true;
}
// Explicit mid-block recovery for an individually owned percentage slot.
// Acknowledges only a replayed completed hard miss/effort shortfall; never
// deletes a receipt, skips a week, or interprets pain/skips as a rep miss.
export function reviewPercentageRecalibration({workspace,plan,request}={}){
    if(!workspace||!plan||workspace.activeWorkout||!request||!key(request.blockId)||!key(request.revision)||
        !fields.every(k=>key(request.identity?.[k]))||!int(request.fromWeek,2,12)||
        !int(request.asOf,1,Number.MAX_SAFE_INTEGER)||!validPercentageRecalibrations(plan))
        return fail('INVALID_PERCENTAGE_RECALIBRATION');
    const id=request.identity,history=percentageBasisHistory(plan,request.blockId,id),base=history.at(-1)?.basis;
    if(!base||base.sharedGroup!==undefined||history.some(x=>x.basis.revision===request.revision)||
        history.at(-1).fromWeek>=request.fromWeek||request.asOf<=base.approvedAt)
        return fail('INDIVIDUAL_REGISTERED_BASIS_REQUIRED');
    const all=slots(plan,request.blockId,id),prior=all[request.fromWeek-2],target=all[request.fromWeek-1];
    if(!prior||!target||all.some((x,i)=>!validPercentagePrescription(x.protocol)||x.protocol.week!==i+1||
        x.protocol.blockId!==request.blockId||x.exercise.sets!==x.protocol.rows.length)||
        all.slice(0,request.fromWeek-1).some(x=>x.week.status!=='completed')||
        all.slice(request.fromWeek-1).some(x=>x.week.status!=='planned'))
        return fail('COMPLETED_PREDECESSOR_AND_UNISSUED_REMAINDER_REQUIRED');
    const entry=plan.calendar?.entries.find(e=>e.weekId===prior.week.id&&e.dayId===prior.session.dayId);
    const snapshots=workspace.finishedWorkouts??[];
    if(!Array.isArray(snapshots)||snapshots.length>20000||new Set(snapshots.map(w=>w.workoutId)).size!==snapshots.length)
        return fail('INVALID_RECALIBRATION_HISTORY');
    const snap=snapshots.find(w=>w.workoutId===entry?.workoutId),r=restoreWorkout(snap);
    if(entry?.status!=='completed'||r.status!=='session_ready'||r.state.status!=='finished'||
        r.state.finishedAt!==snap.finishedAt||!int(snap.finishedAt,base.approvedAt,request.asOf)||
        request.asOf-snap.finishedAt>42*86400000||r.state.issuance.planId!==plan.id||
        r.state.issuance.weekId!==prior.week.id||r.state.issuance.dayId!==prior.session.dayId||
        r.state.issuance.shortSession||r.state.issuance.temporarySession)
        return fail('EXACT_FAILED_WORKOUT_REPLAY_REQUIRED');
    const issued=r.state.issuance.exercises.find(e=>same(e.identity,id));
    if(!issued||!eq(issued.percentageBasis,base)||!eq(issued.percentageProtocol,prior.protocol)||
        !eq(issued.percentageInventory,request.inventory))return fail('RECALIBRATION_BASIS_OR_INVENTORY_CHANGED');
    const receiptId=JSON.stringify([snap.workoutId,id.slotId]);
    const replayed=workoutReceipts(r.state).receipts?.find(x=>x.receiptId===receiptId);
    const matches=(workspace.coachingReceipts??[]).filter(x=>x.receiptId===receiptId);
    if(!replayed||matches.length!==1||!eq(matches[0],replayed))return fail('EXACT_FAILED_RECEIPT_REQUIRED');
    const work=r.state.rows.filter(z=>z.kind==='working'&&same(z.identity,id)).sort((a,b)=>a.position-b.position);
    if(work.length!==prior.protocol.rows.length||work.some((z,i)=>z.position!==i+1||z.status!=='performed'||
        z.target.owner!=='prescription'||z.actual.load!==z.issuedTarget.load||z.actual.unit!==base.unit||
        !int(z.actual.reps,1,100)||!int(z.actual.rir,0,10)||z.actual.pain||z.actual.interrupted||
        z.actual.nonComparable||z.actual.techniqueBreakdown))return fail('CLEAN_COMPLETED_REASSESSMENT_REQUIRED');
    const hard=work.filter(z=>z.actual.reps<z.issuedTarget.reps&&z.actual.rir<=1||
        z.actual.rir+2<=z.issuedTarget.rir);
    if(!hard.length)return fail('ACTUAL_EFFORT_SHORTFALL_REQUIRED');
    const old=loadHundredths(base.load),next=loadHundredths(request.load);
    if(!next||next*100<old*85||next*100>old*95)return fail('BOUNDED_RECALIBRATION_LOAD_REQUIRED');
    const basis={...structuredClone(base),revision:request.revision,approvedAt:request.asOf,load:next/100};
    const forecasts=[];
    for(const x of all.slice(request.fromWeek-1)){
        const previous=reviewPercentageLoading({basis:base,inventory:request.inventory,rows:x.protocol.rows});
        const candidate=reviewPercentageLoading({basis,inventory:request.inventory,rows:x.protocol.rows});
        if(previous.status!=='progression_review'||candidate.status!=='progression_review'||
            candidate.targets.some((t,i)=>t.load>previous.targets[i].load))
            return fail('RECALIBRATION_STOCK_UNAVAILABLE');
        forecasts.push({week:x.protocol.week,originalLoads:previous.targets.map(t=>t.load),targets:candidate.targets});
    }
    const first=forecasts[0];
    if(!first.targets.some((t,i)=>t.load<first.originalLoads[i]))return fail('RECALIBRATION_STOCK_STEP_REQUIRED');
    // A lower basis is not sufficient if the next wave's heavier demands
    // still exceed the failed session's observed capacity.
    if(first.targets.some((t,i)=>{
        const z=work[i],n=z&&estimateStrengthNumerator(z.actual);
        return !z||(n===null?t.load>z.actual.load||t.reps>z.actual.reps:
            loadHundredths(t.load)*(30+t.reps+t.rir)>n);
    }))return fail('RECALIBRATION_NEXT_EXPOSURE_CAPACITY_REQUIRED');
    const record={policyVersion:'percentage-recalibration-v1',blockId:request.blockId,slotId:id.slotId,
        fromWeek:request.fromWeek,previousRevision:base.revision,receiptId,basis};
    return {status:'percentage_recalibration_review',record,previousLoad:base.load,
        evidence:{workoutId:snap.workoutId,hardPositions:hard.map(z=>z.position),forecasts},mayAutoApply:false};
}
