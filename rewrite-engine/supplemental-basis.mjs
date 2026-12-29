import {reviewRecoveredSharedPair,percentageBasisHistory} from './percentage-recalibration.mjs';
import {reviewSharedBasisRecovery} from './shared-basis-recovery.mjs';
import {planWeekHistory,dayStillToTrain} from './continuous-history.mjs';
import {validPercentagePrescription} from './percentage-prescription.mjs';
import {heldMax,unreadBlock} from './held-max.mjs';
import {restoreWorkout,workoutReceipts} from './session-runtime.mjs';
import {reviewPercentageLoading,estimateStrengthNumerator} from './strength-loading.mjs';
import {loadHundredths} from './load-inventory.mjs';
const fields=['exerciseId','slotId','gymId','equipmentInstanceId','attachmentId'];
const key=s=>typeof s==='string'&&s.length>0&&s.length<=160;
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const same=(a,b)=>fields.every(k=>key(a?.[k])&&a[k]===b?.[k]);
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const fail=(reason,detail=null)=>({status:'training_max_unresolved',reason,detail});
export function supplementalSlots(plan,blockId,exerciseId){
    return planWeekHistory(plan).filter(w=>w.blockId===blockId).flatMap(w=>w.sessions.flatMap(s=>s.exercises
        .filter(e=>e.exerciseId===exerciseId&&e.prescription?.percentageProtocol?.scheme==='531beg')
        .map(e=>({week:w,session:s,exercise:e,protocol:e.prescription.percentageProtocol}))));
}
export function requiresSupplementalBasis(plan,blockId,exerciseId){
    const slots=supplementalSlots(plan,blockId,exerciseId);
    return slots.some(x=>x.protocol.tier==='t1')&&slots.some(x=>x.protocol.tier==='t2');
}
function pair(plan,blockId,ids){
    if(!Array.isArray(ids)||ids.length!==2||ids.some(i=>!fields.every(k=>key(i?.[k]))||
        fields.filter(k=>k!=='slotId').some(k=>i[k]!==ids[0][k]))||ids[0].slotId===ids[1].slotId)return null;
    const slots=supplementalSlots(plan,blockId,ids[0].exerciseId);
    if(slots.length!==8)return null;
    const groups=[0,1].map(i=>slots.filter(x=>x.exercise.slotId===ids[i].slotId));
    if(groups.some((g,i)=>g.length!==4||g.some((x,j)=>!validPercentagePrescription(x.protocol)||
        x.protocol.tier!==(i===0?'t1':'t2')||x.protocol.blockId!==blockId||x.protocol.week!==j+1||
        x.week.weekInBlock!==j+1||x.exercise.sets!==x.protocol.rows.length)))return null;
    return groups;
}
export function validSupplementalGroups(plan){
    const bases=plan.trainingMaxBases??[];
    for(const b of bases){
        const required=requiresSupplementalBasis(plan,b.blockId,b.identity.exerciseId);
        if(!required&&b.sharedGroup!=='531beg-fsl-v1')continue;
        const slots=supplementalSlots(plan,b.blockId,b.identity.exerciseId);
        const ids=['t1','t2'].map(t=>slots.find(x=>x.protocol.tier===t)?.exercise.slotId);
        const group=ids.map(id=>bases.find(a=>a.blockId===b.blockId&&a.identity.slotId===id));
        if(!required||group.some(a=>!a||a.sharedGroup!=='531beg-fsl-v1'||a.load!==b.load||
            a.unit!==b.unit||a.revision!==b.revision||a.approvedAt!==b.approvedAt||a.renewalCapacityPercent!==b.renewalCapacityPercent||!eq(a.discovery??null,b.discovery??null))||
            !pair(plan,b.blockId,group.map(a=>a.identity)))return false;
    }
    return true;
}
export function reviewSupplementalGroup(input){
    const review=reviewEarnedGroup(input),{workspace,plan,request}=input;
    if(request.action!=='advance'||!unreadBlock(review))return review;
    const held=heldMax({workspace,plan,request,predecessor:request.predecessorBlockId,identities:request.groupIdentities,inventory:request.inventory});
    if(!held)return review;
    return {status:'training_max_review',policyVersion:'supplemental-basis-v1',bases:request.groupIdentities.map(identity=>({approved:true,planId:plan.id,blockId:request.blockId,kind:'training_max',
        identity:structuredClone(identity),revision:request.revision,approvedAt:request.asOf,load:held.load/100,unit:request.unit,sharedGroup:'531beg-fsl-v1'})),
        evidence:{...held.evidence,refused:review.reason},mayAutoApply:false};
}
function reviewEarnedGroup({workspace,plan,request}){
    if(request.trainingMaxPercent!==undefined&&(request.action!=='advance'||![85,90].includes(request.trainingMaxPercent)))return fail('RENEWAL_CAPACITY_PERCENT_SCOPE_REQUIRED');
    const ids=request.groupIdentities,target=pair(plan,request.blockId,ids);
    if(!target||target.flat().some(x=>!dayStillToTrain(plan,x.week,x.session.dayId))||
        (plan.trainingMaxBases??[]).some(b=>b.blockId===request.blockId&&ids.some(i=>i.slotId===b.identity.slotId)))
        return fail('UNISSUED_SUPPLEMENTAL_PAIR_REQUIRED');
    const previous=planWeekHistory(plan).filter(w=>w.absoluteWeek<target[0][0].week.absoluteWeek);
    const predecessor=[...new Set(previous.map(w=>w.blockId))].reverse()
        .find(id=>supplementalSlots(plan,id,ids[0].exerciseId).length);
    const recovering=request.action==='recover';
    let load,evidence;
    if(request.action==='initialize'){
        if(predecessor&&(plan.trainingMaxBases??[]).some(b=>b.blockId===predecessor&&ids.some(i=>i.slotId===b.identity.slotId)))return fail('SUPPLEMENTAL_PREDECESSOR_REVIEW_REQUIRED');
        load=loadHundredths(request.load);
        if(!load)return fail('EXPLICIT_SHARED_TRAINING_MAX_REQUIRED');
        evidence={reason:'ATHLETE_SELECTED_SHARED_TRAINING_MAX'};
    }else{
        const old=pair(plan,predecessor,ids);
        if(!predecessor||request.predecessorBlockId!==predecessor||previous.at(-1)?.blockId!==predecessor||
            !old||old.flat().some(x=>x.week.status!=='completed')||request.resetLoad!==undefined)
            return fail('COMPLETED_LINKED_BLOCK_REQUIRED');
        if(ids.some(id=>percentageBasisHistory(plan,predecessor,id).length>1)){
            if(!recovering)return fail('SHARED_RECALIBRATED_BLOCK_RECOVERY_REQUIRED');
            return reviewRecoveredSharedPair({workspace,plan,request,old,target,predecessor});
        }
        const snapshots=workspace.finishedWorkouts??[];
        if(!Array.isArray(snapshots)||snapshots.length>20000||new Set(snapshots.map(w=>w.workoutId)).size!==snapshots.length)
            return fail('INVALID_SUPPLEMENTAL_HISTORY');
        const byId=new Map(snapshots.map(w=>[w.workoutId,w])),cache=new Map(),completed=[];
        let base=null;
        for(const [tier,group] of old.entries()){
            let last=0;
            for(const x of group){
                const entry=plan.calendar?.entries.find(e=>e.weekId===x.week.id&&e.dayId===x.session.dayId);
                const snap=byId.get(entry?.workoutId);
                const r=cache.get(snap?.workoutId)??restoreWorkout(snap);
                if(entry?.status!=='completed'||r.status!=='session_ready'||r.state.status!=='finished'||
                    r.state.finishedAt!==snap.finishedAt||!int(snap.finishedAt,last+1,request.asOf)||
                    request.asOf-snap.finishedAt>42*86400000||r.state.issuance.planId!==plan.id||
                    r.state.issuance.weekId!==x.week.id||r.state.issuance.dayId!==x.session.dayId||
                    r.state.issuance.shortSession||r.state.issuance.temporarySession)return fail('SUPPLEMENTAL_EXACT_REPLAY_REQUIRED',x.week.id);
                cache.set(snap.workoutId,r);last=snap.finishedAt;
                const issued=r.state.issuance.exercises.find(e=>same(e.identity,ids[tier]));
                const basis=(plan.trainingMaxBases??[]).find(b=>b.blockId===predecessor&&same(b.identity,ids[tier]));
                if(!issued||!basis||basis.sharedGroup!=='531beg-fsl-v1'||!eq(issued.percentageBasis,basis)||
                    !eq(issued.percentageProtocol,x.protocol)||!eq(issued.percentageInventory,request.inventory)||
                    basis.unit!==request.unit||basis.revision===request.revision||
                    (base!==null&&base!==loadHundredths(basis.load)))return fail('SUPPLEMENTAL_BASIS_OR_INVENTORY_CHANGED');
                base=loadHundredths(basis.load);
                const original=reviewPercentageLoading({basis,inventory:request.inventory,rows:x.protocol.rows});
                const work=r.state.rows.filter(z=>z.kind==='working'&&same(z.identity,ids[tier])).sort((a,b)=>a.position-b.position);
                if(original.status!=='progression_review'||work.length!==original.targets.length||work.some((z,j)=>{
                    const t=original.targets[j],a=z.actual;
                    return z.position!==j+1||z.status!=='performed'||z.target.owner!=='prescription'||
                        !['load','reps','rir','unit','permille','amrap'].every(k=>z.issuedTarget[k]===t[k])||
                        a.load!==t.load||a.unit!==t.unit||!int(a.reps,recovering?1:t.reps,100)||!int(a.rir,0,10)||
                        a.pain||a.interrupted||a.nonComparable||a.techniqueBreakdown;
                }))return fail('SUPPLEMENTAL_COMPLETE_COMPARABLE_WORK_REQUIRED',x.week.id);
                if(recovering){
                    const receiptId=JSON.stringify([snap.workoutId,ids[tier].slotId]);
                    const receipt=workoutReceipts(r.state).receipts?.find(a=>a.receiptId===receiptId);
                    const stored=(workspace.coachingReceipts??[]).filter(a=>a.receiptId===receiptId);
                    if(!receipt||stored.length!==1||!eq(receipt,stored[0]))return fail('SHARED_RECOVERY_EXACT_RECEIPT_REQUIRED');
                }
                completed.push({tier,workoutId:snap.workoutId,work,protocol:x.protocol,basis});
            }
        }
        if(recovering){
            const reviewed=reviewSharedBasisRecovery({completed,targetProtocols:target.flat().map(x=>x.protocol),
                inventory:request.inventory,load:request.load});
            if(reviewed.status!=='shared_recovery_review')return fail('SHARED_RECOVERY_UNRESOLVED',reviewed);
            load=loadHundredths(reviewed.nextLoad);
            evidence={...reviewed,predecessorBlockId:predecessor,workoutIds:completed.map(c=>c.workoutId)};
        }else{
        const step=loadHundredths(request.increment);
        if(!step||step>(request.unit==='lb'?1000:500)||step*100>base*5)return fail('SUPPLEMENTAL_BOUNDED_INCREMENT_REQUIRED');
        const productive=completed.filter(c=>!c.protocol.deload);
        const estimates=productive.filter(c=>c.tier===0).map(c=>estimateStrengthNumerator(c.work.at(-1).actual));
        if(estimates.some(n=>n===null))return fail('SUPPLEMENTAL_RELIABLE_MAIN_EFFORT_REQUIRED');
        const cap=Math.floor(Math.min([...estimates].sort((a,b)=>a-b)[1],estimates.at(-1))*(request.trainingMaxPercent??90)/3000);
        let supported=base+step<=cap,increased=false;
        for(const c of completed){
            if(c.work.some(r=>r.actual.rir<r.issuedTarget.rir))supported=false;
            if(c.protocol.deload)continue;
            const candidate=reviewPercentageLoading({basis:{...c.basis,load:(base+step)/100},inventory:request.inventory,rows:c.protocol.rows});
            if(candidate.status!=='progression_review'){supported=false;continue;}
            for(const [i,t] of candidate.targets.entries()){
                const r=c.work[i],n=estimateStrengthNumerator(r.actual);
                if(t.load>r.issuedTarget.load){increased=true;if(n===null||loadHundredths(t.load)*(30+t.reps+t.rir)>n)supported=false;}
            }
        }
        load=supported&&increased?base+step:base;
        evidence={reason:load>base?'SUPPLEMENTAL_EARNED_SHARED_INCREMENT':'SUPPLEMENTAL_HOLD_EFFORT_CAPACITY_OR_STOCK',
            predecessorBlockId:predecessor,previousLoad:base/100,supportedTrainingMax:cap/100,
            ...(request.trainingMaxPercent!==undefined?{renewalCapacityPercent:request.trainingMaxPercent}:{}),
            completed:completed.map(c=>({tier:c.protocol.tier,week:c.protocol.week,workoutId:c.workoutId,sets:c.work.length}))};
    }
    }
    const bases=ids.map(identity=>({approved:true,planId:plan.id,blockId:request.blockId,kind:'training_max',
        identity:structuredClone(identity),revision:request.revision,approvedAt:request.asOf,load:load/100,unit:request.unit,
        sharedGroup:'531beg-fsl-v1',...(evidence.renewalCapacityPercent!==undefined?{renewalCapacityPercent:evidence.renewalCapacityPercent}:{})}));
    return {status:'training_max_review',policyVersion:'supplemental-basis-v1',bases,evidence,mayAutoApply:false};
}
