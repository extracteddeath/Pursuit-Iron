import test from 'node:test';
import assert from 'node:assert/strict';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {GARAGE_GYM_EQUIPMENT,garageGymStarterAudit,garageGymMovementEligible} from './garage-gym-starter.mjs';
import {normalizeBuilderChoices,BUILDER_EQUIPMENT,DEFAULT_BUILDER_EQUIPMENT} from './browser-builder-choices.mjs';
import {openBuilderDraftStore} from './browser-builder-draft.mjs';
import {reviewPlanOperation,applyPlanOperation,restoreSavedConstruction,fingerprint} from './plan-operations.mjs';
import {reviewGymRegistryUpdate,applyGymRegistryUpdate,reviewGymBinding} from './gym-registry.mjs';
import {calendarToday} from './training-calendar.mjs';
import {startScheduledWorkout,applyScheduledWorkoutEvent} from './scheduled-workout.mjs';
import {restoreWorkout,workoutReceipts} from './session-runtime.mjs';

test('Garage Gym durable explicit pullup bar choice and scheduled first week',async()=>{
    const oldDefault=['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','bands'];
    assert.deepEqual(DEFAULT_BUILDER_EQUIPMENT,oldDefault.filter(k=>k!=='bands'));
    assert.equal(DEFAULT_BUILDER_EQUIPMENT.includes('pullup_bar'),false);
    assert.deepEqual(BUILDER_EQUIPMENT,[...oldDefault,'pullup_bar','abwheel','wristroller','gripper','neckharness','dip']);
    assert.equal(DEFAULT_BUILDER_EQUIPMENT.includes('dip'),false);
    assert.equal(GARAGE_GYM_EQUIPMENT.includes('dip'),false);
    const canonical=await fingerprint(EXERCISES),audit=garageGymStarterAudit(EXERCISES);
    assert.ok(audit);
    const q={name:'Garage Gym',operation:'create_program',preset:'guided',goal:'manual',experience:'intermediate',volumeApproach:'balanced',
        split:'upper_lower',count:4,minutes:90,barbellCap:2,automaticPairing:'none',strengthStyle:'top_backoff',
        equipment:[...GARAGE_GYM_EQUIPMENT],musclePriorities:{},allowBodyweight:true,allowTricepsOnLower:false,allowSupersets:false,includeWarmups:true,
        liveAdjustmentEnabled:false,adaptiveRestEnabled:false,excludedExerciseIds:audit.excludedExerciseIds,
        phases:[{phase:'mixed_accumulation',weeks:4}],anchors:[{dayId:'d1',exerciseId:'barbell_row',sets:3,role:'primary_strength'},
            {dayId:'d2',exerciseId:'rdl',sets:3,role:'primary_strength'}]};
    const beforeChoices=structuredClone(q),storage={value:null,getItem(){return this.value;},setItem(k,v){this.value=v;},removeItem(){this.value=null;}};
    // A saved equipment list still owns its original, explicit band selection.
    const previous={choices:{...q,equipment:[...oldDefault]},lift:null,step:4};
    assert.equal(openBuilderDraftStore({scope:'garage-fixture',storage}).write(previous),true);
    const replay=openBuilderDraftStore({scope:'garage-fixture',storage}).read();
    assert.deepEqual(replay,previous);
    assert.deepEqual(normalizeBuilderChoices(replay.choices).input.equipment,oldDefault);
    const draft={choices:q,lift:null,step:4};
    assert.equal(openBuilderDraftStore({scope:'garage-fixture',storage}).write(draft),true);
    const restoredDraft=openBuilderDraftStore({scope:'garage-fixture',storage}).read();
    assert.deepEqual(restoredDraft,draft);
    const normalized=normalizeBuilderChoices(restoredDraft.choices);
    assert.equal(normalized.status,'builder_ready');
    assert.deepEqual(normalized.input.equipment,GARAGE_GYM_EQUIPMENT);
    assert.deepEqual(normalized.preferences.equipment,GARAGE_GYM_EQUIPMENT);
    const initial={revision:0,plans:[],history:[{id:'unrelated-garage-archive'}]},before=structuredClone(initial);
    const request={operation:'create_program',expectedWorkspaceRevision:0,targetPolicyVersion:'rewrite-v1',newPlanId:'garage-plan',
        preferences:normalized.preferences,construction:{kind:'automatic',preferences:normalized.preferences,input:{...normalized.input,catalog:EXERCISES}},
        calendar:normalized.calendar,recordConstructionRecipe:true};
    const review=await reviewPlanOperation(initial,request);
    assert.equal(review.status,'operation_review',JSON.stringify({reason:review.reason,detail:review.detail}).slice(0,8000));
    assert.deepEqual(initial,before);
    assert.notEqual((await applyPlanOperation(initial,review,{accepted:false,fingerprint:review.approvalFingerprint})).status,'operation_applied_for_persistence');
    assert.deepEqual(initial,before);
    const applied=await applyPlanOperation(initial,review,{accepted:true,fingerprint:review.approvalFingerprint});
    assert.equal(applied.status,'operation_applied_for_persistence');
    let w=applied.workspace;
    const saved=structuredClone(w.plans[0]),weeks=saved.weeks,lookup=new Map(EXERCISES.map(e=>[e.id,e]));
    // The block climbs or holds week to week; the core program rules hold.
    const weekly=weeks.map(x=>x.audit.workingSets);
    assert.ok(weekly.every((n,i)=>!i||n>=weekly[i-1]),String(weekly));
    assert.deepEqual(saved.preferences.equipment,GARAGE_GYM_EQUIPMENT);
    assert.ok(weeks.every(x=>x.audit.status==='pass'&&x.sessions.length===4&&x.audit.days.every(d=>d.seconds<=5400)));
    const roster=weeks.flatMap(x=>x.sessions.flatMap(s=>s.exercises));
    assert.ok(roster.every(e=>e.sets>=2&&garageGymMovementEligible(lookup.get(e.exerciseId))&&e.prescription.loadingMode===(lookup.get(e.exerciseId).flags.bodyweight?'bodyweight':'external_load')));
    // Pull-ups start at three sets and climb with the block.
    const pullups=weeks.map(x=>x.sessions.flatMap(s=>s.exercises).filter(e=>e.exerciseId==='pullup').reduce((n,e)=>n+e.sets,0));
    assert.ok(pullups[0]>=3&&pullups.every((n,i)=>!i||n>=pullups[i-1]),String(pullups));
    const recipe=await restoreSavedConstruction(saved,EXERCISES);
    assert.equal(recipe.status,'saved_construction_ready');
    const reconstructionBaseline=structuredClone(w);
    for(const operation of ['optimize','refresh']){
        const result=await reviewPlanOperation(w,{operation,expectedWorkspaceRevision:w.revision,sourcePlanId:saved.id,
            expectedPlanRevision:saved.revision,targetPolicyVersion:saved.policyVersion,construction:recipe.construction,
            scopeWeekIds:weeks.map(x=>x.id),recordConstructionRecipe:true});
        assert.equal(result.status,'operation_unchanged',JSON.stringify(result).slice(0,8000));
        assert.equal(result.evidence?.kind,'saved_automatic_recipe_reconstructed');
        assert.equal(result.evidence?.workingSets,weekly.reduce((a,b)=>a+b,0));
    }
    assert.deepEqual(w,reconstructionBaseline);assert.deepEqual(q,beforeChoices);
    console.log('M3E_GARAGE_GYM_DURABLE_CONSTRUCTION',JSON.stringify({actual:true,explicitPullupBar:true,oldDefaultsUnchanged:true,newBandsOptIn:true,draftReplay:true,approvalRequired:true,
        exactRecipe:true,optimize:true,refresh:true,immutable:true,weeks:4,sessions:16,workingSets:weekly.reduce((a,b)=>a+b,0),weeklySets:weekly}));
    const ids=[...new Set(roster.map(e=>e.exerciseId))],stockFor=id=>lookup.get(id).flags.bodyweight?'zero':lookup.get(id).flags.barbell?'barbell':'dumbbell';
    const gym={id:'garage',label:'Synthetic garage setup',active:true,equipment:[...GARAGE_GYM_EQUIPMENT,'bodyweight'],
        stocks:[{id:'zero',label:'Zero added weight',inventory:{kind:'exact',unit:'lb',loads:[0]}},
            {id:'barbell',label:'Synthetic bar and plates',inventory:{kind:'grid',unit:'lb',minimum:45,maximum:225,increment:5}},
            {id:'dumbbell',label:'Synthetic dumbbell stock',inventory:{kind:'grid',unit:'lb',minimum:5,maximum:100,increment:5}}],
        movements:ids.map(id=>({exerciseId:id,defaultId:'garage:'+id,variants:[
            {id:'garage:'+id,label:'Registered '+id,stockId:stockFor(id),active:true,attachments:['none'],defaultAttachmentId:'none'}]}))};
    const gr={operationId:'garage-register',expectedWorkspaceRevision:w.revision,expectedRegistryRevision:0,gyms:[gym],defaultGymId:'garage'};
    const grReview=await reviewGymRegistryUpdate(w,gr);assert.equal(grReview.status,'gym_registry_review');
    const registered=await applyGymRegistryUpdate(w,{request:gr,review:grReview,approval:{accepted:true,fingerprint:grReview.approvalFingerprint}});
    assert.equal(registered.status,'gym_registry_update_ready');w=registered.workspace;
    const registeredState=structuredClone(w);let workingSets=0,pullupSets=0,receiptCount=0,warmups=0;
    const actualDays=[];
    for(let i=0;i<4;i++){
        const p=w.plans[0],day=weeks[0].sessions[i],date='2026-12-0'+(1+2*i),next=calendarToday(p,date).next;
        assert.equal(next.dayId,day.dayId);
        const equipment=day.exercises.map(e=>{
            const b=reviewGymBinding(w,{slotId:e.slotId,exerciseId:e.exerciseId,gymId:'garage',equipmentInstanceId:'garage:'+e.exerciseId,attachmentId:'none'});
            assert.equal(b.status,'gym_binding_ready',JSON.stringify(b));
            assert.deepEqual(b.binding.inventory,gym.stocks.find(s=>s.id===stockFor(e.exerciseId)).inventory);
            return {...b.binding,calibrationLoad:stockFor(e.exerciseId)==='zero'?0:stockFor(e.exerciseId)==='barbell'?100:25};
        });
        const start={expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,planId:p.id,sessionId:next.id,
            workoutId:'garage-fixture-'+i,today:date,issuedAt:Date.parse(date+'T15:00:00Z'),equipment};
        const predecessor=structuredClone(w);
        const missing=structuredClone(start);missing.equipment.pop();assert.notEqual(startScheduledWorkout(w,missing).status,'training_ready');
        const pu=day.exercises.find(e=>e.exerciseId==='pullup');
        if(pu){const altered=structuredClone(start);altered.equipment.find(b=>b.slotId===pu.slotId).calibrationLoad=10;
            assert.equal(startScheduledWorkout(w,altered).reason,'BODYWEIGHT_ZERO_ADDED_LOAD_REQUIRED');}
        assert.deepEqual(w,predecessor);
        const issued=startScheduledWorkout(w,start);
        assert.equal(issued.status,'training_ready',JSON.stringify({reason:issued.reason,detail:issued.detail}).slice(0,6000));
        w=issued.workspace;const active=w.activeWorkout;
        assert.ok(active.rows.every(r=>r.identity.gymId==='garage'&&r.identity.equipmentInstanceId==='garage:'+r.identity.exerciseId));
        assert.ok(active.rows.filter(r=>r.identity.exerciseId==='pullup').every(r=>r.issuedTarget.load===0));
        assert.equal(restoreWorkout(JSON.parse(JSON.stringify(active))).status,'session_ready');
        const act=(type,extra={})=>{
            const s=w.activeWorkout,result=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today:date,event:{
                id:s.workoutId+':'+(s.revision+1),workoutId:s.workoutId,type,expectedRevision:s.revision,at:s.lastEventAt+1000,...extra}});
            assert.equal(result.status,'training_ready',JSON.stringify({reason:result.reason,detail:result.detail}).slice(0,6000));w=result.workspace;
        };
        for(const row of active.rows){
            act('complete',{rowId:row.id,actual:{load:row.issuedTarget.load,reps:row.issuedTarget.reps,rir:row.issuedTarget.rir,unit:'lb'}});
            if(row.kind==='working'){workingSets++;if(row.identity.exerciseId==='pullup')pullupSets++;}else if(row.kind==='warmup')warmups++;
        }
        act('finish');const finished=w.finishedWorkouts.at(-1),replayed=restoreWorkout(JSON.parse(JSON.stringify(finished))),derived=workoutReceipts(finished);
        assert.equal(replayed.status,'session_ready');assert.deepEqual(replayed.state,finished);assert.equal(derived.status,'receipts_ready');
        assert.deepEqual(w.coachingReceipts.filter(r=>r.workoutId===finished.workoutId),derived.receipts);
        assert.deepEqual(w.finishedWorkouts.slice(0,-1),predecessor.finishedWorkouts??[]);
        assert.deepEqual(w.coachingReceipts.filter(r=>r.workoutId!==finished.workoutId),predecessor.coachingReceipts??[]);
        receiptCount+=derived.receipts.length;actualDays.push({dayId:day.dayId,workingSets:active.rows.filter(r=>r.kind==='working').length,receipts:derived.receipts.length});
    }
    assert.equal(workingSets,weekly[0]);const plannedPullups=weeks[0].sessions.flatMap(x=>x.exercises).filter(e=>e.exerciseId==='pullup').reduce((n,e)=>n+e.sets,0);assert.ok(plannedPullups>0);assert.equal(pullupSets,plannedPullups);assert.equal(w.finishedWorkouts.length,4);assert.ok(receiptCount>0);
    assert.equal(w.plans[0].weeks[0].status,'completed');
    assert.deepEqual(w.plans[0].weeks.map(x=>x.sessions),saved.weeks.map(x=>x.sessions));assert.deepEqual(w.plans[0].constructionRecipe,saved.constructionRecipe);
    assert.deepEqual(w.gymRegistry,registeredState.gymRegistry);assert.deepEqual(w.history,before.history);assert.equal(await fingerprint(EXERCISES),canonical);
    console.log('M3E_GARAGE_GYM_SCHEDULED_EXECUTION',JSON.stringify({actual:true,exactStock:true,missingBindingRefused:true,positivePullupRefused:true,
        exactZeroPullup:true,exactEquipmentScope:true,actualCompletion:true,exactReceipts:true,coldReplay:true,immutablePrescriptions:true,immutableHistory:true,
        workouts:4,workingSets,pullupSets,warmups,receipts:receiptCount,days:actualDays}));
});
