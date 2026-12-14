import test from 'node:test';
import assert from 'node:assert/strict';
import {compilePercentagePrescription} from './percentage-prescription.mjs';
import {reviewTrainingMax} from './training-max.mjs';
import {restoreWorkout} from './session-runtime.mjs';
import {reviewPlanOperation,applyPlanOperation} from './plan-operations.mjs';
import {initializeCalendar,calendarToday} from './training-calendar.mjs';
import {startScheduledWorkout,applyScheduledWorkoutEvent,applyClockedScheduledTraining,reviewScheduledClockRecovery,verifySameWorkoutPercentageBasis} from './scheduled-workout.mjs';
const identity={exerciseId:'barbell_bench',slotId:'upper:bench',gymId:'g',equipmentInstanceId:'bar',attachmentId:'none'};
const inventory={kind:'grid',unit:'lb',minimum:45,maximum:400,increment:5};
function setup(scheme='531',tier='t1',second=false,blocks=scheme==='531'?2:1){
    const waveWeeks=scheme==='531'?4:3;
    const p={id:'p',revision:1,policyVersion:'v1',preferences:{includeWarmups:false},trainingMaxBases:[],
        weeks:Array.from({length:blocks*waveWeeks},(_,i)=>{
            const blockId='s'+(Math.floor(i/waveWeeks)+1),week=i%waveWeeks+1;
            const protocol=compilePercentagePrescription({scheme,tier,blockId,week,weeks:waveWeeks,phase:'strength_accumulation'});
            return {id:'p:week:'+(i+1),absoluteWeek:i+1,weekInBlock:week,blockId,phase:'strength_accumulation',
                status:'planned',protectedSlotIds:[],sessions:[{dayId:'upper',exercises:[{
                    slotId:identity.slotId,exerciseId:identity.exerciseId,sets:protocol.rows.length,activeSeconds:35,setupSeconds:405,
                    prescription:{role:tier==='t2'?'secondary_strength':'primary_strength',reps:scheme==='531'?[1,5]:[Math.min(...protocol.rows.map(r=>r.reps)),Math.max(...protocol.rows.map(r=>r.reps))],rir:2,restSeconds:240,loadingMode:'external_load',
                        progressionMethod:'percentage',progressionSelection:{source:'manual',reason:'AUTHORED_PERCENTAGE_PROTOCOL'},
                        percentageProtocol:protocol}}]}]};
        })};
    if(second)for(const w of p.weeks){
        const base=w.sessions[0].exercises[0],protocol=compilePercentagePrescription({scheme,tier:'t2',blockId:w.blockId,week:w.weekInBlock,weeks:waveWeeks,phase:w.phase});
        w.sessions[0].exercises.push({...structuredClone(base),slotId:'upper:rdl',exerciseId:'rdl',sets:protocol.rows.length,
            prescription:{...structuredClone(base.prescription),role:'secondary_strength',reps:[Math.min(...protocol.rows.map(r=>r.reps)),Math.max(...protocol.rows.map(r=>r.reps))],percentageProtocol:protocol}});
    }
    const calendar=initializeCalendar(p);assert.equal(calendar.status,'calendar_ready',calendar.reason);
    p.calendar=calendar.calendar;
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


for(const percent of [undefined,85,90])test('actual registered in-workout percentage discovery previews clean performed set and binds only after finish'+(percent===undefined?'':' '+percent+' percent'),async()=>{
    const observed=percent===undefined?105:115,expected=percent===85?120.55:percent===90?127.65:116.55,
        expectedLoads=percent===85?[75,90,100]:percent===90?[80,95,105]:[75,85,95];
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
    const query=()=>({workspaceRevision:w.revision,planId:'p',scopeId,gymId:'g',equipmentInstanceId:'bar',attachmentId:'none',discoverySource:source,...(percent!==undefined?{trainingMaxPercent:percent}:{})});
    assert.equal((await screen.readPercentageDiscovery(query())).reason,'CLEAN_COMPARABLE_DISCOVERY_SET_REQUIRED');
    elapsedMs+=1000;
    assert.equal((await screen.event({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,type:'complete',rowId:row.id,
        actual:{load:100,reps:5,rir:2,unit:'lb'}})).status,'training_ready');
    // 100 x 5 @2 yields TM111, but the 40% deload is below the 45lb bar.
    assert.equal((await screen.readPercentageDiscovery(query())).reason,'DISCOVERY_PERCENTAGE_STOCK_FORECAST_UNRESOLVED');
    elapsedMs+=1000;assert.equal((await screen.event({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,type:'undo',rowId:row.id})).status,'training_ready');
    elapsedMs+=1000;assert.equal((await screen.event({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,type:'complete',rowId:row.id,
        actual:{load:observed,reps:5,rir:2,unit:'lb'}})).status,'training_ready');
    const live=await screen.readPercentageDiscovery(query());assert.equal(live.status,'percentage_discovery_review',JSON.stringify(live));
    assert.equal(live.proposedLoad,expected);assert.equal(live.requiresWorkoutFinish,true);assert.equal(live.forecasts.length,4);
    assert.deepEqual(w.plans,before);
    assert.equal((await screen.reviewInitialPercentageBasis({...query(),load:expected})).reason,'PERCENTAGE_BASIS_VIEW_STALE_OR_ACTIVE');
    elapsedMs+=1000;assert.equal((await screen.event({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,type:'finish'})).status,'training_ready');
    const snapshots=structuredClone(w.finishedWorkouts),receipts=structuredClone(w.coachingReceipts);
    w=JSON.parse(JSON.stringify(w));screen=reopen();await screen.read();
    const cold=await screen.readPercentageDiscovery(query());assert.equal(cold.status,'percentage_discovery_review',JSON.stringify(cold));
    assert.equal(cold.requiresWorkoutFinish,false);assert.deepEqual(cold.evidence,live.evidence);
    assert.equal(cold.evidence.trainingMaxPercent,percent);
    assert.equal((await screen.readPercentageDiscovery({...query(),trainingMaxPercent:95})).reason,'EXPLICIT_TRAINING_MAX_PERCENT_REQUIRED');
    if(percent!==undefined){
        const other=await screen.readPercentageDiscovery({...query(),trainingMaxPercent:percent===85?90:85});
        assert.equal(other.status,'percentage_discovery_review');assert.notEqual(other.proposedLoad,expected);
        assert.equal((await screen.reviewInitialPercentageBasis({...query(),trainingMaxPercent:percent===85?90:85,load:expected})).reason,'TRAINING_MAX_REVIEW_UNRESOLVED');
    }
    const wrong=await screen.reviewInitialPercentageBasis({...query(),load:expected+1});assert.equal(wrong.reason,'TRAINING_MAX_REVIEW_UNRESOLVED');
    const review=await screen.reviewInitialPercentageBasis({...query(),load:expected});assert.equal(review.status,'operation_review',JSON.stringify(review).slice(0,3500));
    assert.equal(review.initialPercentageForecast.basis.discovery.workoutId,source.workoutId);
    assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:'wrong'})).reason,'EXACT_PLAN_SETTINGS_APPROVAL_REQUIRED');
    const applied=await screen.acceptPlanSettings({accepted:true,fingerprint:review.approvalFingerprint});assert.equal(applied.status,'transaction_committed',JSON.stringify(applied).slice(0,3500));
    assert.deepEqual(w.finishedWorkouts,snapshots);assert.deepEqual(w.coachingReceipts,receipts);
    assert.equal(w.plans[0].trainingMaxBases[0].load,expected);assert.deepEqual(w.plans[0].trainingMaxBases[0].discovery,live.evidence);
    const sourceSnapshot=w.finishedWorkouts.find(x=>x.workoutId===source.workoutId),sourceRow=sourceSnapshot.rows.find(r=>r.id===source.rowId);
    const correction=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,event:{id:'correct-discovery',workoutId:source.workoutId,
        type:'correct_finished_actual',expectedRevision:sourceSnapshot.revision,at:sourceSnapshot.lastEventAt+1000,rowId:source.rowId,
        before:structuredClone(sourceRow.actual),actual:{...sourceRow.actual,load:110}}});
    assert.equal(correction.reason,'HISTORY_PERCENTAGE_DISCOVERY_REASSESSMENT_REQUIRED');
    assert.deepEqual(w.finishedWorkouts,snapshots);assert.deepEqual(w.coachingReceipts,receipts);
    const issued=startScheduledWorkout(w,start(w,0));assert.equal(issued.status,'training_ready',JSON.stringify(issued).slice(0,4000));
    assert.deepEqual(issued.workspace.activeWorkout.rows.map(r=>r.target.load),expectedLoads);
    assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(issued.workspace.activeWorkout))).state,issued.workspace.activeWorkout);
    if(percent!==undefined){
        const {validTrainingMaxRegistry}=await import('./training-max.mjs');
        const corrupt=structuredClone(w.plans[0]);corrupt.trainingMaxBases[0].discovery.trainingMaxPercent=percent===85?90:85;
        assert.equal(validTrainingMaxRegistry(corrupt),false);
        console.log('M3E_REVIEWED_INITIAL_TRAINING_MAX_PERCENT',JSON.stringify({percent,observed,trainingMax:expected,issuedLoads:expectedLoads,exactApproval:true,coldReplay:true,wrongPercentRefused:true,corruptRefused:true}));
    }else console.log('M3E_PERCENTAGE_DISCOVERY_FROM_ACTUAL',JSON.stringify({actualScreen:true,activeReadOnly:true,finishedApproval:true,coldReplay:true,historyUnchanged:true,sourceCorrectionProtected:true,estimatedTrainingMax:expected,issuedLoads:expectedLoads}));
});

for(const [scheme,tier,expectedLoads,withWarmups=false] of [['531','t1',[75,85,95]],['rippler','t1',[80,85,90,85,80]],['rippler','t2',[75,80,75]],['jt','t1',[80,90,100,105,95,85]],['jt','t2',[75,80,80]],['531','t1',[75,85,95],true]])test('actual same workout percentage calibration approval issues real targets atomically and survives reopen '+scheme+' '+tier+(withWarmups?' with preparation':''),async()=>{
    const {reviewGymRegistryUpdate,applyGymRegistryUpdate}=await import('./gym-registry.mjs');
    const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
    const {createBrowserTrainingController}=await import('./browser-training-controller.mjs');
    const {fingerprint}=await import('./plan-operations.mjs');
    const {workoutReceipts}=await import('./session-runtime.mjs');
    let w=setup(scheme,tier),serial=0,elapsedMs=0,day='2026-12-01',failCAS=false;
    w.plans[0].preferences.includeWarmups=withWarmups;
    const prepCount=withWarmups?3:0;
    const gym={id:'g',label:'Gym',active:true,equipment:['barbell','rack','bench'],
        stocks:[{id:'stock',label:'Bar stock',inventory}],
        movements:[{exerciseId:'barbell_bench',defaultId:'bar',variants:[{id:'bar',label:'Bar',active:true,stockId:'stock',attachments:['none'],defaultAttachmentId:'none'}]}]};
    const q={operationId:'same-workout-gym',expectedWorkspaceRevision:0,expectedRegistryRevision:0,defaultGymId:'g',gyms:[gym]};
    const gr=await reviewGymRegistryUpdate(w,q);assert.equal(gr.status,'gym_registry_review');
    w=(await applyGymRegistryUpdate(w,{request:q,review:gr,approval:{accepted:true,fingerprint:gr.approvalFingerprint}})).workspace;
    const store={read:async()=>structuredClone(w),compareAndSwap:async(expected,next)=>{
        if(failCAS||expected.revision!==w.revision||expected.fingerprint!==await fingerprint(w))return false;
        w=structuredClone(next);return true;
    }};
    const reopen=()=>createTrainingScreenSession(createBrowserTrainingController(store),{today:()=>day,
        clock:()=>({timebaseId:'same-workout-test',elapsedMs,wallMs:Date.parse(day+'T15:00Z')+elapsedMs}),newId:()=> 'same-workout-'+(++serial)});
    let screen=reopen();await screen.read();
    const before=structuredClone(w);
    const preview=await screen.reviewStart({workspaceRevision:w.revision,percentageDiscoverySlotIds:[identity.slotId]});
    assert.equal(preview.status,'workout_start_review',JSON.stringify(preview).slice(0,4000));
    assert.deepEqual(w,before);
    assert.equal((await screen.acceptStart()).status,'training_ready');
    let id=w.activeWorkout.workoutId,originalIssuance=structuredClone(w.activeWorkout.issuance);
    assert.equal(w.activeWorkout.rows.length,expectedLoads.length+1+prepCount);assert.equal(w.activeWorkout.rows[0].kind,'warmup');
    assert.ok(w.activeWorkout.rows.every(r=>r.issuedTarget.load===null));
    let cal=w.activeWorkout.rows[prepCount].id,work=w.activeWorkout.rows[prepCount+1].id;
    const event=async(type,extra={})=>{elapsedMs+=1000;return screen.event({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,type,...extra});};
    const review=()=>screen.reviewSameWorkoutPercentage({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,slotId:identity.slotId});
    const approve=(r,accepted=true)=>screen.acceptSameWorkoutPercentage({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,review:r,accepted});
    assert.equal((await event('complete',{rowId:work,actual:{load:75,reps:5,rir:3,unit:'lb'}})).reason,'DEFERRED_PERCENTAGE_APPROVAL_REQUIRED');
    const prepare=async()=>{
        if(!withWarmups)return;
        assert.equal((await event('complete',{rowId:cal,actual:{load:105,reps:5,rir:2,unit:'lb'}})).reason,'CALIBRATION_PREPARATION_ORDER_REQUIRED');
        const rows=w.activeWorkout.rows.slice(0,prepCount);
        for(const [i,row] of rows.entries())assert.equal((await event('complete',{rowId:row.id,actual:{load:[45,65,85][i],reps:row.target.reps,rir:null,unit:'lb'}})).status,'training_ready');
        assert.equal((await event('undo',{rowId:rows[0].id})).reason,'CALIBRATION_PREPARATION_UNDO_ORDER_REQUIRED');
    };
    await prepare();
    const abandonedLoad=scheme==='531'?100:45;
    assert.equal((await event('complete',{rowId:cal,actual:{load:abandonedLoad,reps:5,rir:2,unit:'lb'}})).status,'training_ready');
    const rejected=await review();
    if(scheme==='531')assert.equal(rejected.reason,'SAME_WORKOUT_PERCENTAGE_BLOCK_FORECAST_UNRESOLVED');
    else assert.ok(['SAME_WORKOUT_PERCENTAGE_FORECAST_UNRESOLVED','SAME_WORKOUT_PERCENTAGE_BLOCK_FORECAST_UNRESOLVED'].includes(rejected.reason),JSON.stringify(rejected));
    const abandonedId=id,priorSession=w.plans[0].calendar.entries.find(e=>e.workoutId===id).id;
    const abandon=accepted=>screen.abandonSameWorkoutPercentage({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,slotId:identity.slotId,accepted});
    assert.notEqual((await abandon(false)).status,'training_ready');
    const abandoned=await abandon(true);assert.equal(abandoned.reason,'PERCENTAGE_CALIBRATION_ABANDONED',JSON.stringify(abandoned).slice(0,4000));
    assert.equal(w.activeWorkout,null);assert.equal(w.plans[0].trainingMaxBases.length,0);
    assert.equal(w.coachingReceipts.length,0);assert.equal(w.warmupReceipts.length,prepCount+1);assert.equal(w.warmupReceipts.at(-1).actual.load,abandonedLoad);
    assert.equal(w.plans[0].calendar.entries.find(e=>e.id===priorSession).status,'planned');
    assert.equal(w.plans[0].weeks[0].status,'planned');
    assert.deepEqual(restoreWorkout(w.finishedWorkouts[0]).state,w.finishedWorkouts[0]);
    assert.equal(w.finishedWorkouts[0].workoutId,abandonedId);
    // Try the same reopened occurrence with damaged auxiliary history. No working
    // evidence exists, but the saved attempt cannot simply be ignored.
    const restartRequest=state=>({...start(state,0),workoutId:'reopen-integrity-probe',
        issuedAt:Date.parse(day+'T15:00Z')+elapsedMs+1000,percentageDiscoverySlotIds:[identity.slotId]});
    const damagedAbandon=structuredClone(w);damagedAbandon.warmupReceipts=[];
    assert.equal(startScheduledWorkout(damagedAbandon,restartRequest(damagedAbandon)).reason,'KNOWN_WORKOUT_RECEIPT_REPAIR_REQUIRED');
    const duplicateAbandon=structuredClone(w);duplicateAbandon.finishedWorkouts.push(structuredClone(w.finishedWorkouts[0]));
    assert.equal(startScheduledWorkout(duplicateAbandon,restartRequest(duplicateAbandon)).reason,'AMBIGUOUS_KNOWN_WORKOUT');
    console.log('M3E_ABANDONED_CALIBRATION_REOPEN_INTEGRITY',JSON.stringify({missingAuxiliaryRefused:true,duplicateAttemptRefused:true}));
    assert.equal((await screen.reviewStart({workspaceRevision:w.revision,percentageDiscoverySlotIds:[identity.slotId]})).status,'workout_start_review');
    assert.equal((await screen.acceptStart()).status,'training_ready');
    id=w.activeWorkout.workoutId;assert.notEqual(id,abandonedId);originalIssuance=structuredClone(w.activeWorkout.issuance);
    cal=w.activeWorkout.rows[prepCount].id;work=w.activeWorkout.rows[prepCount+1].id;
    await prepare();
    assert.equal((await event('complete',{rowId:cal,actual:{load:105,reps:5,rir:2,unit:'lb',rirSource:'reported'}})).status,'training_ready');
    w=JSON.parse(JSON.stringify(w));screen=reopen();await screen.read();
    const reviewed=await review();assert.equal(reviewed.status,'same_workout_percentage_review',JSON.stringify(reviewed).slice(0,4000));
    assert.equal(reviewed.basis.load,116.55);assert.equal(reviewed.forecasts.length,scheme==='531'?4:3);
    assert.deepEqual(reviewed.targets.map(t=>t.load),expectedLoads);
    const unapproved=structuredClone(w);
    const forged=structuredClone(reviewed);forged.basis.load=125;
    assert.notEqual((await approve(forged)).status,'training_ready');
    assert.notEqual((await approve(reviewed,false)).status,'training_ready');
    failCAS=true;assert.equal((await approve(reviewed)).reason,'CONCURRENT_WORKSPACE_CHANGE');failCAS=false;
    assert.deepEqual(w,unapproved);
    assert.equal((await approve(reviewed)).status,'training_ready');
    assert.equal(w.activeWorkout.workoutId,id);assert.deepEqual(w.activeWorkout.issuance,originalIssuance);
    assert.equal(w.plans[0].trainingMaxBases[0].load,116.55);
    assert.deepEqual(w.activeWorkout.rows.slice(prepCount+1).map(r=>r.issuedTarget.load),expectedLoads);
    assert.equal(w.activeWorkout.rows[prepCount].actual.load,105);
    assert.equal((await event('undo',{rowId:cal})).reason,'PERCENTAGE_CALIBRATION_EVIDENCE_PROTECTED');
    assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(w.activeWorkout))).state,w.activeWorkout);
    w=JSON.parse(JSON.stringify(w));screen=reopen();await screen.read();
    for(const row of w.activeWorkout.rows.filter(r=>r.kind==='working'))
        assert.equal((await event('complete',{rowId:row.id,actual:{load:row.target.load,reps:row.target.reps,rir:row.target.rir,unit:'lb'}})).status,'training_ready');
    assert.equal((await event('finish')).status,'training_ready');
    const done=w.finishedWorkouts.at(-1),receipts=workoutReceipts(restoreWorkout(done).state);
    assert.equal(done.workoutId,id);assert.equal(receipts.receipts.length,1);assert.equal(receipts.receipts[0].sets.length,expectedLoads.length);
    assert.deepEqual(receipts.receipts,w.coachingReceipts);assert.deepEqual(receipts.warmupReceipts,w.warmupReceipts.filter(r=>r.workoutId===id));
    assert.equal(receipts.warmupReceipts.length,prepCount+1);assert.equal(receipts.warmupReceipts.at(-1).actual.load,105);
    assert.deepEqual(receipts.receipts[0].percentageBasis,w.plans[0].trainingMaxBases[0]);
    day='2026-12-08';elapsedMs=0;
    const next=startScheduledWorkout(w,start(w,1));assert.equal(next.status,'training_ready',JSON.stringify(next).slice(0,4000));
    assert.equal(next.workspace.activeWorkout.issuance.exercises[0].percentageBasis.load,116.55);
    const missing=structuredClone(w);missing.warmupReceipts=missing.warmupReceipts.filter(r=>r.workoutId!==id);
    assert.equal(startScheduledWorkout(missing,start(missing,1)).reason,'SAME_WORKOUT_PERCENTAGE_SOURCE_RECONCILIATION_REQUIRED');
    const altered=structuredClone(w);altered.finishedWorkouts.find(s=>s.workoutId===id).rows[0].actual.load=110;
    assert.equal(startScheduledWorkout(altered,start(altered,1)).reason,'SAME_WORKOUT_PERCENTAGE_SOURCE_RECONCILIATION_REQUIRED');
    const duplicate=structuredClone(w);duplicate.finishedWorkouts.push(structuredClone(done));
    assert.equal(startScheduledWorkout(duplicate,start(duplicate,1)).reason,'SAME_WORKOUT_PERCENTAGE_SOURCE_RECONCILIATION_REQUIRED');
    console.log('M3E_SAME_WORKOUT_PERCENTAGE_SOURCE_RECONCILIATION',JSON.stringify({actualScreen:true,laterIssuance:true,
        missingAuxiliaryReceiptRefused:true,alteredCalibrationRefused:true,duplicateSourceRefused:true}));
    console.log('M3E_SAME_WORKOUT_PERCENTAGE_DISCOVERY',JSON.stringify({actualScreen:true,sameWorkoutId:true,calibrationActual:true,
        immutableOriginalIssuance:true,exactReview:true,atomicCAS:true,coldReplay:true,receiptSeparation:true,workingSets:expectedLoads.length,
        trainingMax:116.55,issuedLoads:expectedLoads,nextWeekIssuance:true,abandonedActualRetained:true,sameOccurrenceReopened:true}));
    if(withWarmups)console.log('M3E_SAME_WORKOUT_PERCENTAGE_WARMUPS',JSON.stringify({actualScreen:true,preparationRows:prepCount,calibrationRows:1,workingSets:expectedLoads.length,abandonReopen:true,orderedPreparation:true,atomicCAS:true,coldReplay:true,nextWeekIssuance:true,receiptSeparation:true}));
    else console.log('M3E_SAME_WORKOUT_PERCENTAGE_METHOD',JSON.stringify({scheme,tier,workingSets:expectedLoads.length,issuedLoads:expectedLoads,actualScreen:true,atomicCAS:true,coldReplay:true,nextWeekIssuance:true}));
});


async function twoSlotCalibrationJourney(withWarmups,sequential,permanentStop=false,retryRecovery=false,lateEntry=false,
    {scheme='rippler',stopStage='failed',extended=false,renewal=false}={}){
    const {reviewGymRegistryUpdate,applyGymRegistryUpdate}=await import('./gym-registry.mjs');
    const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
    const {createBrowserTrainingController}=await import('./browser-training-controller.mjs');
    const {fingerprint}=await import('./plan-operations.mjs');
    const {workoutReceipts}=await import('./session-runtime.mjs');
    const slots=[identity.slotId,'upper:rdl'];
    let w=setup(scheme,'t1',true,renewal?3:1),serial=0,elapsedMs=0,day='2026-12-01',failCAS=false;
    w.plans[0].preferences.includeWarmups=withWarmups;
    const auxiliaryCount=withWarmups?7:2;
    const gym={id:'g',label:'Gym',active:true,equipment:['barbell','rack','bench'],stocks:[{id:'stock',label:'Bar stock',inventory}],
        movements:['barbell_bench','rdl'].map(exerciseId=>({exerciseId,defaultId:'bar',variants:[{id:'bar',label:'Bar',active:true,stockId:'stock',attachments:['none'],defaultAttachmentId:'none'}]}))};
    const q={operationId:'multi-calibration-gym',expectedWorkspaceRevision:0,expectedRegistryRevision:0,defaultGymId:'g',gyms:[gym]};
    const gr=await reviewGymRegistryUpdate(w,q);assert.equal(gr.status,'gym_registry_review',JSON.stringify(gr));
    w=(await applyGymRegistryUpdate(w,{request:q,review:gr,approval:{accepted:true,fingerprint:gr.approvalFingerprint}})).workspace;
    const store={read:async()=>structuredClone(w),compareAndSwap:async(expected,next)=>{
        if(failCAS||expected.revision!==w.revision||expected.fingerprint!==await fingerprint(w))return false;
        w=structuredClone(next);return true;
    }};
    const reopen=()=>createTrainingScreenSession(createBrowserTrainingController(store),{today:()=>day,
        clock:()=>({timebaseId:'multi-calibration',elapsedMs,wallMs:Date.parse(day+'T15:00Z')+elapsedMs}),newId:()=> 'multi-cal-'+(++serial)});
    let screen=reopen();await screen.read();
    const startBoth=async()=>{const review=await screen.reviewStart({workspaceRevision:w.revision,percentageDiscoverySlotIds:slots,...(sequential?{percentageDiscoverySequence:'per-slot-v1'}:{})});
        assert.equal(review.status,'workout_start_review',JSON.stringify(review).slice(0,4000));assert.equal((await screen.acceptStart()).status,'training_ready');};
    const event=async(type,extra={})=>{elapsedMs+=1000;return screen.event({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,type,...extra});};
    const review=slotId=>screen.reviewSameWorkoutPercentage({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,slotId});
    const approve=r=>screen.acceptSameWorkoutPercentage({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,review:r,accepted:true});
    const abandon=()=>screen.abandonSameWorkoutPercentage({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,slotId:slots[1],accepted:true});
    const calibrate=async(slotId,load)=>{
        const rows=w.activeWorkout.rows.filter(r=>r.identity.slotId===slotId&&r.kind==='warmup'),row=rows.at(-1);
        assert.equal(rows.length,withWarmups?(slotId===slots[0]?4:3):1);
        if(withWarmups){
            assert.equal((await event('complete',{rowId:row.id,actual:{load,reps:5,rir:2,unit:'lb'}})).reason,'CALIBRATION_PREPARATION_ORDER_REQUIRED');
            for(const [i,prep] of rows.slice(0,-1).entries())assert.equal((await event('complete',{rowId:prep.id,actual:{load:[45,65,85][i],reps:prep.target.reps,rir:null,unit:'lb'}})).status,'training_ready');
        }
        assert.equal((await event('complete',{rowId:row.id,actual:{load,reps:5,rir:2,unit:'lb'}})).status,'training_ready');
        const r=await review(slotId);assert.equal(r.status,'same_workout_percentage_review',JSON.stringify(r).slice(0,4000));return r;};
    if(permanentStop){
        await startBoth();
        const issuance=structuredClone(w.activeWorkout.issuance);
        const first=await calibrate(slots[0],105);
        assert.equal((await approve(first)).status,'training_ready');
        const performed=w.activeWorkout.rows.filter(r=>r.kind==='working'&&r.identity.slotId===slots[0]);
        for(const row of performed)assert.equal((await event('complete',{rowId:row.id,actual:{
            load:row.target.load,reps:row.target.reps,rir:row.target.rir,unit:'lb'}})).status,'training_ready');
        // A real set at the bottom of registered stock cannot support this wave.
        const warmups=w.activeWorkout.rows.filter(r=>r.kind==='warmup'&&r.identity.slotId===slots[1]);
        const calibration=warmups.at(-1);
        if(stopStage!=='before'){
            for(const prep of warmups.slice(0,-1)){
                assert.equal((await event('complete',{rowId:prep.id,actual:{load:45,reps:prep.target.reps,rir:null,unit:'lb'}})).status,'training_ready');
            }
            assert.equal((await event('complete',{rowId:calibration.id,actual:{load:45,reps:5,rir:2,unit:'lb'}})).status,'training_ready');
        }
        const failed=await review(slots[1]);
        if(stopStage==='before')assert.equal(failed.reason,'CLEAN_SAME_WORKOUT_CALIBRATION_REQUIRED');
        else assert.ok(['SAME_WORKOUT_PERCENTAGE_FORECAST_UNRESOLVED','SAME_WORKOUT_PERCENTAGE_BLOCK_FORECAST_UNRESOLVED'].includes(failed.reason),JSON.stringify(failed));
        if(stopStage.startsWith('retry')){
            assert.equal((await screen.retrySameWorkoutPercentage({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,
                slotId:slots[1],sourceRowId:calibration.id,accepted:true})).status,'training_ready');
            if(stopStage==='retry-performed'){
                const extra=w.activeWorkout.rows.find(r=>r.percentageCalibrationRetry);
                assert.equal((await event('complete',{rowId:extra.id,actual:{load:45,reps:5,rir:2,unit:'lb'}})).status,'training_ready');
                assert.equal((await review(slots[1])).reason,'SAME_WORKOUT_PERCENTAGE_FORECAST_UNRESOLVED');
            }
            w=JSON.parse(JSON.stringify(w));screen=reopen();await screen.read();
        }
        const saved=structuredClone(w);
        const pending=w.activeWorkout.rows.filter(r=>r.kind==='working'&&r.identity.slotId===slots[1]);
        assert.equal(performed.length,scheme==='jt'?6:5);assert.equal(pending.length,3);
        assert.ok(pending.every(r=>r.status==='pending'&&r.actual===null&&r.issuedTarget.load===null));
        assert.equal((await event('skip',{rowId:pending[0].id})).reason,'DEFERRED_PERCENTAGE_APPROVAL_REQUIRED');
        assert.equal((await event('finish')).reason,'DEFERRED_PERCENTAGE_APPROVAL_REQUIRED');
        assert.equal((await abandon()).reason,'EXACT_UNAPPROVED_CALIBRATION_ABANDONMENT_REQUIRED');
        assert.deepEqual(w,saved);
        // A plan-level initial basis cannot silently repair an issued block.
        assert.equal((await screen.reviewInitialPercentageBasis({workspaceRevision:w.revision,scopeId:slots[1],
            gymId:'g',equipmentInstanceId:'bar',attachmentId:'none',load:125})).reason,'PERCENTAGE_BASIS_VIEW_STALE_OR_ACTIVE');
        assert.deepEqual(w,saved);
        if(lateEntry){
            const stop=(accepted=true,slotId=slots[1])=>screen.finishPartialSameWorkoutPercentage({
                workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,slotId,accepted});
            assert.equal((await stop(false)).reason,'EXACT_PARTIAL_PERCENTAGE_COMPLETION_REQUIRED');
            assert.equal((await stop(true,slots[0])).reason,'EXACT_PARTIAL_PERCENTAGE_COMPLETION_REQUIRED');
            failCAS=true;assert.equal((await stop()).reason,'CONCURRENT_WORKSPACE_CHANGE');failCAS=false;assert.deepEqual(w,saved);
            assert.equal((await stop()).status,'training_ready');
            assert.equal(w.activeWorkout,null);
            const done=w.finishedWorkouts.at(-1),receipts=workoutReceipts(restoreWorkout(done).state);
            assert.deepEqual(restoreWorkout(done).state,done);
            assert.deepEqual(done.partialPercentageCompletion.omittedWorkingRowIds,pending.map(r=>r.id));
            assert.equal(receipts.receipts.length,1);assert.equal(receipts.receipts[0].sets.length,performed.length);
            assert.deepEqual(receipts.receipts,w.coachingReceipts);
            assert.deepEqual(receipts.receipts[0].sets.map(s=>[s.load,s.reps,s.rir]),
                saved.activeWorkout.rows.filter(r=>r.kind==='working'&&r.identity.slotId===slots[0]).map(r=>[r.actual.load,r.actual.reps,r.actual.rir]));
            const expectedAux=stopStage==='before'?(withWarmups?4:1):auxiliaryCount+(stopStage==='retry-performed'?1:0);
            assert.equal(receipts.warmupReceipts.length,expectedAux);
            assert.ok(receipts.warmupReceipts.every(r=>r.status==='performed'&&r.actual!==null));
            assert.deepEqual(receipts.warmupReceipts,w.warmupReceipts);
            assert.deepEqual(w.plans[0].trainingMaxBases,[first.basis]);
            assert.equal(w.plans[0].weeks[0].status,'completed');
            const closed=structuredClone(w);
            day='2026-12-08';elapsedMs=0;screen=reopen();await screen.read();
            assert.notEqual((await screen.reviewStart({workspaceRevision:w.revision})).status,'workout_start_review');
            const nextReview=()=>screen.reviewStart({workspaceRevision:w.revision,percentageDiscoverySlotIds:[slots[1]]});
            for(const corruption of ['missing','changed','forgedReceipt']){
                w=structuredClone(closed);
                if(corruption==='missing')w.finishedWorkouts=[];
                if(corruption==='changed')w.finishedWorkouts[0].partialPercentageCompletion.eventId='forged';
                if(corruption==='forgedReceipt')w.coachingReceipts.push({...structuredClone(w.coachingReceipts[0]),identity:{...w.coachingReceipts[0].identity,slotId:slots[1],exerciseId:'rdl'},receiptId:'fake'});
                const damaged=structuredClone(w);screen=reopen();await screen.read();
                assert.notEqual((await nextReview()).status,'workout_start_review');
                assert.deepEqual(w,damaged);
            }
            w=JSON.parse(JSON.stringify(closed));screen=reopen();await screen.read();
            const next=await nextReview();assert.equal(next.status,'workout_start_review',JSON.stringify(next).slice(0,4000));
            assert.equal((await screen.acceptStart()).status,'training_ready');
            const late=w.activeWorkout.issuance.exercises.find(e=>e.identity.slotId===slots[1]).deferredPercentage.lateEntry;
            assert.equal(late.omittedWorkoutId,done.workoutId);assert.equal(late.fromWeek,2);
            const second=await calibrate(slots[1],renewal?150:125);
            assert.deepEqual(second.basis.discovery.lateEntry,late);assert.equal(second.forecasts.length,2);
            if(extended){
                const good=structuredClone(w);
                w.finishedWorkouts[0].partialPercentageCompletion.eventId='bad-active-omission';
                const damaged=structuredClone(w);screen=reopen();await screen.read();
                assert.notEqual((await approve(second)).status,'training_ready');
                assert.deepEqual(w,damaged);
                w=structuredClone(good);screen=reopen();await screen.read();
            }
            assert.equal((await approve(second)).status,'training_ready');
            if(extended){
                const good=structuredClone(w);
                w.warmupReceipts.splice(0,1);
                const damaged=structuredClone(w);screen=reopen();await screen.read();
                const row=w.activeWorkout.rows.find(r=>r.kind==='working'&&r.status==='pending');
                assert.notEqual((await event('complete',{rowId:row.id,actual:{load:row.target.load,reps:row.target.reps,rir:row.target.rir,unit:'lb'}})).status,'training_ready');
                assert.deepEqual(w,damaged);
                w=structuredClone(good);screen=reopen();await screen.read();
            }
            for(const row of w.activeWorkout.rows.filter(r=>r.status==='pending')){
                assert.equal((await event('complete',{rowId:row.id,actual:{load:row.target.load,reps:row.target.reps,rir:row.target.rir,unit:'lb'}})).status,'training_ready');
            }
            assert.equal((await event('finish')).status,'training_ready');
            assert.deepEqual(w.finishedWorkouts[0],closed.finishedWorkouts[0]);
            assert.deepEqual(w.coachingReceipts[0],closed.coachingReceipts[0]);
            assert.equal(w.coachingReceipts.filter(r=>r.identity.slotId===slots[1]).length,1);
            assert.equal(w.coachingReceipts.find(r=>r.identity.slotId===slots[1]).percentageProtocol.week,2);
            day='2026-12-15';elapsedMs=0;w=JSON.parse(JSON.stringify(w));screen=reopen();await screen.read();
            if(extended){
                const good=structuredClone(w);
                for(const corruption of ['omission','auxiliary','lateApproval']){
                    w=structuredClone(good);
                    if(corruption==='omission')w.finishedWorkouts[0].partialPercentageCompletion.omittedWorkingRowIds=[];
                    if(corruption==='auxiliary')w.warmupReceipts.splice(0,1);
                    if(corruption==='lateApproval')w.plans[0].trainingMaxBases[1].discovery.lateEntry.omissionEventId='forged';
                    const damaged=structuredClone(w);screen=reopen();await screen.read();
                    assert.notEqual((await screen.reviewStart({workspaceRevision:w.revision})).status,'workout_start_review');
                    assert.deepEqual(w,damaged);
                }
                w=structuredClone(good);screen=reopen();await screen.read();
            }
            const third=await screen.reviewStart({workspaceRevision:w.revision});assert.equal(third.status,'workout_start_review',JSON.stringify(third).slice(0,4000));
            assert.equal((await screen.acceptStart()).status,'training_ready');
            assert.deepEqual(w.activeWorkout.issuance.exercises.map(e=>e.percentageBasis.load),[116.55,renewal?166.5:138.75]);
            if(renewal){
                const finishActual=async(extra=0)=>{
                    for(const row of w.activeWorkout.rows.filter(r=>r.status==='pending')){
                        const work=row.kind==='working';
                        assert.equal((await event('complete',{rowId:row.id,actual:{load:row.target.load,
                            reps:row.target.reps+(work?extra:0),rir:work&&extra?3:row.target.rir,unit:'lb'}})).status,'training_ready');
                    }
                    assert.equal((await event('finish')).status,'training_ready');
                };
                await finishActual(2);
                const originalHistory=structuredClone(w.finishedWorkouts),originalReceipts=structuredClone(w.coachingReceipts);
                const advanceSlot=async(blockId,slot,increment)=>{
                    const r=await screen.reviewInitialPercentageBasis({workspaceRevision:w.revision,
                        scopeId:JSON.stringify([blockId,slot,slot===slots[0]?'barbell_bench':'rdl']),
                        gymId:'g',equipmentInstanceId:'bar',attachmentId:'none',load:increment,mode:'protocol_advance'});
                    assert.equal(r.status,'operation_review',JSON.stringify(r).slice(0,4000));
                    assert.equal((await screen.acceptPlanSettings({fingerprint:r.approvalFingerprint,accepted:true})).status,'transaction_committed');
                    return r.initialPercentageForecast;
                };
                day='2026-12-22';elapsedMs=0;screen=reopen();await screen.read();
                const fullBefore=structuredClone(w);
                w.finishedWorkouts[0].partialPercentageCompletion.eventId='bad-renewal';
                const badRequest={action:'advance',identity:{...identity,slotId:slots[1],exerciseId:'rdl'},blockId:'s2',
                    predecessorBlockId:'s1',revision:'bad-renewal',unit:'lb',inventory,increment:4,asOf:Date.parse(day+'T15:00Z')};
                assert.equal(reviewTrainingMax({workspace:w,plan:w.plans[0],request:badRequest}).reason,'EXACT_PERCENTAGE_OMISSION_REPLAY_REQUIRED');
                w=structuredClone(fullBefore);screen=reopen();await screen.read();
                await advanceSlot('s2',slots[0],2.5);
                const held=await advanceSlot('s2',slots[1],4);
                assert.equal(held.evidence.reason,'WAVE_HOLD_INITIAL_OMISSION');
                assert.equal(held.basis.load,166.5);assert.equal(held.evidence.completedExposures,2);
                assert.deepEqual(w.finishedWorkouts,originalHistory);assert.deepEqual(w.coachingReceipts,originalReceipts);
                for(const date of ['2026-12-22','2026-12-29','2027-01-05']){
                    day=date;elapsedMs=0;w=JSON.parse(JSON.stringify(w));screen=reopen();await screen.read();
                    const q=await screen.reviewStart({workspaceRevision:w.revision});
                    assert.equal(q.status,'workout_start_review',JSON.stringify(q).slice(0,4000));
                    assert.equal((await screen.acceptStart()).status,'training_ready');await finishActual(2);
                }
                day='2027-01-12';elapsedMs=0;screen=reopen();await screen.read();
                await advanceSlot('s3',slots[0],2.5);
                const earned=await advanceSlot('s3',slots[1],4);
                assert.equal(earned.evidence.reason,'WAVE_EARNED_INCREMENT',JSON.stringify(earned));
                assert.equal(earned.basis.load,170.5);
                const q=await screen.reviewStart({workspaceRevision:w.revision});assert.equal(q.status,'workout_start_review',JSON.stringify(q).slice(0,4000));
                assert.equal((await screen.acceptStart()).status,'training_ready');
                assert.equal(w.activeWorkout.issuance.exercises.find(e=>e.identity.slotId===slots[1]).percentageBasis.load,170.5);
                console.log('M3E_LATE_ENTRY_WAVE_RENEWAL',JSON.stringify({actualScreen:true,initialOmissionHold:true,completedExposures:2,
                    corruptedOmissionRefused:true,historyUnchanged:true,renewedBlockCompleted:true,earnedNextBasis:170.5,nextBlockIssued:true}));
            }
            console.log(extended?'M3E_PERMANENT_PARTIAL_PERCENTAGE_EXTENDED':'M3E_PERMANENT_PARTIAL_PERCENTAGE_LATE_ENTRY',JSON.stringify({actualScreen:true,withWarmups,
                ...(extended?{scheme,stopStage,auxiliaryReceipts:expectedAux,laterCorruptionRefused:true}:{}),preservedWorkingSets:performed.length,
                omittedWorkingSets:3,noFabricatedReceipt:true,corruptOmissionRefused:true,atomicConsent:true,lateWeek:2,thirdWeekIssuance:true,coldReplay:true}));
            return;
        }
        if(retryRecovery){
            w=JSON.parse(JSON.stringify(w));screen=reopen();await screen.read();
            const retry=(accepted=true,sourceRowId=calibration.id)=>screen.retrySameWorkoutPercentage({
                workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,slotId:slots[1],sourceRowId,accepted});
            assert.equal((await retry(false)).reason,'EXACT_PERCENTAGE_CALIBRATION_RETRY_REQUIRED');
            assert.equal((await retry(true,'wrong-row')).reason,'EXACT_PERCENTAGE_CALIBRATION_RETRY_REQUIRED');
            assert.deepEqual(w,saved);
            failCAS=true;assert.equal((await retry()).reason,'CONCURRENT_WORKSPACE_CHANGE');failCAS=false;assert.deepEqual(w,saved);
            assert.equal((await retry()).status,'training_ready');
            const extra=w.activeWorkout.rows.find(r=>r.percentageCalibrationRetry);
            assert.ok(extra);assert.equal(extra.retrySourceRowId,calibration.id);assert.equal(extra.status,'pending');
            assert.equal(extra.actual,null);assert.equal(extra.target.load,null);
            assert.deepEqual(w.activeWorkout.issuance,issuance);
            assert.equal((await event('undo',{rowId:calibration.id})).reason,'PERCENTAGE_CALIBRATION_EVIDENCE_PROTECTED');
            assert.equal((await retry()).reason,'EXACT_PERCENTAGE_CALIBRATION_RETRY_REQUIRED');
            assert.equal((await event('finish')).reason,'DEFERRED_PERCENTAGE_APPROVAL_REQUIRED');
            w=JSON.parse(JSON.stringify(w));screen=reopen();await screen.read();
            assert.equal(w.activeWorkout.rows.find(r=>r.id===calibration.id).actual.load,45);
            assert.equal((await event('complete',{rowId:extra.id,actual:{load:125,reps:5,rir:2,unit:'lb'}})).status,'training_ready');
            const second=await review(slots[1]);assert.equal(second.status,'same_workout_percentage_review',JSON.stringify(second));
            assert.equal(second.basis.discovery.rowId,extra.id);
            assert.equal((await approve(second)).status,'training_ready');
            for(const row of w.activeWorkout.rows.filter(r=>r.kind==='working'&&r.status==='pending'))
                assert.equal((await event('complete',{rowId:row.id,actual:{load:row.target.load,reps:row.target.reps,rir:row.target.rir,unit:'lb'}})).status,'training_ready');
            assert.equal((await event('finish')).status,'training_ready');
            const done=w.finishedWorkouts.at(-1),receipts=workoutReceipts(restoreWorkout(done).state);
            assert.deepEqual(receipts.receipts.map(r=>r.sets.length),[5,3]);
            assert.equal(receipts.warmupReceipts.length,auxiliaryCount+1);
            assert.deepEqual(receipts.receipts[0].sets.map(s=>[s.load,s.reps,s.rir]),
                saved.activeWorkout.rows.filter(r=>r.kind==='working'&&r.identity.slotId===slots[0]).map(r=>[r.actual.load,r.actual.reps,r.actual.rir]));
            assert.equal(receipts.warmupReceipts.find(r=>r.rowId===calibration.id).actual.load,45);
            assert.equal(receipts.warmupReceipts.find(r=>r.rowId===extra.id).actual.load,125);
            assert.deepEqual(receipts.receipts,w.coachingReceipts);
            assert.deepEqual(receipts.warmupReceipts,w.warmupReceipts);
            day='2026-12-08';elapsedMs=0;w=JSON.parse(JSON.stringify(w));screen=reopen();await screen.read();
            const next=await screen.reviewStart({workspaceRevision:w.revision});assert.equal(next.status,'workout_start_review',JSON.stringify(next));
            assert.equal((await screen.acceptStart()).status,'training_ready');
            assert.deepEqual(w.activeWorkout.issuance.exercises.map(e=>e.percentageBasis.load),[116.55,138.75]);
            console.log('M3E_PARTIAL_PERCENTAGE_CALIBRATION_RETRY',JSON.stringify({actualScreen:true,withWarmups,originalActualRetained:true,additionalActual:true,declineAndCASRefused:true,workingSets:8,auxiliaryReceipts:auxiliaryCount+1,coldReplay:true,nextWeekIssuance:true}));
            return;
        }
        w=JSON.parse(JSON.stringify(w));day='2026-12-08';screen=reopen();
        const cold=await screen.read();assert.equal(cold.selectionLocked,true);
        assert.deepEqual(cold.view.activeWorkout.issuance,issuance);
        assert.deepEqual(restoreWorkout(w.activeWorkout).state,saved.activeWorkout);
        assert.deepEqual(w.plans[0].trainingMaxBases,[first.basis]);
        assert.deepEqual(w.activeWorkout.rows.filter(r=>r.kind==='working'&&r.status==='performed').map(r=>r.id),performed.map(r=>r.id));
        assert.equal(w.activeWorkout.rows.find(r=>r.id===calibration.id).actual.load,45);
        assert.equal(workoutReceipts(w.activeWorkout).reason,'FINISHED_WORKOUT_REQUIRED');
        assert.equal((await screen.reviewStart({workspaceRevision:w.revision})).reason,'WORKOUT_REVIEW_STALE');
        assert.deepEqual(w,saved);
        console.log('M3E_PARTIAL_PERCENTAGE_STOP_REFUSAL',JSON.stringify({forecast:failed.reason,performedWorkingSets:5,
            pendingUnloadedSets:3,secondCalibrationActual:45,approvedBases:1,finishRefused:true,abandonRefused:true,
            planLevelBasisLocked:true,nextStartLocked:true,coldReplay:true,workspaceUnchanged:true}));
        return;
    }
    await startBoth();const priorId=w.activeWorkout.workoutId,original=structuredClone(w.activeWorkout.issuance);
    const a=await calibrate(slots[0],105);assert.equal((await approve(a)).status,'training_ready');
    assert.equal(w.plans[0].trainingMaxBases.length,1);
    const working=w.activeWorkout.rows.find(r=>r.identity.slotId===(sequential?slots[1]:slots[0])&&r.kind==='working');
    const lock=sequential?'DEFERRED_PERCENTAGE_APPROVAL_REQUIRED':'ALL_PERCENTAGE_CALIBRATIONS_REQUIRE_APPROVAL';
    assert.equal((await event('complete',{rowId:working.id,actual:{load:75,reps:5,rir:2,unit:'lb'}})).reason,lock);
    assert.equal((await event('skip',{rowId:working.id})).reason,lock);
    w=JSON.parse(JSON.stringify(w));screen=reopen();await screen.read();
    assert.deepEqual(w.activeWorkout.issuance,original);
    const pending=await calibrate(slots[1],125);assert.equal(pending.basis.load,138.75);
    const partial=structuredClone(w);
    for(const corruption of ['missing','altered','orphan']){
        w=structuredClone(partial);
        if(corruption==='missing')w.plans[0].trainingMaxBases=[];
        if(corruption==='altered')w.plans[0].trainingMaxBases[0].revision='altered-revision';
        if(corruption==='orphan')w.plans[0].trainingMaxBases.push(structuredClone(pending.basis));
        const damaged=structuredClone(w);
        assert.equal((await review(slots[1])).reason,'SAME_WORKOUT_PERCENTAGE_REGISTRY_RECONCILIATION_REQUIRED');
        assert.equal((await abandon()).reason,'SAME_WORKOUT_PERCENTAGE_REGISTRY_RECONCILIATION_REQUIRED');
        assert.deepEqual(w,damaged);
    }
    w=structuredClone(partial);failCAS=true;assert.equal((await abandon()).reason,'CONCURRENT_WORKSPACE_CHANGE');failCAS=false;assert.deepEqual(w,partial);
    assert.equal((await abandon()).reason,'PERCENTAGE_CALIBRATION_ABANDONED');
    assert.equal(w.activeWorkout,null);assert.deepEqual(w.plans[0].trainingMaxBases,[]);assert.deepEqual(w.coachingReceipts,[]);
    assert.equal(w.warmupReceipts.length,auxiliaryCount);assert.equal(w.finishedWorkouts[0].workoutId,priorId);
    assert.equal(verifySameWorkoutPercentageBasis(w,a.basis,Date.parse(day+'T16:00Z')),false);
    assert.deepEqual(w.finishedWorkouts[0].abandonedPercentageDiscovery.revokedBasisRevisions,[a.basis.revision]);
    assert.deepEqual(restoreWorkout(w.finishedWorkouts[0]).state,w.finishedWorkouts[0]);
    assert.equal(w.plans[0].weeks[0].status,'planned');
    await startBoth();const id=w.activeWorkout.workoutId;assert.notEqual(id,priorId);
    const first=await calibrate(slots[0],105);assert.equal((await approve(first)).status,'training_ready');
    if(sequential){
        assert.equal(w.activeWorkout.issuance.percentageDiscoverySequence,'per-slot-v1');
        for(const row of w.activeWorkout.rows.filter(r=>r.identity.slotId===slots[0]&&r.kind==='working'))
            assert.equal((await event('complete',{rowId:row.id,actual:{load:row.target.load,reps:row.target.reps,rir:row.target.rir,unit:'lb'}})).status,'training_ready');
        const worked=structuredClone(w);
        assert.equal((await abandon()).reason,'EXACT_UNAPPROVED_CALIBRATION_ABANDONMENT_REQUIRED');
        assert.equal((await event('finish')).reason,'DEFERRED_PERCENTAGE_APPROVAL_REQUIRED');
        assert.deepEqual(w,worked);
        w=JSON.parse(JSON.stringify(w));screen=reopen();await screen.read();
        assert.equal(w.activeWorkout.workoutId,id);assert.deepEqual(w.activeWorkout,worked.activeWorkout);
        assert.equal(w.plans[0].trainingMaxBases.length,1);
        assert.equal(w.plans[0].calendar.entries.find(e=>e.workoutId===id).status,'issued');
        assert.deepEqual(restoreWorkout(w.activeWorkout).state,w.activeWorkout);
    }
    const second=await calibrate(slots[1],125);assert.equal((await approve(second)).status,'training_ready');
    assert.deepEqual(w.plans[0].trainingMaxBases.map(b=>b.load),[116.55,138.75]);
    assert.notEqual((await abandon()).status,'training_ready');
    w=JSON.parse(JSON.stringify(w));screen=reopen();await screen.read();
    for(const row of w.activeWorkout.rows.filter(r=>r.kind==='working'&&r.status==='pending'))assert.equal((await event('complete',{rowId:row.id,actual:{load:row.target.load,reps:row.target.reps,rir:row.target.rir,unit:'lb'}})).status,'training_ready');
    assert.equal((await event('finish')).status,'training_ready');
    const done=w.finishedWorkouts.at(-1),receipts=workoutReceipts(restoreWorkout(done).state);
    assert.equal(receipts.receipts.length,2);assert.deepEqual(receipts.receipts.map(r=>r.sets.length),[5,3]);assert.equal(receipts.warmupReceipts.length,auxiliaryCount);
    assert.deepEqual(receipts.receipts,w.coachingReceipts);
    day='2026-12-08';elapsedMs=0;
    const next=await screen.reviewStart({workspaceRevision:w.revision});assert.equal(next.status,'workout_start_review',JSON.stringify(next).slice(0,4000));
    assert.equal((await screen.acceptStart()).status,'training_ready');
    assert.deepEqual(w.activeWorkout.issuance.exercises.map(e=>e.percentageBasis.load),[116.55,138.75]);
    if(sequential)console.log('M3E_SAME_WORKOUT_PERCENTAGE_SEQUENTIAL',JSON.stringify({actualScreen:true,withWarmups,slots:2,firstSlotWorkBeforeSecondApproval:true,unapprovedSlotLocked:true,postWorkAbandonRefused:true,prematureFinishRefused:true,activeOccurrenceRetained:true,exactColdResume:true,workingSets:8,receiptSeparation:true,nextWeekIssuance:true}));
    else console.log(withWarmups?'M3E_SAME_WORKOUT_PERCENTAGE_MULTISLOT_WARMUPS':'M3E_SAME_WORKOUT_PERCENTAGE_MULTISLOT',JSON.stringify({actualScreen:true,slots:2,preparationRows:auxiliaryCount-2,calibrationRows:2,partialApproval:true,allWorkLocked:true,atomicAbandonment:true,revokedExactBasis:true,missingAlteredOrphanRegistryRefused:true,revokedBasisRefused:true,auxiliaryActualsRetained:true,coldReplay:true,workingSets:8,nextWeekIssuance:true}));
}
for(const [withWarmups,sequential] of [[false,false],[true,false],[false,true],[true,true]])test('actual same workout percentage calibration approval supports two independent slots with atomic partial abandonment'+(withWarmups?' with preparation':'')+(sequential?' sequential':''),()=>twoSlotCalibrationJourney(withWarmups,sequential));
test('permanent stop after actual percentage work and an unusable second calibration preserves the issued occurrence',()=>twoSlotCalibrationJourney(false,true,true));

for(const withWarmups of [false,true])test('permanent stop after actual percentage work permits a reviewed additional real calibration attempt'+(withWarmups?' with preparation':''),()=>twoSlotCalibrationJourney(withWarmups,true,true,true));

for(const withWarmups of [false,true])test('permanent stop after actual percentage work closes only the omitted slot and issues weeks two and three'+(withWarmups?' with preparation':''),()=>twoSlotCalibrationJourney(withWarmups,true,true,false,true));

for(const withWarmups of [false,true])for(const [scheme,stopStage] of [['jt','failed'],['rippler','before'],['rippler','retry-pending'],['rippler','retry-performed']])
    test('permanent stop after actual percentage work supports '+scheme+' '+stopStage+' '+withWarmups,()=>twoSlotCalibrationJourney(withWarmups,true,true,false,true,{scheme,stopStage,extended:true}));

test('permanent stop after actual percentage work renews a late-entry wave conservatively then earns an increment from a complete wave',
    ()=>twoSlotCalibrationJourney(false,true,true,false,true,{extended:true,renewal:true}));

test('actual registered stale initial training max proposal requires fresh completed evidence and never mutates prior basis',async()=>{
    const {reviewGymRegistryUpdate,applyGymRegistryUpdate}=await import('./gym-registry.mjs');
    const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
    const {createBrowserTrainingController}=await import('./browser-training-controller.mjs');
    const {fingerprint}=await import('./plan-operations.mjs');
    const {reviewStaleInitialTrainingMax}=await import('./training-max.mjs');
    let w=setup(),serial=0,elapsedMs=0;
    const gym={id:'g',label:'Gym',active:true,equipment:['barbell','bench','rack'],stocks:[{id:'stock',label:'Stock',inventory}],
        movements:[{exerciseId:identity.exerciseId,defaultId:'bar',variants:[{id:'bar',label:'Bar',active:true,stockId:'stock',attachments:['none'],defaultAttachmentId:'none'}]}]};
    const q={operationId:'stale-gym',expectedWorkspaceRevision:0,expectedRegistryRevision:0,defaultGymId:'g',gyms:[gym]};
    const review=await reviewGymRegistryUpdate(w,q);assert.equal(review.status,'gym_registry_review');
    w=(await applyGymRegistryUpdate(w,{request:q,review,approval:{accepted:true,fingerprint:review.approvalFingerprint}})).workspace;
    w=await bind(w,{...initial,asOf:Date.parse('2026-10-01T12:00Z')});
    const store={read:async()=>structuredClone(w),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==w.revision||expected.fingerprint!==await fingerprint(w))return false;
        w=structuredClone(next);return true;
    }};
    const clock=()=>({timebaseId:'stale-review',elapsedMs,wallMs:initial.asOf+elapsedMs});
    const screen=createTrainingScreenSession(createBrowserTrainingController(store),{today:()=> '2026-12-01',clock,newId:()=> 'stale-'+(++serial)});
    await screen.read();
    const start=await screen.reviewFreestyleStart({workspaceRevision:w.revision,choices:[{exerciseId:identity.exerciseId,gymId:'g',equipmentInstanceId:'bar',
        attachmentId:'none',targets:[{load:115,reps:5,rir:2,restSeconds:120,unit:'lb'}]}]});
    assert.equal(start.status,'freestyle_issuance_review',JSON.stringify(start));
    assert.equal((await screen.acceptFreestyleStart({accepted:true,review:start})).status,'training_ready');
    const row=w.activeWorkout.rows[0],source={workoutId:w.activeWorkout.workoutId,rowId:row.id};
    elapsedMs+=1000;assert.equal((await screen.event({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,type:'complete',rowId:row.id,
        actual:{load:115,reps:5,rir:2,unit:'lb'}})).status,'training_ready');
    const request=()=>({blockId:'s1',identity,unit:'lb',expectedBasisRevision:'tm1',revision:'tm-review',asOf:clock().wallMs,
        trainingMaxPercent:85,discoverySource:source});
    assert.equal(reviewStaleInitialTrainingMax({workspace:w,plan:w.plans[0],request:request()}).reason,'STALE_MAX_EXACT_REVIEW_REQUIRED');
    elapsedMs+=1000;assert.equal((await screen.event({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,type:'finish'})).status,'training_ready');
    w=JSON.parse(JSON.stringify(w));const before=structuredClone(w);
    const r=reviewStaleInitialTrainingMax({workspace:w,plan:w.plans[0],request:request()});
    assert.equal(r.status,'stale_training_max_review',JSON.stringify(r));
    assert.equal(r.previousBasis.load,250);assert.equal(r.proposedLoad,120.55);
    assert.equal(r.daysSinceApproval,61);assert.equal(r.mayApply,false);assert.equal(r.mayAutoApply,false);
    assert.equal(r.forecasts.length,4);assert.deepEqual(w,before);
    const corrupted=structuredClone(w);corrupted.coachingReceipts[0].sets[0].load=120;
    assert.equal(reviewStaleInitialTrainingMax({workspace:corrupted,plan:corrupted.plans[0],request:request()}).reason,'FRESH_COMPLETED_MAX_EVIDENCE_REQUIRED');
    assert.equal(reviewStaleInitialTrainingMax({workspace:w,plan:w.plans[0],request:{...request(),expectedBasisRevision:'wrong'}}).reason,'STALE_UNISSUED_INDIVIDUAL_BASIS_REQUIRED');
    const issued=startScheduledWorkout(w,{
        expectedWorkspaceRevision:w.revision,expectedPlanRevision:w.plans[0].revision,planId:'p',workoutId:'stale-issued',
        sessionId:calendarToday(w.plans[0],'2026-12-01').next.id,today:'2026-12-01',issuedAt:Date.parse('2026-12-01T15:00Z'),
        equipment:[{slotId:identity.slotId,gymId:'g',equipmentInstanceId:'bar',attachmentId:'none',inventory}]});
    assert.equal(issued.status,'training_ready',JSON.stringify(issued));
    assert.equal(reviewStaleInitialTrainingMax({workspace:issued.workspace,plan:issued.workspace.plans[0],request:request()}).reason,'STALE_MAX_EXACT_REVIEW_REQUIRED');
    const scopeId=JSON.stringify(['s1',identity.slotId,identity.exerciseId]),args={workspaceRevision:w.revision,scopeId,gymId:'g',
        equipmentInstanceId:'bar',attachmentId:'none',mode:'replace_stale',discoverySource:source,trainingMaxPercent:85,load:120.55};
    const discovery=await screen.readPercentageDiscovery({...args,planId:'p'});
    assert.equal(discovery.status,'stale_training_max_review',JSON.stringify(discovery));
    const preview=await screen.reviewInitialPercentageBasis(args);
    assert.equal(preview.status,'operation_review',JSON.stringify(preview));assert.deepEqual(w,before);
    assert.equal((await screen.acceptPlanSettings({accepted:false,fingerprint:preview.approvalFingerprint})).reason,'EXACT_PLAN_SETTINGS_APPROVAL_REQUIRED');
    assert.deepEqual(w,before);
    const wrong=await screen.reviewInitialPercentageBasis({...args,load:125});assert.notEqual(wrong.status,'operation_review');
    const accepted=await screen.reviewInitialPercentageBasis(args);assert.equal(accepted.status,'operation_review',JSON.stringify(accepted));
    const applied=await screen.acceptPlanSettings({accepted:true,fingerprint:accepted.approvalFingerprint});
    assert.equal(applied.status,'transaction_committed',JSON.stringify(applied));
    assert.deepEqual(w.finishedWorkouts,before.finishedWorkouts);assert.deepEqual(w.coachingReceipts,before.coachingReceipts);
    assert.deepEqual(w.plans[0].weeks,before.plans[0].weeks);assert.deepEqual(w.plans[0].calendar,before.plans[0].calendar);
    const replacement=w.plans[0].trainingMaxBases[0];
    assert.equal(replacement.load,120.55);assert.deepEqual(replacement.staleReplacement,[{revision:'tm1',load:250,approvedAt:Date.parse('2026-10-01T12:00Z')}]);
    const cold=JSON.parse(JSON.stringify(w)),next=startScheduledWorkout(cold,globalStart(cold));
    assert.equal(next.status,'training_ready',JSON.stringify(next));assert.deepEqual(next.workspace.activeWorkout.rows.map(r=>r.target.load),[75,90,100]);
    const damaged=structuredClone(cold);damaged.coachingReceipts[0].sets[0].load=120;
    assert.equal(startScheduledWorkout(damaged,globalStart(damaged)).reason,'INITIAL_PERCENTAGE_SOURCE_RECONCILIATION_REQUIRED');
    console.log('M3E_STALE_INITIAL_TRAINING_MAX_REPLACEMENT',JSON.stringify({previous:250,replaced:120.55,actualSource:true,exactConsent:true,coldIssuance:true,corruptionRefused:true,priorBasisRetained:true,historyUnchanged:true}));
    function globalStart(x){return {expectedWorkspaceRevision:x.revision,expectedPlanRevision:x.plans[0].revision,planId:'p',workoutId:'replacement-start',
        sessionId:calendarToday(x.plans[0],'2026-12-01').next.id,today:'2026-12-01',issuedAt:Date.parse('2026-12-01T15:00Z'),
        equipment:[{slotId:identity.slotId,gymId:'g',equipmentInstanceId:'bar',attachmentId:'none',inventory}]};}
    console.log('M3E_STALE_INITIAL_TRAINING_MAX_REVIEW',JSON.stringify({previous:250,proposed:120.55,days:61,actualCompletedSource:true,immutable:true,corruptRefused:true,readOnly:true}));
});


for(const percent of [85,90])test('actual reviewed same-workout training-max fraction '+percent,async()=>{
    const scheme='531',tier='t1',withWarmups=false,expectedMax=percent===85?120.55:127.65,expectedLoads=percent===85?[75,90,100]:[80,95,105];    const {reviewGymRegistryUpdate,applyGymRegistryUpdate}=await import('./gym-registry.mjs');
    const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
    const {createBrowserTrainingController}=await import('./browser-training-controller.mjs');
    const {fingerprint}=await import('./plan-operations.mjs');
    const {workoutReceipts}=await import('./session-runtime.mjs');
    let w=setup(scheme,tier),serial=0,elapsedMs=0,day='2026-12-01',failCAS=false;
    w.plans[0].preferences.includeWarmups=withWarmups;
    const prepCount=withWarmups?3:0;
    const gym={id:'g',label:'Gym',active:true,equipment:['barbell','rack','bench'],
        stocks:[{id:'stock',label:'Bar stock',inventory}],
        movements:[{exerciseId:'barbell_bench',defaultId:'bar',variants:[{id:'bar',label:'Bar',active:true,stockId:'stock',attachments:['none'],defaultAttachmentId:'none'}]}]};
    const q={operationId:'same-workout-gym',expectedWorkspaceRevision:0,expectedRegistryRevision:0,defaultGymId:'g',gyms:[gym]};
    const gr=await reviewGymRegistryUpdate(w,q);assert.equal(gr.status,'gym_registry_review');
    w=(await applyGymRegistryUpdate(w,{request:q,review:gr,approval:{accepted:true,fingerprint:gr.approvalFingerprint}})).workspace;
    const store={read:async()=>structuredClone(w),compareAndSwap:async(expected,next)=>{
        if(failCAS||expected.revision!==w.revision||expected.fingerprint!==await fingerprint(w))return false;
        w=structuredClone(next);return true;
    }};
    const reopen=()=>createTrainingScreenSession(createBrowserTrainingController(store),{today:()=>day,
        clock:()=>({timebaseId:'same-workout-test',elapsedMs,wallMs:Date.parse(day+'T15:00Z')+elapsedMs}),newId:()=> 'same-workout-'+(++serial)});
    let screen=reopen();await screen.read();
    const before=structuredClone(w);
    const preview=await screen.reviewStart({workspaceRevision:w.revision,percentageDiscoverySlotIds:[identity.slotId]});
    assert.equal(preview.status,'workout_start_review',JSON.stringify(preview).slice(0,4000));
    assert.deepEqual(w,before);
    assert.equal((await screen.acceptStart()).status,'training_ready');
    let id=w.activeWorkout.workoutId,originalIssuance=structuredClone(w.activeWorkout.issuance);
    assert.equal(w.activeWorkout.rows.length,expectedLoads.length+1+prepCount);assert.equal(w.activeWorkout.rows[0].kind,'warmup');
    assert.ok(w.activeWorkout.rows.every(r=>r.issuedTarget.load===null));
    let cal=w.activeWorkout.rows[prepCount].id,work=w.activeWorkout.rows[prepCount+1].id;
    const event=async(type,extra={})=>{elapsedMs+=1000;return screen.event({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,type,...extra});};
    const review=()=>screen.reviewSameWorkoutPercentage({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,slotId:identity.slotId,trainingMaxPercent:percent});
    const approve=(r,accepted=true)=>screen.acceptSameWorkoutPercentage({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,review:r,accepted});
    assert.equal((await event('complete',{rowId:work,actual:{load:75,reps:5,rir:3,unit:'lb'}})).reason,'DEFERRED_PERCENTAGE_APPROVAL_REQUIRED');
    const prepare=async()=>{
        if(!withWarmups)return;
        assert.equal((await event('complete',{rowId:cal,actual:{load:115,reps:5,rir:2,unit:'lb'}})).reason,'CALIBRATION_PREPARATION_ORDER_REQUIRED');
        const rows=w.activeWorkout.rows.slice(0,prepCount);
        for(const [i,row] of rows.entries())assert.equal((await event('complete',{rowId:row.id,actual:{load:[45,65,85][i],reps:row.target.reps,rir:null,unit:'lb'}})).status,'training_ready');
        assert.equal((await event('undo',{rowId:rows[0].id})).reason,'CALIBRATION_PREPARATION_UNDO_ORDER_REQUIRED');
    };
    await prepare();
    const abandonedLoad=scheme==='531'?100:45;
    assert.equal((await event('complete',{rowId:cal,actual:{load:abandonedLoad,reps:5,rir:2,unit:'lb'}})).status,'training_ready');
    const rejected=await review();
    if(scheme==='531')assert.equal(rejected.reason,'SAME_WORKOUT_PERCENTAGE_BLOCK_FORECAST_UNRESOLVED');
    else assert.ok(['SAME_WORKOUT_PERCENTAGE_FORECAST_UNRESOLVED','SAME_WORKOUT_PERCENTAGE_BLOCK_FORECAST_UNRESOLVED'].includes(rejected.reason),JSON.stringify(rejected));
    const abandonedId=id,priorSession=w.plans[0].calendar.entries.find(e=>e.workoutId===id).id;
    const abandon=accepted=>screen.abandonSameWorkoutPercentage({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,slotId:identity.slotId,accepted});
    assert.notEqual((await abandon(false)).status,'training_ready');
    const abandoned=await abandon(true);assert.equal(abandoned.reason,'PERCENTAGE_CALIBRATION_ABANDONED',JSON.stringify(abandoned).slice(0,4000));
    assert.equal(w.activeWorkout,null);assert.equal(w.plans[0].trainingMaxBases.length,0);
    assert.equal(w.coachingReceipts.length,0);assert.equal(w.warmupReceipts.length,prepCount+1);assert.equal(w.warmupReceipts.at(-1).actual.load,abandonedLoad);
    assert.equal(w.plans[0].calendar.entries.find(e=>e.id===priorSession).status,'planned');
    assert.equal(w.plans[0].weeks[0].status,'planned');
    assert.deepEqual(restoreWorkout(w.finishedWorkouts[0]).state,w.finishedWorkouts[0]);
    assert.equal(w.finishedWorkouts[0].workoutId,abandonedId);
    // Try the same reopened occurrence with damaged auxiliary history. No working
    // evidence exists, but the saved attempt cannot simply be ignored.
    const restartRequest=state=>({...start(state,0),workoutId:'reopen-integrity-probe',
        issuedAt:Date.parse(day+'T15:00Z')+elapsedMs+1000,percentageDiscoverySlotIds:[identity.slotId]});
    const damagedAbandon=structuredClone(w);damagedAbandon.warmupReceipts=[];
    assert.equal(startScheduledWorkout(damagedAbandon,restartRequest(damagedAbandon)).reason,'KNOWN_WORKOUT_RECEIPT_REPAIR_REQUIRED');
    const duplicateAbandon=structuredClone(w);duplicateAbandon.finishedWorkouts.push(structuredClone(w.finishedWorkouts[0]));
    assert.equal(startScheduledWorkout(duplicateAbandon,restartRequest(duplicateAbandon)).reason,'AMBIGUOUS_KNOWN_WORKOUT');
    assert.equal((await screen.reviewStart({workspaceRevision:w.revision,percentageDiscoverySlotIds:[identity.slotId]})).status,'workout_start_review');
    assert.equal((await screen.acceptStart()).status,'training_ready');
    id=w.activeWorkout.workoutId;assert.notEqual(id,abandonedId);originalIssuance=structuredClone(w.activeWorkout.issuance);
    cal=w.activeWorkout.rows[prepCount].id;work=w.activeWorkout.rows[prepCount+1].id;
    await prepare();
    assert.equal((await event('complete',{rowId:cal,actual:{load:115,reps:5,rir:2,unit:'lb',rirSource:'reported'}})).status,'training_ready');
    w=JSON.parse(JSON.stringify(w));screen=reopen();await screen.read();
    const reviewed=await review();assert.equal(reviewed.status,'same_workout_percentage_review',JSON.stringify(reviewed).slice(0,4000));
    assert.equal(reviewed.trainingMaxPercent,percent);assert.equal(reviewed.basis.discovery.trainingMaxPercent,percent);
    assert.equal(reviewed.basis.load,expectedMax);assert.equal(reviewed.forecasts.length,scheme==='531'?4:3);
    assert.deepEqual(reviewed.targets.map(t=>t.load),expectedLoads);
    const unapproved=structuredClone(w);
    const forged=structuredClone(reviewed);forged.trainingMaxPercent=percent===85?90:85;
    assert.notEqual((await approve(forged)).status,'training_ready');
    assert.notEqual((await approve(reviewed,false)).status,'training_ready');
    failCAS=true;assert.equal((await approve(reviewed)).reason,'CONCURRENT_WORKSPACE_CHANGE');failCAS=false;
    assert.deepEqual(w,unapproved);
    assert.equal((await approve(reviewed)).status,'training_ready');
    assert.equal(w.activeWorkout.workoutId,id);assert.deepEqual(w.activeWorkout.issuance,originalIssuance);
    assert.equal(w.plans[0].trainingMaxBases[0].load,expectedMax);
    assert.deepEqual(w.activeWorkout.rows.slice(prepCount+1).map(r=>r.issuedTarget.load),expectedLoads);
    assert.equal(w.activeWorkout.rows[prepCount].actual.load,115);
    assert.equal((await event('undo',{rowId:cal})).reason,'PERCENTAGE_CALIBRATION_EVIDENCE_PROTECTED');
    assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(w.activeWorkout))).state,w.activeWorkout);
    w=JSON.parse(JSON.stringify(w));screen=reopen();await screen.read();
    for(const row of w.activeWorkout.rows.filter(r=>r.kind==='working'))
        assert.equal((await event('complete',{rowId:row.id,actual:{load:row.target.load,reps:row.target.reps,rir:row.target.rir,unit:'lb'}})).status,'training_ready');
    assert.equal((await event('finish')).status,'training_ready');
    const done=w.finishedWorkouts.at(-1),receipts=workoutReceipts(restoreWorkout(done).state);
    assert.equal(done.workoutId,id);assert.equal(receipts.receipts.length,1);assert.equal(receipts.receipts[0].sets.length,expectedLoads.length);
    assert.deepEqual(receipts.receipts,w.coachingReceipts);assert.deepEqual(receipts.warmupReceipts,w.warmupReceipts.filter(r=>r.workoutId===id));
    assert.equal(receipts.warmupReceipts.length,prepCount+1);assert.equal(receipts.warmupReceipts.at(-1).actual.load,115);
    assert.deepEqual(receipts.receipts[0].percentageBasis,w.plans[0].trainingMaxBases[0]);
    day='2026-12-08';elapsedMs=0;
    const next=startScheduledWorkout(w,start(w,1));assert.equal(next.status,'training_ready',JSON.stringify(next).slice(0,4000));
    assert.equal(next.workspace.activeWorkout.issuance.exercises[0].percentageBasis.load,expectedMax);
    const missing=structuredClone(w);missing.warmupReceipts=missing.warmupReceipts.filter(r=>r.workoutId!==id);
    assert.equal(startScheduledWorkout(missing,start(missing,1)).reason,'SAME_WORKOUT_PERCENTAGE_SOURCE_RECONCILIATION_REQUIRED');
    const altered=structuredClone(w);altered.finishedWorkouts.find(s=>s.workoutId===id).rows[0].actual.load=110;
    assert.equal(startScheduledWorkout(altered,start(altered,1)).reason,'SAME_WORKOUT_PERCENTAGE_SOURCE_RECONCILIATION_REQUIRED');
    const duplicate=structuredClone(w);duplicate.finishedWorkouts.push(structuredClone(done));
    assert.equal(startScheduledWorkout(duplicate,start(duplicate,1)).reason,'SAME_WORKOUT_PERCENTAGE_SOURCE_RECONCILIATION_REQUIRED');
    console.log('M3E_SAME_WORKOUT_TRAINING_MAX_FRACTION',JSON.stringify({percent,observed:115,trainingMax:expectedMax,issuedLoads:expectedLoads,actualScreen:true,exactConsent:true,coldReplay:true,laterIssuance:true,corruptSourceRefused:true}));
});
