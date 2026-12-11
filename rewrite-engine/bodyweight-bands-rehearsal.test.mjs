import test from 'node:test';
import assert from 'node:assert/strict';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {floorGluteBridgeDefinition} from './catalog-revision.mjs';
import {bodyweightBandsMovementMode,bodyweightBandsStarterAudit} from './bodyweight-bands-starter.mjs';
import {normalizeBuilderChoices} from './browser-builder-choices.mjs';
import {reviewPlanOperation,applyPlanOperation,restoreSavedConstruction,fingerprint} from './plan-operations.mjs';
import {reviewGymRegistryUpdate,applyGymRegistryUpdate,reviewGymBinding} from './gym-registry.mjs';
import {calendarToday} from './training-calendar.mjs';
import {startScheduledWorkout,applyScheduledWorkoutEvent} from './scheduled-workout.mjs';
import {restoreWorkout,workoutReceipts} from './session-runtime.mjs';

// This is a detached proposed-runtime rehearsal, never a release
// or permission to activate the original gallery seed.
test('detached expanded catalog constructs and executes actual mixed bodyweight and band week',{skip:process.env.PURSUIT_EXPANDED_CATALOG_REHEARSAL!=='1'},async()=>{
    const def=floorGluteBridgeDefinition();
    assert.deepEqual(EXERCISES.at(-1),def,'actual imported canonical catalog must contain the exact proposed suffix');
    const canonical=await fingerprint(EXERCISES);
    const audit=bodyweightBandsStarterAudit(EXERCISES);assert.ok(audit?.floorBridgeAvailable);
    const defsById=new Map(EXERCISES.map(e=>[e.id,e])),usable=ex=>!!bodyweightBandsMovementMode(ex);
    const floor={has:id=>bodyweightBandsMovementMode(defsById.get(id))==='bodyweight'};
    const band={has:id=>bodyweightBandsMovementMode(defsById.get(id))==='external_load'};
    const {excludedExerciseIds}=audit;
    const q={name:'Bodyweight & Bands',operation:'create_program',goal:'manual',experience:'novice',volumeApproach:'balanced',
        split:'full_body',count:3,minutes:90,barbellCap:0,automaticPairing:'none',strengthStyle:'top_backoff',
        equipment:['bands'],musclePriorities:{},allowBodyweight:true,allowTricepsOnLower:false,allowSupersets:false,
        includeWarmups:true,liveAdjustmentEnabled:false,adaptiveRestEnabled:false,excludedExerciseIds,
        phases:[{phase:'hypertrophy_accumulation',weeks:4}],anchors:[]};
    const normalized=normalizeBuilderChoices(q);
    assert.equal(normalized.status,'builder_ready');
    const initial={revision:0,plans:[],history:[{id:'unrelated-archived-fixture'}]},initialBytes=structuredClone(initial);
    const construction={kind:'automatic',preferences:normalized.preferences,input:{...normalized.input,catalog:EXERCISES}};
    const request={operation:'create_program',expectedWorkspaceRevision:initial.revision,targetPolicyVersion:'rewrite-v1',
        newPlanId:'detached-bands',preferences:normalized.preferences,construction,calendar:normalized.calendar,recordConstructionRecipe:true};
    const reviewed=await reviewPlanOperation(initial,request);
    assert.equal(reviewed.status,'operation_review',JSON.stringify({reason:reviewed.reason,detail:reviewed.detail}).slice(0,8000));
    assert.deepEqual(initial,initialBytes);
    const applied=await applyPlanOperation(initial,reviewed,{accepted:true,fingerprint:reviewed.approvalFingerprint});
    assert.equal(applied.status,'operation_applied_for_persistence');
    let w=applied.workspace;
    const saved=structuredClone(w.plans[0]),weeks=saved.weeks,defs=new Map(EXERCISES.map(e=>[e.id,e]));
    assert.deepEqual(weeks.map(x=>x.audit.workingSets),[62,62,64,65]);
    assert.ok(weeks.every(x=>x.audit.status==='pass'&&x.sessions.length===3&&x.audit.days.every(d=>d.seconds<=5400)));
    const roster=weeks.flatMap(x=>x.sessions.flatMap(s=>s.exercises));
    assert.ok(roster.every(e=>e.sets>=2&&usable(defs.get(e.exerciseId))&&e.prescription.loadingMode===(floor.has(e.exerciseId)?'bodyweight':'external_load')));
    assert.ok(roster.some(e=>e.exerciseId===def.id)&&roster.some(e=>band.has(e.exerciseId)));
    const savedRecipe=await restoreSavedConstruction(saved,EXERCISES);
    assert.equal(savedRecipe.status,'saved_construction_ready');
    const beforeReconstruction=structuredClone(w);
    for(const operation of ['optimize','refresh']){
        const result=await reviewPlanOperation(w,{operation,expectedWorkspaceRevision:w.revision,sourcePlanId:saved.id,
            expectedPlanRevision:saved.revision,targetPolicyVersion:saved.policyVersion,construction:savedRecipe.construction,
            scopeWeekIds:weeks.map(x=>x.id),recordConstructionRecipe:true});
        assert.equal(result.status,'operation_unchanged',JSON.stringify(result));
        assert.equal(result.evidence?.kind,'saved_automatic_recipe_reconstructed');
        assert.equal(result.evidence?.workingSets,253);
    }
    assert.deepEqual(w,beforeReconstruction);
    const ids=[...new Set(roster.map(e=>e.exerciseId))];
    const stockFor=id=>floor.has(id)?'zero':'bands';
    const gym={id:'home',label:'Synthetic home setup',active:true,equipment:['bodyweight','bands'],
        stocks:[{id:'zero',label:'No external load',inventory:{kind:'exact',unit:'lb',loads:[0]}},
            {id:'bands',label:'Synthetic nominal band resistance',inventory:{kind:'exact',unit:'lb',loads:[10,20,30]}}],
        movements:ids.map(id=>({exerciseId:id,defaultId:'setup:'+id,variants:[
            {id:'setup:'+id,label:'Registered '+id,stockId:stockFor(id),active:true,attachments:['none'],defaultAttachmentId:'none'}]}))};
    const gr={operationId:'bands-register',expectedWorkspaceRevision:w.revision,expectedRegistryRevision:0,gyms:[gym],defaultGymId:'home'};
    const grReview=await reviewGymRegistryUpdate(w,gr);assert.equal(grReview.status,'gym_registry_review');
    const registered=await applyGymRegistryUpdate(w,{request:gr,review:grReview,approval:{accepted:true,fingerprint:grReview.approvalFingerprint}});
    assert.equal(registered.status,'gym_registry_update_ready');w=registered.workspace;
    let performed=0,bodyRows=0,bandRows=0,bridgeRows=0,receiptCount=0;const actualDays=[];
    for(let i=0;i<3;i++){
        const p=w.plans[0],day=weeks[0].sessions[i],date='2026-12-0'+(1+2*i),next=calendarToday(p,date).next;
        assert.equal(next.dayId,day.dayId);
        const equipment=day.exercises.map(e=>{
            const b=reviewGymBinding(w,{slotId:e.slotId,exerciseId:e.exerciseId,gymId:'home',equipmentInstanceId:'setup:'+e.exerciseId,attachmentId:'none'});
            assert.equal(b.status,'gym_binding_ready',JSON.stringify(b));
            assert.deepEqual(b.binding.inventory.loads,floor.has(e.exerciseId)?[0]:[10,20,30]);
            return {...b.binding,calibrationLoad:floor.has(e.exerciseId)?0:20};
        });
        const start={expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,planId:p.id,sessionId:next.id,
            workoutId:'bands-fixture-'+i,today:date,issuedAt:Date.parse(date+'T15:00:00Z'),equipment};
        const before=structuredClone(w);
        const missing=structuredClone(start);missing.equipment.pop();
        assert.notEqual(startScheduledWorkout(w,missing).status,'training_ready');
        const invalid=structuredClone(start);invalid.equipment[0].inventory.loads=[99];invalid.equipment[0].calibrationLoad=99;
        assert.notEqual(startScheduledWorkout(w,invalid).status,'training_ready');
        assert.deepEqual(w,before);
        if(i===0){
            const bw=day.exercises.find(e=>floor.has(e.exerciseId)),bd=day.exercises.find(e=>!floor.has(e.exerciseId));
            assert.ok(bw&&bd);
            for(const [slotId,load] of [[bw.slotId,10],[bd.slotId,0],[bd.slotId,25]]){
                const altered=structuredClone(start);altered.equipment.find(b=>b.slotId===slotId).calibrationLoad=load;
                const refused=startScheduledWorkout(w,altered);
                assert.notEqual(refused.status,'training_ready',JSON.stringify(refused));
                if(slotId===bw.slotId)assert.equal(refused.reason,'BODYWEIGHT_ZERO_ADDED_LOAD_REQUIRED');
            }
            assert.deepEqual(w,before);
            console.log('M3E_SCHEDULED_MIXED_CALIBRATION_BOUNDARY',JSON.stringify({actualPlan:true,positiveBodyweightRefused:true,zeroBandRefused:true,unregisteredBandRefused:true,immutable:true}));
        }
        const issued=startScheduledWorkout(w,start);
        assert.equal(issued.status,'training_ready',JSON.stringify({reason:issued.reason,detail:issued.detail}).slice(0,6000));
        w=issued.workspace;
        const active=w.activeWorkout,working=active.rows.filter(r=>r.kind==='working');
        assert.equal(working.length,day.exercises.reduce((n,e)=>n+e.sets,0));
        assert.ok(working.every(r=>r.identity.gymId==='home'&&r.identity.equipmentInstanceId==='setup:'+r.identity.exerciseId&&
            r.issuedTarget.load===(floor.has(r.identity.exerciseId)?0:20)));
        assert.equal(restoreWorkout(JSON.parse(JSON.stringify(active))).status,'session_ready');
        const act=(type,extra={})=>{
            const s=w.activeWorkout;
            const r=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today:date,event:{
                id:s.workoutId+':'+(s.revision+1),workoutId:s.workoutId,type,expectedRevision:s.revision,at:s.lastEventAt+1000,...extra}});
            assert.equal(r.status,'training_ready',JSON.stringify({reason:r.reason,detail:r.detail}).slice(0,6000));w=r.workspace;
        };
        for(const row of active.rows){
            act('complete',{rowId:row.id,actual:{load:row.issuedTarget.load,reps:row.issuedTarget.reps,rir:row.issuedTarget.rir,unit:'lb'}});
            if(row.kind==='working'){
                performed++;if(floor.has(row.identity.exerciseId))bodyRows++;else bandRows++;
                if(row.identity.exerciseId===def.id)bridgeRows++;
            }
        }
        act('finish');
        const finished=w.finishedWorkouts.at(-1),replayed=restoreWorkout(JSON.parse(JSON.stringify(finished)));
        assert.equal(replayed.status,'session_ready');assert.deepEqual(replayed.state,finished);
        const derived=workoutReceipts(finished);assert.equal(derived.status,'receipts_ready');
        assert.deepEqual(w.coachingReceipts.filter(r=>r.workoutId===finished.workoutId),derived.receipts);
        assert.equal(derived.receipts.length,day.exercises.length);
        assert.deepEqual(w.finishedWorkouts.slice(0,-1),before.finishedWorkouts??[]);
        assert.deepEqual(w.coachingReceipts.slice(0,-derived.receipts.length),before.coachingReceipts??[]);
        receiptCount+=derived.receipts.length;actualDays.push({dayId:day.dayId,workingSets:working.length,receipts:derived.receipts.length});
    }
    assert.equal(performed,62);assert.ok(bodyRows>0&&bandRows>0&&bridgeRows>0&&bodyRows+bandRows===performed);
    assert.equal(w.plans[0].weeks[0].status,'completed');
    assert.deepEqual(w.plans[0].weeks.map(x=>x.sessions),saved.weeks.map(x=>x.sessions));
    assert.deepEqual(w.plans[0].constructionRecipe,saved.constructionRecipe);
    assert.deepEqual(w.history,initial.history);assert.equal(await fingerprint(EXERCISES),canonical);
    console.log('M3E_BODYWEIGHT_BANDS_DETACHED_EXECUTION',JSON.stringify({actualExpandedCatalog:true,actualCanonicalConstruction:true,
        exactEquipment:true,exactRecipe:true,optimize:true,refresh:true,registeredStock:true,missingBindingRefused:true,
        alteredStockRefused:true,exactIssuedRows:true,actualCompletion:true,exactReceipts:true,coldReplay:true,
        immutablePredecessors:true,immutablePrescriptions:true,immutableCatalog:true,weeks:4,plannedSessions:12,
        plannedSets:253,workouts:3,workingSets:performed,bodyweightSets:bodyRows,bandSets:bandRows,bridgeSets:bridgeRows,receipts:receiptCount,days:actualDays}));
    // Follow the first completed week with real next-week issuance.
    // Calibration may only occur for a genuinely new exact physical slot.
    const firstWeek=structuredClone(w),referenceDays=[];
    let secondSets=0,bodySets=0,bandSets=0,exactReferences=0,newCalibrations=0,bridgeReferences=0,bodyProofs=0,bandProofs=0;
    for(let i=0;i<3;i++){
        const p=w.plans[0],day=weeks[1].sessions[i],date='2026-12-'+String(8+2*i).padStart(2,'0'),next=calendarToday(p,date).next;
        assert.equal(next.weekId,weeks[1].id);assert.equal(next.dayId,day.dayId);
        const sameIdentity=(a,b)=>['slotId','exerciseId','gymId','equipmentInstanceId','attachmentId'].every(k=>a?.[k]===b?.[k]);
        const predecessors=new Map(),equipment=day.exercises.map(e=>{
            const b=reviewGymBinding(w,{slotId:e.slotId,exerciseId:e.exerciseId,gymId:'home',equipmentInstanceId:'setup:'+e.exerciseId,attachmentId:'none'});
            assert.equal(b.status,'gym_binding_ready');
            const prior=firstWeek.coachingReceipts.find(r=>r.weekId===weeks[0].id&&r.dayId===day.dayId&&sameIdentity(r.identity,{...b.binding,exerciseId:e.exerciseId}));
            if(prior){predecessors.set(e.slotId,prior);return b.binding;}
            return {...b.binding,calibrationLoad:floor.has(e.exerciseId)?0:20};
        });
        const request={expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,planId:p.id,sessionId:next.id,
            workoutId:'bands-week-two-'+i,today:date,issuedAt:Date.parse(date+'T15:00:00Z'),equipment};
        const before=structuredClone(w),issued=startScheduledWorkout(w,request);
        assert.equal(issued.status,'training_ready',JSON.stringify({reason:issued.reason,detail:issued.detail}).slice(0,6000));
        assert.deepEqual(w,before);
        const disclosures=[];
        for(const e of day.exercises){
            const decision=issued.reviews.find(r=>r.slotId===e.slotId),prior=predecessors.get(e.slotId);
            assert.ok(decision);
            if(prior){
                assert.equal(decision.referenceId,prior.receiptId,JSON.stringify(decision));
                assert.notEqual(decision.reason,'EXPLICIT_CALIBRATION');
                const proof=decision.performanceReference;
                assert.ok(proof,JSON.stringify(decision));
                assert.equal(proof.receiptId,prior.receiptId);assert.equal(proof.completedAt,prior.completedAt);assert.equal(proof.unit,prior.unit);
                assert.equal(proof.previousKind,'ordinary');assert.deepEqual(proof.previousPrescription,prior.progressionContext);
                assert.deepEqual(proof.actualSets,[...prior.sets].sort((a,b)=>a.position-b.position).map(s=>({position:s.position,load:s.load,reps:s.reps,rir:s.rir})));
                if(floor.has(e.exerciseId)){
                    assert.equal(proof.loadingMode,'bodyweight');assert.ok(proof.actualSets.every(s=>s.load===0));assert.equal(decision.fixedStockReference,undefined);bodyProofs++;
                }else{assert.equal(proof.loadingMode,undefined);bandProofs++;}
                exactReferences++;if(e.exerciseId===def.id)bridgeReferences++;
            }else{
                assert.equal(decision.reason,'EXPLICIT_CALIBRATION',JSON.stringify(decision));
                assert.ok(!decision.referenceId&&!decision.performanceReference);newCalibrations++;
            }
            disclosures.push({exerciseId:e.exerciseId,reason:decision.reason,referenceId:decision.referenceId??null});
        }
        w=issued.workspace;
        const active=w.activeWorkout,working=active.rows.filter(r=>r.kind==='working');
        assert.equal(working.length,day.exercises.reduce((n,e)=>n+e.sets,0));
        assert.ok(working.every(r=>r.identity.gymId==='home'&&r.identity.equipmentInstanceId==='setup:'+r.identity.exerciseId&&
            (floor.has(r.identity.exerciseId)?r.issuedTarget.load===0:[10,20,30].includes(r.issuedTarget.load))));
        assert.equal(restoreWorkout(JSON.parse(JSON.stringify(active))).status,'session_ready');
        const act=(type,extra={})=>{
            const s=w.activeWorkout;
            const result=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today:date,event:{
                id:s.workoutId+':'+(s.revision+1),workoutId:s.workoutId,type,expectedRevision:s.revision,at:s.lastEventAt+1000,...extra}});
            assert.equal(result.status,'training_ready',JSON.stringify({reason:result.reason,detail:result.detail}).slice(0,6000));w=result.workspace;
        };
        for(const row of active.rows){
            act('complete',{rowId:row.id,actual:{load:row.issuedTarget.load,reps:row.issuedTarget.reps,rir:row.issuedTarget.rir,unit:'lb'}});
            if(row.kind==='working'){secondSets++;if(floor.has(row.identity.exerciseId))bodySets++;else bandSets++;}
        }
        act('finish');
        const finished=w.finishedWorkouts.at(-1),replayed=restoreWorkout(JSON.parse(JSON.stringify(finished))),derived=workoutReceipts(finished);
        assert.equal(replayed.status,'session_ready');assert.deepEqual(replayed.state,finished);
        assert.equal(derived.status,'receipts_ready');assert.deepEqual(w.coachingReceipts.filter(r=>r.workoutId===finished.workoutId),derived.receipts);
        assert.deepEqual(w.finishedWorkouts.slice(0,-1),before.finishedWorkouts);assert.deepEqual(w.coachingReceipts.slice(0,-derived.receipts.length),before.coachingReceipts);
        referenceDays.push({dayId:day.dayId,workingSets:working.length,receipts:derived.receipts.length,references:disclosures});
    }
    assert.equal(secondSets,62);assert.equal(bodySets+bandSets,secondSets);assert.ok(bodySets>0&&bandSets>0&&bridgeReferences>0&&exactReferences>0);
    assert.equal(w.plans[0].weeks[1].status,'completed');
    assert.deepEqual(w.plans[0].weeks.map(x=>x.sessions),saved.weeks.map(x=>x.sessions));
    assert.deepEqual(w.plans[0].constructionRecipe,saved.constructionRecipe);
    assert.deepEqual(w.finishedWorkouts.slice(0,firstWeek.finishedWorkouts.length),firstWeek.finishedWorkouts);
    assert.deepEqual(w.coachingReceipts.slice(0,firstWeek.coachingReceipts.length),firstWeek.coachingReceipts);
    assert.deepEqual(w.history,initial.history);assert.equal(await fingerprint(EXERCISES),canonical);
    console.log('M3E_BODYWEIGHT_BANDS_DETACHED_PROGRESSION',JSON.stringify({actual:true,exactSameDay:true,exactPhysicalScope:true,
        exactPriorReceipts:true,newSlotIsolation:true,zeroBodyweight:true,registeredBandStock:true,actualCompletion:true,
        coldReplay:true,exactReceipts:true,immutablePredecessors:true,immutablePrescriptions:true,immutableCatalog:true,
        workouts:3,workingSets:secondSets,bodyweightSets:bodySets,bandSets,exactReferences,newCalibrations,bridgeReferences,days:referenceDays}));
    assert.equal(bodyProofs+bandProofs,20);assert.ok(bodyProofs>0&&bandProofs>0&&bridgeReferences>0);
    console.log('M3E_MIXED_PRIOR_ACTUAL_DISCLOSURE',JSON.stringify({actual:true,exactSameDay:true,exactPhysicalScope:true,exactReceipt:true,exactPriorPrescription:true,
        exactActualRows:true,zeroAddedBodyweight:true,nominalBand:true,newSlotWithheld:true,immutable:true,bodyweightReferences:bodyProofs,bandReferences:bandProofs,totalReferences:20}));
    // Finish the actual remaining weeks. Reintroduced slots can use only
    // their latest verified same-day/same-physical history, even if they
    // were absent from the immediately preceding week's roster.
    const firstHalf=structuredClone(w),finalWeeks=[];
    let finalBody=0,finalBand=0,finalReferences=0,finalCalibrations=0;
    for(let j=2;j<4;j++){
        const weekStart=structuredClone(w),dayEvidence=[];
        for(let i=0;i<3;i++){
            const p=w.plans[0],day=weeks[j].sessions[i],date='2026-12-'+String(1+7*j+2*i).padStart(2,'0');
            const next=calendarToday(p,date).next;
            assert.equal(next.weekId,weeks[j].id);assert.equal(next.dayId,day.dayId);
            const sameScope=(a,b)=>['slotId','exerciseId','gymId','equipmentInstanceId','attachmentId'].every(k=>a?.[k]===b?.[k]);
            const source=new Map(),equipment=day.exercises.map(e=>{
                const b=reviewGymBinding(w,{slotId:e.slotId,exerciseId:e.exerciseId,gymId:'home',equipmentInstanceId:'setup:'+e.exerciseId,attachmentId:'none'});
                assert.equal(b.status,'gym_binding_ready');
                const prior=(weekStart.coachingReceipts??[]).filter(r=>r.dayId===day.dayId&&sameScope(r.identity,{...b.binding,exerciseId:e.exerciseId})).sort((a,b)=>b.completedAt-a.completedAt)[0];
                if(prior){source.set(e.slotId,prior);return b.binding;}
                return {...b.binding,calibrationLoad:floor.has(e.exerciseId)?0:20};
            });
            const before=structuredClone(w),issued=startScheduledWorkout(w,{expectedWorkspaceRevision:w.revision,
                expectedPlanRevision:p.revision,planId:p.id,sessionId:next.id,workoutId:'bands-final-'+j+'-'+i,
                today:date,issuedAt:Date.parse(date+'T15:00:00Z'),equipment});
            assert.equal(issued.status,'training_ready',JSON.stringify({reason:issued.reason,detail:issued.detail}).slice(0,6000));
            assert.deepEqual(w,before);
            for(const e of day.exercises){
                const decision=issued.reviews.find(r=>r.slotId===e.slotId),prior=source.get(e.slotId);
                assert.ok(decision);
                if(prior){assert.equal(decision.referenceId,prior.receiptId,JSON.stringify(decision));assert.notEqual(decision.reason,'EXPLICIT_CALIBRATION');finalReferences++;}
                else{assert.equal(decision.reason,'EXPLICIT_CALIBRATION',JSON.stringify(decision));assert.ok(!decision.referenceId);finalCalibrations++;}
            }
            w=issued.workspace;
            const active=w.activeWorkout,working=active.rows.filter(r=>r.kind==='working');
            assert.equal(working.length,day.exercises.reduce((n,e)=>n+e.sets,0));
            assert.ok(working.every(r=>r.identity.gymId==='home'&&r.identity.equipmentInstanceId==='setup:'+r.identity.exerciseId&&
                (floor.has(r.identity.exerciseId)?r.issuedTarget.load===0:[10,20,30].includes(r.issuedTarget.load))));
            assert.equal(restoreWorkout(JSON.parse(JSON.stringify(active))).status,'session_ready');
            const act=(type,extra={})=>{
                const s=w.activeWorkout,r=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today:date,event:{
                    id:s.workoutId+':'+(s.revision+1),workoutId:s.workoutId,type,expectedRevision:s.revision,at:s.lastEventAt+1000,...extra}});
                assert.equal(r.status,'training_ready',JSON.stringify({reason:r.reason,detail:r.detail}).slice(0,6000));w=r.workspace;
            };
            for(const row of active.rows){
                act('complete',{rowId:row.id,actual:{load:row.issuedTarget.load,reps:row.issuedTarget.reps,rir:row.issuedTarget.rir,unit:'lb'}});
                if(row.kind==='working'){if(floor.has(row.identity.exerciseId))finalBody++;else finalBand++;}
            }
            act('finish');
            const finished=w.finishedWorkouts.at(-1),replayed=restoreWorkout(JSON.parse(JSON.stringify(finished))),derived=workoutReceipts(finished);
            assert.equal(replayed.status,'session_ready');assert.deepEqual(replayed.state,finished);
            assert.equal(derived.status,'receipts_ready');assert.deepEqual(w.coachingReceipts.filter(r=>r.workoutId===finished.workoutId),derived.receipts);
            assert.deepEqual(w.finishedWorkouts.slice(0,-1),before.finishedWorkouts);
            assert.deepEqual(w.coachingReceipts.slice(0,-derived.receipts.length),before.coachingReceipts);
            dayEvidence.push({dayId:day.dayId,workingSets:working.length,receipts:derived.receipts.length,priorReferences:source.size});
        }
        assert.equal(w.plans[0].weeks[j].status,'completed');
        assert.equal(dayEvidence.reduce((n,d)=>n+d.workingSets,0),weeks[j].audit.workingSets);
        finalWeeks.push({week:j+1,workingSets:weeks[j].audit.workingSets,days:dayEvidence});
    }
    assert.equal(finalBody+finalBand,129);assert.ok(finalBody>0&&finalBand>0&&finalReferences>0);
    assert.ok(w.plans[0].weeks.every(x=>x.status==='completed'));
    assert.equal(w.finishedWorkouts.length,12);assert.equal(w.activeWorkout,null);
    assert.equal(calendarToday(w.plans[0],'2026-12-29').issueEligible,false);
    assert.deepEqual(w.plans[0].weeks.map(x=>x.sessions),saved.weeks.map(x=>x.sessions));
    assert.deepEqual(w.plans[0].constructionRecipe,saved.constructionRecipe);
    assert.deepEqual(w.finishedWorkouts.slice(0,firstHalf.finishedWorkouts.length),firstHalf.finishedWorkouts);
    assert.deepEqual(w.coachingReceipts.slice(0,firstHalf.coachingReceipts.length),firstHalf.coachingReceipts);
    assert.deepEqual(w.history,initial.history);assert.equal(await fingerprint(EXERCISES),canonical);
    const finalState=JSON.parse(JSON.stringify(w));
    assert.ok(finalState.finishedWorkouts.every(x=>restoreWorkout(x).status==='session_ready'));
    assert.equal(finalState.finishedWorkouts.flatMap(x=>x.rows.filter(r=>r.kind==='working')).length,253);
    console.log('M3E_BODYWEIGHT_BANDS_DETACHED_FULL_CYCLE',JSON.stringify({actual:true,allWeeksCompleted:true,exactSameDay:true,exactPhysicalScope:true,
        latestVerifiedReference:true,newSlotIsolation:true,zeroBodyweight:true,registeredBandStock:true,exactReceipts:true,coldReplay:true,
        immutablePredecessors:true,immutablePrescriptions:true,immutableCatalog:true,terminalCalendar:true,workouts:12,workingSets:253,
        additionalWorkouts:6,additionalSets:129,bodyweightSets:finalBody,bandSets:finalBand,exactReferences:finalReferences,
        newCalibrations:finalCalibrations,totalReceipts:w.coachingReceipts.length,finalWeeks}));
});
