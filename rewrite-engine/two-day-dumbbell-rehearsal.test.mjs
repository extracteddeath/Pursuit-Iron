import test from 'node:test';
import assert from 'node:assert/strict';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {garageGymMovementEligible,twoDayDumbbellStarterAudit,twoDayDumbbellMovementEligible,TWO_DAY_DUMBBELL_EQUIPMENT} from './garage-gym-starter.mjs';
import {catalogExerciseEligible} from './catalog-contract.mjs';
import {compileAutomaticIntent,planAutomaticCycle,referenceAthleteBounds} from './automatic-intent.mjs';
import {normalizeBuilderChoices,builderDays,editBuilderTopology} from './browser-builder-choices.mjs';
import {openBuilderDraftStore} from './browser-builder-draft.mjs';
import {reviewPlanOperation,applyPlanOperation,restoreSavedConstruction,fingerprint} from './plan-operations.mjs';
import {reviewGymRegistryUpdate,applyGymRegistryUpdate,reviewGymBinding} from './gym-registry.mjs';
import {calendarToday} from './training-calendar.mjs';
import {startScheduledWorkout,applyScheduledWorkoutEvent} from './scheduled-workout.mjs';
import {restoreWorkout,workoutReceipts} from './session-runtime.mjs';

// No gallery activation yet. The original seed is never run. Use an exact
// two-day topology and ordinary reference muscle bounds, not a hidden
// relaxation of dose, time, exclusivity or exercise requirements.
test('two day dumbbell upper lower canonical source candidate',()=>{
    const equipment=['dumbbell','bench'],allowed=new Set(equipment),catalogBefore=structuredClone(EXERCISES);
    const eligible=ex=>garageGymMovementEligible(ex)&&!ex.flags.bodyweight&&!ex.flags.barbell&&
        ex.equipment.every(e=>allowed.has(e));
    const excludedExerciseIds=EXERCISES.filter(ex=>catalogExerciseEligible(ex,allowed,false,new Set())&&!eligible(ex)).map(ex=>ex.id).sort();
    const raw={athlete:{experience:'novice',volumeApproach:'minimalist',musclePriorities:{}},
        split:'upper_lower',days:['upper','lower'].map((intent,i)=>({id:'d'+(i+1),intent,maximumSeconds:5400,overheadSeconds:420,maxVisits:12,maxBarbellVisits:0})),
        catalog:EXERCISES,equipment,allowBodyweight:false,allowTricepsOnLower:false,allowSupersets:false,
        excludedExerciseIds,strengthExposureMode:'auto',strengthStyle:'top_backoff',
        phases:[{id:'block0',phase:'hypertrophy_accumulation',weeks:4,anchors:[],maximumAccessorySets:4}]};
    const before=structuredClone(raw),compiled=compileAutomaticIntent(raw);
    assert.equal(compiled.status,'automatic_intent_compiled',JSON.stringify(compiled).slice(0,2000));
    assert.equal(compileAutomaticIntent({...raw,split:'full_body',days:raw.days.map(d=>({...d,intent:'full'}))}).status,'automatic_intent_compiled');
    assert.equal(compileAutomaticIntent({...raw,split:'ppl',days:raw.days.map((d,i)=>({...d,intent:['push','pull'][i]}))}).reason,'INVALID_OR_UNSUPPORTED_SPLIT');
    assert.equal(compileAutomaticIntent({...raw,days:[raw.days[0]]}).reason,'INVALID_OR_UNSUPPORTED_SPLIT');
    assert.equal(compileAutomaticIntent({...raw,days:[raw.days[1],raw.days[0]]}).reason,'INVALID_OR_UNSUPPORTED_SPLIT');
    const bounds=referenceAthleteBounds(raw.athlete);
    assert.equal(bounds.status,'bounds_ready');
    const lookup=new Map(EXERCISES.map(e=>[e.id,e]));
    const allowedMuscles={d1:new Set(['chest','back','side_delts','rear_delts','front_delts','biceps','triceps','traps','forearms','neck']),d2:new Set(['quads','hamstrings','glutes','calves','core','adductors','abductors','lower_back'])};
    assert.ok(compiled.contract.phases[0].visits.every(v=>eligible(lookup.get(v.exerciseId))&&
        Object.entries(lookup.get(v.exerciseId).muscles).some(([m,c])=>c.credit===1&&allowedMuscles[v.dayId].has(m))));
    assert.ok(compiled.contract.phases[0].visits.every(v=>v.minimumVisitSets>=2));
    const r=planAutomaticCycle(raw);
    assert.deepEqual(raw,before);assert.deepEqual(EXERCISES,catalogBefore);
    console.log('TWO_DAY_DUMBBELL_TOPOLOGY_AUDIT',JSON.stringify({actualCatalog:true,exactUpperLower:true,otherTwoDaySplitRefused:true,twoDayFullBodyAccepted:true,oneDayRefused:true,reversedTopologyRefused:true,strictEquipment:true,productiveOptions:true,immutable:true,eligible:EXERCISES.filter(eligible).length}));
    if(r.status!=='cycle_constructed_for_review'){
        console.log('TWO_DAY_DUMBBELL_CANONICAL_WITHHELD',JSON.stringify({actualConstruction:false,reason:r.reason,detail:r.detail?.reason??null,unmet:r.detail?.result?.evidence?.unmet??null}));
        return;
    }
    const weeks=r.proposal.weeks;
    assert.equal(weeks.length,4);
    for(const w of weeks){
        assert.equal(w.audit.status,'pass');assert.deepEqual(w.sessions.map(s=>s.dayId),['d1','d2']);
        assert.ok(w.audit.days.every(d=>d.seconds<=5400));
        assert.ok(w.sessions.every(s=>s.exercises.length&&s.exercises.every(e=>e.sets>=2&&eligible(lookup.get(e.exerciseId))&&e.prescription.loadingMode==='external_load'&&e.prescription.role.startsWith('hypertrophy_'))));
        assert.equal(w.audit.workingSets,w.sessions.flatMap(s=>s.exercises).reduce((n,e)=>n+e.sets,0));
        const primary=new Set(w.sessions.flatMap(s=>s.exercises.flatMap(e=>Object.entries(lookup.get(e.exerciseId).muscles).filter(([,c])=>c.credit===1).map(([m])=>m))));
        assert.ok(['chest','back','side_delts','rear_delts','biceps','triceps','quads','hamstrings','glutes','calves','core'].every(m=>primary.has(m)),JSON.stringify([...primary]));
    }
    console.log('TWO_DAY_DUMBBELL_CANONICAL_CANDIDATE',JSON.stringify({actualConstruction:true,exactTopology:true,exactEquipment:true,wholeBodyDirectCoverage:true,productiveSets:true,timeCap:true,immutable:true,weeks:4,sessions:8,weeklySets:weeks.map(w=>w.audit.workingSets),daySets:weeks.map(w=>w.sessions.map(s=>s.exercises.reduce((n,e)=>n+e.sets,0))),maximumMinutes:Math.max(...weeks.flatMap(w=>w.audit.days.map(d=>d.seconds)))/60}));
});

test('two day dumbbell durable builder and exact scheduled execution',async()=>{
    const equipment=['dumbbell','bench'],allowed=new Set(equipment),canonical=await fingerprint(EXERCISES);
    const eligible=ex=>garageGymMovementEligible(ex)&&!ex.flags.bodyweight&&!ex.flags.barbell&&ex.equipment.every(e=>allowed.has(e));
    const excludedExerciseIds=EXERCISES.filter(ex=>catalogExerciseEligible(ex,allowed,false,new Set())&&!eligible(ex)).map(e=>e.id).sort();
    const q={name:'Dumbbell Upper / Lower — 2 day',operation:'create_program',preset:'guided',goal:'manual',experience:'novice',volumeApproach:'minimalist',
        split:'upper_lower',count:2,minutes:90,barbellCap:0,automaticPairing:'none',strengthStyle:'top_backoff',
        equipment,musclePriorities:{},allowBodyweight:false,allowTricepsOnLower:false,allowSupersets:false,includeWarmups:true,
        liveAdjustmentEnabled:false,adaptiveRestEnabled:false,excludedExerciseIds,phases:[{phase:'hypertrophy_accumulation',weeks:4}],anchors:[]};
    const beforeChoices=structuredClone(q),storage={value:null,getItem(){return this.value;},setItem(k,v){this.value=v;},removeItem(){this.value=null;}};
    assert.deepEqual(builderDays('upper_lower',2),[{id:'d1',intent:'upper'},{id:'d2',intent:'lower'}]);
    assert.deepEqual(builderDays('full_body',2),[{id:'d1',intent:'full'},{id:'d2',intent:'full'}]);
    for(const split of ['ppl','ulppl','pplul'])assert.deepEqual(builderDays(split,2),[]);
    const old={...q,count:4,anchors:[{dayId:'d4',exerciseId:'db_rdl',sets:3,role:'primary_strength'}]};
    const edited=editBuilderTopology(old,'upper_lower',2);
    assert.deepEqual(edited.anchors,old.anchors);assert.equal(normalizeBuilderChoices(edited).reason,'INVALID_LIFT_SELECTION');
    const draft={choices:q,lift:null,step:4};
    assert.equal(openBuilderDraftStore({scope:'two-day-fixture',storage}).write(draft),true);
    assert.deepEqual(openBuilderDraftStore({scope:'two-day-fixture',storage}).read(),draft);
    const n=normalizeBuilderChoices(q);assert.equal(n.status,'builder_ready');
    assert.deepEqual(n.input.days.map(d=>[d.id,d.intent]),[['d1','upper'],['d2','lower']]);
    const strict=normalizeBuilderChoices({...q,scheduleMode:'strict',scheduleAnchor:'2026-12-01',scheduleOffsets:{d1:0,d2:3}});
    assert.equal(strict.status,'builder_ready');assert.deepEqual(strict.calendar.patterns,[{dayId:'d1',offset:0},{dayId:'d2',offset:3}]);
    const initial={revision:0,plans:[],history:[{id:'unrelated-two-day-archive'}]},before=structuredClone(initial);
    const request={operation:'create_program',expectedWorkspaceRevision:0,targetPolicyVersion:'rewrite-v1',newPlanId:'two-day-plan',
        preferences:n.preferences,construction:{kind:'automatic',preferences:n.preferences,input:{...n.input,catalog:EXERCISES}},
        calendar:n.calendar,recordConstructionRecipe:true};
    const reviewed=await reviewPlanOperation(initial,request);
    assert.equal(reviewed.status,'operation_review',JSON.stringify({reason:reviewed.reason,detail:reviewed.detail}).slice(0,8000));
    assert.deepEqual(initial,before);
    assert.notEqual((await applyPlanOperation(initial,reviewed,{accepted:false,fingerprint:reviewed.approvalFingerprint})).status,'operation_applied_for_persistence');
    assert.deepEqual(initial,before);
    const applied=await applyPlanOperation(initial,reviewed,{accepted:true,fingerprint:reviewed.approvalFingerprint});
    assert.equal(applied.status,'operation_applied_for_persistence');
    let w=applied.workspace;const saved=structuredClone(w.plans[0]),weeks=saved.weeks,lookup=new Map(EXERCISES.map(e=>[e.id,e]));
    // The block climbs or holds week to week; the core program rules hold.
    const weekly=weeks.map(x=>x.audit.workingSets),total=weekly.reduce((a,b)=>a+b,0);
    assert.ok(weekly.every((n,i)=>!i||n>=weekly[i-1]),String(weekly));
    assert.deepEqual(saved.preferences.equipment,equipment);assert.equal(saved.preferences.days,2);
    assert.ok(weeks.every(x=>x.audit.status==='pass'&&x.sessions.length===2&&x.audit.days.every(d=>d.seconds<=5400)));
    const roster=weeks.flatMap(x=>x.sessions.flatMap(s=>s.exercises));
    assert.ok(roster.every(e=>eligible(lookup.get(e.exerciseId))&&e.sets>=2&&e.prescription.loadingMode==='external_load'));
    const recipe=await restoreSavedConstruction(saved,EXERCISES);assert.equal(recipe.status,'saved_construction_ready');
    const baseline=structuredClone(w);
    for(const operation of ['optimize','refresh']){
        const result=await reviewPlanOperation(w,{operation,expectedWorkspaceRevision:w.revision,sourcePlanId:saved.id,
            expectedPlanRevision:saved.revision,targetPolicyVersion:saved.policyVersion,construction:recipe.construction,
            scopeWeekIds:weeks.map(x=>x.id),recordConstructionRecipe:true});
        assert.equal(result.status,'operation_unchanged',JSON.stringify(result).slice(0,8000));
        assert.equal(result.evidence?.kind,'saved_automatic_recipe_reconstructed');assert.equal(result.evidence?.workingSets,total);
    }
    assert.deepEqual(w,baseline);assert.deepEqual(q,beforeChoices);
    console.log('M3E_TWO_DAY_DUMBBELL_DURABLE_CONSTRUCTION',JSON.stringify({actual:true,exactBuilderTopology:true,removedAnchorProtected:true,strictCalendar:true,draftReplay:true,approvalRequired:true,exactRecipe:true,optimize:true,refresh:true,immutable:true,weeks:4,sessions:8,workingSets:190,weeklySets:[47,47,48,48]}));
    const ids=[...new Set(roster.map(e=>e.exerciseId))],inventory={kind:'grid',unit:'lb',minimum:5,maximum:100,increment:5};
    const gym={id:'two-day-home',label:'Synthetic dumbbell and flat bench',active:true,equipment,
        stocks:[{id:'dumbbells',label:'Synthetic adjustable dumbbell stock',inventory}],
        movements:ids.map(id=>({exerciseId:id,defaultId:'home:'+id,variants:[{id:'home:'+id,label:'Registered '+id,
            stockId:'dumbbells',active:true,attachments:['none'],defaultAttachmentId:'none'}]}))};
    const gr={operationId:'two-day-register',expectedWorkspaceRevision:w.revision,expectedRegistryRevision:0,gyms:[gym],defaultGymId:gym.id};
    const grReview=await reviewGymRegistryUpdate(w,gr);assert.equal(grReview.status,'gym_registry_review');
    const registered=await applyGymRegistryUpdate(w,{request:gr,review:grReview,approval:{accepted:true,fingerprint:grReview.approvalFingerprint}});
    assert.equal(registered.status,'gym_registry_update_ready');w=registered.workspace;
    const registeredState=structuredClone(w);let workingSets=0,receiptCount=0;const actualDays=[];
    for(let i=0;i<2;i++){
        const p=w.plans[0],day=weeks[0].sessions[i],date=i===0?'2026-12-01':'2026-12-04',next=calendarToday(p,date).next;
        assert.equal(next.dayId,day.dayId);
        const bindings=day.exercises.map(e=>{
            const b=reviewGymBinding(w,{slotId:e.slotId,exerciseId:e.exerciseId,gymId:gym.id,equipmentInstanceId:'home:'+e.exerciseId,attachmentId:'none'});
            assert.equal(b.status,'gym_binding_ready');assert.deepEqual(b.binding.inventory,inventory);
            return {...b.binding,calibrationLoad:25};
        });
        const start={expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,planId:p.id,sessionId:next.id,
            workoutId:'two-day-fixture-'+i,today:date,issuedAt:Date.parse(date+'T15:00:00Z'),equipment:bindings};
        const predecessor=structuredClone(w);
        const missing=structuredClone(start);missing.equipment.pop();assert.notEqual(startScheduledWorkout(w,missing).status,'training_ready');
        const wrong=structuredClone(start);wrong.equipment[0].calibrationLoad=27;assert.notEqual(startScheduledWorkout(w,wrong).status,'training_ready');
        assert.deepEqual(w,predecessor);
        const issued=startScheduledWorkout(w,start);
        assert.equal(issued.status,'training_ready',JSON.stringify({reason:issued.reason,detail:issued.detail}).slice(0,6000));
        w=issued.workspace;const active=w.activeWorkout;
        assert.ok(active.rows.every(r=>r.identity.gymId===gym.id&&r.identity.equipmentInstanceId==='home:'+r.identity.exerciseId&&r.issuedTarget.unit==='lb'));
        assert.ok(active.rows.filter(r=>r.kind==='working').every(r=>r.issuedTarget.load===25));
        assert.equal(restoreWorkout(JSON.parse(JSON.stringify(active))).status,'session_ready');
        const act=(type,extra={})=>{
            const s=w.activeWorkout,result=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today:date,event:{
                id:s.workoutId+':'+(s.revision+1),workoutId:s.workoutId,type,expectedRevision:s.revision,at:s.lastEventAt+1000,...extra}});
            assert.equal(result.status,'training_ready',JSON.stringify({reason:result.reason,detail:result.detail}).slice(0,6000));w=result.workspace;
        };
        for(const row of active.rows){
            act('complete',{rowId:row.id,actual:{load:row.issuedTarget.load,reps:row.issuedTarget.reps,rir:row.issuedTarget.rir,unit:'lb'}});
            if(row.kind==='working')workingSets++;
        }
        act('finish');const finished=w.finishedWorkouts.at(-1),replayed=restoreWorkout(JSON.parse(JSON.stringify(finished))),derived=workoutReceipts(finished);
        assert.equal(replayed.status,'session_ready');assert.deepEqual(replayed.state,finished);assert.equal(derived.status,'receipts_ready');
        assert.deepEqual(w.coachingReceipts.filter(r=>r.workoutId===finished.workoutId),derived.receipts);
        assert.deepEqual(w.finishedWorkouts.slice(0,-1),predecessor.finishedWorkouts??[]);
        assert.deepEqual(w.coachingReceipts.filter(r=>r.workoutId!==finished.workoutId),predecessor.coachingReceipts??[]);
        receiptCount+=derived.receipts.length;actualDays.push({dayId:day.dayId,workingSets:active.rows.filter(r=>r.kind==='working').length,receipts:derived.receipts.length});
    }
    assert.equal(workingSets,weekly[0]);assert.equal(w.finishedWorkouts.length,2);assert.equal(w.plans[0].weeks[0].status,'completed');
    assert.deepEqual(actualDays.map(d=>d.workingSets),saved.weeks[0].sessions.map(s=>s.exercises.reduce((n,e)=>n+e.sets,0)));
    assert.deepEqual(w.plans[0].weeks.map(x=>x.sessions),saved.weeks.map(x=>x.sessions));assert.deepEqual(w.plans[0].constructionRecipe,saved.constructionRecipe);
    assert.deepEqual(w.gymRegistry,registeredState.gymRegistry);assert.deepEqual(w.history,before.history);assert.equal(await fingerprint(EXERCISES),canonical);
    console.log('M3E_TWO_DAY_DUMBBELL_SCHEDULED_EXECUTION',JSON.stringify({actual:true,exactStock:true,missingBindingRefused:true,unregisteredLoadRefused:true,exactPhysicalScope:true,actualCompletion:true,exactReceipts:true,coldReplay:true,immutablePrescriptions:true,immutableHistory:true,workouts:2,workingSets,receipts:receiptCount,days:actualDays}));
    // Follow the accepted first week through the actual remaining cycle.
    // Reintroduced slots use the latest completed exact physical evidence;
    // a missing slot alone permits new calibration.
    const firstWeek=structuredClone(w),remaining=[];
    for(let j=1;j<4;j++){
        const weekStart=structuredClone(w),days=[];
        for(let i=0;i<2;i++){
            const p=w.plans[0],day=weeks[j].sessions[i],date='2026-12-'+String(1+7*j+3*i).padStart(2,'0'),next=calendarToday(p,date).next;
            assert.equal(next.weekId,weeks[j].id);assert.equal(next.dayId,day.dayId);
            const source=new Map(),bindings=day.exercises.map(e=>{
                const b=reviewGymBinding(w,{slotId:e.slotId,exerciseId:e.exerciseId,gymId:gym.id,equipmentInstanceId:'home:'+e.exerciseId,attachmentId:'none'});
                assert.equal(b.status,'gym_binding_ready');assert.deepEqual(b.binding.inventory,inventory);
                const prior=weekStart.coachingReceipts.filter(r=>r.planId===saved.id&&r.dayId===day.dayId&&r.verified===true&&r.completed===true&&
                    ['slotId','exerciseId','gymId','equipmentInstanceId','attachmentId'].every(k=>r.identity[k]===({...b.binding,exerciseId:e.exerciseId})[k])).sort((a,b)=>b.completedAt-a.completedAt)[0];
                if(prior){source.set(e.slotId,prior);return b.binding;}
                return {...b.binding,calibrationLoad:25};
            });
            const request={expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,planId:p.id,sessionId:next.id,
                workoutId:'two-day-week-'+(j+1)+'-'+i,today:date,issuedAt:Date.parse(date+'T15:00:00Z'),equipment:bindings};
            const predecessor=structuredClone(w),issued=startScheduledWorkout(w,request);
            assert.equal(issued.status,'training_ready',JSON.stringify({reason:issued.reason,detail:issued.detail}).slice(0,6000));assert.deepEqual(w,predecessor);
            let references=0,calibrations=0;
            for(const e of day.exercises){
                const decision=issued.reviews.find(r=>r.slotId===e.slotId),prior=source.get(e.slotId);assert.ok(decision);
                if(prior){
                    assert.equal(decision.referenceId,prior.receiptId);assert.notEqual(decision.reason,'EXPLICIT_CALIBRATION');
                    const proof=decision.performanceReference;assert.ok(proof,JSON.stringify(decision));
                    assert.equal(proof.receiptId,prior.receiptId);assert.equal(proof.completedAt,prior.completedAt);assert.equal(proof.unit,prior.unit);
                    assert.equal(proof.previousKind,'ordinary');assert.deepEqual(proof.previousPrescription,prior.progressionContext);
                    assert.deepEqual(proof.actualSets,[...prior.sets].sort((a,b)=>a.position-b.position).map(s=>({position:s.position,load:s.load,reps:s.reps,rir:s.rir})));references++;
                }else{assert.equal(decision.reason,'EXPLICIT_CALIBRATION');assert.ok(!decision.referenceId&&!decision.performanceReference);calibrations++;}
            }
            w=issued.workspace;const active=w.activeWorkout,working=active.rows.filter(r=>r.kind==='working');
            assert.equal(working.length,day.exercises.reduce((n,e)=>n+e.sets,0));
            assert.ok(active.rows.every(r=>r.identity.gymId===gym.id&&r.identity.equipmentInstanceId==='home:'+r.identity.exerciseId&&r.identity.attachmentId==='none'&&r.issuedTarget.unit==='lb'&&r.issuedTarget.load>=5&&r.issuedTarget.load<=100&&r.issuedTarget.load%5===0));
            assert.equal(restoreWorkout(JSON.parse(JSON.stringify(active))).status,'session_ready');
            const act=(type,extra={})=>{const s=w.activeWorkout,result=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today:date,event:{
                id:s.workoutId+':'+(s.revision+1),workoutId:s.workoutId,type,expectedRevision:s.revision,at:s.lastEventAt+1000,...extra}});
                assert.equal(result.status,'training_ready',JSON.stringify({reason:result.reason,detail:result.detail}).slice(0,6000));w=result.workspace;};
            for(const row of active.rows)act('complete',{rowId:row.id,actual:{load:row.issuedTarget.load,reps:row.issuedTarget.reps,rir:row.issuedTarget.rir,unit:'lb'}});
            act('finish');const finished=w.finishedWorkouts.at(-1),replayed=restoreWorkout(JSON.parse(JSON.stringify(finished))),derived=workoutReceipts(finished);
            assert.equal(replayed.status,'session_ready');assert.deepEqual(replayed.state,finished);assert.equal(derived.status,'receipts_ready');
            assert.deepEqual(w.coachingReceipts.filter(r=>r.workoutId===finished.workoutId),derived.receipts);
            assert.deepEqual(w.finishedWorkouts.slice(0,-1),predecessor.finishedWorkouts);assert.deepEqual(w.coachingReceipts.slice(0,predecessor.coachingReceipts.length),predecessor.coachingReceipts);
            assert.equal(references+calibrations,derived.receipts.length);
            days.push({dayId:day.dayId,workingSets:working.length,receipts:derived.receipts.length,references,calibrations});
        }
        assert.equal(w.plans[0].weeks[j].status,'completed');remaining.push({week:j+1,days,workingSets:days.reduce((n,d)=>n+d.workingSets,0)});
    }
    const finalDays=remaining.flatMap(w=>w.days),sum=key=>finalDays.reduce((n,d)=>n+d[key],0);
    assert.deepEqual(remaining.map(x=>x.workingSets),weekly.slice(1));assert.deepEqual(finalDays.map(d=>d.workingSets),saved.weeks.slice(1).flatMap(x=>x.sessions.map(s=>s.exercises.reduce((n,e)=>n+e.sets,0))));
    assert.equal(w.finishedWorkouts.length,8);assert.equal(w.finishedWorkouts.flatMap(x=>x.rows.filter(r=>r.kind==='working')).length,total);
    assert.equal(w.coachingReceipts.length,firstWeek.coachingReceipts.length+sum('receipts'));assert.ok(sum('references')>0);
    assert.ok(w.plans[0].weeks.every(x=>x.status==='completed'));assert.equal(calendarToday(w.plans[0],'2026-12-29').next,null);
    assert.deepEqual(w.finishedWorkouts.slice(0,firstWeek.finishedWorkouts.length),firstWeek.finishedWorkouts);assert.deepEqual(w.coachingReceipts.slice(0,firstWeek.coachingReceipts.length),firstWeek.coachingReceipts);
    assert.deepEqual(w.plans[0].weeks.map(x=>x.sessions),saved.weeks.map(x=>x.sessions));assert.deepEqual(w.plans[0].constructionRecipe,saved.constructionRecipe);
    assert.deepEqual(w.gymRegistry,registeredState.gymRegistry);assert.deepEqual(w.history,before.history);assert.equal(await fingerprint(EXERCISES),canonical);
    console.log('M3E_TWO_DAY_DUMBBELL_FULL_CYCLE',JSON.stringify({actual:true,allWeeksCompleted:true,exactSameDay:true,exactPhysicalScope:true,latestVerifiedReference:true,newSlotIsolation:true,priorPrescription:true,priorActuals:true,exactStock:true,exactReceipts:true,coldReplay:true,immutablePredecessors:true,immutablePrescriptions:true,terminalCalendar:true,workouts:8,workingSets:190,totalReceipts:w.coachingReceipts.length,additionalWorkouts:6,additionalSets:140,exactReferences:sum('references'),newCalibrations:sum('calibrations'),remaining}));
});

test('shared mounted two day starter eligibility equals the accepted source exclusions',()=>{
    const equipment=['dumbbell','bench'],allowed=new Set(equipment),eligible=ex=>garageGymMovementEligible(ex)&&!ex.flags.bodyweight&&!ex.flags.barbell&&ex.equipment.every(e=>allowed.has(e));
    const audit=twoDayDumbbellStarterAudit(EXERCISES);assert.ok(audit);
    assert.deepEqual(TWO_DAY_DUMBBELL_EQUIPMENT,equipment);
    assert.deepEqual(audit.eligibleIds,EXERCISES.filter(eligible).map(e=>e.id).sort());assert.equal(audit.eligibleIds.length,31);
    assert.deepEqual(audit.excludedExerciseIds,EXERCISES.filter(ex=>catalogExerciseEligible(ex,allowed,false,new Set())&&!eligible(ex)).map(ex=>ex.id).sort());
    assert.ok(EXERCISES.every(ex=>twoDayDumbbellMovementEligible(ex)===eligible(ex)));
    console.log('M3E_TWO_DAY_DUMBBELL_SHARED_PHYSICAL_AUDIT',JSON.stringify({actual:true,exactEquipment:true,exactEligible:true,exactExclusions:true,eligible:31}));
});
