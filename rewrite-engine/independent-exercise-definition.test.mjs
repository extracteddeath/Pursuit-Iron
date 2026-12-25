import test from 'node:test';
import assert from 'node:assert/strict';
import {applyProfileEvent,trainingProfileIndex} from './training-profile.mjs';
import {liveCustomExerciseSnapshots,validFreestyleCustomSnapshot,planCustomCatalog,independentPlannedSnapshot,validPlannedCustomRows} from './custom-exercise-catalog.mjs';
import {reviewGymRegistryUpdate,applyGymRegistryUpdate} from './gym-registry.mjs';
import {createBrowserTrainingController} from './browser-training-controller.mjs';
import {createTrainingScreenSession} from './browser-training-screen.mjs';
import {restoreWorkout,workoutReceipts} from './session-runtime.mjs';
import {fingerprint,reviewPlanOperation,applyPlanOperation,restoreSavedConstruction} from './plan-operations.mjs';
test('actual independent authored isolation definition issues and preserves Freestyle history',async()=>{
    const at=Date.parse('2026-12-01T15:00Z'),id='custom:independent-curl';
    const def={exerciseId:id,name:'Independent cable curl',baseExerciseId:null,notes:'Reviewed setup',archived:false,
        independentDefinition:{schemaVersion:1,equipment:['cable'],movementFamily:'elbow_flexion',muscles:{biceps:{role:'primary',credit:1},forearms:{role:'secondary',credit:.5}},practicalReps:[8,20],loadingMode:'external_load'}};
    let w={revision:0,plans:[],finishedWorkouts:[],coachingReceipts:[],extensionReceipts:[],warmupReceipts:[]},elapsedMs=0,serial=0;
    const request=(value,eid='define',previousEventId=null)=>({expectedWorkspaceRevision:w.revision,event:{id:eid,type:'custom_exercise',at:at-1000,previousEventId,value}});
    assert.notEqual((await applyProfileEvent(w,request({...def,independentDefinition:{...def.independentDefinition,equipment:['barbell']}}))).status,'profile_event_ready');
    const created=await applyProfileEvent(w,request(def));assert.equal(created.status,'profile_event_ready',JSON.stringify(created));w=created.workspace;
    const snap=liveCustomExerciseSnapshots(w,{includeIndependent:true})[0];
    assert.equal(snap.schemaVersion,2);assert.equal(snap.definition.baseExerciseId,null);assert.equal(validFreestyleCustomSnapshot(snap,id),true);
    assert.deepEqual(liveCustomExerciseSnapshots(w),[]);assert.equal(planCustomCatalog({customCatalogSnapshots:[snap]}),null);
    const corrupt=structuredClone(snap);corrupt.entry.muscles.biceps.credit=.5;assert.equal(validFreestyleCustomSnapshot(corrupt,id),false);
    assert.notEqual((await applyProfileEvent(w,request({...def,independentDefinition:{...def.independentDefinition,practicalReps:[6,20]}},'mutate','define'))).status,'profile_event_ready');
    const inventory={kind:'exact',unit:'lb',loads:[20,25,30]},gym={id:'g',label:'Gym',active:true,equipment:['cable'],stocks:[{id:'stock',label:'Stock',inventory}],movements:[{exerciseId:id,defaultId:'cable-a',variants:[{id:'cable-a',label:'Cable',active:true,stockId:'stock',attachments:['none'],defaultAttachmentId:'none'}]}]};
    const q={operationId:'independent-gym',expectedWorkspaceRevision:w.revision,expectedRegistryRevision:0,defaultGymId:'g',gyms:[gym]};
    const gr=await reviewGymRegistryUpdate(w,q);assert.equal(gr.status,'gym_registry_review',JSON.stringify(gr));
    w=(await applyGymRegistryUpdate(w,{request:q,review:gr,approval:{accepted:true,fingerprint:gr.approvalFingerprint}})).workspace;
    const store={read:async()=>structuredClone(w),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==w.revision||expected.fingerprint!==await fingerprint(w))return false;
        w=structuredClone(next);return true;
    }};
    const screen=()=>createTrainingScreenSession(createBrowserTrainingController(store),{today:()=> '2026-12-01',clock:()=>({wallMs:at+elapsedMs,elapsedMs,timebaseId:'independent'}),newId:()=> 'independent-'+(++serial)});
    let session=screen();await session.read();
    const dashboard=await session.readFreestyleDashboard({workspaceRevision:w.revision});
    assert.ok(dashboard.options.some(x=>x.exerciseId===id));
    const choices=[{exerciseId:id,gymId:'g',equipmentInstanceId:'cable-a',attachmentId:'none',targets:Array.from({length:2},()=>({load:25,reps:10,rir:2,restSeconds:90,unit:'lb'}))}];
    const review=await session.reviewFreestyleStart({workspaceRevision:w.revision,choices});
    assert.equal(review.status,'freestyle_issuance_review',JSON.stringify(review));
    assert.equal((await session.acceptFreestyleStart({review,accepted:true})).status,'training_ready');
    assert.deepEqual(w.activeWorkout.issuance.exercises[0].customCatalog,snap);
    w=JSON.parse(JSON.stringify(w));session=screen();await session.read();
    assert.deepEqual(restoreWorkout(w.activeWorkout).state,w.activeWorkout);
    for(const row of w.activeWorkout.rows){elapsedMs+=1000;const r=await session.event({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,type:'complete',rowId:row.id,actual:{load:25,reps:10,rir:2,unit:'lb'}});assert.equal(r.status,'training_ready',JSON.stringify(r));}
    elapsedMs+=1000;assert.equal((await session.event({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,type:'finish'})).status,'training_ready');
    assert.deepEqual(workoutReceipts(restoreWorkout(w.finishedWorkouts[0]).state).receipts,w.coachingReceipts);
    assert.ok(w.coachingReceipts.every(r=>r.identity.exerciseId===id));assert.equal(w.coachingReceipts[0].sets.length,2);
    const saved=structuredClone(w.finishedWorkouts),receipts=structuredClone(w.coachingReceipts);
    const renamed=await applyProfileEvent(w,request({...def,name:'Renamed cable curl'},'rename','define'));assert.equal(renamed.status,'profile_event_ready');w=renamed.workspace;
    const archived=await applyProfileEvent(w,request({...def,name:'Renamed cable curl',archived:true},'archive','rename'));assert.equal(archived.status,'profile_event_ready');w=archived.workspace;
    assert.deepEqual(w.finishedWorkouts,saved);assert.deepEqual(w.coachingReceipts,receipts);assert.equal(trainingProfileIndex(w.profileEvents).customExercises[0].archived,true);
    session=screen();await session.read();
    assert.notEqual((await session.reviewFreestyleStart({workspaceRevision:w.revision,choices})).status,'freestyle_issuance_review');
    const history=await createBrowserTrainingController(store).readHistory({});
    assert.equal(history.status,'training_history_ready',JSON.stringify(history));assert.equal(history.workouts[0].issuedAt,at);
    assert.equal(Object.values(history.workouts[0].customExerciseNames)[0],def.name);
    assert.deepEqual(restoreWorkout(w.finishedWorkouts[0]).state,w.finishedWorkouts[0]);
    console.log('M3E_INDEPENDENT_CUSTOM_EXERCISE',JSON.stringify({actualScreen:true,independentIdentity:true,registeredStock:true,invalidMetadataRefused:true,immutableMetadata:true,coldReplay:true,historyPreserved:true,archiveRefused:true,issuedAt:true,plannedScopeExcluded:true}));
});


test('independent finite authored planned isolation uses exact reviewed dose and fatigue then actual registered issuance',async()=>{
    const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
    const {calendarToday}=await import('./training-calendar.mjs');
    const {startScheduledWorkout,applyScheduledWorkoutEvent}=await import('./scheduled-workout.mjs');
    const at=Date.parse('2026-12-01T15:00Z'),id='custom:planned-curl',slotId='upper:personal-curl';
    const def={exerciseId:id,name:'Independent planned curl',baseExerciseId:null,notes:'Authored test setup',archived:false,
        independentDefinition:{schemaVersion:1,equipment:['cable'],movementFamily:'elbow_flexion',
            muscles:{biceps:{role:'primary',credit:1},forearms:{role:'secondary',credit:.5}},practicalReps:[8,20],loadingMode:'external_load'}};
    let w={revision:0,plans:[]};
    const created=await applyProfileEvent(w,{expectedWorkspaceRevision:0,event:{id:'planned-definition',type:'custom_exercise',at:at-1000,previousEventId:null,value:def}});
    assert.equal(created.status,'profile_event_ready',JSON.stringify(created));w=created.workspace;
    const inventory={kind:'exact',unit:'lb',loads:[20,25,30]},gym={id:'g',label:'Synthetic gym',active:true,equipment:['cable'],
        stocks:[{id:'stock',label:'Stock',inventory}],movements:[{exerciseId:id,defaultId:'cable-a',variants:[{id:'cable-a',label:'Cable',active:true,stockId:'stock',attachments:['none'],defaultAttachmentId:'none'}]}]};
    const g={operationId:'planned-gym',expectedWorkspaceRevision:w.revision,expectedRegistryRevision:0,defaultGymId:'g',gyms:[gym]};
    const gr=await reviewGymRegistryUpdate(w,g);assert.equal(gr.status,'gym_registry_review',JSON.stringify(gr));
    w=(await applyGymRegistryUpdate(w,{request:g,review:gr,approval:{accepted:true,fingerprint:gr.approvalFingerprint}})).workspace;
    const quick=liveCustomExerciseSnapshots(w,{includeIndependent:true})[0];
    const planning={policyVersion:'authored-independent-fatigue-v1',exerciseId:id,fatigue:{systemic:2,axial:0,lowerBack:0,grip:1,shoulder:0,elbow:2,knee:0}};
    const snap=independentPlannedSnapshot(quick,planning);assert.ok(snap);
    assert.equal(validFreestyleCustomSnapshot(snap,id),false);
    assert.equal(independentPlannedSnapshot(quick,{...planning,fatigue:{systemic:2}}),null);
    const preferences={split:'custom',includeWarmups:false},visits=[{id:slotId,exerciseId:id,dayId:'upper',
        requiredSets:3,minimumVisitSets:3,maximumSets:3,setupSeconds:45,activeSeconds:35,restSeconds:90,role:'hypertrophy_isolation'}];
    const input={policyVersion:'explicit-phase-curves-v1',catalog:[...EXERCISES,snap.entry],independentPlanningChoices:[planning],
        equipment:['cable'],allowBodyweight:false,excludedExerciseIds:[],
        athleteDoseBounds:[{id:'direct.biceps',min:3000,preferred:3000,max:3000,weight:3},{id:'fractional.forearms',min:1500,preferred:1500,max:1500,weight:1}],
        phases:[{id:'h',phase:'hypertrophy_accumulation',weeks:4,doseCurve:{entryPermille:1000,exitPermille:1000},
            days:[{id:'upper',maximumSeconds:1800,overheadSeconds:60,maxVisits:4,maxBarbellVisits:0}],visits,
            recoveryBudgets:[{id:'elbow',dimension:'elbow',dayIds:['upper'],maximumPoints:6}],
            minimumWorkingSets:3,maximumWorkingSets:3,minimumPreviousSetRatioPermille:0,maximumPreviousSetRatioPermille:null}]};
    const request={operation:'create_program',expectedWorkspaceRevision:w.revision,targetPolicyVersion:'rewrite-v1',newPlanId:'independent-plan',
        preferences,construction:{kind:'explicit',preferences,input},recordConstructionRecipe:true,calendar:{}};
    const missing=structuredClone(request);delete missing.construction.input.independentPlanningChoices;
    assert.notEqual((await reviewPlanOperation(w,missing)).status,'operation_review');
    const corrupt=structuredClone(request);corrupt.construction.input.catalog.at(-1).fatigue.elbow=0;
    assert.notEqual((await reviewPlanOperation(w,corrupt)).status,'operation_review');
    const optional=structuredClone(request);optional.construction.input.phases[0].visits[0].requiredSets=2;
    assert.notEqual((await reviewPlanOperation(w,optional)).status,'operation_review');
    const tooMuch=structuredClone(request);tooMuch.construction.input.phases[0].recoveryBudgets[0].maximumPoints=5;
    assert.notEqual((await reviewPlanOperation(w,tooMuch)).status,'operation_review');
    const review=await reviewPlanOperation(w,request);assert.equal(review.status,'operation_review',JSON.stringify(review).slice(0,4000));
    const applied=await applyPlanOperation(w,review,{accepted:true,fingerprint:review.approvalFingerprint});
    assert.equal(applied.status,'operation_applied_for_persistence',JSON.stringify(applied).slice(0,4000));w=JSON.parse(JSON.stringify(applied.workspace));
    const p=w.plans[0],week=p.weeks[0];assert.equal(validPlannedCustomRows(p),true);
    assert.deepEqual(p.customCatalogSnapshots,[snap]);assert.equal(week.audit.workingSets,3);
    assert.equal(week.audit.ledgers.find(x=>x.id==='fatigue.elbow').actual,600);
    const restored=await restoreSavedConstruction(p,EXERCISES);
    assert.equal(restored.status,'saved_construction_ready',JSON.stringify(restored).slice(0,2000));
    for(const operation of ['optimize','refresh']){
        const r=await reviewPlanOperation(w,{operation,sourcePlanId:p.id,expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,
            targetPolicyVersion:p.policyVersion,scopeWeekIds:p.weeks.map(x=>x.id),construction:restored.construction,recordConstructionRecipe:true});
        assert.equal(r.status,'operation_unchanged',JSON.stringify(r).slice(0,2000));
    }
    let today='2026-12-01';const started=startScheduledWorkout(w,{expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,
        planId:p.id,workoutId:'planned-independent-workout',sessionId:calendarToday(p,today).next.id,today,issuedAt:at,
        equipment:[{slotId,gymId:'g',equipmentInstanceId:'cable-a',attachmentId:'none',inventory,calibrationLoad:25}]});
    assert.equal(started.status,'training_ready',JSON.stringify(started).slice(0,3000));w=started.workspace;
    assert.deepEqual(w.activeWorkout.issuance.exercises[0].customCatalog,snap);
    w=JSON.parse(JSON.stringify(w));assert.deepEqual(restoreWorkout(w.activeWorkout).state,w.activeWorkout);
    const event=(type,extra={})=>{
        const a=w.activeWorkout,r=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today,event:{id:'planned-'+a.revision,
            type,workoutId:a.workoutId,expectedRevision:a.revision,at:a.lastEventAt+1000,...extra}});
        assert.equal(r.status,'training_ready',JSON.stringify(r).slice(0,2000));w=r.workspace;
    };
    const finish=()=>{
        const rowPlan=w.plans[0].weeks.find(x=>x.id===w.activeWorkout.issuance.weekId).sessions[0].exercises[0];
        for(const row of w.activeWorkout.rows)event('complete',{rowId:row.id,actual:{load:row.target.load,reps:rowPlan.prescription.reps[1],rir:Math.max(row.target.rir,2),unit:'lb'}});
        event('finish');
    };
    finish();
    assert.equal(w.coachingReceipts[0].sets.length,3);assert.deepEqual(workoutReceipts(restoreWorkout(w.finishedWorkouts[0]).state).receipts,w.coachingReceipts);
    assert.equal(w.plans[0].weeks[0].status,'completed');
    const original=structuredClone(w.coachingReceipts);const loads=[25];let jumped=false;
    for(let i=1;i<4;i++){
        today=['2026-12-01','2026-12-08','2026-12-15','2026-12-22'][i];
        const plan=w.plans[0],q={expectedWorkspaceRevision:w.revision,expectedPlanRevision:plan.revision,planId:plan.id,
            workoutId:'planned-independent-workout-'+i,sessionId:calendarToday(plan,today).next.id,today,issuedAt:Date.parse(today+'T15:00Z'),
            equipment:[{slotId,gymId:'g',equipmentInstanceId:'cable-a',attachmentId:'none',inventory}]};
        if(i===1){
            const corrupt=structuredClone(w);corrupt.coachingReceipts[0].sets[0].reps--;
            assert.notEqual(startScheduledWorkout(corrupt,q).status,'training_ready');
        }
        const issued=startScheduledWorkout(w,q);assert.equal(issued.status,'training_ready',JSON.stringify(issued).slice(0,4000));
        assert.deepEqual(issued.workspace.activeWorkout.issuance.exercises[0].customCatalog,snap);
        const actualLoads=issued.workspace.activeWorkout.rows.map(r=>r.target.load);
        assert.ok(actualLoads.every(n=>n===actualLoads[0]));loads.push(actualLoads[0]);
        // The week the load first rises (week two or three, by the block's
        // effort curve) uses the rep bridge.
        if(loads[i]>loads[i-1]&&!jumped){
            jumped=true;
            // 25 → 30 is a 20% physical stock jump, outside the ordinary
            // 10% increment ceiling. It must use the bounded rep-flex
            // bridge, with actual capacity evidence from the exact receipt.
            const review=issued.reviews[0],rows=issued.workspace.activeWorkout.rows;
            // The scheduled public review deliberately exposes the exact
            // receipt and reason, not the private progression evidence.
            // The actual issued bridge is the immutable execution authority.
            const bridge=rows[0].issuedTarget.repBridge;
            assert.equal(review.reason,'REP_RANGE_BRIDGE',JSON.stringify(review));
            assert.equal(bridge?.kind,'capacity_supported_increment',JSON.stringify(rows[0].issuedTarget));
            assert.equal(bridge.load,3000);assert.equal(loads[i],30);
            assert.equal(review.referenceId,w.coachingReceipts.at(-1).receiptId);
            assert.ok(rows.every(r=>r.issuedTarget.repBridge?.kind==='capacity_supported_increment'&&
                r.issuedTarget.repBridge.load===3000&&r.target.reps===plan.weeks[i].sessions[0].exercises[0].prescription.reps[0]));
            assert.deepEqual(review.performanceReference.actualSets,w.coachingReceipts.at(-1).sets.map(s=>({position:s.position,load:s.load,reps:s.reps,rir:s.rir})));
        }
        else assert.ok(loads[i]<=loads[i-1],String(loads));
        w=JSON.parse(JSON.stringify(issued.workspace));assert.deepEqual(restoreWorkout(w.activeWorkout).state,w.activeWorkout);finish();
    }
    assert.ok(jumped,'the load rose once through the rep bridge');
    assert.ok(w.plans[0].weeks.every(x=>x.status==='completed'));assert.equal(w.finishedWorkouts.length,4);
    assert.equal(w.coachingReceipts.reduce((n,r)=>n+r.sets.length,0),12);assert.deepEqual(w.coachingReceipts.slice(0,1),original);
    // A finite copy must preserve the exact reviewed fatigue and dose
    // snapshot, without copying completion or trusting an archived definition.
    const source=w.plans[0],before=structuredClone(w),saved=await restoreSavedConstruction(source,EXERCISES);
    assert.equal(saved.status,'saved_construction_ready');
    let serial=0,branch=structuredClone(w);
    const store={read:async()=>structuredClone(branch),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==branch.revision||expected.fingerprint!==await fingerprint(branch))return false;
        branch=structuredClone(next);return true;
    }};
    const open=()=>createTrainingScreenSession(createBrowserTrainingController(store),{
        today:()=> '2026-12-29',clock:()=>({wallMs:Date.parse('2026-12-29T15:00Z'),elapsedMs:0,timebaseId:'independent-copy'}),
        newId:()=> 'independent-copy-'+(++serial)});
    for(const operation of ['restart','duplicate']){
        const q={operation,sourcePlanId:source.id,expectedWorkspaceRevision:w.revision,expectedPlanRevision:source.revision,
            targetPolicyVersion:source.policyVersion,newPlanId:'independent-'+operation,calendar:{mode:'flexible'},
            construction:saved.construction,recordConstructionRecipe:true};
        const altered=structuredClone(q);altered.construction.input.phases[0].visits[0].requiredSets=2;
        assert.notEqual((await reviewPlanOperation(w,altered)).status,'operation_review');
        const noGym=structuredClone(w);delete noGym.gymRegistry;
        assert.notEqual((await reviewPlanOperation(noGym,q)).status,'operation_review');
        const retired=await applyProfileEvent(w,{expectedWorkspaceRevision:w.revision,event:{id:'retire-copy',type:'custom_exercise',
            at:Date.parse('2026-12-28T15:00Z'),previousEventId:'planned-definition',value:{...def,archived:true}}});
        assert.equal(retired.status,'profile_event_ready',JSON.stringify(retired).slice(0,2000));
        assert.notEqual((await reviewPlanOperation(retired.workspace,{...q,expectedWorkspaceRevision:retired.workspace.revision})).status,'operation_review');
        const reviewed=await reviewPlanOperation(w,q);
        assert.equal(reviewed.status,'operation_review',JSON.stringify(reviewed).slice(0,3000));
        assert.deepEqual(reviewed.proposal.plan.customCatalogSnapshots,[snap]);
        assert.deepEqual(reviewed.proposal.plan.weeks.map(x=>x.sessions),source.weeks.map(x=>x.sessions));
        assert.deepEqual(reviewed.proposal.plan.weeks.map(x=>x.audit),source.weeks.map(x=>x.audit));
        assert.ok(reviewed.proposal.plan.calendar.entries.every(x=>x.status==='planned'));
        assert.deepEqual(w,before);
        branch=structuredClone(w);
        let screen=open();await screen.read();await screen.select(source.id);
        const mounted=await screen.reviewReconstruction({workspaceRevision:branch.revision,operation,calendar:{mode:'flexible'}});
        assert.equal(mounted.status,'operation_review',JSON.stringify(mounted).slice(0,3000));
        assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:mounted.approvalFingerprint})).status,'transaction_committed');
        assert.deepEqual(branch.plans[0],source);assert.deepEqual(branch.finishedWorkouts,w.finishedWorkouts);
        assert.deepEqual(branch.coachingReceipts,w.coachingReceipts);
        const copy=branch.plans[1];
        assert.equal((await restoreSavedConstruction(copy,EXERCISES)).status,'saved_construction_ready');
        assert.ok(copy.weeks.every(x=>x.status==='planned'));
        // Train a separate branch of the accepted copy. The original
        // approval/Undo branch stays untouched. Identical physical identity
        // is not authority to import the original plan's performance.
        let training=structuredClone(branch);
        const copyLoads=[];
        const copyDates=['2026-12-29','2027-01-05','2027-01-12','2027-01-19'];
        for(let i=0;i<4;i++){
            const day=copyDates[i],p=training.plans.find(x=>x.id===copy.id);
            const issued=startScheduledWorkout(training,{expectedWorkspaceRevision:training.revision,
                expectedPlanRevision:p.revision,planId:p.id,workoutId:'copied-'+operation+'-'+i,
                sessionId:calendarToday(p,day).next.id,today:day,issuedAt:Date.parse(day+'T15:00Z'),
                equipment:[{slotId,gymId:'g',equipmentInstanceId:'cable-a',attachmentId:'none',inventory,
                    ...(i===0?{calibrationLoad:25}:{})}]});
            assert.equal(issued.status,'training_ready',JSON.stringify(issued).slice(0,3000));
            const previous=training.coachingReceipts.filter(r=>r.planId===copy.id).at(-1);
            assert.equal(issued.reviews[0].referenceId,previous?.receiptId??null);
            assert.deepEqual(issued.workspace.activeWorkout.issuance.exercises[0].customCatalog,snap);
            const rows=issued.workspace.activeWorkout.rows;
            assert.equal(rows.length,3);copyLoads.push(rows[0].target.load);
            assert.ok(rows.every(r=>r.target.load===copyLoads.at(-1)));
            // The week the load first rises (25 to 30) uses the rep bridge.
            if(copyLoads.at(-1)===30&&copyLoads.at(-2)===25)assert.ok(rows.every(r=>r.issuedTarget.repBridge?.kind==='capacity_supported_increment'));
            training=JSON.parse(JSON.stringify(issued.workspace));
            assert.deepEqual(restoreWorkout(training.activeWorkout).state,training.activeWorkout);
            const event=(type,extra={})=>{
                const a=training.activeWorkout,result=applyScheduledWorkoutEvent(training,{expectedWorkspaceRevision:training.revision,
                    today:day,event:{id:'copied-'+operation+'-'+i+'-'+a.revision,type,workoutId:a.workoutId,
                        expectedRevision:a.revision,at:a.lastEventAt+1000,...extra}});
                assert.equal(result.status,'training_ready',JSON.stringify(result).slice(0,2000));training=result.workspace;
            };
            for(const row of rows)event('complete',{rowId:row.id,actual:{load:row.target.load,
                reps:p.weeks[i].sessions[0].exercises[0].prescription.reps[1],rir:Math.max(2,row.target.rir),unit:'lb'}});
            event('finish');
            const actual=training.finishedWorkouts.at(-1),verified=workoutReceipts(restoreWorkout(actual).state);
            assert.deepEqual(verified.receipts,training.coachingReceipts.filter(r=>r.workoutId===actual.workoutId));
            assert.ok(verified.receipts.every(r=>r.planId===copy.id));
        }
        assert.deepEqual(copyLoads,[25,30,30,30]);
        assert.ok(training.plans.find(x=>x.id===copy.id).weeks.every(x=>x.status==='completed'));
        assert.deepEqual(training.plans[0],source);
        assert.deepEqual(training.finishedWorkouts.slice(0,w.finishedWorkouts.length),w.finishedWorkouts);
        assert.deepEqual(training.coachingReceipts.slice(0,w.coachingReceipts.length),w.coachingReceipts);
        console.log('M3E_INDEPENDENT_COPY_EXECUTION',JSON.stringify({operation,actualCopiedWorkouts:4,
            actualCopiedSets:12,loads:copyLoads,exactCopyOwnedReferences:true,sourcePreserved:true,coldReplay:true}));
        branch=JSON.parse(JSON.stringify(branch));screen=open();await screen.read();
        const undo=await screen.readPlanUndo({workspaceRevision:branch.revision});
        assert.equal(undo.status,'plan_undo_available',JSON.stringify(undo));
        assert.equal((await screen.undoPlanSettings({workspaceRevision:branch.revision,operationId:undo.operationId,accepted:true})).status,'transaction_undone');
        assert.deepEqual(branch.plans,w.plans);assert.deepEqual(branch.finishedWorkouts,w.finishedWorkouts);
        assert.deepEqual(branch.coachingReceipts,w.coachingReceipts);
    }
    assert.deepEqual(w,before);
    console.log('M3E_INDEPENDENT_FINITE_COPY',JSON.stringify({actualSourceWorkouts:4,restart:true,duplicate:true,
        exactDose:true,exactFatigue:true,exactRecipe:true,registeredStock:true,archivedDefinitionRefused:true,
        alteredRecipeRefused:true,sourceHistoryPreserved:true,coldUndo:true}));
    console.log('M3E_INDEPENDENT_PLANNED_PROGRESSION',JSON.stringify({actualWorkouts:4,actualSets:12,loads,earnedIncrement:true,capacitySupportedCoarseStockBridge:true,coldReplay:true,sourceCorruptionRefused:true}));
    console.log('M3E_INDEPENDENT_PLANNED_ISOLATION',JSON.stringify({authoredSets:3,directBiceps:3,fractionalForearms:1.5,reviewedElbowPoints:6,
        actualCompleted:true,exactStock:true,coldReplay:true,optimizeRefreshNoop:true,missingMetadataRefused:true,overBudgetRefused:true}));
});


for(const mixed of [false,true])test('finite explicit mapped personal copy'+(mixed?' with independent authored isolation':'')+' preserves recipe and executes actual workouts',async()=>{
    const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
    const {calendarToday}=await import('./training-calendar.mjs');
    const {startScheduledWorkout,applyScheduledWorkoutEvent}=await import('./scheduled-workout.mjs');
    const at=Date.parse('2026-12-01T15:00Z'),mappedId='custom:mapped-copy-triceps',independentId='custom:mixed-copy-curl';
    const mapped={exerciseId:mappedId,name:'Personal cable triceps',baseExerciseId:'cable_triceps',notes:'Reviewed cable setup',archived:false};
    const independent={exerciseId:independentId,name:'Personal independent curl',baseExerciseId:null,notes:'Reviewed setup',archived:false,
        independentDefinition:{schemaVersion:1,equipment:['cable'],movementFamily:'elbow_flexion',
            muscles:{biceps:{role:'primary',credit:1},forearms:{role:'secondary',credit:.5}},practicalReps:[8,20],loadingMode:'external_load'}};
    let w={revision:0,plans:[]};
    const definitions=mixed?[mapped,independent]:[mapped];
    for(const [i,value] of definitions.entries()){
        const created=await applyProfileEvent(w,{expectedWorkspaceRevision:w.revision,event:{id:'mixed-def-'+i,type:'custom_exercise',
            at:at-2000+i,previousEventId:null,value}});
        assert.equal(created.status,'profile_event_ready',JSON.stringify(created).slice(0,2000));w=created.workspace;
    }
    const inventory={kind:'grid',unit:'lb',minimum:5,maximum:100,increment:5};
    const gym={id:'g',label:'Synthetic cable gym',active:true,equipment:['cable'],stocks:[{id:'stock',label:'Cable stock',inventory}],
        movements:definitions.map(d=>({exerciseId:d.exerciseId,defaultId:d.exerciseId,variants:[{id:d.exerciseId,label:'Cable',active:true,
            stockId:'stock',attachments:['none'],defaultAttachmentId:'none'}]}))};
    const g={operationId:'mixed-register',expectedWorkspaceRevision:w.revision,expectedRegistryRevision:0,defaultGymId:'g',gyms:[gym]};
    const gr=await reviewGymRegistryUpdate(w,g);assert.equal(gr.status,'gym_registry_review',JSON.stringify(gr));
    w=(await applyGymRegistryUpdate(w,{request:g,review:gr,approval:{accepted:true,fingerprint:gr.approvalFingerprint}})).workspace;
    const available=liveCustomExerciseSnapshots(w,{includeIndependent:true});
    const planning={policyVersion:'authored-independent-fatigue-v1',exerciseId:independentId,
        fatigue:{systemic:2,axial:0,lowerBack:0,grip:1,shoulder:0,elbow:2,knee:0}};
    const snaps=definitions.map(d=>{
        const s=available.find(x=>x.entry.id===d.exerciseId);
        return s?.schemaVersion===2?independentPlannedSnapshot(s,planning):s;
    });
    assert.deepEqual(snaps.map(x=>x.schemaVersion),mixed?[1,3]:[1]);
    const preferences={split:'custom',includeWarmups:false},visits=snaps.map((s,i)=>({id:'upper:personal-'+i,
        exerciseId:s.entry.id,dayId:'upper',requiredSets:3,minimumVisitSets:3,maximumSets:3,
        setupSeconds:45,activeSeconds:35,restSeconds:90,role:'hypertrophy_isolation'}));
    const input={policyVersion:'explicit-phase-curves-v1',catalog:[...EXERCISES,...snaps.map(s=>s.entry)],
        ...(mixed?{independentPlanningChoices:[planning]}:{}),equipment:['cable'],allowBodyweight:false,excludedExerciseIds:[],
        athleteDoseBounds:[{id:'direct.triceps',min:3000,preferred:3000,max:3000,weight:3},
            ...(mixed?[{id:'direct.biceps',min:3000,preferred:3000,max:3000,weight:3}]:[])],
        phases:[{id:'h',phase:'hypertrophy_accumulation',weeks:4,doseCurve:{entryPermille:1000,exitPermille:1000},
            days:[{id:'upper',maximumSeconds:1800,overheadSeconds:60,maxVisits:4,maxBarbellVisits:0}],visits,
            minimumWorkingSets:3*snaps.length,maximumWorkingSets:3*snaps.length,
            minimumPreviousSetRatioPermille:0,maximumPreviousSetRatioPermille:null}]};
    const request={operation:'create_program',expectedWorkspaceRevision:w.revision,targetPolicyVersion:'rewrite-v1',newPlanId:'mixed-source',
        preferences,construction:{kind:'explicit',preferences,input},recordConstructionRecipe:true,calendar:{}};
    const apply=async(workspace,review)=>{
        assert.equal(review.status,'operation_review',JSON.stringify(review).slice(0,3000));
        const result=await applyPlanOperation(workspace,review,{accepted:true,fingerprint:review.approvalFingerprint});
        assert.equal(result.status,'operation_applied_for_persistence',JSON.stringify(result).slice(0,3000));return result.workspace;
    };
    const initial=structuredClone(w);
    w=await apply(w,await reviewPlanOperation(w,request));
    const train=(workspace,planId,today,workoutId,{first=false,expectedPrior=null,miss=false,checkReference=true,physicalInventory=inventory,approveRestoration=false}={})=>{
        let b=workspace;const p=b.plans.find(x=>x.id===planId),entry=calendarToday(p,today).next;
        const startRequest={expectedWorkspaceRevision:b.revision,expectedPlanRevision:p.revision,
            planId,sessionId:entry.id,workoutId,today,issuedAt:Date.parse(today+'T15:00Z'),
            equipment:visits.map(v=>({slotId:v.id,gymId:'g',equipmentInstanceId:v.exerciseId,attachmentId:'none',inventory:physicalInventory,...(first?{calibrationLoad:25}:{})}))};
        let issued=startScheduledWorkout(b,startRequest);const restorationApprovals=[];
        if(approveRestoration){
            const untouched=structuredClone(b);
            while(issued.reason==='EXACT_PRODUCTIVE_RESTORATION_START_REVIEW_REQUIRED'){
                const {slotId,restoration,reviewed}=issued.detail;
                assert.equal(reviewed.status,'progression_review');assert.equal(reviewed.mayAutoApply,false);
                assert.ok(restoration.approved&&b.coachingReceipts.some(r=>r.receiptId===restoration.recoveryReceiptId&&r.identity.slotId===slotId)&&
                    b.coachingReceipts.some(r=>r.receiptId===restoration.productiveReceiptId&&r.identity.slotId===slotId));
                const selected=startRequest.equipment.find(x=>x.slotId===slotId);
                assert.ok(selected&&!selected.restoration);selected.restoration=structuredClone(restoration);
                const forged=structuredClone(startRequest);forged.equipment.find(x=>x.slotId===slotId).restoration.productiveReceiptId='wrong-receipt';
                assert.notEqual(startScheduledWorkout(b,forged).status,'training_ready');
                restorationApprovals.push({slotId,...restoration});issued=startScheduledWorkout(b,startRequest);
                assert.deepEqual(b,untouched);
            }
            assert.equal(restorationApprovals.length,visits.length);
        }
        assert.equal(issued.status,'training_ready',JSON.stringify(issued).slice(0,3000));b=issued.workspace;
        const planned=p.weeks.find(x=>x.id===entry.weekId).sessions[0].exercises;
        assert.deepEqual(b.activeWorkout.issuance.exercises.map(e=>e.customCatalog),planned.map(e=>snaps.find(s=>s.entry.id===e.exerciseId)));
        assert.deepEqual(b.activeWorkout.issuance.exercises.map(e=>e.identity.slotId),planned.map(e=>e.slotId));
        const loadBySlot=Object.fromEntries(visits.map(v=>[v.id,b.activeWorkout.rows.find(r=>r.kind==='working'&&r.identity.slotId===v.id).target.load]));
        if(checkReference)for(const review of issued.reviews){
            const prior=expectedPrior?.find(r=>r.identity.slotId===review.slotId);
            if(prior)assert.equal(review.referenceId,prior.receiptId);
            else if(review.slotId===visits.find(v=>v.exerciseId===independentId)?.id)assert.equal(review.referenceId,null);
        }
        b=JSON.parse(JSON.stringify(b));assert.deepEqual(restoreWorkout(b.activeWorkout).state,b.activeWorkout);
        const event=(type,extra={})=>{
            const a=b.activeWorkout,result=applyScheduledWorkoutEvent(b,{expectedWorkspaceRevision:b.revision,today,event:{
                id:workoutId+'-'+a.revision,type,workoutId,expectedRevision:a.revision,at:a.lastEventAt+1000,...extra}});
            assert.equal(result.status,'training_ready',JSON.stringify(result).slice(0,3000));b=result.workspace;
        };
        for(const row of b.activeWorkout.rows)event('complete',{rowId:row.id,actual:{load:row.target.load,unit:'lb',reps:miss?1:p.weeks.find(x=>x.id===entry.weekId).sessions[0].exercises.find(e=>e.slotId===row.identity.slotId).prescription.reps[1],rir:miss?0:Math.max(2,row.target.rir)}});
        event('finish');
        const actual=b.finishedWorkouts.at(-1),receipts=workoutReceipts(restoreWorkout(actual).state);
        assert.deepEqual(receipts.receipts,b.coachingReceipts.filter(r=>r.workoutId===workoutId));
        assert.equal(receipts.receipts.length,snaps.length);
        assert.ok(receipts.receipts.every(r=>r.planId===planId&&r.sets.length===planned.find(e=>e.slotId===r.identity.slotId).sets));return {workspace:b,loads:loadBySlot,receipts:receipts.receipts,restorationApprovals};
    };
    if(mixed){
        const {continuousPreset}=await import('./continuous-policy.mjs');
        const {deriveBrowserRenewalInputs}=await import('./browser-renewal-inputs.mjs');
        const {reviewContinuousRenewal}=await import('./continuous-renewal.mjs');
        const configuration=continuousPreset('guided').configuration;
        const create={...request,operation:'create_continuous',newPlanId:'independent-guided',
            configuration,calendar:{mode:'flexible'}};
        const unsafe={...create,configuration:continuousPreset('guided',{volume:true}).configuration};
        assert.notEqual((await reviewPlanOperation(initial,unsafe)).status,'operation_review');
        let branch=await apply(initial,await reviewPlanOperation(initial,create)),serial=0,prior=null;
        const original=structuredClone(branch.plans[0]),loads=[];
        assert.deepEqual(original.customCatalogSnapshots,snaps);
        assert.ok(original.weeks.every(x=>x.audit.workingSets===6));
        for(const [i,day] of ['2026-12-01','2026-12-08','2026-12-15','2026-12-22'].entries()){
            const done=train(branch,original.id,day,'independent-guided-'+i,{first:i===0,expectedPrior:prior});
            branch=done.workspace;prior=done.receipts;loads.push(done.loads[visits[1].id]);
        }
        assert.deepEqual(loads,[25,30,30,35],String(loads));
        // Construct and actually complete a separate four-week, lower-dose
        // plan with the same identifiers. Its replayable receipts are real
        // but must not authorize maintenance of the six-set authored plan.
        const alternate=structuredClone(create),lower=alternate.construction.input;
        for(const bound of lower.athleteDoseBounds)bound.min=bound.preferred=bound.max=2000;
        for(const visit of lower.phases[0].visits)visit.requiredSets=visit.minimumVisitSets=visit.maximumSets=2;
        lower.phases[0].minimumWorkingSets=lower.phases[0].maximumWorkingSets=4;
        let alternateBranch=await apply(initial,await reviewPlanOperation(initial,alternate)),alternatePrior=null;
        for(const [i,day] of ['2026-12-01','2026-12-08','2026-12-15','2026-12-22'].entries()){
            const done=train(alternateBranch,original.id,day,'independent-guided-'+i,{first:i===0,expectedPrior:alternatePrior});
            alternateBranch=done.workspace;alternatePrior=done.receipts;
        }
        assert.equal(alternateBranch.coachingReceipts.reduce((n,r)=>n+r.sets.length,0),16);
        const wrongDose=structuredClone(branch);
        const wrongWorkout=alternateBranch.finishedWorkouts.at(-1),rightWorkout=branch.finishedWorkouts.at(-1);
        assert.equal(wrongWorkout.workoutId,rightWorkout.workoutId);
        assert.equal(wrongWorkout.issuance.weekId,rightWorkout.issuance.weekId);
        assert.deepEqual(restoreWorkout(wrongWorkout).state,wrongWorkout);
        wrongDose.finishedWorkouts[wrongDose.finishedWorkouts.length-1]=wrongWorkout;
        wrongDose.coachingReceipts=wrongDose.coachingReceipts.filter(r=>r.workoutId!==wrongWorkout.workoutId).concat(alternatePrior);
        // Same identities, catalog and six sets, but a different authored
        // effort curve. A real two-week program finishes at RIR 0 in week
        // two, whereas the original four-week program prescribes RIR 1.
        const differentEffort=structuredClone(create);
        differentEffort.construction.input.phases[0].weeks=2;
        let effortBranch=await apply(initial,await reviewPlanOperation(initial,differentEffort)),effortPrior=null;
        for(const [i,day] of ['2026-12-01','2026-12-08'].entries()){
            const done=train(effortBranch,original.id,day,'independent-guided-'+i,{first:i===0,expectedPrior:effortPrior});
            effortBranch=done.workspace;effortPrior=done.receipts;
        }
        const effortWrong=structuredClone(branch),effortWorkout=effortBranch.finishedWorkouts[1],originalWorkout=branch.finishedWorkouts[1];
        assert.equal(effortWorkout.workoutId,originalWorkout.workoutId);
        assert.equal(effortWorkout.issuance.weekId,originalWorkout.issuance.weekId);
        assert.deepEqual(restoreWorkout(effortWorkout).state,effortWorkout);
        assert.equal(effortWorkout.issuance.exercises.reduce((n,e)=>n+e.targets.filter(t=>t.kind==='working').length,0),6);
        assert.deepEqual(effortWorkout.issuance.exercises.map(e=>e.customCatalog),originalWorkout.issuance.exercises.map(e=>e.customCatalog));
        assert.notEqual(effortWorkout.issuance.exercises[0].progressionContext.rir,originalWorkout.issuance.exercises[0].progressionContext.rir);
        effortWrong.finishedWorkouts[1]=effortWorkout;
        effortWrong.coachingReceipts=effortWrong.coachingReceipts.filter(r=>r.workoutId!==effortWorkout.workoutId).concat(effortPrior);
        const store={read:async()=>structuredClone(branch),compareAndSwap:async(expected,next)=>{
            if(expected.revision!==branch.revision||expected.fingerprint!==await fingerprint(branch))return false;
            branch=structuredClone(next);return true;
        }};
        const evidence=[];
        for(const [index,today] of ['2026-12-29','2027-01-05'].entries()){
            const source=branch.plans[0],before=structuredClone(branch),exit=source.weeks.at(-1),asOf=Date.parse(today+'T14:00Z');
            const inputs=await deriveBrowserRenewalInputs(source,EXERCISES,'independent-maintenance-'+index);
            assert.equal(inputs.status,'renewal_inputs_ready',JSON.stringify(inputs).slice(0,3000));
            assert.deepEqual(inputs.templates.review_maintain_structure.input.independentPlanningChoices,[planning]);
            const reviewRequest={planId:source.id,expectedWorkspaceRevision:branch.revision,
                expectedPlanRevision:source.revision,targetPolicyVersion:source.policyVersion,asOf,templates:inputs.templates};
            const domain=await reviewContinuousRenewal(branch,reviewRequest);
            assert.equal(domain.status,'renewal_review_ready',JSON.stringify(domain).slice(0,4500));
            assert.equal(domain.action,'review_maintain_structure');assert.equal(domain.mayAutoApply,false);
            const direct={operation:'advance_continuous',sourcePlanId:source.id,expectedWorkspaceRevision:branch.revision,
                expectedPlanRevision:source.revision,targetPolicyVersion:source.policyVersion,predecessorWeekId:exit.id,
                coachAction:'review_maintain_structure',asOf,construction:inputs.templates.review_maintain_structure};
            if(index===0){
                const wrong=await reviewPlanOperation(wrongDose,direct);
                assert.notEqual(wrong.status,'operation_review',JSON.stringify(wrong).slice(0,3000));
                console.log('M3E_INDEPENDENT_MAINTENANCE_WRONG_DOSE',JSON.stringify({alternateActualWorkouts:4,alternateWorkingSets:16,sourceExpectedSets:6,alternateLastSets:4,replayable:true,refused:true,reason:wrong.reason}));
                const effortRefusal=await reviewPlanOperation(effortWrong,direct);
                assert.equal(effortRefusal.reason,'EXACT_INDEPENDENT_MAINTENANCE_EVIDENCE_REQUIRED',JSON.stringify(effortRefusal).slice(0,3000));
                assert.equal(effortRefusal.detail,'EXACT_INDEPENDENT_PLANNED_RECEIPTS_REQUIRED');
                console.log('M3E_INDEPENDENT_MAINTENANCE_WRONG_EFFORT',JSON.stringify({alternateActualWorkouts:2,alternateActualSets:12,
                    sameIdentity:true,sameDose:true,sameCatalog:true,expectedRir:originalWorkout.issuance.exercises[0].progressionContext.rir,
                    alternateRir:effortWorkout.issuance.exercises[0].progressionContext.rir,replayable:true,refused:true}));
            }
            const missing=structuredClone(branch);missing.finishedWorkouts.pop();
            assert.notEqual((await reviewPlanOperation(missing,direct)).status,'operation_review');
            const forged=structuredClone(direct);forged.construction.input.independentPlanningChoices[0].fatigue.elbow=0;
            assert.notEqual((await reviewPlanOperation(branch,forged)).status,'operation_review');
            const retired=await applyProfileEvent(branch,{expectedWorkspaceRevision:branch.revision,event:{id:'guided-retired-'+index,
                type:'custom_exercise',at:asOf-1000,previousEventId:'mixed-def-1',value:{...independent,archived:true}}});
            assert.equal(retired.status,'profile_event_ready');
            assert.notEqual((await reviewPlanOperation(retired.workspace,{...direct,expectedWorkspaceRevision:retired.workspace.revision})).status,'operation_review');
            const open=()=>createTrainingScreenSession(createBrowserTrainingController(store),{today:()=>today,
                clock:()=>({wallMs:asOf,elapsedMs:0,timebaseId:'independent-guided'}),newId:()=> 'guided-'+(++serial)});
            const screen=open();await screen.read();await screen.select(source.id);
            const reviewed=await screen.reviewNextBlock({workspaceRevision:branch.revision});
            assert.equal(reviewed.status,'renewal_review_ready',JSON.stringify(reviewed).slice(0,4500));
            assert.equal(reviewed.action,'review_maintain_structure');assert.deepEqual(branch,before);
            const next=reviewed.review.proposal.plan,appended=next.weeks.at(-1);
            assert.equal(next.weeks.length,source.weeks.length+1);
            assert.deepEqual(next.weeks.slice(0,-1),source.weeks);assert.deepEqual(next.customCatalogSnapshots,snaps);
            assert.deepEqual(appended.sessions,exit.sessions);assert.deepEqual(appended.protectedSlotIds,exit.protectedSlotIds);
            assert.equal(appended.audit.workingSets,6);
            assert.deepEqual(appended.audit.ledgers.map(x=>[x.id,x.actual]),exit.audit.ledgers.map(x=>[x.id,x.actual]));
            assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:reviewed.review.approvalFingerprint})).status,'transaction_committed');
            const committed=structuredClone(branch);
            for(const operation of ['optimize','refresh']){
                const reconstructed=await screen.reviewReconstruction({workspaceRevision:branch.revision,operation});
                assert.equal(reconstructed.status,'operation_unchanged',JSON.stringify(reconstructed).slice(0,4000));
            }
            branch=JSON.parse(JSON.stringify(branch));const cold=open();await cold.read();
            const undo=await cold.readPlanUndo({workspaceRevision:branch.revision});assert.equal(undo.status,'plan_undo_available');
            assert.equal((await cold.undoPlanSettings({workspaceRevision:branch.revision,operationId:undo.operationId,accepted:true})).status,'transaction_undone');
            assert.equal(branch.plans[0].revision,source.revision+2);
            assert.deepEqual({...branch.plans[0],revision:source.revision},source);
            assert.deepEqual(branch.finishedWorkouts,before.finishedWorkouts);assert.deepEqual(branch.coachingReceipts,before.coachingReceipts);
            const done=train(committed,source.id,today,'independent-guided-renewal-'+index,{expectedPrior:prior});
            branch=done.workspace;prior=done.receipts;loads.push(done.loads[visits[1].id]);
            assert.deepEqual(branch.finishedWorkouts.slice(0,before.finishedWorkouts.length),before.finishedWorkouts);
            assert.deepEqual(branch.coachingReceipts.slice(0,before.coachingReceipts.length),before.coachingReceipts);
            evidence.push({week:appended.absoluteWeek,sets:6,exactFatigue:true,missingActualRefused:true,forgedFatigueRefused:true,
                retiredDefinitionRefused:true,optimizeRefresh:true,coldUndo:true,actualIssued:true});
        }
        assert.equal(branch.finishedWorkouts.length,6);
        assert.equal(branch.coachingReceipts.reduce((n,r)=>n+r.sets.length,0),36);
        console.log('M3E_INDEPENDENT_GUIDED_MAINTENANCE',JSON.stringify({actualWorkouts:6,actualWorkingSets:36,
            weeklySets:branch.plans[0].weeks.map(x=>x.audit.workingSets),independentLoads:loads,evidence,explicitConsent:true,noAdaptiveMutationPermissions:true}));

        // Separately consent to the recovery-only permission trio. Actual
        // hard misses on both authored rows drive the recovery decision.
        const recoveryCreate={...create,newPlanId:'independent-recovery',configuration:continuousPreset('guided',{volume:true,phase:true,deload:true}).configuration};
        // Register a genuinely finer cable stack before the first workout.
        // The coarse-stack calibration refusal remains a production guard.
        const fineInventory={...inventory,increment:.5},fineGym=structuredClone(gym);
        fineGym.stocks[0].inventory=fineInventory;
        const fineRequest={...g,operationId:'independent-recovery-fine-stock',expectedWorkspaceRevision:initial.revision,
            expectedRegistryRevision:initial.gymRegistry.revision,gyms:[fineGym]};
        const fineReview=await reviewGymRegistryUpdate(initial,fineRequest);
        assert.equal(fineReview.status,'gym_registry_review',JSON.stringify(fineReview));
        const fineApplied=await applyGymRegistryUpdate(initial,{request:fineRequest,review:fineReview,
            approval:{accepted:true,fingerprint:fineReview.approvalFingerprint}});
        assert.equal(fineApplied.status,'gym_registry_update_ready',JSON.stringify(fineApplied).slice(0,2000));
        const recoveryInitial=fineApplied.workspace;
        recoveryCreate.expectedWorkspaceRevision=recoveryInitial.revision;
        let recoveryBranch=await apply(recoveryInitial,await reviewPlanOperation(recoveryInitial,recoveryCreate));
        const recoveryId=recoveryBranch.plans[0].id;
        for(const [i,day] of ['2026-12-01','2026-12-08','2026-12-15','2026-12-22'].entries()){
            recoveryBranch=train(recoveryBranch,recoveryId,day,'independent-recovery-original-'+i,{first:i===0,miss:i>=2,checkReference:false,physicalInventory:fineInventory}).workspace;
        }
        const productive=structuredClone(recoveryBranch.plans[0].weeks.at(-1));
        const recoveryStore={read:async()=>structuredClone(recoveryBranch),compareAndSwap:async(expected,next)=>{
            if(expected.revision!==recoveryBranch.revision||expected.fingerprint!==await fingerprint(recoveryBranch))return false;
            recoveryBranch=structuredClone(next);return true;
        }};
        const transitions=[];
        const recoverySchedule=[[0,'2026-12-29','review_recovery_week',4],[1,'2027-01-05','review_productive_restoration',6],[2,'2027-01-12','review_evidence_maintenance',6],[3,'2027-01-19','review_maintain_structure',6],
            [4,'2027-01-26','review_maintain_structure',6],[5,'2027-02-02','review_maintain_structure',6],
            [6,'2027-02-09','review_recovery_week',4],[7,'2027-02-16','review_productive_restoration',6],
            [8,'2027-02-23','review_evidence_maintenance',6],[9,'2027-03-02','review_maintain_structure',6]];
        let firstRecoveryEvidence=null;
        for(const [i,today,action,sets] of recoverySchedule){
            const source=recoveryBranch.plans[0],before=structuredClone(recoveryBranch),asOf=Date.parse(today+'T14:00Z');
            const inputs=await deriveBrowserRenewalInputs(source,EXERCISES,'independent-recovery-round-'+i);
            assert.equal(inputs.status,'renewal_inputs_ready',JSON.stringify(inputs).slice(0,3000));
            if(action==='review_recovery_week'||action==='review_productive_restoration'){
                const kind=action==='review_recovery_week'?'recoveryConstraints':'restorationConstraints';
                const direct={operation:'advance_continuous',sourcePlanId:source.id,expectedWorkspaceRevision:recoveryBranch.revision,
                    expectedPlanRevision:source.revision,targetPolicyVersion:source.policyVersion,predecessorWeekId:source.weeks.at(-1).id,
                    coachAction:action,asOf,[kind]:inputs[kind]};
                const forged=structuredClone(direct);forged[kind].days[0].maximumSeconds++;
                assert.notEqual((await reviewPlanOperation(recoveryBranch,forged)).status,'operation_review');
                const missing=structuredClone(recoveryBranch);missing.finishedWorkouts.pop();
                assert.notEqual((await reviewPlanOperation(missing,direct)).status,'operation_review');
            }
            const open=()=>createTrainingScreenSession(createBrowserTrainingController(recoveryStore),{today:()=>today,
                clock:()=>({wallMs:asOf,elapsedMs:0,timebaseId:'independent-recovery'}),newId:()=> 'independent-recovery-'+(++serial)});
            const screen=open();await screen.read();await screen.select(recoveryId);
            const reviewed=await screen.reviewNextBlock({workspaceRevision:recoveryBranch.revision});
            assert.equal(reviewed.status,'renewal_review_ready',JSON.stringify(reviewed).slice(0,6000));
            assert.equal(reviewed.action,action);assert.equal(reviewed.mayAutoApply,false);
            const plan=reviewed.review.proposal.plan,week=plan.weeks.at(-1);
            assert.deepEqual(plan.customCatalogSnapshots,snaps);assert.deepEqual(plan.weeks.slice(0,-1),source.weeks);
            assert.equal(week.audit.workingSets,sets);assert.equal(week.audit.status,'pass');
            assert.ok(week.sessions[0].exercises.every(e=>e.sets>=2));
            if(action==='review_recovery_week'){
                assert.ok(week.sessions[0].exercises.every(e=>e.prescription.rir===5));
                const ids=source.weeks.slice(-2).map(v=>v.id);
                assert.deepEqual(week.coachRecoveryDecision.evidenceWeekIds,ids);
                if(i===0)firstRecoveryEvidence=ids;
                else assert.ok(ids.every(id=>!firstRecoveryEvidence.includes(id)));
            }
            else{
                assert.deepEqual(week.sessions,productive.sessions);
                assert.deepEqual(week.audit.ledgers.map(x=>[x.id,x.actual]),productive.audit.ledgers.map(x=>[x.id,x.actual]));
            }
            assert.deepEqual(recoveryBranch,before);
            assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:reviewed.review.approvalFingerprint})).status,'transaction_committed');
            const committed=structuredClone(recoveryBranch);
            for(const operation of ['optimize','refresh']){
                const reconstruction=await screen.reviewReconstruction({workspaceRevision:recoveryBranch.revision,operation});
                assert.equal(reconstruction.status,'operation_unchanged',JSON.stringify(reconstruction).slice(0,4500));
            }
            recoveryBranch=JSON.parse(JSON.stringify(recoveryBranch));const cold=open();await cold.read();
            const undo=await cold.readPlanUndo({workspaceRevision:recoveryBranch.revision});assert.equal(undo.status,'plan_undo_available');
            assert.equal((await cold.undoPlanSettings({workspaceRevision:recoveryBranch.revision,operationId:undo.operationId,accepted:true})).status,'transaction_undone');
            assert.deepEqual({...recoveryBranch.plans[0],revision:source.revision},source);
            assert.deepEqual(recoveryBranch.finishedWorkouts,before.finishedWorkouts);assert.deepEqual(recoveryBranch.coachingReceipts,before.coachingReceipts);
            let issuanceBranch=committed;
            if(i===0||i===3||i===6){
                const old=committed.plans[0],name='Independent recovery renamed '+i;
                const rename={operation:'rename_program',sourcePlanId:old.id,expectedWorkspaceRevision:committed.revision,
                    expectedPlanRevision:old.revision,targetPolicyVersion:old.policyVersion,programName:name};
                issuanceBranch=await apply(committed,await reviewPlanOperation(committed,rename));
                assert.equal(issuanceBranch.plans[0].preferences.name,name);
                assert.deepEqual(issuanceBranch.plans[0].weeks,old.weeks);
                assert.deepEqual(issuanceBranch.coachingReceipts,committed.coachingReceipts);
                recoveryBranch=JSON.parse(JSON.stringify(issuanceBranch));const named=open();await named.read();await named.select(recoveryId);
                for(const operation of ['optimize','refresh']){
                    const checked=await named.reviewReconstruction({workspaceRevision:recoveryBranch.revision,operation});
                    assert.equal(checked.status,'operation_unchanged',JSON.stringify({i,operation,checked}).slice(0,5000));
                }
                issuanceBranch=recoveryBranch;
            }
            const done=train(issuanceBranch,recoveryId,today,'independent-recovery-actual-'+i,{checkReference:false,physicalInventory:fineInventory,
                miss:i===4||i===5,approveRestoration:action==='review_productive_restoration'});
            recoveryBranch=done.workspace;
            assert.deepEqual(recoveryBranch.finishedWorkouts.slice(0,before.finishedWorkouts.length),before.finishedWorkouts);
            assert.deepEqual(recoveryBranch.coachingReceipts.slice(0,before.coachingReceipts.length),before.coachingReceipts);
            transitions.push({action,sets,actual:true,exactCatalog:true,optimizeRefresh:true,coldUndo:true,restorationApprovals:done.restorationApprovals.length});
            if(i===3){
                assert.equal(recoveryBranch.finishedWorkouts.length,8);
                assert.equal(recoveryBranch.coachingReceipts.reduce((n,r)=>n+r.sets.length,0),46);
                console.log('M3E_INDEPENDENT_GUIDED_RECOVERY',JSON.stringify({actualWorkouts:8,actualWorkingSets:46,weeklySets:recoveryBranch.plans[0].weeks.map(x=>x.audit.workingSets),transitions,explicitConsent:true}));
            }
        }
        assert.equal(recoveryBranch.finishedWorkouts.length,14);
        assert.equal(recoveryBranch.coachingReceipts.reduce((n,r)=>n+r.sets.length,0),80);
        assert.equal(transitions.reduce((n,v)=>n+v.restorationApprovals,0),4);
        console.log('M3E_INDEPENDENT_REPEATED_RECOVERY',JSON.stringify({actualWorkouts:14,actualWorkingSets:80,weeklySets:recoveryBranch.plans[0].weeks.map(x=>x.audit.workingSets),transitions,distinctFreshEvidence:true,explicitConsent:true}));
        // Replay all ten completed decisions, including the three renames,
        // without carrying any old coaching decision into the original round.
        const history=structuredClone(recoveryBranch),long=history.plans[0],today='2027-03-09';
        const longRequest={operation:'restart',sourcePlanId:long.id,expectedWorkspaceRevision:history.revision,
            expectedPlanRevision:long.revision,targetPolicyVersion:long.policyVersion,newPlanId:'independent-long-restart',
            calendar:{mode:'flexible'},restartScope:'original_round'};
        const altered=structuredClone(history);altered.plans[0].weeks[10].coachRecoveryDecision.nativeReplay.constraintsFingerprint='0'.repeat(64);
        assert.notEqual((await reviewPlanOperation(altered,longRequest)).status,'operation_review');
        const reviewed=await reviewPlanOperation(history,longRequest);
        assert.equal(reviewed.status,'operation_review',JSON.stringify(reviewed).slice(0,5000));
        assert.equal(reviewed.proposal.transition.independentRecoveryMaintenanceDecisionsReplayed,10);
        const copy=reviewed.proposal.plan;assert.equal(copy.preferences.name,long.preferences.name);
        assert.deepEqual(copy.weeks.map(x=>x.sessions),long.weeks.slice(0,4).map(x=>x.sessions));
        assert.ok(copy.weeks.every(x=>x.status==='planned'&&!x.coachRecoveryDecision&&!x.coachMaintenanceDecision));
        let copyBranch=await apply(history,reviewed);let copyPrior=null;
        for(const [i,day] of [today,'2027-03-16','2027-03-23','2027-03-30'].entries()){
            const done=train(copyBranch,copy.id,day,'independent-long-copy-'+i,{first:i===0,expectedPrior:copyPrior,physicalInventory:fineInventory});
            copyBranch=done.workspace;copyPrior=done.receipts;
        }
        assert.deepEqual(copyBranch.plans[0],long);
        assert.deepEqual(copyBranch.finishedWorkouts.slice(0,14),history.finishedWorkouts);
        assert.deepEqual(copyBranch.coachingReceipts.slice(0,history.coachingReceipts.length),history.coachingReceipts);
        assert.equal(copyBranch.coachingReceipts.filter(x=>x.planId===copy.id).reduce((n,x)=>n+x.sets.length,0),24);
        console.log('M3E_INDEPENDENT_LONG_RESTART',JSON.stringify({sourceActualWorkouts:14,sourceActualSets:80,historicalDecisionsReplayed:10,reviewedRenames:3,actualCopyWorkouts:4,actualCopySets:24,forgedSecondRecoveryRefused:true,sourcePreserved:true}));
    }
    w=train(w,'mixed-source','2026-12-01','mixed-source-actual',{first:true}).workspace;
    const source=w.plans[0],before=structuredClone(w),saved=await restoreSavedConstruction(source,EXERCISES);
    assert.equal(saved.status,'saved_construction_ready',JSON.stringify(saved).slice(0,2000));
    if(mixed){
        const week=source.weeks[1],slot=visits[1].id,dayId='upper';
        let branch=structuredClone(w),serial=0;
        const store={read:async()=>structuredClone(branch),compareAndSwap:async(expected,next)=>{
            if(expected.revision!==branch.revision||expected.fingerprint!==await fingerprint(branch))return false;
            branch=structuredClone(next);return true;
        }};
        const open=()=>createTrainingScreenSession(createBrowserTrainingController(store),{
            today:()=> '2026-12-08',clock:()=>({wallMs:Date.parse('2026-12-08T15:00Z'),elapsedMs:0,timebaseId:'independent-layout'}),
            newId:()=> 'independent-layout-'+(++serial)});
        const verifyEditedCopies=async(label,{threeWeeks=false}={})=>{
            const editedBoundary=structuredClone(branch),edited=editedBoundary.plans[0];
            for(const operation of ['restart','duplicate']){
                branch=structuredClone(editedBoundary);
                const screen=open();await screen.read();await screen.select(edited.id);
                const review=await screen.reviewReconstruction({workspaceRevision:branch.revision,operation,calendar:{mode:'flexible'}});
                assert.equal(review.status,'operation_review',JSON.stringify({label,operation,review}).slice(0,4000));
                const copy=review.proposal.plan;
                assert.deepEqual(copy.weeks.map(v=>v.sessions),edited.weeks.map(v=>v.sessions));
                assert.deepEqual(copy.weeks.map(v=>v.audit),edited.weeks.map(v=>v.audit));
                assert.deepEqual(copy.weeks.map(v=>v.protectedSlotIds),edited.weeks.map(v=>v.protectedSlotIds));
                assert.deepEqual(copy.customCatalogSnapshots,edited.customCatalogSnapshots);
                assert.ok(copy.weeks.every(v=>v.status==='planned'));
                assert.deepEqual(branch,editedBoundary);
                assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:review.approvalFingerprint})).status,'transaction_committed');
                assert.deepEqual(branch.plans[0],edited);assert.deepEqual(branch.finishedWorkouts,editedBoundary.finishedWorkouts);
                const first=train(structuredClone(branch),copy.id,'2026-12-08','edited-copy-'+label+'-'+operation+'-0',{first:true});
                const second=train(first.workspace,copy.id,'2026-12-15','edited-copy-'+label+'-'+operation+'-1',{expectedPrior:first.receipts});
                assert.equal(second.workspace.plans.find(p=>p.id===copy.id).weeks[1].status,'completed');
                assert.deepEqual(second.workspace.plans[0],edited);
                assert.deepEqual(second.workspace.finishedWorkouts.slice(0,1),editedBoundary.finishedWorkouts);
                assert.deepEqual(second.workspace.coachingReceipts.slice(0,editedBoundary.coachingReceipts.length),editedBoundary.coachingReceipts);
                assert.equal([...first.receipts,...second.receipts].reduce((n,r)=>n+r.sets.length,0),12);
                if(threeWeeks){
                    const third=train(second.workspace,copy.id,'2026-12-22','edited-copy-'+label+'-'+operation+'-2',{expectedPrior:second.receipts});
                    assert.equal(third.workspace.plans.find(p=>p.id===copy.id).weeks[2].status,'completed');
                    const actual=third.workspace.finishedWorkouts.at(-1);
                    assert.deepEqual(actual.issuance.executionGroups,copy.weeks[2].sessions[0].executionGroups);
                    assert.equal(third.receipts.reduce((n,r)=>n+r.sets.length,0),6);
                    assert.deepEqual(third.workspace.plans[0],edited);
                    assert.deepEqual(third.workspace.finishedWorkouts.slice(0,1),editedBoundary.finishedWorkouts);
                }
                branch=JSON.parse(JSON.stringify(branch));const cold=open();await cold.read();
                const undo=await cold.readPlanUndo({workspaceRevision:branch.revision});assert.equal(undo.status,'plan_undo_available');
                assert.equal((await cold.undoPlanSettings({workspaceRevision:branch.revision,operationId:undo.operationId,accepted:true})).status,'transaction_undone');
                assert.deepEqual(branch.plans,editedBoundary.plans);
                assert.deepEqual(branch.finishedWorkouts,editedBoundary.finishedWorkouts);
                assert.deepEqual(branch.coachingReceipts,editedBoundary.coachingReceipts);
                console.log('M3E_INDEPENDENT_EDITED_COPY',JSON.stringify({label,operation,actualCopiedWorkouts:threeWeeks?3:2,actualSets:threeWeeks?18:12,
                    exactEditedPrescription:true,exactAudit:true,sourcePreserved:true,ownSubsequentReceipt:true,coldUndo:true}));
            }
            branch=structuredClone(editedBoundary);
        };
        // A complete editor Save is one transaction, not N independent
        // commits. Exercise the same row's reviewed prescription + rest,
        // plus an adjacent order change in a separate unissued week.
        {
            const {commitPlanReview,readExactPlanUndo,undoPlanCommit}=await import('./plan-transactions.mjs');
            const later=source.weeks[2],position=later.sessions[0].exercises.findIndex(e=>e.slotId===slot);
            const request={operation:'edit_program_batch',sourcePlanId:source.id,expectedWorkspaceRevision:w.revision,
                expectedPlanRevision:source.revision,targetPolicyVersion:source.policyVersion,catalog:saved.construction.input.catalog,
                batchEdits:[
                    {operation:'reorder_exercises',exerciseOrder:{weekId:later.id,dayId,slotId:slot,direction:position===0?1:-1}},
                    {operation:'edit_program_prescription',prescriptionEdit:{weekId:week.id,dayId,slotId:slot,sets:3,reps:[12,15],rir:3}},
                    {operation:'edit_program_rest',restEdit:{weekId:week.id,dayId,slotId:slot,restSeconds:120}}
                ]};
            branch=structuredClone(w);const controller=createBrowserTrainingController(store);
            const pairingRequest={planId:source.id,weekIds:[week.id,later.id],dayId,slotId:slot,
                expectedWorkspaceRevision:w.revision,expectedPlanRevision:source.revision,transitionSeconds:20};
            const compatible=await controller.readProgramPairCompatibility(pairingRequest);
            assert.equal(compatible.status,'planned_pair_compatibility_ready',JSON.stringify(compatible).slice(0,3000));
            assert.equal(compatible.candidates.length,1);
            const partner=compatible.candidates[0];
            assert.equal(partner.options.filter(x=>x.kind==='ordered_sequence'&&x.eligible).length,2);
            assert.ok(partner.options.filter(x=>x.kind==='superset').every(x=>!x.eligible&&x.reason==='SUPERSETS_NOT_AUTHORIZED'));
            for(const candidate of partner.options.filter(x=>x.eligible)){
                assert.ok(!candidate.approvalFingerprint&&!candidate.proposal);
                const exact=await controller.reviewPlan({operation:'edit_exercise_pair',sourcePlanId:source.id,
                    expectedWorkspaceRevision:w.revision,expectedPlanRevision:source.revision,targetPolicyVersion:source.policyVersion,
                    catalog:saved.construction.input.catalog,pairEdit:candidate.pairEdit});
                assert.equal(exact.status,'operation_review');assert.deepEqual(exact.proposal.diff,candidate.diff);
            }
            assert.notEqual((await controller.readProgramPairCompatibility({...pairingRequest,weekIds:[source.weeks[0].id,week.id]})).status,'planned_pair_compatibility_ready');
            assert.notEqual((await controller.readProgramPairCompatibility({...pairingRequest,expectedPlanRevision:source.revision+1})).status,'planned_pair_compatibility_ready');
            assert.deepEqual(branch,w);
            console.log('M3E_EXACT_PAIR_COMPATIBILITY',JSON.stringify({weeks:2,partners:1,orientations:2,
                disabledSupersetsRefused:true,exactDiff:true,completedStaleRefused:true,noWrites:true}));
            const fitEdit=request.batchEdits[1].prescriptionEdit;
            const fit=await controller.readProgramPrescriptionFit({workspaceRevision:w.revision,planId:source.id,planRevision:source.revision,
                prescriptionEdits:[fitEdit,{...fitEdit,sets:999},{...fitEdit,weekId:source.weeks[0].id}]});
            assert.equal(fit.status,'program_prescription_fit_ready',JSON.stringify(fit).slice(0,3000));
            assert.deepEqual(fit.results.map(x=>x.status),['fits','refused','refused']);
            assert.equal(fit.results[2].reason,'UNISSUED_PROGRAM_PRESCRIPTION_REQUIRED');
            assert.equal(fit.results[0].diff[0].to.rir,3);
            assert.ok(fit.results.every(x=>!x.approvalFingerprint&&!x.proposal));assert.deepEqual(branch,w);
            assert.notEqual((await controller.readProgramPrescriptionFit({workspaceRevision:w.revision+1,
                planId:source.id,planRevision:source.revision,prescriptionEdits:[fitEdit]})).status,'program_prescription_fit_ready');
            // UI-77: verify the production screen session, not a direct
            // controller shortcut. Read-only diagnostics cannot stage consent.
            const session=open();await session.read();await session.select(source.id);
            const sessionPair={workspaceRevision:w.revision,weekIds:pairingRequest.weekIds,dayId,slotId:slot,transitionSeconds:20};
            assert.deepEqual(await session.readProgramPairCompatibility(sessionPair),compatible);
            for(const candidate of partner.options.filter(x=>x.eligible)){
                const exact=await session.reviewPlanSettings({workspaceRevision:w.revision,kind:'edit_exercise_pair',pairEdit:candidate.pairEdit});
                assert.equal(exact.status,'operation_review',JSON.stringify(exact).slice(0,2000));
                assert.deepEqual(exact.proposal.diff,candidate.diff);
            }
            session.invalidatePlanSettingsReview();
            const sessionFit={workspaceRevision:w.revision,prescriptionEdits:[fitEdit,{...fitEdit,sets:999},{...fitEdit,weekId:source.weeks[0].id}]};
            assert.deepEqual(await session.readProgramPrescriptionFit(sessionFit),fit);
            assert.notEqual((await session.acceptPlanSettings({accepted:true,fingerprint:'forged'})).status,'transaction_committed');
            assert.equal((await session.readProgramPrescriptionFit({...sessionFit,workspaceRevision:w.revision+1})).reason,'PROGRAM_PRESCRIPTION_FIT_VIEW_STALE_OR_ACTIVE');
            assert.equal((await session.readProgramPairCompatibility({...sessionPair,workspaceRevision:w.revision+1})).reason,'PROGRAM_PAIR_COMPATIBILITY_VIEW_STALE_OR_ACTIVE');
            assert.deepEqual(branch,w);
            const invalid=structuredClone(request);invalid.batchEdits[2].restEdit.restSeconds=999;
            const screenRefused=await session.reviewPlanSettings({workspaceRevision:w.revision,kind:'edit_program_batch',batchEdits:invalid.batchEdits});
            assert.equal(screenRefused.reason,'PROGRAM_BATCH_STEP_UNRESOLVED');assert.equal(screenRefused.detail.index,2);
            assert.deepEqual(branch,w);
            const screenReview=await session.reviewPlanSettings({workspaceRevision:w.revision,kind:'edit_program_batch',batchEdits:request.batchEdits});
            assert.equal(screenReview.status,'operation_review',JSON.stringify(screenReview).slice(0,3000));
            assert.notEqual((await session.acceptPlanSettings({accepted:true,fingerprint:'forged'})).status,'transaction_committed');
            assert.deepEqual(branch,w);
            assert.equal((await session.acceptPlanSettings({accepted:true,fingerprint:screenReview.approvalFingerprint})).status,'transaction_committed');
            assert.equal(branch.revision,w.revision+1);assert.equal(branch.plans[0].revision,source.revision+1);
            assert.deepEqual(branch.plans[0],screenReview.proposal.plan);
            branch=JSON.parse(JSON.stringify(branch));const coldSession=open();await coldSession.read();
            const screenUndo=await coldSession.readPlanUndo({workspaceRevision:branch.revision});
            assert.equal(screenUndo.status,'plan_undo_available');
            assert.equal((await coldSession.undoPlanSettings({workspaceRevision:branch.revision,operationId:screenUndo.operationId,accepted:true})).status,'transaction_undone');
            assert.deepEqual(branch.plans,w.plans.map(p=>({...p,revision:p.revision+2})));
            assert.deepEqual(branch.finishedWorkouts,w.finishedWorkouts);assert.deepEqual(branch.coachingReceipts,w.coachingReceipts);
            branch=structuredClone(w);
            console.log('M3E_SCREEN_EDITOR_BATCH_PICKER_FIT',JSON.stringify({twoOrientations:true,exactFit:true,readOnly:true,invalidFinalZeroWrites:true,
                forgedRefused:true,oneCommit:true,coldUndo:true,staleRefused:true}));
            const refused=await controller.reviewPlan(invalid);
            assert.equal(refused.reason,'PROGRAM_BATCH_STEP_UNRESOLVED');assert.equal(refused.detail.index,2);
            assert.deepEqual(branch,w);
            const reviewed=await controller.reviewPlan(request);
            assert.equal(reviewed.status,'operation_review',JSON.stringify(reviewed).slice(0,6000));
            assert.equal(reviewed.proposal.transition.atomic,true);assert.equal(reviewed.proposal.diff.length,3);
            assert.deepEqual(reviewed.proposal.scopeWeekIds,[week.id,later.id].sort());
            assert.deepEqual(branch,w);
            const forged=structuredClone(reviewed);
            forged.proposal.plan.weeks[1].sessions[0].exercises.find(e=>e.slotId===slot).prescription.rir=0;
            forged.approvalFingerprint=await fingerprint(forged.proposal);
            assert.notEqual((await commitPlanReview(store,forged,{accepted:true,fingerprint:forged.approvalFingerprint},'forged-batch')).status,'transaction_committed');
            assert.deepEqual(branch,w);
            const accepted=await commitPlanReview(store,reviewed,{accepted:true,fingerprint:reviewed.approvalFingerprint},'atomic-batch');
            assert.equal(accepted.status,'transaction_committed',JSON.stringify(accepted).slice(0,3000));
            const committed=structuredClone(branch),edited=committed.plans[0];
            assert.equal(committed.revision,w.revision+1);assert.equal(edited.revision,source.revision+1);
            assert.equal(committed.operationJournal.length,(w.operationJournal??[]).length+1);
            assert.deepEqual(edited.weeks[0],source.weeks[0]);assert.deepEqual(edited.weeks[3],source.weeks[3]);
            assert.deepEqual(committed.finishedWorkouts,w.finishedWorkouts);assert.deepEqual(committed.coachingReceipts,w.coachingReceipts);
            const row=edited.weeks[1].sessions[0].exercises.find(e=>e.slotId===slot);
            assert.deepEqual(row.prescription.reps,[12,15]);assert.equal(row.prescription.rir,3);assert.equal(row.prescription.restSeconds,120);
            assert.deepEqual(edited.weeks[2].sessions[0].exercises,source.weeks[2].sessions[0].exercises.slice().reverse());
            assert.equal((await commitPlanReview(store,reviewed,{accepted:true,fingerprint:reviewed.approvalFingerprint},'atomic-batch')).status,'transaction_already_applied');
            const screen=open();await screen.read();await screen.select(source.id);
            for(const operation of ['optimize','refresh']){
                const reconstructed=await screen.reviewReconstruction({workspaceRevision:branch.revision,operation});
                assert.equal(reconstructed.status,'operation_unchanged',JSON.stringify(reconstructed).slice(0,3000));
            }
            branch=JSON.parse(JSON.stringify(committed));
            const undo=await readExactPlanUndo(branch,{workspaceRevision:branch.revision,planId:source.id});
            assert.equal(undo.status,'plan_undo_available');
            assert.equal((await undoPlanCommit(store,{expectedWorkspaceRevision:branch.revision,operationId:undo.operationId,
                undoId:'undo-atomic-batch',accepted:true})).status,'transaction_undone');
            assert.deepEqual(branch.plans,w.plans.map(p=>({...p,revision:p.revision+2})));
            assert.deepEqual(branch.finishedWorkouts,w.finishedWorkouts);assert.deepEqual(branch.coachingReceipts,w.coachingReceipts);
            const actual1=train(structuredClone(committed),source.id,'2026-12-08','atomic-batch-actual-1',{expectedPrior:w.coachingReceipts});
            const actual2=train(actual1.workspace,source.id,'2026-12-15','atomic-batch-actual-2',{expectedPrior:actual1.receipts});
            assert.equal(actual2.workspace.plans[0].weeks[2].status,'completed');
            assert.equal([...actual1.receipts,...actual2.receipts].reduce((n,r)=>n+r.sets.length,0),12);
            console.log('M3E_ATOMIC_PROGRAM_BATCH',JSON.stringify({edits:3,weeks:2,commits:1,actualWorkouts:2,actualSets:12,
                exactReadOnlyPreflight:true,invalidLastStepNoWrite:true,forgedReviewRefused:true,coldUndoAll:true,idempotent:true,optimizeRefresh:true,historyPreserved:true}));
        }
        for(const operation of ['edit_program_rest','reorder_exercises']){
            branch=structuredClone(w);
            const oldRows=week.sessions[0].exercises,position=oldRows.findIndex(e=>e.slotId===slot);
            const key=operation==='edit_program_rest'?'restEdit':'exerciseOrder';
            const choice={weekId:week.id,dayId,slotId:slot,...(operation==='edit_program_rest'?{restSeconds:120}:{direction:position===0?1:-1})};
            const q={operation,sourcePlanId:source.id,expectedWorkspaceRevision:w.revision,expectedPlanRevision:source.revision,
                targetPolicyVersion:source.policyVersion,catalog:input.catalog,[key]:choice};
            const locked={...q,[key]:{...choice,weekId:source.weeks[0].id}};
            assert.notEqual((await reviewPlanOperation(w,locked)).status,'operation_review');
            if(operation==='edit_program_rest'){
                const excessive={...q,restEdit:{...choice,restSeconds:181}};
                assert.notEqual((await reviewPlanOperation(w,excessive)).status,'operation_review');
            }
            const reviewed=await reviewPlanOperation(w,q);
            assert.equal(reviewed.status,'operation_review',JSON.stringify(reviewed).slice(0,3000));
            const screen=open();await screen.read();await screen.select(source.id);
            const mounted=await screen.reviewPlanSettings({workspaceRevision:branch.revision,kind:operation,[key]:choice});
            assert.equal(mounted.status,'operation_review',JSON.stringify(mounted).slice(0,3000));
            assert.deepEqual(mounted.proposal,reviewed.proposal);
            assert.deepEqual(branch,before);
            const changed=reviewed.proposal.plan;
            assert.deepEqual(changed.weeks[0],source.weeks[0]);
            assert.deepEqual(changed.weeks.slice(2),source.weeks.slice(2));
            assert.deepEqual(changed.customCatalogSnapshots,snaps);
            assert.deepEqual(changed.weeks[1].audit.ledgers,week.audit.ledgers);
            assert.equal(changed.weeks[1].audit.workingSets,6);
            const newRows=changed.weeks[1].sessions[0].exercises;
            if(operation==='edit_program_rest'){
                assert.equal(newRows.find(e=>e.slotId===slot).prescription.restSeconds,120);
                assert.ok(changed.weeks[1].audit.days[0].seconds>week.audit.days[0].seconds);
                assert.deepEqual(newRows.filter(e=>e.slotId!==slot),oldRows.filter(e=>e.slotId!==slot));
            }else{
                assert.deepEqual(newRows.map(e=>e.slotId),oldRows.map(e=>e.slotId).reverse());
                assert.deepEqual(newRows.slice().reverse(),oldRows);
            }
            assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:mounted.approvalFingerprint})).status,'transaction_committed');
            assert.deepEqual(branch.plans[0],changed);
            const restored=await restoreSavedConstruction(changed,EXERCISES);
            assert.equal(restored.status,'saved_construction_ready');
            for(const op of ['optimize','refresh']){
                const rebuilt=await reviewPlanOperation(branch,{operation:op,sourcePlanId:source.id,expectedWorkspaceRevision:branch.revision,
                    expectedPlanRevision:changed.revision,targetPolicyVersion:source.policyVersion,
                    scopeWeekIds:changed.weeks.slice(1).map(v=>v.id),construction:restored.construction,recordConstructionRecipe:true});
                assert.equal(rebuilt.status,'operation_unchanged',JSON.stringify(rebuilt).slice(0,3000));
            }
            if(operation==='edit_program_rest')await verifyEditedCopies('reviewed_rest');
            const trained=train(structuredClone(branch),source.id,'2026-12-08','mixed-layout-'+operation,{expectedPrior:w.coachingReceipts});
            assert.deepEqual(trained.workspace.finishedWorkouts.slice(0,1),w.finishedWorkouts);
            assert.equal(trained.receipts.reduce((n,r)=>n+r.sets.length,0),6);
            assert.deepEqual(trained.workspace.plans[0].weeks[0],source.weeks[0]);
            branch=JSON.parse(JSON.stringify(branch));
            const cold=open();await cold.read();
            const undo=await cold.readPlanUndo({workspaceRevision:branch.revision});
            assert.equal(undo.status,'plan_undo_available');
            assert.equal((await cold.undoPlanSettings({workspaceRevision:branch.revision,operationId:undo.operationId,accepted:true})).status,'transaction_undone');
            assert.equal(branch.plans[0].revision,source.revision+2);
            assert.deepEqual({...branch.plans[0],revision:source.revision},source);
            assert.deepEqual(branch.finishedWorkouts,w.finishedWorkouts);assert.deepEqual(branch.coachingReceipts,w.coachingReceipts);
            console.log('M3E_INDEPENDENT_FINITE_LAYOUT_EDIT',JSON.stringify({operation,actualSubsequentWorkouts:1,actualSets:6,
                beforeSeconds:week.audit.days[0].seconds,afterSeconds:changed.weeks[1].audit.days[0].seconds,
                preservedDose:true,exactSnapshots:true,completedRefused:true,optimizeRefresh:true,coldUndo:true}));
        }
        // Independent prescriptions retain exact authored fatigue and
        // physical identity. Review effort/range and method separately.
        for(const variant of ['range_effort','method_only']){
            branch=structuredClone(w);
            const row=week.sessions[0].exercises.find(e=>e.slotId===slot),p=row.prescription;
            const choice={weekId:week.id,dayId,slotId:slot,sets:row.sets,
                reps:variant==='range_effort'?[12,15]:p.reps,
                rir:variant==='range_effort'?(p.rir===3?2:3):p.rir,
                ...(variant==='method_only'?{method:p.progressionMethod==='double'?'dynamic':'double'}:{})};
            const request={operation:'edit_program_prescription',sourcePlanId:source.id,expectedWorkspaceRevision:w.revision,
                expectedPlanRevision:source.revision,targetPolicyVersion:source.policyVersion,catalog:input.catalog,prescriptionEdit:choice};
            for(const invalid of [{weekId:source.weeks[0].id},{sets:1},{reps:[4,6]},{rir:6},{method:'linear'}]){
                const rejected=await reviewPlanOperation(w,{...request,prescriptionEdit:{...choice,...invalid}});
                assert.notEqual(rejected.status,'operation_review',JSON.stringify({variant,invalid}));
            }
            const reviewed=await reviewPlanOperation(w,request);
            assert.equal(reviewed.status,'operation_review',JSON.stringify(reviewed).slice(0,3000));
            const screen=open();await screen.read();await screen.select(source.id);
            const mounted=await screen.reviewPlanSettings({workspaceRevision:branch.revision,kind:'edit_program_prescription',prescriptionEdit:choice});
            assert.equal(mounted.status,'operation_review',JSON.stringify(mounted).slice(0,3000));
            assert.deepEqual(mounted.proposal,reviewed.proposal);
            assert.deepEqual(branch,before);
            const changed=reviewed.proposal.plan,updated=changed.weeks[1].sessions[0].exercises.find(e=>e.slotId===slot);
            assert.deepEqual(updated.prescription.reps,choice.reps);assert.equal(updated.prescription.rir,choice.rir);
            assert.equal(updated.prescription.progressionMethod,choice.method??p.progressionMethod);
            assert.equal(updated.sets,row.sets);assert.equal(updated.userOwned,true);
            assert.ok(changed.weeks[1].protectedSlotIds.includes(slot));
            assert.deepEqual(changed.weeks[1].audit.ledgers,week.audit.ledgers);
            assert.equal(changed.weeks[1].audit.workingSets,6);
            assert.deepEqual(changed.weeks[0],source.weeks[0]);assert.deepEqual(changed.weeks.slice(2),source.weeks.slice(2));
            assert.deepEqual(changed.customCatalogSnapshots,snaps);
            assert.deepEqual(changed.weeks[1].sessions[0].exercises.filter(e=>e.slotId!==slot),week.sessions[0].exercises.filter(e=>e.slotId!==slot));
            assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:mounted.approvalFingerprint})).status,'transaction_committed');
            const savedEdit=await restoreSavedConstruction(branch.plans[0],EXERCISES);
            assert.equal(savedEdit.status,'saved_construction_ready');
            for(const operation of ['optimize','refresh']){
                const rebuilt=await screen.reviewReconstruction({workspaceRevision:branch.revision,operation});
                assert.equal(rebuilt.status,'operation_unchanged',JSON.stringify(rebuilt).slice(0,3000));
            }
            await verifyEditedCopies(variant);
            const trained=train(structuredClone(branch),source.id,'2026-12-08','mixed-prescription-'+variant,{expectedPrior:w.coachingReceipts});
            assert.deepEqual(trained.workspace.finishedWorkouts.slice(0,1),w.finishedWorkouts);
            assert.deepEqual(trained.workspace.coachingReceipts.slice(0,w.coachingReceipts.length),w.coachingReceipts);
            assert.equal(trained.receipts.reduce((n,r)=>n+r.sets.length,0),6);
            const issued=trained.workspace.finishedWorkouts.at(-1).issuance.exercises.find(e=>e.identity.slotId===slot);
            assert.deepEqual(issued.customCatalog,snaps[1]);
            branch=JSON.parse(JSON.stringify(branch));const cold=open();await cold.read();
            const undo=await cold.readPlanUndo({workspaceRevision:branch.revision});assert.equal(undo.status,'plan_undo_available');
            assert.equal((await cold.undoPlanSettings({workspaceRevision:branch.revision,operationId:undo.operationId,accepted:true})).status,'transaction_undone');
            assert.equal(branch.plans[0].revision,source.revision+2);
            assert.deepEqual({...branch.plans[0],revision:source.revision},source);
            assert.deepEqual(branch.finishedWorkouts,w.finishedWorkouts);assert.deepEqual(branch.coachingReceipts,w.coachingReceipts);
            console.log('M3E_INDEPENDENT_FINITE_PRESCRIPTION',JSON.stringify({variant,actualSubsequentWorkouts:1,actualSets:6,
                before:{reps:p.reps,rir:p.rir,method:p.progressionMethod},after:{reps:choice.reps,rir:choice.rir,method:updated.prescription.progressionMethod},
                protected:true,exactDose:true,historyPreserved:true,optimizeRefresh:true,coldUndo:true,invalidRefused:true}));
        }
        // A mixed mapped/independent pair has identical dose and normal
        // sequential rest. Exercise A must finish before B is entered.
        branch=structuredClone(w);
        const groupId='mixed-reviewed-sequence',oldRows=week.sessions[0].exercises;
        const optionIds=oldRows.map(e=>e.slotId).reverse();
        const screen=open();await screen.read();await screen.select(source.id);
        const pairEdit={action:'upsert',kind:'ordered_sequence',weekId:week.id,dayId,groupId,optionIds};
        const domain={operation:'edit_exercise_pair',sourcePlanId:source.id,expectedWorkspaceRevision:w.revision,
            expectedPlanRevision:source.revision,targetPolicyVersion:source.policyVersion,catalog:input.catalog,
            pairEdit:{action:'upsert',kind:'ordered_sequence',weekIds:[week.id],dayId,groupId,optionIds}};
        const completed={...domain,pairEdit:{...domain.pairEdit,weekIds:[source.weeks[0].id]}};
        assert.notEqual((await reviewPlanOperation(w,completed)).status,'operation_review');
        const disabled={...domain,pairEdit:{...domain.pairEdit,kind:'superset',transitionSeconds:15}};
        assert.notEqual((await reviewPlanOperation(w,disabled)).status,'operation_review');
        const reviewed=await screen.reviewPlanSettings({workspaceRevision:branch.revision,kind:'edit_exercise_pair',pairEdit});
        assert.equal(reviewed.status,'operation_review',JSON.stringify(reviewed).slice(0,3000));
        assert.deepEqual(reviewed.proposal,(await reviewPlanOperation(w,domain)).proposal);
        assert.deepEqual(branch,before);
        const paired=reviewed.proposal.plan,group=paired.weeks[1].sessions[0].executionGroups[0];
        assert.deepEqual(group.optionIds,optionIds);assert.equal(group.kind,'ordered_sequence');assert.equal(group.schedule,null);
        assert.deepEqual(paired.weeks[1].sessions[0].exercises,oldRows.slice().reverse());
        assert.deepEqual(paired.weeks[1].audit,week.audit);
        assert.deepEqual(paired.weeks[0],source.weeks[0]);assert.deepEqual(paired.weeks.slice(2),source.weeks.slice(2));
        assert.deepEqual(paired.customCatalogSnapshots,snaps);
        assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:reviewed.approvalFingerprint})).status,'transaction_committed');
        const savedPair=await restoreSavedConstruction(branch.plans[0],EXERCISES);
        assert.equal(savedPair.status,'saved_construction_ready');
        for(const operation of ['optimize','refresh']){
            const reconstruction=await screen.reviewReconstruction({workspaceRevision:branch.revision,operation});
            assert.equal(reconstruction.status,'operation_unchanged',JSON.stringify(reconstruction).slice(0,3000));
        }
        const pairBoundary=structuredClone(branch);
        const remove=await screen.reviewPlanSettings({workspaceRevision:branch.revision,kind:'edit_exercise_pair',
            pairEdit:{action:'remove',weekId:week.id,dayId,groupId}});
        assert.equal(remove.status,'operation_review',JSON.stringify(remove).slice(0,3000));
        assert.equal(remove.proposal.plan.weeks[1].sessions[0].executionGroups,undefined);
        assert.deepEqual(remove.proposal.plan.weeks[1].audit,week.audit);
        assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:remove.approvalFingerprint})).status,'transaction_committed');
        const unpaired=branch.plans[0],unpairedBoundary=structuredClone(branch);
        branch=JSON.parse(JSON.stringify(branch));const cold=open();await cold.read();
        const undo=await cold.readPlanUndo({workspaceRevision:branch.revision});assert.equal(undo.status,'plan_undo_available');
        assert.equal((await cold.undoPlanSettings({workspaceRevision:branch.revision,operationId:undo.operationId,accepted:true})).status,'transaction_undone');
        assert.equal(branch.plans[0].revision,unpaired.revision+1);
        assert.deepEqual({...branch.plans[0],revision:paired.revision},paired);
        // Train both the actual paired and unpaired alternatives using
        // the exact same historical source. No fake completion receipts.
        for(const [label,base] of [['paired',pairBoundary],['unpaired',unpairedBoundary]]){
            const trained=train(structuredClone(base),source.id,'2026-12-08','mixed-sequence-'+label,{expectedPrior:w.coachingReceipts});
            const actual=trained.workspace.finishedWorkouts.at(-1);
            assert.deepEqual(actual.issuance.executionGroups??[],label==='paired'?[group]:[]);
            assert.deepEqual(actual.rows.filter(row=>row.kind==='working').map(row=>row.identity.slotId),
                optionIds.flatMap(id=>Array(3).fill(id)));
            assert.equal(trained.receipts.reduce((n,r)=>n+r.sets.length,0),6);
            assert.deepEqual(trained.workspace.finishedWorkouts.slice(0,1),w.finishedWorkouts);
            assert.deepEqual(trained.workspace.coachingReceipts.slice(0,w.coachingReceipts.length),w.coachingReceipts);
        }
        assert.deepEqual(w,before);
        console.log('M3E_INDEPENDENT_FINITE_SEQUENCE',JSON.stringify({actualSubsequentWorkouts:2,actualSets:12,
            orderedSequence:true,normalRest:true,exactDose:true,remove:true,coldUndo:true,optimizeRefresh:true,
            completedRefused:true,disabledSupersetRefused:true,historyPreserved:true}));
        // Compose approved range/RIR and rest on the same independent
        // row, plus a separately reviewed sequence in a later week.
        // Each review is committed independently; no synthetic edits.
        branch=structuredClone(w);
        const composedScreen=open();await composedScreen.read();await composedScreen.select(source.id);
        const changes=[
            {kind:'edit_program_prescription',prescriptionEdit:{weekId:week.id,dayId,slotId:slot,sets:3,reps:[12,15],rir:3}},
            {kind:'edit_program_rest',restEdit:{weekId:week.id,dayId,slotId:slot,restSeconds:120}},
            {kind:'edit_exercise_pair',pairEdit:{action:'upsert',kind:'ordered_sequence',weekId:source.weeks[2].id,dayId,
                groupId:'composed-independent-sequence',optionIds}}
        ];
        for(const change of changes){
            const reviewed=await composedScreen.reviewPlanSettings({workspaceRevision:branch.revision,...change});
            assert.equal(reviewed.status,'operation_review',JSON.stringify({change,reviewed}).slice(0,4000));
            assert.equal((await composedScreen.acceptPlanSettings({accepted:true,fingerprint:reviewed.approvalFingerprint})).status,'transaction_committed');
        }
        const composed=branch.plans[0],editedRow=composed.weeks[1].sessions[0].exercises.find(e=>e.slotId===slot);
        assert.deepEqual(editedRow.prescription.reps,[12,15]);assert.equal(editedRow.prescription.rir,3);
        assert.equal(editedRow.prescription.restSeconds,120);assert.equal(editedRow.sets,3);
        assert.deepEqual(composed.weeks[2].sessions[0].executionGroups[0].optionIds,optionIds);
        assert.deepEqual(composed.customCatalogSnapshots,snaps);
        assert.deepEqual(composed.weeks[0],source.weeks[0]);assert.deepEqual(composed.weeks[3],source.weeks[3]);
        assert.deepEqual(composed.weeks.map(v=>v.audit.ledgers),source.weeks.map(v=>v.audit.ledgers));
        for(const operation of ['optimize','refresh']){
            const rebuilt=await composedScreen.reviewReconstruction({workspaceRevision:branch.revision,operation});
            assert.equal(rebuilt.status,'operation_unchanged',JSON.stringify(rebuilt).slice(0,3000));
        }
        await verifyEditedCopies('composed_range_rest_sequence',{threeWeeks:true});
        const actual1=train(structuredClone(branch),source.id,'2026-12-08','composed-source-1',{expectedPrior:w.coachingReceipts});
        const actual2=train(actual1.workspace,source.id,'2026-12-15','composed-source-2',{expectedPrior:actual1.receipts});
        assert.deepEqual(actual2.workspace.finishedWorkouts.at(-1).issuance.executionGroups,composed.weeks[2].sessions[0].executionGroups);
        assert.deepEqual(actual2.workspace.finishedWorkouts.slice(0,1),w.finishedWorkouts);
        console.log('M3E_INDEPENDENT_COMPOSED_EDITS',JSON.stringify({actualSourceWorkouts:2,actualSourceSets:12,
            actualCopiedWorkouts:6,actualCopiedSets:36,rangeEffortRestSameRow:true,laterSequence:true,
            exactLedger:true,optimizeRefresh:true,sourceHistoryPreserved:true,coldUndo:true}));

    }
    for(const operation of ['restart','duplicate']){
        const q={operation,sourcePlanId:source.id,expectedWorkspaceRevision:w.revision,expectedPlanRevision:source.revision,
            targetPolicyVersion:source.policyVersion,newPlanId:'mixed-'+operation,calendar:{mode:'flexible'},
            construction:saved.construction,recordConstructionRecipe:true};
        const altered=structuredClone(q);altered.construction.input.phases[0].visits[0].requiredSets=2;
        assert.notEqual((await reviewPlanOperation(w,altered)).status,'operation_review');
        const retired=await applyProfileEvent(w,{expectedWorkspaceRevision:w.revision,event:{id:'mixed-retire',type:'custom_exercise',
            at:at+200000,previousEventId:'mixed-def-0',value:{...mapped,archived:true}}});
        assert.equal(retired.status,'profile_event_ready',JSON.stringify(retired).slice(0,2000));
        assert.notEqual((await reviewPlanOperation(retired.workspace,{...q,expectedWorkspaceRevision:retired.workspace.revision})).status,'operation_review');
        const review=await reviewPlanOperation(w,q);
        assert.equal(review.status,'operation_review',JSON.stringify(review).slice(0,3000));
        const copy=review.proposal.plan;
        assert.deepEqual(copy.customCatalogSnapshots,snaps);
        assert.deepEqual(copy.weeks.map(x=>x.sessions),source.weeks.map(x=>x.sessions));
        assert.deepEqual(copy.weeks.map(x=>x.audit),source.weeks.map(x=>x.audit));
        let b=await apply(w,review);
        assert.deepEqual(b.plans[0],source);assert.deepEqual(b.finishedWorkouts,before.finishedWorkouts);
        let previous=null;const progression=[];
        for(const [i,day] of ['2026-12-08','2026-12-15','2026-12-22','2026-12-29'].entries()){
            const result=train(b,copy.id,day,'mixed-copy-'+operation+'-actual-'+i,{first:i===0,expectedPrior:previous});
            b=result.workspace;previous=result.receipts;progression.push(result.loads);
            if(i===0){
                const p=b.plans.find(x=>x.id===copy.id);
                const saved=await restoreSavedConstruction(p,EXERCISES);
                assert.equal(saved.status,'saved_construction_ready');
                for(const op of ['optimize','refresh']){
                    const reviewed=await reviewPlanOperation(b,{operation:op,sourcePlanId:p.id,expectedWorkspaceRevision:b.revision,
                        expectedPlanRevision:p.revision,targetPolicyVersion:p.policyVersion,
                        scopeWeekIds:p.weeks.filter(w=>w.status==='planned').map(w=>w.id),construction:saved.construction,recordConstructionRecipe:true});
                    assert.equal(reviewed.status,'operation_unchanged',JSON.stringify(reviewed).slice(0,3000));
                }
            }
        }
        assert.ok(b.plans.find(x=>x.id===copy.id).weeks.every(w=>w.status==='completed'));
        if(mixed)assert.deepEqual(progression.map(x=>x[visits.find(v=>v.exerciseId===independentId).id]),[25,30,30,35]);
        console.log('M3E_MAPPED_MIXED_MULTIWEEK_PROGRESSION',JSON.stringify({mixed,operation,actualCopiedWorkouts:4,progression,
            exactSubsequentReferences:true,optimizeRefreshNoop:true,coldReplay:true}));
        assert.deepEqual(b.plans[0],source);assert.deepEqual(b.finishedWorkouts.slice(0,1),before.finishedWorkouts);
        assert.deepEqual(b.coachingReceipts.slice(0,before.coachingReceipts.length),before.coachingReceipts);
    }
    assert.deepEqual(w,before);
    console.log('M3E_FINITE_PERSONAL_MIXED_COPY',JSON.stringify({mixed,schemas:snaps.map(s=>s.schemaVersion),
        sourceWorkouts:1,copiedWorkouts:8,setsPerWorkout:3*snaps.length,exactRecipe:true,actualIssuance:true,
        archivedDefinitionRefused:true,alteredRecipeRefused:true,sourcePreserved:true,coldReplay:true}));
});


test('automatic high-volume Custom personal selection copies preserve exact productive programming and execute actual workouts',async()=>{
    const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
    const {normalizeBuilderChoices}=await import('./browser-builder-choices.mjs');
    const {calendarToday}=await import('./training-calendar.mjs');
    const {startScheduledWorkout,applyScheduledWorkoutEvent}=await import('./scheduled-workout.mjs');
    const equipment=['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','bands'];
    const choices={name:'Automatic personal copy fixture',operation:'create_program',split:'custom',count:5,
        customDayIntents:['upper','lower','push','pull','legs'],minutes:120,experience:'advanced',volumeApproach:'high_volume',
        barbellCap:2,automaticPairing:'none',strengthStyle:'top_backoff',allowBodyweight:false,allowTricepsOnLower:true,
        allowSupersets:false,includeWarmups:false,equipment,musclePriorities:{chest:'high',triceps:'specialization',biceps:'high',
            traps:'high',forearms:'high',front_delts:'maintenance'},anchors:[],excludedExerciseIds:['conventional_deadlift','barbell_ohp'],
        phases:[{phase:'hypertrophy_accumulation',weeks:4}],scheduleMode:'flexible'};
    let w={revision:0,plans:[]};
    const build=async(q,workspace,id,personal)=>{
        const n=normalizeBuilderChoices(q);assert.equal(n.status,'builder_ready',JSON.stringify(n));
        return reviewPlanOperation(workspace,{operation:'create_program',expectedWorkspaceRevision:workspace.revision,
            targetPolicyVersion:'rewrite-v1',newPlanId:id,preferences:n.preferences,calendar:n.calendar,recordConstructionRecipe:true,
            construction:{kind:'automatic',preferences:n.preferences,input:{...n.input,catalog:personal?[...EXERCISES,personal.entry]:EXERCISES,
                ...(personal?{personalExerciseChoices:[{exerciseId:personal.entry.id,baseExerciseId:personal.definition.baseExerciseId}]}:{})}}});
    };
    const baseline=await build(choices,w,'automatic-baseline');
    assert.equal(baseline.status,'operation_review',JSON.stringify(baseline).slice(0,3000));
    const weeks=baseline.proposal.plan.weeks;
    // Ordinary automatic generation, independently of the personal
    // exercise fixture below. Select exact reviewed same-dose RIR edits
    // in two weeks rather than rely on a hard-coded solver roster.
    {
        const {manualProgramPrescriptionBounds}=await import('./prescription-policy.mjs');
        const {commitPlanReview,undoPlanCommit}=await import('./plan-transactions.mjs');
        const origin=(await applyPlanOperation(w,baseline,{accepted:true,fingerprint:baseline.approvalFingerprint})).workspace;
        const plan=origin.plans[0],saved=await restoreSavedConstruction(plan,EXERCISES);
        assert.equal(saved.status,'saved_construction_ready');assert.equal(saved.construction.kind,'automatic');
        const base={sourcePlanId:plan.id,expectedWorkspaceRevision:origin.revision,expectedPlanRevision:plan.revision,
            targetPolicyVersion:plan.policyVersion,catalog:saved.construction.input.catalog};
        const batchEdits=[];
        for(const week of [plan.weeks[1],plan.weeks[0]]){
            let selected=null;
            const refusals=[];
            for(const day of week.sessions){
                for(const row of day.exercises){
                    if(row.prescription.role!=='hypertrophy_isolation')continue;
                    const bounds=manualProgramPrescriptionBounds(week,day,row,EXERCISES);
                    if(!bounds){
                        refusals.push({slotId:row.slotId,reason:'NO_MANUAL_BOUNDS',prescription:row.prescription,
                            protected:row.protected??false,userOwned:row.userOwned??false});
                        continue;
                    }
                    // Test actual unchanged-dose and unchanged-range edits,
                    // trying the nearest legal RIR first, not a fixed target
                    // which might be impossible for the current phase.
                    const candidates=Array.from({length:bounds.rir[1]-bounds.rir[0]+1},(_,i)=>bounds.rir[0]+i)
                        .filter(rir=>rir!==row.prescription.rir)
                        .sort((a,b)=>Math.abs(a-row.prescription.rir)-Math.abs(b-row.prescription.rir)||b-a);
                    for(const rir of candidates){
                        const edit={operation:'edit_program_prescription',prescriptionEdit:{weekId:week.id,dayId:day.dayId,slotId:row.slotId,
                            sets:row.sets,reps:row.prescription.reps,rir}};
                        const checked=await reviewPlanOperation(origin,{...base,...edit});
                        if(checked.status==='operation_review'){selected=edit;break;}
                        refusals.push({slotId:row.slotId,rir,reason:checked.reason,detail:checked.detail??null,bounds,
                            sets:row.sets,reps:row.prescription.reps,referenceRir:row.prescription.rir});
                    }
                    if(selected)break;
                }
                if(selected)break;
            }
            if(!selected)console.log('M3E_ORDINARY_AUTOMATIC_BATCH_REFUSALS',JSON.stringify({week:week.id,refusals}));
            assert.ok(selected,'ordinary automatic week must support a reviewed same-dose edit: '+JSON.stringify(refusals.slice(0,4)));
            batchEdits.push(selected);
        }
        let state=structuredClone(origin),writes=0;
        const db={read:async()=>structuredClone(state),compareAndSwap:async(expected,next)=>{
            if(expected.revision!==state.revision||expected.fingerprint!==await fingerprint(state))return false;
            state=structuredClone(next);writes++;return true;
        }};
        const request={operation:'edit_program_batch',...base,batchEdits};
        const invalid=structuredClone(request);invalid.batchEdits[1].prescriptionEdit.sets=999;
        const rejected=await reviewPlanOperation(state,invalid);
        assert.equal(rejected.reason,'PROGRAM_BATCH_STEP_UNRESOLVED');assert.equal(rejected.detail.index,1);
        assert.equal(writes,0);assert.deepEqual(state,origin);
        const review=await reviewPlanOperation(state,request);
        assert.equal(review.status,'operation_review',JSON.stringify({reason:review.reason,detail:review.detail}).slice(0,4000));
        assert.equal(review.proposal.diff.length,2);assert.equal(writes,0);
        const result=await commitPlanReview(db,review,{accepted:true,fingerprint:review.approvalFingerprint},'ordinary-auto-batch');
        assert.equal(result.status,'transaction_committed',JSON.stringify(result).slice(0,3000));assert.equal(writes,1);
        assert.equal(state.revision,origin.revision+1);assert.equal(state.plans[0].revision,plan.revision+1);
        for(const {prescriptionEdit:q} of batchEdits){
            const row=state.plans[0].weeks.find(x=>x.id===q.weekId).sessions.find(x=>x.dayId===q.dayId).exercises.find(x=>x.slotId===q.slotId);
            assert.equal(row.prescription.rir,q.rir);assert.equal(row.sets,q.sets);
        }
        assert.deepEqual(state.plans[0].weeks.slice(2),plan.weeks.slice(2));
        assert.deepEqual(state.plans[0].weeks.map(x=>x.audit.workingSets),plan.weeks.map(x=>x.audit.workingSets));
        const committed=structuredClone(state),restored=await restoreSavedConstruction(committed.plans[0],EXERCISES);
        assert.equal(restored.status,'saved_construction_ready');
        for(const operation of ['optimize','refresh']){
            const checked=await reviewPlanOperation(committed,{operation,sourcePlanId:plan.id,expectedWorkspaceRevision:committed.revision,
                expectedPlanRevision:committed.plans[0].revision,targetPolicyVersion:plan.policyVersion,
                construction:restored.construction,recordConstructionRecipe:true,scopeWeekIds:plan.weeks.map(x=>x.id)});
            assert.ok(['operation_review','operation_unchanged'].includes(checked.status),JSON.stringify({operation,reason:checked.reason,detail:checked.detail}).slice(0,4000));
            assert.equal(checked.status,'operation_unchanged',JSON.stringify({operation,reason:checked.reason,detail:checked.detail}).slice(0,4000));
            assert.equal(checked.evidence?.kind,'exact_automatic_effort_replay');
            assert.equal(checked.evidence.edited.length,2);
            assert.equal(checked.evidence.exactConstraints,true);
            assert.equal(checked.evidence.exactAudit,true);
        }
        // The approved batch cannot be replaced with a rehashed envelope
        // containing a different effort or a changed source prescription.
        const forged=structuredClone(review);
        const forgedEdit=batchEdits[0].prescriptionEdit;
        forged.proposal.plan.weeks.find(x=>x.id===forgedEdit.weekId).sessions.find(x=>x.dayId===forgedEdit.dayId)
            .exercises.find(x=>x.slotId===forgedEdit.slotId).prescription.rir=0;
        forged.approvalFingerprint=await fingerprint(forged.proposal);
        assert.notEqual((await applyPlanOperation(origin,forged,{accepted:true,fingerprint:forged.approvalFingerprint})).status,'operation_applied_for_persistence');
        // Independently verify reset from this exact automatic recipe
        // through the screen session, using a detached persisted branch.
        let resetState=structuredClone(committed),resetWrites=0,resetSerial=0;
        const resetStore={read:async()=>structuredClone(resetState),compareAndSwap:async(expected,next)=>{
            if(expected.revision!==resetState.revision||expected.fingerprint!==await fingerprint(resetState))return false;
            resetState=structuredClone(next);resetWrites++;return true;
        }};
        const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
        const {createBrowserTrainingController}=await import('./browser-training-controller.mjs');
        const openReset=()=>createTrainingScreenSession(createBrowserTrainingController(resetStore),{today:()=> '2026-12-08',
            clock:()=>({wallMs:Date.parse('2026-12-08T15:00Z'),elapsedMs:0,timebaseId:'automatic-reset-screen'}),
            newId:()=> 'automatic-reset-screen-'+(++resetSerial)});
        const resetSession=openReset();
        const resetView=await resetSession.read();assert.equal(resetView.status,'training_screen_ready',JSON.stringify(resetView).slice(0,1500));
        const {weekId,dayId,slotId}=batchEdits[0].prescriptionEdit;
        const reset=await resetSession.reviewPlanSettings({workspaceRevision:resetState.revision,kind:'reset_program_prescription',
            prescriptionReset:{weekId,dayId,slotId}});
        assert.equal(reset.status,'operation_review',JSON.stringify({reason:reset.reason,detail:reset.detail}).slice(0,3000));
        assert.equal(resetWrites,0);
        assert.equal((await resetSession.acceptPlanSettings({accepted:true,fingerprint:reset.approvalFingerprint})).status,'transaction_committed');
        assert.equal(resetWrites,1);
        const findRow=p=>p.weeks.find(x=>x.id===weekId).sessions.find(x=>x.dayId===dayId).exercises.find(x=>x.slotId===slotId);
        assert.deepEqual(findRow(resetState.plans[0]),findRow(plan));
        const other=batchEdits[1].prescriptionEdit;
        assert.equal(resetState.plans[0].weeks.find(x=>x.id===other.weekId).sessions.find(x=>x.dayId===other.dayId)
            .exercises.find(x=>x.slotId===other.slotId).prescription.rir,other.rir);
        resetState=JSON.parse(JSON.stringify(resetState));const coldReset=openReset();await coldReset.read();
        const undoReset=await coldReset.readPlanUndo({workspaceRevision:resetState.revision});
        assert.equal(undoReset.status,'plan_undo_available');
        assert.equal((await coldReset.undoPlanSettings({workspaceRevision:resetState.revision,operationId:undoReset.operationId,accepted:true})).status,'transaction_undone');
        assert.equal(resetWrites,2);assert.deepEqual(resetState.plans,committed.plans.map(p=>({...p,revision:p.revision+2})));
        console.log('M3E_SCREEN_AUTOMATIC_RESET',JSON.stringify({canonicalRow:true,otherEditRetained:true,oneCommit:true,coldUndo:true}));
        state=JSON.parse(JSON.stringify(state));
        assert.equal((await undoPlanCommit(db,{operationId:'ordinary-auto-batch',undoId:'undo-ordinary-auto-batch',
            expectedWorkspaceRevision:state.revision,accepted:true})).status,'transaction_undone');
        assert.equal(writes,2);assert.deepEqual(state.plans,[{...plan,revision:plan.revision+2}]);
        console.log('M3E_ORDINARY_AUTOMATIC_BATCH',JSON.stringify({weeks:2,edits:2,commitWrites:1,undoWrites:1,
            noWriteOnFailure:true,exactRir:true,weeklyDosePreserved:true,optimizeRefresh:true,coldUndo:true}));
    }
    const candidates=weeks[0].sessions.flatMap(s=>s.exercises).filter(e=>{
        const ex=EXERCISES.find(x=>x.id===e.exerciseId);
        return ex?.flags?.compound===false&&ex.flags.barbell===false&&ex.flags.bodyweight===false&&
            e.prescription.role==='hypertrophy_isolation'&&e.sets>=2&&
            weeks.every(v=>v.sessions.some(s=>s.exercises.some(r=>r.exerciseId===e.exerciseId&&r.sets>=2)));
    });
    assert.ok(candidates.length);
    const selected=candidates.find(e=>e.exerciseId==='cable_triceps')??candidates[0];
    const id='custom:automatic-copy',at=Date.parse('2026-12-01T15:00Z');
    const definition={exerciseId:id,name:'Personal automatic isolation',baseExerciseId:selected.exerciseId,notes:'Reviewed synthetic setup',archived:false};
    const defined=await applyProfileEvent(w,{expectedWorkspaceRevision:w.revision,event:{id:'automatic-definition',type:'custom_exercise',
        at:at-1000,previousEventId:null,value:definition}});
    assert.equal(defined.status,'profile_event_ready',JSON.stringify(defined).slice(0,2000));w=defined.workspace;
    const personal=liveCustomExerciseSnapshots(w).find(s=>s.entry.id===id);assert.ok(personal);
    const inventory={kind:'grid',unit:'lb',minimum:5,maximum:300,increment:5};
    const gym={id:'g',label:'Synthetic full gym',active:true,equipment,stocks:[{id:'stock',label:'Stock',inventory}],
        movements:[...EXERCISES.map(e=>e.id),id].map(exerciseId=>({exerciseId,defaultId:exerciseId,
            variants:[{id:exerciseId,label:'Stock',active:true,stockId:'stock',attachments:['none'],defaultAttachmentId:'none'}]}))};
    const g={operationId:'automatic-gym',expectedWorkspaceRevision:w.revision,expectedRegistryRevision:0,defaultGymId:'g',gyms:[gym]};
    const gr=await reviewGymRegistryUpdate(w,g);assert.equal(gr.status,'gym_registry_review',JSON.stringify(gr).slice(0,2000));
    w=(await applyGymRegistryUpdate(w,{request:g,review:gr,approval:{accepted:true,fingerprint:gr.approvalFingerprint}})).workspace;
    const made=await build({...choices,personalExerciseIds:[id]},w,'automatic-personal-source',personal);
    assert.equal(made.status,'operation_review',JSON.stringify(made).slice(0,5000));
    const created=await applyPlanOperation(w,made,{accepted:true,fingerprint:made.approvalFingerprint});
    assert.equal(created.status,'operation_applied_for_persistence',JSON.stringify(created).slice(0,3000));w=created.workspace;
    const plan=w.plans[0],weeklySets=plan.weeks.map(v=>v.audit.workingSets);
    assert.ok(plan.weeks.every(v=>v.audit.status==='pass'&&v.sessions.length===5));
    assert.ok(plan.weeks.every(v=>v.sessions.some(s=>s.exercises.some(e=>e.exerciseId===id&&e.sets>=2&&v.protectedSlotIds.includes(e.slotId)))));
    assert.deepEqual(plan.customCatalogSnapshots,[personal]);
    const train=async(workspace,planId,dates,prefix)=>{
        let b=workspace;const result=[];
        for(const [i,today] of dates.entries()){
            const p=b.plans.find(x=>x.id===planId),entry=calendarToday(p,today).next;
            const day=p.weeks.find(v=>v.id===entry.weekId).sessions.find(s=>s.dayId===entry.dayId),workoutId=prefix+'-'+i;
            const started=startScheduledWorkout(b,{expectedWorkspaceRevision:b.revision,expectedPlanRevision:p.revision,
                planId,sessionId:entry.id,workoutId,today,issuedAt:Date.parse(today+'T15:00Z'),
                equipment:day.exercises.map(e=>({slotId:e.slotId,gymId:'g',equipmentInstanceId:e.exerciseId,attachmentId:'none',inventory,calibrationLoad:50}))});
            assert.equal(started.status,'training_ready',JSON.stringify(started).slice(0,3000));b=started.workspace;
            for(const e of b.activeWorkout.issuance.exercises.filter(e=>e.identity.exerciseId===id))assert.deepEqual(e.customCatalog,personal);
            b=JSON.parse(JSON.stringify(b));assert.deepEqual(restoreWorkout(b.activeWorkout).state,b.activeWorkout);
            const event=(type,extra={})=>{
                const a=b.activeWorkout,r=applyScheduledWorkoutEvent(b,{expectedWorkspaceRevision:b.revision,today,event:{
                    id:workoutId+'-'+a.revision,type,workoutId,expectedRevision:a.revision,at:a.lastEventAt+1000,...extra}});
                assert.equal(r.status,'training_ready',JSON.stringify(r).slice(0,2500));b=r.workspace;
            };
            for(const row of b.activeWorkout.rows)event('complete',{rowId:row.id,actual:{load:row.target.load,unit:'lb',reps:row.target.reps,rir:row.target.rir}});
            event('finish');
            const actual=b.finishedWorkouts.at(-1),receipts=workoutReceipts(restoreWorkout(actual).state);
            assert.deepEqual(receipts.receipts,b.coachingReceipts.filter(r=>r.workoutId===workoutId));
            assert.ok(receipts.receipts.every(r=>r.planId===planId));result.push(...receipts.receipts);
        }
        assert.ok(result.some(r=>r.identity.exerciseId===id));return {workspace:b,receipts:result};
    };
    w=(await train(w,plan.id,['2026-12-01','2026-12-02','2026-12-04','2026-12-05','2026-12-06'],'automatic-source')).workspace;
    const source=w.plans[0],before=structuredClone(w),saved=await restoreSavedConstruction(source,EXERCISES);
    assert.equal(saved.status,'saved_construction_ready',JSON.stringify(saved).slice(0,2000));assert.equal(saved.construction.kind,'automatic');
    let b=structuredClone(w),serial=0;
    const store={read:async()=>structuredClone(b),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==b.revision||expected.fingerprint!==await fingerprint(b))return false;
        b=structuredClone(next);return true;
    }};
    const open=()=>createTrainingScreenSession(createBrowserTrainingController(store),{
        today:()=> '2026-12-08',clock:()=>({wallMs:Date.parse('2026-12-08T15:00Z'),elapsedMs:0,timebaseId:'automatic-copy'}),
        newId:()=> 'automatic-copy-'+(++serial)});
    // Optimize/Refresh can offer a genuinely reviewed improvement, not
    // necessarily a no-op. Preserve all completed authority and personal
    // selections; exercise the actual result through commit and issuance.
    const reconstructionScope=source.weeks.filter(v=>v.status==='planned').map(v=>v.id);
    assert.equal(reconstructionScope.length,3);
    const reconstructionEvidence=[];
    for(const operation of ['optimize','refresh']){
        b=structuredClone(w);
        const q={operation,sourcePlanId:source.id,expectedWorkspaceRevision:w.revision,expectedPlanRevision:source.revision,
            targetPolicyVersion:source.policyVersion,scopeWeekIds:reconstructionScope,construction:saved.construction,
            recordConstructionRecipe:true,retentionMode:'constructive'};
        const reviewed=await reviewPlanOperation(w,q);
        assert.equal(reviewed.status,'operation_review',JSON.stringify(reviewed).slice(0,5000));
        const screen=open();await screen.read();await screen.select(source.id);
        const mounted=await screen.reviewReconstruction({workspaceRevision:b.revision,operation});
        assert.equal(mounted.status,'operation_review',JSON.stringify(mounted).slice(0,5000));
        assert.deepEqual(mounted.proposal,reviewed.proposal);
        assert.deepEqual(b,before);
        const updated=reviewed.proposal.plan;
        assert.deepEqual(updated.weeks[0],source.weeks[0]);
        assert.deepEqual(updated.preferences,source.preferences);
        assert.deepEqual(updated.customCatalogSnapshots,source.customCatalogSnapshots);
        assert.deepEqual(updated.calendar,source.calendar);
        for(const [i,week] of updated.weeks.entries()){
            assert.equal(week.audit.status,'pass');
            assert.equal(week.sessions.length,5);
            assert.equal(week.audit.workingSets>=source.weeks[i].audit.workingSets,true,
                JSON.stringify({operation,week:i+1,before:source.weeks[i].audit.workingSets,after:week.audit.workingSets}));
            assert.deepEqual(week.protectedSlotIds,source.weeks[i].protectedSlotIds);
            assert.deepEqual(week.exerciseSwapSelections,source.weeks[i].exerciseSwapSelections);
            for(const day of source.weeks[i].sessions)for(const e of day.exercises.filter(e=>e.exerciseId===id)){
                assert.deepEqual(week.sessions.find(d=>d.dayId===day.dayId).exercises.find(r=>r.slotId===e.slotId),e);
            }
        }
        assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:mounted.approvalFingerprint})).status,'transaction_committed');
        assert.deepEqual(b.plans[0],updated);
        assert.deepEqual(b.finishedWorkouts,before.finishedWorkouts);assert.deepEqual(b.coachingReceipts,before.coachingReceipts);
        const savedUpdated=await restoreSavedConstruction(updated,EXERCISES);
        assert.equal(savedUpdated.status,'saved_construction_ready',JSON.stringify(savedUpdated).slice(0,2000));
        const trained=await train(structuredClone(b),source.id,['2026-12-08','2026-12-09','2026-12-11','2026-12-12','2026-12-13'],'automatic-'+operation);
        assert.deepEqual(trained.workspace.finishedWorkouts.slice(0,5),before.finishedWorkouts);
        assert.deepEqual(trained.workspace.coachingReceipts.slice(0,before.coachingReceipts.length),before.coachingReceipts);
        assert.equal(trained.workspace.plans[0].weeks[1].status,'completed');
        assert.equal(trained.receipts.reduce((n,r)=>n+r.sets.length,0),updated.weeks[1].audit.workingSets);
        b=JSON.parse(JSON.stringify(b));const reopened=open();await reopened.read();
        const undo=await reopened.readPlanUndo({workspaceRevision:b.revision});
        assert.equal(undo.status,'plan_undo_available');
        assert.equal((await reopened.undoPlanSettings({workspaceRevision:b.revision,operationId:undo.operationId,accepted:true})).status,'transaction_undone');
        // Undo of an in-place edit restores the exact payload while
        // advancing its revision, so stale approvals cannot be replayed.
        assert.equal(b.plans[0].revision,source.revision+2);
        assert.deepEqual({...b.plans[0],revision:source.revision},source);
        assert.deepEqual(b.finishedWorkouts,before.finishedWorkouts);assert.deepEqual(b.coachingReceipts,before.coachingReceipts);
        reconstructionEvidence.push({operation,beforeSets:weeklySets,afterSets:updated.weeks.map(v=>v.audit.workingSets),
            actualSubsequentWorkouts:5,actualSubsequentSets:updated.weeks[1].audit.workingSets,
            protectedSelections:true,historyPreserved:true,coldUndo:true});
    }
    console.log('M3E_AUTOMATIC_PERSONAL_RECONSTRUCTION',JSON.stringify(reconstructionEvidence));
    for(const operation of ['restart','duplicate']){
        const q={operation,sourcePlanId:source.id,expectedWorkspaceRevision:w.revision,expectedPlanRevision:source.revision,
            targetPolicyVersion:source.policyVersion,newPlanId:'direct-'+operation,calendar:{mode:'flexible'},
            construction:saved.construction,recordConstructionRecipe:true,retentionMode:'constructive'};
        const altered=structuredClone(q);altered.construction.input.personalExerciseChoices=[];
        assert.notEqual((await reviewPlanOperation(w,altered)).status,'operation_review');
        const retired=await applyProfileEvent(w,{expectedWorkspaceRevision:w.revision,event:{id:'automatic-retire',type:'custom_exercise',
            at:Date.parse('2026-12-07T15:00Z'),previousEventId:'automatic-definition',value:{...definition,archived:true}}});
        assert.equal(retired.status,'profile_event_ready');
        assert.notEqual((await reviewPlanOperation(retired.workspace,{...q,expectedWorkspaceRevision:retired.workspace.revision})).status,'operation_review');
        b=structuredClone(w);let screen=open();await screen.read();await screen.select(source.id);
        const review=await screen.reviewReconstruction({workspaceRevision:b.revision,operation,calendar:{mode:'flexible'}});
        assert.equal(review.status,'operation_review',JSON.stringify(review).slice(0,5000));
        const copy=review.proposal.plan;
        assert.deepEqual(copy.weeks.map(v=>v.sessions),source.weeks.map(v=>v.sessions));
        assert.deepEqual(copy.weeks.map(v=>v.audit),source.weeks.map(v=>v.audit));
        assert.deepEqual(copy.weeks.map(v=>v.protectedSlotIds),source.weeks.map(v=>v.protectedSlotIds));
        assert.deepEqual(copy.weeks.map(v=>v.exerciseSwapSelections),source.weeks.map(v=>v.exerciseSwapSelections));
        assert.deepEqual(copy.customCatalogSnapshots,source.customCatalogSnapshots);
        assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:review.approvalFingerprint})).status,'transaction_committed');
        assert.deepEqual(b.plans[0],source);assert.deepEqual(b.finishedWorkouts,before.finishedWorkouts);
        const trained=await train(structuredClone(b),copy.id,['2026-12-08','2026-12-09','2026-12-11','2026-12-12','2026-12-13'],'automatic-'+operation);
        assert.deepEqual(trained.workspace.plans[0],source);
        assert.deepEqual(trained.workspace.finishedWorkouts.slice(0,5),before.finishedWorkouts);
        assert.equal(trained.workspace.plans.find(p=>p.id===copy.id).weeks[0].status,'completed');
        assert.equal(trained.receipts.reduce((n,r)=>n+r.sets.length,0),weeklySets[0]);
        b=JSON.parse(JSON.stringify(b));screen=open();await screen.read();
        const undo=await screen.readPlanUndo({workspaceRevision:b.revision});assert.equal(undo.status,'plan_undo_available');
        assert.equal((await screen.undoPlanSettings({workspaceRevision:b.revision,operationId:undo.operationId,accepted:true})).status,'transaction_undone');
        assert.deepEqual(b.plans,before.plans);assert.deepEqual(b.finishedWorkouts,before.finishedWorkouts);assert.deepEqual(b.coachingReceipts,before.coachingReceipts);
    }
    assert.deepEqual(w,before);
    console.log('M3E_AUTOMATIC_PERSONAL_COPY',JSON.stringify({baseExerciseId:definition.baseExerciseId,weeklySets,actualSourceWorkouts:5,
        actualCopiedWorkouts:10,actualWorkingSets:weeklySets[0]*3,exactAudit:true,exactSelections:true,retiredRefused:true,
        alteredRecipeRefused:true,coldUndo:true,sourcePreserved:true}));
});


test('independent guided Custom compound and isolation roster preserves advanced productive dose through reviewed recovery',async()=>{
    const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
    const {continuousPreset}=await import('./continuous-policy.mjs');
    const {calendarToday}=await import('./training-calendar.mjs');
    const {startScheduledWorkout,applyScheduledWorkoutEvent}=await import('./scheduled-workout.mjs');
    const {visitPrescription}=await import('./prescription-policy.mjs');
    const at=Date.parse('2026-12-01T15:00Z'),id='custom:advanced-independent-curl';
    const definition={exerciseId:id,name:'Independent advanced cable curl',baseExerciseId:null,notes:'Synthetic reviewed setup',archived:false,
        independentDefinition:{schemaVersion:1,equipment:['cable'],movementFamily:'elbow_flexion',
            muscles:{biceps:{role:'primary',credit:1},forearms:{role:'secondary',credit:.5}},practicalReps:[8,20],loadingMode:'external_load'}};
    const planning={policyVersion:'authored-independent-fatigue-v1',exerciseId:id,
        fatigue:{systemic:2,axial:0,lowerBack:0,grip:1,shoulder:0,elbow:2,knee:0}};
    let w={revision:0,plans:[]};
    const defined=await applyProfileEvent(w,{expectedWorkspaceRevision:0,event:{id:'advanced-independent-definition',type:'custom_exercise',at:at-1000,previousEventId:null,value:definition}});
    assert.equal(defined.status,'profile_event_ready');w=defined.workspace;
    const snapshot=independentPlannedSnapshot(liveCustomExerciseSnapshots(w,{includeIndependent:true})[0],planning);
    assert.ok(snapshot);
    const catalog=[...EXERCISES,snapshot.entry],equipment=['machine','cable','smith','bench','dumbbell','leg_press'];
    // Three distinct full-body days, deliberately authored four-set visits.
    // All dose and fatigue bounds are based on the exact catalog, not on
    // inferred athlete performance or arbitrary muscle-credit overrides.
    const layout=[
        ['machine_press','chest_supported_row','hack_squat','seated_leg_curl','cable_lateral_raise',id,'cable_triceps','standing_calf'],
        ['incline_smith','neutral_pulldown','leg_press','seated_leg_curl','cable_fly','rear_delt_fly','overhead_cable_triceps','cable_crunch'],
        ['machine_press','chest_supported_row','hack_squat','seated_leg_curl','cable_lateral_raise','preacher_curl','cable_triceps','standing_calf']];
    const days=layout.map((_,i)=>({id:'d'+(i+1),maximumSeconds:7200,overheadSeconds:120,maxVisits:10,maxBarbellVisits:0}));
    const visits=layout.flatMap((list,i)=>list.map((exerciseId,j)=>{
        const ex=catalog.find(e=>e.id===exerciseId);assert.ok(ex,exerciseId);
        const role=ex.flags.compound?'hypertrophy_compound':'hypertrophy_isolation';
        const prescription=visitPrescription(ex,role,'hypertrophy_accumulation',1,2);
        assert.ok(prescription,exerciseId);
        return {id:days[i].id+':visit'+j,dayId:days[i].id,exerciseId,role,requiredSets:4,minimumVisitSets:4,maximumSets:4,
            setupSeconds:60,activeSeconds:45,restSeconds:prescription.restSeconds};
    }));
    const direct=new Map();
    for(const v of visits)for(const [muscle,credit] of Object.entries(catalog.find(e=>e.id===v.exerciseId).muscles))
        if(credit.role==='primary')direct.set(muscle,(direct.get(muscle)??0)+Math.round(4000*credit.credit));
    const targets=['chest','back','quads','hamstrings','biceps','triceps','side_delts','calves'];
    const bounds=targets.map(muscle=>({id:'direct.'+muscle,min:direct.get(muscle),preferred:direct.get(muscle),max:direct.get(muscle),weight:3}));
    assert.ok(bounds.every(x=>Number.isSafeInteger(x.min)&&x.min>=8000));
    const elbow=visits.reduce((n,v)=>n+4*catalog.find(e=>e.id===v.exerciseId).fatigue.elbow,0);
    const inventory={kind:'grid',unit:'lb',minimum:5,maximum:150,increment:.5};
    const gym={id:'g',label:'Synthetic advanced cable and machine gym',active:true,equipment,
        stocks:[{id:'stock',label:'Fine stock',inventory}],
        movements:[...new Set(layout.flat())].map(exerciseId=>({exerciseId,defaultId:exerciseId,
            variants:[{id:exerciseId,label:'Registered movement',active:true,stockId:'stock',attachments:['none'],defaultAttachmentId:'none'}]}))};
    const g={operationId:'advanced-independent-gym',expectedWorkspaceRevision:w.revision,expectedRegistryRevision:0,defaultGymId:'g',gyms:[gym]};
    const gr=await reviewGymRegistryUpdate(w,g);assert.equal(gr.status,'gym_registry_review',JSON.stringify(gr).slice(0,2500));
    const ga=await applyGymRegistryUpdate(w,{request:g,review:gr,approval:{accepted:true,fingerprint:gr.approvalFingerprint}});
    assert.equal(ga.status,'gym_registry_update_ready');w=ga.workspace;
    const preferences={split:'custom',includeWarmups:false};
    const construction={kind:'explicit',preferences,input:{policyVersion:'explicit-phase-curves-v1',catalog,independentPlanningChoices:[planning],
        equipment,allowBodyweight:false,excludedExerciseIds:[],athleteDoseBounds:bounds,
        phases:[{id:'advanced-productive',phase:'hypertrophy_accumulation',weeks:2,days,visits,
            doseCurve:{entryPermille:1000,exitPermille:1000},minimumWorkingSets:96,maximumWorkingSets:96,
            minimumPreviousSetRatioPermille:0,maximumPreviousSetRatioPermille:null,automaticTechniques:false,
            recoveryBudgets:[{id:'elbow',dimension:'elbow',dayIds:days.map(d=>d.id),maximumPoints:elbow}]}]}};
    const request={operation:'create_continuous',expectedWorkspaceRevision:w.revision,targetPolicyVersion:'rewrite-v1',newPlanId:'advanced-independent-guided',
        preferences,construction,recordConstructionRecipe:true,calendar:{mode:'flexible'},
        configuration:continuousPreset('guided',{volume:true,deload:true,phase:true}).configuration};
    const finiteInitial=structuredClone(w);
    const made=await reviewPlanOperation(w,request);assert.equal(made.status,'operation_review',JSON.stringify(made).slice(0,6000));
    const created=await applyPlanOperation(w,made,{accepted:true,fingerprint:made.approvalFingerprint});
    assert.equal(created.status,'operation_applied_for_persistence',JSON.stringify(created).slice(0,4500));w=created.workspace;
    const planId=w.plans[0].id;
    assert.deepEqual(w.plans[0].weeks.map(x=>x.audit.workingSets),[96,96]);
    assert.deepEqual(w.plans[0].customCatalogSnapshots,[snapshot]);
    const dose=w.plans[0].weeks[1].audit.ledgers.filter(x=>targets.some(m=>x.id==='direct.'+m));
    assert.deepEqual(new Map(dose.map(x=>[x.id,x.actual])),new Map(bounds.map(x=>[x.id,x.preferred])));
    let restorationApprovals=0,peakRestorationApprovals=0,crossPeakApprovals=0;
    const train=(today,workoutId,{first=false,miss=false,restoring=false,peakRestoring=false,trainingPlanId=planId}={})=>{
        const p=w.plans.find(x=>x.id===trainingPlanId),entry=calendarToday(p,today).next,week=p.weeks.find(x=>x.id===entry.weekId);
        const day=week.sessions.find(s=>s.dayId===entry.dayId);
        const q={expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,planId:trainingPlanId,sessionId:entry.id,workoutId,today,
            issuedAt:Date.parse(today+'T15:00Z'),equipment:day.exercises.map(e=>({slotId:e.slotId,gymId:'g',equipmentInstanceId:e.exerciseId,
                attachmentId:'none',inventory,...(first?{calibrationLoad:50}:{})}))};
        let issued=startScheduledWorkout(w,q),approvals=0,peakApprovals=0;
        if(restoring)while(issued.reason==='EXACT_PRODUCTIVE_RESTORATION_START_REVIEW_REQUIRED'){
            const {slotId,restoration,reviewed}=issued.detail;
            assert.equal(reviewed.status,'progression_review');assert.equal(reviewed.mayAutoApply,false);
            const choice=q.equipment.find(x=>x.slotId===slotId);assert.ok(choice&&!choice.restoration);
            choice.restoration=structuredClone(restoration);
            assert.ok(w.coachingReceipts.some(r=>r.receiptId===restoration.productiveReceiptId&&r.identity.slotId===slotId));
            assert.ok(w.coachingReceipts.some(r=>r.receiptId===restoration.recoveryReceiptId&&r.identity.slotId===slotId));
            approvals++;issued=startScheduledWorkout(w,q);
        }
        while(['POST_PEAK_ACCESSORY_RESTORATION_APPROVAL_REQUIRED','POST_PEAK_STRENGTH_RESTORATION_APPROVAL_REQUIRED'].includes(issued.reason)){
            const {slotId,recoveryReceiptId,productiveReceiptId,...binding}=issued.detail;
            const choice=q.equipment.find(x=>x.slotId===slotId);assert.ok(choice&&!choice.restoration);
            const recovery=w.coachingReceipts.find(r=>r.receiptId===recoveryReceiptId),productive=w.coachingReceipts.find(r=>r.receiptId===productiveReceiptId);
            assert.ok(recovery&&productive&&recovery.identity.slotId===slotId&&productive.identity.slotId===slotId);
            if(peakRestoring){
                assert.equal(recovery.planId,trainingPlanId);assert.equal(productive.planId,trainingPlanId);
                assert.equal(recovery.progressionContext.phase,'peak');assert.equal(productive.progressionContext.phase,'strength_accumulation');
                const weekIndex=p.weeks.findIndex(x=>x.id===week.id),terminal=p.weeks[weekIndex-1],
                    firstPeak=p.weeks.findIndex(x=>x.blockId===terminal.blockId),productiveWeek=p.weeks[firstPeak-1];
                assert.equal(recovery.weekId,terminal.id);assert.equal(productive.weekId,productiveWeek.id);
                assert.equal(recovery.dayId,day.dayId);assert.equal(productive.dayId,day.dayId);
                assert.equal(binding.sourcePlanId,undefined);
                const forged=structuredClone(q);forged.equipment.find(x=>x.slotId===slotId).restoration={approved:true,recoveryReceiptId,productiveReceiptId:recoveryReceiptId};
                const refused=startScheduledWorkout(w,forged);
                // A refusal for a later unapproved slot would not prove
                // the forged receipt pair was rejected at this slot.
                assert.equal(refused.reason,'POST_PEAK_ACCESSORY_RESTORATION_APPROVAL_REQUIRED',JSON.stringify(refused).slice(0,3000));
                assert.equal(refused.detail.slotId,slotId);
                assert.equal(refused.detail.productiveReceiptId,productiveReceiptId);
                const extra=structuredClone(q);
                extra.equipment.find(x=>x.slotId===slotId).restoration={approved:true,recoveryReceiptId,productiveReceiptId,sourcePlanId:trainingPlanId};
                const extraRefused=startScheduledWorkout(w,extra);
                assert.equal(extraRefused.reason,'POST_PEAK_ACCESSORY_RESTORATION_APPROVAL_REQUIRED');
                assert.equal(extraRefused.detail.slotId,slotId);
                if(choice.equipmentInstanceId===id){
                    const exactSource=p.weeks.find(x=>x.id===productive.weekId),exactTaper=p.weeks.find(x=>x.id===recovery.weekId);
                    for(const locked of [exactSource,exactTaper,week]){
                        assert.ok(locked.protectedSlotIds.includes(slotId));
                        assert.equal(locked.exerciseSwapSelections.filter(x=>x.slotId===slotId&&x.exerciseId===id).length,1);
                    }
                    const wrong=structuredClone(w),wrongPlan=wrong.plans.find(x=>x.id===trainingPlanId);
                    const wrongWeek=wrongPlan.weeks.find(x=>x.id===productive.weekId);
                    wrongWeek.exerciseSwapSelections.find(x=>x.slotId===slotId).exerciseId='cable_triceps';
                    const candidate=structuredClone(q);
                    candidate.equipment.find(x=>x.slotId===slotId).restoration={approved:true,recoveryReceiptId,productiveReceiptId};
                    assert.notEqual(startScheduledWorkout(wrong,candidate).status,'training_ready');
                    const missing=structuredClone(w);
                    missing.finishedWorkouts=missing.finishedWorkouts.filter(x=>x.workoutId!==productive.workoutId);
                    assert.notEqual(startScheduledWorkout(missing,candidate).status,'training_ready');
                }
                peakApprovals++;
            }else{
                assert.ok(first&&binding.sourcePlanId&&binding.destinationPlanId===trainingPlanId);
                assert.notEqual(day.exercises.find(e=>e.slotId===slotId).exerciseId,id);
                crossPeakApprovals++;
            }
            choice.restoration={approved:true,recoveryReceiptId,productiveReceiptId,...binding};
            delete choice.calibrationLoad;
            issued=startScheduledWorkout(w,q);
        }
        // Report the first actual issuer refusal before checking the total:
        // an incomplete approval loop is not proof that a slot bypassed it.
        assert.equal(issued.status,'training_ready',JSON.stringify({workoutId,peakApprovals,
            approvedSlots:q.equipment.filter(e=>e.restoration).map(e=>e.slotId),
            expectedSlots:day.exercises.map(e=>({slotId:e.slotId,role:e.prescription.role})),
            reason:issued.reason,detail:issued.detail}).slice(0,10000));
        if(peakRestoring){
            assert.equal(peakApprovals,day.exercises.length,JSON.stringify({workoutId,
                reviews:issued.reviews,approvedSlots:q.equipment.filter(e=>e.restoration).map(e=>e.slotId)}).slice(0,10000));
            for(const choice of q.equipment){
                const reviewed=issued.reviews.find(x=>x.slotId===choice.slotId);
                assert.ok(choice.restoration,choice.slotId);
                assert.equal(reviewed?.reason,'RESTORE_PRE_PEAK_ACCESSORY_BASELINE',choice.slotId);
                assert.equal(reviewed?.referenceId,choice.restoration.productiveReceiptId,choice.slotId);
                const source=w.coachingReceipts.find(r=>r.receiptId===reviewed.referenceId);
                const targets=issued.workspace.activeWorkout.issuance.exercises.find(e=>e.identity.slotId===choice.slotId).targets.filter(t=>t.kind==='working');
                const observed=[...source.sets].sort((a,b)=>a.position-b.position),capacity=t=>Math.round(t.load*100)*(30+t.reps+t.rir);
                const weakest=observed.reduce((a,b)=>capacity(a)<=capacity(b)?a:b);
                assert.ok(targets.length>observed.length,choice.slotId);
                for(const [i,target] of targets.entries()){
                    assert.ok(target.load<=(observed[i]??weakest).load,choice.slotId);
                    assert.ok(capacity(target)<=capacity(weakest),choice.slotId);
                }
            }
        }
        peakRestorationApprovals+=peakApprovals;
        w=issued.workspace;
        if(trainingPlanId!==planId){
            const customReview=issued.reviews.find(q=>day.exercises.some(e=>e.slotId===q.slotId&&e.exerciseId===id));
            if(customReview?.referenceId)assert.ok(w.coachingReceipts.some(r=>r.receiptId===customReview.referenceId&&r.planId===trainingPlanId));
        }
        if(restoring)assert.equal(approvals,day.exercises.length);
        restorationApprovals+=approvals;
        for(const e of w.activeWorkout.issuance.exercises.filter(x=>x.identity.exerciseId===id))assert.deepEqual(e.customCatalog,snapshot);
        const event=(type,extra={})=>{
            const a=w.activeWorkout,r=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today,event:{
                id:workoutId+'-'+a.revision,type,workoutId,expectedRevision:a.revision,at:a.lastEventAt+1000,...extra}});
            assert.equal(r.status,'training_ready',JSON.stringify(r).slice(0,2200));w=r.workspace;
        };
        for(const row of w.activeWorkout.rows){
            const index=day.exercises.findIndex(e=>e.slotId===row.identity.slotId),prescription=day.exercises[index].prescription;
            const hard=miss&&index<3;
            event('complete',{rowId:row.id,actual:{load:row.target.load,unit:'lb',reps:hard?Math.max(1,prescription.reps[0]-4):row.target.reps,rir:hard?0:Math.max(2,row.target.rir)}});
        }
        event('finish');const actual=w.finishedWorkouts.at(-1),replay=restoreWorkout(actual);
        assert.equal(replay.status,'session_ready');assert.deepEqual(replay.state,actual);
        assert.deepEqual(workoutReceipts(replay.state).receipts,w.coachingReceipts.filter(r=>r.workoutId===workoutId));
    };
    const dates=[['2026-12-01','2026-12-03','2026-12-05'],['2026-12-08','2026-12-10','2026-12-12'],
        ['2026-12-15','2026-12-17','2026-12-19'],['2026-12-22','2026-12-24','2026-12-26'],
        ['2026-12-29','2026-12-31','2027-01-02'],['2027-01-05','2027-01-07','2027-01-09']];
    for(let i=0;i<2;i++)for(const [j,today] of dates[i].entries())train(today,'advanced-independent-'+i+'-'+j,{first:i===0,miss:true});
    const baseline=structuredClone(w.plans[0].weeks.at(-1)),transitions=[];
    const store={read:async()=>structuredClone(w),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==w.revision||expected.fingerprint!==await fingerprint(w))return false;
        w=structuredClone(next);return true;
    }};
    let serial=0;
    for(const [i,action,sets] of [[2,'review_recovery_week',48],[3,'review_productive_restoration',96],[4,'review_evidence_maintenance',96],[5,'review_maintain_structure',96]]){
        const today=dates[i][0],asOf=Date.parse(today+'T14:00Z'),before=structuredClone(w),source=before.plans[0];
        const open=()=>createTrainingScreenSession(createBrowserTrainingController(store),{today:()=>today,
            clock:()=>({wallMs:asOf,elapsedMs:0,timebaseId:'advanced-independent-guided'}),newId:()=> 'advanced-independent-'+(++serial)});
        const screen=open();await screen.read();await screen.select(planId);
        const reviewed=await screen.reviewNextBlock({workspaceRevision:w.revision});
        assert.equal(reviewed.status,'renewal_review_ready',JSON.stringify({action,reviewed}).slice(0,6500));
        assert.equal(reviewed.action,action);assert.equal(reviewed.mayAutoApply,false);
        const proposed=reviewed.review.proposal.plan,week=proposed.weeks.at(-1);
        assert.deepEqual(proposed.weeks.slice(0,-1),source.weeks);assert.deepEqual(proposed.customCatalogSnapshots,[snapshot]);
        assert.equal(week.audit.workingSets,sets);assert.equal(week.audit.status,'pass');
        assert.ok(week.sessions.every(s=>s.exercises.every(e=>e.sets>=2)));
        if(i===2)assert.ok(week.sessions.every(s=>s.exercises.every(e=>e.sets===2&&e.prescription.rir===5)));
        else{assert.deepEqual(week.sessions,baseline.sessions);assert.deepEqual(week.audit.ledgers.map(x=>[x.id,x.actual]),baseline.audit.ledgers.map(x=>[x.id,x.actual]));}
        assert.deepEqual(w,before);
        assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:reviewed.review.approvalFingerprint})).status,'transaction_committed');
        const committed=structuredClone(w);
        for(const operation of ['optimize','refresh']){
            const reconstruction=await screen.reviewReconstruction({workspaceRevision:w.revision,operation});
            assert.equal(reconstruction.status,'operation_unchanged',JSON.stringify({action,operation,reconstruction}).slice(0,5500));
        }
        w=JSON.parse(JSON.stringify(w));const cold=open();await cold.read();
        const undo=await cold.readPlanUndo({workspaceRevision:w.revision});assert.equal(undo.status,'plan_undo_available');
        assert.equal((await cold.undoPlanSettings({workspaceRevision:w.revision,operationId:undo.operationId,accepted:true})).status,'transaction_undone');
        assert.deepEqual({...w.plans[0],revision:source.revision},source);
        assert.deepEqual(w.finishedWorkouts,before.finishedWorkouts);assert.deepEqual(w.coachingReceipts,before.coachingReceipts);
        w=committed;for(const [j,date] of dates[i].entries())train(date,'advanced-independent-'+i+'-'+j,{restoring:i===3});
        assert.deepEqual(w.finishedWorkouts.slice(0,before.finishedWorkouts.length),before.finishedWorkouts);
        assert.deepEqual(w.coachingReceipts.slice(0,before.coachingReceipts.length),before.coachingReceipts);
        transitions.push({action,sets,actualWorkouts:3,exactDose:true,exactCatalog:true,optimizeRefresh:true,coldUndo:true});
    }
    assert.equal(w.finishedWorkouts.length,18);
    assert.equal(w.coachingReceipts.reduce((n,r)=>n+r.sets.length,0),528);
    assert.equal(restorationApprovals,24);
    console.log('M3E_ADVANCED_INDEPENDENT_GUIDED_RECOVERY',JSON.stringify({actualWorkouts:18,actualWorkingSets:528,
        weeklySets:w.plans[0].weeks.map(x=>x.audit.workingSets),directSets:Object.fromEntries(bounds.map(x=>[x.id,x.preferred/1000])),
        exactAuthoredFatigue:planning.fatigue,transitions,restorationApprovals,compoundAndIsolation:true}));

    // Explicit original-round restart after an entire recovered and
    // restored lifecycle. No old decisions, receipts or completion status
    // transfer into the new program. The full source stays intact.
    const beforeRestart=structuredClone(w),source=beforeRestart.plans[0],today='2027-01-12';
    const restartRequest={operation:'restart',sourcePlanId:source.id,expectedWorkspaceRevision:w.revision,
        expectedPlanRevision:source.revision,targetPolicyVersion:source.policyVersion,newPlanId:'independent-restart-direct',
        calendar:{mode:'flexible'},restartScope:'original_round'};
    // Two actual reviewed metadata edits after four completed renewals.
    let renamed=structuredClone(w);
    for(const name of ['Advanced independent revised','Advanced independent current']){
        const p=renamed.plans[0],q={operation:'rename_program',sourcePlanId:p.id,expectedWorkspaceRevision:renamed.revision,
            expectedPlanRevision:p.revision,targetPolicyVersion:p.policyVersion,programName:name};
        const reviewed=await reviewPlanOperation(renamed,q);
        assert.equal(reviewed.status,'operation_review',JSON.stringify(reviewed).slice(0,3000));
        const applied=await applyPlanOperation(renamed,reviewed,{accepted:true,fingerprint:reviewed.approvalFingerprint});
        assert.equal(applied.status,'operation_applied_for_persistence',JSON.stringify(applied).slice(0,3000));renamed=applied.workspace;
    }
    renamed=JSON.parse(JSON.stringify(renamed));
    assert.deepEqual(renamed.finishedWorkouts,beforeRestart.finishedWorkouts);
    assert.deepEqual(renamed.coachingReceipts,beforeRestart.coachingReceipts);
    const renamedRequest={...restartRequest,expectedWorkspaceRevision:renamed.revision,expectedPlanRevision:renamed.plans[0].revision};
    const renamedRestart=await reviewPlanOperation(renamed,renamedRequest);
    assert.equal(renamedRestart.status,'operation_review',JSON.stringify(renamedRestart).slice(0,5000));
    assert.equal(renamedRestart.proposal.plan.preferences.name,'Advanced independent current');
    assert.equal(renamedRestart.proposal.transition.independentRecoveryMaintenanceDecisionsReplayed,4);
    assert.equal(renamedRestart.proposal.plan.independentNameHistory,undefined);
    const forgedName=structuredClone(renamed);forgedName.plans[0].independentNameHistory[0].previousName='forged historical name';
    forgedName.plans[0].independentNameHistory[0].hadName=true;
    assert.notEqual((await reviewPlanOperation(forgedName,renamedRequest)).status,'operation_review');
    console.log('M3E_INDEPENDENT_METADATA_LINEAGE',JSON.stringify({reviewedRenames:2,historicalDecisionsReplayed:4,actualSourceWorkouts:18,actualSourceSets:528,forgedNameRefused:true,currentNamePreserved:true,noCopiedNameHistory:true}));
    const corrupt=structuredClone(w);corrupt.plans[0].weeks[2].coachRecoveryDecision.nativeReplay.constraintsFingerprint='0'.repeat(64);
    assert.equal((await restoreSavedConstruction(corrupt.plans[0],EXERCISES)).status,'saved_construction_ready');
    assert.notEqual((await reviewPlanOperation(corrupt,restartRequest)).status,'operation_review');
    const corruptMaintenance=structuredClone(w);corruptMaintenance.plans[0].weeks.at(-1).coachMaintenanceDecision.templateFingerprint='0'.repeat(64);
    assert.notEqual((await reviewPlanOperation(corruptMaintenance,restartRequest)).status,'operation_review');
    const missing=structuredClone(w);missing.finishedWorkouts.pop();
    assert.notEqual((await reviewPlanOperation(missing,restartRequest)).status,'operation_review');
    const retired=await applyProfileEvent(w,{expectedWorkspaceRevision:w.revision,event:{
        id:'advanced-independent-retired',type:'custom_exercise',at:Date.parse(today+'T13:00Z'),previousEventId:'advanced-independent-definition',
        value:{...definition,archived:true}}});
    assert.equal(retired.status,'profile_event_ready');
    assert.notEqual((await reviewPlanOperation(retired.workspace,{...restartRequest,expectedWorkspaceRevision:retired.workspace.revision})).status,'operation_review');
    const open=()=>createTrainingScreenSession(createBrowserTrainingController(store),{today:()=>today,
        clock:()=>({wallMs:Date.parse(today+'T14:00Z'),elapsedMs:0,timebaseId:'advanced-independent-restart'}),newId:()=> 'advanced-independent-copy-'+(++serial)});
    const screen=open();await screen.read();await screen.select(planId);
    const restart=await screen.reviewReconstruction({workspaceRevision:w.revision,operation:'restart',restartScope:'original_round',calendar:{mode:'flexible'}});
    assert.equal(restart.status,'operation_review',JSON.stringify(restart).slice(0,6000));
    const copy=restart.proposal.plan,copyId=copy.id;
    assert.notEqual(copyId,source.id);assert.equal(restart.proposal.transition.independentRecoveryMaintenanceDecisionsReplayed,4);
    assert.deepEqual(copy.weeks.map(x=>x.sessions),source.weeks.slice(0,2).map(x=>x.sessions));
    assert.deepEqual(copy.weeks.map(x=>x.audit),source.weeks.slice(0,2).map(x=>x.audit));
    assert.deepEqual(copy.continuous,source.continuous);
    assert.ok(copy.weeks.every(x=>x.status==='planned'&&!x.coachRecoveryDecision&&!x.coachMaintenanceDecision));
    assert.deepEqual(w,beforeRestart);
    assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:restart.approvalFingerprint})).status,'transaction_committed');
    assert.deepEqual(w.plans[0],source);assert.deepEqual(w.finishedWorkouts,beforeRestart.finishedWorkouts);
    const committedCopy=structuredClone(w);
    w=JSON.parse(JSON.stringify(w));const cold=open();await cold.read();
    const undo=await cold.readPlanUndo({workspaceRevision:w.revision});assert.equal(undo.status,'plan_undo_available');
    assert.equal((await cold.undoPlanSettings({workspaceRevision:w.revision,operationId:undo.operationId,accepted:true})).status,'transaction_undone');
    assert.deepEqual(w.plans,beforeRestart.plans);assert.deepEqual(w.finishedWorkouts,beforeRestart.finishedWorkouts);
    w=committedCopy;
    const restartedDates=[['2027-01-12','2027-01-14','2027-01-16'],['2027-01-19','2027-01-21','2027-01-23']];
    for(const [i,weekDates] of restartedDates.entries())for(const [j,date] of weekDates.entries())
        train(date,'advanced-independent-copy-'+i+'-'+j,{first:i===0,trainingPlanId:copyId});
    assert.equal(w.finishedWorkouts.length,24);
    const copiedReceipts=w.coachingReceipts.filter(r=>r.planId===copyId);
    assert.equal(copiedReceipts.reduce((n,r)=>n+r.sets.length,0),192);
    assert.ok(w.plans.find(p=>p.id===copyId).weeks.every(x=>x.status==='completed'));
    assert.deepEqual(w.plans[0],source);assert.deepEqual(w.finishedWorkouts.slice(0,18),beforeRestart.finishedWorkouts);
    assert.deepEqual(w.coachingReceipts.slice(0,beforeRestart.coachingReceipts.length),beforeRestart.coachingReceipts);
    console.log('M3E_ADVANCED_INDEPENDENT_ORIGINAL_RESTART',JSON.stringify({sourceWorkouts:18,sourceSets:528,
        actualRestartWorkouts:6,actualRestartSets:192,weeklySets:[96,96],historicalDecisionsReplayed:4,
        forgedRecoveryRefused:true,forgedMaintenanceRefused:true,missingActualRefused:true,retiredDefinitionRefused:true,
        sourceHistoryPreserved:true,coldUndo:true,noCopiedDecisions:true}));

    // Separately construct a finite authored hypertrophy → strength cycle.
    // Keep productive isolation at three sets and let canonical compound
    // rows own the strength role. No arbitrary custom main-lift loading.
    w=finiteInitial;
    const finiteConstruction=structuredClone(construction),phase=finiteConstruction.input.phases[0];
    const strengthVisits=visits.map(v=>{
        const ex=catalog.find(x=>x.id===v.exerciseId),role=v.role==='hypertrophy_compound'?'secondary_strength':v.role;
        const p=visitPrescription(ex,role,'strength_accumulation',1,2);assert.ok(p,v.exerciseId);
        return {...v,role,requiredSets:3,minimumVisitSets:3,maximumSets:3,restSeconds:p.restSeconds};
    });
    finiteConstruction.input.phases.push({...structuredClone(phase),id:'authored-strength',phase:'strength_accumulation',weeks:2,
        visits:strengthVisits,doseCurve:{entryPermille:750,exitPermille:750},minimumWorkingSets:72,maximumWorkingSets:72});
    const finite={operation:'create_cycle',expectedWorkspaceRevision:w.revision,targetPolicyVersion:'rewrite-v1',newPlanId:'independent-authored-strength',
        preferences,construction:finiteConstruction,recordConstructionRecipe:true,calendar:{mode:'flexible'}};
    const bad=structuredClone(finite);bad.construction.input.phases[1].visits.find(x=>x.exerciseId===id).role='primary_strength';
    assert.notEqual((await reviewPlanOperation(w,bad)).status,'operation_review');
    const valid=await reviewPlanOperation(w,finite);assert.equal(valid.status,'operation_review',JSON.stringify(valid).slice(0,6000));
    const applied=await applyPlanOperation(w,valid,{accepted:true,fingerprint:valid.approvalFingerprint});
    assert.equal(applied.status,'operation_applied_for_persistence',JSON.stringify(applied).slice(0,4000));w=applied.workspace;
    const finiteId=valid.proposal.plan.id;
    assert.deepEqual(w.plans[0].weeks.map(x=>x.audit.workingSets),[96,96,72,72]);
    const strengthRows=w.plans[0].weeks.slice(2).flatMap(x=>x.sessions.flatMap(s=>s.exercises));
    assert.ok(strengthRows.some(e=>e.prescription.role==='secondary_strength'));
    assert.ok(strengthRows.filter(e=>e.exerciseId===id).every(e=>e.sets===3&&e.prescription.role==='hypertrophy_isolation'&&e.prescription.progressionMethod==='double'));
    const forged=structuredClone(w.plans[0]);forged.weeks[2].sessions[0].exercises.find(e=>e.exerciseId===id).prescription.rir=0;
    assert.equal(validPlannedCustomRows(forged),false);
    const finiteOpen=(day)=>createTrainingScreenSession(createBrowserTrainingController(store),{today:()=>day,
        clock:()=>({wallMs:Date.parse(day+'T14:00Z'),elapsedMs:0,timebaseId:'independent-finite-strength'}),
        newId:()=> 'independent-strength-copy-'+(++serial)});
    const finiteChecks=async(day,target)=>{
        const screen=finiteOpen(day);await screen.read();await screen.select(target);
        for(const operation of ['optimize','refresh']){
            const checked=await screen.reviewReconstruction({workspaceRevision:w.revision,operation});
            assert.equal(checked.status,'operation_unchanged',JSON.stringify({operation,checked}).slice(0,5000));
        }
    };
    const finiteActual=[];
    for(const [i,weekDates] of dates.slice(0,4).entries()){
        if(i===0||i===2)await finiteChecks(weekDates[0],finiteId);
        for(const [j,date] of weekDates.entries())train(date,'independent-finite-strength-'+i+'-'+j,{first:i===0,trainingPlanId:finiteId});
    }
    assert.equal(w.finishedWorkouts.length,12);
    assert.equal(w.coachingReceipts.reduce((n,r)=>n+r.sets.length,0),336);
    assert.ok(w.plans[0].weeks.every(x=>x.status==='completed'));
    console.log('M3E_INDEPENDENT_FINITE_STRENGTH',JSON.stringify({actualWorkouts:12,actualSets:336,weeklySets:[96,96,72,72],canonicalStrengthRoles:true,customIsolationRetained:true,forgedRirRefused:true,customMainLiftRefused:true}));
    const finiteBoundary=structuredClone(w),finiteSource=finiteBoundary.plans[0];
    const copyDates=[['2027-01-12','2027-01-14','2027-01-16'],['2027-01-19','2027-01-21','2027-01-23'],
        ['2027-01-26','2027-01-28','2027-01-30'],['2027-02-02','2027-02-04','2027-02-06']];
    for(const operation of ['restart','duplicate']){
        w=structuredClone(finiteBoundary);const screen=finiteOpen(copyDates[0][0]);await screen.read();await screen.select(finiteId);
        const reviewed=await screen.reviewReconstruction({workspaceRevision:w.revision,operation,calendar:{mode:'flexible'}});
        assert.equal(reviewed.status,'operation_review',JSON.stringify({operation,reviewed}).slice(0,6000));
        const copy=reviewed.proposal.plan;
        assert.deepEqual(copy.weeks.map(x=>x.sessions),finiteSource.weeks.map(x=>x.sessions));
        assert.deepEqual(copy.weeks.map(x=>x.audit),finiteSource.weeks.map(x=>x.audit));
        assert.ok(copy.weeks.every(x=>x.status==='planned'));
        assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:reviewed.approvalFingerprint})).status,'transaction_committed');
        const committed=structuredClone(w);w=JSON.parse(JSON.stringify(w));const cold=finiteOpen(copyDates[0][0]);await cold.read();
        const undo=await cold.readPlanUndo({workspaceRevision:w.revision});assert.equal(undo.status,'plan_undo_available');
        assert.equal((await cold.undoPlanSettings({workspaceRevision:w.revision,operationId:undo.operationId,accepted:true})).status,'transaction_undone');
        assert.deepEqual(w.plans,finiteBoundary.plans);assert.deepEqual(w.finishedWorkouts,finiteBoundary.finishedWorkouts);
        assert.deepEqual(w.coachingReceipts,finiteBoundary.coachingReceipts);
        w=committed;
        for(const [i,weekDates] of copyDates.entries()){
            if(i===2)await finiteChecks(weekDates[0],copy.id);
            for(const [j,date] of weekDates.entries())train(date,'independent-strength-'+operation+'-'+i+'-'+j,{first:i===0,trainingPlanId:copy.id});
        }
        assert.deepEqual(w.plans[0],finiteSource);
        assert.deepEqual(w.finishedWorkouts.slice(0,12),finiteBoundary.finishedWorkouts);
        assert.deepEqual(w.coachingReceipts.slice(0,finiteBoundary.coachingReceipts.length),finiteBoundary.coachingReceipts);
        assert.equal(w.coachingReceipts.filter(x=>x.planId===copy.id).reduce((n,x)=>n+x.sets.length,0),336);
        finiteActual.push({operation,actualWorkouts:12,actualSets:336,exactAudit:true,sourcePreserved:true,coldUndo:true});
    }
    console.log('M3E_INDEPENDENT_FINITE_STRENGTH_LIFECYCLE',JSON.stringify({sourceWorkouts:12,sourceSets:336,copiedWorkouts:24,copiedSets:672,finiteActual,optimizeRefresh:true}));

    // Same authored H→S cycle, now explicitly guided. Only the already
    // approved two-phase layout may change phase; later recovery and
    // maintenance use actual strength evidence and preserve the roster.
    w=structuredClone(finiteInitial);
    const guided={...finite,operation:'create_continuous',newPlanId:'independent-guided-strength',
        configuration:continuousPreset('guided',{volume:true,deload:true,phase:true}).configuration};
    const guidedReview=await reviewPlanOperation(w,guided);
    assert.equal(guidedReview.status,'operation_review',JSON.stringify(guidedReview).slice(0,6000));
    const guidedApplied=await applyPlanOperation(w,guidedReview,{accepted:true,fingerprint:guidedReview.approvalFingerprint});
    assert.equal(guidedApplied.status,'operation_applied_for_persistence',JSON.stringify(guidedApplied).slice(0,5000));w=guidedApplied.workspace;
    const guidedId=guidedReview.proposal.plan.id;
    assert.deepEqual(w.plans[0].weeks.map(x=>x.sessions),finiteSource.weeks.map(x=>x.sessions));
    for(const [i,weekDates] of dates.slice(0,4).entries()){
        if(i===2)await finiteChecks(weekDates[0],guidedId);
        for(const [j,date] of weekDates.entries())train(date,'independent-guided-strength-original-'+i+'-'+j,{first:i===0,miss:i>=2,trainingPlanId:guidedId});
    }
    const strengthBaseline=structuredClone(w.plans[0].weeks.at(-1)),guidedTransitions=[];
    const guidedSchedule=[
        {dates:copyDates[0],action:'review_recovery_week',sets:48},
        {dates:copyDates[1],action:'review_productive_restoration',sets:72},
        {dates:copyDates[2],action:'review_evidence_maintenance',sets:72},
        {dates:copyDates[3],action:'review_maintain_structure',sets:72}];
    for(const [i,step] of guidedSchedule.entries()){
        const day=step.dates[0],screen=finiteOpen(day),before=structuredClone(w);
        await screen.read();await screen.select(guidedId);
        const reviewed=await screen.reviewNextBlock({workspaceRevision:w.revision});
        assert.equal(reviewed.status,'renewal_review_ready',JSON.stringify({i,reviewed}).slice(0,6000));
        assert.equal(reviewed.action,step.action);assert.equal(reviewed.mayAutoApply,false);
        const week=reviewed.review.proposal.plan.weeks.at(-1);
        assert.equal(week.audit.workingSets,step.sets);assert.equal(week.audit.status,'pass');
        assert.ok(week.sessions.every(s=>s.exercises.every(e=>e.sets>=2)));
        if(i>0){assert.equal(week.phase,'strength_accumulation');assert.deepEqual(week.sessions,strengthBaseline.sessions);}
        else assert.equal(week.phase,'recovery');
        assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:reviewed.review.approvalFingerprint})).status,'transaction_committed');
        await finiteChecks(day,guidedId);
        const approvals=restorationApprovals;
        for(const [j,date] of step.dates.entries())train(date,'independent-guided-strength-'+i+'-'+j,{restoring:i===1,trainingPlanId:guidedId});
        assert.deepEqual(w.finishedWorkouts.slice(0,before.finishedWorkouts.length),before.finishedWorkouts);
        assert.deepEqual(w.coachingReceipts.slice(0,before.coachingReceipts.length),before.coachingReceipts);
        guidedTransitions.push({action:step.action,sets:step.sets,actualWorkouts:3,restorationApprovals:restorationApprovals-approvals});
    }
    assert.equal(w.finishedWorkouts.length,24);
    assert.equal(w.coachingReceipts.reduce((n,r)=>n+r.sets.length,0),600);
    console.log('M3E_INDEPENDENT_GUIDED_STRENGTH',JSON.stringify({actualWorkouts:24,actualSets:600,weeklySets:w.plans[0].weeks.map(x=>x.audit.workingSets),guidedTransitions,exactStrengthRestoration:true,optimizeRefresh:true,explicitConsent:true}));

    // Rebuild the actual completed original H→S round after strength
    // recovery and both maintenance decisions, without inheriting history.
    const guidedBoundary=structuredClone(w),guidedSource=guidedBoundary.plans[0];
    const restartDay='2027-02-09',guidedRestartScreen=finiteOpen(restartDay);
    await guidedRestartScreen.read();await guidedRestartScreen.select(guidedId);
    const guidedRestart=await guidedRestartScreen.reviewReconstruction({workspaceRevision:w.revision,
        operation:'restart',restartScope:'original_round',calendar:{mode:'flexible'}});
    assert.equal(guidedRestart.status,'operation_review',JSON.stringify(guidedRestart).slice(0,6000));
    assert.equal(guidedRestart.proposal.transition.independentRecoveryMaintenanceDecisionsReplayed,4);
    const guidedCopy=guidedRestart.proposal.plan;
    assert.deepEqual(guidedCopy.weeks.map(x=>x.sessions),guidedSource.weeks.slice(0,4).map(x=>x.sessions));
    assert.deepEqual(guidedCopy.weeks.map(x=>x.audit),guidedSource.weeks.slice(0,4).map(x=>x.audit));
    assert.equal((await guidedRestartScreen.acceptPlanSettings({accepted:true,fingerprint:guidedRestart.approvalFingerprint})).status,'transaction_committed');
    const guidedCommitted=structuredClone(w);w=JSON.parse(JSON.stringify(w));const guidedCold=finiteOpen(restartDay);await guidedCold.read();
    const guidedUndo=await guidedCold.readPlanUndo({workspaceRevision:w.revision});assert.equal(guidedUndo.status,'plan_undo_available');
    assert.equal((await guidedCold.undoPlanSettings({workspaceRevision:w.revision,operationId:guidedUndo.operationId,accepted:true})).status,'transaction_undone');
    assert.deepEqual(w.plans,guidedBoundary.plans);assert.deepEqual(w.finishedWorkouts,guidedBoundary.finishedWorkouts);
    assert.deepEqual(w.coachingReceipts,guidedBoundary.coachingReceipts);
    w=guidedCommitted;
    const guidedCopyDates=[['2027-02-09','2027-02-11','2027-02-13'],['2027-02-16','2027-02-18','2027-02-20'],
        ['2027-02-23','2027-02-25','2027-02-27'],['2027-03-02','2027-03-04','2027-03-06']];
    for(const [i,weekDates] of guidedCopyDates.entries())for(const [j,date] of weekDates.entries())
        train(date,'independent-guided-strength-copy-'+i+'-'+j,{first:i===0,trainingPlanId:guidedCopy.id});
    assert.deepEqual(w.plans[0],guidedSource);
    assert.deepEqual(w.finishedWorkouts.slice(0,24),guidedBoundary.finishedWorkouts);
    assert.deepEqual(w.coachingReceipts.slice(0,guidedBoundary.coachingReceipts.length),guidedBoundary.coachingReceipts);
    assert.equal(w.coachingReceipts.filter(x=>x.planId===guidedCopy.id).reduce((n,r)=>n+r.sets.length,0),336);
    console.log('M3E_INDEPENDENT_GUIDED_STRENGTH_RESTART',JSON.stringify({sourceWorkouts:24,sourceSets:600,
        actualCopiedWorkouts:12,actualCopiedSets:336,decisionsReplayed:4,sourcePreserved:true,coldUndo:true}));

    // Finite powerbuilding progression with a real taper in workload
    // and terminal effort. Keep the strength exposures and all custom
    // isolation slots rather than deleting productive movements.
    w=structuredClone(finiteInitial);
    const peakConstruction=structuredClone(finiteConstruction);
    const peakVisits=strengthVisits.map(v=>{
        const p=visitPrescription(catalog.find(x=>x.id===v.exerciseId),v.role,'peak',1,2);assert.ok(p,v.exerciseId);
        return {...v,requiredSets:2,minimumVisitSets:2,maximumSets:2,restSeconds:p.restSeconds};
    });
    peakConstruction.input.phases.push({...structuredClone(peakConstruction.input.phases[1]),id:'authored-peak',
        phase:'peak',weeks:2,visits:peakVisits,doseCurve:{entryPermille:500,exitPermille:500},minimumWorkingSets:48,maximumWorkingSets:48});
    const peakRequest={...finite,newPlanId:'independent-finite-peak',construction:peakConstruction};
    const noTaper=structuredClone(peakRequest);
    noTaper.construction.input.phases[2]={...noTaper.construction.input.phases[2],
        visits:peakVisits.map(v=>({...v,requiredSets:3,minimumVisitSets:3,maximumSets:3})),
        doseCurve:{entryPermille:750,exitPermille:750},minimumWorkingSets:72,maximumWorkingSets:72};
    assert.notEqual((await reviewPlanOperation(w,noTaper)).status,'operation_review');
    const peakReview=await reviewPlanOperation(w,peakRequest);
    assert.equal(peakReview.status,'operation_review',JSON.stringify(peakReview).slice(0,6000));
    const peakApplied=await applyPlanOperation(w,peakReview,{accepted:true,fingerprint:peakReview.approvalFingerprint});
    assert.equal(peakApplied.status,'operation_applied_for_persistence',JSON.stringify(peakApplied).slice(0,5000));w=peakApplied.workspace;
    const peakId=peakReview.proposal.plan.id;
    assert.deepEqual(w.plans[0].weeks.map(x=>x.audit.workingSets),[96,96,72,72,48,48]);
    const badTaper=structuredClone(w.plans[0]);badTaper.weeks.at(-1).sessions[0].exercises[0].prescription.rir=1;
    assert.equal(validPlannedCustomRows(badTaper),false);
    const badRoster=structuredClone(w.plans[0]);badRoster.weeks.at(-1).sessions[0].exercises.reverse();
    assert.equal(validPlannedCustomRows(badRoster),false);
    const peakDates=[...dates.slice(0,4),...copyDates.slice(0,2)];
    for(const [i,weekDates] of peakDates.entries()){
        if(i===4)await finiteChecks(weekDates[0],peakId);
        for(const [j,date] of weekDates.entries())train(date,'independent-finite-peak-'+i+'-'+j,{first:i===0,trainingPlanId:peakId});
    }
    assert.equal(w.finishedWorkouts.length,18);
    assert.equal(w.coachingReceipts.reduce((n,r)=>n+r.sets.length,0),432);
    assert.ok(w.plans[0].weeks.at(-1).sessions.every(s=>s.exercises.every(e=>e.prescription.rir>=4)));
    console.log('M3E_INDEPENDENT_FINITE_PEAK',JSON.stringify({actualWorkouts:18,actualSets:432,weeklySets:[96,96,72,72,48,48],
        terminalRirFloor:4,customIsolationRetained:true,noTaperRefused:true,forgedEffortRefused:true,forgedRosterRefused:true,optimizeRefresh:true}));
    const finitePeakBoundary=structuredClone(w);
    w=structuredClone(finiteInitial);
    const guidedPeak={...peakRequest,operation:'create_continuous',newPlanId:'independent-guided-peak',
        configuration:continuousPreset('guided',{volume:true,deload:true,phase:true}).configuration};
    const reviewedPeak=await reviewPlanOperation(w,guidedPeak);
    assert.equal(reviewedPeak.status,'operation_review',JSON.stringify(reviewedPeak).slice(0,6000));
    const appliedPeak=await applyPlanOperation(w,reviewedPeak,{accepted:true,fingerprint:reviewedPeak.approvalFingerprint});
    assert.equal(appliedPeak.status,'operation_applied_for_persistence',JSON.stringify(appliedPeak).slice(0,5000));w=appliedPeak.workspace;
    const guidedPeakId=reviewedPeak.proposal.plan.id;
    for(const [i,weekDates] of peakDates.entries())for(const [j,date] of weekDates.entries())
        train(date,'independent-guided-peak-'+i+'-'+j,{first:i===0,trainingPlanId:guidedPeakId});
    const peakBoundary=structuredClone(w),peakSource=peakBoundary.plans[0],exitDay=copyDates[2][0];
    const peakScreen=finiteOpen(exitDay);await peakScreen.read();await peakScreen.select(guidedPeakId);
    const exit=await peakScreen.reviewNextBlock({workspaceRevision:w.revision});
    assert.equal(exit.status,'renewal_review_ready',JSON.stringify(exit).slice(0,6000));assert.equal(exit.action,'review_next_phase');
    assert.equal(exit.mayAutoApply,false);
    const exitPlan=exit.review.proposal.plan;
    assert.deepEqual(exitPlan.weeks.map(x=>x.audit.workingSets),[96,96,72,72,48,48,96,96]);
    assert.deepEqual(exitPlan.weeks.slice(-2).map(x=>x.sessions),peakSource.weeks.slice(0,2).map(x=>x.sessions));
    const exactRequest=exit.review.proposal.transition.coachPhaseRequest;
    const badExit=structuredClone(exactRequest);badExit.construction.input.phases[0].visits[0].requiredSets=2;
    assert.notEqual((await reviewPlanOperation(w,badExit)).status,'operation_review');
    const missingPeakEvidence=structuredClone(w);missingPeakEvidence.finishedWorkouts.pop();
    assert.notEqual((await reviewPlanOperation(missingPeakEvidence,exactRequest)).status,'operation_review');
    assert.equal((await peakScreen.acceptPlanSettings({accepted:true,fingerprint:exit.review.approvalFingerprint})).status,'transaction_committed');
    await finiteChecks(exitDay,guidedPeakId);
    const exitCommitted=structuredClone(w);w=JSON.parse(JSON.stringify(w));const exitCold=finiteOpen(exitDay);await exitCold.read();
    const exitUndo=await exitCold.readPlanUndo({workspaceRevision:w.revision});assert.equal(exitUndo.status,'plan_undo_available');
    assert.equal((await exitCold.undoPlanSettings({workspaceRevision:w.revision,operationId:exitUndo.operationId,accepted:true})).status,'transaction_undone');
    assert.equal(w.plans[0].revision,exitCommitted.plans[0].revision+1);
    assert.equal(w.plans[0].revision,peakBoundary.plans[0].revision+2);
    assert.deepEqual(w.plans,peakBoundary.plans.map(p=>({...p,revision:p.revision+2})));
    assert.deepEqual(w.finishedWorkouts,peakBoundary.finishedWorkouts);
    assert.deepEqual(w.coachingReceipts,peakBoundary.coachingReceipts);
    w=exitCommitted;
    for(const [i,weekDates] of copyDates.slice(2).entries())for(const [j,date] of weekDates.entries())
        train(date,'independent-guided-peak-exit-'+i+'-'+j,{peakRestoring:i===0,trainingPlanId:guidedPeakId});
    assert.equal(peakRestorationApprovals,24);
    assert.equal(w.finishedWorkouts.length,24);assert.equal(w.coachingReceipts.reduce((n,r)=>n+r.sets.length,0),624);
    assert.deepEqual(w.finishedWorkouts.slice(0,18),peakBoundary.finishedWorkouts);
    assert.deepEqual(w.coachingReceipts.slice(0,peakBoundary.coachingReceipts.length),peakBoundary.coachingReceipts);
    console.log('M3E_INDEPENDENT_GUIDED_PEAK_EXIT',JSON.stringify({actualWorkouts:24,actualSets:624,weeklySets:[96,96,72,72,48,48,96,96],
        actualPeakEvidence:true,originalProductiveDoseRestored:true,explicitConsent:true,alteredTemplateRefused:true,missingActualRefused:true,optimizeRefresh:true,coldUndo:true,
        peakRestorationApprovals,prePeakStrengthCapacity:true,forgedLoadApprovalRefused:true}));
    // Full phase decision replay: a two-week reviewed block is one
    // decision, not two maintenance renewals. Reject a forged fingerprint.
    const afterPeakExit=structuredClone(w),adaptivePeakSource=afterPeakExit.plans[0],phaseRestartDate='2027-02-09';
    const phaseRestartRequest={operation:'restart',sourcePlanId:guidedPeakId,expectedWorkspaceRevision:w.revision,
        expectedPlanRevision:adaptivePeakSource.revision,targetPolicyVersion:adaptivePeakSource.policyVersion,
        newPlanId:'independent-guided-peak-restart-probe',calendar:{mode:'flexible'},restartScope:'original_round'};
    const forgedPhase=structuredClone(w);forgedPhase.plans[0].weeks[6].coachPhaseDecision.nativeReplay.templateFingerprint='0'.repeat(64);
    assert.notEqual((await reviewPlanOperation(forgedPhase,phaseRestartRequest)).status,'operation_review');
    const phaseRestartScreen=finiteOpen(phaseRestartDate);await phaseRestartScreen.read();await phaseRestartScreen.select(guidedPeakId);
    const phaseRestart=await phaseRestartScreen.reviewReconstruction({workspaceRevision:w.revision,operation:'restart',
        restartScope:'original_round',calendar:{mode:'flexible'}});
    assert.equal(phaseRestart.status,'operation_review',JSON.stringify(phaseRestart).slice(0,6000));
    assert.equal(phaseRestart.proposal.transition.independentPhaseDecisionsReplayed,1);
    assert.equal(phaseRestart.proposal.transition.independentRecoveryMaintenanceDecisionsReplayed,0);
    const phaseCopy=phaseRestart.proposal.plan;
    assert.deepEqual(phaseCopy.weeks.map(x=>x.sessions),adaptivePeakSource.weeks.slice(0,6).map(x=>x.sessions));
    assert.deepEqual(phaseCopy.weeks.map(x=>x.audit),adaptivePeakSource.weeks.slice(0,6).map(x=>x.audit));
    assert.ok(phaseCopy.weeks.every(x=>x.status==='planned'&&!x.coachPhaseDecision));
    assert.equal((await phaseRestartScreen.acceptPlanSettings({accepted:true,fingerprint:phaseRestart.approvalFingerprint})).status,'transaction_committed');
    const phaseRestartCommitted=structuredClone(w);w=JSON.parse(JSON.stringify(w));const phaseCold=finiteOpen(phaseRestartDate);await phaseCold.read();
    const phaseUndo=await phaseCold.readPlanUndo({workspaceRevision:w.revision});assert.equal(phaseUndo.status,'plan_undo_available');
    assert.equal((await phaseCold.undoPlanSettings({workspaceRevision:w.revision,operationId:phaseUndo.operationId,accepted:true})).status,'transaction_undone');
    assert.deepEqual(w.plans,afterPeakExit.plans);assert.deepEqual(w.finishedWorkouts,afterPeakExit.finishedWorkouts);
    assert.deepEqual(w.coachingReceipts,afterPeakExit.coachingReceipts);
    w=phaseRestartCommitted;
    const peakCopyDates=[...guidedCopyDates,['2027-03-09','2027-03-11','2027-03-13'],['2027-03-16','2027-03-18','2027-03-20']];
    for(const [i,weekDates] of peakCopyDates.entries()){
        if(i===4)await finiteChecks(weekDates[0],phaseCopy.id);
        for(const [j,date] of weekDates.entries())train(date,'independent-guided-peak-restart-'+i+'-'+j,{first:i===0,trainingPlanId:phaseCopy.id});
    }
    assert.equal(w.finishedWorkouts.length,42);
    assert.equal(w.coachingReceipts.filter(x=>x.planId===phaseCopy.id).reduce((n,r)=>n+r.sets.length,0),432);
    assert.deepEqual(w.plans[0],adaptivePeakSource);assert.deepEqual(w.finishedWorkouts.slice(0,24),afterPeakExit.finishedWorkouts);
    assert.deepEqual(w.coachingReceipts.slice(0,afterPeakExit.coachingReceipts.length),afterPeakExit.coachingReceipts);
    console.log('M3E_INDEPENDENT_GUIDED_PEAK_RESTART',JSON.stringify({sourceWorkouts:24,sourceSets:624,
        actualCopyWorkouts:18,actualCopySets:432,phaseDecisionsReplayed:1,forgedPhaseRefused:true,coldUndo:true,sourcePreserved:true}));
    // Separate finite peak restart and duplicate; no actual history or
    // authority transfers to either new program, including its taper.
    const peakCopies=[];
    for(const operation of ['restart','duplicate']){
        w=structuredClone(finitePeakBoundary);const screen=finiteOpen(phaseRestartDate);await screen.read();await screen.select(peakId);
        const reviewed=await screen.reviewReconstruction({workspaceRevision:w.revision,operation,calendar:{mode:'flexible'}});
        assert.equal(reviewed.status,'operation_review',JSON.stringify({operation,reviewed}).slice(0,6000));
        const copy=reviewed.proposal.plan;
        assert.deepEqual(copy.weeks.map(x=>x.sessions),finitePeakBoundary.plans[0].weeks.map(x=>x.sessions));
        assert.deepEqual(copy.weeks.map(x=>x.audit),finitePeakBoundary.plans[0].weeks.map(x=>x.audit));
        assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:reviewed.approvalFingerprint})).status,'transaction_committed');
        const committed=structuredClone(w);w=JSON.parse(JSON.stringify(w));const cold=finiteOpen(phaseRestartDate);await cold.read();
        const undo=await cold.readPlanUndo({workspaceRevision:w.revision});assert.equal(undo.status,'plan_undo_available');
        assert.equal((await cold.undoPlanSettings({workspaceRevision:w.revision,operationId:undo.operationId,accepted:true})).status,'transaction_undone');
        assert.deepEqual(w.plans,finitePeakBoundary.plans);assert.deepEqual(w.finishedWorkouts,finitePeakBoundary.finishedWorkouts);
        assert.deepEqual(w.coachingReceipts,finitePeakBoundary.coachingReceipts);
        w=committed;
        for(const [i,weekDates] of peakCopyDates.entries()){
            if(i===4)await finiteChecks(weekDates[0],copy.id);
            for(const [j,date] of weekDates.entries())train(date,'independent-finite-peak-'+operation+'-'+i+'-'+j,{first:i===0,trainingPlanId:copy.id});
        }
        assert.equal(w.finishedWorkouts.length,36);
        assert.equal(w.coachingReceipts.filter(x=>x.planId===copy.id).reduce((n,r)=>n+r.sets.length,0),432);
        assert.deepEqual(w.plans[0],finitePeakBoundary.plans[0]);assert.deepEqual(w.finishedWorkouts.slice(0,18),finitePeakBoundary.finishedWorkouts);
        assert.deepEqual(w.coachingReceipts.slice(0,finitePeakBoundary.coachingReceipts.length),finitePeakBoundary.coachingReceipts);
        peakCopies.push({operation,actualWorkouts:18,actualSets:432,coldUndo:true,sourcePreserved:true});
    }
    console.log('M3E_INDEPENDENT_FINITE_PEAK_COPY',JSON.stringify({sourceWorkouts:18,sourceSets:432,
        copiedWorkouts:36,copiedSets:864,peakCopies,optimizeRefresh:true}));
    // Full second reviewed H→S→P→H rotation. Each boundary is based
    // on fresh executed observations, and every previous decision is
    // independently replayed before the next phase can be approved.
    w=structuredClone(afterPeakExit);
    const recurrent=[];
    for(const [index,step] of [
        {phase:'strength_accumulation',sets:72,dates:peakCopyDates.slice(0,2)},
        {phase:'peak',sets:48,dates:peakCopyDates.slice(2,4)},
        {phase:'hypertrophy_accumulation',sets:96,dates:peakCopyDates.slice(4,6)}].entries()){
        const before=structuredClone(w),day=step.dates[0][0],screen=finiteOpen(day);
        await screen.read();await screen.select(guidedPeakId);
        const reviewed=await screen.reviewNextBlock({workspaceRevision:w.revision});
        assert.equal(reviewed.status,'renewal_review_ready',JSON.stringify({index,reviewed}).slice(0,6000));
        assert.equal(reviewed.action,'review_next_phase');assert.equal(reviewed.mayAutoApply,false);
        const proposed=reviewed.review.proposal.plan.weeks.slice(-2);
        assert.ok(proposed.every(w=>w.phase===step.phase&&w.audit.workingSets===step.sets));
        const forgedHistory=structuredClone(w);
        forgedHistory.plans[0].weeks[6].coachPhaseDecision.nativeReplay.templateFingerprint='0'.repeat(64);
        assert.notEqual((await reviewPlanOperation(forgedHistory,reviewed.review.proposal.transition.coachPhaseRequest)).status,'operation_review');
        assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:reviewed.review.approvalFingerprint})).status,'transaction_committed');
        await finiteChecks(day,guidedPeakId);
        const committed=structuredClone(w);w=JSON.parse(JSON.stringify(w));
        const cold=finiteOpen(day);await cold.read();
        const undo=await cold.readPlanUndo({workspaceRevision:w.revision});
        assert.equal(undo.status,'plan_undo_available');
        assert.equal((await cold.undoPlanSettings({workspaceRevision:w.revision,operationId:undo.operationId,accepted:true})).status,'transaction_undone');
        assert.deepEqual(w.plans,before.plans.map(p=>({...p,revision:p.revision+2})));
        assert.deepEqual(w.finishedWorkouts,before.finishedWorkouts);
        assert.deepEqual(w.coachingReceipts,before.coachingReceipts);
        w=committed;
        const priorApprovals=peakRestorationApprovals;
        for(const [i,weekDates] of step.dates.entries())for(const [j,date] of weekDates.entries())
            train(date,'independent-recurrent-phase-'+index+'-'+i+'-'+j,{peakRestoring:step.phase==='hypertrophy_accumulation'&&i===0,trainingPlanId:guidedPeakId});
        assert.deepEqual(w.finishedWorkouts.slice(0,before.finishedWorkouts.length),before.finishedWorkouts);
        assert.deepEqual(w.coachingReceipts.slice(0,before.coachingReceipts.length),before.coachingReceipts);
        const approvals=peakRestorationApprovals-priorApprovals;
        assert.equal(approvals,step.phase==='hypertrophy_accumulation'?24:0);
        recurrent.push({phase:step.phase,workingSets:step.sets,actualWorkouts:6,priorDecisionForgeryRefused:true,
            restorationApprovals:approvals,exactPrePeakCapacity:true,coldUndo:true});
    }
    assert.equal(peakRestorationApprovals,48);
    assert.equal(w.finishedWorkouts.length,42);assert.equal(w.coachingReceipts.reduce((n,r)=>n+r.sets.length,0),1056);
    assert.equal(w.plans[0].weeks.filter(w=>w.coachPhaseDecision).length,4);
    console.log('M3E_INDEPENDENT_RECURRENT_PHASE_ROTATION',JSON.stringify({actualWorkouts:42,actualSets:1056,
        weeklySets:w.plans[0].weeks.map(w=>w.audit.workingSets),phaseDecisions:4,recurrent,
        actualEvidence:true,exactAuthoredProgramming:true,explicitConsent:true,optimizeRefresh:true}));
    // Separate branch from the first accepted peak exit. Actual hard
    // misses in both resumed hypertrophy weeks trigger reviewed recovery,
    // exact productive restoration and a fresh evidence bridge before S.
    w=structuredClone(exitCommitted);
    const previousPeakApprovals=peakRestorationApprovals;
    for(const [i,weekDates] of copyDates.slice(2).entries())for(const [j,date] of weekDates.entries())
        train(date,'independent-rotation-recovery-trigger-'+i+'-'+j,{peakRestoring:i===0,miss:true,trainingPlanId:guidedPeakId});
    assert.equal(peakRestorationApprovals-previousPeakApprovals,24);
    const recoveryRotation=[];
    for(const [index,step] of [
        {action:'review_recovery_week',sets:48,dates:peakCopyDates[0]},
        {action:'review_productive_restoration',sets:96,dates:peakCopyDates[1]},
        {action:'review_evidence_maintenance',sets:96,dates:peakCopyDates[2]}].entries()){
        const before=structuredClone(w),day=step.dates[0],screen=finiteOpen(day);
        await screen.read();await screen.select(guidedPeakId);
        const reviewed=await screen.reviewNextBlock({workspaceRevision:w.revision});
        assert.equal(reviewed.status,'renewal_review_ready',JSON.stringify({step,reviewed}).slice(0,6000));
        assert.equal(reviewed.action,step.action);assert.equal(reviewed.mayAutoApply,false);
        const proposed=reviewed.review.proposal.plan.weeks.at(-1);
        assert.equal(proposed.audit.workingSets,step.sets);
        assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:reviewed.review.approvalFingerprint})).status,'transaction_committed');
        await finiteChecks(day,guidedPeakId);
        const committed=structuredClone(w);w=JSON.parse(JSON.stringify(w));
        const cold=finiteOpen(day);await cold.read();
        const undo=await cold.readPlanUndo({workspaceRevision:w.revision});assert.equal(undo.status,'plan_undo_available');
        assert.equal((await cold.undoPlanSettings({workspaceRevision:w.revision,operationId:undo.operationId,accepted:true})).status,'transaction_undone');
        assert.deepEqual(w.plans,before.plans.map(p=>({...p,revision:p.revision+2})));
        assert.deepEqual(w.finishedWorkouts,before.finishedWorkouts);
        assert.deepEqual(w.coachingReceipts,before.coachingReceipts);
        w=committed;
        const priorApprovals=restorationApprovals;
        for(const [j,date] of step.dates.entries())train(date,'independent-rotation-recovery-'+index+'-'+j,{restoring:index===1,trainingPlanId:guidedPeakId});
        assert.equal(restorationApprovals-priorApprovals,index===1?24:0);
        recoveryRotation.push({action:step.action,sets:step.sets,workouts:3,coldUndo:true,optimizeRefresh:true});
    }
    const beforePhase=structuredClone(w),day=peakCopyDates[3][0],recoveryPhaseScreen=finiteOpen(day);
    await recoveryPhaseScreen.read();await recoveryPhaseScreen.select(guidedPeakId);
    const reviewed=await recoveryPhaseScreen.reviewNextBlock({workspaceRevision:w.revision});
    assert.equal(reviewed.status,'renewal_review_ready',JSON.stringify(reviewed).slice(0,6000));
    assert.equal(reviewed.action,'review_next_phase');assert.equal(reviewed.mayAutoApply,false);
    assert.deepEqual(reviewed.review.proposal.plan.weeks.slice(-2).map(x=>x.sessions),beforePhase.plans[0].weeks.slice(2,4).map(x=>x.sessions));
    const nextRequest=reviewed.review.proposal.transition.coachPhaseRequest;
    for(const index of [8,9,10]){
        const forged=structuredClone(w),changed=forged.plans[0].weeks[index];
        if(changed.coachRecoveryDecision)changed.coachRecoveryDecision.nativeReplay.constraintsFingerprint='0'.repeat(64);
        else changed.coachMaintenanceDecision.templateFingerprint='0'.repeat(64);
        assert.notEqual((await reviewPlanOperation(forged,nextRequest)).status,'operation_review');
    }
    assert.equal((await recoveryPhaseScreen.acceptPlanSettings({accepted:true,fingerprint:reviewed.review.approvalFingerprint})).status,'transaction_committed');
    await finiteChecks(day,guidedPeakId);
    for(const [i,weekDates] of peakCopyDates.slice(3,5).entries())for(const [j,date] of weekDates.entries())
        train(date,'independent-rotation-recovery-strength-'+i+'-'+j,{trainingPlanId:guidedPeakId});
    assert.equal(w.finishedWorkouts.length,39);assert.equal(w.coachingReceipts.reduce((n,r)=>n+r.sets.length,0),1008);
    assert.deepEqual(w.finishedWorkouts.slice(0,beforePhase.finishedWorkouts.length),beforePhase.finishedWorkouts);
    assert.deepEqual(w.coachingReceipts.slice(0,beforePhase.coachingReceipts.length),beforePhase.coachingReceipts);
    console.log('M3E_INDEPENDENT_ROTATION_WITH_RECOVERY',JSON.stringify({actualWorkouts:39,actualSets:1008,
        weeklySets:w.plans[0].weeks.map(x=>x.audit.workingSets),phaseDecisions:2,recoveryRotation,
        restoredThenAdvanced:true,forgedInterludeRefused:true,explicitConsent:true,optimizeRefresh:true}));
    // Mixed history must remain replayable through another complete peak
    // and return, not just the first phase following a recovery.
    const mixedApprovals=peakRestorationApprovals,secondMixedDates=[
        peakCopyDates[5],['2027-03-23','2027-03-25','2027-03-27'],
        ['2027-03-30','2027-04-01','2027-04-03'],['2027-04-06','2027-04-08','2027-04-10']];
    for(const [index,step] of [
        {phase:'peak',sets:48,dates:secondMixedDates.slice(0,2)},
        {phase:'hypertrophy_accumulation',sets:96,dates:secondMixedDates.slice(2)}].entries()){
        const before=structuredClone(w),day=step.dates[0][0],screen=finiteOpen(day);
        await screen.read();await screen.select(guidedPeakId);
        const next=await screen.reviewNextBlock({workspaceRevision:w.revision});
        assert.equal(next.status,'renewal_review_ready',JSON.stringify({step,next}).slice(0,6000));
        assert.equal(next.action,'review_next_phase');assert.equal(next.mayAutoApply,false);
        const original=step.phase==='peak'?before.plans[0].weeks.slice(4,6):before.plans[0].weeks.slice(0,2);
        assert.deepEqual(next.review.proposal.plan.weeks.slice(-2).map(x=>x.sessions),original.map(x=>x.sessions));
        assert.ok(next.review.proposal.plan.weeks.slice(-2).every(x=>x.audit.workingSets===step.sets));
        assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:next.review.approvalFingerprint})).status,'transaction_committed');
        await finiteChecks(day,guidedPeakId);
        const committed=structuredClone(w);
        // Direct Optimize and Refresh must not certify a newer phase if
        // an earlier recovery's native decision fingerprint was altered.
        for(const operation of ['optimize','refresh']){
            w=structuredClone(committed);
            w.plans[0].weeks[8].coachRecoveryDecision.nativeReplay.constraintsFingerprint='0'.repeat(64);
            const forged=finiteOpen(day);await forged.read();await forged.select(guidedPeakId);
            const rejected=await forged.reviewReconstruction({workspaceRevision:w.revision,operation});
            assert.notEqual(rejected.status,'operation_unchanged',operation);
            assert.notEqual(rejected.status,'operation_review',operation);
        }
        w=JSON.parse(JSON.stringify(committed));const cold=finiteOpen(day);await cold.read();
        const undo=await cold.readPlanUndo({workspaceRevision:w.revision});assert.equal(undo.status,'plan_undo_available');
        assert.equal((await cold.undoPlanSettings({workspaceRevision:w.revision,operationId:undo.operationId,accepted:true})).status,'transaction_undone');
        assert.deepEqual(w.plans,before.plans.map(p=>({...p,revision:p.revision+2})));
        assert.deepEqual(w.finishedWorkouts,before.finishedWorkouts);
        assert.deepEqual(w.coachingReceipts,before.coachingReceipts);
        w=committed;
        for(const [i,weekDates] of step.dates.entries())for(const [j,date] of weekDates.entries())
            train(date,'independent-mixed-recurrent-'+index+'-'+i+'-'+j,{peakRestoring:index===1&&i===0,trainingPlanId:guidedPeakId});
        assert.deepEqual(w.finishedWorkouts.slice(0,before.finishedWorkouts.length),before.finishedWorkouts);
        assert.deepEqual(w.coachingReceipts.slice(0,before.coachingReceipts.length),before.coachingReceipts);
    }
    assert.equal(peakRestorationApprovals-mixedApprovals,24);
    assert.equal(w.finishedWorkouts.length,51);assert.equal(w.coachingReceipts.reduce((n,r)=>n+r.sets.length,0),1296);
    assert.equal(w.plans[0].weeks.filter(x=>x.coachPhaseDecision).length,4);
    assert.equal(w.plans[0].weeks.filter(x=>x.coachRecoveryDecision||x.coachMaintenanceDecision).length,3);
    const mixedBoundary=structuredClone(w),mixedSource=mixedBoundary.plans[0],mixedRestartDay='2027-04-13';
    const mixedRequest={operation:'restart',sourcePlanId:guidedPeakId,expectedWorkspaceRevision:w.revision,
        expectedPlanRevision:mixedSource.revision,targetPolicyVersion:mixedSource.policyVersion,
        newPlanId:'independent-mixed-restart-probe',calendar:{mode:'flexible'},restartScope:'original_round'};
    for(const i of [6,8,9,10,11,13,15]){
        const forged=structuredClone(w),x=forged.plans[0].weeks[i];
        if(x.coachPhaseDecision)x.coachPhaseDecision.nativeReplay.templateFingerprint='0'.repeat(64);
        else if(x.coachRecoveryDecision)x.coachRecoveryDecision.nativeReplay.constraintsFingerprint='0'.repeat(64);
        else x.coachMaintenanceDecision.templateFingerprint='0'.repeat(64);
        assert.notEqual((await reviewPlanOperation(forged,mixedRequest)).status,'operation_review',String(i));
    }
    const mixedRestartScreen=finiteOpen(mixedRestartDay);await mixedRestartScreen.read();await mixedRestartScreen.select(guidedPeakId);
    const mixedRestart=await mixedRestartScreen.reviewReconstruction({workspaceRevision:w.revision,operation:'restart',
        restartScope:'original_round',calendar:{mode:'flexible'}});
    assert.equal(mixedRestart.status,'operation_review',JSON.stringify(mixedRestart).slice(0,6000));
    assert.equal(mixedRestart.proposal.transition.independentPhaseDecisionsReplayed,4);
    assert.equal(mixedRestart.proposal.transition.independentRecoveryMaintenanceDecisionsReplayed,3);
    const mixedCopy=mixedRestart.proposal.plan;
    assert.deepEqual(mixedCopy.weeks.map(x=>x.sessions),mixedSource.weeks.slice(0,6).map(x=>x.sessions));
    assert.deepEqual(mixedCopy.weeks.map(x=>x.audit),mixedSource.weeks.slice(0,6).map(x=>x.audit));
    assert.ok(mixedCopy.weeks.every(x=>x.status==='planned'&&!x.coachPhaseDecision&&!x.coachRecoveryDecision&&!x.coachMaintenanceDecision));
    assert.equal((await mixedRestartScreen.acceptPlanSettings({accepted:true,fingerprint:mixedRestart.approvalFingerprint})).status,'transaction_committed');
    const mixedCommitted=structuredClone(w);w=JSON.parse(JSON.stringify(w));const mixedCold=finiteOpen(mixedRestartDay);await mixedCold.read();
    const mixedUndo=await mixedCold.readPlanUndo({workspaceRevision:w.revision});assert.equal(mixedUndo.status,'plan_undo_available');
    assert.equal((await mixedCold.undoPlanSettings({workspaceRevision:w.revision,operationId:mixedUndo.operationId,accepted:true})).status,'transaction_undone');
    assert.deepEqual(w.plans,mixedBoundary.plans);assert.deepEqual(w.finishedWorkouts,mixedBoundary.finishedWorkouts);
    assert.deepEqual(w.coachingReceipts,mixedBoundary.coachingReceipts);
    w=mixedCommitted;
    for(let i=0;i<6;i++){
        const weekDates=[0,2,4].map(offset=>new Date(Date.parse(mixedRestartDay+'T12:00Z')+(i*7+offset)*86400000).toISOString().slice(0,10));
        if(i===4)await finiteChecks(weekDates[0],mixedCopy.id);
        for(const [j,date] of weekDates.entries())train(date,'independent-mixed-original-copy-'+i+'-'+j,{first:i===0,trainingPlanId:mixedCopy.id});
    }
    assert.equal(w.finishedWorkouts.length,69);
    assert.equal(w.coachingReceipts.filter(x=>x.planId===mixedCopy.id).reduce((n,r)=>n+r.sets.length,0),432);
    assert.deepEqual(w.plans[0],mixedSource);assert.deepEqual(w.finishedWorkouts.slice(0,51),mixedBoundary.finishedWorkouts);
    assert.deepEqual(w.coachingReceipts.slice(0,mixedBoundary.coachingReceipts.length),mixedBoundary.coachingReceipts);
    console.log('M3E_INDEPENDENT_MIXED_RECURRENT_RESTART',JSON.stringify({actualSourceWorkouts:51,actualSourceSets:1296,
        weeklySets:mixedSource.weeks.map(x=>x.audit.workingSets),phaseDecisions:4,recoveryMaintenanceDecisions:3,
        secondPeakApprovals:24,actualCopiedWorkouts:18,actualCopiedSets:432,forgedAllDecisionsRefused:true,
        forgedEarlierOptimizeRefreshRefused:true,coldUndo:true,sourcePreserved:true}));
});
