import test from 'node:test';
import assert from 'node:assert/strict';
import {compilePercentagePrescription} from './percentage-prescription.mjs';
import {reviewTrainingMax} from './training-max.mjs';
import {restoreWorkout} from './session-runtime.mjs';
import {reviewPlanOperation,applyPlanOperation} from './plan-operations.mjs';
import {initializeCalendar,calendarToday} from './training-calendar.mjs';
import {startScheduledWorkout,applyScheduledWorkoutEvent,applyClockedScheduledTraining,reviewScheduledClockRecovery} from './scheduled-workout.mjs';
const identity={exerciseId:'barbell_bench',slotId:'upper:bench',gymId:'g',equipmentInstanceId:'bar',attachmentId:'none'};
const inventory={kind:'grid',unit:'lb',minimum:45,maximum:400,increment:5};
function setup(){
    const p={id:'p',revision:1,policyVersion:'v1',preferences:{includeWarmups:false},trainingMaxBases:[],
        weeks:Array.from({length:8},(_,i)=>{
            const blockId=i<4?'s1':'s2',week=i%4+1;
            const protocol=compilePercentagePrescription({scheme:'531',blockId,week,weeks:4,phase:'strength_accumulation'});
            return {id:'p:week:'+(i+1),absoluteWeek:i+1,weekInBlock:week,blockId,phase:'strength_accumulation',
                status:'planned',protectedSlotIds:[],sessions:[{dayId:'upper',exercises:[{
                    slotId:identity.slotId,exerciseId:identity.exerciseId,sets:3,activeSeconds:35,setupSeconds:405,
                    prescription:{role:'primary_strength',reps:[1,5],rir:2,restSeconds:240,loadingMode:'external_load',
                        progressionMethod:'percentage',progressionSelection:{source:'manual',reason:'AUTHORED_PERCENTAGE_PROTOCOL'},
                        percentageProtocol:protocol}}]}]};
        })};
    p.calendar=initializeCalendar(p).calendar;
    return {revision:0,plans:[p]};
}
const initial={action:'initialize',identity,blockId:'s1',revision:'tm1',load:250,unit:'lb',asOf:Date.parse('2026-12-01T12:00Z')};
const advance={action:'advance',identity,blockId:'s2',predecessorBlockId:'s1',revision:'tm2',increment:5,unit:'lb',
    asOf:Date.parse('2026-12-28T12:00Z')};
const op=(w,trainingMax)=>({operation:'configure_training_max',sourcePlanId:'p',targetPolicyVersion:'v1',
    expectedWorkspaceRevision:w.revision,expectedPlanRevision:w.plans[0].revision,trainingMax});
async function bind(w,request){
    const r=await reviewPlanOperation(w,op(w,request));assert.equal(r.status,'operation_review',JSON.stringify(r));
    const a=await applyPlanOperation(w,r,{accepted:true,fingerprint:r.approvalFingerprint});
    assert.equal(a.status,'operation_applied_for_persistence',JSON.stringify(a));return a.workspace;
}
function start(w,i){
    const today=['2026-12-01','2026-12-08','2026-12-15','2026-12-22','2026-12-29'][i];
    const p=w.plans[0];
    return {expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,planId:p.id,
        sessionId:calendarToday(p,today).next.id,workoutId:'tm-'+i,today,issuedAt:Date.parse(today+'T15:00Z'),
        equipment:[{slotId:identity.slotId,gymId:'g',equipmentInstanceId:'bar',attachmentId:'none',inventory}]};
}
function finish(w,req,extra,interrupted=false){
    const apply=(type,more={})=>{
        const s=w.activeWorkout,anchor=w.workoutClockAnchor;
        const command={expectedWorkspaceRevision:w.revision,today:req.today,
            event:{id:'e'+s.revision,type,workoutId:s.workoutId,expectedRevision:s.revision,at:s.lastEventAt+1000,...more}};
        const r=anchor?applyClockedScheduledTraining(w,{...command,clockSample:{wallMs:anchor.wallMs+1000,
            elapsedMs:anchor.elapsedMs+1000,timebaseId:anchor.timebaseId}},'event'):applyScheduledWorkoutEvent(w,command);
        assert.equal(r.status,'training_ready',JSON.stringify(r));w=r.workspace;
    };
    for(const [i,row] of w.activeWorkout.rows.entries()){
        if(interrupted&&i===1){
            const s=w.activeWorkout,sample={wallMs:s.lastEventAt+10000,elapsedMs:1000,timebaseId:'new-boot'};
            const q=reviewScheduledClockRecovery(w,sample,'restart_remaining');
            assert.equal(q.status,'workout_clock_recovery_review');
            const result=applyClockedScheduledTraining(w,{expectedWorkspaceRevision:w.revision,today:req.today,clockSample:sample,
                event:{id:'recover',type:'recover_clock',workoutId:s.workoutId,expectedRevision:s.revision,at:q.at,
                    approved:true,recovery:q}},'event');
            assert.equal(result.status,'training_ready',JSON.stringify(result));w=result.workspace;
        }
        apply('complete',{rowId:row.id,actual:{load:row.target.load,
            reps:row.target.reps+(row.position===3&&row.target.amrap?extra:0),rir:row.target.rir,unit:'lb'}});
    }
    apply('finish');return w;
}
async function run(extra,interruptWeek=-1,count=4){
    let w=await bind(setup(),initial);
    for(let i=0;i<count;i++){
        const req=start(w,i),s=startScheduledWorkout(w,req);
        assert.equal(s.status,'training_ready',JSON.stringify(s));w=finish(s.workspace,req,extra,i===interruptWeek);
    }
    return w;
}
test('registered training max cannot be injected, replaced, or advanced before prior block completion',async()=>{
    const w=setup();assert.equal(startScheduledWorkout(w,start(w,0)).reason,'REGISTERED_TRAINING_MAX_REQUIRED');
    const a=await bind(w,initial);
    assert.equal(a.plans[0].trainingMaxBases[0].load,250);
    assert.deepEqual(a.plans[0].weeks,w.plans[0].weeks);
    const req=start(a,0);req.equipment[0].percentageBasis={...a.plans[0].trainingMaxBases[0],load:300};
    assert.equal(startScheduledWorkout(a,req).reason,'REGISTERED_TRAINING_MAX_REQUIRED');
    assert.equal(reviewTrainingMax({workspace:a,plan:a.plans[0],request:advance}).reason,'COMPATIBLE_COMPLETED_MAIN_LIFT_BLOCK_REQUIRED');
    assert.equal(reviewTrainingMax({workspace:a,plan:a.plans[0],request:{...initial,blockId:'s2'}}).reason,'PRIOR_PERCENTAGE_BLOCK_REQUIRES_ADVANCEMENT_REVIEW');
});
test('actual two-block training max review advances only when multiple productive results support the step',async()=>{
    const strong=await run(4),steady=await run(0);
    const r=reviewTrainingMax({workspace:strong,plan:strong.plans[0],request:advance});
    assert.equal(r.status,'training_max_review',JSON.stringify(r));
    assert.equal(r.basis.load,255);assert.equal(r.evidence.reason,'TRAINING_MAX_EARNED_INCREMENT');
    assert.equal(r.evidence.samples[3].estimated1RM,null);
    const hold=reviewTrainingMax({workspace:steady,plan:steady.plans[0],request:advance});
    assert.equal(hold.basis.load,250);assert.equal(hold.evidence.reason,'TRAINING_MAX_HOLD_CAPACITY');
    const a=await bind(strong,advance);
    assert.equal(a.plans[0].trainingMaxBases.length,2);
    const s=startScheduledWorkout(a,start(a,4));assert.equal(s.status,'training_ready',JSON.stringify(s));
    assert.deepEqual(s.workspace.activeWorkout.rows.map(r=>r.target.load),[165,190,215]);
    assert.deepEqual(a.plans[0].weeks,strong.plans[0].weeks);
    const bad={...strong,finishedWorkouts:strong.finishedWorkouts.slice(0,3)};
    assert.equal(reviewTrainingMax({workspace:bad,plan:bad.plans[0],request:advance}).reason,'EXACT_COMPLETED_PROTOCOL_REPLAY_REQUIRED');
    const stale={...advance,asOf:Date.parse('2027-03-01T12:00Z')};
    assert.equal(reviewTrainingMax({workspace:strong,plan:strong.plans[0],request:stale}).reason,'STALE_OR_INCOMPATIBLE_TRAINING_MAX');
    console.log('TRAINING_MAX_RENEWAL',JSON.stringify({previous:250,earned:r.basis.load,held:hold.basis.load,
        supported:r.evidence.supportedTrainingMax,next:s.workspace.activeWorkout.rows.map(r=>r.target.load)}));
});

test('interrupted percentage exposure preserves fixed subsequent weeks but cannot authorize higher training max',async()=>{
    const w=await run(4,1);
    assert.equal(w.finishedWorkouts.length,4);
    assert.ok(w.coachingReceipts.every(r=>r.sets.every(s=>s.status==='performed')));
    assert.equal(w.plans[0].trainingMaxBases[0].load,250);
    const reviewed=reviewTrainingMax({workspace:w,plan:w.plans[0],request:advance});
    assert.equal(reviewed.status,'training_max_review',JSON.stringify(reviewed));
    assert.equal(reviewed.evidence.reason,'TRAINING_MAX_HOLD_CLOCK_INTERRUPTION');
    assert.equal(reviewed.basis.load,250);
    assert.equal(reviewed.evidence.supportedTrainingMax,null);
    assert.deepEqual(reviewed.evidence.clockInterruptedWorkoutIds,['tm-1']);
    assert.equal(reviewed.evidence.samples[1].numerator,null);
    const next=await bind(w,advance);
    assert.equal(next.plans[0].trainingMaxBases.length,2);
    assert.equal(next.plans[0].trainingMaxBases[1].load,250);
    assert.deepEqual(next.coachingReceipts,w.coachingReceipts);
    const issued=startScheduledWorkout(next,start(next,4));
    assert.equal(issued.status,'training_ready',JSON.stringify(issued));
    assert.deepEqual(issued.workspace.activeWorkout.rows.map(r=>r.target.load),[160,185,210]);
    assert.equal(w.plans[0].trainingMaxBases.length,1);
});

test('latest registered unshared percentage actual correction preserves basis and recomputes next block evidence',async()=>{
    const w=await run(4,-1,3),before=structuredClone(w),snapshot=w.finishedWorkouts.at(-1),row=snapshot.rows.at(-1);
    const request={expectedWorkspaceRevision:w.revision,event:{id:'correct-percent-actual',workoutId:snapshot.workoutId,
        type:'correct_finished_actual',expectedRevision:snapshot.revision,at:snapshot.lastEventAt+1000,
        rowId:row.id,before:structuredClone(row.actual),actual:{...row.actual,reps:1}}};
    assert.equal(row.issuedTarget.amrap,true);
    assert.equal(row.actual.reps,5);
    const r=applyScheduledWorkoutEvent(w,request);
    assert.equal(r.status,'training_ready',JSON.stringify(r));
    assert.deepEqual(w,before);
    assert.deepEqual(r.workspace.plans,w.plans);
    assert.equal(r.correction.notifyNewPR,false);
    const saved=JSON.parse(JSON.stringify(r.workspace)),fixed=saved.finishedWorkouts.at(-1);
    assert.deepEqual(restoreWorkout(fixed).state,fixed);
    assert.deepEqual(fixed.issuance,snapshot.issuance);
    assert.equal(fixed.rows.at(-1).completedAt,row.completedAt);
    assert.equal(fixed.rows.at(-1).actual.reps,1);
    const receipt=saved.coachingReceipts.at(-1);
    assert.equal(receipt.percentageBasis.load,250);
    assert.equal(receipt.sets.at(-1).issuedReps,1);
    assert.equal(receipt.sets.at(-1).reps,1);
    assert.equal(receipt.sets.at(-1).nonComparable,true);
    assert.equal(applyScheduledWorkoutEvent(saved,request).reason,'ALREADY_APPLIED');
    const nextReq=start(saved,3),s=startScheduledWorkout(saved,nextReq);
    assert.equal(s.status,'training_ready',JSON.stringify(s));
    assert.deepEqual(s.workspace.activeWorkout.rows.map(r=>r.target.load),[100,125,150]);
    const completed=finish(s.workspace,nextReq,0);
    const reviewed=reviewTrainingMax({workspace:completed,plan:completed.plans[0],request:advance});
    assert.equal(reviewed.status,'training_max_review',JSON.stringify(reviewed));
    assert.equal(reviewed.basis.load,250);
    assert.equal(reviewed.evidence.reason,'TRAINING_MAX_HOLD_CAPACITY');
    const approved=await bind(completed,advance);
    const deload=approved.finishedWorkouts.at(-1),last=deload.rows.at(-1);
    const blocked=applyScheduledWorkoutEvent(approved,{expectedWorkspaceRevision:approved.revision,
        event:{id:'correct-after-advance',type:'correct_finished_actual',workoutId:deload.workoutId,
            expectedRevision:deload.revision,at:Date.parse('2026-12-28T13:00Z'),
            rowId:last.id,before:structuredClone(last.actual),actual:{...last.actual,reps:last.actual.reps+1}}});
    assert.equal(blocked.reason,'HISTORY_TRAINING_MAX_REVIEW_REQUIRED');
});

test('registered percentage issuance verifies older known block receipts as well as the latest',async()=>{
    const w=await run(4,-1,2),control=startScheduledWorkout(w,start(w,2));
    assert.equal(control.status,'training_ready',JSON.stringify(control));
    for(const index of [0,1]){
        const corrupt=structuredClone(w);
        corrupt.coachingReceipts[index].sets.at(-1).reps+=1;
        const refused=startScheduledWorkout(corrupt,start(corrupt,2));
        assert.equal(refused.reason,'KNOWN_WORKOUT_RECEIPT_REPAIR_REQUIRED',JSON.stringify(refused));
    }
    const missing=structuredClone(w);missing.coachingReceipts.shift();
    assert.equal(startScheduledWorkout(missing,start(missing,2)).reason,'PERCENTAGE_LOAD_REVIEW_REQUIRED');
    assert.deepEqual(startScheduledWorkout(w,start(w,2)).workspace.activeWorkout.rows,control.workspace.activeWorkout.rows);
});


test('initial unissued percentage block can rebind to a different registered machine only by exact reviewed approval',async()=>{
    const {reviewGymRegistryUpdate,applyGymRegistryUpdate,reviewGymBinding}=await import('./gym-registry.mjs');
    const {reviewInitialPercentageEquipmentRebind}=await import('./training-max.mjs');
    const original=setup(),gym={id:'g',label:'Gym',active:true,equipment:['barbell'],stocks:[
        {id:'a',label:'Original',inventory},{id:'b',label:'Destination',inventory:{kind:'grid',unit:'lb',minimum:45,maximum:350,increment:5}}],
        movements:[{exerciseId:identity.exerciseId,defaultId:'bar',variants:[
            {id:'bar',label:'Bar A',active:true,stockId:'a',attachments:['none'],defaultAttachmentId:'none'},
            {id:'bar-b',label:'Bar B',active:true,stockId:'b',attachments:['none'],defaultAttachmentId:'none'}]}]};
    const gr={operationId:'percentage-gyms',expectedWorkspaceRevision:0,expectedRegistryRevision:0,defaultGymId:'g',gyms:[gym]};
    const review=await reviewGymRegistryUpdate(original,gr);
    const registered=(await applyGymRegistryUpdate(original,{request:gr,review,approval:{accepted:true,fingerprint:review.approvalFingerprint}})).workspace;
    const w=await bind(registered,initial),dest={...identity,equipmentInstanceId:'bar-b'};
    const request={identity:dest,blockId:'s1',expectedBasisRevision:'tm1',revision:'tm-b',load:200,unit:'lb',asOf:initial.asOf+1000};
    const before=structuredClone(w),q={operation:'rebind_percentage_equipment',sourcePlanId:'p',targetPolicyVersion:'v1',
        expectedWorkspaceRevision:w.revision,expectedPlanRevision:w.plans[0].revision,equipmentRebind:request};
    const preview=await reviewPlanOperation(w,q);
    assert.equal(preview.status,'operation_review',JSON.stringify(preview));assert.deepEqual(w,before);
    const changed=await applyPlanOperation(w,preview,{accepted:true,fingerprint:preview.approvalFingerprint});
    assert.equal(changed.status,'operation_applied_for_persistence',JSON.stringify(changed));
    const saved=changed.workspace;assert.deepEqual(saved.plans[0].weeks,w.plans[0].weeks);
    assert.deepEqual(saved.plans[0].calendar,w.plans[0].calendar);
    assert.equal(saved.plans[0].trainingMaxBases.length,1);assert.equal(saved.plans[0].trainingMaxBases[0].load,200);
    assert.deepEqual(saved.plans[0].trainingMaxBases[0].identity,dest);
    assert.equal(startScheduledWorkout(saved,start(saved,0)).reason,'REGISTERED_TRAINING_MAX_REQUIRED');
    const req=start(saved,0);req.equipment=[reviewGymBinding(saved,dest).binding];
    const issued=startScheduledWorkout(saved,req);assert.equal(issued.status,'training_ready',JSON.stringify(issued));
    assert.deepEqual(issued.workspace.activeWorkout.rows.map(r=>r.target.load),[130,150,170]);
    const back={...request,identity,expectedBasisRevision:'tm-b',revision:'tm-c',load:225,asOf:request.asOf+1000};
    assert.equal(reviewInitialPercentageEquipmentRebind({workspace:issued.workspace,plan:issued.workspace.plans[0],request:back}).reason,'INVALID_PERCENTAGE_EQUIPMENT_REBIND');
    const done=finish(issued.workspace,req,0);
    assert.equal(reviewInitialPercentageEquipmentRebind({workspace:done,plan:done.plans[0],request:back}).reason,'UNISSUED_INITIAL_PERCENTAGE_BLOCK_REQUIRED');
    const next=start(done,1);next.equipment=[reviewGymBinding(done,dest).binding];
    const subsequent=startScheduledWorkout(done,next);assert.equal(subsequent.status,'training_ready',JSON.stringify(subsequent));
    assert.deepEqual(subsequent.workspace.activeWorkout.rows.map(r=>r.target.load),[140,160,180]);
    assert.equal(reviewInitialPercentageEquipmentRebind({workspace:w,plan:w.plans[0],request:{...request,load:10}}).reason,'DESTINATION_PERCENTAGE_STOCK_UNAVAILABLE');
    assert.equal(reviewInitialPercentageEquipmentRebind({workspace:w,plan:w.plans[0],request:{...request,expectedBasisRevision:'wrong'}}).reason,'EXACT_INDIVIDUAL_INITIAL_BASIS_REQUIRED');
});


test('actual registered in-workout percentage discovery previews clean performed set and binds only after finish',async()=>{
    const {reviewGymRegistryUpdate,applyGymRegistryUpdate}=await import('./gym-registry.mjs');
    const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
    const {createBrowserTrainingController}=await import('./browser-training-controller.mjs');
    const {fingerprint}=await import('./plan-operations.mjs');
    let w=setup(),serial=0,elapsedMs=0;
    const gym={id:'g',label:'Gym',active:true,equipment:['barbell','rack','bench'],
        stocks:[{id:'stock',label:'Bar stock',inventory}],
        movements:[{exerciseId:'barbell_bench',defaultId:'bar',variants:[{id:'bar',label:'Bar',active:true,stockId:'stock',attachments:['none'],defaultAttachmentId:'none'}]}]};
    const q={operationId:'discovery-gym',expectedWorkspaceRevision:0,expectedRegistryRevision:0,defaultGymId:'g',gyms:[gym]};
    const gr=await reviewGymRegistryUpdate(w,q);assert.equal(gr.status,'gym_registry_review',JSON.stringify(gr));
    w=(await applyGymRegistryUpdate(w,{request:q,review:gr,approval:{accepted:true,fingerprint:gr.approvalFingerprint}})).workspace;
    const store={read:async()=>structuredClone(w),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==w.revision||expected.fingerprint!==await fingerprint(w))return false;
        w=structuredClone(next);return true;
    }};
    const reopen=()=>createTrainingScreenSession(createBrowserTrainingController(store),{today:()=> '2026-12-01',
        clock:()=>({timebaseId:'discovery-test',elapsedMs,wallMs:Date.UTC(2026,11,1,12)+elapsedMs}),newId:()=> 'discovery-'+(++serial)});
    let screen=reopen();await screen.read();
    const before=structuredClone(w.plans),scopeId=JSON.stringify(['s1','upper:bench','barbell_bench']);
    const choices=[{exerciseId:'barbell_bench',gymId:'g',equipmentInstanceId:'bar',attachmentId:'none',
        targets:[{load:100,reps:5,rir:2,restSeconds:120,unit:'lb'}]}];
    const preview=await screen.reviewFreestyleStart({workspaceRevision:w.revision,choices});
    assert.equal(preview.status,'freestyle_issuance_review',JSON.stringify(preview).slice(0,3000));
    assert.equal((await screen.acceptFreestyleStart({accepted:true,review:preview})).status,'training_ready');
    const row=w.activeWorkout.rows[0],source={workoutId:w.activeWorkout.workoutId,rowId:row.id};
    const query=()=>({workspaceRevision:w.revision,planId:'p',scopeId,gymId:'g',equipmentInstanceId:'bar',attachmentId:'none',discoverySource:source});
    assert.equal((await screen.readPercentageDiscovery(query())).reason,'CLEAN_COMPARABLE_DISCOVERY_SET_REQUIRED');
    elapsedMs+=1000;
    assert.equal((await screen.event({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,type:'complete',rowId:row.id,
        actual:{load:100,reps:5,rir:2,unit:'lb'}})).status,'training_ready');
    // 100 x 5 @2 yields TM111, but the 40% deload is below the 45lb bar.
    assert.equal((await screen.readPercentageDiscovery(query())).reason,'DISCOVERY_PERCENTAGE_STOCK_FORECAST_UNRESOLVED');
    elapsedMs+=1000;assert.equal((await screen.event({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,type:'undo',rowId:row.id})).status,'training_ready');
    elapsedMs+=1000;assert.equal((await screen.event({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,type:'complete',rowId:row.id,
        actual:{load:105,reps:5,rir:2,unit:'lb'}})).status,'training_ready');
    const live=await screen.readPercentageDiscovery(query());assert.equal(live.status,'percentage_discovery_review',JSON.stringify(live));
    assert.equal(live.proposedLoad,116.55);assert.equal(live.requiresWorkoutFinish,true);assert.equal(live.forecasts.length,4);
    assert.deepEqual(w.plans,before);
    assert.equal((await screen.reviewInitialPercentageBasis({...query(),load:116.55})).reason,'PERCENTAGE_BASIS_VIEW_STALE_OR_ACTIVE');
    elapsedMs+=1000;assert.equal((await screen.event({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,type:'finish'})).status,'training_ready');
    const snapshots=structuredClone(w.finishedWorkouts),receipts=structuredClone(w.coachingReceipts);
    w=JSON.parse(JSON.stringify(w));screen=reopen();await screen.read();
    const cold=await screen.readPercentageDiscovery(query());assert.equal(cold.status,'percentage_discovery_review',JSON.stringify(cold));
    assert.equal(cold.requiresWorkoutFinish,false);assert.deepEqual(cold.evidence,live.evidence);
    const wrong=await screen.reviewInitialPercentageBasis({...query(),load:117});assert.equal(wrong.reason,'TRAINING_MAX_REVIEW_UNRESOLVED');
    const review=await screen.reviewInitialPercentageBasis({...query(),load:116.55});assert.equal(review.status,'operation_review',JSON.stringify(review).slice(0,3500));
    assert.equal(review.initialPercentageForecast.basis.discovery.workoutId,source.workoutId);
    assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:'wrong'})).reason,'EXACT_PLAN_SETTINGS_APPROVAL_REQUIRED');
    const applied=await screen.acceptPlanSettings({accepted:true,fingerprint:review.approvalFingerprint});assert.equal(applied.status,'transaction_committed',JSON.stringify(applied).slice(0,3500));
    assert.deepEqual(w.finishedWorkouts,snapshots);assert.deepEqual(w.coachingReceipts,receipts);
    assert.equal(w.plans[0].trainingMaxBases[0].load,116.55);assert.deepEqual(w.plans[0].trainingMaxBases[0].discovery,live.evidence);
    const sourceSnapshot=w.finishedWorkouts.find(x=>x.workoutId===source.workoutId),sourceRow=sourceSnapshot.rows.find(r=>r.id===source.rowId);
    const correction=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,event:{id:'correct-discovery',workoutId:source.workoutId,
        type:'correct_finished_actual',expectedRevision:sourceSnapshot.revision,at:sourceSnapshot.lastEventAt+1000,rowId:source.rowId,
        before:structuredClone(sourceRow.actual),actual:{...sourceRow.actual,load:110}}});
    assert.equal(correction.reason,'HISTORY_PERCENTAGE_DISCOVERY_REASSESSMENT_REQUIRED');
    assert.deepEqual(w.finishedWorkouts,snapshots);assert.deepEqual(w.coachingReceipts,receipts);
    const issued=startScheduledWorkout(w,start(w,0));assert.equal(issued.status,'training_ready',JSON.stringify(issued).slice(0,4000));
    assert.deepEqual(issued.workspace.activeWorkout.rows.map(r=>r.target.load),[75,85,95]);
    assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(issued.workspace.activeWorkout))).state,issued.workspace.activeWorkout);
    console.log('M3E_PERCENTAGE_DISCOVERY_FROM_ACTUAL',JSON.stringify({actualScreen:true,activeReadOnly:true,finishedApproval:true,coldReplay:true,historyUnchanged:true,sourceCorrectionProtected:true,estimatedTrainingMax:116.55,issuedLoads:[75,85,95]}));
});
