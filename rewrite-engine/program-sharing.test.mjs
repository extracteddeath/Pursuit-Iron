import test from 'node:test';
import assert from 'node:assert/strict';
import {exportSharedWeek,decodeSharedWeek,compileSharedProgramImport,exportSharedCycle,decodeSharedCycle,compileSharedCycleImport} from './program-sharing.mjs';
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


function cycleSource(){
    const p=structuredClone(source);p.kind='cycle';
    const a=p.weeks[0],b=structuredClone(a),c=structuredClone(a);
    Object.assign(b,{id:'private-week-2',absoluteWeek:2,weekInBlock:2,status:'planned'});
    b.sessions[0].exercises.forEach(e=>e.sets=4);
    Object.assign(c,{id:'private-week-3',absoluteWeek:3,weekInBlock:1,blockId:'private-strength',phase:'strength_accumulation',status:'planned'});
    c.sessions[0].exercises.forEach(e=>{e.sets=2;e.prescription.rir=3;});
    c.sessions[0].exercises.reverse();c.sessions[0].executionGroups[0].optionIds.reverse();
    p.weeks.push(b,c);return p;
}
const cycleRequest=code=>{
    const {repeatWeeks,...r}=request(code);
    return {...r,operation:'import_shared_cycle'};
};
test('fixed multiweek sharing preserves every week, block and stable anonymous exercise lineage',async()=>{
    const p=cycleSource(),before=structuredClone(p);
    const exported=await exportSharedCycle(p,'Portable cycle');
    assert.equal(exported.status,'program_cycle_share_ready',JSON.stringify(exported));assert.equal(exported.weekCount,3);
    assert.equal(exported.blockCount,2);assert.ok(exported.code.startsWith('PI4-'));assert.deepEqual(p,before);
    assert.ok(!JSON.stringify(exported.payload).includes('private-'));assert.ok(!JSON.stringify(exported.payload).includes('private note'));
    const decoded=await decodeSharedCycle(exported.code);
    assert.equal(decoded.status,'shared_cycle_decoded');assert.deepEqual(decoded.payload,exported.payload);
    assert.deepEqual(decoded.payload.weeks.map(w=>[w.block,w.weekInBlock,w.phase]),[[1,1,'hypertrophy_accumulation'],[1,2,'hypertrophy_accumulation'],[2,1,'strength_accumulation']]);
    assert.deepEqual(decoded.payload.weeks.map(w=>w.days[0].slots),[[1,2],[1,2],[2,1]]);
    assert.equal((await decodeSharedCycle(exported.code.slice(0,-1)+(exported.code.endsWith('a')?'b':'a'))).reason,'SHARE_CHECKSUM_MISMATCH');
    assert.equal((await compileSharedCycleImport({...cycleRequest(exported.code),repeatWeeks:2})).reason,'SHARED_CYCLE_LENGTH_IS_FIXED');
    assert.equal((await compileSharedCycleImport({...cycleRequest(exported.code),equipment:['dumbbell']})).reason,'SHARED_EXERCISE_UNAVAILABLE');
    assert.equal((await compileSharedCycleImport({...cycleRequest(exported.code),maximumSessionSeconds:600})).reason,'SHARED_SESSION_EXCEEDS_REVIEWED_TIME');
    const compiled=await compileSharedCycleImport(cycleRequest(exported.code));
    assert.equal(compiled.status,'shared_program_compiled',JSON.stringify(compiled));assert.equal(compiled.plan.kind,'cycle');
    const weeks=compiled.plan.weeks;assert.equal(weeks.length,3);
    assert.deepEqual(weeks.map(w=>w.sessions[0].exercises.map(e=>e.sets)),[[3,3],[4,4],[2,2]]);
    assert.deepEqual(weeks.map(w=>w.sessions[0].exercises.map(e=>e.slotId)),[
        ['imported:slot-1','imported:slot-2'],['imported:slot-1','imported:slot-2'],['imported:slot-2','imported:slot-1']]);
    assert.deepEqual(weeks[2].sessions[0].executionGroups[0].optionIds,['imported:slot-2','imported:slot-1']);
    assert.ok(weeks.every(w=>w.status==='planned'));
    assert.equal(compiled.plan.calendar.entries.length,3);
    const changed=cycleSource();changed.weeks[1].sessions[0].exercises[0].exerciseId='hammer_curl';
    assert.notEqual((await exportSharedCycle(changed,'Changed')).status,'program_cycle_share_ready');
    const specialized=cycleSource();specialized.weeks[2].sessions[0].exercises[0].prescription.advancedTechnique={type:'myo_reps'};
    const refused=await exportSharedCycle(specialized);
    assert.equal(refused.reason,'SPECIALIZED_SHARED_PRESCRIPTION_REVIEW_REQUIRED');assert.equal(refused.week,3);
    const unsupported=cycleSource();unsupported.weeks[2].phase='peak';
    assert.equal((await exportSharedCycle(unsupported)).reason,'SPECIALIZED_SHARED_WEEK_REVIEW_REQUIRED');
});
test('shared cycle import is approval-bound, reversible and preserves actual local progression across weeks',async()=>{
    const exported=await exportSharedCycle(cycleSource(),'Portable cycle'),q=cycleRequest(exported.code);
    const initial={revision:0,plans:[source],history:[{id:'local-only-history'}],coachingReceipts:[],finishedWorkouts:[]};
    const review=await reviewPlanOperation(initial,q);
    assert.equal(review.status,'operation_review',JSON.stringify(review));assert.equal(review.proposal.diff.length,3);
    const forged=structuredClone(review);forged.proposal.plan.weeks[1].sessions[0].exercises[0].sets=5;
    forged.approvalFingerprint=await fingerprint(forged.proposal);
    assert.equal((await applyPlanOperation(initial,forged,{accepted:true,fingerprint:forged.approvalFingerprint})).reason,'SHARED_IMPORT_REVIEW_CHANGED');
    let stored=structuredClone(initial);
    const store={async read(){return structuredClone(stored);},async compareAndSwap(expected,next){
        if(expected.revision!==stored.revision||expected.fingerprint!==await fingerprint(stored)||next.revision!==stored.revision+1)return false;
        stored=structuredClone(next);return true;}};
    const approval={accepted:true,fingerprint:review.approvalFingerprint};
    assert.equal((await commitPlanReview(store,review,approval,'cycle-import')).status,'transaction_committed');
    assert.equal((await commitPlanReview(store,review,approval,'cycle-import')).status,'transaction_already_applied');
    let w=structuredClone(stored);assert.deepEqual(w.history,initial.history);assert.deepEqual(w.plans[0],source);
    assert.equal((await undoPlanCommit(store,{operationId:'cycle-import',undoId:'cycle-undo',accepted:true,expectedWorkspaceRevision:stored.revision})).status,'transaction_undone');
    assert.deepEqual(stored.plans,initial.plans);
    const start=(w,today,id,calibrate)=>{
        const p=w.plans.find(p=>p.id==='imported'),next=calendarToday(p,today).next;
        const req={expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,planId:p.id,
            workoutId:id,sessionId:next.id,today,issuedAt:Date.parse(today+'T15:00Z'),
            equipment:p.weeks.find(w=>w.id===next.weekId).sessions[0].exercises.map((e,i)=>({slotId:e.slotId,gymId:'local-gym',
                equipmentInstanceId:'local-'+i,attachmentId:'none',inventory:{kind:'grid',unit:'lb',minimum:5,maximum:100,increment:2.5},
                ...(calibrate?{calibrationLoad:i?40:25}:{})}))};
        return startScheduledWorkout(w,req);
    };
    const first=start(w,'2026-12-01','cycle-first',true);
    assert.equal(first.status,'training_ready',JSON.stringify(first));w=first.workspace;
    const event=(type,extra={})=>{
        const s=w.activeWorkout,r=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today:'2026-12-01',
            event:{id:s.workoutId+':'+(s.revision+1),workoutId:s.workoutId,expectedRevision:s.revision,type,at:s.lastEventAt+1000,...extra}});
        assert.equal(r.status,'training_ready',JSON.stringify(r));w=r.workspace;
    };
    for(const row of w.activeWorkout.rows)event('complete',{rowId:row.id,actual:{load:row.issuedTarget.load,reps:12,rir:2,unit:'lb'}});
    event('finish');assert.equal(w.coachingReceipts.length,2);
    const next=start(w,'2026-12-08','cycle-next',false);
    assert.equal(next.status,'training_ready',JSON.stringify(next));
    assert.equal(next.workspace.activeWorkout.rows.length,8);
    assert.ok(next.workspace.activeWorkout.rows.every(r=>r.issuedTarget.load>0));
    assert.deepEqual(next.workspace.plans[0],source);
});
