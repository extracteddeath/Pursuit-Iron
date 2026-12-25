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


test('PI5 preserves canonical specialized strength and taper curves without source identities or basis loads',async()=>{
    const {compileTopBackoff}=await import('./strength-scheme.mjs');
    const {compileStrengthCurve}=await import('./strength-intensity-curve.mjs');
    const p={id:'private-strength-cycle',revision:1,policyVersion:'rewrite-v1',kind:'cycle',preferences:{},weeks:[]};
    for(const [phase,blockId,count] of [['strength_accumulation','private-strength',2],['peak','private-peak',3]]){
        for(let i=1;i<=count;i++){
            const scheme=compileTopBackoff({phase,blockId,week:i,weeks:count,role:'primary_strength',sets:3,rir:2,experience:'advanced'});
            const straight=compileStrengthCurve({phase,blockId,week:i,weeks:count,exposure:'moderate',minimumReps:1});
            p.weeks.push({id:'private-week-'+(p.weeks.length+1),absoluteWeek:p.weeks.length+1,weekInBlock:i,blockId,phase,
                status:'planned',protectedSlotIds:[],sessions:[{dayId:'private-upper',exercises:[
                    {slotId:'private-bench',exerciseId:'barbell_bench',sets:3,activeSeconds:40,setupSeconds:90,
                        prescription:{role:'primary_strength',reps:scheme.rows[0].reps,rir:scheme.rows[0].rir,
                            restSeconds:180,progressionMethod:'double',strengthScheme:scheme}},
                    {slotId:'private-squat',exerciseId:'back_squat',sets:2,activeSeconds:40,setupSeconds:90,
                        prescription:{role:'secondary_strength',reps:[straight.topReps,straight.topReps],rir:straight.topRir,
                            restSeconds:180,progressionMethod:'double',straightCurve:straight}}]}]});
        }
    }
    assert.equal((await exportSharedCycle(p)).reason,'SPECIALIZED_SHARED_PRESCRIPTION_REVIEW_REQUIRED');
    const exported=await exportSharedCycle(p,'Specialized cycle',{includeSpecialized:true});
    assert.equal(exported.status,'program_cycle_share_ready',JSON.stringify(exported));
    assert.ok(exported.code.startsWith('PI5-'));assert.ok(!JSON.stringify(exported.payload).includes('private-'));
    assert.equal((await decodeSharedCycle(exported.code)).status,'shared_cycle_decoded');
    assert.equal((await decodeSharedCycle('PI4-'+exported.code.slice(4))).reason,'SHARED_CYCLE_FORMAT_MISMATCH');
    const q={...cycleRequest(exported.code),equipment:['barbell','bench','rack'],maximumSessionSeconds:3600};
    const compiled=await compileSharedCycleImport(q);
    assert.equal(compiled.status,'shared_program_compiled',JSON.stringify(compiled));
    const weeks=compiled.plan.weeks;assert.equal(weeks.length,5);
    for(const [i,w] of weeks.entries()){
        const original=p.weeks[i].sessions[0].exercises,actual=w.sessions[0].exercises;
        assert.deepEqual(actual[0].prescription.strengthScheme.rows,original[0].prescription.strengthScheme.rows);
        assert.deepEqual(actual[1].prescription.straightCurve,{...original[1].prescription.straightCurve,blockId:w.blockId});
        assert.equal(actual[0].prescription.strengthScheme.curve.blockId,w.blockId);
        assert.equal(actual[0].prescription.strengthScheme.curve.week,w.weekInBlock);
    }
    assert.equal(weeks.at(-1).sessions[0].exercises[0].prescription.strengthScheme.curve.stage,'taper');
    assert.equal(weeks.at(-1).sessions[0].exercises[1].prescription.straightCurve.topRir,10);
    const broken=structuredClone(p);broken.weeks[1].sessions[0].exercises[0].prescription.strengthScheme.curve.blockId='wrong';
    assert.equal((await exportSharedCycle(broken,'Bad curve',{includeSpecialized:true})).reason,'SPECIALIZED_SHARED_STRENGTH_REVIEW_REQUIRED');
    const incomplete=structuredClone(p);incomplete.weeks.pop();
    assert.equal((await exportSharedCycle(incomplete,'Incomplete taper',{includeSpecialized:true})).reason,'SPECIALIZED_SHARED_STRENGTH_REVIEW_REQUIRED');
    const initial={revision:0,plans:[],coachingReceipts:[],finishedWorkouts:[]};
    const review=await reviewPlanOperation(initial,q);
    assert.equal(review.status,'operation_review',JSON.stringify(review));
    const applied=await applyPlanOperation(initial,review,{accepted:true,fingerprint:review.approvalFingerprint});
    assert.equal(applied.status,'operation_applied_for_persistence',JSON.stringify(applied));
    const w=applied.workspace,plan=w.plans[0],today='2026-12-01',next=calendarToday(plan,today).next;
    const equipment=plan.weeks[0].sessions[0].exercises.map(e=>{
        const identity={slotId:e.slotId,exerciseId:e.exerciseId,gymId:'local',equipmentInstanceId:'rack',attachmentId:'none'};
        return {...identity,inventory:{kind:'grid',unit:'lb',minimum:5,maximum:300,increment:5},
            ...(e.prescription.strengthScheme?{strengthBasis:{approved:true,identity,unit:'lb',load:100,referenceReceiptId:null}}:{calibrationLoad:100})};
    });
    const started=startScheduledWorkout(w,{expectedWorkspaceRevision:w.revision,expectedPlanRevision:plan.revision,
        planId:plan.id,workoutId:'specialized-first',sessionId:next.id,today,issuedAt:Date.parse(today+'T15:00Z'),equipment});
    assert.equal(started.status,'training_ready',JSON.stringify(started));
    const rows=started.workspace.activeWorkout.rows.filter(r=>r.identity.exerciseId==='barbell_bench'&&r.kind==='working');
    assert.deepEqual(rows.map(r=>r.issuedTarget.strengthSetKind),['top','backoff','backoff']);
    assert.deepEqual(rows.map(r=>r.issuedTarget.load),[100,90,90]);
    assert.deepEqual(rows.map(r=>r.issuedTarget.reps),[5,6,6]);
    let active=started.workspace;const dates=['2026-12-01','2026-12-08','2026-12-15','2026-12-22','2026-12-29'],observed=[];
    for(const [i,date] of dates.entries()){
        if(i){
            const p=active.plans[0],next=calendarToday(p,date).next;
            const nextEquipment=equipment.map(({strengthBasis,calibrationLoad,...e})=>e);
            const issued=startScheduledWorkout(active,{expectedWorkspaceRevision:active.revision,expectedPlanRevision:p.revision,
                planId:p.id,workoutId:'specialized-'+(i+1),sessionId:next.id,today:date,
                issuedAt:Date.parse(date+'T15:00Z'),equipment:nextEquipment});
            assert.equal(issued.status,'training_ready',JSON.stringify(issued));active=issued.workspace;
        }
        const snapshot=structuredClone(active.finishedWorkouts),working=active.activeWorkout.rows.filter(r=>r.kind==='working');
        const bench=working.filter(r=>r.identity.exerciseId==='barbell_bench');
        assert.deepEqual(bench.map(r=>r.issuedTarget.strengthSetKind),['top','backoff','backoff']);
        assert.deepEqual(bench.map(r=>r.issuedTarget.reps),weeks[i].sessions[0].exercises[0].prescription.strengthScheme.rows.map(r=>r.reps[0]));
        observed.push(bench[0].issuedTarget.load);
        const apply=(type,extra={})=>{
            const s=active.activeWorkout,result=applyScheduledWorkoutEvent(active,{expectedWorkspaceRevision:active.revision,today:date,
                event:{id:s.workoutId+':'+(s.revision+1),workoutId:s.workoutId,expectedRevision:s.revision,type,
                    at:s.lastEventAt+1000,...extra}});
            assert.equal(result.status,'training_ready',JSON.stringify(result));active=result.workspace;
        };
        for(const row of active.activeWorkout.rows)apply('complete',{rowId:row.id,
            actual:{load:row.issuedTarget.load,reps:row.issuedTarget.reps,rir:row.issuedTarget.rir,unit:'lb'}});
        apply('finish');
        assert.equal(active.finishedWorkouts.length,i+1);assert.deepEqual(active.finishedWorkouts.slice(0,i),snapshot);
    }
    assert.ok(observed.at(-1)<observed.at(-2),'terminal taper must reduce top-set load');
    assert.ok(active.plans[0].weeks.every(w=>w.status==='completed'));
    assert.equal(active.coachingReceipts.length,10);
});


test('PI5 recovery weeks preserve explicit reduced effort and require an adjacent retained predecessor',async()=>{
    const p=cycleSource(),recovery=structuredClone(p.weeks.at(-1));
    Object.assign(recovery,{id:'private-recovery-week',absoluteWeek:4,weekInBlock:1,blockId:'private-recovery',phase:'recovery'});
    recovery.sessions[0].exercises.forEach(e=>{e.sets=2;e.prescription.rir=4;});
    p.weeks.push(recovery);
    const share=await exportSharedCycle(p,'With deload',{includeSpecialized:true});
    assert.equal(share.status,'program_cycle_share_ready',JSON.stringify(share));
    const compiled=await compileSharedCycleImport(cycleRequest(share.code));
    assert.equal(compiled.status,'shared_program_compiled',JSON.stringify(compiled));
    const last=compiled.plan.weeks.at(-1);
    assert.equal(last.phase,'recovery');assert.equal(last.weekInBlock,1);
    assert.deepEqual(last.sessions[0].exercises.map(e=>[e.sets,e.prescription.rir]),[[2,4],[2,4]]);
    const hard=structuredClone(p);hard.weeks.at(-1).sessions[0].exercises[0].prescription.rir=2;
    assert.equal((await exportSharedCycle(hard,'Hard deload',{includeSpecialized:true})).reason,'SHARED_RECOVERY_EFFORT_REVIEW_REQUIRED');
    const newSlot=structuredClone(p);const w=newSlot.weeks.at(-1),day=w.sessions[0],old=day.exercises[0].slotId;
    day.exercises[0].slotId='private-new-slot';day.executionGroups[0].optionIds=day.executionGroups[0].optionIds.map(id=>id===old?'private-new-slot':id);
    assert.equal((await exportSharedCycle(newSlot,'Uncalibrated deload',{includeSpecialized:true})).reason,'SHARED_RECOVERY_REQUIRES_PREDECESSOR');
});


test('PI5 portable amplifiers preserve canonical protocols, consent, timing and local adverse-exposure hold',async()=>{
    const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
    const {compileTechnique}=await import('./technique-policy.mjs');
    const def=EXERCISES.find(e=>e.id==='overhead_cable_triceps');
    const make=type=>{
        const p=structuredClone(source);p.kind='cycle';const w=p.weeks[0],s=w.sessions[0];
        s.exercises=[row('private-extension-slot',def.id)];delete s.executionGroups;
        w.protectedSlotIds=['private-extension-slot'];w.status='planned';
        const pr=s.exercises[0].prescription;
        const compiled=compileTechnique(def,pr.role,w.phase,'advanced',type);
        assert.equal(compiled.status,'technique_compiled',JSON.stringify(compiled));
        pr.advancedTechnique=compiled.proposal;pr.techniqueContext={source:'automatic',phase:w.phase,experience:'advanced'};
        const next=structuredClone(w);next.id='private-week-2';next.absoluteWeek=2;next.weekInBlock=2;p.weeks.push(next);
        return p;
    };
    const qFor=code=>({...cycleRequest(code),equipment:['cable'],allowAdvancedTechniques:true,techniqueExperience:'intermediate'});
    for(const type of ['myo_reps','drop_set','lengthened_partials']){
        const p=make(type),pr=p.weeks[0].sessions[0].exercises[0].prescription;
        const exported=await exportSharedCycle(p,'Portable extensions',{includeSpecialized:true});
        assert.equal(exported.status,'program_cycle_share_ready',JSON.stringify(exported));
        assert.ok(!JSON.stringify(exported.payload).includes('private-'));
        assert.equal((await compileSharedCycleImport(cycleRequest(exported.code))).reason,'EXPLICIT_RECIPIENT_TECHNIQUE_CONSENT_REQUIRED');
        const q=qFor(exported.code);
        assert.equal((await compileSharedCycleImport({...q,techniqueExperience:'novice'})).reason,'EXPLICIT_RECIPIENT_TECHNIQUE_CONSENT_REQUIRED');
        const compiled=await compileSharedCycleImport(q);
        assert.equal(compiled.status,'shared_program_compiled',JSON.stringify(compiled));
        const imported=compiled.plan.weeks[0].sessions[0].exercises[0].prescription;
        assert.deepEqual(imported.advancedTechnique,pr.advancedTechnique);
        assert.deepEqual(imported.techniqueContext,{source:'automatic',phase:'hypertrophy_accumulation',experience:'intermediate'});
        assert.equal(compiled.summary[0].extensionSeconds,pr.advancedTechnique.extraSeconds);
        assert.equal(compiled.summary[0].estimatedSeconds,750+pr.advancedTechnique.extraSeconds);
        assert.equal((await compileSharedCycleImport({...q,maximumSessionSeconds:750})).reason,'SHARED_SESSION_EXCEEDS_REVIEWED_TIME');
        const tampered=structuredClone(p);
        tampered.weeks[0].sessions[0].exercises[0].prescription.advancedTechnique.stages[0].loadPermille=900;
        assert.equal((await exportSharedCycle(tampered,'Tampered',{includeSpecialized:true})).reason,'SPECIALIZED_SHARED_TECHNIQUE_REVIEW_REQUIRED');
    }
    const exported=await exportSharedCycle(make('myo_reps'),'Local hold',{includeSpecialized:true});
    const initial={revision:0,plans:[],coachingReceipts:[],finishedWorkouts:[]};
    const review=await reviewPlanOperation(initial,qFor(exported.code));
    assert.equal(review.status,'operation_review',JSON.stringify(review));
    const applied=await applyPlanOperation(initial,review,{accepted:true,fingerprint:review.approvalFingerprint});
    assert.equal(applied.status,'operation_applied_for_persistence',JSON.stringify(applied));
    let w=applied.workspace;
    const start=(today,id,calibrate)=>{
        const p=w.plans[0],next=calendarToday(p,today).next,e=p.weeks.find(x=>x.id===next.weekId).sessions[0].exercises[0];
        return startScheduledWorkout(w,{expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,planId:p.id,
            workoutId:id,sessionId:next.id,today,issuedAt:Date.parse(today+'T15:00Z'),
            equipment:[{slotId:e.slotId,gymId:'local-gym',equipmentInstanceId:'local-cable',attachmentId:'none',
                inventory:{kind:'grid',unit:'lb',minimum:5,maximum:100,increment:2.5},...(calibrate?{calibrationLoad:40}:{})}]});
    };
    const issued=start('2026-12-01','portable-amplifier-first',true);
    assert.equal(issued.status,'training_ready',JSON.stringify(issued));w=issued.workspace;
    const event=(type,extra={})=>{
        const s=w.activeWorkout,r=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today:'2026-12-01',
            event:{id:s.workoutId+':'+(s.revision+1),workoutId:s.workoutId,expectedRevision:s.revision,type,at:s.lastEventAt+1000,...extra}});
        assert.equal(r.status,'training_ready',JSON.stringify(r));w=r.workspace;
    };
    const work=w.activeWorkout.rows.filter(r=>r.kind==='working');
    for(const r of work)event('complete',{rowId:r.id,actual:{load:40,reps:12,rir:2,unit:'lb'}});
    const extensions=w.activeWorkout.rows.filter(r=>r.kind==='extension');
    assert.equal(extensions.length,3);assert.ok(extensions.every(r=>r.issuedTarget.load===40&&r.baseRowId===work.at(-1).id));
    event('complete',{rowId:extensions[0].id,actual:{load:40,reps:2,rir:0,unit:'lb'}});
    assert.ok(w.activeWorkout.rows.filter(r=>r.kind==='extension').slice(1).every(r=>r.status==='skipped'));
    event('finish');
    const next=start('2026-12-08','portable-amplifier-next',false);
    assert.equal(next.status,'training_ready',JSON.stringify(next));
    const exercise=next.workspace.activeWorkout.issuance.exercises[0];
    assert.equal(exercise.amplifierHold?.reason,'ADVERSE_PREVIOUS_EXTENSION');
    assert.equal(exercise.technique,undefined);
    assert.ok(next.workspace.activeWorkout.rows.filter(r=>r.kind==='working').every(r=>r.issuedTarget.load===40));
    assert.deepEqual(next.workspace.finishedWorkouts,w.finishedWorkouts);
});


test('PI5 percentage sharing preserves a complete 5/3/1 wave and requires a fresh local registered training max',async()=>{
    const {compilePercentagePrescription}=await import('./percentage-prescription.mjs');
    const p={id:'private-wave',kind:'cycle',revision:1,policyVersion:'rewrite-v1',preferences:{},weeks:[]};
    for(let n=1;n<=4;n++){
        const protocol=compilePercentagePrescription({scheme:'531',blockId:'private-block',week:n,weeks:4,phase:'strength_accumulation'});
        const reps=protocol.rows.map(r=>r.reps);
        p.weeks.push({id:'private-week-'+n,absoluteWeek:n,weekInBlock:n,blockId:'private-block',phase:protocol.phase,status:'planned',
            protectedSlotIds:[],sessions:[{dayId:'private-day',exercises:[{slotId:'private-bench',exerciseId:'barbell_bench',
                sets:protocol.rows.length,activeSeconds:40,setupSeconds:90,prescription:{role:'primary_strength',reps:[Math.min(...reps),Math.max(...reps)],
                    rir:Math.min(...protocol.rows.map(r=>r.rir)),restSeconds:180,progressionMethod:'percentage',loadingMode:'external_load',
                    progressionSelection:{status:'method_selected',method:'percentage',source:'manual',reason:'AUTHORED_PERCENTAGE_PROTOCOL'},
                    percentageProtocol:protocol}}]}]});
    }
    p.trainingMaxBases=[{approved:true,planId:p.id,blockId:'private-block',kind:'training_max',
        identity:{exerciseId:'barbell_bench',slotId:'private-bench',gymId:'private-gym',equipmentInstanceId:'private-rack',attachmentId:'none'},
        revision:'private-revision',approvedAt:1000,load:237.5,unit:'lb'}];
    const share=await exportSharedCycle(p,'Portable wave',{includeSpecialized:true});
    assert.equal(share.status,'program_cycle_share_ready',JSON.stringify(share));
    assert.ok(!JSON.stringify(share.payload).includes('private-'));
    assert.ok(!JSON.stringify(share.payload).includes('237.5'));
    const q={...cycleRequest(share.code),equipment:['barbell','bench','rack'],maximumSessionSeconds:3600};
    assert.equal((await compileSharedCycleImport(q)).reason,'EXPLICIT_RECIPIENT_PERCENTAGE_CONSENT_REQUIRED');
    const request={...q,allowPercentageProtocols:true};
    const compiled=await compileSharedCycleImport(request);
    assert.equal(compiled.status,'shared_program_compiled',JSON.stringify(compiled));
    assert.deepEqual(compiled.plan.trainingMaxBases,[]);
    const weeks=compiled.plan.weeks;
    assert.deepEqual(weeks.map(w=>w.sessions[0].exercises[0].prescription.percentageProtocol.rows),
        p.weeks.map(w=>w.sessions[0].exercises[0].prescription.percentageProtocol.rows));
    assert.equal(weeks[3].sessions[0].exercises[0].prescription.percentageProtocol.deload,true);
    const changed=structuredClone(p);changed.weeks[1].sessions[0].exercises[0].prescription.percentageProtocol.rows[0].permille=999;
    assert.equal((await exportSharedCycle(changed,'Bad table',{includeSpecialized:true})).reason,'SPECIALIZED_SHARED_PERCENTAGE_REVIEW_REQUIRED');
    const initial={revision:0,plans:[],coachingReceipts:[],finishedWorkouts:[]};
    // UI-79: explicit recipient consent belongs to the actual screen
    // session; accepting an import preview is not implicit consent.
    const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
    const {createBrowserTrainingController}=await import('./browser-training-controller.mjs');
    let branch=structuredClone(initial),serial=0,writes=0;
    const store={read:async()=>structuredClone(branch),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==branch.revision||expected.fingerprint!==await fingerprint(branch))return false;
        branch=structuredClone(next);writes++;return true;
    }};
    const screen=createTrainingScreenSession(createBrowserTrainingController(store),{today:()=> '2026-12-01',
        clock:()=>({wallMs:Date.parse('2026-12-01T15:00Z'),elapsedMs:0,timebaseId:'portable-percentage-screen'}),
        newId:()=> 'portable-screen-'+(++serial)});
    await screen.read();
    const shareRequest={workspaceRevision:initial.revision,code:share.code,equipment:q.equipment,allowBodyweight:q.allowBodyweight,
        allowSupersets:q.allowSupersets,includeWarmups:q.includeWarmups,maximumSessionSeconds:q.maximumSessionSeconds};
    for(const choice of [undefined,false,'true']){
        const refused=await screen.reviewProgramShare({...shareRequest,allowPercentageProtocols:choice});
        assert.equal(refused.reason,'EXPLICIT_RECIPIENT_PERCENTAGE_CONSENT_REQUIRED');
    }
    assert.equal(writes,0);assert.deepEqual(branch,initial);
    const consent=await screen.reviewProgramShare({...shareRequest,allowPercentageProtocols:true});
    assert.equal(consent.status,'operation_review',JSON.stringify(consent).slice(0,3000));assert.equal(writes,0);
    assert.deepEqual(consent.proposal.plan.trainingMaxBases,[]);
    assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:consent.approvalFingerprint})).status,'transaction_committed');
    assert.equal(writes,1);assert.deepEqual(branch.plans[0].trainingMaxBases,[]);
    console.log('M3E_SHARED_PERCENTAGE_SCREEN_CONSENT',JSON.stringify({omittedFalseMalformedRefused:true,explicitTrueReviewed:true,
        noWriteBeforeApproval:true,oneCommit:true,noImportedTrainingMax:true}));
    const review=await reviewPlanOperation(initial,request);
    assert.equal(review.status,'operation_review',JSON.stringify(review));
    const applied=await applyPlanOperation(initial,review,{accepted:true,fingerprint:review.approvalFingerprint});
    assert.equal(applied.status,'operation_applied_for_persistence',JSON.stringify(applied));
    let w=applied.workspace;
    const identity={exerciseId:'barbell_bench',slotId:weeks[0].sessions[0].exercises[0].slotId,gymId:'recipient-gym',
        equipmentInstanceId:'recipient-rack',attachmentId:'none'};
    const inventory={kind:'grid',unit:'lb',minimum:5,maximum:300,increment:5};
    const start=(date,n)=>{
        const plan=w.plans[0],next=calendarToday(plan,date).next;
        return startScheduledWorkout(w,{expectedWorkspaceRevision:w.revision,expectedPlanRevision:plan.revision,planId:plan.id,
            workoutId:'portable-wave-'+n,sessionId:next.id,today:date,issuedAt:Date.parse(date+'T15:00Z'),equipment:[{...identity,inventory}]});
    };
    assert.equal(start('2026-12-01',1).reason,'REGISTERED_TRAINING_MAX_REQUIRED');
    const tm=await reviewPlanOperation(w,{operation:'configure_training_max',sourcePlanId:w.plans[0].id,expectedPlanRevision:w.plans[0].revision,
        expectedWorkspaceRevision:w.revision,targetPolicyVersion:'rewrite-v1',trainingMax:{action:'initialize',blockId:weeks[0].blockId,
            revision:'local-basis',asOf:Date.parse('2026-12-01T14:00Z'),identity,load:200,unit:'lb',inventory}});
    assert.equal(tm.status,'operation_review',JSON.stringify(tm));
    const saved=await applyPlanOperation(w,tm,{accepted:true,fingerprint:tm.approvalFingerprint});
    assert.equal(saved.status,'operation_applied_for_persistence',JSON.stringify(saved));w=saved.workspace;
    const dates=['2026-12-01','2026-12-08','2026-12-15','2026-12-22'];
    const tops=[];
    for(const [i,date] of dates.entries()){
        const issued=start(date,i+1);
        assert.equal(issued.status,'training_ready',JSON.stringify(issued));w=issued.workspace;
        const rows=w.activeWorkout.rows.filter(r=>r.kind==='working');
        tops.push(rows.at(-1).issuedTarget.load);
        const apply=(type,extra={})=>{
            const s=w.activeWorkout,result=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today:date,
                event:{id:s.workoutId+':'+(s.revision+1),workoutId:s.workoutId,type,expectedRevision:s.revision,at:s.lastEventAt+1000,...extra}});
            assert.equal(result.status,'training_ready',JSON.stringify(result));w=result.workspace;
        };
        for(const row of w.activeWorkout.rows)apply('complete',{rowId:row.id,actual:{load:row.issuedTarget.load,reps:row.issuedTarget.reps,rir:row.issuedTarget.rir,unit:'lb'}});
        apply('finish');
    }
    assert.deepEqual(tops,[170,180,190,120]);
    assert.equal(w.finishedWorkouts.length,4);assert.ok(w.plans[0].weeks.every(w=>w.status==='completed'));
});

test('shared unequal sequential pair retains same-muscle order and independent actual progression',async()=>{
    const p=structuredClone(source),s=p.weeks[0].sessions[0];
    s.exercises[1].exerciseId='hammer';s.exercises[1].sets=1;s.exercises[1].prescription.reps=[10,15];
    const exported=await exportSharedWeek(p,p.weeks[0].id,'Unequal sequential curls');
    assert.equal(exported.status,'program_share_ready',JSON.stringify(exported));
    const initial={revision:0,plans:[p],history:[{id:'local-only-history'}],coachingReceipts:[],finishedWorkouts:[]};
    const review=await reviewPlanOperation(initial,request(exported.code));
    assert.equal(review.status,'operation_review',JSON.stringify(review));
    const applied=await applyPlanOperation(initial,review,{accepted:true,fingerprint:review.approvalFingerprint});
    assert.equal(applied.status,'operation_applied_for_persistence',JSON.stringify(applied));
    let w=applied.workspace;
    const issue=(date,id,first)=>{
        const plan=w.plans.find(p=>p.id==='imported'),session=calendarToday(plan,date).next;
        const out=startScheduledWorkout(w,{expectedWorkspaceRevision:w.revision,expectedPlanRevision:plan.revision,
            planId:plan.id,workoutId:id,sessionId:session.id,today:date,issuedAt:Date.parse(date+'T15:00Z'),
            equipment:plan.weeks[0].sessions[0].exercises.map((e,i)=>({slotId:e.slotId,gymId:'local-gym',
                equipmentInstanceId:'local-'+i,attachmentId:'none',inventory:{kind:'grid',unit:'lb',minimum:5,maximum:100,increment:2.5},
                ...(first?{calibrationLoad:i?40:25}:{})}))});
        assert.equal(out.status,'training_ready',JSON.stringify(out));w=out.workspace;
    };
    issue('2026-12-01','unequal-first',true);
    const rows=w.activeWorkout.rows;
    assert.deepEqual(rows.map(r=>r.identity.exerciseId),['db_curl','db_curl','db_curl','hammer']);
    assert.deepEqual(rows.map(r=>r.issuedTarget.load),[25,25,25,40]);
    const event=(type,extra={})=>{
        const a=w.activeWorkout,r=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today:'2026-12-01',
            event:{id:a.workoutId+':'+(a.revision+1),workoutId:a.workoutId,expectedRevision:a.revision,type,at:a.lastEventAt+1000,...extra}});
        assert.equal(r.status,'training_ready',JSON.stringify(r));w=r.workspace;
    };
    for(const row of rows)event('complete',{rowId:row.id,actual:{load:row.issuedTarget.load,reps:row.identity.exerciseId==='db_curl'?12:11,rir:2,unit:'lb'}});
    event('finish');assert.equal(w.coachingReceipts.length,2);
    assert.deepEqual(w.coachingReceipts.map(r=>r.plannedWorkingSets),[3,1]);
    issue('2026-12-08','unequal-next',false);
    assert.deepEqual(w.activeWorkout.rows.map(r=>r.issuedTarget.load),[27.5,27.5,27.5,40]);
    assert.deepEqual(w.plans[0],p);assert.deepEqual(w.history,initial.history);
    console.log('SHARED_UNEQUAL_SEQUENTIAL_PROGRESSION',JSON.stringify({sets:[3,1],nextLoads:[27.5,40],receipts:2,sourceUnchanged:true}));
});
test('ordinary strength sequential pair shares without granting a superset time discount',async()=>{
    const p=structuredClone(source),s=p.weeks[0].sessions[0];
    s.exercises[0]={...s.exercises[0],exerciseId:'barbell_bench',setupSeconds:420,
        prescription:{...s.exercises[0].prescription,role:'primary_strength',reps:[5,8],restSeconds:180}};
    const out=await exportSharedWeek(p,p.weeks[0].id,'Bench then triceps');
    assert.equal(out.status,'program_share_ready',JSON.stringify(out));
    const imported=await compileSharedProgramImport({...request(out.code),equipment:['barbell','bench','rack','cable'],
        includeWarmups:true,maximumSessionSeconds:2400});
    assert.equal(imported.status,'shared_program_compiled',JSON.stringify(imported));
    const session=imported.plan.weeks[0].sessions[0];
    assert.equal(session.executionGroups[0].schedule,null);
    assert.equal(session.exercises[0].prescription.role,'primary_strength');
    assert.equal(session.exercises[0].prescription.restSeconds,180);
    assert.equal(imported.summary[0].workingSets,6);
});


test('portable week and cycle preserve canonical day intent and report all unavailable movements without substitutions',async()=>{
    const p=structuredClone(source);p.weeks[0].sessions[0].intent='shoulders_arms';
    p.weeks[0].sessions[0].label='Arms';
    const shared=await exportSharedWeek(p,p.weeks[0].id,'Portable intent');
    assert.equal(shared.status,'program_share_ready');assert.equal(shared.payload.sessions[0].intent,'shoulders_arms');
    const refusal=await compileSharedProgramImport({...request(shared.code),equipment:[]});
    assert.equal(refusal.reason,'SHARED_EXERCISE_UNAVAILABLE');
    assert.deepEqual(refusal.unavailableExerciseIds,['db_curl','overhead_cable_triceps']);
    assert.equal(refusal.unavailableExercises.length,2);
    const accepted=await compileSharedProgramImport(request(shared.code));
    assert.equal(accepted.status,'shared_program_compiled');
    assert.ok(accepted.plan.weeks.every(w=>w.sessions[0].intent==='shoulders_arms'&&w.sessions[0].label==='Arms'));
    const cycle=cycleSource();
    for(const w of cycle.weeks)for(const d of w.sessions)d.intent='upper';
    const code=await exportSharedCycle(cycle,'Portable cycle intent');
    assert.equal(code.status,'program_cycle_share_ready');
    const blocked=await compileSharedCycleImport({...cycleRequest(code.code),equipment:[]});
    assert.equal(blocked.reason,'SHARED_EXERCISE_UNAVAILABLE');
    const all=code.payload.weeks.flatMap(w=>w.week.sessions.flatMap(d=>d.exercises.map(e=>e.exerciseId)));
    assert.deepEqual(blocked.unavailableExerciseIds,[...new Set(all)]);
    assert.equal(blocked.unavailableExercises.reduce((n,e)=>n+e.occurrences.length,0),all.length);
    const result=await compileSharedCycleImport(cycleRequest(code.code));
    assert.equal(result.status,'shared_program_compiled',JSON.stringify(result).slice(0,2000));
    assert.ok(result.plan.weeks.every(w=>w.sessions.every(d=>d.intent==='upper')));
    const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
    const {createBrowserTrainingController}=await import('./browser-training-controller.mjs');
    const initial={revision:0,plans:[],coachingReceipts:[],finishedWorkouts:[]};let serial=0,writes=0;
    const screen=createTrainingScreenSession(createBrowserTrainingController({
        read:async()=>structuredClone(initial),compareAndSwap:async()=>{writes++;return false;}
    }),{today:()=> '2026-12-01',clock:()=>({wallMs:Date.parse('2026-12-01T15:00Z'),elapsedMs:0,timebaseId:'share-unavailable'}),
        newId:()=> 'share-unavailable-'+(++serial)});
    await screen.read();
    for(const [q,expected] of [[request(shared.code),refusal],[cycleRequest(code.code),blocked]]){
        const reviewed=await screen.reviewProgramShare({workspaceRevision:0,code:q.code,repeatWeeks:q.repeatWeeks,
            equipment:[],allowBodyweight:q.allowBodyweight,allowSupersets:q.allowSupersets,
            includeWarmups:q.includeWarmups,maximumSessionSeconds:q.maximumSessionSeconds});
        assert.equal(reviewed.reason,'SHARED_EXERCISE_UNAVAILABLE');
        assert.deepEqual(reviewed.unavailableExerciseIds,expected.unavailableExerciseIds);
        assert.deepEqual(reviewed.unavailableExercises,expected.unavailableExercises);
        assert.equal(reviewed.detail,expected.detail);
        assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:'forged'})).reason,'EXACT_PLAN_SETTINGS_APPROVAL_REQUIRED');
    }
    assert.equal(writes,0);
    console.log('M3E_UI81_SHARE_UNAVAILABLE_SCREEN',JSON.stringify({week:true,cycle:true,allOccurrences:true,noWrites:true}));
    console.log('M3E_SHARED_PORTABLE_INTENT_AND_UNAVAILABLE',JSON.stringify({week:true,cycle:true,allUnavailable:true,noSubstitutions:true,canonicalIntent:true}));
});
