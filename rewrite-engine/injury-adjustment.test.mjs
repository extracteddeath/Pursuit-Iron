import {runInjuryReturnJourney} from './test-fixtures/injury-return.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {initializeCalendar,calendarToday} from './training-calendar.mjs';
import {applyClockedScheduledTraining,applyScheduledWorkoutEvent,startScheduledWorkout,reviewScheduledWorkoutClock,reviewScheduledClockRecovery} from './scheduled-workout.mjs';
import {applyInjuryEvent} from './injury-journal.mjs';
import {reviewInjuryAdjustment,applyInjuryAdjustment,commitInjuryAdjustment,verifyInjuryAdjustmentHistory,latestUndoableInjuryAdjustment,latestUndoableInjuryLoadAdjustment} from './injury-adjustment.mjs';
import {fingerprint} from './plan-operations.mjs';
import {reviewGymRegistryUpdate,applyGymRegistryUpdate,reviewGymBinding} from './gym-registry.mjs';
import {workoutReceipts,restoreWorkout} from './session-runtime.mjs';
const parts={db_curl:['biceps','forearms'],seated_leg_curl:['hamstrings']};
const makeExercise=(id,slotId)=>({slotId,exerciseId:id,sets:4,activeSeconds:35,setupSeconds:45,
    prescription:{role:'hypertrophy_isolation',reps:[8,12],rir:2,restSeconds:90,progressionMethod:'double'}});
const at=Date.parse('2026-12-01T15:00:00Z'),sample=n=>({timebaseId:'boot',wallMs:at+n,elapsedMs:n});
async function setup(clocked,{registered=false,impact='skip',level='sharp',repeat=false}={}){
    const p={id:'p',revision:1,policyVersion:'v1',preferences:{},weeks:[{id:'w1',absoluteWeek:1,weekInBlock:1,blockId:'h',
        phase:'hypertrophy_accumulation',status:'planned',protectedSlotIds:[],
        sessions:[{dayId:'day',exercises:[makeExercise('db_curl','curl'),makeExercise('seated_leg_curl','legs')]}]}]};
    if(repeat)for(const n of [2,3])p.weeks.push({...structuredClone(p.weeks[0]),id:'w'+n,absoluteWeek:n,weekInBlock:n});
    p.calendar=initializeCalendar(p,{}).calendar;
    let w={revision:0,plans:[p]};
    if(registered){
        const gym={id:'g',label:'Gym',active:true,equipment:['dumbbell','machine'],
            stocks:[{id:'rack',label:'Rack',inventory:{kind:'grid',unit:'lb',minimum:20,maximum:100,increment:2.5}}],
            movements:['db_curl','seated_leg_curl'].map(exerciseId=>({exerciseId,defaultId:'A',
                variants:[{id:'A',label:'A',active:true,stockId:'rack',attachments:['none'],defaultAttachmentId:'none'}]}))};
        const request={operationId:'gym',expectedWorkspaceRevision:0,expectedRegistryRevision:0,defaultGymId:'g',gyms:[gym]};
        const review=await reviewGymRegistryUpdate(w,request);
        assert.equal(review.status,'gym_registry_review',JSON.stringify(review));
        const result=await applyGymRegistryUpdate(w,{request,review,approval:{accepted:true,fingerprint:review.approvalFingerprint}});
        assert.equal(result.status,'gym_registry_update_ready',JSON.stringify(result));
        w=result.workspace;
    }
    const next=calendarToday(p,'2026-12-01').next;
    const q={expectedWorkspaceRevision:w.revision,expectedPlanRevision:1,planId:'p',workoutId:'session',sessionId:next.id,
        today:'2026-12-01',issuedAt:at,equipment:['curl','legs'].map(slotId=>registered?
            {...reviewGymBinding(w,{slotId,exerciseId:slotId==='curl'?'db_curl':'seated_leg_curl'}).binding,calibrationLoad:40}:
            {slotId,gymId:'g',equipmentInstanceId:'machine',
            attachmentId:'none',inventory:{kind:'grid',unit:'lb',minimum:20,maximum:100,increment:2.5},calibrationLoad:40})};
    let r=clocked?applyClockedScheduledTraining(w,{...q,clockSample:sample(0)},'start'):startScheduledWorkout(w,q);
    assert.equal(r.status,'training_ready',JSON.stringify(r));w=r.workspace;
    const row=w.activeWorkout.rows.find(x=>x.identity.slotId==='curl'&&x.kind==='working');
    const e={expectedWorkspaceRevision:w.revision,event:{id:'first',workoutId:'session',type:'complete',
        expectedRevision:w.activeWorkout.revision,rowId:row.id,at:at+1000,actual:{load:40,reps:10,rir:2,unit:'lb'}}};
    r=clocked?applyClockedScheduledTraining(w,{...e,clockSample:sample(1000)},'event'):applyScheduledWorkoutEvent(w,e);
    assert.equal(r.status,'training_ready',JSON.stringify(r));w=r.workspace;
    r=await applyInjuryEvent(w,{expectedWorkspaceRevision:w.revision,event:{id:'report',injuryId:'injury',previousEventId:null,at:at+2000,
        action:'report',report:{region:'elbow',side:'left',level,impact,note:'reported discomfort'}}});
    assert.equal(r.status,'injury_event_ready');return r.workspace;
}
async function proposal(w,request,clocked,n){
    const review=await reviewInjuryAdjustment(w,request,parts);
    assert.equal(review.status,'injury_adjustment_review',JSON.stringify(review));
    return {request,review,approval:{accepted:true,fingerprint:review.approvalFingerprint},exerciseParts:parts,
        ...(clocked?{clockSample:sample(n)}:{at:at+n})};
}
test('approved injury adjustment atomically skips only selected pending work and supports immediate exact undo with clock authority',async()=>{
    for(const clocked of [false,true]){
        let w=await setup(clocked),before=structuredClone(w),stored=w;
        const store={async read(){return structuredClone(stored);},async compareAndSwap(expected,next){
            const old=stored,h=await fingerprint(old);
            if(old!==stored||h!==expected.fingerprint||old.revision!==expected.revision||next.revision!==old.revision+1)return false;
            stored=structuredClone(next);return true;}};
        const q={operationId:'adjust',action:'apply',slotIds:['curl'],expectedWorkspaceRevision:w.revision};
        const args=await proposal(w,q,clocked,3000);
        assert.equal((await applyInjuryAdjustment(w,{...args,approval:{accepted:false}})).reason,'EXACT_ADJUSTMENT_APPROVAL_REQUIRED');
        const r=await commitInjuryAdjustment(store,args);
        assert.equal(r.status,'injury_adjustment_ready',JSON.stringify(r));
        assert.equal(r.receipt.rowIds.length,3);
        assert.equal(stored.revision,before.revision+1);
        assert.equal(stored.activeWorkout.revision,before.activeWorkout.revision+3);
        assert.deepEqual(stored.activeWorkout.rows.filter(x=>x.status==='performed'),before.activeWorkout.rows.filter(x=>x.status==='performed'));
        assert.deepEqual(stored.activeWorkout.rows.filter(x=>x.identity.slotId==='legs'),before.activeWorkout.rows.filter(x=>x.identity.slotId==='legs'));
        assert.deepEqual(stored.plans,before.plans);
        assert.deepEqual(stored.activeWorkout.timer,before.activeWorkout.timer);
        assert.equal((await commitInjuryAdjustment(store,args)).status,'injury_adjustment_already_applied');
        assert.equal(verifyInjuryAdjustmentHistory(stored),true);
        const corrupted=structuredClone(stored);corrupted.injuryAdjustmentJournal[0].rowIds[0]='fake';
        assert.equal(verifyInjuryAdjustmentHistory(corrupted),false);
        assert.equal((await commitInjuryAdjustment(store,{...args,request:{...q,slotIds:['legs']}})).reason,'ADJUSTMENT_ID_CONFLICT');
        if(clocked)assert.equal(reviewScheduledWorkoutClock(stored,sample(3500)).status,'workout_clock_ready');
        const undo=await proposal(stored,{operationId:'undo',action:'undo',sourceOperationId:'adjust',expectedWorkspaceRevision:stored.revision},clocked,4000);
        assert.equal((await commitInjuryAdjustment(store,undo)).status,'injury_adjustment_ready');
        assert.deepEqual(stored.activeWorkout.rows,before.activeWorkout.rows);
        assert.deepEqual(stored.injuryEvents,before.injuryEvents);
        assert.equal(verifyInjuryAdjustmentHistory(stored),true);
        assert.equal((await reviewInjuryAdjustment(stored,{operationId:'undo2',action:'undo',sourceOperationId:'adjust',expectedWorkspaceRevision:stored.revision},parts)).reason,'UNDO_REQUIRES_LATEST_UNCHANGED_ADJUSTMENT');
    }
});
test('injury adjustment refuses unrelated selection, stale consent and changed workout before undo',async()=>{
    const w=await setup(false);
    const q={operationId:'adjust',action:'apply',slotIds:['curl'],expectedWorkspaceRevision:w.revision};
    assert.equal((await reviewInjuryAdjustment(w,{...q,slotIds:['legs']},parts)).reason,'AFFECTED_SLOT_OR_STRUCTURED_PROTOCOL_REVIEW_REQUIRED');
    const args=await proposal(w,q,false,3000);
    assert.equal((await applyInjuryAdjustment({...w,revision:w.revision+1},args)).reason,'STALE_WORKSPACE');
    const r=await applyInjuryAdjustment(w,args);assert.equal(r.status,'injury_adjustment_ready');
    const next=r.workspace,row=next.activeWorkout.rows.find(x=>x.identity.slotId==='legs'&&x.kind==='working');
    const completed=applyScheduledWorkoutEvent(next,{expectedWorkspaceRevision:next.revision,event:{id:'later',workoutId:'session',
        expectedRevision:next.activeWorkout.revision,type:'complete',rowId:row.id,at:at+5000,actual:{load:40,reps:10,rir:2,unit:'lb'}}});
    assert.equal(completed.status,'training_ready');
    const after=completed.workspace;
    assert.equal((await reviewInjuryAdjustment(after,{operationId:'undo',action:'undo',sourceOperationId:'adjust',expectedWorkspaceRevision:after.revision},parts)).reason,'UNDO_REQUIRES_LATEST_UNCHANGED_ADJUSTMENT');
});

test('F17 injury Undo survives only replayed clock recovery; fresh consent, exact rows and journal',async()=>{
    for(const choice of ['restart_remaining','dismiss_countdown']){
        const before=await setup(true);
        const apply=await proposal(before,{operationId:'adjust',action:'apply',slotIds:['curl'],expectedWorkspaceRevision:before.revision},true,3000);
        const applied=await applyInjuryAdjustment(before,apply);
        assert.equal(applied.status,'injury_adjustment_ready',JSON.stringify(applied));
        let w=JSON.parse(JSON.stringify(applied.workspace));
        const request={operationId:'undo',action:'undo',sourceOperationId:'adjust',expectedWorkspaceRevision:w.revision};
        const stale=await proposal(w,request,true,4000);
        const newClock={timebaseId:'new-boot',wallMs:at+120000,elapsedMs:20};
        assert.equal((await applyInjuryAdjustment(w,{...stale,clockSample:newClock})).reason,'CLOCK_TIMEBASE_CHANGED_REVIEW_REQUIRED');
        for(let i=0;i<2;i++){
            const clock={...newClock,timebaseId:'new-boot-'+i,wallMs:newClock.wallMs+i*1000};
            const recovery=reviewScheduledClockRecovery(w,clock,choice);
            assert.equal(recovery.status,'workout_clock_recovery_review',JSON.stringify(recovery));
            const r=applyClockedScheduledTraining(w,{expectedWorkspaceRevision:w.revision,clockSample:clock,
                event:{id:'recover-'+i,workoutId:'session',expectedRevision:w.activeWorkout.revision,
                    type:'recover_clock',at:recovery.at,recovery,approved:true}},'event');
            assert.equal(r.status,'training_ready',JSON.stringify(r));
            w=JSON.parse(JSON.stringify(r.workspace));
            assert.equal(latestUndoableInjuryAdjustment(w),'adjust');
            assert.equal(verifyInjuryAdjustmentHistory(w),true);
            assert.deepEqual(w.activeWorkout.rows,applied.workspace.activeWorkout.rows);
        }
        assert.equal((await applyInjuryAdjustment(w,stale)).reason,'STALE_WORKSPACE');
        const corrupt=structuredClone(w);corrupt.injuryAdjustmentJournal[0].eventIds[0]='fake';
        assert.equal(latestUndoableInjuryAdjustment(corrupt),null);
        const current={...request,expectedWorkspaceRevision:w.revision};
        const review=await reviewInjuryAdjustment(w,current,parts);
        assert.equal(review.status,'injury_adjustment_review',JSON.stringify(review));
        const clockSample={...newClock,timebaseId:'new-boot-1',wallMs:newClock.wallMs+2000,elapsedMs:1020};
        const args={request:current,review,approval:{accepted:true,fingerprint:review.approvalFingerprint},exerciseParts:parts,clockSample};
        const row=w.activeWorkout.rows.find(x=>x.identity.slotId==='legs'&&x.kind==='working');
        const changed=applyClockedScheduledTraining(w,{expectedWorkspaceRevision:w.revision,clockSample,
            event:{id:'later',workoutId:'session',expectedRevision:w.activeWorkout.revision,type:'complete',rowId:row.id,
                at:w.activeWorkout.lastEventAt+1000,actual:{load:40,reps:10,rir:2,unit:'lb'}}},'event');
        assert.equal(changed.status,'training_ready',JSON.stringify(changed));
        assert.equal(latestUndoableInjuryAdjustment(changed.workspace),null);
        assert.equal((await reviewInjuryAdjustment(changed.workspace,{...current,expectedWorkspaceRevision:changed.workspace.revision},parts)).reason,
            'UNDO_REQUIRES_LATEST_UNCHANGED_ADJUSTMENT');
        const undone=await applyInjuryAdjustment(w,args);
        assert.equal(undone.status,'injury_adjustment_ready',JSON.stringify(undone));
        assert.deepEqual(undone.workspace.activeWorkout.rows,before.activeWorkout.rows);
        assert.deepEqual(undone.workspace.injuryEvents,before.injuryEvents);
        assert.deepEqual(undone.workspace.plans,before.plans);
        assert.equal(verifyInjuryAdjustmentHistory(JSON.parse(JSON.stringify(undone.workspace))),true);
        assert.equal(latestUndoableInjuryAdjustment(undone.workspace),null);
        console.log('M3E_F17_INJURY_UNDO_CLOCK_RECOVERY',JSON.stringify({choice,recoveries:2,restoredRows:undone.receipt.rowIds.length,
            staleRefused:true,changedRefused:true,corruptRefused:true,historyVerified:true}));
    }
});

test('reviewed injury load protection uses actual registered lower stock, exact consent, cold Undo and noncomparable receipts',()=>runInjuryReturnJourney());

