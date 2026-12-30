import test from 'node:test';
import assert from 'node:assert/strict';
import {readGymRegistry,reviewGymRegistryUpdate,applyGymRegistryUpdate,commitGymRegistryUpdate,reviewGymBinding,validateGymBindings,historyEquipmentLabels,validBenchAngle,benchAngleLabel,attachmentDisplayLabel,equipmentSetupLabel,validPulleyPosition,pulleyPositionLabel,registeredSetupMetadata,setupScopeDisplayLabel,indexSetupScopeLabels} from './gym-registry.mjs';
import {fingerprint} from './plan-operations.mjs';
import {issueWorkout,reduceWorkout,workoutReceipts} from './session-runtime.mjs';
const stock=(id,inventory)=>({id,label:id,inventory});
const variant=(id,stockId,active=true,attachments=['none'])=>({id,label:id,stockId,active,attachments,defaultAttachmentId:attachments[0]});
const gym=(id,unit='lb')=>({id,label:id,active:true,equipment:['machine','smith','barbell'],
    stocks:[stock('rack',{kind:'grid',unit,minimum:10,maximum:100,increment:5}),
        stock('alternate',{kind:'exact',unit,loads:[7.5,12.5,17.5]}),
        stock('smith',{kind:'smith',unit,barWeight:0,platePairs:[{weight:5,pairs:2}]}),
        stock('bar',{kind:'barbell',unit,barWeight:45,platePairs:[{weight:5,pairs:2}]})],
    movements:[{exerciseId:'cable_curl',defaultId:'A',variants:[variant('A','rack',true,['rope','straight']),variant('B','alternate',true,['rope'])]},
        {exerciseId:'incline_smith',defaultId:'S',variants:[variant('S','smith')]},
        {exerciseId:'barbell_bench',defaultId:'bar',variants:[variant('bar','bar')]}]});
async function args(w,gyms,defaultGymId,operationId){
    const request={operationId,expectedWorkspaceRevision:w.revision,expectedRegistryRevision:w.gymRegistry?.revision??0,gyms,defaultGymId};
    const review=await reviewGymRegistryUpdate(w,request);
    assert.equal(review.status,'gym_registry_review',JSON.stringify(review));
    return {request,review,approval:{accepted:true,fingerprint:review.approvalFingerprint}};
}
test('gym registry retains exact stock and independent machine/attachment scope, default switching and CAS',async()=>{
    const original={revision:0,plans:[],history:[{actual:40}],coachingReceipts:[{id:'existing'}]};
    let saved=structuredClone(original);const store={async read(){return structuredClone(saved);},async compareAndSwap(expected,next){
        if(expected.revision!==saved.revision||expected.fingerprint!==await fingerprint(saved)||next.revision!==saved.revision+1)return false;
        saved=structuredClone(next);return true;}};
    const first=await args(saved,[gym('home'),gym('travel','kg')],'home','create');
    assert.equal((await applyGymRegistryUpdate(saved,{...first,approval:{accepted:false}})).reason,'EXACT_GYM_APPROVAL_REQUIRED');
    assert.equal((await commitGymRegistryUpdate(store,first)).status,'gym_registry_update_ready');
    assert.equal((await commitGymRegistryUpdate(store,first)).status,'gym_registry_already_applied');
    const q={exerciseId:'cable_curl',slotId:'curl'};
    const a=reviewGymBinding(saved,q),b=reviewGymBinding(saved,{...q,equipmentInstanceId:'B'});
    assert.equal(a.binding.equipmentInstanceId,'A');assert.equal(a.binding.attachmentId,'rope');
    assert.deepEqual(b.binding.inventory.loads,[7.5,12.5,17.5]);
    assert.equal(reviewGymBinding(saved,{...q,equipmentInstanceId:'B',attachmentId:'straight'}).reason,'ATTACHMENT_NOT_CONFIGURED');
    assert.equal(reviewGymBinding(saved,{slotId:'s',exerciseId:'incline_smith'}).binding.inventory.barWeight,0);
    assert.equal(reviewGymBinding(saved,{slotId:'b',exerciseId:'barbell_bench'}).binding.inventory.barWeight,45);
    const switched=await args(saved,readGymRegistry(saved).registry.gyms,'travel','switch');
    assert.equal((await commitGymRegistryUpdate(store,switched)).status,'gym_registry_update_ready');
    const now=reviewGymBinding(saved,q);assert.equal(now.binding.gymId,'travel');assert.equal(now.binding.inventory.unit,'kg');
    assert.deepEqual(saved.history,original.history);assert.deepEqual(saved.coachingReceipts,original.coachingReceipts);
    saved=JSON.parse(JSON.stringify(saved));assert.equal(readGymRegistry(saved).registry.defaultGymId,'travel');
    const session={exercises:[{slotId:'curl',exerciseId:'cable_curl'}]};
    assert.equal(validateGymBindings(saved,session,[now.binding]).status,'gym_bindings_ready');
    assert.equal(validateGymBindings(saved,session,[{...now.binding,inventory:{...now.binding.inventory,maximum:999}}]).reason,'GYM_STOCK_CHANGED_OR_UNREVIEWED');
    assert.equal((await applyGymRegistryUpdate(saved,{...switched,request:{...switched.request,defaultGymId:'home'}})).reason,'GYM_OPERATION_ID_CONFLICT');
});
test('gym editing protects historical scopes, rejects invalid stock and locks active issued workouts',async()=>{
    let w={revision:0,plans:[]};w=(await applyGymRegistryUpdate(w,await args(w,[gym('home')],'home','create'))).workspace;
    const q={operationId:'edit',expectedWorkspaceRevision:w.revision,expectedRegistryRevision:1,defaultGymId:'home',gyms:[gym('home')]};
    q.gyms[0].movements[0].variants.pop();
    assert.equal((await reviewGymRegistryUpdate(w,q)).reason,'HISTORICAL_EQUIPMENT_IDENTITY_REQUIRED');
    q.gyms=[gym('home')];q.gyms[0].stocks[0].inventory.increment=0;
    assert.equal((await reviewGymRegistryUpdate(w,q)).reason,'INVALID_GYM_CONFIGURATION');
    q.gyms=[gym('home')];q.gyms[0].movements[0].variants[0].active=false;
    assert.equal((await reviewGymRegistryUpdate(w,q)).reason,'INVALID_GYM_CONFIGURATION');
    q.gyms[0].movements[0].defaultId='B';q.gyms[0].movements[0].legacyHistoryMachineId='A';
    assert.equal((await reviewGymRegistryUpdate({...w,activeWorkout:{workoutId:'w'}},q)).reason,'ACTIVE_WORKOUT_USES_THIS_EQUIPMENT');
    const r=await reviewGymRegistryUpdate(w,q);
    assert.equal(r.status,'gym_registry_review');w=(await applyGymRegistryUpdate(w,{request:q,review:r,approval:{accepted:true,fingerprint:r.approvalFingerprint}})).workspace;
    const pick=reviewGymBinding(w,{exerciseId:'cable_curl',slotId:'curl'});
    assert.equal(pick.binding.equipmentInstanceId,'B');assert.equal(pick.legacyHistoryMachineId,'A');
    assert.equal(reviewGymBinding(w,{exerciseId:'cable_curl',slotId:'curl',equipmentInstanceId:'A'}).reason,'ACTIVE_EQUIPMENT_INSTANCE_REQUIRED');
});

test('migrated physical load convention rejects a later stock basis change while retaining ordinary reviewed fixed loads',async()=>{
    let w={revision:0,plans:[]};
    const g=gym('home');
    g.stocks.push(stock('rack:dumbbell',{kind:'exact',unit:'lb',loads:[10,20,30]}),
        stock('bodyweight',{kind:'exact',unit:'lb',loads:[0]}));
    g.movements[2].variants.push(variant('wrong-smith','smith'),variant('wrong-dumbbell','rack:dumbbell'),
        variant('fixed-bar','alternate'));
    g.movements.push({exerciseId:'pushup',defaultId:'body',variants:[variant('body','bodyweight'),variant('loaded','rack')]});
    w=(await applyGymRegistryUpdate(w,await args(w,[g],'home','convention-create'))).workspace;
    const session={exercises:[{slotId:'bench',exerciseId:'barbell_bench',prescription:{legacyLoadingConvention:'barbell_total'}}]};
    const bind=id=>reviewGymBinding(w,{slotId:'bench',exerciseId:'barbell_bench',equipmentInstanceId:id}).binding;
    assert.equal(validateGymBindings(w,session,[bind('bar')]).status,'gym_bindings_ready');
    assert.equal(validateGymBindings(w,session,[bind('fixed-bar')]).status,'gym_bindings_ready');
    assert.equal(validateGymBindings(w,session,[bind('wrong-smith')]).reason,'LEGACY_LOAD_CONVENTION_STOCK_MISMATCH');
    assert.equal(validateGymBindings(w,session,[bind('wrong-dumbbell')]).reason,'LEGACY_LOAD_CONVENTION_STOCK_MISMATCH');
    const bw={exercises:[{slotId:'pushup',exerciseId:'pushup',prescription:{legacyLoadingConvention:'bodyweight'}}]};
    const body=id=>reviewGymBinding(w,{slotId:'pushup',exerciseId:'pushup',equipmentInstanceId:id}).binding;
    assert.equal(validateGymBindings(w,bw,[body('body')]).status,'gym_bindings_ready');
    assert.equal(validateGymBindings(w,bw,[body('loaded')]).reason,'LEGACY_LOAD_CONVENTION_STOCK_MISMATCH');
    // Generic loading is calibration-only; a reviewed fixed stock can be
    // used, not a conflicting named physical convention or zero-only stock.
    const generic={exercises:[{slotId:'bench',exerciseId:'barbell_bench',prescription:{legacyLoadingConvention:'external_load'}}]};
    assert.equal(validateGymBindings(w,generic,[bind('fixed-bar')]).status,'gym_bindings_ready');
    for(const id of ['bar','wrong-smith','wrong-dumbbell'])
        assert.equal(validateGymBindings(w,generic,[bind(id)]).reason,'LEGACY_LOAD_CONVENTION_STOCK_MISMATCH');
    const genericBody={exercises:[{slotId:'pushup',exerciseId:'pushup',prescription:{legacyLoadingConvention:'external_load'}}]};
    assert.equal(validateGymBindings(w,genericBody,[body('body')]).reason,'LEGACY_LOAD_CONVENTION_STOCK_MISMATCH');
    const ordinary={exercises:[{slotId:'bench',exerciseId:'barbell_bench'}]};
    assert.equal(validateGymBindings(w,ordinary,[bind('fixed-bar')]).status,'gym_bindings_ready');
});

test('deferred stock retains machine scope, requires workout-local exact load confirmation and preserves ceilings',async()=>{
    const g=gym('home');g.stocks.push(stock('missing',{kind:'deferred',scope:'machine',unit:'lb',convention:'cable_stack',minimum:10,increment:5}),
        stock('ceiling',{kind:'deferred',scope:'limit:machine',unit:'lb',maximum:50}));
    g.movements[0].variants[0].stockId='missing';
    let w={revision:0,plans:[],history:[{actual:25}]};w=(await applyGymRegistryUpdate(w,await args(w,[g],'home','deferred-create'))).workspace;
    const original=JSON.stringify(w);
    const q={slotId:'curl',exerciseId:'cable_curl',loadingConvention:'cable_stack'};
    const pending=reviewGymBinding(w,q);
    assert.equal(pending.status,'gym_binding_deferred');assert.equal(pending.binding.equipmentInstanceId,'A');
    assert.equal(pending.binding.attachmentId,'rope');assert.equal(pending.binding.inventory.loads,undefined);
    const session={exercises:[{slotId:'curl',exerciseId:'cable_curl',prescription:{legacyLoadingConvention:'cable_stack'}}]};
    assert.equal(validateGymBindings(w,session,[pending.binding]).reason,'MANUAL_STOCK_CONFIRMATION_REQUIRED');
    const manualInventory={kind:'exact',unit:'lb',loads:[10,25,35]};
    const ready=reviewGymBinding(w,{...q,manualInventory});
    assert.equal(ready.status,'gym_binding_ready');assert.deepEqual(ready.binding.inventory,manualInventory);
    assert.equal(validateGymBindings(w,session,[ready.binding]).status,'gym_bindings_ready');
    assert.equal(validateGymBindings(w,session,[{...ready.binding,inventory:{...manualInventory,loads:[60]}}]).reason,'GYM_STOCK_CHANGED_OR_UNREVIEWED');
    assert.equal(reviewGymBinding(w,{...q,manualInventory:{...manualInventory,loads:[55]}}).reason,'MANUAL_STOCK_OUTSIDE_SAVED_BOUNDS');
    assert.equal(reviewGymBinding(w,{...q,manualInventory:{...manualInventory,loads:[12]}}).reason,'MANUAL_STOCK_SAVED_INCREMENT_MISMATCH');
    assert.equal(reviewGymBinding(w,{...q,manualInventory:{...manualInventory,unit:'kg'}}).reason,'MANUAL_STOCK_CONVENTION_OR_UNIT_MISMATCH');
    assert.equal(reviewGymBinding(w,{...q,equipmentInstanceId:'B',manualInventory}).reason,'VERIFIED_STOCK_CANNOT_BE_OVERRIDDEN');
    assert.equal(JSON.stringify(w),original,'Workout-local stock review must not mutate registry or history');
    w=JSON.parse(original);
    assert.equal(reviewGymBinding(w,q).status,'gym_binding_deferred');
});

test('deferred stock prefills only replayed actual loads from the latest exact equipment visit',async()=>{
    const g=gym('home');
    g.stocks.push(stock('missing',{kind:'deferred',scope:'machine',unit:null,convention:'cable_stack'}));
    g.movements[0].variants[0].stockId='missing';g.movements[0].variants[1].stockId='missing';
    let w={revision:0,plans:[]};w=(await applyGymRegistryUpdate(w,await args(w,[g],'home','reuse-create'))).workspace;
    const q={slotId:'curl',exerciseId:'cable_curl',loadingConvention:'cable_stack'};
    const identity={slotId:'curl',exerciseId:'cable_curl',gymId:'home',equipmentInstanceId:'A',attachmentId:'rope'};
    const target={kind:'working',load:30,reps:10,rir:2,unit:'lb',restSeconds:60,owner:'prescription'};
    let s=issueWorkout({workoutId:'observed',planRevision:'plan-1',issuedAt:1000,
        exercises:[{identity,unit:'lb',targets:[target,target]}]}).state;
    const apply=(type,extra={})=>{
        const r=reduceWorkout(s,{id:'event-'+(s.revision+1),type,workoutId:s.workoutId,expectedRevision:s.revision,at:s.lastEventAt+1000,...extra});
        assert.equal(r.status,'session_ready',JSON.stringify(r));s=r.state;
    };
    for(const row of s.rows)apply('complete',{rowId:row.id,actual:{load:25,reps:10,rir:2,unit:'lb'}});
    apply('finish');
    w.finishedWorkouts=[s];w.coachingReceipts=workoutReceipts(s).receipts;
    w=JSON.parse(JSON.stringify(w));const unchanged=JSON.stringify(w);
    const pending=reviewGymBinding(w,q);
    assert.equal(pending.status,'gym_binding_deferred');
    assert.deepEqual(pending.previousStock,{workoutId:'observed',finishedAt:s.finishedAt,
        inventory:{kind:'exact',unit:'lb',loads:[25]},startingLoad:25,requiresConfirmation:true});
    assert.equal(reviewGymBinding(w,{...q,equipmentInstanceId:'B'}).previousStock,undefined);
    assert.equal(reviewGymBinding(w,{...q,attachmentId:'straight'}).previousStock,undefined);
    assert.equal(reviewGymBinding(w,{...q,slotId:'other-slot'}).previousStock,undefined);
    const ready=reviewGymBinding(w,{...q,manualInventory:pending.previousStock.inventory});
    assert.equal(ready.status,'gym_binding_ready');
    assert.equal(ready.binding.inventory.loads[0],25);
    assert.equal(JSON.stringify(w),unchanged);
    const bad=structuredClone(w);bad.finishedWorkouts[0].rows[0].actual.load=99;
    assert.equal(reviewGymBinding(bad,q).previousStock,undefined);
    const orphan=structuredClone(w);orphan.coachingReceipts=[];
    assert.equal(reviewGymBinding(orphan,q).previousStock,undefined);
});

test('historical equipment labels resolve exact current identities including retired variants, never defaults',async()=>{
    const home=gym('home'),travel=gym('travel','kg');
    home.label='Home gym';home.movements[0].variants[0].label='Old cable station';
    home.movements[0].variants[0].active=false;home.movements[0].defaultId='B';
    const initial={revision:0,plans:[]};
    const w=(await applyGymRegistryUpdate(initial,await args(initial,[home,travel],'travel','history-equipment-create'))).workspace;
    const registry=readGymRegistry(w).registry,identity={gymId:'home',exerciseId:'cable_curl',equipmentInstanceId:'A',attachmentId:'straight'};
    const before=JSON.stringify(w);
    assert.deepEqual(historyEquipmentLabels(registry,identity),{gymLabel:'Home gym',equipmentLabel:'Old cable station',gymActive:true,equipmentActive:false});
    assert.deepEqual(historyEquipmentLabels(registry,{...identity,gymId:'travel'}),{gymLabel:'travel',equipmentLabel:'A',gymActive:true,equipmentActive:true});
    for(const change of [{gymId:'unregistered'},{exerciseId:'db_curl'},{equipmentInstanceId:'B'},{attachmentId:'unknown'}])
        assert.equal(historyEquipmentLabels(registry,{...identity,...change}),null);
    const gyms=structuredClone(registry.gyms);gyms[0].label='Renamed home gym';gyms[0].active=false;
    const updated=(await applyGymRegistryUpdate(w,await args(w,gyms,'travel','history-equipment-rename'))).workspace;
    assert.deepEqual(historyEquipmentLabels(readGymRegistry(updated).registry,identity),{gymLabel:'Renamed home gym',equipmentLabel:'Old cable station',gymActive:false,equipmentActive:false});
    assert.equal(JSON.stringify(w),before);
});

test('freestyle reviewed unscheduled runtime, exact physical stock and authored routine candidate',async()=>{
    const {reviewFreestyleIssuance,acceptFreestyleIssuanceReview,reviewFreestyleRoutine,reviewScheduledPerformance}=await import('./scheduled-workout.mjs');
    const {restoreWorkout}=await import('./session-runtime.mjs');
    let w={revision:0,plans:[],finishedWorkouts:[],coachingReceipts:[]};
    w=(await applyGymRegistryUpdate(w,await args(w,[gym('home')],'home','freestyle-gym'))).workspace;
    const prior=structuredClone(w);
    const choice={slotId:'free-curl',exerciseId:'cable_curl',gymId:'home',equipmentInstanceId:'A',attachmentId:'rope',
        targets:[{load:20,unit:'lb',reps:10,rir:2,restSeconds:90},{load:25,unit:'lb',reps:8,rir:2,restSeconds:90}]};
    const request={expectedWorkspaceRevision:w.revision,workoutId:'free-1',issuedAt:1000,choices:[choice]};
    const review=reviewFreestyleIssuance(w,request);
    assert.equal(review.status,'freestyle_issuance_review',JSON.stringify(review));
    assert.equal(review.workingSets,2);assert.equal(review.state.issuance.planId,undefined);
    assert.deepEqual(w,prior);
    assert.equal(reviewFreestyleIssuance(w,{...request,choices:[]}).reason,'FREESTYLE_EXERCISES_REQUIRED');
    assert.equal(reviewFreestyleIssuance(w,{...request,expectedWorkspaceRevision:0}).reason,'INVALID_OR_STALE_FREESTYLE_REQUEST');
    assert.equal(reviewFreestyleIssuance(w,{...request,choices:[{...choice,targets:[{...choice.targets[0],load:21}]}]}).reason,'FREESTYLE_INVALID_TARGET_OR_STOCK');
    assert.equal(acceptFreestyleIssuanceReview(w,request,review,{accepted:false}).reason,'EXACT_FREESTYLE_APPROVAL_REQUIRED');
    assert.equal(acceptFreestyleIssuanceReview(w,request,{...review,workingSets:99},{accepted:true}).reason,'EXACT_FREESTYLE_APPROVAL_REQUIRED');
    let s=acceptFreestyleIssuanceReview(w,request,review,{accepted:true}).state;
    for(const row of s.rows){
        const event={id:'free-event-'+s.revision,workoutId:s.workoutId,expectedRevision:s.revision,at:s.lastEventAt+100000,
            type:'complete',rowId:row.id,actual:{load:row.target.load,unit:'lb',reps:row.target.reps+1,rir:2}};
        const logged=reduceWorkout(s,event);assert.equal(logged.status,'session_ready',JSON.stringify(logged));s=logged.state;
    }
    const finished=reduceWorkout(s,{id:'free-finish',workoutId:s.workoutId,expectedRevision:s.revision,at:s.lastEventAt+1000,type:'finish'});
    assert.equal(finished.status,'session_ready',JSON.stringify(finished));s=finished.state;
    assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(s))).state,s);
    const receipts=workoutReceipts(s);assert.equal(receipts.status,'receipts_ready');
    assert.equal(receipts.receipts.length,1);assert.deepEqual(receipts.receipts[0].sets.map(x=>x.reps),[11,9]);
    assert.equal(reviewScheduledPerformance({...w,finishedWorkouts:[s],coachingReceipts:receipts.receipts}).status,'performance_review');
    const routine=reviewFreestyleRoutine(s,'Curl day');assert.equal(routine.status,'freestyle_routine_review',JSON.stringify(routine));
    assert.deepEqual(routine.choices,[choice]);
    const tampered=structuredClone(s);tampered.rows[0].actual.load=100;
    assert.equal(reviewFreestyleRoutine(tampered,'Curl day').reason,'EXACT_FINISHED_FREESTYLE_REQUIRED');
    const next=reviewFreestyleIssuance({...w,finishedWorkouts:[s],coachingReceipts:receipts.receipts},
        {...request,workoutId:'free-2',issuedAt:s.finishedAt+1000,choices:routine.choices});
    assert.equal(next.status,'freestyle_issuance_review');assert.deepEqual(next.state.issuance.exercises,s.issuance.exercises);
    assert.deepEqual(w,prior);
});

test('freestyle clocked CAS completion preserves plans, actual receipts and encrypted restore without a calendar',async()=>{
    const {reviewFreestyleIssuance,commitScheduledTraining,reviewFinishedReceiptRepair,reviewScheduledWorkoutClock,readFreestyleRoutines,reviewFreestyleRoutineChange,reviewSavedFreestyleIssuance}=await import('./scheduled-workout.mjs');
    const {restoreWorkout}=await import('./session-runtime.mjs');
    const {createEncryptedWorkspaceBackup,reviewWorkspaceRestore}=await import('./workspace-backup.mjs');
    let w={revision:0,plans:[],finishedWorkouts:[],coachingReceipts:[],activeWorkout:null};
    w=(await applyGymRegistryUpdate(w,await args(w,[gym('home')],'home','freestyle-cas-gym'))).workspace;
    const prior=structuredClone(w);
    const store={async read(){return structuredClone(w);},async compareAndSwap(expected,next){
        if(expected.revision!==w.revision||expected.fingerprint!==await fingerprint(w)||next.revision!==w.revision+1)return false;
        w=JSON.parse(JSON.stringify(next));return true;
    }};
    const wall=Date.UTC(2026,11,10),sample=elapsedMs=>({elapsedMs,wallMs:wall+elapsedMs,timebaseId:'freestyle-test'});
    const request={expectedWorkspaceRevision:w.revision,workoutId:'free-cas',issuedAt:wall,choices:[
        {slotId:'free-1',exerciseId:'cable_curl',gymId:'home',equipmentInstanceId:'A',attachmentId:'rope',
            targets:[{load:20,unit:'lb',reps:10,rir:2,restSeconds:90},{load:25,unit:'lb',reps:8,rir:2,restSeconds:90}]}]};
    const review=reviewFreestyleIssuance(w,request),command={request,review,approval:{accepted:true},clockSample:sample(0)};
    assert.equal(review.status,'freestyle_issuance_review',JSON.stringify(review));
    assert.equal((await commitScheduledTraining(store,{...command,approval:{accepted:false}},'freestyle_start')).reason,'EXACT_FREESTYLE_APPROVAL_REQUIRED');
    assert.deepEqual(w,prior);
    assert.equal((await commitScheduledTraining(store,command,'freestyle_start')).reason,'FREESTYLE_WORKOUT_STARTED');
    assert.deepEqual(restoreWorkout(w.activeWorkout).state,w.activeWorkout);
    const cmd=(type,at,extra={})=>({expectedWorkspaceRevision:w.revision,clockSample:sample(at),
        event:{id:'event-'+w.activeWorkout.revision,workoutId:w.activeWorkout.workoutId,expectedRevision:w.activeWorkout.revision,
            type,at:wall+at,...extra}});
    const rowId=w.activeWorkout.rows[0].id;
    const invalid=cmd('complete',1000,{rowId,actual:{load:21,unit:'lb',reps:11,rir:2}});
    assert.equal((await commitScheduledTraining(store,invalid,'event')).reason,'FREESTYLE_EVENT_OR_STOCK_UNSUPPORTED');
    const first=cmd('complete',1000,{rowId,actual:{load:20,unit:'lb',reps:11,rir:2}});
    assert.equal((await commitScheduledTraining(store,first,'event')).reason,'EVENT_APPLIED');
    assert.equal((await commitScheduledTraining(store,first,'event')).reason,'ALREADY_APPLIED');
    assert.equal(reviewScheduledWorkoutClock(w,sample(31000)).remainingSeconds,60);
    assert.deepEqual(restoreWorkout(w.activeWorkout).state,w.activeWorkout);
    assert.equal((await commitScheduledTraining(store,cmd('complete',101000,{rowId:w.activeWorkout.rows[1].id,
        actual:{load:25,unit:'lb',reps:9,rir:2}}),'event')).reason,'EVENT_APPLIED');
    const finish=cmd('finish',102000);
    const result=await commitScheduledTraining(store,finish,'event');
    assert.equal(result.reason,'WORKOUT_COMPLETED',JSON.stringify(result));assert.equal(result.unscheduled,true);
    assert.equal(w.activeWorkout,null);assert.equal(w.workoutClockAnchor,undefined);
    assert.deepEqual(w.plans,prior.plans);assert.equal(w.finishedWorkouts.length,1);
    assert.deepEqual(w.coachingReceipts[0].sets.map(x=>x.reps),[11,9]);
    assert.equal(reviewFinishedReceiptRepair(w,'free-cas').status,'receipt_repair_not_needed');
    assert.deepEqual(restoreWorkout(w.finishedWorkouts[0]).state,w.finishedWorkouts[0]);
    assert.equal((await commitScheduledTraining(store,finish,'event')).reason,'ALREADY_APPLIED');
    const savedActuals=structuredClone(w.finishedWorkouts),save={action:'save',expectedWorkspaceRevision:w.revision,operationId:'routine-save',routineId:'routine-one',
        sourceWorkoutId:'free-cas',sourceRevision:w.finishedWorkouts[0].revision,name:'Curl day',at:wall+103000};
    const savedReview=reviewFreestyleRoutineChange(w,save);
    assert.equal(savedReview.status,'freestyle_routine_change_review',JSON.stringify(savedReview));
    const saveCommand={request:save,review:savedReview,approval:{accepted:true}};
    assert.equal((await commitScheduledTraining(store,{...saveCommand,approval:{accepted:false}},'freestyle_routine')).reason,'EXACT_FREESTYLE_ROUTINE_APPROVAL_REQUIRED');
    assert.equal((await commitScheduledTraining(store,saveCommand,'freestyle_routine')).reason,'FREESTYLE_ROUTINE_SAVED');
    assert.equal((await commitScheduledTraining(store,saveCommand,'freestyle_routine')).reason,'ALREADY_APPLIED');
    const registry=readFreestyleRoutines(w);assert.equal(registry.status,'freestyle_routines_ready');assert.equal(registry.routines.length,1);
    assert.deepEqual(registry.routines[0].choices,request.choices);
    const routineStart=reviewSavedFreestyleIssuance(w,{routineId:'routine-one',workoutId:'free-repeat',issuedAt:wall+200000,expectedWorkspaceRevision:w.revision});
    assert.equal(routineStart.status,'freestyle_issuance_review');assert.deepEqual(routineStart.state.issuance.exercises,savedActuals[0].issuance.exercises);
    const wrongSource=structuredClone(w);wrongSource.freestyleRoutineEvents[0].routine.choices[0].targets[0].load=100;
    assert.equal(readFreestyleRoutines(wrongSource).reason,'FREESTYLE_ROUTINE_SOURCE_CONFLICT');
    const password='freestyle local backup passphrase';
    assert.equal((await createEncryptedWorkspaceBackup(wrongSource,password)).reason,'INVALID_FREESTYLE_ROUTINE_REGISTRY');
    const withRoutine=await createEncryptedWorkspaceBackup(w,password);assert.equal(withRoutine.status,'encrypted_backup_ready');
    assert.equal((await reviewWorkspaceRestore(prior,withRoutine.backup,password)).status,'workspace_restore_review');
    const remove={action:'remove',expectedWorkspaceRevision:w.revision,operationId:'routine-remove',routineId:'routine-one',saveOperationId:'routine-save',at:wall+204000};
    const removal=reviewFreestyleRoutineChange(w,remove);assert.equal(removal.status,'freestyle_routine_change_review');
    assert.equal((await commitScheduledTraining(store,{request:remove,review:removal,approval:{accepted:true}},'freestyle_routine')).reason,'FREESTYLE_ROUTINE_REMOVED');
    assert.equal(readFreestyleRoutines(w).routines.length,0);assert.deepEqual(w.finishedWorkouts,savedActuals);
    assert.equal(reviewSavedFreestyleIssuance(w,{routineId:'routine-one'}).reason,'FREESTYLE_ROUTINE_UNAVAILABLE');
    const backup=await createEncryptedWorkspaceBackup(w,password);
    assert.equal(backup.status,'encrypted_backup_ready',JSON.stringify(backup));
    const restore=await reviewWorkspaceRestore(prior,backup.backup,password);
    assert.equal(restore.status,'workspace_restore_review',JSON.stringify(restore));
    assert.equal(restore.proposal.after.finishedWorkouts,1);
    const damaged=structuredClone(w);damaged.finishedWorkouts[0].issuance.freestyle.inventory[0].inventory.increment=7;
    assert.equal((await createEncryptedWorkspaceBackup(damaged,password)).reason,'BACKUP_HISTORY_REVIEW_REQUIRED');
});

test('historical equipment labels preserve explicit bench angle scopes and unknown legacy setups and attachment identities',async()=>{
    const original={revision:0,plans:[],history:[{id:'original',actual:40}],coachingReceipts:[{id:'existing'}]};
    const g=gym('home'),m=g.movements.find(x=>x.exerciseId==='incline_smith');
    m.variants.push({...variant('incline-30','smith',true,['none','default']),label:'Smith A',benchAngleDegrees:30},
        {...variant('incline-45','smith'),label:'Smith A',benchAngleDegrees:45});
    const request=await args(original,[g],'home','angle-create');
    const w=(await applyGymRegistryUpdate(original,request)).workspace;
    const baseline=structuredClone(w);
    const q={exerciseId:'incline_smith',slotId:'press',gymId:'home'};
    const a=reviewGymBinding(w,{...q,equipmentInstanceId:'incline-30'}),b=reviewGymBinding(w,{...q,equipmentInstanceId:'incline-45'});
    assert.equal(a.status,'gym_binding_ready');assert.equal(b.status,'gym_binding_ready');
    assert.deepEqual(a.binding.inventory,b.binding.inventory);assert.notEqual(a.binding.equipmentInstanceId,b.binding.equipmentInstanceId);
    assert.notEqual(reviewGymBinding(w,{...q,equipmentInstanceId:'incline-30',attachmentId:'default'}).binding.attachmentId,a.binding.attachmentId);
    const labels=id=>historyEquipmentLabels(w.gymRegistry,{...q,equipmentInstanceId:id,attachmentId:'none'});
    assert.equal(labels('S').benchAngleDegrees,undefined);assert.equal(labels('incline-30').benchAngleDegrees,30);assert.equal(labels('incline-45').benchAngleDegrees,45);
    assert.equal(equipmentSetupLabel(labels('incline-30')),'Smith A · Incline · 30°');
    assert.equal(benchAngleLabel(0),'Flat · 0°');assert.equal(benchAngleLabel(-15),'Decline · 15°');
    assert.equal(benchAngleLabel(undefined),'Bench angle not recorded');
    assert.equal(attachmentDisplayLabel('none'),'No attachment');assert.notEqual(attachmentDisplayLabel('none'),attachmentDisplayLabel('default'));
    assert.equal(attachmentDisplayLabel('my-cable:2026'),'my-cable:2026');
    for(const angle of [-31,91,30.5,'30',null,NaN])assert.equal(validBenchAngle(angle),false);
    const edit={operationId:'angle-edit',expectedWorkspaceRevision:w.revision,expectedRegistryRevision:w.gymRegistry.revision,defaultGymId:'home'};
    for(const [id,angle] of [['incline-30',45],['incline-30',undefined],['S',30]]){
        const gyms=structuredClone(w.gymRegistry.gyms),v=gyms[0].movements.find(x=>x.exerciseId==='incline_smith').variants.find(x=>x.id===id);
        if(angle===undefined)delete v.benchAngleDegrees;else v.benchAngleDegrees=angle;
        assert.equal((await reviewGymRegistryUpdate(w,{...edit,gyms})).reason,'HISTORICAL_EQUIPMENT_IDENTITY_REQUIRED');
    }
    const invalid=structuredClone(w.gymRegistry.gyms);invalid[0].movements[1].variants.push({...variant('invalid','smith'),benchAngleDegrees:91});
    assert.equal((await reviewGymRegistryUpdate(w,{...edit,gyms:invalid})).reason,'INVALID_GYM_CONFIGURATION');
    const gyms=structuredClone(w.gymRegistry.gyms);gyms[0].movements[1].variants.push({...variant('incline-60','smith'),label:'Smith A',benchAngleDegrees:60});
    const next=(await applyGymRegistryUpdate(w,await args(w,gyms,'home','angle-add'))).workspace;
    assert.equal(readGymRegistry(JSON.parse(JSON.stringify(next))).registry.gyms[0].movements[1].variants.at(-1).benchAngleDegrees,60);
    assert.deepEqual(next.history,original.history);assert.deepEqual(next.coachingReceipts,original.coachingReceipts);assert.deepEqual(w,baseline);
    console.log('M3E_REGISTERED_SETUP_ANGLE',JSON.stringify({actualRegistry:true,independentScopes:true,sameStock:true,legacyUnspecified:true,immutableAngle:true,invalidRefused:true,attachmentIdentity:true,roundTrip:true,historyUnchanged:true}));
});

test('historical equipment labels preserve explicit immutable pulley positions without retrofitting unknown legacy equipment',async()=>{
    const initial={revision:0,plans:[],history:[{id:'historical',actual:25}],coachingReceipts:[]};
    const g=gym('home'),movement=g.movements[0];
    movement.variants.push({...variant('cable-low','rack',true,['rope','straight']),label:'Cable station',pulleyPosition:'low'},
        {...variant('cable-high','rack',true,['rope','straight']),label:'Cable station',pulleyPosition:'high'});
    const w=(await applyGymRegistryUpdate(initial,await args(initial,[g],'home','pulley-create'))).workspace;
    const baseline=structuredClone(w),q={exerciseId:'cable_curl',slotId:'curl',gymId:'home',attachmentId:'rope'};
    const low=reviewGymBinding(w,{...q,equipmentInstanceId:'cable-low'}),high=reviewGymBinding(w,{...q,equipmentInstanceId:'cable-high'});
    assert.equal(low.status,'gym_binding_ready');assert.equal(high.status,'gym_binding_ready');
    assert.deepEqual(low.binding.inventory,high.binding.inventory);assert.notEqual(low.binding.equipmentInstanceId,high.binding.equipmentInstanceId);
    const read=id=>historyEquipmentLabels(w.gymRegistry,{...q,equipmentInstanceId:id});
    assert.equal(read('A').pulleyPosition,undefined);
    assert.equal(equipmentSetupLabel(read('cable-low')),'Cable station · Low pulley');
    assert.equal(equipmentSetupLabel(read('cable-high')),'Cable station · High pulley');
    assert.equal(pulleyPositionLabel(undefined),'Pulley position not recorded');
    assert.deepEqual(registeredSetupMetadata({benchAngleDegrees:0,pulleyPosition:'middle'}),{benchAngleDegrees:0,pulleyPosition:'middle'});
    for(const bad of ['LOW','mid','unknown',0,null,{},undefined])assert.equal(validPulleyPosition(bad),false);
    const edit={operationId:'pulley-change',expectedWorkspaceRevision:w.revision,expectedRegistryRevision:w.gymRegistry.revision,defaultGymId:'home'};
    for(const [id,pos] of [['A','low'],['cable-low','high'],['cable-high',undefined]]){
        const gyms=structuredClone(w.gymRegistry.gyms),v=gyms[0].movements[0].variants.find(x=>x.id===id);
        if(pos===undefined)delete v.pulleyPosition;else v.pulleyPosition=pos;
        assert.equal((await reviewGymRegistryUpdate(w,{...edit,gyms})).reason,'HISTORICAL_EQUIPMENT_IDENTITY_REQUIRED');
    }
    const invalid=structuredClone(w.gymRegistry.gyms);invalid[0].movements[0].variants.push({...variant('invalid-pulley','rack'),pulleyPosition:'unknown'});
    assert.equal((await reviewGymRegistryUpdate(w,{...edit,gyms:invalid})).reason,'INVALID_GYM_CONFIGURATION');
    const gyms=structuredClone(w.gymRegistry.gyms);gyms[0].movements[0].variants.push({...variant('cable-middle','rack'),label:'Cable station',pulleyPosition:'middle'});
    const next=(await applyGymRegistryUpdate(w,await args(w,gyms,'home','pulley-add'))).workspace;
    assert.equal(readGymRegistry(JSON.parse(JSON.stringify(next))).registry.gyms[0].movements[0].variants.at(-1).pulleyPosition,'middle');
    assert.deepEqual(next.history,initial.history);assert.deepEqual(w,baseline);
    console.log('M3E_REGISTERED_PULLEY_SETUP',JSON.stringify({actualRegistry:true,independentScopes:true,sameStock:true,legacyUnspecified:true,immutablePosition:true,invalidRefused:true,roundTrip:true,historyUnchanged:true}));
});


test('historical equipment labels distinguish display collisions without changing exact identities',()=>{
    const identity={exerciseId:'cable_curl',gymId:'home',equipmentInstanceId:'cable-a',attachmentId:'straight'};
    const labels={gymLabel:'Training gym',equipmentLabel:'Cable station'};
    const straightBar={...identity,attachmentId:'straight_bar'};
    const otherMachine={...identity,equipmentInstanceId:'cable-b'};
    const otherGym={...identity,gymId:'travel'};
    const peers=[identity,straightBar,otherMachine,otherGym].map(identity=>({identity,labels}));
    const before=structuredClone(peers);
    assert.equal(setupScopeDisplayLabel(identity,labels,peers),'Training gym (home) · Cable station (cable-a) · Straight bar (straight)');
    assert.equal(setupScopeDisplayLabel(straightBar,labels,peers),'Training gym (home) · Cable station (cable-a) · Straight bar (straight_bar)');
    assert.equal(setupScopeDisplayLabel(otherMachine,labels,peers),'Training gym (home) · Cable station (cable-b) · Straight bar (straight)');
    assert.equal(setupScopeDisplayLabel(otherGym,labels,peers),'Training gym (travel) · Cable station · Straight bar (straight)');
    assert.equal(setupScopeDisplayLabel({...identity,attachmentId:'personal-cuff'},labels),'Training gym · Cable station · personal-cuff');
    assert.equal(setupScopeDisplayLabel({...identity,attachmentId:'none'},{...labels,benchAngleDegrees:0}),'Training gym · Cable station · Flat · 0° · No attachment');
    assert.equal(setupScopeDisplayLabel({...identity,attachmentId:'rope'},{...labels,pulleyPosition:'low'}),'Training gym · Cable station · Low pulley · Rope');
    assert.deepEqual(peers,before);
    console.log('M3E_SETUP_SCOPE_DISPLAY',JSON.stringify({exactAttachmentLabels:true,duplicateMachines:true,duplicateGyms:true,customUnchanged:true,recordedSettings:true,immutable:true}));
});


test('historical equipment labels indexed once retain collision semantics across large histories',()=>{
    const identity={exerciseId:'cable_curl',gymId:'home',equipmentInstanceId:'cable-a',attachmentId:'straight'};
    const labels={gymLabel:'Training gym',equipmentLabel:'Cable station'};
    const peers=[{identity,labels},{identity:{...identity,equipmentInstanceId:'cable-b'},labels},
        {identity:{...identity,gymId:'travel'},labels},...Array.from({length:2000},(_,i)=>({identity:{...identity,exerciseId:'movement-'+i},labels}))];
    const index=indexSetupScopeLabels(peers),before=JSON.stringify(peers);
    for(const p of peers)assert.equal(setupScopeDisplayLabel(p.identity,p.labels,index),setupScopeDisplayLabel(p.identity,p.labels,peers));
    const unseen={...identity,equipmentInstanceId:'new-station'};
    assert.equal(setupScopeDisplayLabel(unseen,labels,index),'Training gym (home) · Cable station (new-station) · Straight bar (straight)');
    const duplicates=indexSetupScopeLabels(Array.from({length:100},()=>({identity,labels})));
    assert.equal(setupScopeDisplayLabel(identity,labels,duplicates),'Training gym · Cable station · Straight bar (straight)');
    assert.equal(JSON.stringify(peers),before);
    console.log('M3E_SETUP_SCOPE_INDEX',JSON.stringify({exactEquivalence:true,scopes:peers.length,unseenCollision:true,repeatedIdentityNotCollision:true,immutable:true}));
});
test('a gym can be edited during a workout, and keeps what that workout uses',async()=>{
    let w={revision:0,plans:[]};w=(await applyGymRegistryUpdate(w,await args(w,[gym('home')],'home','create'))).workspace;
    const base=gym('home'),lift=base.movements[0],v=lift.variants[0];
    const identity={slotId:'s1',exerciseId:lift.exerciseId,gymId:'home',equipmentInstanceId:v.id,attachmentId:v.defaultAttachmentId};
    const active={...w,activeWorkout:{workoutId:'w',rows:[{identity}]}};
    const q=(gyms,defaultGymId='home')=>({operationId:'edit',expectedWorkspaceRevision:w.revision,expectedRegistryRevision:1,defaultGymId,gyms});
    const edit=async(f,gyms=[structuredClone(base)])=>{const d=f(gyms[0],gyms);return reviewGymRegistryUpdate(active,q(gyms,d||'home'));};
    const stockOf=g=>g.stocks.find(s=>s.id===v.stockId);
    assert.equal((await edit(g=>{g.label='Renamed';})).status,'gym_registry_review');
    assert.equal((await edit(g=>{g.movements.push({...structuredClone(lift),exerciseId:'custom:my-curl'});})).status,'gym_registry_review');
    assert.equal((await edit(g=>{stockOf(g).inventory={kind:'exact',unit:stockOf(g).inventory.unit,loads:[10,20]};})).status,'gym_registry_review','other weights on the same machine');
    assert.equal((await edit((g,all)=>{all.push(gym('other'));return 'other';})).status,'gym_registry_review','another default gym for next time');
    const no=async(f,why)=>assert.equal((await edit(f)).reason,'ACTIVE_WORKOUT_USES_THIS_EQUIPMENT',why);
    await no((g,all)=>{g.active=false;all.push(gym('other'));return 'other';},'the gym being trained at stays');
    await no(g=>{const m=g.movements[0];m.variants.find(x=>x.id===v.id).active=false;m.defaultId=m.variants.find(x=>x.active)?.id??null;},'the machine in use stays');
    await no(g=>{stockOf(g).inventory={kind:'exact',unit:stockOf(g).inventory.unit==='kg'?'lb':'kg',loads:[10]};},'its unit stays');
});
