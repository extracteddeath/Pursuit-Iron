import {planWeekHistory} from './continuous-history.mjs';
import {restoreWorkout,workoutReceipts,workoutExercises} from './session-runtime.mjs';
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
    return [{fromWeek:initial.discovery?.lateEntry?.fromWeek??1,basis:initial},...(plan.percentageRecalibrations??[])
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
        if(!base||!same(b.identity,base.identity)||b.planId!==plan.id||
            b.blockId!==r.blockId||b.kind!==base.kind||b.unit!==base.unit||b.approved!==true||
            b.sharedGroup!==base.sharedGroup||!key(b.revision)||!int(b.approvedAt,1,Number.MAX_SAFE_INTEGER))return false;
        const k=JSON.stringify([r.blockId,r.slotId,r.fromWeek]);
        if(keys.has(k))return false;keys.add(k);
        const all=slots(plan,r.blockId,base.identity),h=percentageBasisHistory(plan,r.blockId,base.identity);
        const index=h.findIndex(x=>x.fromWeek===r.fromWeek),prior=h[index-1]?.basis;
        if(!prior||r.fromWeek>all.length||!all.every(x=>validPercentagePrescription(x.protocol))||
            r.previousRevision!==prior.revision||b.revision===prior.revision||b.approvedAt<=prior.approvedAt||
            h.filter(x=>x.basis.revision===b.revision).length!==1)return false;
        const old=loadHundredths(prior.load),next=loadHundredths(b.load);
        if(!old||!next||next*100<old*85||next*100>old*95)return false;
        if(r.interruption!==undefined){
            const q=r.interruption;
            if(!q||!int(q.days,21,90)||!int(q.latestTrainingAt,1,b.approvedAt)||
                Math.floor((b.approvedAt-q.latestTrainingAt)/86400000)!==q.days||
                !q.inventory||next*100>old*(q.days>=42?85:90))return false;
        }
        if(base.sharedGroup!==undefined){
            if(base.sharedGroup!=='531beg-fsl-v1')return false;
            const members=(plan.trainingMaxBases??[]).filter(x=>x.blockId===r.blockId&&x.sharedGroup===base.sharedGroup&&
                fields.filter(k=>k!=='slotId').every(k=>x.identity[k]===base.identity[k]));
            if(members.length!==2||members.some(m=>!plan.percentageRecalibrations.some(z=>z.blockId===r.blockId&&
                z.slotId===m.identity.slotId&&z.fromWeek===r.fromWeek&&z.previousRevision===r.previousRevision&&
                z.basis?.load===b.load&&z.basis.revision===b.revision&&z.basis.approvedAt===b.approvedAt&&
                eq(z.interruption,r.interruption))))return false;
        }
    }
    return true;
}
// Explicit mid-block recovery for an individually owned percentage slot.
// Acknowledges only a replayed completed hard miss/effort shortfall; never
// deletes a receipt, skips a week, or interprets pain/skips as a rep miss.
function reviewSlotRecalibration({workspace,plan,request},shared=false){
    if(!workspace||!plan||workspace.activeWorkout||!request||!key(request.blockId)||!key(request.revision)||
        !fields.every(k=>key(request.identity?.[k]))||!int(request.fromWeek,2,12)||
        !int(request.asOf,1,Number.MAX_SAFE_INTEGER)||!validPercentageRecalibrations(plan))
        return fail('INVALID_PERCENTAGE_RECALIBRATION');
    if(request.cause!==undefined&&request.cause!=='interruption')return fail('UNKNOWN_RECALIBRATION_CAUSE');
    const returning=request.cause==='interruption';
    let interruption;
    if(returning){
        const performed=(workspace.coachingReceipts??[]).filter(r=>r?.sets?.some(s=>s.status==='performed'));
        if(!performed.length||performed.some(r=>!int(r.completedAt,1,request.asOf)))return fail('INTERRUPTION_HISTORY_REQUIRED');
        const latestTrainingAt=performed.reduce((n,r)=>Math.max(n,r.completedAt),0);
        const days=Math.floor((request.asOf-latestTrainingAt)/86400000);
        if(!int(days,21,90))return fail('INTERRUPTION_GAP_REVIEW_REQUIRED');
        const latest=performed.filter(r=>r.completedAt===latestTrainingAt);
        if(latest.some(a=>{
            const matches=(workspace.finishedWorkouts??[]).filter(w=>w.workoutId===a.workoutId);
            if(matches.length!==1)return true;
            const replay=restoreWorkout(matches[0]);
            return replay.status!=='session_ready'||replay.state.status!=='finished'||
                replay.state.finishedAt!==matches[0].finishedAt||
                !workoutReceipts(replay.state).receipts?.some(r=>eq(r,a));
        }))return fail('INTERRUPTION_LATEST_REPLAY_REQUIRED');
        interruption={days,latestTrainingAt,inventory:structuredClone(request.inventory)};
    }
    const id=request.identity,history=percentageBasisHistory(plan,request.blockId,id),base=history.at(-1)?.basis;
    if(!base||(shared?base.sharedGroup!=='531beg-fsl-v1':base.sharedGroup!==undefined)||history.some(x=>x.basis.revision===request.revision)||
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
        request.asOf-snap.finishedAt>(returning?90:42)*86400000||r.state.issuance.planId!==plan.id||
        r.state.issuance.weekId!==prior.week.id||r.state.issuance.dayId!==prior.session.dayId||
        r.state.issuance.shortSession||r.state.issuance.temporarySession)
        return fail('EXACT_FAILED_WORKOUT_REPLAY_REQUIRED');
    const issued=workoutExercises(r.state).find(e=>same(e.identity,id));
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
    if(returning&&work.some(z=>z.actual.reps<z.issuedTarget.reps||z.actual.rir<z.issuedTarget.rir))
        return fail('INTERRUPTION_CLEAN_BASELINE_REQUIRED');
    if(!returning&&!hard.length&&(!shared||work.some(z=>z.actual.reps<z.issuedTarget.reps||z.actual.rir<z.issuedTarget.rir)))return fail('ACTUAL_EFFORT_SHORTFALL_REQUIRED');
    const old=loadHundredths(base.load),next=loadHundredths(request.load);
    if(!next||next*100<old*85||next*100>old*(returning?(interruption.days>=42?85:90):95))return fail('BOUNDED_RECALIBRATION_LOAD_REQUIRED');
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
        return !z||(n===null?t.load>z.actual.load||t.reps>z.actual.reps||t.rir>z.actual.rir:
            loadHundredths(t.load)*(30+t.reps+t.rir)>n);
    }))return fail('RECALIBRATION_NEXT_EXPOSURE_CAPACITY_REQUIRED');
    const record={policyVersion:'percentage-recalibration-v1',blockId:request.blockId,slotId:id.slotId,
        fromWeek:request.fromWeek,previousRevision:base.revision,receiptId,basis,...(returning?{interruption}:{})};
    return {status:'percentage_recalibration_review',record,previousLoad:base.load,
        evidence:{workoutId:snap.workoutId,hardPositions:hard.map(z=>z.position),forecasts},mayAutoApply:false};
}

// Shared review uses the same exact per-slot replay and stock checks.
// A clean companion is allowed only when another member has a hard
// shortfall; every member must consent to the same effective-week change.
export function reviewPercentageRecalibration(input={}){
    const {workspace,plan,request}=input;
    if(request?.groupIdentities===undefined)return reviewSlotRecalibration(input);
    if(!workspace||!plan||workspace.activeWorkout||request.groupKind!=='531beg-fsl-v1'||
        !Array.isArray(request.groupIdentities)||request.groupIdentities.length!==2||
        request.groupIdentities.some(id=>!fields.every(k=>key(id?.[k])))||
        !validPercentageRecalibrations(plan))return fail('INVALID_SHARED_RECALIBRATION');
    const ids=request.groupIdentities;
    const members=(plan.trainingMaxBases??[]).filter(b=>b.blockId===request.blockId&&
        b.sharedGroup===request.groupKind&&fields.filter(k=>k!=='slotId').every(k=>b.identity[k]===ids[0][k]));
    if(members.length!==2||new Set(ids.map(i=>i.slotId)).size!==2||
        ids.some(id=>!members.some(b=>same(b.identity,id))))return fail('EXACT_SHARED_RECALIBRATION_GROUP_REQUIRED');
    const reviewed=ids.map(identity=>reviewSlotRecalibration({workspace,plan,request:{...request,identity}},true));
    const rejected=reviewed.find(r=>r.status!=='percentage_recalibration_review');
    if(rejected)return fail('SHARED_RECALIBRATION_MEMBER_UNRESOLVED',rejected);
    if(request.cause!=='interruption'&&!reviewed.some(r=>r.evidence.hardPositions.length))return fail('ACTUAL_SHARED_EFFORT_SHORTFALL_REQUIRED');
    const records=reviewed.map(r=>r.record);
    if(records.some(r=>r.previousRevision!==records[0].previousRevision||r.basis.load!==records[0].basis.load)||
        !validPercentageRecalibrations({...plan,percentageRecalibrations:[...(plan.percentageRecalibrations??[]),...records]}))
        return fail('SHARED_RECALIBRATION_TIMELINE_INVALID');
    return {status:'percentage_recalibration_review',records,previousLoad:reviewed[0].previousLoad,
        evidence:{members:reviewed.map(r=>({slotId:r.record.slotId,...r.evidence}))},mayAutoApply:false};
}

// A recovery renewal is deliberately separate from ordinary advancement.
// It can only maintain a successfully reduced basis or reduce it further.
function reviewRecoveredSlot({workspace,plan,request,old,target,predecessor},shared=false){
    const id=request.identity,h=percentageBasisHistory(plan,predecessor,id),base=h.at(-1)?.basis;
    if(!base||h[0]?.fromWeek!==1||(shared?base.sharedGroup!=='531beg-fsl-v1':base.sharedGroup!==undefined)||request.revision===base.revision||
        h.some(x=>x.basis.revision===request.revision)||request.asOf<=base.approvedAt||
        base.unit!==request.unit||old.length!==target.length||
        old.some((x,i)=>x.protocol.scheme!==target[i].protocol.scheme||
            x.protocol.tier!==target[i].protocol.tier||x.protocol.stage!==target[i].protocol.stage||
            x.protocol.dayType!==target[i].protocol.dayType||x.protocol.phase!==target[i].protocol.phase||
            !eq(x.protocol.rows,target[i].protocol.rows)))
        return fail('COMPATIBLE_INDIVIDUAL_RECOVERY_BLOCK_REQUIRED');
    const snapshots=workspace.finishedWorkouts??[];
    if(!Array.isArray(snapshots)||snapshots.length>20000||
        new Set(snapshots.map(w=>w.workoutId)).size!==snapshots.length)return fail('INVALID_RECOVERY_HISTORY');
    const byId=new Map(snapshots.map(w=>[w.workoutId,w])),observed=[];
    let last=0;
    for(const x of old){
        const expected=h.filter(b=>b.fromWeek<=x.protocol.week).at(-1).basis;
        const entry=plan.calendar?.entries.find(e=>e.weekId===x.week.id&&e.dayId===x.session.dayId);
        const snap=byId.get(entry?.workoutId),r=restoreWorkout(snap);
        if(entry?.status!=='completed'||r.status!=='session_ready'||r.state.status!=='finished'||
            r.state.finishedAt!==snap.finishedAt||!int(snap.finishedAt,Math.max(last+1,expected.approvedAt),request.asOf)||
            r.state.issuance.planId!==plan.id||r.state.issuance.weekId!==x.week.id||
            r.state.issuance.dayId!==x.session.dayId||r.state.issuance.shortSession||r.state.issuance.temporarySession)
            return fail('RECOVERY_EXACT_REPLAY_REQUIRED',x.week.id);
        last=snap.finishedAt;
        const issued=workoutExercises(r.state).find(e=>same(e.identity,id));
        if(!issued||!eq(issued.percentageBasis,expected)||!eq(issued.percentageProtocol,x.protocol)||
            !eq(issued.percentageInventory,request.inventory))return fail('RECOVERY_BASIS_OR_INVENTORY_CHANGED');
        const receiptId=JSON.stringify([snap.workoutId,id.slotId]);
        const replayed=workoutReceipts(r.state).receipts?.find(a=>a.receiptId===receiptId);
        const matches=(workspace.coachingReceipts??[]).filter(a=>a.receiptId===receiptId);
        if(!replayed||matches.length!==1||!eq(matches[0],replayed))return fail('RECOVERY_EXACT_RECEIPT_REQUIRED');
        const work=r.state.rows.filter(z=>z.kind==='working'&&same(z.identity,id)).sort((a,b)=>a.position-b.position);
        if(work.length!==x.protocol.rows.length||work.some((z,i)=>z.position!==i+1||z.status!=='performed'||
            z.target.owner!=='prescription'||z.actual.load!==z.issuedTarget.load||z.actual.unit!==base.unit||
            !int(z.actual.reps,1,100)||!int(z.actual.rir,0,10)||z.actual.pain||z.actual.interrupted||
            z.actual.nonComparable||z.actual.techniqueBreakdown))return fail('RECOVERY_CLEAN_COMPLETED_WORK_REQUIRED');
        const shortfall=work.some(z=>z.actual.reps<z.issuedTarget.reps||z.actual.rir<z.issuedTarget.rir);
        const hard=work.some(z=>z.actual.reps<z.issuedTarget.reps&&z.actual.rir<=1||z.actual.rir+2<=z.issuedTarget.rir);
        if(shortfall&&!hard)return fail('RECOVERY_AMBIGUOUS_EFFORT_REQUIRED');
        if(shortfall&&x!==old.at(-1)&&!h.some(b=>b.fromWeek===x.protocol.week+1&&b.receiptId===receiptId))
            return fail('RECOVERY_UNACKNOWLEDGED_EARLIER_FAILURE');
        observed.push({week:x.protocol.week,workoutId:snap.workoutId,receiptId,work,hard,deload:x.protocol.deload,
            revision:expected.revision});
    }
    if(observed.some((x,i)=>request.asOf-(byId.get(x.workoutId).finishedAt)>42*86400000&&i===observed.length-1))
        return fail('RECOVERY_STALE_HISTORY');
    const final=observed.at(-1),prior=loadHundredths(base.load),next=loadHundredths(request.load);
    if(!final.hard&&h.length===1)return fail('RECOVERY_FAILURE_OR_RECALIBRATION_REQUIRED');
    if(!next||next>prior||(final.hard||next!==prior)&&(next*100<prior*85||next*100>prior*95))
        return fail('RECOVERY_BOUNDED_BASIS_REQUIRED');
    // A successful final deload is not evidence of strength regression.
    // On a failed deload, require the opening week to fit that actual work.
    const reference=final.hard?final:observed.filter(x=>!x.deload&&x.revision===base.revision&&!x.hard).at(-1);
    if(!reference)return fail('RECOVERY_PRODUCTIVE_EVIDENCE_REQUIRED');
    const basis={approved:true,planId:plan.id,blockId:request.blockId,kind:base.kind,identity:structuredClone(id),
        revision:request.revision,approvedAt:request.asOf,load:next/100,unit:base.unit,...(shared?{sharedGroup:base.sharedGroup}:{})};
    const forecasts=target.map(x=>reviewPercentageLoading({basis,inventory:request.inventory,rows:x.protocol.rows}));
    if(forecasts.some(r=>r.status!=='progression_review'))return fail('RECOVERY_STOCK_UNAVAILABLE');
    const first=forecasts[0].targets;
    if(first.some((t,i)=>{
        const z=reference.work[i],n=z&&estimateStrengthNumerator(z.actual);
        return !z||(n===null?t.load>z.actual.load||t.reps>z.actual.reps||t.rir>z.actual.rir:
            loadHundredths(t.load)*(30+t.reps+t.rir)>n);
    }))return fail('RECOVERY_OPENING_CAPACITY_REQUIRED');
    if(final.hard){
        const baseline=reviewPercentageLoading({basis:base,inventory:request.inventory,rows:target[0].protocol.rows});
        if(baseline.status!=='progression_review'||!first.some((t,i)=>t.load<baseline.targets[i].load))
            return fail('RECOVERY_STOCK_DECREASE_REQUIRED');
    }
    return {status:'training_max_review',policyVersion:'percentage-recovery-renewal-v1',basis,
        evidence:{reason:next===prior?'RECOVERY_CARRY_REDUCED_BASIS':'RECOVERY_APPROVED_REDUCTION',
            predecessorBlockId:predecessor,previousBasis:structuredClone(base),referenceWorkoutId:reference.workoutId,
            workoutIds:observed.map(x=>x.workoutId),forecasts:forecasts.map(r=>r.targets)},mayAutoApply:false};
}

export function reviewRecoveredBlock(input){return reviewRecoveredSlot(input);}
export function reviewRecoveredSharedPair({workspace,plan,request,old,target,predecessor}){
    const ids=request.groupIdentities;
    if(!Array.isArray(ids)||ids.length!==2||!validPercentageRecalibrations(plan)||
        ids.some(id=>percentageBasisHistory(plan,predecessor,id).length<2))
        return {status:'training_max_unresolved',reason:'SHARED_RECOVERED_TIMELINE_REQUIRED'};
    const results=ids.map((identity,i)=>reviewRecoveredSlot({workspace,plan,request:{...request,identity},
        old:old[i],target:target[i],predecessor},true));
    const bad=results.find(r=>r.status!=='training_max_review');
    if(bad)return {status:'training_max_unresolved',reason:'SHARED_RECOVERED_MEMBER_UNRESOLVED',detail:bad};
    const bases=results.map(r=>r.basis);
    if(bases.some(b=>b.load!==bases[0].load||b.revision!==bases[0].revision||
        b.approvedAt!==bases[0].approvedAt||b.sharedGroup!=='531beg-fsl-v1'))
        return {status:'training_max_unresolved',reason:'SHARED_RECOVERED_BASIS_MISMATCH'};
    return {status:'training_max_review',policyVersion:'shared-recovered-pair-v1',bases,
        evidence:{reason:'SHARED_RECOVERY_RENEWAL',members:results.map(r=>r.evidence)},mayAutoApply:false};
}
