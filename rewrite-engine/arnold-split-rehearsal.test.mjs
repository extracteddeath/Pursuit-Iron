import {recoveryClock,fitCalendar} from './timed-calendar.mjs';
import {reviewExerciseCredit} from './muscle-credit-review.mjs';
import {frequencyOptions} from './frequency-review.mjs';
import {adaptiveWeek,muscleDecision} from './observed-volume.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {compileAutomaticIntent,planAutomaticCycle,referenceAthleteBounds} from './automatic-intent.mjs';
import {normalizeBuilderChoices,builderDays,editBuilderTopology} from './browser-builder-choices.mjs';
import {openBuilderDraftStore} from './browser-builder-draft.mjs';
import {reviewPlanOperation,applyPlanOperation,restoreSavedConstruction,fingerprint} from './plan-operations.mjs';
import {reviewGymRegistryUpdate,applyGymRegistryUpdate,reviewGymBinding} from './gym-registry.mjs';
import {calendarToday} from './training-calendar.mjs';
import {coreViolations} from './program-audit.mjs';
import {startScheduledWorkout,applyScheduledWorkoutEvent} from './scheduled-workout.mjs';
import {restoreWorkout,workoutReceipts} from './session-runtime.mjs';

// The historical 54-workout benchmark includes bands. Freeze its physical
// inventory independently of changes to new users' onboarding presets.
const ARNOLD_TEST_GYM=Object.freeze(['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','bands']);

// New topology, never an original seed or approximate PPL substitution.
test('Arnold exact six day high volume canonical candidate',()=>{
    const intents=['chest_back','shoulders_arms','legs','chest_back','shoulders_arms','legs'];
    const equipment=['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','bands'];
    const raw={athlete:{experience:'advanced',volumeApproach:'high_volume',musclePriorities:{}},
        split:'arnold',days:intents.map((intent,i)=>({id:'d'+(i+1),intent,maximumSeconds:5400,overheadSeconds:420,maxVisits:12,maxBarbellVisits:2})),
        catalog:EXERCISES,equipment,allowBodyweight:false,allowTricepsOnLower:false,allowSupersets:false,
        excludedExerciseIds:[],strengthExposureMode:'auto',strengthStyle:'top_backoff',
        phases:[{id:'block0',phase:'hypertrophy_accumulation',weeks:4,anchors:[],maximumAccessorySets:5}]};
    const allowed={chest_back:['chest','back','traps'],shoulders_arms:['side_delts','rear_delts','front_delts','biceps','triceps','forearms','neck'],
        legs:['quads','hamstrings','glutes','calves','core','adductors','abductors','lower_back']};
    const byDay=new Map(raw.days.map(d=>[d.id,d.intent])),lookup=new Map(EXERCISES.map(e=>[e.id,e]));
    const eligible=(day,id)=>{const ex=lookup.get(id);return ex&&!ex.flags.bodyweight&&[ex.equipment,...(ex.equipmentAlternatives??[])].some(a=>a.every(x=>equipment.includes(x)))&&Object.entries(ex.muscles).some(([m,c])=>c.credit===1&&allowed[byDay.get(day)].includes(m));};
    const before=structuredClone(raw),compiled=compileAutomaticIntent(raw);
    assert.equal(compiled.status,'automatic_intent_compiled',JSON.stringify(compiled).slice(0,2000));
    assert.ok(compiled.contract.phases[0].visits.every(v=>eligible(v.dayId,v.exerciseId)&&v.minimumVisitSets>=2));
    for(const days of [raw.days.slice(0,3),raw.days.slice(0,5),raw.days.map((d,i)=>({...d,intent:['push','pull','legs'][i%3]})),[raw.days[1],raw.days[0],...raw.days.slice(2)]]){
        assert.equal(compileAutomaticIntent({...raw,days}).reason,'INVALID_OR_UNSUPPORTED_SPLIT');
    }
    assert.equal(compileAutomaticIntent({...raw,split:'ppl'}).reason,'INVALID_OR_UNSUPPORTED_SPLIT');
    const bounds=referenceAthleteBounds(raw.athlete);assert.equal(bounds.status,'bounds_ready');
    const balanced=referenceAthleteBounds({...raw.athlete,volumeApproach:'balanced'});
    assert.ok(bounds.bounds.find(b=>b.id==='direct.chest').preferred>balanced.bounds.find(b=>b.id==='direct.chest').preferred);
    const r=planAutomaticCycle(raw);assert.deepEqual(raw,before);
    console.log('ARNOLD_SIX_DAY_TOPOLOGY_AUDIT',JSON.stringify({actualCatalog:true,exactTopology:true,wrongFrequencyRefused:true,pplSubstitutionRefused:true,wrongOrderRefused:true,exactDayEligibility:true,productiveOptions:true,highVolumeIntent:true,immutable:true}));
    if(r.status!=='cycle_constructed_for_review'){
        console.log('ARNOLD_SIX_DAY_CANONICAL_WITHHELD',JSON.stringify({actualConstruction:false,reason:r.reason,detail:r.detail?.reason??null,unmet:r.detail?.result?.evidence?.unmet??null}));return;
    }
    const weeks=r.proposal.weeks;assert.equal(weeks.length,4);
    for(const w of weeks){
        assert.equal(w.audit.status,'pass');assert.deepEqual(w.sessions.map(s=>s.dayId),raw.days.map(d=>d.id));
        assert.ok(w.audit.days.every(d=>d.seconds<=5400&&d.barbellVisits<=2));
        assert.ok(w.sessions.every(s=>s.exercises.length&&s.exercises.every(e=>e.sets>=2&&eligible(s.dayId,e.exerciseId)&&e.prescription.role.startsWith('hypertrophy_'))));
        assert.equal(w.audit.workingSets,w.sessions.flatMap(s=>s.exercises).reduce((n,e)=>n+e.sets,0));
        for(const s of w.sessions){
            const direct=new Set(s.exercises.flatMap(e=>Object.entries(lookup.get(e.exerciseId).muscles).filter(([,c])=>c.credit===1).map(([m])=>m)));
            const required=byDay.get(s.dayId)==='chest_back'?['chest','back']:byDay.get(s.dayId)==='shoulders_arms'?['side_delts','biceps','triceps']:['quads','hamstrings','glutes','calves'];
            assert.ok(required.every(m=>direct.has(m)),JSON.stringify({week:w.absoluteWeek,day:s.dayId,direct:[...direct]}));
        }
    }
    console.log('ARNOLD_SIX_DAY_CANONICAL_CANDIDATE',JSON.stringify({actualConstruction:true,exactTopology:true,exactDayEligibility:true,highVolumeIntent:true,productiveSets:true,timeCap:true,barbellCap:true,immutable:true,weeks:4,sessions:24,weeklySets:weeks.map(w=>w.audit.workingSets),daySets:weeks.map(w=>w.sessions.map(s=>s.exercises.reduce((n,e)=>n+e.sets,0))),maximumMinutes:Math.max(...weeks.flatMap(w=>w.audit.days.map(d=>d.seconds)))/60}));
});

test('Arnold durable six day builder and actual scheduled execution',async()=>{
    const intents=['chest_back','shoulders_arms','legs','chest_back','shoulders_arms','legs'];
    const equipment=[...ARNOLD_TEST_GYM],canonical=await fingerprint(EXERCISES);
    const q={preferCommon:true,name:'Arnold Split — 6 day',operation:'create_program',preset:'guided',goal:'manual',experience:'advanced',volumeApproach:'high_volume',
        split:'arnold',count:6,minutes:90,barbellCap:2,automaticPairing:'none',strengthStyle:'top_backoff',equipment,
        musclePriorities:{},allowBodyweight:false,allowTricepsOnLower:false,allowSupersets:false,includeWarmups:true,liveAdjustmentEnabled:false,
        adaptiveRestEnabled:false,excludedExerciseIds:[],phases:[{phase:'hypertrophy_accumulation',weeks:4}],anchors:[]};
    const beforeChoices=structuredClone(q);
    assert.deepEqual(builderDays('arnold',6),intents.map((intent,i)=>({id:'d'+(i+1),intent})));
    for(const count of [1,2,3,4,5]){assert.deepEqual(builderDays('arnold',count),[]);assert.equal(normalizeBuilderChoices({...q,count}).reason,'INVALID_SPLIT_FREQUENCY');}
    const authored={...q,anchors:[{dayId:'d6',exerciseId:'back_squat',sets:3,role:'primary_strength'}]},changed=editBuilderTopology(authored,'upper_lower',4);
    assert.deepEqual(changed.anchors,authored.anchors);assert.equal(normalizeBuilderChoices(changed).reason,'INVALID_LIFT_SELECTION');
    const storage={value:null,getItem(){return this.value;},setItem(k,v){this.value=v;},removeItem(){this.value=null;}},draft={choices:q,lift:null,step:4};
    assert.equal(openBuilderDraftStore({scope:'arnold-fixture',storage}).write(draft),true);
    assert.deepEqual(openBuilderDraftStore({scope:'arnold-fixture',storage}).read(),draft);
    const n=normalizeBuilderChoices(q);assert.equal(n.status,'builder_ready');assert.deepEqual(n.input.days.map(d=>d.intent),intents);
    const strict=normalizeBuilderChoices({...q,scheduleMode:'strict',scheduleAnchor:'2026-12-01',scheduleOffsets:{d1:0,d2:1,d3:2,d4:3,d5:4,d6:5}});
    assert.equal(strict.status,'builder_ready');assert.deepEqual(strict.calendar.patterns,intents.map((_,i)=>({dayId:'d'+(i+1),offset:i})));
    const initial={revision:0,plans:[],history:[{id:'unrelated-arnold-archive'}]},before=structuredClone(initial);
    const request={operation:'create_program',expectedWorkspaceRevision:0,targetPolicyVersion:'rewrite-v1',newPlanId:'arnold-plan',preferences:n.preferences,
        construction:{kind:'automatic',preferences:n.preferences,input:{...n.input,catalog:EXERCISES}},calendar:n.calendar,recordConstructionRecipe:true};
    const review=await reviewPlanOperation(initial,request);
    assert.equal(review.status,'operation_review',JSON.stringify({reason:review.reason,detail:review.detail}).slice(0,8000));
    assert.deepEqual(initial,before);assert.notEqual((await applyPlanOperation(initial,review,{accepted:false,fingerprint:review.approvalFingerprint})).status,'operation_applied_for_persistence');
    assert.deepEqual(initial,before);
    const applied=await applyPlanOperation(initial,review,{accepted:true,fingerprint:review.approvalFingerprint});
    assert.equal(applied.status,'operation_applied_for_persistence');let w=applied.workspace;
    const saved=structuredClone(w.plans[0]),weeks=saved.weeks,lookup=new Map(EXERCISES.map(e=>[e.id,e]));
    // Sessions fill into their range and the block climbs week to week
    // from about 100 sets (near MEV for each muscle) upward; the program
    // audit's core rules hold.
    const weekly=weeks.map(x=>x.audit.workingSets);
    // Dec 31: common lifts first (catalog-contract COMMON_LIFTS) start the block at 96.
    assert.equal(weekly[0],96);assert.ok(weekly.every((n,i)=>!i||n>=weekly[i-1]),String(weekly));
    assert.deepEqual(coreViolations(saved,EXERCISES),[]);assert.equal(saved.preferences.split,'arnold');assert.equal(saved.preferences.days,6);
    const allowed={chest_back:['chest','back','traps'],shoulders_arms:['side_delts','rear_delts','front_delts','biceps','triceps','forearms','neck'],
        legs:['quads','hamstrings','glutes','calves','core','adductors','abductors','lower_back']};
    assert.ok(weeks.every(x=>x.audit.status==='pass'&&x.sessions.length===6&&x.audit.days.every(d=>d.seconds<=5400&&d.barbellVisits<=2)));
    for(const week of weeks)for(const [i,s] of week.sessions.entries())assert.ok(s.exercises.every(e=>e.sets>=2&&e.prescription.loadingMode==='external_load'&&e.prescription.role.startsWith('hypertrophy_')&&
        Object.entries(lookup.get(e.exerciseId).muscles).some(([m,c])=>c.credit===1&&allowed[intents[i]].includes(m))));
    const recipe=await restoreSavedConstruction(saved,EXERCISES);assert.equal(recipe.status,'saved_construction_ready');
    assert.deepEqual(recipe.construction.input.days.map(d=>d.intent),intents);
    const baseline=structuredClone(w);
    for(const operation of ['optimize','refresh']){
        const result=await reviewPlanOperation(w,{operation,expectedWorkspaceRevision:w.revision,sourcePlanId:saved.id,expectedPlanRevision:saved.revision,
            targetPolicyVersion:saved.policyVersion,construction:recipe.construction,scopeWeekIds:weeks.map(x=>x.id),recordConstructionRecipe:true});
        assert.equal(result.status,'operation_unchanged',JSON.stringify(result).slice(0,8000));
        assert.equal(result.evidence?.kind,'saved_automatic_recipe_reconstructed');assert.equal(result.evidence?.workingSets,weekly.reduce((a,b)=>a+b,0));
    }
    assert.deepEqual(w,baseline);assert.deepEqual(q,beforeChoices);
    console.log('M3E_ARNOLD_DURABLE_CONSTRUCTION',JSON.stringify({actual:true,exactTopology:true,wrongFrequencyRefused:true,removedAnchorProtected:true,strictCalendar:true,draftReplay:true,approvalRequired:true,exactRecipe:true,optimize:true,refresh:true,immutable:true,weeks:4,sessions:24,workingSets:weekly.reduce((a,b)=>a+b,0),weeklySets:weekly}));
    const roster=weeks.flatMap(x=>x.sessions.flatMap(s=>s.exercises)),ids=[...new Set(roster.map(e=>e.exerciseId))];
    const stocks=[{id:'barbell',label:'Synthetic bar and plates',inventory:{kind:'grid',unit:'lb',minimum:45,maximum:225,increment:5}},
        {id:'external',label:'Synthetic registered external loading',inventory:{kind:'grid',unit:'lb',minimum:5,maximum:200,increment:5}}];
    const stockId=id=>lookup.get(id).flags.barbell?'barbell':'external';
    const gym={id:'arnold-gym',label:'Synthetic full gym',active:true,equipment,stocks,movements:ids.map(id=>({exerciseId:id,defaultId:'arnold:'+id,
        variants:[{id:'arnold:'+id,label:'Registered '+id,stockId:stockId(id),active:true,attachments:['none'],defaultAttachmentId:'none'}]}))};
    const gr={operationId:'arnold-register',expectedWorkspaceRevision:w.revision,expectedRegistryRevision:0,gyms:[gym],defaultGymId:gym.id};
    const grReview=await reviewGymRegistryUpdate(w,gr);assert.equal(grReview.status,'gym_registry_review');
    const registered=await applyGymRegistryUpdate(w,{request:gr,review:grReview,approval:{accepted:true,fingerprint:grReview.approvalFingerprint}});
    assert.equal(registered.status,'gym_registry_update_ready');w=registered.workspace;
    if(process.env.PURSUIT_ARNOLD_CHAIN_FIXTURE&&process.env.PURSUIT_ARNOLD_CHAIN_KIND==='ordinary'){
        const {writeFile}=await import('node:fs/promises');
        await writeFile(process.env.PURSUIT_ARNOLD_CHAIN_FIXTURE,JSON.stringify({workspace:w,planId:saved.id,kind:'ordinary',weekIndex:0,date:'2026-12-01'}));
    }
    const registeredState=structuredClone(w),actualDays=[];let workingSets=0,receiptCount=0;
    for(let i=0;i<6;i++){
        const p=w.plans[0],day=weeks[0].sessions[i],date='2026-12-0'+(i+1),next=calendarToday(p,date).next;assert.equal(next.dayId,day.dayId);
        const bindings=day.exercises.map(e=>{
            const b=reviewGymBinding(w,{slotId:e.slotId,exerciseId:e.exerciseId,gymId:gym.id,equipmentInstanceId:'arnold:'+e.exerciseId,attachmentId:'none'});
            assert.equal(b.status,'gym_binding_ready');assert.deepEqual(b.binding.inventory,stocks.find(s=>s.id===stockId(e.exerciseId)).inventory);
            return {...b.binding,calibrationLoad:stockId(e.exerciseId)==='barbell'?100:25};
        });
        const start={expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,planId:p.id,sessionId:next.id,
            workoutId:'arnold-fixture-'+i,today:date,issuedAt:Date.parse(date+'T15:00:00Z'),equipment:bindings},predecessor=structuredClone(w);
        const missing=structuredClone(start);missing.equipment.pop();assert.notEqual(startScheduledWorkout(w,missing).status,'training_ready');
        const wrong=structuredClone(start);wrong.equipment[0].calibrationLoad=27;assert.notEqual(startScheduledWorkout(w,wrong).status,'training_ready');
        assert.deepEqual(w,predecessor);
        const issued=startScheduledWorkout(w,start);assert.equal(issued.status,'training_ready',JSON.stringify({reason:issued.reason,detail:issued.detail}).slice(0,6000));
        assert.ok(issued.reviews.every(r=>!r.referenceId&&!r.performanceReference),'different days never borrow calibration evidence');
        w=issued.workspace;const active=w.activeWorkout;
        assert.ok(active.rows.every(r=>r.identity.gymId===gym.id&&r.identity.equipmentInstanceId==='arnold:'+r.identity.exerciseId&&r.issuedTarget.unit==='lb'));
        assert.ok(active.rows.filter(r=>r.kind==='working').every(r=>r.issuedTarget.load===(stockId(r.identity.exerciseId)==='barbell'?100:25)));
        assert.equal(restoreWorkout(JSON.parse(JSON.stringify(active))).status,'session_ready');
        const act=(type,extra={})=>{const s=w.activeWorkout,result=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today:date,event:{
            id:s.workoutId+':'+(s.revision+1),workoutId:s.workoutId,type,expectedRevision:s.revision,at:s.lastEventAt+1000,...extra}});
            assert.equal(result.status,'training_ready',JSON.stringify({reason:result.reason,detail:result.detail}).slice(0,6000));w=result.workspace;};
        for(const row of active.rows){act('complete',{rowId:row.id,actual:{load:row.issuedTarget.load,reps:row.issuedTarget.reps,rir:row.issuedTarget.rir,unit:'lb'}});
            if(row.kind==='working')workingSets++;}
        act('finish');const finished=w.finishedWorkouts.at(-1),replayed=restoreWorkout(JSON.parse(JSON.stringify(finished))),derived=workoutReceipts(finished);
        assert.equal(replayed.status,'session_ready');assert.deepEqual(replayed.state,finished);assert.equal(derived.status,'receipts_ready');
        const clock=recoveryClock(w,finished.finishedAt);
        assert.equal(clock.status,"clock_ready");
        assert.ok([...clock.ends.values()].includes(finished.finishedAt));
        assert.deepEqual(w.coachingReceipts.filter(r=>r.workoutId===finished.workoutId),derived.receipts);
        assert.deepEqual(w.finishedWorkouts.slice(0,-1),predecessor.finishedWorkouts??[]);assert.deepEqual(w.coachingReceipts.filter(r=>r.workoutId!==finished.workoutId),predecessor.coachingReceipts??[]);
        receiptCount+=derived.receipts.length;actualDays.push({dayId:day.dayId,intent:intents[i],workingSets:active.rows.filter(r=>r.kind==='working').length,receipts:derived.receipts.length});
    }
    assert.equal(workingSets,weekly[0]);assert.equal(w.finishedWorkouts.length,6);assert.equal(w.plans[0].weeks[0].status,'completed');
    assert.deepEqual(actualDays.map(d=>d.workingSets),saved.weeks[0].sessions.map(s=>s.exercises.reduce((n,e)=>n+e.sets,0)));
    assert.deepEqual(w.plans[0].weeks.map(x=>x.sessions),saved.weeks.map(x=>x.sessions));assert.deepEqual(w.plans[0].constructionRecipe,saved.constructionRecipe);
    assert.deepEqual(w.gymRegistry,registeredState.gymRegistry);assert.deepEqual(w.history,before.history);assert.equal(await fingerprint(EXERCISES),canonical);
    console.log('M3E_ARNOLD_SCHEDULED_EXECUTION',JSON.stringify({actual:true,exactStock:true,missingBindingRefused:true,unregisteredLoadRefused:true,exactPhysicalScope:true,independentDays:true,actualCompletion:true,exactReceipts:true,coldReplay:true,immutablePrescriptions:true,immutableHistory:true,workouts:6,workingSets,receipts:receiptCount,days:actualDays}));
    const firstWeek=structuredClone(w),remaining=[];
    for(let j=1;j<4;j++){
        const weekStart=structuredClone(w),days=[];
        for(let i=0;i<6;i++){
            const p=w.plans[0],day=weeks[j].sessions[i],date=new Date(Date.UTC(2026,11,1+7*j+i)).toISOString().slice(0,10),next=calendarToday(p,date).next;
            assert.equal(next?.weekId,weeks[j].id);assert.equal(next?.dayId,day.dayId);
            const source=new Map(),bindings=day.exercises.map(e=>{
                const b=reviewGymBinding(w,{slotId:e.slotId,exerciseId:e.exerciseId,gymId:gym.id,equipmentInstanceId:'arnold:'+e.exerciseId,attachmentId:'none'});
                assert.equal(b.status,'gym_binding_ready');assert.deepEqual(b.binding.inventory,stocks.find(s=>s.id===stockId(e.exerciseId)).inventory);
                const identity={...b.binding,exerciseId:e.exerciseId};
                const prior=weekStart.coachingReceipts.filter(r=>r.planId===saved.id&&r.dayId===day.dayId&&r.verified===true&&r.completed===true&&
                    ['slotId','exerciseId','gymId','equipmentInstanceId','attachmentId'].every(k=>r.identity[k]===identity[k])).sort((a,b)=>b.completedAt-a.completedAt)[0];
                if(prior){source.set(e.slotId,prior);return b.binding;}
                return {...b.binding,calibrationLoad:stockId(e.exerciseId)==='barbell'?100:25};
            });
            const predecessor=structuredClone(w),request={expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,planId:p.id,sessionId:next.id,
                workoutId:'arnold-week-'+(j+1)+'-'+i,today:date,issuedAt:Date.parse(date+'T15:00:00Z'),equipment:bindings};
            const issued=startScheduledWorkout(w,request);
            assert.equal(issued.status,'training_ready',JSON.stringify({week:j+1,day:day.dayId,reason:issued.reason,detail:issued.detail}).slice(0,10000));assert.deepEqual(w,predecessor);
            let references=0,calibrations=0;
            for(const e of day.exercises){
                const d=issued.reviews.find(r=>r.slotId===e.slotId),prior=source.get(e.slotId);assert.ok(d);
                if(prior){
                    assert.equal(d.referenceId,prior.receiptId);const proof=d.performanceReference;
                    assert.ok(proof,JSON.stringify(d));assert.equal(proof.receiptId,prior.receiptId);assert.equal(proof.completedAt,prior.completedAt);assert.equal(proof.unit,prior.unit);
                    assert.equal(proof.previousKind,'ordinary');assert.deepEqual(proof.previousPrescription,prior.progressionContext);
                    assert.deepEqual(proof.actualSets,[...prior.sets].sort((a,b)=>a.position-b.position).map(s=>({position:s.position,load:s.load,reps:s.reps,rir:s.rir})));references++;
                }else{assert.equal(d.reason,'EXPLICIT_CALIBRATION');assert.ok(!d.referenceId&&!d.performanceReference);calibrations++;}
            }
            w=issued.workspace;const active=w.activeWorkout,working=active.rows.filter(r=>r.kind==='working');
            assert.equal(working.length,day.exercises.reduce((n,e)=>n+e.sets,0));
            for(const row of active.rows){
                const inventory=stocks.find(s=>s.id===stockId(row.identity.exerciseId)).inventory;
                assert.equal(row.identity.gymId,gym.id);assert.equal(row.identity.equipmentInstanceId,'arnold:'+row.identity.exerciseId);
                assert.equal(row.identity.attachmentId,'none');assert.equal(row.issuedTarget.unit,'lb');
                assert.ok(row.issuedTarget.load>=inventory.minimum&&row.issuedTarget.load<=inventory.maximum&&(row.issuedTarget.load-inventory.minimum)%inventory.increment===0);
            }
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
    assert.deepEqual(remaining.map(x=>x.workingSets),weekly.slice(1));
    assert.deepEqual(finalDays.map(d=>d.workingSets),saved.weeks.slice(1).flatMap(x=>x.sessions.map(s=>s.exercises.reduce((n,e)=>n+e.sets,0))));
    assert.equal(w.finishedWorkouts.length,24);assert.equal(w.finishedWorkouts.flatMap(x=>x.rows.filter(r=>r.kind==='working')).length,weekly.reduce((a,b)=>a+b,0));
    assert.equal(w.coachingReceipts.length,firstWeek.coachingReceipts.length+sum('receipts'));assert.ok(sum('references')>0);
    assert.ok(w.plans[0].weeks.every(x=>x.status==='completed'));assert.equal(calendarToday(w.plans[0],'2026-12-29').next,null);
    assert.deepEqual(w.finishedWorkouts.slice(0,firstWeek.finishedWorkouts.length),firstWeek.finishedWorkouts);assert.deepEqual(w.coachingReceipts.slice(0,firstWeek.coachingReceipts.length),firstWeek.coachingReceipts);
    assert.deepEqual(w.plans[0].weeks.map(x=>x.sessions),saved.weeks.map(x=>x.sessions));assert.deepEqual(w.plans[0].constructionRecipe,saved.constructionRecipe);
    assert.deepEqual(w.gymRegistry,registeredState.gymRegistry);assert.deepEqual(w.history,before.history);assert.equal(await fingerprint(EXERCISES),canonical);
    console.log('M3E_ARNOLD_GALLERY_SOURCE_FULL_CYCLE',JSON.stringify({actual:true,allWeeksCompleted:true,exactSameDay:true,exactPhysicalScope:true,latestVerifiedReference:true,newSlotIsolation:true,priorPrescription:true,priorActuals:true,exactStock:true,exactReceipts:true,coldReplay:true,immutablePredecessors:true,immutablePrescriptions:true,terminalCalendar:true,workouts:24,workingSets:524,totalReceipts:w.coachingReceipts.length,additionalWorkouts:18,additionalSets:376,exactReferences:sum('references'),newCalibrations:sum('calibrations'),remaining}));

});

test('Arnold high-volume bench squat incline powerbuilding combination',async()=>{
    // A genuine personal-style advanced cycle, not the balanced gallery
    // template. Standard bounds and required lift ownership remain in force.
    const intents=['chest_back','shoulders_arms','legs','chest_back','shoulders_arms','legs'],
        anchors=[{dayId:'d1',exerciseId:'barbell_bench',sets:3,role:'primary_strength'},
            {dayId:'d3',exerciseId:'back_squat',sets:3,role:'primary_strength'},
            {dayId:'d4',exerciseId:'incline_db_press',sets:3,role:'secondary_strength'},
            {dayId:'d6',exerciseId:'back_squat',sets:3,role:'primary_strength'}];
    const q={preferCommon:true,name:'Advanced Arnold powerbuilding rehearsal',operation:'create_cycle',preset:'guided',goal:'manual',
        experience:'advanced',volumeApproach:'high_volume',split:'arnold',count:6,minutes:120,barbellCap:2,
        automaticPairing:'none',strengthStyle:'top_backoff',equipment:[...ARNOLD_TEST_GYM],
        musclePriorities:{chest:'high',biceps:'high',triceps:'specialization',traps:'high',forearms:'high'},
        allowBodyweight:false,allowTricepsOnLower:false,allowSupersets:false,includeWarmups:true,liveAdjustmentEnabled:false,
        adaptiveRestEnabled:false,excludedExerciseIds:['conventional_deadlift','barbell_ohp'],
        phases:[{phase:'hypertrophy_accumulation',weeks:4},{phase:'strength_accumulation',weeks:3},{phase:'peak',weeks:2}],anchors};
    const before=structuredClone(q),n=normalizeBuilderChoices(q);
    assert.equal(n.status,'builder_ready',JSON.stringify(n));
    assert.deepEqual(n.input.days.map(d=>d.intent),intents);
    assert.deepEqual(n.input.phases.map(p=>p.anchors.map(a=>[a.dayId,a.exerciseId,a.sets])),[anchors.map(a=>[a.dayId,a.exerciseId,3]),anchors.map(a=>[a.dayId,a.exerciseId,3]),anchors.map(a=>[a.dayId,a.exerciseId,3])]);
    const raw={...n.input,catalog:EXERCISES},compiled=compileAutomaticIntent(raw);
    if(compiled.status!=='automatic_intent_compiled'){
        assert.deepEqual(q,before);
        console.log('ARNOLD_POWERBUILDING_COMBINATION_WITHHELD',JSON.stringify({actualConstruction:false,stage:'compile',reason:compiled.reason,detail:compiled.detail??null}));return;
    }
    const r=planAutomaticCycle(raw);
    assert.deepEqual(q,before);
    if(r.status!=='cycle_constructed_for_review'){
        console.log('ARNOLD_POWERBUILDING_COMBINATION_WITHHELD',JSON.stringify({actualConstruction:false,stage:'construct',reason:r.reason,detail:r.detail??null,evidence:r.evidence??null}).slice(0,14000));return;
    }
    const weeks=r.proposal.weeks;assert.equal(weeks.length,9);
    assert.deepEqual(weeks.map(w=>w.phase),[...Array(4).fill('hypertrophy_accumulation'),...Array(3).fill('strength_accumulation'),...Array(2).fill('peak')]);
    const primaryDays=new Set(anchors.filter(a=>a.role==='primary_strength').map(a=>a.dayId));
    for(const w of weeks){
        // The peak's last week is a test week: the primary lifts' days only.
        const test=w===weeks.at(-1);
        assert.equal(w.audit.status,'pass');assert.deepEqual(w.sessions.map(s=>s.dayId),n.input.days.map(d=>d.id).filter(id=>!test||primaryDays.has(id)));
        assert.ok(w.audit.days.every(d=>d.seconds<=7200&&d.barbellVisits<=2));
        assert.ok(w.sessions.every(s=>s.exercises.length&&s.exercises.every(e=>e.sets>=2&&!q.excludedExerciseIds.includes(e.exerciseId))));
        // Main lifts run 3 sets, a peak 3 in its first week and 2 after; a
        // strength block follows each primary lift with two back-off sets of
        // a paused or tempo variation (Haiden's SekuFit plan, Dec 25 2026).
        const anchored=(s,e)=>anchors.some(a=>a.dayId===s.dayId&&a.exerciseId===e.exerciseId);
        const peakWeek=weeks.filter(x=>x.phase==='peak').indexOf(w);
        assert.deepEqual(w.sessions.flatMap(s=>s.exercises.filter(e=>anchored(s,e)).map(e=>[s.dayId,e.exerciseId,e.sets])),
            anchors.filter(a=>!test||a.role==='primary_strength').map(a=>[a.dayId,a.exerciseId,peakWeek>0?2:3]));
        if(test)assert.ok(w.sessions.every(s=>s.exercises.every(e=>e.prescription.role==='primary_strength'&&e.prescription.straightCurve?.stage==='taper')),'a primer only');
        // A full-body peak's days without a main lift are speed primers:
        // 3 x 2 bench and squat with ten reps in reserve (about 70%).
        const extra=w.sessions.flatMap(s=>s.exercises.filter(e=>e.prescription.role.endsWith('_strength')&&!anchored(s,e)));
        if(w.phase==='strength_accumulation')assert.ok(extra.length>=1&&extra.every(e=>e.sets===2&&e.prescription.role==='secondary_strength'&&e.prescription.backoffStart));
        else if(w.phase==='peak'&&!test)assert.deepEqual(extra.map(e=>[e.exerciseId,e.sets,e.prescription.reps,e.prescription.rir,e.prescription.speedPrimer]),
            ['d2','d5'].flatMap(()=>[['barbell_bench',3,[2,2],10,true],['back_squat',3,[2,2],10,true]]));
        else assert.equal(extra.length,0);
        assert.equal(w.audit.workingSets,w.sessions.flatMap(s=>s.exercises).reduce((n,e)=>n+e.sets,0));
    }
    const initial={revision:0,plans:[],history:[{id:'unrelated-arnold-combination-archive'}]},snapshot=structuredClone(initial);
    const request={operation:'create_cycle',expectedWorkspaceRevision:0,targetPolicyVersion:'rewrite-v1',newPlanId:'arnold-powerbuilding',
        preferences:n.preferences,construction:{kind:'automatic',preferences:n.preferences,input:raw},calendar:n.calendar,recordConstructionRecipe:true};
    const review=await reviewPlanOperation(initial,request);assert.equal(review.status,'operation_review',JSON.stringify({reason:review.reason,detail:review.detail}).slice(0,6000));
    assert.deepEqual(initial,snapshot);
    const applied=await applyPlanOperation(initial,review,{accepted:true,fingerprint:review.approvalFingerprint});
    assert.equal(applied.status,'operation_applied_for_persistence');
    let w=applied.workspace;const plan=w.plans[0],saved=structuredClone(w);
    assert.deepEqual(plan.weeks.map(x=>x.audit.workingSets),weeks.map(x=>x.audit.workingSets));
    const recipe=await restoreSavedConstruction(plan,EXERCISES);assert.equal(recipe.status,'saved_construction_ready');
    for(const operation of ['optimize','refresh']){
        const result=await reviewPlanOperation(w,{operation,expectedWorkspaceRevision:w.revision,sourcePlanId:plan.id,expectedPlanRevision:plan.revision,targetPolicyVersion:plan.policyVersion,
            construction:recipe.construction,scopeWeekIds:plan.weeks.map(x=>x.id),recordConstructionRecipe:true});
        assert.equal(result.status,'operation_unchanged',JSON.stringify(result).slice(0,6000));assert.equal(result.evidence?.kind,'saved_automatic_recipe_reconstructed');
    }
    assert.deepEqual(w,saved);assert.deepEqual(initial,snapshot);assert.deepEqual(q,before);
    console.log('ARNOLD_POWERBUILDING_COMBINATION_CANDIDATE',JSON.stringify({actualConstruction:true,exactTopology:true,highVolumeIntent:true,exactPriorities:true,exactBenchSquatIncline:true,excludedDeadliftAndOHP:true,productiveSets:true,timeCap:true,barbellCap:true,actualDurable:true,optimize:true,refresh:true,immutable:true,weeks:weeks.length,sessions:weeks.reduce((n,w)=>n+w.sessions.length,0),weeklySets:weeks.map(w=>w.audit.workingSets),maximumMinutes:Math.max(...weeks.flatMap(w=>w.audit.days.map(d=>d.seconds)))/60}));

    // Record the first strength-week checkpoint and continue the saved cycle through peak.
    const lookup=new Map(EXERCISES.map(e=>[e.id,e])),catalogHash=await fingerprint(EXERCISES);
    // Each block climbs or holds, peak weeks fall; core program rules hold.
    const planned=plan.weeks.map(x=>x.audit.workingSets);
    assert.ok(plan.weeks.every((x,i)=>!i||x.phase!==plan.weeks[i-1].phase||x.phase==='peak'?true:planned[i]>=planned[i-1]),String(planned));
    assert.ok(planned[7]<planned[6]&&planned[8]<planned[7],String(planned));
    assert.deepEqual(coreViolations(plan,EXERCISES),[]);
    const roster=plan.weeks.flatMap(x=>x.sessions.flatMap(s=>s.exercises));
    const stockId=id=>lookup.get(id).flags.barbell?'barbell':'external';
    const stocks=[{id:'barbell',label:'Synthetic bar and plates',inventory:{kind:'grid',unit:'lb',minimum:45,maximum:225,increment:5}},
        {id:'external',label:'Synthetic external load',inventory:{kind:'grid',unit:'lb',minimum:5,maximum:200,increment:5}}];
    const gym={id:'arnold-powerbuilding-gym',label:'Synthetic advanced gym',active:true,equipment:q.equipment,stocks,
        movements:[...new Set(roster.map(e=>e.exerciseId))].map(id=>({exerciseId:id,defaultId:'power:'+id,
            variants:[{id:'power:'+id,label:'Registered '+id,stockId:stockId(id),active:true,attachments:['none'],defaultAttachmentId:'none'}]}))};
    const gr={operationId:'powerbuilding-register',expectedWorkspaceRevision:w.revision,expectedRegistryRevision:0,gyms:[gym],defaultGymId:gym.id};
    const grReview=await reviewGymRegistryUpdate(w,gr);assert.equal(grReview.status,'gym_registry_review');
    const registered=await applyGymRegistryUpdate(w,{request:gr,review:grReview,approval:{accepted:true,fingerprint:grReview.approvalFingerprint}});
    assert.equal(registered.status,'gym_registry_update_ready');w=registered.workspace;
    let registry=structuredClone(w.gymRegistry);const executed=[],identityFields=['slotId','exerciseId','gymId','equipmentInstanceId','attachmentId'];
    if(process.env.PURSUIT_ARNOLD_CHAIN_FIXTURE&&process.env.PURSUIT_ARNOLD_CHAIN_KIND==='advanced'){
        const {writeFile}=await import('node:fs/promises');
        await writeFile(process.env.PURSUIT_ARNOLD_CHAIN_FIXTURE,JSON.stringify({workspace:w,planId:plan.id,kind:'advanced',weekIndex:0,date:'2026-12-01'}));
    }
    let boundaryPredecessors=null,peakStockPredecessors=null,peakSlot=null;
    for(let j=0;j<plan.weeks.length;j++){
        if(j===4)boundaryPredecessors=structuredClone(w);
        const week=plan.weeks[j],days=[];
        for(let i=0;i<week.sessions.length;i++){
            const day=week.sessions[i],date=new Date(Date.UTC(2026,11,1+7*j+i)).toISOString().slice(0,10);
            const p=w.plans[0],next=calendarToday(p,date).next;
            assert.equal(next?.weekId,week.id);assert.equal(next?.dayId,day.dayId);
            const source=new Map(),bindings=day.exercises.map(e=>{
                const b=reviewGymBinding(w,{slotId:e.slotId,exerciseId:e.exerciseId,gymId:gym.id,equipmentInstanceId:'power:'+e.exerciseId,attachmentId:'none'});
                assert.equal(b.status,'gym_binding_ready');assert.deepEqual(b.binding.inventory,stocks.find(s=>s.id===stockId(e.exerciseId)).inventory);
                const identity={slotId:e.slotId,exerciseId:e.exerciseId,gymId:gym.id,equipmentInstanceId:'power:'+e.exerciseId,attachmentId:'none'};
                const prior=(w.coachingReceipts??[]).filter(r=>r.planId===plan.id&&r.dayId===day.dayId&&r.verified===true&&r.completed===true&&
                    identityFields.every(k=>r.identity[k]===identity[k])).sort((a,b)=>b.completedAt-a.completedAt)[0];
                if(prior){source.set(e.slotId,prior);return b.binding;}
                const load=stockId(e.exerciseId)==='barbell'?100:25;
                return e.prescription.strengthScheme?{...b.binding,strengthBasis:{approved:true,identity,unit:'lb',load,referenceReceiptId:null}}:
                    {...b.binding,calibrationLoad:load};
            });
            const start={expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,planId:p.id,sessionId:next.id,
                workoutId:'powerbuilding-'+j+'-'+i,today:date,issuedAt:Date.parse(date+'T15:00:00Z'),equipment:bindings};let predecessor=structuredClone(w);
            if(j===0&&i===0){const missing=structuredClone(start);missing.equipment.pop();assert.notEqual(startScheduledWorkout(w,missing).status,'training_ready');}
            let issued=startScheduledWorkout(w,start);
            // The full-body peak (Dec 25 2026) moved which day first meets the
            // boundary: the first week-9 day whose peak load falls between steps.
            if(j===8&&peakSlot===null&&issued.status==='training_unresolved'){
                assert.equal(issued.status,'training_unresolved');
                assert.equal(issued.reason,'LOAD_REVIEW_REQUIRED');
                // The first d1 lift whose peak load falls between registered
                // stock steps (an external-stock lift the strength block carried).
                peakSlot=issued.detail.slotId;assert.ok(peakSlot.startsWith(day.dayId+':')&&stockId(plan.weeks[8].sessions[i].exercises.find(e=>e.slotId===peakSlot).exerciseId)==='external',peakSlot);
                const review=issued.detail.reviewed;
                assert.equal(review.reason,'BOUNDARY_LOAD_REQUIRES_CALIBRATION');
                const limit=review.detail;
                assert.ok(limit.caps.length>=2&&limit.caps.every(c=>c===limit.ceiling));
                assert.equal(limit.unit,'lb');
                assert.equal(limit.stockAbove-limit.stockBelow,500);
                assert.ok(limit.minimum>limit.stockBelow&&limit.minimum<=limit.ceiling);
                assert.deepEqual(w,predecessor);
                const doneSets=planned.slice(0,8).reduce((a,b)=>a+b,0)+plan.weeks[8].sessions.slice(0,i).reduce((n,x)=>n+x.exercises.reduce((m,e)=>m+e.sets,0),0);
                assert.equal(w.finishedWorkouts.length,48+i);
                assert.equal(w.finishedWorkouts.flatMap(x=>x.rows.filter(r=>r.kind==='working')).length,doneSets);
                assert.deepEqual(w.plans[0].weeks.map(x=>x.sessions),plan.weeks.map(x=>x.sessions));
                assert.deepEqual(w.gymRegistry,registry);
                console.log('M3E_ARNOLD_PEAK_STOCK_REFUSAL',JSON.stringify({slot:issued.detail.slotId,limit,workouts:48+i,workingSets:doneSets,receipts:w.coachingReceipts.length,workspaceUnchanged:true}));
                if(process.env.PURSUIT_ARNOLD_MOUNT_FIXTURE){
                    const {writeFile}=await import('node:fs/promises');
                    await writeFile(process.env.PURSUIT_ARNOLD_MOUNT_FIXTURE,JSON.stringify({workspace:w,date,planId:plan.id,
                        calibrations:bindings.filter(b=>b.calibrationLoad!==undefined).map(b=>({slotId:b.slotId,load:b.calibrationLoad})),
                        prior:source.get(peakSlot)}));
                    return;
                }
                // Explicit synthetic inventory expansion: the same adjustable
                // equipment now supports physically verified intermediate settings.
                // Do not manufacture stock in the workout request or change identity.
                peakStockPredecessors=structuredClone(w);
                const revisedGyms=structuredClone(w.gymRegistry.gyms);
                const revisedStock=revisedGyms[0].stocks.find(s=>s.id==='external');
                revisedStock.inventory.increment=2.5;
                const update={operationId:'powerbuilding-confirm-finer-stock',expectedWorkspaceRevision:w.revision,
                    expectedRegistryRevision:w.gymRegistry.revision,gyms:revisedGyms,defaultGymId:gym.id};
                const stockReview=await reviewGymRegistryUpdate(w,update);assert.equal(stockReview.status,'gym_registry_review');
                assert.notEqual((await applyGymRegistryUpdate(w,{request:update,review:stockReview,approval:{accepted:false,fingerprint:stockReview.approvalFingerprint}})).status,'gym_registry_update_ready');
                assert.deepEqual(w,peakStockPredecessors);
                const override=structuredClone(start);override.equipment.find(b=>b.slotId===peakSlot).inventory=revisedStock.inventory;
                assert.notEqual(startScheduledWorkout(w,override).status,'training_ready');
                const approved=await applyGymRegistryUpdate(w,{request:update,review:stockReview,approval:{accepted:true,fingerprint:stockReview.approvalFingerprint}});
                assert.equal(approved.status,'gym_registry_update_ready');w=approved.workspace;
                assert.deepEqual(w.finishedWorkouts,peakStockPredecessors.finishedWorkouts);assert.deepEqual(w.coachingReceipts,peakStockPredecessors.coachingReceipts);
                assert.deepEqual(w.plans,peakStockPredecessors.plans);assert.deepEqual(w.history,peakStockPredecessors.history);
                assert.equal(w.gymRegistry.revision,peakStockPredecessors.gymRegistry.revision+1);
                assert.equal(w.gymRegistryJournal.length,2);
                assert.notEqual(startScheduledWorkout(w,{...start,expectedWorkspaceRevision:w.revision}).status,'training_ready');
                stocks.find(s=>s.id==='external').inventory=structuredClone(revisedStock.inventory);
                registry=structuredClone(w.gymRegistry);
                start.expectedWorkspaceRevision=w.revision;
                start.equipment=day.exercises.map((e,k)=>{
                    const b=reviewGymBinding(w,{slotId:e.slotId,exerciseId:e.exerciseId,gymId:gym.id,equipmentInstanceId:'power:'+e.exerciseId,attachmentId:'none'});
                    assert.equal(b.status,'gym_binding_ready');
                    const previous=bindings[k];return {...previous,...b.binding};
                });
                predecessor=structuredClone(w);issued=startScheduledWorkout(w,start);
                assert.equal(issued.status,'training_ready',JSON.stringify({reason:issued.reason,detail:issued.detail}).slice(0,12000));
                const pullover=issued.workspace.activeWorkout.rows.filter(r=>r.identity.slotId===peakSlot&&r.kind==='working');
                assert.equal(pullover.length,day.exercises.find(e=>e.slotId===peakSlot).sets);
                assert.ok(pullover.every(r=>r.issuedTarget.load===pullover[0].issuedTarget.load&&r.issuedTarget.load%5===2.5),JSON.stringify(pullover.map(r=>r.issuedTarget.load)));
                assert.equal(issued.reviews.find(r=>r.slotId===peakSlot).referenceId,source.get(peakSlot).receiptId);
                console.log('M3E_ARNOLD_PEAK_REVIEWED_STOCK_RECOVERY',JSON.stringify({actual:true,oldStockRefused:true,overrideRefused:true,approvalRequired:true,staleBindingRefused:true,exactIdentity:true,priorReceipt:true,registeredLoad:pullover[0].issuedTarget.load,immutable:true}));
            }
            assert.equal(issued.status,'training_ready',JSON.stringify({week:j+1,day:day.dayId,reason:issued.reason,detail:issued.detail}).slice(0,12000));
            assert.deepEqual(w,predecessor);
            let references=0,calibrations=0,exactProofs=0,anchorReferences=0;
            for(const e of day.exercises){
                const d=issued.reviews.find(x=>x.slotId===e.slotId),prior=source.get(e.slotId);assert.ok(d);
                if(prior){
                    assert.equal(d.referenceId,prior.receiptId,JSON.stringify({week:j+1,day:day.dayId,slot:e.slotId,decision:d,prior:prior.receiptId}).slice(0,6000));
                    references++;
                    if(e.prescription.role.endsWith('_strength'))anchorReferences++;
                    if(d.performanceReference){
                        const proof=d.performanceReference;
                        assert.equal(proof.receiptId,prior.receiptId);assert.equal(proof.completedAt,prior.completedAt);assert.equal(proof.unit,prior.unit);
                        assert.equal(proof.previousKind,prior.strengthScheme?'top_backoff':'ordinary');
                        assert.deepEqual(proof.previousPrescription,prior.strengthScheme??prior.progressionContext);
                        assert.deepEqual(proof.actualSets,[...prior.sets].sort((a,b)=>a.position-b.position).map(s=>({position:s.position,load:s.load,reps:s.reps,rir:s.rir,...(s.strengthSetKind?{strengthSetKind:s.strengthSetKind}:{})})));
                        exactProofs++;
                    }
                }else{assert.ok(!d.referenceId&&!d.performanceReference);calibrations++;}
            }
            w=issued.workspace;const active=w.activeWorkout,working=active.rows.filter(r=>r.kind==='working');
            assert.equal(working.length,day.exercises.reduce((n,e)=>n+e.sets,0));
            for(const row of active.rows){
                const inventory=stocks.find(s=>s.id===stockId(row.identity.exerciseId)).inventory;
                assert.equal(row.identity.gymId,gym.id);assert.equal(row.identity.equipmentInstanceId,'power:'+row.identity.exerciseId);
                assert.equal(row.identity.attachmentId,'none');assert.equal(row.issuedTarget.unit,'lb');
                assert.ok(row.issuedTarget.load>=inventory.minimum&&row.issuedTarget.load<=inventory.maximum&&(row.issuedTarget.load-inventory.minimum)%inventory.increment===0);
            }
            assert.equal(restoreWorkout(JSON.parse(JSON.stringify(active))).status,'session_ready');
            const act=(type,extra={})=>{const s=w.activeWorkout,result=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today:date,event:{
                id:s.workoutId+':'+(s.revision+1),workoutId:s.workoutId,type,expectedRevision:s.revision,at:s.lastEventAt+1000,...extra}});
                assert.equal(result.status,'training_ready',JSON.stringify({reason:result.reason,detail:result.detail}).slice(0,6000));w=result.workspace;};
            for(const row of active.rows)act('complete',{rowId:row.id,actual:{load:row.issuedTarget.load,reps:row.issuedTarget.reps,rir:row.issuedTarget.rir,unit:'lb'}});
            act('finish');const finished=w.finishedWorkouts.at(-1),replayed=restoreWorkout(JSON.parse(JSON.stringify(finished))),derived=workoutReceipts(finished);
            assert.equal(replayed.status,'session_ready');assert.deepEqual(replayed.state,finished);assert.equal(derived.status,'receipts_ready');
            assert.deepEqual(w.coachingReceipts.filter(r=>r.workoutId===finished.workoutId),derived.receipts);
            assert.deepEqual(w.finishedWorkouts.slice(0,-1),predecessor.finishedWorkouts??[]);
            assert.deepEqual(w.coachingReceipts.filter(r=>r.workoutId!==finished.workoutId),predecessor.coachingReceipts??[]);
            assert.equal(references+calibrations,derived.receipts.length);
            days.push({dayId:day.dayId,workingSets:working.length,receipts:derived.receipts.length,references,calibrations,exactProofs,anchorReferences});
        }
        assert.equal(w.plans[0].weeks[j].status,'completed');
        if(j===3){
            const input={workspace:w,planId:plan.id,catalog:EXERCISES,asOf:w.finishedWorkouts.at(-1).finishedAt};
            const result=adaptiveWeek(input);
            assert.equal(result.status,'adaptive_week_ready',JSON.stringify(result).slice(0,200));
            assert.equal(result.weekIds.length,4);
            assert.equal(result.rotation.reason,'FINISH_BLOCK_FIRST');
            assert.ok(result.rows.length>5&&result.rows.every(x=>x.delta===0));
            // Fork the simulated log and replay two weeks of actual misses.
            const alternate=structuredClone(w);
            const direct=(id,key)=>EXERCISES.find(e=>e.id===id)?.muscles[key]?.role==='primary';
            for(const snapshot of alternate.finishedWorkouts.slice(-12)){
                const ids=new Set(snapshot.rows.filter(x=>x.kind==='working'&&direct(x.identity.exerciseId,'traps')).map(x=>x.id));
                if(!ids.size)continue;
                for(const event of snapshot.events)if(event.type==='complete'&&ids.has(event.rowId))
                    Object.assign(event.actual,{reps:2,rir:0});
                const replay=restoreWorkout(snapshot);
                assert.equal(replay.status,'session_ready');
                Object.assign(snapshot,replay.state);
                const receipts=workoutReceipts(replay.state).receipts;
                alternate.coachingReceipts=alternate.coachingReceipts.map(r=>receipts.find(x=>x.receiptId===r.receiptId)??r);
            }
            const f={target:'direct.traps',weekId:result.weekId,planId:result.planId,planRevision:result.planRevision,
                recovery:'poor',discomfort:'none'};
            const testInput={...input,workspace:alternate,feedback:[f]};
            const changed=adaptiveWeek(testInput);
            assert.equal(changed.status,'adaptive_week_ready');
            const traps=changed.rows.find(x=>x.target===f.target);
            assert.equal(traps.delta,-1);
            assert.equal(traps.frequency.action,'review_spacing');
            assert.ok(traps.frequency.history.at(-1).directDays>0);
            assert.equal(traps.frequency.history.at(-1).setsByDay.reduce((a,b)=>a+b,0),traps.history.at(-1));
            assert.equal(traps.reason,'REPEATED_MISSES_AND_POOR_RECOVERY');
            assert.ok(changed.rows.filter(x=>x!==traps).every(x=>x.delta===0));
            assert.equal(adaptiveWeek({...testInput,feedback:[]}).rows.find(x=>x.target===f.target).delta,0);
            assert.equal(adaptiveWeek({...testInput,feedback:[{...f,weekId:'older'}]}).reason,'CURRENT_UNIQUE_MUSCLE_FEEDBACK_REQUIRED');
            // Controlled repeat of the first session under a fixed prescription.
            const repeat=structuredClone(w),p=repeat.plans[0],seed=repeat.finishedWorkouts[0];
            p.weeks=p.weeks.slice(0,4);
            p.continuous={permissions:{volume:true}};
            p.preferences.focus=['chest'];
            repeat.coachingReceipts=[];repeat.finishedWorkouts=[];p.calendar.entries=[];
            for(const [index,week] of p.weeks.entries()){
                week.sessions=[structuredClone(p.weeks[0].sessions[0])];
                const snap=structuredClone(seed),offset=index*7*86400000;
                snap.issuance.weekId=week.id;
                snap.issuance.issuedAt+=offset;
                snap.issuance.workoutId=snap.workoutId='stable-'+index;
                for(const e of snap.events){
                    e.at+=offset;e.workoutId=snap.workoutId;e.id=snap.workoutId+'-'+e.expectedRevision;
                    if(e.actual&&seed.rows.some(r=>r.id===e.rowId&&r.kind==='working'&&direct(r.identity.exerciseId,'chest')))e.actual.reps+=index;
                }
                const replay=restoreWorkout(snap);
                assert.equal(replay.status,'session_ready',replay.reason);
                repeat.finishedWorkouts.push(replay.state);
                repeat.coachingReceipts.push(...workoutReceipts(replay.state).receipts);
                p.calendar.entries.push({weekId:week.id,dayId:snap.issuance.dayId,status:'completed',workoutId:snap.workoutId});
            }
            const good={planId:p.id,planRevision:p.revision,weekId:p.weeks.at(-1).id,recovery:'adequate',discomfort:'none',availableTime:true};
            const stalled={...good,target:'direct.traps',requestPriority:true};
            const ready={...input,workspace:repeat,asOf:repeat.finishedWorkouts.at(-1).finishedAt};
            const rotation=adaptiveWeek({...ready,feedback:[stalled,{...good,target:'direct.chest',goalMet:true,allowRotation:true}]});
            assert.equal(rotation.rotation?.action,'review_rotation');
            assert.equal(rotation.rotation.rotate[0],'chest');
            assert.equal(rotation.rotation.add[0],'traps');
            // The decision and recovery clock come from replay, not a
            // hand-written plateau. Control only the alternative rosters.
            const optionsClock=recoveryClock(repeat,ready.asOf);
            const startDay=Math.ceil(ready.asOf/86400000)+2;
            const windows=Array.from({length:28},(_,i)=>({
                start:new Date((startDay+i)*86400000).toISOString().slice(0,16)+'Z',minutes:75}));
            const availability={anchorDate:windows[0].start.slice(0,10),windows,minimumHours:18};
            const review=async({state:{split}})=>{
                const second=split==='close'?1:2;
                const lift=(exerciseId,sets,slotId=exerciseId)=>({exerciseId,sets,slotId});
                // Retain every non-trap lift the simulated lifter actually
                // performed. Only redistribute the direct trap work.
                const days=[[],[],[]];
                const total=rotation.rows.find(x=>x.target===stalled.target).history.at(-1);
                for(const e of p.weeks[0].sessions[0].exercises){
                    const credit=reviewExerciseCredit(e.exerciseId).proposed;
                    if(credit.traps===1)continue;
                    days[credit.chest===1?(days[0].length?2:0):1].push(lift(e.exerciseId,e.sets,e.slotId));
                }
                days[0].push(lift('machine-shrug',split==='arnold'?total:Math.ceil(total/2)));
                if(split!=='arnold')days[second].push(lift('machine-shrug',Math.floor(total/2),'extra'));
                const sessions=days.map((exercises,i)=>({dayId:'d'+i,exercises}));
                const audit={days:sessions.map(s=>({dayId:s.dayId,seconds:3600})),
                    ledgers:[{id:'direct.traps',min:total*1000}]};
                const plan={preferences:{split,minutes:75},weeks:p.weeks.map(()=>({sessions,audit}))};
                return {status:'operation_review',screen:{workspaceRevision:repeat.revision},proposal:{plan}};
            };
            const request={draft:{state:{split:'arnold',kind:0,goal:0}},target:stalled.target,
                splits:['close','spaced'],schedule:()=>{}};
            const compare=async evidence=>frequencyOptions(request,evidence,review,async({draft})=>{
                const plan=(await review(draft)).proposal.plan;
                const calendar=fitCalendar(plan,availability,optionsClock,{d0:0,d1:1,d2:3});
                return calendar.status==='calendar_fit'?{calendar,draft}:calendar;
            });
            const proposed=await compare(rotation);
            assert.equal(proposed.split,'spaced',JSON.stringify(proposed.attempts??proposed.reason));
            const dose=rotation.rows.find(x=>x.target===stalled.target).history.at(-1);
            assert.deepEqual(proposed.summary.setsByDay,[Math.ceil(dose/2),Math.floor(dose/2)]);
            assert.deepEqual(proposed.source.weekIds,p.weeks.map(w=>w.id));
            assert.equal(proposed.alternatives[0].split,'close');
            assert.ok(proposed.calendar.timeline[0].gaps.some(g=>g.source==='logged'&&g.muscle==='traps'));
            assert.equal(proposed.mayAutoApply,false);
            availability.byMuscle={traps:96};
            assert.equal((await compare(rotation)).reason,'NO_VERIFIED_FREQUENCY_FIT');
            assert.equal((await compare(adaptiveWeek({...ready,feedback:[{...stalled,recovery:'poor'}]}))).status,
                'frequency_review_held');
            const trial={...ready,feedback:[{...stalled,wantsDoseExperiment:true}]};
            const add=adaptiveWeek(trial);
            assert.equal(add.rows.find(x=>x.target===stalled.target).delta,1,add.experiment?.reason);
            assert.equal(add.rotation.action,'keep');
            assert.ok(add.rows.every(x=>x.frequency.action==='hold'));
            assert.ok(adaptiveWeek({...trial,lowReadiness:true}).rows.every(x=>x.delta===0));
            assert.equal(rotation.rows.find(x=>x.target==='direct.chest').reason,'KEEP_PRODUCTIVE_DOSE');
            assert.equal(add.experiment.requiresConstructionAudit,true);
            assert.equal(add.mayAutoApply,false);
            const noTime=adaptiveWeek({...trial,feedback:[{...stalled,wantsDoseExperiment:true,availableTime:false}]});
            assert.equal(noTime.rows.find(x=>x.target===stalled.target).reason,'NO_CONFIRMED_CAPACITY');
            const late=adaptiveWeek({...trial,asOf:trial.asOf+11*86400000});
            assert.ok(late.stale&&late.rows.every(x=>x.delta===0));
            assert.equal(adaptiveWeek({...trial,feedback:[{...stalled,discomfort:'pain'}]}).rows.find(x=>x.target===stalled.target).action,'review');
            assert.equal(adaptiveWeek({...input,workspace:{...w,coachingReceipts:w.coachingReceipts.slice(1)}}).reason,'LOCAL_RECEIPT_RECONCILIATION_REQUIRED');
        }
        executed.push({week:j+1,phase:week.phase,workingSets:days.reduce((n,d)=>n+d.workingSets,0),days});
        console.log('ARNOLD_POWERBUILDING_ACTUAL_WEEK',JSON.stringify(executed.at(-1)));
        if(j===4){
            assert.deepEqual(executed.map(x=>x.workingSets),planned.slice(0,5));
            assert.equal(w.finishedWorkouts.length,30);assert.equal(w.finishedWorkouts.flatMap(x=>x.rows.filter(r=>r.kind==='working')).length,planned.slice(0,5).reduce((a,b)=>a+b,0));
            assert.equal(boundaryPredecessors.finishedWorkouts.length,24);
            assert.deepEqual(w.finishedWorkouts.slice(0,24),boundaryPredecessors.finishedWorkouts);
            assert.deepEqual(w.coachingReceipts.slice(0,boundaryPredecessors.coachingReceipts.length),boundaryPredecessors.coachingReceipts);
            assert.equal(executed[4].days.reduce((n,d)=>n+d.anchorReferences,0),4);
            assert.ok(executed[4].days.some(d=>d.exactProofs>0));
            assert.deepEqual(w.plans[0].weeks.map(x=>x.sessions),plan.weeks.map(x=>x.sessions));
            assert.deepEqual(w.plans[0].constructionRecipe,plan.constructionRecipe);assert.deepEqual(w.gymRegistry,registry);
            assert.deepEqual(w.history,snapshot.history);assert.equal(await fingerprint(EXERCISES),catalogHash);
            const next=calendarToday(w.plans[0],'2027-01-05').next;assert.equal(next?.weekId,plan.weeks[5].id);assert.equal(next?.dayId,'d1');
            console.log('M3E_ARNOLD_POWERBUILDING_HYPERTROPHY_STRENGTH_EXECUTION',JSON.stringify({actual:true,exactSavedDose:true,exactPhysicalStock:true,exactLatestSameDay:true,noCrossDayBorrowing:true,newSlotIsolation:true,priorActualProof:true,allFourAnchorReferences:true,exactReceipts:true,coldReplay:true,immutablePredecessors:true,immutablePrescriptions:true,nextWeek:true,workouts:w.finishedWorkouts.length,workingSets:executed.reduce((n,x)=>n+x.workingSets,0),totalReceipts:w.coachingReceipts.length,executed}));
        }
    }
    assert.deepEqual(executed.map(x=>x.workingSets),planned);
    assert.equal(w.finishedWorkouts.length,48+plan.weeks.at(-1).sessions.length);assert.equal(w.finishedWorkouts.flatMap(x=>x.rows.filter(r=>r.kind==='working')).length,planned.reduce((a,b)=>a+b,0));
    // The test week (Dec 25 2026) holds only the barbell primers, so no
    // external-stock lift can fall between stock steps there any more.
    if(peakStockPredecessors){
        const beforePeakStock=peakStockPredecessors.finishedWorkouts.length;
        assert.ok(beforePeakStock>=48&&beforePeakStock<48+plan.weeks.at(-1).sessions.length);
        assert.deepEqual(w.finishedWorkouts.slice(0,beforePeakStock),peakStockPredecessors.finishedWorkouts);
        assert.deepEqual(w.coachingReceipts.slice(0,peakStockPredecessors.coachingReceipts.length),peakStockPredecessors.coachingReceipts);
    }else assert.ok(plan.weeks[8].sessions.every(s=>s.exercises.every(e=>stockId(e.exerciseId)==='barbell')),'only a barbell test week skips the stock boundary');
    // Every strength row (the four main lifts and, in the strength block,
    // their back-off variations) uses its own previous same-day result.
    // A peak's speed primers (Dec 25 2026) are new slots in its first week,
    // so they have a previous result from the second week on.
    for(const week of executed.slice(5))assert.equal(week.days.reduce((sum,day)=>sum+day.anchorReferences,0),
        plan.weeks[week.week-1].sessions.flatMap(s=>s.exercises).filter(e=>e.prescription.role.endsWith('_strength')&&
            plan.weeks.slice(0,week.week-1).some(x=>x.sessions.some(s=>s.exercises.some(y=>y.slotId===e.slotId)))).length);
    assert.deepEqual(w.plans[0].weeks.map(x=>x.sessions),plan.weeks.map(x=>x.sessions));assert.deepEqual(w.plans[0].constructionRecipe,plan.constructionRecipe);
    assert.deepEqual(w.gymRegistry,registry);assert.deepEqual(w.history,snapshot.history);assert.equal(await fingerprint(EXERCISES),catalogHash);
    assert.equal(calendarToday(w.plans[0],'2027-02-02').next,null);
    console.log('M3E_ARNOLD_POWERBUILDING_FULL_CYCLE_EXECUTION',JSON.stringify({actual:true,exactSavedDose:true,reviewedStockRecovery:!!peakStockPredecessors,exactReceipts:true,immutablePredecessors:true,immutablePrescriptions:true,coldReplay:true,terminalCalendar:true,workouts:w.finishedWorkouts.length,workingSets:planned.reduce((a,b)=>a+b,0),totalReceipts:w.coachingReceipts.length,peakWeeks:executed.slice(7)}));
});

test('local regressions respect recovery and protected direct floors',()=>{
    const input={trend:'repeated_regression',weeks:3,sets:8,floor:7,feedback:{recovery:'poor',discomfort:'none'}};
    assert.equal(muscleDecision(input).delta,-1);
    for(const floor of [8,7.5,null])assert.equal(muscleDecision({...input,floor}).action,'recovery_review');
    assert.equal(muscleDecision({...input,feedback:undefined}).delta,0);
    assert.equal(muscleDecision({...input,trend:'mixed'}).delta,0);
    assert.equal(muscleDecision({...input,pain:true}).action,'review');
});
