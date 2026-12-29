import {reviewSharedBasisRecovery} from './shared-basis-recovery.mjs';
import {planWeekHistory,dayStillToTrain} from './continuous-history.mjs';
import {validPercentagePrescription} from './percentage-prescription.mjs';
import {heldMax,unreadBlock} from './held-max.mjs';
import {restoreWorkout,workoutReceipts} from './session-runtime.mjs';
import {reviewPercentageLoading,estimateStrengthNumerator} from './strength-loading.mjs';
import {loadHundredths} from './load-inventory.mjs';
const types=['tx_volume','tx_recovery','tx_intensity'];
const fields=['exerciseId','slotId','gymId','equipmentInstanceId','attachmentId'];
const key=s=>typeof s==='string'&&s.length>0&&s.length<=160;
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const same=(a,b)=>fields.every(k=>key(a?.[k])&&a[k]===b?.[k]);
const fail=(reason,detail=null)=>({status:'training_max_unresolved',reason,detail});
export function texasSlots(plan,blockId,exerciseId){
    return planWeekHistory(plan).filter(w=>w.blockId===blockId).flatMap(w=>w.sessions.flatMap(s=>s.exercises
        .filter(e=>e.exerciseId===exerciseId&&e.prescription?.percentageProtocol?.scheme==='texas')
        .map(e=>({week:w,session:s,exercise:e,protocol:e.prescription.percentageProtocol}))));
}
function trio(plan,blockId,identities){
    if(!Array.isArray(identities)||identities.length!==3||
        identities.some(i=>!fields.every(k=>key(i?.[k]))||fields.filter(k=>k!=='slotId').some(k=>i[k]!==identities[0][k]))||
        new Set(identities.map(i=>i.slotId)).size!==3)return null;
    const all=texasSlots(plan,blockId,identities[0].exerciseId);
    if(all.length!==3||new Set(all.map(x=>x.session.dayId)).size!==3||
        new Set(all.map(x=>x.week.id)).size!==1)return null;
    return all.every((x,i)=>validPercentagePrescription(x.protocol)&&x.protocol.dayType===types[i]&&
        x.protocol.weeks===1&&x.protocol.week===1&&x.protocol.blockId===blockId&&
        x.exercise.sets===x.protocol.rows.length&&identities[i].slotId===x.exercise.slotId)?all:null;
}
// Full Texas trios are atomic. Preserve old isolated components, but a
// complete trio may not have inconsistent or partially bound references.
export function validTexasGroups(plan){
    const all=plan.trainingMaxBases??[];
    for(const b of all){
        const slots=texasSlots(plan,b.blockId,b.identity.exerciseId);
        if(slots.length<3&&b.sharedGroup!=='texas-v1')continue;
        if(slots.length!==3||b.sharedGroup!=='texas-v1')return false;
        const group=slots.map(x=>all.find(a=>a.blockId===b.blockId&&a.identity.slotId===x.exercise.slotId));
        if(group.some(a=>!a||a.sharedGroup!=='texas-v1'||a.load!==b.load||a.unit!==b.unit||
            a.revision!==b.revision||a.approvedAt!==b.approvedAt)||!trio(plan,b.blockId,group.map(a=>a.identity)))return false;
    }
    return true;
}
export function reviewTexasGroup(input){
    const review=reviewEarnedGroup(input),{workspace,plan,request}=input;
    if(request.action!=='advance'||!unreadBlock(review))return review;
    const held=heldMax({workspace,plan,request,predecessor:request.predecessorBlockId,identities:request.groupIdentities,inventory:request.inventory});
    if(!held)return review;
    return {status:'training_max_review',policyVersion:'texas-shared-basis-v1',bases:request.groupIdentities.map(identity=>({approved:true,planId:plan.id,blockId:request.blockId,kind:'working_weight',
        identity:structuredClone(identity),revision:request.revision,approvedAt:request.asOf,load:held.load/100,unit:request.unit,sharedGroup:'texas-v1'})),
        evidence:{...held.evidence,refused:review.reason},mayAutoApply:false};
}
function reviewEarnedGroup({workspace,plan,request}){
    const ids=request.groupIdentities,target=trio(plan,request.blockId,ids);
    if(!target||target.some(x=>!dayStillToTrain(plan,x.week,x.session.dayId))||
        (plan.trainingMaxBases??[]).some(b=>b.blockId===request.blockId&&ids.some(i=>i.slotId===b.identity.slotId)))
        return fail('UNISSUED_TEXAS_TRIO_REQUIRED');
    const previousWeeks=planWeekHistory(plan).filter(w=>w.absoluteWeek<target[0].week.absoluteWeek);
    const prior=[...new Set(previousWeeks.map(w=>w.blockId))].reverse().find(id=>texasSlots(plan,id,ids[0].exerciseId).length);
    const recovering=request.action==='recover';
    let load,evidence;
    if(request.action==='initialize'){
        if(prior&&(plan.trainingMaxBases??[]).some(b=>b.blockId===prior&&ids.some(i=>i.slotId===b.identity.slotId)))return fail('TEXAS_PREDECESSOR_REVIEW_REQUIRED');
        load=loadHundredths(request.load);
        if(!load)return fail('EXPLICIT_TEXAS_WORKING_WEIGHT_REQUIRED');
        evidence={reason:'ATHLETE_SELECTED_INITIAL_SHARED_BASIS'};
    }else{
        const old=trio(plan,prior,ids);
        if(!prior||request.predecessorBlockId!==prior||previousWeeks.at(-1)?.blockId!==prior||
            !old||old.some(x=>x.week.status!=='completed')||request.resetLoad!==undefined)
            return fail('COMPLETED_IMMEDIATE_TEXAS_TRIO_REQUIRED');
        const snapshots=workspace.finishedWorkouts??[];
        if(!Array.isArray(snapshots)||snapshots.length>20000||new Set(snapshots.map(w=>w.workoutId)).size!==snapshots.length)
            return fail('INVALID_TEXAS_HISTORY');
        const completed=[];let priorBasis=null,last=0;
        for(const [i,x] of old.entries()){
            const entry=plan.calendar?.entries.find(e=>e.weekId===x.week.id&&e.dayId===x.session.dayId);
            const snap=snapshots.find(w=>w.workoutId===entry?.workoutId),r=restoreWorkout(snap);
            if(entry?.status!=='completed'||r.status!=='session_ready'||r.state.status!=='finished'||
                r.state.finishedAt!==snap.finishedAt||!int(snap.finishedAt,last+1,request.asOf)||
                request.asOf-snap.finishedAt>42*86400000||r.state.issuance.planId!==plan.id||
                r.state.issuance.weekId!==x.week.id||r.state.issuance.dayId!==x.session.dayId||
                r.state.issuance.shortSession||r.state.issuance.temporarySession)return fail('TEXAS_EXACT_REPLAY_REQUIRED',types[i]);
            last=snap.finishedAt;
            const issued=r.state.issuance.exercises.find(e=>same(e.identity,ids[i]));
            const basis=(plan.trainingMaxBases??[]).find(b=>b.blockId===prior&&same(b.identity,ids[i]));
            if(!issued||!basis||basis.sharedGroup!=='texas-v1'||!eq(issued.percentageBasis,basis)||
                !eq(issued.percentageProtocol,x.protocol)||!eq(issued.percentageInventory,request.inventory)||
                basis.unit!==request.unit||request.revision===basis.revision||
                (priorBasis&&(basis.load!==priorBasis.load||basis.revision!==priorBasis.revision)))
                return fail('TEXAS_SHARED_BASIS_OR_INVENTORY_CHANGED',types[i]);
            priorBasis=basis;
            const original=reviewPercentageLoading({basis,inventory:request.inventory,rows:x.protocol.rows});
            const work=r.state.rows.filter(z=>z.kind==='working'&&same(z.identity,ids[i])).sort((a,b)=>a.position-b.position);
            if(original.status!=='progression_review'||work.length!==original.targets.length||work.some((z,j)=>{
                const t=original.targets[j],a=z.actual;
                return z.position!==j+1||z.status!=='performed'||z.target.owner!=='prescription'||
                    !['load','reps','rir','unit','permille','amrap'].every(k=>z.issuedTarget[k]===t[k])||
                    a.load!==t.load||a.unit!==t.unit||!int(a.reps,recovering?1:t.reps,100)||!int(a.rir,0,10)||
                    a.pain||a.interrupted||a.nonComparable||a.techniqueBreakdown;
            }))return fail('TEXAS_COMPLETE_COMPARABLE_WORK_REQUIRED',types[i]);
            if(recovering){
                    const receiptId=JSON.stringify([snap.workoutId,ids[i].slotId]);
                    const receipt=workoutReceipts(r.state).receipts?.find(a=>a.receiptId===receiptId);
                    const stored=(workspace.coachingReceipts??[]).filter(a=>a.receiptId===receiptId);
                    if(!receipt||stored.length!==1||!eq(receipt,stored[0]))return fail('SHARED_RECOVERY_EXACT_RECEIPT_REQUIRED');
                }
            completed.push({type:types[i],workoutId:snap.workoutId,work,protocol:x.protocol,basis});
        }
        if(recovering){
            const reviewed=reviewSharedBasisRecovery({completed,targetProtocols:target.map(x=>x.protocol),
                inventory:request.inventory,load:request.load});
            if(reviewed.status!=='shared_recovery_review')return fail('SHARED_RECOVERY_UNRESOLVED',reviewed);
            load=loadHundredths(reviewed.nextLoad);
            evidence={...reviewed,predecessorBlockId:prior,workoutIds:completed.map(c=>c.workoutId)};
        }else{
        const base=loadHundredths(priorBasis.load),step=loadHundredths(request.increment);
        if(!step||step>(request.unit==='lb'?1000:500)||step*1000>base*15)return fail('TEXAS_BOUNDED_INCREMENT_REQUIRED');
        let increased=false,supported=true;
        for(const c of completed){
            const next=reviewPercentageLoading({basis:{...c.basis,load:(base+step)/100},inventory:request.inventory,rows:c.protocol.rows});
            if(next.status!=='progression_review'){supported=false;continue;}
            for(const [i,t] of next.targets.entries()){
                const r=c.work[i],n=estimateStrengthNumerator(r.actual);
                if(r.actual.rir<r.issuedTarget.rir)supported=false;
                if(t.load>r.issuedTarget.load){
                    increased=true;
                    if(n===null||loadHundredths(t.load)*(30+t.reps+t.rir)>n)supported=false;
                }
            }
        }
        load=supported&&increased?base+step:base;
        evidence={reason:load>base?'TEXAS_EARNED_SHARED_INCREMENT':'TEXAS_HOLD_EFFORT_CAPACITY_OR_STOCK',
            predecessorBlockId:prior,previousLoad:base/100,workouts:completed.map(c=>({dayType:c.type,workoutId:c.workoutId,
                completedSets:c.work.length,minimumReserve:Math.min(...c.work.map(r=>r.actual.rir))}))};
    }
    }
    const bases=ids.map(identity=>({approved:true,planId:plan.id,blockId:request.blockId,kind:'working_weight',
        identity:structuredClone(identity),revision:request.revision,approvedAt:request.asOf,load:load/100,unit:request.unit,sharedGroup:'texas-v1'}));
    return {status:'training_max_review',policyVersion:'texas-shared-basis-v1',bases,evidence,mayAutoApply:false};
}
