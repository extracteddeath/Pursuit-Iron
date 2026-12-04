import test from 'node:test';
import assert from 'node:assert/strict';
import {exportSharedWeek,decodeSharedWeek,compileSharedProgramImport} from './program-sharing.mjs';
import {reviewPlanOperation,applyPlanOperation,fingerprint} from './plan-operations.mjs';
import {commitPlanReview,undoPlanCommit} from './plan-transactions.mjs';
import {calendarToday} from './training-calendar.mjs';
import {startScheduledWorkout,applyScheduledWorkoutEvent} from './scheduled-workout.mjs';
const row=(slotId,exerciseId)=>({slotId,exerciseId,sets:3,activeSeconds:35,setupSeconds:45,
    prescription:{role:'hypertrophy_isolation',reps:[8,12],rir:2,restSeconds:90,progressionMethod:'double'}});
const source={id:'private-plan',revision:1,policyVersion:'rewrite-v1',kind:'program',name:'private name',
    preferences:{gymId:'private-gym'},notes:['private note'],weeks:[{
        id:'private-week',absoluteWeek:1,weekInBlock:1,blockId:'private-block',phase:'hypertrophy_accumulation',
        status:'completed',protectedSlotIds:['private-curl','private-triceps'],sessions:[{dayId:'private-day',
            exercises:[row('private-curl','db_curl'),row('private-triceps','overhead_cable_triceps')],
            executionGroups:[{id:'private-group',kind:'ordered_sequence',dayId:'private-day',
                optionIds:['private-curl','private-triceps'],schedule:null}]}]}]};
const request=code=>({operation:'import_shared_week',expectedWorkspaceRevision:0,targetPolicyVersion:'rewrite-v1',
    newPlanId:'imported',code,repeatWeeks:2,equipment:['dumbbell','cable'],allowBodyweight:false,allowSupersets:false,
    includeWarmups:false,maximumSessionSeconds:1800,calendar:{}});
test('portable saved-week sharing is exact, private, checksummed and rejects unsupported specialized rows',async()=>{
    const r=await exportSharedWeek(source,'private-week','Arm day — test');
    assert.equal(r.status,'program_share_ready',JSON.stringify(r));assert.ok(r.code.startsWith('PI3-'));
    assert.ok(r.text.includes('Ordered sequence'));assert.ok(r.text.includes('3 × 8–12 @ 2 RIR · 90s rest'));
    const decoded=await decodeSharedWeek(r.code);assert.equal(decoded.status,'shared_week_decoded');
    assert.deepEqual(decoded.payload,r.payload);
    assert.ok(!JSON.stringify(decoded.payload).includes('private-'));assert.ok(!JSON.stringify(decoded.payload).includes('private note'));
    assert.equal((await decodeSharedWeek(r.code.slice(0,-1)+(r.code.endsWith('a')?'b':'a'))).reason,'SHARE_CHECKSUM_MISMATCH');
    assert.equal((await decodeSharedWeek('PI2-old')).reason,'UNSUPPORTED_OR_INVALID_SHARE_FORMAT');
    assert.equal((await compileSharedProgramImport({...request(r.code),equipment:['dumbbell']})).reason,'SHARED_EXERCISE_UNAVAILABLE');
    assert.equal((await compileSharedProgramImport({...request(r.code),maximumSessionSeconds:600})).reason,'SHARED_SESSION_EXCEEDS_REVIEWED_TIME');
    const specialized=structuredClone(source);specialized.weeks[0].sessions[0].exercises[0].prescription.advancedTechnique={type:'myo_reps'};
    assert.equal((await exportSharedWeek(specialized,'private-week')).reason,'SPECIALIZED_SHARED_PRESCRIPTION_REVIEW_REQUIRED');
});
test('reviewed shared import uses normal journal and undo; issued actuals retain exact order and local progression',async()=>{
    const exported=await exportSharedWeek(source,'private-week','Shared arms'),q=request(exported.code);
    const initial={revision:0,plans:[source],history:[{id:'local-only-history'}],coachingReceipts:[],finishedWorkouts:[]};
    const before=structuredClone(initial),review=await reviewPlanOperation(initial,q);
    assert.equal(review.status,'operation_review',JSON.stringify(review));
    assert.equal(review.proposal.plan.weeks.length,2);assert.equal(review.proposal.diff[0].workingSets,6);
    assert.ok(review.proposal.plan.weeks.every(w=>w.status==='planned'&&w.protectedSlotIds.length===2));
    const plan=review.proposal.plan;
    assert.deepEqual(plan.weeks[0].sessions[0].executionGroups[0].optionIds,
        ['imported:day-1:slot-1','imported:day-1:slot-2']);
    assert.equal(plan.weeks[0].sessions[0].exercises[0].prescription.restSeconds,90);
    const forged=structuredClone(review);forged.proposal.plan.weeks[0].sessions[0].exercises[0].sets=4;
    forged.approvalFingerprint=await fingerprint(forged.proposal);
    assert.equal((await applyPlanOperation(initial,forged,{accepted:true,fingerprint:forged.approvalFingerprint})).reason,'SHARED_IMPORT_REVIEW_CHANGED');
    let stored=initial;
    const store={async read(){return structuredClone(stored);},async compareAndSwap(expected,next){
        if(expected.revision!==stored.revision||expected.fingerprint!==await fingerprint(stored)||next.revision!==stored.revision+1)return false;
        stored=structuredClone(next);return true;}};
    const approval={accepted:true,fingerprint:review.approvalFingerprint};
    assert.equal((await commitPlanReview(store,review,approval,'share-import')).status,'transaction_committed');
    assert.equal((await commitPlanReview(store,review,approval,'share-import')).status,'transaction_already_applied');
    assert.deepEqual(stored.plans[0],before.plans[0]);assert.deepEqual(stored.history,before.history);
    const applied=structuredClone(stored);
    const undone=await undoPlanCommit(store,{operationId:'share-import',undoId:'share-undo',accepted:true,expectedWorkspaceRevision:stored.revision});
    assert.equal(undone.status,'transaction_undone');assert.deepEqual(stored.plans,before.plans);
    let w=applied;
    const start=(w,today,id,calibrate)=>{
        const p=w.plans.find(p=>p.id==='imported'),next=calendarToday(p,today).next;
        const req={expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,planId:p.id,
            workoutId:id,sessionId:next.id,today,issuedAt:Date.parse(today+'T15:00Z'),
            equipment:p.weeks[0].sessions[0].exercises.map((e,i)=>({slotId:e.slotId,gymId:'local-gym',
                equipmentInstanceId:'local-'+i,attachmentId:'none',inventory:{kind:'grid',unit:'lb',minimum:5,maximum:100,increment:2.5},
                ...(calibrate?{calibrationLoad:i?40:25}:{})}))};
        return startScheduledWorkout(w,req);
    };
    const issued=start(w,'2026-12-01','import-first',true);assert.equal(issued.status,'training_ready',JSON.stringify(issued));w=issued.workspace;
    assert.deepEqual(w.activeWorkout.rows.map(r=>r.issuedTarget.load),[25,25,25,40,40,40]);
    assert.equal(w.activeWorkout.executionGroups[0].kind,'ordered_sequence');
    function event(w,type,extra={}){
        const s=w.activeWorkout;
        return applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today:'2026-12-01',
            event:{id:s.workoutId+':'+(s.revision+1),workoutId:s.workoutId,expectedRevision:s.revision,type,
                at:s.lastEventAt+1000,...extra}});
    }
    for(const r of w.activeWorkout.rows){
        const x=event(w,'complete',{rowId:r.id,actual:{load:r.issuedTarget.load,reps:12,rir:2,unit:'lb'}});
        assert.equal(x.status,'training_ready',JSON.stringify(x));w=x.workspace;
    }
    const finished=event(w,'finish');assert.equal(finished.status,'training_ready',JSON.stringify(finished));
    w=finished.workspace;assert.equal(w.coachingReceipts.length,2);
    assert.deepEqual(w.plans[0],before.plans[0]);
    const next=start(w,'2026-12-08','import-next',false);assert.equal(next.status,'training_ready',JSON.stringify(next));
    assert.deepEqual(next.workspace.activeWorkout.rows.map(r=>r.issuedTarget.load),[27.5,27.5,27.5,42.5,42.5,42.5]);
});
