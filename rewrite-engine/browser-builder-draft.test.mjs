import assert from 'node:assert/strict';
import {test} from 'node:test';
import {openBuilderDraftStore,PLAN_BUILDER_DRAFT_KEY} from './browser-builder-draft.mjs';
import {normalizeBuilderChoices,describeBuilderReviewRefusal,editBuilderTopology,removeBuilderBlock,unresolvedBuilderAnchors} from './browser-builder-choices.mjs';

const inMemoryStorage=()=>{
    const entries=new Map();
    return {getItem:key=>entries.get(key)??null,setItem:(key,value)=>entries.set(key,value),removeItem:key=>entries.delete(key)};
};
const choices={name:'',operation:'create_continuous',preset:'auto_coach',goal:'manual',experience:'advanced',volumeApproach:'high_volume',
    split:'ulppl',count:5,minutes:'',barbellCap:2,automaticPairing:'ordered_sequence',strengthStyle:'top_backoff',
    allowBodyweight:false,allowTricepsOnLower:true,allowSupersets:false,includeWarmups:true,liveAdjustmentEnabled:false,adaptiveRestEnabled:false,
    equipment:[],musclePriorities:{forearms:'specialization'},phases:[{phase:'hypertrophy_accumulation',weeks:''}],
    anchors:[{dayId:'d1',exerciseId:'barbell_bench',sets:3,role:'primary_strength'}],excludedExerciseIds:['barbell_ohp']};
const lift={dayId:'d3',exerciseId:'incline_db_press',sets:0,role:'secondary_strength'};

test('an incomplete tab draft survives reload without becoming an executable plan',()=>{
    const storage=inMemoryStorage(),scope='workspace-a',draft={choices,lift};
    assert.equal(openBuilderDraftStore({scope,storage}).write(draft),true);
    assert.deepEqual(openBuilderDraftStore({scope,storage}).read(),draft);
    assert.notEqual(normalizeBuilderChoices(choices).status,'builder_ready');
    assert.equal(openBuilderDraftStore({scope:'workspace-b',storage}).read(),null);
    assert.equal(openBuilderDraftStore({scope,storage}).write(null),true);
    assert.equal(openBuilderDraftStore({scope,storage}).read(),null);
});

test('a durable plan reconciles interrupted approval while a refused attempt leaves choices editable',()=>{
    const storage=inMemoryStorage(),scope='workspace-a',draft={choices:null,lift,applyingPlanId:'reviewed-plan'};
    assert.equal(openBuilderDraftStore({scope,storage}).write({...draft,approval:{accepted:true}}),true);
    assert.deepEqual(openBuilderDraftStore({scope,committedPlanIds:['other-plan'],storage}).read(),draft);
    assert.equal(openBuilderDraftStore({scope,committedPlanIds:['reviewed-plan'],storage}).read(),null);
    assert.ok(!storage.getItem(PLAN_BUILDER_DRAFT_KEY).includes('approval'));
});

test('corrupt, unsupported, and inaccessible draft storage leave the editor usable',()=>{
    const scope='workspace-a',storage=inMemoryStorage(),store=openBuilderDraftStore({scope,storage});
    const writeRaw=raw=>storage.setItem(PLAN_BUILDER_DRAFT_KEY,raw);
    for(const raw of ['{', 'x'.repeat(250001), JSON.stringify({version:3,scope,draft:{choices,lift}}),
        JSON.stringify({version:1,scope,draft:{choices:{...choices,phases:[null]},lift}}),
        JSON.stringify({version:1,scope,draft:{choices:{...choices,split:'constructor'},lift}})]){
        writeRaw(raw);
        assert.equal(store.read(),null);
    }
    const throwing=()=>{throw Error('storage unavailable');};
    const blocked=openBuilderDraftStore({scope,storage:{getItem:throwing,setItem:throwing,removeItem:throwing}});
    assert.equal(blocked.read(),null);
    assert.equal(blocked.write({choices,lift}),false);
    assert.equal(blocked.write(null),false);
});

test('guided creation stage persists without authorizing construction or crossing workspaces',()=>{
    const storage=inMemoryStorage(),scope='workspace-a',store=openBuilderDraftStore({scope,storage});
    const draft={choices:null,lift:null,step:3};
    assert.equal(store.write(draft),true);
    assert.deepEqual(store.read(),draft);
    assert.equal(openBuilderDraftStore({scope:'workspace-b',storage}).read(),null);
    assert.equal(store.write({...draft,step:7}),false);
    assert.equal(store.write({...draft,step:-1}),false);
    assert.deepEqual(store.read(),draft);
});

 test('schedule edits never silently remove authored strength exposure and require reassignment before construction',()=>{
    const ready={...choices,name:'Bench and squat',minutes:90,equipment:['barbell','bench','rack'],phases:[{phase:'hypertrophy_accumulation',weeks:4}],anchors:[...choices.anchors,{dayId:'d5',exerciseId:'back_squat',sets:3,role:'primary_strength'}]};
    assert.equal(normalizeBuilderChoices(ready).status,'builder_ready');
    const reduced=editBuilderTopology(ready,'upper_lower',4);
    assert.deepEqual(reduced.anchors,ready.anchors);
    assert.deepEqual(unresolvedBuilderAnchors(reduced),[ready.anchors[1]]);
    assert.equal(normalizeBuilderChoices(reduced).reason,'INVALID_LIFT_SELECTION');
    const storage=inMemoryStorage(),scope='workspace-a',draft={choices:reduced,lift,step:3};
    assert.equal(openBuilderDraftStore({scope,storage}).write(draft),true);
    assert.deepEqual(openBuilderDraftStore({scope,storage}).read(),draft);
    const reassigned={...reduced,anchors:reduced.anchors.map(a=>a.dayId==='d5'?{...a,dayId:'d4'}:a)};
    assert.deepEqual(unresolvedBuilderAnchors(reassigned),[]);
    assert.equal(normalizeBuilderChoices(reassigned).status,'builder_ready');
    assert.equal(ready.anchors[1].dayId,'d5');
});

test('strict creation intent is explicit, ordered, backward compatible and survives tab draft recovery',()=>{
    const ready={...choices,name:'Bench and squat',minutes:90,equipment:['barbell','bench','rack'],
        phases:[{phase:'hypertrophy_accumulation',weeks:4}],split:'full_body',count:3};
    assert.deepEqual(normalizeBuilderChoices(ready).calendar,{mode:'flexible'});
    const strict={...ready,scheduleMode:'strict',scheduleAnchor:'2026-12-02',scheduleOffsets:{d1:0,d2:2,d3:4}};
    const r=normalizeBuilderChoices(strict);assert.equal(r.status,'builder_ready');
    assert.deepEqual(r.calendar,{mode:'strict',anchorDate:'2026-12-02',patterns:[{dayId:'d1',offset:0},{dayId:'d2',offset:2},{dayId:'d3',offset:4}],minimumGapDays:1});
    assert.equal(normalizeBuilderChoices({...strict,scheduleAnchor:'2026-02-30'}).reason,'BUILDER_STRICT_DATES_REQUIRED');
    for(const offsets of [{d1:0,d2:0,d3:4},{d1:0,d2:4,d3:2},{d1:0,d2:2}])
        assert.equal(normalizeBuilderChoices({...strict,scheduleOffsets:offsets}).reason,'BUILDER_STRICT_ORDER_REQUIRED');
    const expanded=editBuilderTopology(strict,'full_body',4);
    assert.deepEqual(expanded.scheduleOffsets,strict.scheduleOffsets);
    assert.equal(normalizeBuilderChoices(expanded).reason,'BUILDER_STRICT_ORDER_REQUIRED');
    const storage=inMemoryStorage(),scope='workspace-a',d={choices:strict,lift,step:1};
    assert.equal(openBuilderDraftStore({scope,storage}).write(d),true);
    assert.deepEqual(openBuilderDraftStore({scope,storage}).read(),d);
    assert.deepEqual(normalizeBuilderChoices({...strict,scheduleMode:'flexible'}).calendar,{mode:'flexible'});
    assert.equal(openBuilderDraftStore({scope,storage}).write({...d,choices:{...strict,scheduleOffsets:{d1:8}}}),false);
    assert.deepEqual(openBuilderDraftStore({scope,storage}).read(),d);
});


test('authored finite percentage anchors persist as exact intent and reject incompatible phase, equipment, role and dose',()=>{
    const ready={...choices,name:'Reviewed 5/3/1',operation:'create_cycle',minutes:120,equipment:['barbell','bench','rack'],
        phases:[{phase:'strength_accumulation',weeks:4},{phase:'strength_accumulation',weeks:4}],anchors:[{...choices.anchors[0],percentage:{scheme:'531',tier:'t1'}}]};
    const result=normalizeBuilderChoices(ready);assert.equal(result.status,'builder_ready');
    assert.deepEqual(result.preferences.anchors,ready.anchors);assert.deepEqual(result.input.phases.map(p=>p.anchors),[ready.anchors,ready.anchors]);
    const store=openBuilderDraftStore({scope:'percentage',storage:inMemoryStorage()}),d={choices:ready,lift:ready.anchors[0],step:3};
    assert.equal(store.write(d),true);assert.deepEqual(store.read(),d);
    assert.equal(normalizeBuilderChoices({...ready,operation:'create_continuous'}).reason,'BUILDER_PERCENTAGE_FINITE_PLAN_REQUIRED');
    assert.equal(normalizeBuilderChoices({...ready,equipment:['dumbbell']}).reason,'BUILDER_PERCENTAGE_EQUIPMENT_REQUIRED');
    assert.equal(normalizeBuilderChoices({...ready,phases:[{phase:'peak',weeks:4}]}).reason,'BUILDER_PERCENTAGE_PHASE_REQUIRED');
    assert.equal(normalizeBuilderChoices({...ready,anchors:[{...ready.anchors[0],sets:2}]}).reason,'BUILDER_PERCENTAGE_DOSE_REQUIRED');
    assert.equal(normalizeBuilderChoices({...ready,anchors:[{...ready.anchors[0],role:'secondary_strength'}]}).reason,'BUILDER_PERCENTAGE_SPEC_REQUIRED');
    assert.equal(store.write({...d,lift:{...d.lift,percentage:{scheme:'gzclp',tier:'t1',stage:3}}}),false);
    assert.deepEqual(store.read(),d);
});


test('explicit GZCLP stage sequences retain every choice and project exact canonical stage sets',()=>{
    const a={...choices.anchors[0],sets:5,percentage:{scheme:'gzclp',tier:'t1',stage:1},percentageStages:[1,2,3,1]};
    const q={...choices,name:'Staged cycle',operation:'create_cycle',minutes:120,equipment:['barbell','bench','rack'],
        phases:[1,2,3,1].map(()=>({phase:'strength_accumulation',weeks:1})),anchors:[a]};
    const r=normalizeBuilderChoices(q);assert.equal(r.status,'builder_ready');assert.deepEqual(r.preferences.anchors,[a]);
    assert.deepEqual(r.input.phases.map(p=>[p.anchors[0].percentage.stage,p.anchors[0].sets]),[[1,5],[2,6],[3,10],[1,5]]);
    assert.ok(r.input.phases.every(p=>p.anchors[0].percentageStages===undefined));
    for(const stages of [[2,2,3,1],[1,3,3,1],[1,2,1,1],[1,2,3]])assert.equal(normalizeBuilderChoices({...q,anchors:[{...a,percentageStages:stages}]}).reason,'BUILDER_GZCLP_STAGE_SEQUENCE_REQUIRED');
    const store=openBuilderDraftStore({scope:'staged',storage:inMemoryStorage()}),d={choices:q,lift:null,step:3};
    assert.equal(store.write(d),true);assert.deepEqual(store.read(),d);
    const invalid={...d,choices:{...q,anchors:[{...a,percentageStages:[1,3,3,1]}]}};
    assert.equal(store.write(invalid),true);assert.deepEqual(store.read(),invalid);assert.notEqual(normalizeBuilderChoices(invalid.choices).status,'builder_ready');
});


test('removing an explicit staged block removes its corresponding stage and retains all other identities',()=>{
    const q={phases:[1,2,3,4].map(id=>({id})),anchors:[{dayId:'d1',percentageStages:[1,2,3,1]},{dayId:'d2',sets:3}]};
    const r=removeBuilderBlock(q,1);assert.deepEqual(r.phases.map(p=>p.id),[1,3,4]);assert.deepEqual(r.anchors[0].percentageStages,[1,3,1]);
    assert.deepEqual(q.anchors[0].percentageStages,[1,2,3,1]);assert.deepEqual(r.anchors[1],q.anchors[1]);assert.equal(removeBuilderBlock(q,0),q);
});


test('appending an unreviewed staged block then deleting an earlier block never silently reassigns a later stage',()=>{
    const a={...choices.anchors[0],sets:5,percentage:{scheme:'gzclp',tier:'t1',stage:1},percentageStages:[1,2,3,1]};
    const q={...choices,name:'Staged cycle',operation:'create_cycle',minutes:120,equipment:['barbell','bench','rack'],
        phases:[1,2,3,4,5].map(()=>({phase:'strength_accumulation',weeks:1})),anchors:[a]};
    assert.equal(normalizeBuilderChoices(q).reason,'BUILDER_GZCLP_STAGE_SEQUENCE_REQUIRED');
    const r=removeBuilderBlock(q,1);assert.equal(r.phases.length,4);assert.deepEqual(r.anchors[0].percentageStages,[1,3,1]);
    assert.equal(normalizeBuilderChoices(r).reason,'BUILDER_GZCLP_STAGE_SEQUENCE_REQUIRED');
    assert.deepEqual(q.anchors[0].percentageStages,[1,2,3,1]);
    const removedUnreviewed=removeBuilderBlock(q,4);assert.deepEqual(removedUnreviewed.anchors[0].percentageStages,[1,2,3,1]);
    assert.equal(normalizeBuilderChoices(removedUnreviewed).status,'builder_ready');
    const store=openBuilderDraftStore({scope:'incomplete-stage-deletion',storage:inMemoryStorage()}),d={choices:r,lift:null,step:3};
    assert.equal(store.write(d),true);assert.deepEqual(store.read(),d);
});


// Isolate builder-to-constructor parity from the much longer browser suite.
// This exercises the same catalog and policy, not a synthetic plan snapshot.
test('finite percentage builder intent produces exact canonical audited 5/3/1 and staged GZCLP prescriptions',async()=>{
    const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
    const {compileAutomaticIntent,planAutomaticCycle}=await import('./automatic-intent.mjs');
    const {compilePercentagePrescription}=await import('./percentage-prescription.mjs');
    const common={...choices,name:'Canonical percentage builder',operation:'create_cycle',experience:'advanced',volumeApproach:'high_volume',minutes:120,
        automaticPairing:'none',equipment:['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','bands'],
        musclePriorities:{chest:'specialization',triceps:'specialization',biceps:'high',traps:'high',forearms:'high',front_delts:'maintenance'},
        anchors:[{dayId:'d1',exerciseId:'barbell_bench',sets:3,role:'primary_strength'},
            {dayId:'d2',exerciseId:'back_squat',sets:3,role:'primary_strength'},
            {dayId:'d3',exerciseId:'incline_db_press',sets:3,role:'secondary_strength'},
            {dayId:'d5',exerciseId:'back_squat',sets:3,role:'primary_strength'}],excludedExerciseIds:['conventional_deadlift','barbell_ohp']};
    for(const scheme of ['531','gzclp']){
        const staged=scheme==='gzclp',stages=staged?[1,2,3,1]:null;
        const anchor={...common.anchors[0],sets:staged?5:3,percentage:{scheme,tier:'t1',...(staged?{stage:1}:{})},...(staged?{percentageStages:stages}:{})};
        const q={...common,operation:staged?'create_cycle':'create_program',phases:staged?stages.map(()=>({phase:'strength_accumulation',weeks:1})):[{phase:'strength_accumulation',weeks:4}],anchors:[anchor,...common.anchors.slice(1)]};
        const normalized=normalizeBuilderChoices(q);assert.equal(normalized.status,'builder_ready');
        const input={...normalized.input,catalog:EXERCISES};
        const compiled=compileAutomaticIntent(input);assert.equal(compiled.status,'automatic_intent_compiled',JSON.stringify(compiled.reason));
        assert.deepEqual(compiled.contract.phases.map(p=>p.visits.find(v=>v.id==='d1:barbell_bench').requiredSets),staged?[5,6,10,5]:[3]);
        const result=planAutomaticCycle(input);assert.equal(result.status,'cycle_constructed_for_review',JSON.stringify({reason:result.reason,detail:result.detail}).slice(0,12000));
        const weeks=result.proposal.weeks;assert.equal(weeks.length,4);
        for(const [i,w] of weeks.entries()){
            assert.equal(w.audit.status,'pass');assert.equal(w.sessions.length,5);
            const rows=w.sessions.flatMap(s=>s.exercises),lift=rows.find(e=>e.slotId==='d1:barbell_bench');
            assert.equal(lift.sets,staged?[5,6,10,5][i]:3);
            assert.equal(lift.prescription.progressionMethod,'percentage');
            assert.deepEqual(lift.prescription.percentageProtocol,compilePercentagePrescription({scheme,tier:'t1',blockId:staged?'block'+i:'block0',week:staged?1:i+1,weeks:staged?1:4,phase:'strength_accumulation',...(staged?{stage:stages[i]}:{})}));
            assert.equal(lift.prescription.strengthScheme,undefined);
            for(const a of common.anchors.slice(1))assert.ok(rows.some(e=>e.slotId===a.dayId+':'+a.exerciseId&&e.sets===a.sets),'all ordinary authored lifts retained');
        }
        console.log('BUILDER_CANONICAL_PERCENTAGE',JSON.stringify({scheme,sets:weeks.map(w=>w.audit.workingSets),stages,exact:true,audited:true}));
    }
});


test('builder refusal disclosure remains explicit even without capacity evidence and never exposes raw diagnostic payloads',()=>{
    assert.equal(describeBuilderReviewRefusal({status:'operation_review'}),null);
    const rejected=describeBuilderReviewRefusal({status:'operation_unresolved',reason:'CONSTRUCTION_UNRESOLVED',
        detail:{reason:'PERCENTAGE_ANCHOR_DOSE_OR_REP_CONFLICT',raw:'private fixture'}});
    assert.equal(rejected.reason,'CONSTRUCTION_UNRESOLVED');
    assert.equal(rejected.detail,'PERCENTAGE_ANCHOR_DOSE_OR_REP_CONFLICT');
    assert.match(rejected.message,/does not establish/);
    assert.ok(!JSON.stringify(rejected).includes('private fixture'));
    assert.match(describeBuilderReviewRefusal({status:'training_screen_unresolved',reason:'PLAN_CREATION_STALE'}).message,/workspace changed/);
    assert.match(describeBuilderReviewRefusal({status:'training_screen_unresolved',reason:'ACTIVE_WORKOUT_LOCK'}).message,/active workout/);
    const unknown=describeBuilderReviewRefusal({status:'operation_unresolved',reason:'Error: private path',detail:{reason:'private payload'}});
    assert.equal(unknown.reason,'PLAN_REVIEW_UNRESOLVED');assert.equal(unknown.detail,null);
    assert.ok(!JSON.stringify(unknown).includes('private'));
});


test('finite linked percentage authoring preserves exact groups and refuses partial, misordered, wrong-role or wrong-lift scopes',async()=>{
    const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
    const {compileAutomaticIntent}=await import('./automatic-intent.mjs');
    const {compilePercentagePrescription}=await import('./percentage-prescription.mjs');
    const common={...choices,name:'Linked percentage builder',operation:'create_cycle',minutes:120,split:'full_body',count:3,
        automaticPairing:'none',equipment:['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','bands'],
        musclePriorities:{},excludedExerciseIds:['conventional_deadlift','barbell_ohp']};
    for(const scheme of ['531beg','texas']){
        const supplemental=scheme==='531beg',parts=supplemental?['t1','t2']:['tx_volume','tx_recovery','tx_intensity'],sets=supplemental?[3,5]:[5,2,1],weeks=supplemental?4:1;
        const anchors=parts.map((part,i)=>({dayId:'d'+(i+1),exerciseId:'barbell_bench',sets:sets[i],role:supplemental&&i===1?'secondary_strength':'primary_strength',percentage:{scheme,tier:supplemental?part:'t1',...(!supplemental?{dayType:part}:{})}}));
        const q={...common,phases:[{phase:'strength_accumulation',weeks},{phase:'strength_accumulation',weeks}],anchors};
        const r=normalizeBuilderChoices(q);assert.equal(r.status,'builder_ready');assert.deepEqual(r.preferences.anchors,anchors);assert.deepEqual(r.input.phases.map(p=>p.anchors),[anchors,anchors]);
        const store=openBuilderDraftStore({scope:scheme,storage:inMemoryStorage()}),draft={choices:q,lift:anchors.at(-1),step:3};
        assert.equal(store.write(draft),true);assert.deepEqual(store.read(),draft);
        const partial={...draft,choices:{...q,anchors:anchors.slice(0,-1)}};
        assert.equal(store.write(partial),true);assert.deepEqual(store.read(),partial);assert.equal(normalizeBuilderChoices(partial.choices).reason,'BUILDER_LINKED_PERCENTAGE_GROUP_REQUIRED');
        assert.equal(normalizeBuilderChoices({...q,anchors:anchors.map((a,i)=>i===0?{...a,exerciseId:'back_squat'}:a)}).reason,'BUILDER_LINKED_PERCENTAGE_GROUP_REQUIRED');
        assert.equal(normalizeBuilderChoices({...q,anchors:anchors.map((a,i)=>i===0?{...a,role:'secondary_strength'}:a)}).reason,'BUILDER_PERCENTAGE_SPEC_REQUIRED');
        if(!supplemental)assert.equal(normalizeBuilderChoices({...q,anchors:anchors.map((a,i)=>({...a,dayId:'d'+(3-i)}))}).reason,'BUILDER_LINKED_PERCENTAGE_GROUP_REQUIRED');
        const compiled=compileAutomaticIntent({...r.input,catalog:EXERCISES});assert.equal(compiled.status,'automatic_intent_compiled',JSON.stringify({reason:compiled.reason,detail:compiled.detail}).slice(0,2000));
        for(const phase of compiled.contract.phases)for(const a of anchors){const row=phase.visits.find(v=>v.id===a.dayId+':'+a.exerciseId);
            assert.equal(row.requiredSets,a.sets);assert.equal(row.role,a.role);assert.deepEqual(row.percentage,a.percentage);
            assert.equal(compilePercentagePrescription({...a.percentage,blockId:phase.id,week:1,weeks,phase:'strength_accumulation'}).rows.length,a.sets);}
        console.log('BUILDER_CANONICAL_LINKED_INTENT',JSON.stringify({scheme,parts,sets,weeks,compiled:true,partialRefused:true,draftRetained:true}));
    }
});


test('linked finite builder choices construct fully audited canonical Beginner/FSL and Texas groups',async()=>{
    const {linkedBuilderFixture}=await import('./browser-linked-builder-fixture.mjs');
    const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
    const {planAutomaticCycle}=await import('./automatic-intent.mjs');
    const {compilePercentagePrescription}=await import('./percentage-prescription.mjs');
    for(const scheme of ['531beg','texas']){
        const f=linkedBuilderFixture(scheme),normalized=normalizeBuilderChoices({...f.choices,anchors:[...f.choices.anchors,...f.anchors]});
        assert.equal(normalized.status,'builder_ready');
        const result=planAutomaticCycle({...normalized.input,catalog:EXERCISES});
        assert.equal(result.status,'cycle_constructed_for_review',JSON.stringify({scheme,reason:result.reason,detail:result.detail}).slice(0,12000));
        assert.equal(result.proposal.weeks.length,f.weeks);
        for(const [i,w] of result.proposal.weeks.entries()){
            assert.equal(w.audit.status,'pass');assert.equal(w.sessions.length,3);
            const rows=w.sessions.flatMap(s=>s.exercises);
            assert.equal(rows.filter(e=>e.prescription.percentageProtocol?.scheme===scheme).length,f.anchors.length);
            for(const a of f.anchors){
                const row=rows.find(e=>e.slotId===a.dayId+':'+a.exerciseId);
                assert.equal(row.sets,a.sets);assert.equal(row.prescription.progressionMethod,'percentage');
                assert.deepEqual(row.prescription.percentageProtocol,compilePercentagePrescription({...a.percentage,
                    blockId:'block0',week:i+1,weeks:f.weeks,phase:'strength_accumulation'}));
            }
            assert.ok(rows.some(e=>e.slotId===f.ordinary.dayId+':'+f.ordinary.exerciseId&&e.sets===f.ordinary.sets));
        }
        console.log('BUILDER_CANONICAL_LINKED_CONSTRUCTION',JSON.stringify({scheme,audited:true,weeklySets:result.proposal.weeks.map(w=>w.audit.workingSets),members:f.parts,sets:f.sets}));
    }
});


test('native wave options never expose generic continuous or incomplete plan renewal',async()=>{
    const {native531WaveOptions}=await import('./browser-531-wave-options.mjs');
    const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
    const w={activeWorkout:null},plan={continuous:{preset:'auto_coach'}};
    assert.equal(native531WaveOptions(w,plan,EXERCISES).reason,'REVIEWED_NATIVE_WAVE_APPEND_REQUIRED');
    assert.equal(native531WaveOptions({...w,activeWorkout:{}},{},EXERCISES).reason,'REVIEWED_NATIVE_WAVE_APPEND_REQUIRED');
    assert.equal(native531WaveOptions(w,null,EXERCISES).reason,'REVIEWED_NATIVE_WAVE_APPEND_REQUIRED');
    assert.deepEqual(plan,{continuous:{preset:'auto_coach'}});
});


test('screen initial top-set review uses movement identity from prescription with exact registered stock',async()=>{
    const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
    const {compileTopBackoff,reviewTopBackoff}=await import('./strength-scheme.mjs');
    const exerciseId='back_squat',slotId='d3:back_squat',gymId='reviewed-gym',equipmentInstanceId='reviewed-rack',attachmentId='none',
        inventory={kind:'grid',unit:'lb',minimum:5,maximum:500,increment:.5};
    const scheme=compileTopBackoff({phase:'strength_accumulation',role:'primary_strength',sets:3,rir:2,experience:'advanced'}),
        identity={exerciseId,slotId,gymId,equipmentInstanceId,attachmentId};
    const projection={status:'training_screen_ready',workspaceRevision:7,selectedPlanId:'p',selectionLocked:false,
        view:{canStart:true,planRevision:2,calendar:{next:{id:'session'}},nextSession:{session:{exercises:[{exerciseId,slotId,sets:3,prescription:{strengthScheme:scheme}}]}}}};
    let history=[],request;
    const controller={readTrainingScreen:async()=>structuredClone(projection),
        reviewGymBinding:async q=>{assert.deepEqual(q,{slotId,exerciseId,gymId,equipmentInstanceId,attachmentId});
            return {status:'gym_binding_ready',exerciseId,binding:{slotId,gymId,equipmentInstanceId,attachmentId,inventory}};},
        reviewStart:async q=>{request=q;const b=q.equipment[0],r=reviewTopBackoff({scheme,identity,inventory,basis:b.strengthBasis,history,asOf:q.issuedAt});
            return r.status==='progression_review'?{status:'workout_start_review',request:q,targets:r.targets}:r;}};
    const ui=createTrainingScreenSession(controller,{today:()=> '2026-12-09',clock:()=>({wallMs:5000,elapsedMs:0,timebaseId:'test'}),newId:()=> 'test-workout'});
    const args={workspaceRevision:7,selections:[{slotId,gymId,equipmentInstanceId,attachmentId}],calibrations:[{slotId,load:25,kind:'initial_top_set'}]};
    const first=await ui.reviewStart(args);
    assert.equal(first.status,'workout_start_review',JSON.stringify(first));
    assert.deepEqual(request.equipment[0].strengthBasis,{approved:true,identity,unit:'lb',load:25,referenceReceiptId:null});
    assert.deepEqual(first.targets.map(t=>t.load),[25,22.5,22.5]);assert.equal(request.equipment[0].calibrationLoad,undefined);
    history=[{identity,unit:'lb',verified:true,completed:true,completedAt:1000,receiptId:'prior',plannedWorkingSets:3,strengthScheme:scheme,
        sets:first.targets.map(t=>({position:t.position,status:'performed',strengthSetKind:t.strengthSetKind,load:t.load,reps:t.reps,rir:t.rir}))}];
    assert.equal((await ui.reviewStart(args)).reason,'APPROVED_TOP_SET_BASIS_REQUIRED');
    const next=await ui.reviewStart({...args,calibrations:[]});
    assert.equal(next.status,'workout_start_review',JSON.stringify(next));assert.equal(request.equipment[0].strengthBasis,undefined);
    console.log('INITIAL_TOP_SET_EXACT_BINDING',JSON.stringify({identity:true,loads:[25,22.5,22.5],historyRefused:true,blankHistory:true}));
});


test('native finite wave controller reviews four real completed predecessor workouts and canonical appended forecasts',async()=>{
    const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
    const {reviewPlanOperation,applyPlanOperation}=await import('./plan-operations.mjs');
    const {reviewGymRegistryUpdate,applyGymRegistryUpdate}=await import('./gym-registry.mjs');
    const {calendarToday}=await import('./training-calendar.mjs');
    const {startScheduledWorkout,applyScheduledWorkoutEvent}=await import('./scheduled-workout.mjs');
    const {createBrowserTrainingController}=await import('./browser-training-controller.mjs');
    const {reviewProtocolLoads}=await import('./percentage-prescription.mjs');
    const preferences={name:'Native reviewed wave',includeWarmups:false},planId='native-wave-source',slotId='wave:bench',
        identity={exerciseId:'barbell_bench',slotId,gymId:'native-gym',equipmentInstanceId:'native-bench',attachmentId:'none'},
        inventory={kind:'grid',unit:'lb',minimum:5,maximum:500,increment:.5};
    const equipment=['barbell','bench','rack'],construction={kind:'explicit',preferences,input:{
        policyVersion:'explicit-phase-curves-v1',catalog:EXERCISES,equipment,excludedExerciseIds:[],allowBodyweight:false,
        athleteDoseBounds:[{id:'direct.chest',min:3000,preferred:3000,max:3000,weight:3}],
        phases:[{id:'wave1',phase:'strength_accumulation',weeks:4,doseCurve:{entryPermille:1000,exitPermille:1000},
            days:[{id:'upper',maximumSeconds:1800,overheadSeconds:60,maxVisits:4,maxBarbellVisits:1}],
            visits:[{id:slotId,exerciseId:identity.exerciseId,dayId:'upper',requiredSets:3,minimumVisitSets:3,maximumSets:3,
                setupSeconds:60,activeSeconds:40,restSeconds:240,role:'primary_strength',
                percentage:{scheme:'531',tier:'t1'},loadingMode:'external_load',
                progressionSelection:{status:'method_selected',method:'double',source:'auto',reason:'BROWSER_PERCENTAGE_FIXTURE'}}],
            minimumWorkingSets:3,maximumWorkingSets:3,minimumPreviousSetRatioPermille:1000,maximumPreviousSetRatioPermille:1000}]}};
    let w={revision:0,plans:[]};
    const apply=async r=>{assert.equal(r.status,'operation_review',JSON.stringify(r).slice(0,5000));
        const a=await applyPlanOperation(w,r,{accepted:true,fingerprint:r.approvalFingerprint});
        assert.equal(a.status,'operation_applied_for_persistence',JSON.stringify(a).slice(0,5000));w=a.workspace;};
    await apply(await reviewPlanOperation(w,{operation:'create_program',expectedWorkspaceRevision:0,targetPolicyVersion:'rewrite-v1',
        newPlanId:planId,preferences,construction,calendar:{},recordConstructionRecipe:true}));
    const gym={id:identity.gymId,label:'Native verified stock',active:true,equipment,
        stocks:[{id:'stock',label:'Half-pound stock',inventory}],movements:[{exerciseId:identity.exerciseId,defaultId:identity.equipmentInstanceId,
            variants:[{id:identity.equipmentInstanceId,label:'Verified bench',active:true,stockId:'stock',attachments:['none'],defaultAttachmentId:'none'}]}]};
    const gymRequest={operationId:'native-register',expectedWorkspaceRevision:w.revision,expectedRegistryRevision:0,defaultGymId:gym.id,gyms:[gym]};
    const gr=await reviewGymRegistryUpdate(w,gymRequest),ga=await applyGymRegistryUpdate(w,{request:gymRequest,review:gr,approval:{accepted:true,fingerprint:gr.approvalFingerprint}});
    assert.equal(ga.status,'gym_registry_update_ready',JSON.stringify(ga));w=ga.workspace;
    const pc=createBrowserTrainingController({read:async()=>structuredClone(w),compareAndSwap:async()=>{throw Error('read-only fixture');}});
    assert.notEqual((await pc.readNativeWaveOptions({workspaceRevision:w.revision,planId})).status,'native_wave_options_ready');
    const day=i=>new Date(Date.UTC(2026,11,1+i*7)).toISOString().slice(0,10),wall=i=>Date.parse(day(i)+'T15:00Z');
    await apply(await reviewPlanOperation(w,{operation:'configure_training_max',sourcePlanId:planId,expectedWorkspaceRevision:w.revision,
        expectedPlanRevision:w.plans[0].revision,targetPolicyVersion:'rewrite-v1',
        trainingMax:{action:'initialize',identity,blockId:'wave1',revision:'initial-basis',asOf:wall(0),load:100,unit:'lb'}}));
    const sourceIds=[];
    const request=i=>({expectedWorkspaceRevision:w.revision,expectedPlanRevision:w.plans[0].revision,planId,
        sessionId:calendarToday(w.plans[0],day(i)).next.id,workoutId:'native-source-'+i,today:day(i),issuedAt:wall(i),
        equipment:[{slotId,gymId:gym.id,equipmentInstanceId:identity.equipmentInstanceId,attachmentId:'none',inventory}]});
    for(let i=0;i<4;i++){
        const q=request(i),issued=startScheduledWorkout(w,q);assert.equal(issued.status,'training_ready',JSON.stringify(issued));w=issued.workspace;
        const event=(type,extra={})=>{const a=w.activeWorkout,r=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today:day(i),
            event:{id:q.workoutId+':'+(a.revision+1),type,workoutId:q.workoutId,expectedRevision:a.revision,at:a.lastEventAt+1000,...extra}});
            assert.equal(r.status,'training_ready',JSON.stringify(r));w=r.workspace;};
        for(const row of [...w.activeWorkout.rows])event('complete',{rowId:row.id,actual:{load:row.target.load,reps:row.target.reps+(row.target.amrap?4:0),rir:row.target.rir,unit:'lb'}});
        event('finish');sourceIds.push(q.workoutId);
    }
    const before=structuredClone(w),options=await pc.readNativeWaveOptions({workspaceRevision:w.revision,planId});
    assert.equal(options.status,'native_wave_options_ready',JSON.stringify(options));assert.deepEqual(options.sourceWeeks,[1,2,3,4]);
    const args={workspaceRevision:w.revision,planId,choices:[{slotId,increment:5}],blockId:'wave2',basisRevision:'next-basis',asOf:wall(4)};
    const r=await pc.reviewNativeWaveAppend(args);assert.equal(r.status,'operation_review',JSON.stringify({reason:r.reason,detail:r.detail}).slice(0,10000));
    const f=r.nativeWaveForecast.forecasts[0],basis=r.proposal.plan.trainingMaxBases.at(-1);
    assert.deepEqual(f.identity,identity);assert.deepEqual(f.samples.map(x=>x.workoutId),sourceIds);
    assert.deepEqual(f.weeks.map(x=>x.week),[5,6,7,8]);assert.deepEqual(r.proposal.plan.weeks.slice(0,4),before.plans[0].weeks);
    assert.deepEqual(f.weeks.map(x=>x.targets),r.proposal.plan.weeks.slice(4).map(x=>reviewProtocolLoads({
        protocol:x.sessions[0].exercises[0].prescription.percentageProtocol,basis,identity,inventory,planId,asOf:wall(4)}).targets));
    assert.notEqual((await pc.reviewNativeWaveAppend({...args,choices:[]})).status,'operation_review');
    assert.notEqual((await pc.reviewNativeWaveAppend({...args,choices:[{slotId,increment:100}]})).status,'operation_review');
    assert.deepEqual(w,before);
    const {nativeWaveForecast,...canonical}=r;
    const {fingerprint}=await import('./plan-operations.mjs');
    const direct={operation:'renew_531_wave',expectedWorkspaceRevision:w.revision,sourcePlanId:planId,expectedPlanRevision:w.plans[0].revision,
        targetPolicyVersion:'rewrite-v1',wave:structuredClone(canonical.proposal.transition.request)};
    for(const change of [q=>{q.constraints.weekDays[0][0].maximumSeconds+=600;},q=>{q.constraints.weekDays[0][0].maxBarbellVisits+=1;},
        q=>{q.constraints.equipment.push('dumbbell');},q=>{q.constraints.catalog[0].name+=' changed';}]){
        const tampered=structuredClone(direct);change(tampered.wave);
        assert.equal((await reviewPlanOperation(w,tampered)).reason,'EXACT_SAVED_NATIVE_WAVE_CONSTRAINTS_REQUIRED');
        const forged=structuredClone(canonical);forged.proposal.transition.request=tampered.wave;
        forged.approvalFingerprint=await fingerprint(forged.proposal);
        assert.equal((await applyPlanOperation(w,forged,{accepted:true,fingerprint:forged.approvalFingerprint})).reason,'EXACT_SAVED_NATIVE_WAVE_CONSTRAINTS_REQUIRED');
    }
    assert.deepEqual(w,before);
    console.log('NATIVE_531_EXACT_CONSTRAINT_FENCE',JSON.stringify({duration:true,barbellCap:true,equipment:true,catalog:true,reviewRefused:true,forgedApprovalRefused:true,workspaceUnchanged:true}));
    await apply(canonical);assert.deepEqual(w.finishedWorkouts,before.finishedWorkouts);assert.deepEqual(w.coachingReceipts,before.coachingReceipts);
    const next=startScheduledWorkout(w,request(4));assert.equal(next.status,'training_ready',JSON.stringify(next));
    assert.deepEqual(next.workspace.activeWorkout.rows.filter(x=>x.kind==='working').map(x=>x.target.load),f.weeks[0].targets.map(x=>x.load));
    console.log('NATIVE_531_CANONICAL_APPEND',JSON.stringify({sourceIds,previous:f.previous,next:f.proposed,appended:f.weeks.map(x=>x.week),exactForecast:true,actualIssuance:true,immutableHistory:true}));
});


test('screen requires exact separate consent for reviewed native wave accessory restoration',async()=>{
    const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
    const slotId='upper:curl',exerciseId='db_curl',inventory={kind:'grid',unit:'lb',minimum:5,maximum:100,increment:5};
    const identity={slotId,exerciseId,gymId:'g',equipmentInstanceId:'dumbbells',attachmentId:'none'};
    const reviews=[{slotId,identity,unit:'lb',productive:{receiptId:'productive',sets:[{position:1,load:30,reps:10,rir:2}]},
        recovery:{receiptId:'recovery',sets:[{position:1,load:20,reps:10,rir:5}]},targets:[{load:30,reps:10,rir:2}]}];
    const screen={status:'training_screen_ready',workspaceRevision:3,selectedPlanId:'p',selectionLocked:false,
        view:{canStart:true,planRevision:2,calendar:{next:{id:'session'}},nextSession:{session:{exercises:[{slotId,exerciseId,sets:1,prescription:{}}]}}}};
    let started=0;
    const controller={readTrainingScreen:async()=>structuredClone(screen),
        reviewGymBinding:async()=>({status:'gym_binding_ready',exerciseId,binding:{slotId,gymId:'g',equipmentInstanceId:'dumbbells',attachmentId:'none',inventory}}),
        reviewStart:async request=>({status:'workout_start_review',request,waveRestorationReviews:structuredClone(reviews)}),
        start:async()=>{started++;return {status:'training_ready'};}};
    const ui=createTrainingScreenSession(controller,{today:()=> '2026-12-09',clock:()=>({wallMs:1000,elapsedMs:0,timebaseId:'test'}),newId:()=> 'wave-restoration'});
    const r=await ui.reviewStart({workspaceRevision:3,calibrations:[]});
    assert.equal(r.status,'workout_start_review');
    assert.equal((await ui.acceptStart()).reason,'EXACT_WAVE_RESTORATION_APPROVAL_REQUIRED');
    const wrong=structuredClone(reviews);wrong[0].targets[0].load=35;
    assert.equal((await ui.acceptStart({waveRestorationAccepted:true,waveRestorationReviews:wrong})).reason,'EXACT_WAVE_RESTORATION_APPROVAL_REQUIRED');
    assert.equal(started,0);
    assert.equal((await ui.acceptStart({waveRestorationAccepted:true,waveRestorationReviews:reviews})).status,'training_ready');
    assert.equal(started,1);
    console.log('NATIVE_WAVE_RESTORATION_CONSENT',JSON.stringify({missingRefused:true,wrongRefused:true,exactAccepted:true,oneStart:true}));
});

test('screen readiness approval composes with exact wave and peak consent without authorizing a stale start',async()=>{
    const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
    const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
    const slotId='upper:curl',exerciseId='db_curl',inventory={kind:'grid',unit:'lb',minimum:5,maximum:100,increment:5};
    const readiness={status:'readiness_ready',reviewRequired:true,signals:[{kind:'combined_stress_budget',dimension:'systemic'}]};
    const wave=[{slotId,targets:[{load:25,reps:10,rir:2}]}],peak={status:'peak_event_review',conflicts:[{kind:'EVENT_DATE_PASSED'}]};
    const projection={status:'training_screen_ready',workspaceRevision:3,selectedPlanId:'p',selectionLocked:false,
        view:{canStart:true,planRevision:2,plan:{preferences:{readinessMode:'review'}},calendar:{next:{id:'session'}},nextSession:{session:{exercises:[{slotId,exerciseId,sets:1,prescription:{}}]}}}};
    let started=0,elapsedMs=0;
    const controller={readTrainingScreen:async()=>structuredClone(projection),
        reviewGymBinding:async()=>({status:'gym_binding_ready',exerciseId,binding:{slotId,gymId:'g',equipmentInstanceId:'db',attachmentId:'none',inventory}}),
        reviewStart:async request=>{
            assert.deepEqual(request.readiness,{catalog:EXERCISES,accepted:false});
            return {status:'workout_start_review',request:{...request,readiness:{...request.readiness,accepted:true,review:structuredClone(readiness)},peakEvent:{accepted:true,review:structuredClone(peak)}},waveRestorationReviews:structuredClone(wave)};
        },
        start:async request=>{assert.deepEqual(request.readiness.review,readiness);started++;return {status:'training_ready'};}};
    const ui=createTrainingScreenSession(controller,{today:()=> '2026-12-09',clock:()=>({wallMs:1000+elapsedMs,elapsedMs,timebaseId:'test'}),newId:()=> 'readiness-start'});
    const args={workspaceRevision:3,calibrations:[]};
    const consent={readinessAccepted:true,readinessReview:readiness,waveRestorationAccepted:true,waveRestorationReviews:wave,peakEventAccepted:true,peakEventReview:peak};
    assert.equal((await ui.reviewStart(args)).status,'workout_start_review');
    assert.equal((await ui.acceptStart({...consent,waveRestorationAccepted:false})).reason,'EXACT_WAVE_RESTORATION_APPROVAL_REQUIRED');
    assert.equal((await ui.acceptStart({...consent,readinessAccepted:false})).reason,'EXACT_SESSION_READINESS_APPROVAL_REQUIRED');
    assert.equal((await ui.acceptStart({...consent,readinessReview:{...readiness,signals:[]}})).reason,'EXACT_SESSION_READINESS_APPROVAL_REQUIRED');
    assert.equal((await ui.acceptStart({...consent,peakEventAccepted:false})).reason,'EXACT_PEAK_EVENT_TIMING_APPROVAL_REQUIRED');
    assert.equal(started,0);
    ui.invalidateStartReview();
    assert.equal((await ui.acceptStart(consent)).reason,'WORKOUT_START_REVIEW_REQUIRED');
    assert.equal(started,0);
    assert.equal((await ui.reviewStart(args)).status,'workout_start_review');
    elapsedMs=31000;
    assert.equal((await ui.acceptStart(consent)).reason,'WORKOUT_START_REVIEW_EXPIRED');
    assert.equal((await ui.acceptStart(consent)).reason,'WORKOUT_START_REVIEW_REQUIRED');
    assert.equal(started,0);
    assert.equal((await ui.reviewStart(args)).status,'workout_start_review');
    assert.equal((await ui.acceptStart(consent)).status,'training_ready');
    assert.equal(started,1);
    console.log('M3E_READINESS_COMPOSED_CONSENT',JSON.stringify({configuredCatalog:true,waveRequired:true,readinessRequired:true,forgedRefused:true,peakRequired:true,cancelledRefused:true,expiredRefused:true,oneStart:true}));
});

test('readiness settings cancellation and in-flight invalidation require a fresh exact review',async()=>{
    const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
    const screen={status:'training_screen_ready',workspaceRevision:2,selectedPlanId:'p',selectionLocked:false,
        view:{plan:{id:'p',revision:1,policyVersion:'rewrite-v1',preferences:{readinessMode:'off'}}}};
    let applied=0,release,entered,delay=false;
    const waitForReview=()=>new Promise(resolve=>{entered=resolve;});
    const controller={readTrainingScreen:async()=>structuredClone(screen),
        reviewPlan:async request=>{
            assert.deepEqual(request.workoutReviews,{readinessMode:'review'});
            if(delay){await new Promise(resolve=>{release=resolve;entered();});}
            return {status:'operation_review',approvalFingerprint:'exact-reviewed-settings',proposal:{operation:'configure_workout_reviews'}};
        },
        acceptPlan:async()=>{applied++;return {status:'transaction_committed',workspace:{revision:3},receipt:{planId:'p'}};}};
    const ui=createTrainingScreenSession(controller,{today:()=> '2026-12-09',clock:()=>({wallMs:1000,elapsedMs:0,timebaseId:'test'}),newId:()=> 'settings-id'});
    const args={workspaceRevision:2,kind:'configure_workout_reviews',workoutReviews:{readinessMode:'review'}};
    const first=await ui.reviewPlanSettings(args);
    assert.equal(first.status,'operation_review');
    const approval={accepted:true,fingerprint:first.approvalFingerprint};
    ui.invalidatePlanSettingsReview();
    assert.equal((await ui.acceptPlanSettings(approval)).reason,'EXACT_PLAN_SETTINGS_APPROVAL_REQUIRED');
    delay=true;const began=waitForReview(),pending=ui.reviewPlanSettings(args);
    await began;ui.invalidatePlanSettingsReview();release();
    assert.equal((await pending).reason,'PLAN_SETTINGS_REVIEW_INVALIDATED');
    assert.equal((await ui.acceptPlanSettings(approval)).reason,'EXACT_PLAN_SETTINGS_APPROVAL_REQUIRED');
    assert.equal(applied,0);
    delay=false;const fresh=await ui.reviewPlanSettings(args);
    assert.equal(fresh.status,'operation_review');
    assert.equal((await ui.acceptPlanSettings({accepted:true,fingerprint:fresh.approvalFingerprint})).status,'transaction_committed');
    assert.equal(applied,1);
    console.log('M3E_READINESS_SETTINGS_REVOCATION',JSON.stringify({cancelled:true,inFlightRefused:true,staleRefused:true,unchanged:true,freshAccepted:true,oneCommit:true}));
});

// Probe the four-day power/hypertrophy topology before enabling a gallery
// mapping. This is a newly authored candidate, never execution of a PI seed.
test('PHUL gallery candidate requires four audited mixed-phase weeks and exact early strength anchors',async()=>{
    const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
    const {planAutomaticCycle}=await import('./automatic-intent.mjs');
    const q={...choices,name:'PHUL — power & hypertrophy',operation:'create_program',goal:'manual',experience:'intermediate',volumeApproach:'balanced',
        split:'upper_lower',count:4,minutes:90,barbellCap:2,automaticPairing:'none',strengthStyle:'top_backoff',
        equipment:['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','bands'],
        musclePriorities:{},allowBodyweight:false,allowTricepsOnLower:false,allowSupersets:false,includeWarmups:true,
        excludedExerciseIds:[],phases:[{phase:'mixed_accumulation',weeks:4}],
        anchors:[{dayId:'d1',exerciseId:'barbell_bench',sets:3,role:'primary_strength'},
            {dayId:'d1',exerciseId:'barbell_row',sets:3,role:'secondary_strength'},
            {dayId:'d2',exerciseId:'back_squat',sets:3,role:'primary_strength'},
            {dayId:'d2',exerciseId:'rdl',sets:3,role:'secondary_strength'}]};
    const before=structuredClone(q),n=normalizeBuilderChoices(q);
    assert.equal(n.status,'builder_ready');
    assert.deepEqual(n.input.days.map(d=>[d.id,d.intent]),[['d1','upper'],['d2','lower'],['d3','upper'],['d4','lower']]);
    assert.deepEqual(n.input.phases[0].anchors,q.anchors);
    const result=planAutomaticCycle({...n.input,catalog:EXERCISES});
    assert.equal(result.status,'cycle_constructed_for_review',JSON.stringify(result).slice(0,12000));
    const weeks=result.proposal.weeks;
    assert.equal(weeks.length,4);
    for(const w of weeks){
        assert.equal(w.phase,'mixed_accumulation');
        assert.equal(w.audit.status,'pass');
        assert.equal(w.sessions.length,4);
        assert.deepEqual(w.sessions.map(d=>d.dayId),['d1','d2','d3','d4']);
        assert.deepEqual(w.sessions.flatMap(d=>d.exercises.filter(e=>e.prescription.role.endsWith('_strength')).map(e=>({dayId:d.dayId,exerciseId:e.exerciseId,sets:e.sets,role:e.prescription.role}))).sort((a,b)=>(a.dayId+a.exerciseId).localeCompare(b.dayId+b.exerciseId)),
            [...q.anchors].sort((a,b)=>(a.dayId+a.exerciseId).localeCompare(b.dayId+b.exerciseId)));
        assert.ok(w.sessions.slice(2).every(d=>d.exercises.length&&d.exercises.every(e=>['hypertrophy_compound','hypertrophy_isolation'].includes(e.prescription.role))));
        assert.ok(w.sessions.every(d=>d.exercises.every(e=>e.sets>=2&&EXERCISES.some(x=>x.id===e.exerciseId&&!x.flags.bodyweight))));
        assert.ok(w.audit.days.every(d=>d.seconds<=5400));
        assert.equal(w.audit.workingSets,w.sessions.flatMap(d=>d.exercises).reduce((n,e)=>n+e.sets,0));
    }
    assert.deepEqual(q,before);
    // Use the split selector and review/accept commands used by the general builder.
    const selected=editBuilderTopology({...q,split:'upper_lower',anchors:[],phases:[{phase:'hypertrophy_accumulation',weeks:4}]},'phul',4);
    assert.deepEqual(selected.anchors,q.anchors);
    const general=normalizeBuilderChoices(selected);
    assert.equal(general.status,'builder_ready');assert.equal(general.preferences.split,'phul');
    assert.deepEqual({...general.input,split:n.input.split},n.input);
    assert.equal(normalizeBuilderChoices({...selected,anchors:[]}).reason,'PHUL_POWER_DAYS_REQUIRED');
    const changed=structuredClone(selected);changed.anchors[1].sets=2;
    assert.equal(normalizeBuilderChoices(changed).input.phases[0].anchors[1].sets,2);
    assert.deepEqual(editBuilderTopology(changed,'phul',4),changed);
    assert.equal(normalizeBuilderChoices({...selected,excludedExerciseIds:['barbell_bench']}).reason,'REQUIRED_LIFT_EXCLUDED');
    const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
    const {createBrowserTrainingController}=await import('./browser-training-controller.mjs');
    const {fingerprint}=await import('./plan-operations.mjs');
    const {calendarToday}=await import('./training-calendar.mjs');
    const {startScheduledWorkout,applyScheduledWorkoutEvent}=await import('./scheduled-workout.mjs');
    const {restoreWorkout,workoutReceipts}=await import('./session-runtime.mjs');
    let w={revision:0,plans:[],history:[]},serial=0;
    const store={async read(){return structuredClone(w);},async compareAndSwap(expected,next){
        if(expected.revision!==w.revision||expected.fingerprint!==await fingerprint(w))return false;
        w=structuredClone(next);return true;
    }};
    const screen=createTrainingScreenSession(createBrowserTrainingController(store),{today:()=> '2026-12-01',
        clock:()=>({timebaseId:'fixture',elapsedMs:0,wallMs:Date.UTC(2026,11,1)}),newId:()=> 'general-phul-'+(++serial)});
    const review=await screen.reviewCreatePlan({...general,workspaceRevision:0});
    assert.equal(review.status,'operation_review',review.reason);
    assert.deepEqual(review.proposal.plan.weeks.map(w=>w.sessions),weeks.map(w=>w.sessions));
    const commit=await screen.acceptPlanSettings({accepted:true,fingerprint:review.approvalFingerprint});
    assert.equal(commit.status,'transaction_committed',JSON.stringify({status:commit.status,reason:commit.reason}));
    const planned=structuredClone(w.plans[0].weeks.map(w=>w.sessions));
    let sets=0,receipts=0;
    for(let i=0;i<16;i++){
        const plan=w.plans[0],today=new Date(Date.UTC(2026,11,1+i)).toISOString().slice(0,10);
        const next=calendarToday(plan,today).next,day=planned[Math.floor(i/4)][i%4];
        assert.equal(next.dayId,day.dayId);
        const start=startScheduledWorkout(w,{expectedWorkspaceRevision:w.revision,expectedPlanRevision:plan.revision,
            planId:plan.id,workoutId:'phul-'+i,sessionId:next.id,today,issuedAt:Date.parse(today+'T15:00Z'),
            equipment:day.exercises.map(e=>({slotId:e.slotId,gymId:'synthetic',equipmentInstanceId:e.exerciseId,
                attachmentId:'none',inventory:{kind:'grid',unit:'lb',minimum:5,maximum:200,increment:2.5},calibrationLoad:40}))});
        assert.equal(start.status,'training_ready',JSON.stringify({reason:start.reason,detail:start.detail}));w=start.workspace;
        const act=(type,extra={})=>{const active=w.activeWorkout;
            const done=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today,event:{
                id:active.workoutId+':'+(active.revision+1),type,workoutId:active.workoutId,expectedRevision:active.revision,
                at:active.lastEventAt+1000,...extra}});
            assert.equal(done.status,'training_ready',done.reason);w=done.workspace;};
        for(const row of w.activeWorkout.rows){act('complete',{rowId:row.id,actual:{load:row.target.load,reps:row.target.reps,
            rir:row.target.rir,unit:row.target.unit}});if(row.kind==='working')sets++;}
        act('finish');
        const finished=w.finishedWorkouts.at(-1),cold=restoreWorkout(JSON.parse(JSON.stringify(finished)));
        assert.deepEqual(cold.state,finished);
        const derived=workoutReceipts(cold.state);assert.equal(derived.status,'receipts_ready');
        assert.deepEqual(w.coachingReceipts.filter(r=>r.workoutId===finished.workoutId),derived.receipts);receipts+=derived.receipts.length;
    }
    assert.equal(sets,351);assert.equal(w.finishedWorkouts.length,16);
    assert.deepEqual(w.plans[0].weeks.map(w=>w.sessions),planned);
    console.log('PHUL_GENERAL_BUILDER_EXECUTION',JSON.stringify({fourWeekGalleryMatch:true,workouts:16,sets,receipts,coldReplay:true}));
    console.log('PHUL_GALLERY_CANONICAL_CANDIDATE',JSON.stringify({actualConstruction:true,exactAnchors:true,lateHypertrophy:true,productiveSets:true,timeCap:true,immutableChoices:true,weeks:4,sessions:16,weeklySets:weeks.map(w=>w.audit.workingSets),maximumMinutes:Math.max(...weeks.flatMap(w=>w.audit.days.map(d=>d.seconds)))/60}));
});

// Evaluate the original no-gym description without guessing an old seed
// or assuming a bench, pull-up bar, weights, or additional resistance.
test('Bodyweight and Bands candidate is either exactly audited or explicitly withheld',async()=>{
    const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
    const {planAutomaticCycle}=await import('./automatic-intent.mjs');
    const {catalogExerciseEligible}=await import('./catalog-contract.mjs');
    const q={...choices,name:'Bodyweight & Bands',operation:'create_program',goal:'manual',
        experience:'novice',volumeApproach:'balanced',split:'full_body',count:3,minutes:90,barbellCap:0,
        automaticPairing:'none',strengthStyle:'top_backoff',equipment:['bands'],musclePriorities:{},allowBodyweight:true,
        allowTricepsOnLower:false,allowSupersets:false,includeWarmups:true,excludedExerciseIds:[],
        phases:[{phase:'hypertrophy_accumulation',weeks:4}],anchors:[]};
    const before=structuredClone(q),n=normalizeBuilderChoices(q);
    assert.equal(n.status,'builder_ready');
    assert.deepEqual(n.input.equipment,['bands']);
    assert.equal(n.input.allowBodyweight,true);
    const r=planAutomaticCycle({...n.input,catalog:EXERCISES});
    assert.deepEqual(q,before);
    if(r.status!=='cycle_constructed_for_review'){
        // This is a valid withheld candidate, not a successful construction.
        assert.equal(typeof r.reason,'string');
        assert.ok(!r.proposal);
        console.log('BODYWEIGHT_BANDS_GALLERY_WITHHELD',JSON.stringify({actualConstruction:false,reason:r.reason,detail:r.detail,immutableChoices:true}));
        return;
    }
    const weeks=r.proposal.weeks,lookup=new Map(EXERCISES.map(e=>[e.id,e]));
    assert.equal(weeks.length,4);
    for(const w of weeks){
        assert.equal(w.audit.status,'pass');
        assert.equal(w.sessions.length,3);
        assert.deepEqual(w.sessions.map(d=>d.dayId),['d1','d2','d3']);
        const roster=w.sessions.flatMap(d=>d.exercises);
        assert.ok(roster.every(e=>e.sets>=2&&catalogExerciseEligible(lookup.get(e.exerciseId),new Set(['bands']),true,new Set())));
        assert.ok(roster.every(e=>e.prescription.loadingMode===(lookup.get(e.exerciseId).flags.bodyweight?'bodyweight':'external_load')));
        assert.ok(w.audit.days.every(d=>d.seconds<=5400));
        assert.equal(w.audit.workingSets,roster.reduce((n,e)=>n+e.sets,0));
    }
    const exerciseIds=[...new Set(weeks.flatMap(w=>w.sessions.flatMap(d=>d.exercises.map(e=>e.exerciseId))))];
    const usesBodyweight=exerciseIds.some(id=>lookup.get(id).flags.bodyweight);
    const usesBands=exerciseIds.some(id=>!lookup.get(id).flags.bodyweight&&lookup.get(id).equipment.includes('bands'));
    if(!usesBodyweight||!usesBands){
        console.log('BODYWEIGHT_BANDS_GALLERY_WITHHELD',JSON.stringify({actualConstruction:true,reason:'MIXED_BODYWEIGHT_BAND_INTENT_NOT_REALIZED',usesBodyweight,usesBands,immutableChoices:true}));
        return;
    }
    console.log('BODYWEIGHT_BANDS_GALLERY_CANONICAL_CANDIDATE',JSON.stringify({actualConstruction:true,exactEquipment:true,usesBodyweight,usesBands,productiveSets:true,timeCap:true,immutableChoices:true,weeks:4,sessions:12,weeklySets:weeks.map(w=>w.audit.workingSets),exerciseIds,maximumMinutes:Math.max(...weeks.flatMap(w=>w.audit.days.map(d=>d.seconds)))/60}));
});

// Physical no-gym contract for this particular starter. The broad compatibility
// catalog has some bodyweight-tagged movements with apparatus or external
// loading flags. Do not change their global identities or existing recipes.
test('Bodyweight and Bands physical setup requires independently audited floor and band movements',async()=>{
    const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
    const {planAutomaticCycle}=await import('./automatic-intent.mjs');
    const {bodyweightBandsMovementMode,bodyweightBandsStarterAudit}=await import('./bodyweight-bands-starter.mjs');
    const audit=bodyweightBandsStarterAudit(EXERCISES);assert.ok(audit);
    const {excludedExerciseIds}=audit,usable=ex=>!!bodyweightBandsMovementMode(ex);
    const q={...choices,name:'Bodyweight & Bands',operation:'create_program',goal:'manual',
        experience:'novice',volumeApproach:'balanced',split:'full_body',count:3,minutes:90,barbellCap:0,
        automaticPairing:'none',strengthStyle:'top_backoff',equipment:['bands'],musclePriorities:{},allowBodyweight:true,
        allowTricepsOnLower:false,allowSupersets:false,includeWarmups:true,excludedExerciseIds,
        phases:[{phase:'hypertrophy_accumulation',weeks:4}],anchors:[]};
    const before=structuredClone(q),n=normalizeBuilderChoices(q);
    assert.equal(n.status,'builder_ready');
    const r=planAutomaticCycle({...n.input,catalog:EXERCISES});
    assert.deepEqual(q,before);
    if(r.status!=='cycle_constructed_for_review'){
        assert.equal(typeof r.reason,'string');assert.ok(!r.proposal);
        console.log('BODYWEIGHT_BANDS_PHYSICAL_WITHHELD',JSON.stringify({actualConstruction:false,reason:r.reason,detail:r.detail,excludedExerciseIds,immutableChoices:true}));return;
    }
    const weeks=r.proposal.weeks,lookup=new Map(EXERCISES.map(e=>[e.id,e]));
    assert.equal(weeks.length,4);
    const selected=new Set();
    for(const w of weeks){
        assert.equal(w.audit.status,'pass');assert.equal(w.sessions.length,3);
        assert.deepEqual(w.sessions.map(d=>d.dayId),['d1','d2','d3']);
        const roster=w.sessions.flatMap(d=>d.exercises);
        for(const e of roster){
            const ex=lookup.get(e.exerciseId);
            assert.ok(ex&&usable(ex)&&!excludedExerciseIds.includes(ex.id)&&e.sets>=2);
            assert.equal(e.prescription.loadingMode,ex.flags.bodyweight?'bodyweight':'external_load');
            selected.add(ex.id);
        }
        assert.ok(w.audit.days.every(d=>d.seconds<=5400));
        assert.equal(w.audit.workingSets,roster.reduce((n,e)=>n+e.sets,0));
    }
    const usesBodyweight=[...selected].some(id=>bodyweightBandsMovementMode(lookup.get(id))==='bodyweight'),usesBands=[...selected].some(id=>bodyweightBandsMovementMode(lookup.get(id))==='external_load');
    if(!audit.floorBridgeAvailable||!selected.has('bodyweight-floor-glute-bridge')||!usesBodyweight||!usesBands){
        console.log('BODYWEIGHT_BANDS_PHYSICAL_WITHHELD',JSON.stringify({actualConstruction:true,reason:'AUDITED_FLOOR_BRIDGE_OR_MIXED_INTENT_NOT_REALIZED',usesBodyweight,usesBands,excludedExerciseIds,immutableChoices:true}));return;
    }
    assert.ok(audit.setupDisclosure.includes('secure band anchor')&&audit.setupDisclosure.includes('load-bearing doorway')&&audit.setupDisclosure.includes('nominal resistance'));
    console.log('BODYWEIGHT_BANDS_PHYSICAL_CANDIDATE',JSON.stringify({actualConstruction:true,exactPhysicalSetup:true,usesBodyweight,usesBands,productiveSets:true,timeCap:true,immutableChoices:true,floorBridgeAvailable:true,setupDisclosure:audit.setupDisclosure,weeks:4,sessions:12,weeklySets:weeks.map(w=>w.audit.workingSets),exerciseIds:[...selected],excludedExerciseIds,maximumMinutes:Math.max(...weeks.flatMap(w=>w.audit.days.map(d=>d.seconds)))/60}));
});

// Separate feasibility experiment: never activate a gallery mapping from this
// result until an append-compatible, fingerprint-preserving catalog contract
// is implemented and the actual production catalog is audited.
test('Bodyweight and Bands physical setup candidate with isolated floor glute bridge definition',async()=>{
    const {EXERCISES:currentCatalog}=await import('../modules/next-engine/exercise-db.js');
    const {floorGluteBridgeDefinition}=await import('./catalog-revision.mjs');
    assert.deepEqual(currentCatalog.at(-1),floorGluteBridgeDefinition());
    const originalCatalog=currentCatalog.slice(0,-1),currentBefore=structuredClone(currentCatalog);
    // A deliberately separate trial catalog, never written into the live
    // catalog: existing recipes fingerprint the entire catalog.
    const baseline=structuredClone(originalCatalog);
    const oldBridge=originalCatalog.find(e=>e.id==='glute-bridge');
    assert.ok(oldBridge&&oldBridge.flags.bodyweight===false);
    const floorBridge=floorGluteBridgeDefinition();
    assert.ok(!originalCatalog.some(e=>e.id===floorBridge.id));
    const EXERCISES=[...originalCatalog,floorBridge];
    const {planAutomaticCycle}=await import('./automatic-intent.mjs');
    const {bodyweightBandsMovementMode,bodyweightBandsStarterAudit}=await import('./bodyweight-bands-starter.mjs');
    const audit=bodyweightBandsStarterAudit(EXERCISES);assert.ok(audit?.floorBridgeAvailable);
    const {excludedExerciseIds}=audit,usable=ex=>!!bodyweightBandsMovementMode(ex);
    const q={...choices,name:'Bodyweight & Bands',operation:'create_program',goal:'manual',
        experience:'novice',volumeApproach:'balanced',split:'full_body',count:3,minutes:90,barbellCap:0,
        automaticPairing:'none',strengthStyle:'top_backoff',equipment:['bands'],musclePriorities:{},allowBodyweight:true,
        allowTricepsOnLower:false,allowSupersets:false,includeWarmups:true,excludedExerciseIds,
        phases:[{phase:'hypertrophy_accumulation',weeks:4}],anchors:[]};
    const before=structuredClone(q),n=normalizeBuilderChoices(q);
    assert.equal(n.status,'builder_ready');
    const r=planAutomaticCycle({...n.input,catalog:EXERCISES});
    assert.deepEqual(q,before);assert.deepEqual(originalCatalog,baseline);assert.deepEqual(currentCatalog,currentBefore);assert.deepEqual(EXERCISES,currentCatalog);
    if(r.status!=='cycle_constructed_for_review'){
        assert.equal(typeof r.reason,'string');assert.ok(!r.proposal);
        console.log('BODYWEIGHT_BANDS_FLOOR_BRIDGE_TRIAL_WITHHELD',JSON.stringify({actualConstruction:false,reason:r.reason,detail:r.detail,excludedExerciseIds,immutableChoices:true}));return;
    }
    const weeks=r.proposal.weeks,lookup=new Map(EXERCISES.map(e=>[e.id,e]));
    assert.equal(weeks.length,4);
    const selected=new Set();
    for(const w of weeks){
        assert.equal(w.audit.status,'pass');assert.equal(w.sessions.length,3);
        assert.deepEqual(w.sessions.map(d=>d.dayId),['d1','d2','d3']);
        const roster=w.sessions.flatMap(d=>d.exercises);
        for(const e of roster){
            const ex=lookup.get(e.exerciseId);
            assert.ok(ex&&usable(ex)&&!excludedExerciseIds.includes(ex.id)&&e.sets>=2);
            assert.equal(e.prescription.loadingMode,ex.flags.bodyweight?'bodyweight':'external_load');
            selected.add(ex.id);
        }
        assert.ok(w.audit.days.every(d=>d.seconds<=5400));
        assert.equal(w.audit.workingSets,roster.reduce((n,e)=>n+e.sets,0));
    }
    assert.ok(selected.has(floorBridge.id),'new candidate must supply direct glute work');
    const usesBodyweight=[...selected].some(id=>bodyweightBandsMovementMode(lookup.get(id))==='bodyweight'),usesBands=[...selected].some(id=>bodyweightBandsMovementMode(lookup.get(id))==='external_load');
    if(!usesBodyweight||!usesBands){
        console.log('BODYWEIGHT_BANDS_FLOOR_BRIDGE_TRIAL_WITHHELD',JSON.stringify({actualConstruction:true,reason:'MIXED_BODYWEIGHT_BAND_INTENT_NOT_REALIZED',usesBodyweight,usesBands,excludedExerciseIds,immutableChoices:true}));return;
    }
    console.log('BODYWEIGHT_BANDS_FLOOR_BRIDGE_TRIAL_CANDIDATE',JSON.stringify({actualConstruction:true,isolatedCatalog:true,originalCatalogUnchanged:true,exactPhysicalSetup:true,usesBodyweight,usesBands,productiveSets:true,timeCap:true,immutableChoices:true,weeks:4,sessions:12,weeklySets:weeks.map(w=>w.audit.workingSets),exerciseIds:[...selected],excludedExerciseIds,maximumMinutes:Math.max(...weeks.flatMap(w=>w.audit.days.map(d=>d.seconds)))/60}));
});

 
test('Garage Gym physical source candidate preserves exact equipment and upper lower strength intent',async()=>{
    const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
    const {planAutomaticCycle}=await import('./automatic-intent.mjs');
    const {GARAGE_GYM_EQUIPMENT,garageGymStarterAudit,garageGymMovementEligible}=await import('./garage-gym-starter.mjs');
    const catalogBefore=structuredClone(EXERCISES),audit=garageGymStarterAudit(EXERCISES);
    assert.ok(audit);
    const lookup=new Map(EXERCISES.map(e=>[e.id,e]));
    for(const id of ['barbell_bench','back_squat','barbell_ohp','incline_db_press','chest_supported_row','inv-row','nordic','ab-wheel','tbar-row']){
        const ex=lookup.get(id);if(ex)assert.equal(garageGymMovementEligible(ex),false,id);
    }
    assert.equal(garageGymMovementEligible({...lookup.get('pullup'),equipment:['bodyweight']}),false);
    assert.equal(garageGymMovementEligible({...lookup.get('pullup'),flags:{...lookup.get('pullup').flags,bodyweight:false}}),false);
    assert.equal(garageGymStarterAudit(EXERCISES.filter(e=>e.id!=='pullup')),null);
    const q={...choices,name:'Garage Gym',operation:'create_program',goal:'manual',experience:'intermediate',volumeApproach:'balanced',
        split:'upper_lower',count:4,minutes:90,barbellCap:2,automaticPairing:'none',strengthStyle:'top_backoff',
        equipment:[...GARAGE_GYM_EQUIPMENT],musclePriorities:{},allowBodyweight:true,allowTricepsOnLower:false,allowSupersets:false,includeWarmups:true,
        excludedExerciseIds:audit.excludedExerciseIds,phases:[{phase:'mixed_accumulation',weeks:4}],
        anchors:[{dayId:'d1',exerciseId:'barbell_row',sets:3,role:'primary_strength'},{dayId:'d2',exerciseId:'rdl',sets:3,role:'primary_strength'}]};
    const before=structuredClone(q),n=normalizeBuilderChoices(q);
    assert.equal(n.status,'builder_ready');
    assert.deepEqual(n.input.equipment,GARAGE_GYM_EQUIPMENT);
    const input={...n.input,catalog:EXERCISES};
    const r=planAutomaticCycle(input);
    assert.deepEqual(q,before);assert.deepEqual(EXERCISES,catalogBefore);
    const physical={actualCatalog:true,strictEquipment:true,hiddenApparatusExcluded:true,missingPullupRefused:true,tamperedPullupRefused:true,immutable:true,eligible:audit.eligibleIds.length};
    console.log('GARAGE_GYM_PHYSICAL_AUDIT',JSON.stringify(physical));
    if(r.status!=='cycle_constructed_for_review'){
        console.log('GARAGE_GYM_CANONICAL_WITHHELD',JSON.stringify({actualConstruction:false,reason:r.reason,detail:r.detail?.reason??null,unmet:r.detail?.result?.evidence?.unmet??null}));
        return;
    }
    const weeks=r.proposal.weeks,slots=weeks.flatMap(w=>w.sessions.flatMap(d=>d.exercises));
    assert.equal(weeks.length,4);
    for(const w of weeks){
        assert.equal(w.audit.status,'pass');assert.deepEqual(w.sessions.map(d=>d.dayId),['d1','d2','d3','d4']);
        assert.ok(w.audit.days.every(d=>d.seconds<=5400));
        assert.ok(w.sessions.every(d=>d.exercises.length&&d.exercises.every(e=>garageGymMovementEligible(lookup.get(e.exerciseId))&&e.sets>=2)));
        assert.deepEqual(w.sessions.flatMap(d=>d.exercises.filter(e=>e.prescription.role.endsWith('_strength')).map(e=>[d.dayId,e.exerciseId,e.sets,e.prescription.role])),
            [['d1','barbell_row',3,'primary_strength'],['d2','rdl',3,'primary_strength']]);
        assert.ok(w.sessions.slice(2).every(d=>d.exercises.every(e=>e.prescription.role.startsWith('hypertrophy_'))));
    }
    const pullupWeeks=weeks.map(w=>w.sessions.flatMap(d=>d.exercises).filter(e=>e.exerciseId==='pullup').reduce((n,e)=>n+e.sets,0));
    const usesDumbbells=slots.some(e=>lookup.get(e.exerciseId).equipment.includes('dumbbell'));
    const usesBench=slots.some(e=>lookup.get(e.exerciseId).equipment.includes('bench'));
    if(!pullupWeeks.every(n=>n>=2)||!usesDumbbells||!usesBench){
        console.log('GARAGE_GYM_CANONICAL_WITHHELD',JSON.stringify({actualConstruction:true,reason:'HOME_EQUIPMENT_INTENT_NOT_REALIZED',pullupWeeks,usesDumbbells,usesBench}));return;
    }
    console.log('GARAGE_GYM_CANONICAL_CANDIDATE',JSON.stringify({actualConstruction:true,exactPhysicalEquipment:true,exactAnchors:true,lateHypertrophy:true,productiveSets:true,timeCap:true,immutable:true,weeks:4,sessions:16,pullupWeeks,weeklySets:weeks.map(w=>w.audit.workingSets),maximumMinutes:Math.max(...weeks.flatMap(w=>w.audit.days.map(d=>d.seconds)))/60}));
});

test('seven-stage drafts migrate each legacy stage without dropping incomplete authored values',()=>{
    const storage=inMemoryStorage(),scope='seven-stage',store=openBuilderDraftStore({scope,storage});
    for(const [oldStep,newStep] of [[0,0],[1,1],[2,3],[3,4],[4,6]]){
        const old={choices,lift,step:oldStep};
        storage.setItem(PLAN_BUILDER_DRAFT_KEY,JSON.stringify({version:1,scope,draft:old}));
        const migrated=store.read();assert.deepEqual(migrated,{...old,step:newStep});
        assert.equal(store.write(migrated),true);
        assert.equal(JSON.parse(storage.getItem(PLAN_BUILDER_DRAFT_KEY)).version,2);
        assert.deepEqual(store.read(),migrated);
    }
    for(let step=0;step<7;step++){const d={choices,lift,step};assert.equal(store.write(d),true);assert.deepEqual(store.read(),d);}
    console.log('M3E_SEVEN_STEP_DRAFT_MIGRATION',JSON.stringify({oldStages:5,newStages:7,exactChoices:true,incompleteLift:true,roundTrip:true}));
});


test('two-day Full Body retains original frequency and compiles exact full-body training intent',async()=>{
    const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
    const {compileAutomaticIntent,planAutomaticCycle}=await import('./automatic-intent.mjs');
    const {splitSupportsTrainingDays}=await import('../modules/next-engine/topology.js');
    const q={...choices,name:'Two-day Full Body',operation:'create_program',split:'full_body',count:2,
        minutes:120,experience:'novice',volumeApproach:'balanced',automaticPairing:'none',
        equipment:['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','bands'],
        musclePriorities:{},anchors:[],excludedExerciseIds:[],
        phases:[{phase:'hypertrophy_accumulation',weeks:4}],
        scheduleMode:'strict',scheduleAnchor:'2026-12-14',scheduleOffsets:{d1:0,d2:3}};
    assert.equal(splitSupportsTrainingDays('full_body',2),true);
    const store=openBuilderDraftStore({scope:'two-day-full-body',storage:inMemoryStorage()});
    const draft={choices:q,lift:null,step:1};
    assert.equal(store.write(draft),true);
    assert.deepEqual(store.read(),draft);
    const normalized=normalizeBuilderChoices(store.read().choices);
    assert.equal(normalized.status,'builder_ready');
    assert.deepEqual(normalized.input.days.map(d=>[d.id,d.intent]),[['d1','full'],['d2','full']]);
    assert.deepEqual(normalized.calendar,{mode:'strict',anchorDate:'2026-12-14',
        patterns:[{dayId:'d1',offset:0},{dayId:'d2',offset:3}],minimumGapDays:1});
    const compiled=compileAutomaticIntent({...normalized.input,catalog:EXERCISES});
    assert.equal(compiled.status,'automatic_intent_compiled',JSON.stringify(compiled));
    assert.equal(compileAutomaticIntent({...normalized.input,catalog:EXERCISES,split:'ppl'}).reason,'INVALID_OR_UNSUPPORTED_SPLIT');
    const actual=planAutomaticCycle({...normalized.input,catalog:EXERCISES});
    assert.equal(actual.status,'cycle_constructed_for_review',JSON.stringify(actual.detail??actual.reason??actual.status).slice(0,5000));
    assert.equal(actual.proposal.weeks.length,4);
    for(const week of actual.proposal.weeks){
        assert.equal(week.audit.status,'pass');
        assert.deepEqual(week.sessions.map(s=>s.dayId),['d1','d2']);
        assert.ok(week.sessions.every(s=>s.exercises.length>0));
        assert.ok(week.audit.days.every(d=>d.seconds<=7200));
        assert.equal(week.audit.workingSets,week.sessions.flatMap(s=>s.exercises).reduce((n,e)=>n+e.sets,0));
    }
    console.log('M3E_TWO_DAY_FULL_BODY_CONSTRUCTION',JSON.stringify({actual:true,weeks:4,sessions:8,allAuditsPass:true,timeCap:true,weeklySets:actual.proposal.weeks.map(w=>w.audit.workingSets)}));
});


test('restored original structural families share exact builder and automatic topology authority',async()=>{
    const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
    const {compileAutomaticIntent}=await import('./automatic-intent.mjs');
    const {builderDays,BUILDER_SPLITS}=await import('./browser-builder-choices.mjs');
    const {splitSupportsTrainingDays}=await import('../modules/next-engine/topology.js');
    const expected={
        hybrid:{5:['upper','lower','push','pull','legs']},
        bro:{5:['chest','back_day','shoulders','legs','arms'],6:['chest','back_day','shoulders','legs','arms','legs']},
        glute_focus:{3:['glute','upper','glute'],4:['glute','upper','glute','upper'],5:['glute','upper','glute','upper','core_day']},
        torso_limbs:{4:['torso','limbs','torso','limbs'],5:['torso','limbs','torso','limbs','torso']},
        ppla:{4:['push','pull','legs','shoulders_arms'],5:['push','pull','legs','upper','shoulders_arms']},
        ula:{5:['upper','lower','upper','lower','arms']}
    };
    for(const [split,frequencies] of Object.entries(expected)){
        assert.deepEqual(BUILDER_SPLITS[split],Object.keys(frequencies).map(Number));
        for(const [n,intents] of Object.entries(frequencies)){
            const count=Number(n),q={...choices,name:split,operation:'create_program',split,count,
                minutes:120,experience:'novice',volumeApproach:'balanced',automaticPairing:'none',
                equipment:['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','bands'],
                musclePriorities:{},anchors:[],excludedExerciseIds:[],phases:[{phase:'hypertrophy_accumulation',weeks:4}]};
            assert.equal(splitSupportsTrainingDays(split,count),true);
            assert.deepEqual(builderDays(split,count).map(d=>d.intent),intents);
            const store=openBuilderDraftStore({scope:split+'-'+n,storage:inMemoryStorage()});
            const draft={choices:q,lift:null,step:1};
            assert.equal(store.write(draft),true);assert.deepEqual(store.read(),draft);
            const normalized=normalizeBuilderChoices(store.read().choices);
            assert.equal(normalized.status,'builder_ready');
            const raw={...normalized.input,catalog:EXERCISES};
            const result=compileAutomaticIntent(raw);
            assert.equal(result.status,'automatic_intent_compiled',split+' '+n+' '+JSON.stringify(result).slice(0,1500));
            const visits=result.contract.phases[0].visits;
            assert.ok(raw.days.every(d=>visits.some(v=>v.dayId===d.id)),split+' '+n+' has an empty day');
            const invalid={...raw,days:raw.days.map((d,i)=>i===0?{...d,intent:'full'}:d)};
            assert.equal(compileAutomaticIntent(invalid).reason,'INVALID_OR_UNSUPPORTED_SPLIT');
        }
        for(const n of [2,3,4,5,6].filter(n=>!Object.hasOwn(frequencies,n)))assert.deepEqual(builderDays(split,n),[]);
    }
    assert.equal(Object.keys(BUILDER_SPLITS).filter(k=>k!=='custom').length,25);
    assert.deepEqual(BUILDER_SPLITS.rippler,[4]);assert.deepEqual(BUILDER_SPLITS.jt,[4]);
    console.log('M3E_ORIGINAL_STRUCTURAL_SPLIT_INTENT',JSON.stringify({families:6,frequencyCases:11,exactTopology:true,draftRoundtrip:true,realIntent:true,wrongTopologyRefused:true}));
});


test('custom authored weekly topology retains stable day identities and compiles actual construction intent',async()=>{
    const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
    const {compileAutomaticIntent,planAutomaticCycle}=await import('./automatic-intent.mjs');
    const {builderDays,BUILDER_SPLITS,editBuilderTopology}=await import('./browser-builder-choices.mjs');
    const {splitSupportsTrainingDays}=await import('../modules/next-engine/topology.js');
    assert.deepEqual(BUILDER_SPLITS.custom,[3,4,5,6]);
    assert.deepEqual(builderDays('custom',3),[]);
    for(const count of BUILDER_SPLITS.custom){
        const q=editBuilderTopology({...choices,anchors:[]},'custom',count);
        assert.equal(splitSupportsTrainingDays('custom',count),true);
        assert.equal(q.customDayIntents.length,count);
        assert.equal(builderDays('custom',count,q.customDayIntents).length,count);
    }
    const q={...choices,name:'Authored weekly split',operation:'create_program',split:'custom',count:3,
        customDayIntents:['lower','upper','full'],minutes:120,experience:'novice',volumeApproach:'balanced',
        automaticPairing:'none',equipment:['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','bands'],
        musclePriorities:{},anchors:[],excludedExerciseIds:[],phases:[{phase:'hypertrophy_accumulation',weeks:4}],
        scheduleMode:'strict',scheduleAnchor:'2026-12-14',scheduleOffsets:{d1:0,d2:2,d3:4}};
    const store=openBuilderDraftStore({scope:'custom-authored',storage:inMemoryStorage()});
    const draft={choices:q,lift:null,step:1};assert.equal(store.write(draft),true);assert.deepEqual(store.read(),draft);
    const normalized=normalizeBuilderChoices(store.read().choices);
    assert.equal(normalized.status,'builder_ready');
    assert.deepEqual(normalized.input.days.map(d=>[d.id,d.intent]),[['d1','lower'],['d2','upper'],['d3','full']]);
    assert.deepEqual(normalized.preferences.customDayIntents,q.customDayIntents);
    assert.deepEqual(normalized.calendar.patterns,[{dayId:'d1',offset:0},{dayId:'d2',offset:2},{dayId:'d3',offset:4}]);
    assert.equal(normalizeBuilderChoices({...q,customDayIntents:['full','unknown','upper']}).reason,'INVALID_SPLIT_FREQUENCY');
    const raw={...normalized.input,catalog:EXERCISES};
    assert.equal(compileAutomaticIntent(raw).status,'automatic_intent_compiled');
    assert.equal(compileAutomaticIntent({...raw,days:raw.days.map((d,i)=>i===1?{...d,intent:'unknown'}:d)}).reason,'INVALID_OR_UNSUPPORTED_SPLIT');
    const actual=planAutomaticCycle(raw);
    assert.equal(actual.status,'cycle_constructed_for_review',JSON.stringify(actual.detail??actual.reason??actual.status).slice(0,5000));
    assert.equal(actual.proposal.weeks.length,4);
    assert.ok(actual.proposal.weeks.every(w=>w.audit.status==='pass'&&JSON.stringify(w.sessions.map(s=>s.dayId))===JSON.stringify(['d1','d2','d3'])&&w.audit.days.every(d=>d.seconds<=7200)));
    console.log('M3E_CUSTOM_AUTHORED_TOPOLOGY',JSON.stringify({frequencies:[3,4,5,6],actual:true,stableDays:true,strictDraft:true,invalidRefused:true,weeks:4,audited:true}));
});


test('PHAT general builder requires distinct power and hypertrophy days with audited full cycle',async()=>{
    const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
    const {planAutomaticCycle}=await import('./automatic-intent.mjs');
    const q={...choices,name:'PHAT — power & hypertrophy',operation:'create_program',goal:'manual',experience:'intermediate',volumeApproach:'balanced',
        split:'phat',count:5,minutes:120,barbellCap:2,automaticPairing:'none',strengthStyle:'top_backoff',
        equipment:['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','bands'],
        musclePriorities:{},allowBodyweight:false,allowTricepsOnLower:false,allowSupersets:false,includeWarmups:true,
        excludedExerciseIds:[],phases:[{phase:'mixed_accumulation',weeks:4}],
        anchors:[{dayId:'d1',exerciseId:'barbell_bench',sets:3,role:'primary_strength'},
            {dayId:'d1',exerciseId:'barbell_row',sets:3,role:'secondary_strength'},
            {dayId:'d2',exerciseId:'back_squat',sets:3,role:'primary_strength'},
            {dayId:'d2',exerciseId:'rdl',sets:3,role:'secondary_strength'}]};
    const before=structuredClone(q),n=normalizeBuilderChoices(q);
    assert.equal(n.status,'builder_ready');
    assert.deepEqual(n.input.days.map(d=>[d.id,d.intent]),[['d1','upper'],['d2','lower'],['d3','back_day'],['d4','legs'],['d5','chest']]);
    assert.deepEqual(n.input.phases[0].anchors,q.anchors);
    const result=planAutomaticCycle({...n.input,catalog:EXERCISES});
    assert.equal(result.status,'cycle_constructed_for_review',JSON.stringify(result).slice(0,12000));
    const weeks=result.proposal.weeks;
    assert.equal(weeks.length,4);
    for(const w of weeks){
        assert.equal(w.phase,'mixed_accumulation');
        assert.equal(w.audit.status,'pass');
        assert.equal(w.sessions.length,5);
        assert.deepEqual(w.sessions.map(d=>d.dayId),['d1','d2','d3','d4','d5']);
        assert.deepEqual(w.sessions.flatMap(d=>d.exercises.filter(e=>e.prescription.role.endsWith('_strength')).map(e=>({dayId:d.dayId,exerciseId:e.exerciseId,sets:e.sets,role:e.prescription.role}))).sort((a,b)=>(a.dayId+a.exerciseId).localeCompare(b.dayId+b.exerciseId)),
            [...q.anchors].sort((a,b)=>(a.dayId+a.exerciseId).localeCompare(b.dayId+b.exerciseId)));
        assert.ok(w.sessions.slice(2).every(d=>d.exercises.length&&d.exercises.every(e=>['hypertrophy_compound','hypertrophy_isolation'].includes(e.prescription.role))));
        assert.ok(w.sessions.every(d=>d.exercises.every(e=>e.sets>=2&&EXERCISES.some(x=>x.id===e.exerciseId&&!x.flags.bodyweight))));
        assert.ok(w.audit.days.every(d=>d.seconds<=7200));
        assert.equal(w.audit.workingSets,w.sessions.flatMap(d=>d.exercises).reduce((n,e)=>n+e.sets,0));
    }
    assert.deepEqual(q,before);
    // Use the split selector and review/accept commands used by the general builder.
    const selected=editBuilderTopology({...q,split:'upper_lower',anchors:[],phases:[{phase:'hypertrophy_accumulation',weeks:4}]},'phat',5);
    assert.deepEqual(selected.anchors,q.anchors);
    const general=normalizeBuilderChoices(selected);
    assert.equal(general.status,'builder_ready');assert.equal(general.preferences.split,'phat');
    assert.deepEqual({...general.input,split:n.input.split},n.input);
    assert.equal(normalizeBuilderChoices({...selected,anchors:[]}).reason,'PHAT_POWER_DAYS_REQUIRED');
    assert.equal(normalizeBuilderChoices({...selected,anchors:[...selected.anchors,{dayId:'d3',exerciseId:'barbell_row',sets:3,role:'primary_strength'}]}).reason,'PHAT_POWER_DAYS_REQUIRED');
    assert.equal(normalizeBuilderChoices({...selected,phases:[{phase:'hypertrophy_accumulation',weeks:4}]}).reason,'PHAT_POWER_DAYS_REQUIRED');
    const changed=structuredClone(selected);changed.anchors[1].sets=2;
    assert.equal(normalizeBuilderChoices(changed).input.phases[0].anchors[1].sets,2);
    assert.deepEqual(editBuilderTopology(changed,'phat',5),changed);
    assert.equal(normalizeBuilderChoices({...selected,excludedExerciseIds:['barbell_bench']}).reason,'REQUIRED_LIFT_EXCLUDED');
    const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
    const {createBrowserTrainingController}=await import('./browser-training-controller.mjs');
    const {fingerprint}=await import('./plan-operations.mjs');
    const {calendarToday}=await import('./training-calendar.mjs');
    const {startScheduledWorkout,applyScheduledWorkoutEvent}=await import('./scheduled-workout.mjs');
    const {restoreWorkout,workoutReceipts}=await import('./session-runtime.mjs');
    let w={revision:0,plans:[],history:[]},serial=0;
    const store={async read(){return structuredClone(w);},async compareAndSwap(expected,next){
        if(expected.revision!==w.revision||expected.fingerprint!==await fingerprint(w))return false;
        w=structuredClone(next);return true;
    }};
    const screen=createTrainingScreenSession(createBrowserTrainingController(store),{today:()=> '2026-12-01',
        clock:()=>({timebaseId:'fixture',elapsedMs:0,wallMs:Date.UTC(2026,11,1)}),newId:()=> 'general-phat-'+(++serial)});
    const review=await screen.reviewCreatePlan({...general,workspaceRevision:0});
    assert.equal(review.status,'operation_review',review.reason);
    assert.deepEqual(review.proposal.plan.weeks.map(w=>w.sessions),weeks.map(w=>w.sessions));
    const commit=await screen.acceptPlanSettings({accepted:true,fingerprint:review.approvalFingerprint});
    assert.equal(commit.status,'transaction_committed',JSON.stringify({status:commit.status,reason:commit.reason}));
    const planned=structuredClone(w.plans[0].weeks.map(w=>w.sessions));
    let sets=0,receipts=0;
    for(let i=0;i<20;i++){
        const plan=w.plans[0],today=new Date(Date.UTC(2026,11,1+i)).toISOString().slice(0,10);
        const next=calendarToday(plan,today).next,day=planned[Math.floor(i/5)][i%5];
        assert.equal(next.dayId,day.dayId);
        const start=startScheduledWorkout(w,{expectedWorkspaceRevision:w.revision,expectedPlanRevision:plan.revision,
            planId:plan.id,workoutId:'phat-'+i,sessionId:next.id,today,issuedAt:Date.parse(today+'T15:00Z'),
            equipment:day.exercises.map(e=>({slotId:e.slotId,gymId:'synthetic',equipmentInstanceId:e.exerciseId,
                attachmentId:'none',inventory:{kind:'grid',unit:'lb',minimum:5,maximum:200,increment:2.5},calibrationLoad:40}))});
        assert.equal(start.status,'training_ready',JSON.stringify({reason:start.reason,detail:start.detail}));w=start.workspace;
        const act=(type,extra={})=>{const active=w.activeWorkout;
            const done=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today,event:{
                id:active.workoutId+':'+(active.revision+1),type,workoutId:active.workoutId,expectedRevision:active.revision,
                at:active.lastEventAt+1000,...extra}});
            assert.equal(done.status,'training_ready',done.reason);w=done.workspace;};
        for(const row of w.activeWorkout.rows){act('complete',{rowId:row.id,actual:{load:row.target.load,reps:row.target.reps,
            rir:row.target.rir,unit:row.target.unit}});if(row.kind==='working')sets++;}
        act('finish');
        const finished=w.finishedWorkouts.at(-1),cold=restoreWorkout(JSON.parse(JSON.stringify(finished)));
        assert.deepEqual(cold.state,finished);
        const derived=workoutReceipts(cold.state);assert.equal(derived.status,'receipts_ready');
        assert.deepEqual(w.coachingReceipts.filter(r=>r.workoutId===finished.workoutId),derived.receipts);receipts+=derived.receipts.length;
    }
    assert.equal(sets,weeks.reduce((sum,w)=>sum+w.audit.workingSets,0));assert.equal(w.finishedWorkouts.length,20);
    assert.deepEqual(w.plans[0].weeks.map(w=>w.sessions),planned);
    console.log('PHAT_GENERAL_BUILDER_EXECUTION',JSON.stringify({fourWeekPowerHypertrophy:true,workouts:20,sets,receipts,coldReplay:true}));
    console.log('PHAT_CANONICAL_CANDIDATE',JSON.stringify({actualConstruction:true,exactAnchors:true,lateHypertrophy:true,productiveSets:true,timeCap:true,immutableChoices:true,weeks:4,sessions:20,weeklySets:weeks.map(w=>w.audit.workingSets),maximumMinutes:Math.max(...weeks.flatMap(w=>w.audit.days.map(d=>d.seconds)))/60}));
});


test('named 5/3/1 builder requires four canonical main-lift waves and real scheduled execution',async()=>{
    const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
    const {planAutomaticCycle,compileAutomaticIntent}=await import('./automatic-intent.mjs');
    const {compilePercentagePrescription,reviewProtocolLoads}=await import('./percentage-prescription.mjs');
    const {reviewPlanOperation,applyPlanOperation}=await import('./plan-operations.mjs');
    const {reviewGymRegistryUpdate,applyGymRegistryUpdate}=await import('./gym-registry.mjs');
    const {calendarToday}=await import('./training-calendar.mjs');
    const {startScheduledWorkout,applyScheduledWorkoutEvent}=await import('./scheduled-workout.mjs');
    const {restoreWorkout,workoutReceipts}=await import('./session-runtime.mjs');
    const q=editBuilderTopology({...choices,name:'Named main-lift waves',operation:'create_program',goal:'manual',experience:'intermediate',volumeApproach:'balanced',
        minutes:120,automaticPairing:'none',strengthStyle:'straight_curve',includeWarmups:false,allowTricepsOnLower:false,
        equipment:['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','bands'],
        musclePriorities:{},excludedExerciseIds:[],anchors:[],phases:[{phase:'hypertrophy_accumulation',weeks:4}]},'five_three_one',4);
    const before=structuredClone(q),n=normalizeBuilderChoices(q);assert.equal(n.status,'builder_ready',n.reason);
    assert.deepEqual(n.input.days.map(d=>d.intent),['press_focus','deadlift_focus','bench_focus','squat_focus']);
    assert.deepEqual(q.anchors.map(a=>a.exerciseId),['barbell_ohp','conventional_deadlift','barbell_bench','back_squat']);
    const draft={choices:q,lift:null,step:4},store=openBuilderDraftStore({scope:'named-531',storage:inMemoryStorage()});
    assert.equal(store.write(draft),true);assert.deepEqual(store.read(),draft);
    assert.equal(normalizeBuilderChoices({...q,anchors:q.anchors.slice(1)}).reason,'MAIN_LIFT_WAVE_REQUIRED');
    assert.equal(normalizeBuilderChoices({...q,anchors:q.anchors.map((a,i)=>i===0?{...a,percentage:undefined}:a)}).reason,'MAIN_LIFT_WAVE_REQUIRED');
    assert.equal(normalizeBuilderChoices({...q,excludedExerciseIds:['conventional_deadlift']}).reason,'REQUIRED_LIFT_EXCLUDED');
    assert.equal(normalizeBuilderChoices({...q,operation:'create_continuous'}).reason,'BUILDER_PERCENTAGE_FINITE_PLAN_REQUIRED');
    const input={...n.input,catalog:EXERCISES};
    assert.equal(compileAutomaticIntent({...input,phases:input.phases.map(p=>({...p,anchors:p.anchors.slice(1)}))}).reason,'MAIN_LIFT_WAVE_REQUIRED');
    const result=planAutomaticCycle(input);assert.equal(result.status,'cycle_constructed_for_review',JSON.stringify({reason:result.reason,detail:result.detail}).slice(0,9000));
    const weeks=result.proposal.weeks;assert.equal(weeks.length,4);
    for(const [i,week] of weeks.entries()){
        assert.equal(week.audit.status,'pass');assert.equal(week.sessions.length,4);assert.ok(week.audit.days.every(d=>d.seconds<=7200));
        for(const [j,day] of week.sessions.entries()){
            const strength=day.exercises.filter(e=>e.prescription.role.endsWith('_strength'));assert.equal(strength.length,1);
            const a=q.anchors[j],lift=strength[0];assert.equal(lift.exerciseId,a.exerciseId);assert.equal(lift.sets,3);
            assert.deepEqual(lift.prescription.percentageProtocol,compilePercentagePrescription({scheme:'531',tier:'t1',blockId:'block0',week:i+1,weeks:4,phase:'strength_accumulation'}));
        }
    }
    let w={revision:0,plans:[],history:[]};const planId='named-531';
    const apply=async r=>{assert.equal(r.status,'operation_review',JSON.stringify(r).slice(0,5000));
        const out=await applyPlanOperation(w,r,{accepted:true,fingerprint:r.approvalFingerprint});assert.equal(out.status,'operation_applied_for_persistence',JSON.stringify(out).slice(0,5000));w=out.workspace;};
    await apply(await reviewPlanOperation(w,{operation:'create_program',expectedWorkspaceRevision:0,targetPolicyVersion:'rewrite-v1',newPlanId:planId,
        preferences:n.preferences,construction:{kind:'automatic',preferences:n.preferences,input},calendar:n.calendar,recordConstructionRecipe:true}));
    const inventory={kind:'grid',unit:'lb',minimum:5,maximum:500,increment:.5},gymId='wave-gym';
    const exercises=[...new Set(weeks.flatMap(week=>week.sessions.flatMap(day=>day.exercises.map(e=>e.exerciseId))))];
    const gym={id:gymId,label:'Verified test gym',active:true,equipment:q.equipment,stocks:[{id:'stock',label:'Verified stock',inventory}],
        movements:exercises.map(exerciseId=>({exerciseId,defaultId:exerciseId,variants:[{id:exerciseId,label:exerciseId,active:true,stockId:'stock',attachments:['none'],defaultAttachmentId:'none'}]}))};
    const grq={operationId:'named-wave-gym',expectedWorkspaceRevision:w.revision,expectedRegistryRevision:0,defaultGymId:gymId,gyms:[gym]};
    const gr=await reviewGymRegistryUpdate(w,grq),ga=await applyGymRegistryUpdate(w,{request:grq,review:gr,approval:{accepted:true,fingerprint:gr.approvalFingerprint}});
    assert.equal(ga.status,'gym_registry_update_ready',JSON.stringify(ga));w=ga.workspace;
    const identity=a=>({exerciseId:a.exerciseId,slotId:a.dayId+':'+a.exerciseId,gymId,equipmentInstanceId:a.exerciseId,attachmentId:'none'});
    const wall=Date.UTC(2026,11,1,12);
    for(const a of q.anchors)await apply(await reviewPlanOperation(w,{operation:'configure_training_max',sourcePlanId:planId,expectedWorkspaceRevision:w.revision,
        expectedPlanRevision:w.plans[0].revision,targetPolicyVersion:'rewrite-v1',trainingMax:{action:'initialize',identity:identity(a),blockId:'block0',revision:'basis-'+a.dayId,asOf:wall,load:100,unit:'lb'}}));
    const planned=structuredClone(w.plans[0].weeks.map(w=>w.sessions));let sets=0,receipts=0,percentageSets=0;
    for(let i=0;i<16;i++){
        const today=new Date(Date.UTC(2026,11,1+i)).toISOString().slice(0,10),plan=w.plans[0],day=planned[Math.floor(i/4)][i%4];
        const anchor=q.anchors[i%4],basis=plan.trainingMaxBases.find(b=>b.identity.slotId===identity(anchor).slotId),issuedAt=Date.parse(today+'T15:00Z');
        const targets=reviewProtocolLoads({protocol:day.exercises.find(e=>e.exerciseId===anchor.exerciseId).prescription.percentageProtocol,basis,identity:identity(anchor),inventory,planId,asOf:issuedAt});
        const issue=startScheduledWorkout(w,{expectedWorkspaceRevision:w.revision,expectedPlanRevision:plan.revision,planId,sessionId:calendarToday(plan,today).next.id,
            workoutId:'named-wave-'+i,today,issuedAt,equipment:day.exercises.map(e=>({slotId:e.slotId,gymId,equipmentInstanceId:e.exerciseId,attachmentId:'none',inventory,...(e.prescription.percentageProtocol?{}:{calibrationLoad:40})}))});
        assert.equal(issue.status,'training_ready',JSON.stringify({reason:issue.reason,detail:issue.detail}).slice(0,6000));w=issue.workspace;
        const main=w.activeWorkout.rows.filter(r=>r.kind==='working'&&r.identity.slotId===identity(anchor).slotId);
        assert.equal(main.length,3);assert.deepEqual(main.map(r=>r.target.load),targets.targets.map(t=>t.load));percentageSets+=main.length;
        const act=(type,extra={})=>{const active=w.activeWorkout,out=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today,event:{id:active.workoutId+':'+(active.revision+1),type,workoutId:active.workoutId,expectedRevision:active.revision,at:active.lastEventAt+1000,...extra}});assert.equal(out.status,'training_ready',out.reason);w=out.workspace;};
        for(const row of w.activeWorkout.rows){act('complete',{rowId:row.id,actual:{load:row.target.load,reps:row.target.reps+(row.target.amrap?2:0),rir:row.target.rir,unit:row.target.unit}});if(row.kind==='working')sets++;}
        act('finish');const finished=w.finishedWorkouts.at(-1),cold=restoreWorkout(JSON.parse(JSON.stringify(finished)));assert.deepEqual(cold.state,finished);
        const derived=workoutReceipts(cold.state);assert.equal(derived.status,'receipts_ready');assert.deepEqual(w.coachingReceipts.filter(r=>r.workoutId===finished.workoutId),derived.receipts);receipts+=derived.receipts.length;
    }
    assert.deepEqual(weeks.slice(0,3).map(w=>w.audit.workingSets),[70,78,78]);
    assert.ok(weeks[3].audit.workingSets<=Math.floor(weeks[2].audit.workingSets*.75));
    assert.ok(weeks[3].sessions.every(d=>d.exercises.filter(e=>e.prescription.role.startsWith('hypertrophy_')).every(e=>e.sets>=2&&e.prescription.rir>=4&&!e.prescription.advancedTechnique)));
    console.log('M3E_NAMED_531_WHOLE_SESSION_DELOAD',JSON.stringify({productiveWeeks:weeks.slice(0,3).map(w=>w.audit.workingSets),deloadSets:weeks[3].audit.workingSets,mainLiftSets:12,accessoryRirFloor:4,audited:true}));
    assert.equal(percentageSets,48);assert.equal(sets,weeks.reduce((sum,w)=>sum+w.audit.workingSets,0));assert.equal(w.finishedWorkouts.length,16);
    assert.deepEqual(w.plans[0].weeks.map(w=>w.sessions),planned);assert.deepEqual(q,before);
    console.log('M3E_NAMED_531_EXECUTION',JSON.stringify({workouts:16,sets,percentageSets,receipts,weeklySets:weeks.map(w=>w.audit.workingSets),fourLiftBasis:true,exactWaves:true,deload:true,coldReplay:true,immutable:true}));
    // Use the actual completed four-lift block, not a manufactured predecessor.
    const {createBrowserTrainingController}=await import('./browser-training-controller.mjs');
    const controller=createBrowserTrainingController({read:async()=>structuredClone(w),compareAndSwap:async()=>{throw Error('read-only review');}});
    const completed=structuredClone(w),options=await controller.readNativeWaveOptions({workspaceRevision:w.revision,planId});
    assert.equal(options.status,'native_wave_options_ready',JSON.stringify(options).slice(0,6000));
    assert.deepEqual(options.sourceWeeks,[1,2,3,4]);assert.equal(options.lifts.length,4);
    const asOf=Date.UTC(2026,11,17,15),args={workspaceRevision:w.revision,planId,blockId:'block1',basisRevision:'earned-wave-2',asOf,
        choices:options.lifts.map(l=>({slotId:l.slotId,increment:5}))};
    const nextReview=await controller.reviewNativeWaveAppend(args);
    assert.equal(nextReview.status,'operation_review',JSON.stringify({reason:nextReview.reason,detail:nextReview.detail}).slice(0,9000));
    assert.deepEqual(w,completed);assert.equal(nextReview.nativeWaveForecast.forecasts.length,4);
    assert.deepEqual(nextReview.proposal.plan.weeks.slice(0,4),completed.plans[0].weeks);
    assert.deepEqual(nextReview.proposal.plan.weeks.slice(4).map(w=>w.audit.workingSets),[70,78,78,48]);
    assert.ok(nextReview.proposal.plan.weeks[7].sessions.every(d=>d.exercises.filter(e=>e.prescription.role.startsWith('hypertrophy_')).every(e=>e.prescription.rir>=4)));
    assert.notEqual((await controller.reviewNativeWaveAppend({...args,choices:args.choices.slice(1)})).status,'operation_review');
    const {nativeWaveForecast,...canonical}=nextReview;await apply(canonical);
    assert.deepEqual(w.finishedWorkouts,completed.finishedWorkouts);assert.deepEqual(w.coachingReceipts,completed.coachingReceipts);
    const day=w.plans[0].weeks[4].sessions[0],today='2026-12-17';
    const next=startScheduledWorkout(w,{expectedWorkspaceRevision:w.revision,expectedPlanRevision:w.plans[0].revision,planId,sessionId:calendarToday(w.plans[0],today).next.id,
        workoutId:'named-wave-16',today,issuedAt:asOf,equipment:day.exercises.map(e=>({slotId:e.slotId,gymId,equipmentInstanceId:e.exerciseId,attachmentId:'none',inventory,...(e.prescription.percentageProtocol?{}:{calibrationLoad:40})}))});
    assert.equal(next.status,'training_ready',JSON.stringify({reason:next.reason,detail:next.detail}));
    const forecast=nativeWaveForecast.forecasts.find(f=>f.identity.slotId===identity(q.anchors[0]).slotId);
    assert.deepEqual(next.workspace.activeWorkout.rows.filter(r=>r.kind==='working'&&r.identity.slotId===forecast.identity.slotId).map(r=>r.target.load),forecast.weeks[0].targets.map(t=>t.load));
    console.log('M3E_NAMED_531_RENEWAL',JSON.stringify({sourceWorkouts:16,lifts:4,appendedWeeks:[5,6,7,8],weeklySets:[70,78,78,48],exactFirstIssue:true,historyImmutable:true,reviewReadOnly:true}));

});

test('named Texas method executes two linked strength weeks with atomic basis advancement',async()=>{
    const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
    const {planAutomaticCycle,compileAutomaticIntent}=await import('./automatic-intent.mjs');
    const {reviewPlanOperation,applyPlanOperation}=await import('./plan-operations.mjs');
    const {reviewGymRegistryUpdate,applyGymRegistryUpdate}=await import('./gym-registry.mjs');
    const {calendarToday}=await import('./training-calendar.mjs');
    const {startScheduledWorkout,applyScheduledWorkoutEvent}=await import('./scheduled-workout.mjs');
    const {restoreWorkout,workoutReceipts}=await import('./session-runtime.mjs');
    const q0=editBuilderTopology({...choices,name:'Named Texas',operation:'create_cycle',goal:'manual',experience:'intermediate',volumeApproach:'balanced',
        minutes:120,barbellCap:2,automaticPairing:'none',strengthStyle:'straight_curve',includeWarmups:false,allowTricepsOnLower:false,
        equipment:['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','bands'],
        musclePriorities:{},excludedExerciseIds:['conventional_deadlift','barbell_ohp'],anchors:[],phases:[{phase:'hypertrophy_accumulation',weeks:4}]},'texas',3);
    const q={...q0,phases:[q0.phases[0],{...q0.phases[0]}]},before=structuredClone(q),n=normalizeBuilderChoices(q);
    assert.equal(n.status,'builder_ready',n.reason);assert.equal(q.anchors.length,6);
    assert.deepEqual(n.input.days.map(d=>d.intent),['strength_full','strength_full','strength_full']);
    assert.equal(normalizeBuilderChoices({...q,anchors:q.anchors.slice(1)}).reason,'TEXAS_LINKED_DAYS_REQUIRED');
    assert.equal(normalizeBuilderChoices({...q,phases:[{phase:'strength_accumulation',weeks:2}]}).reason,'TEXAS_LINKED_DAYS_REQUIRED');
    const input={...n.input,catalog:EXERCISES};
    assert.equal(compileAutomaticIntent({...input,phases:input.phases.map(p=>({...p,anchors:p.anchors.slice(1)}))}).reason,'TEXAS_LINKED_DAYS_REQUIRED');
    const result=planAutomaticCycle(input);assert.equal(result.status,'cycle_constructed_for_review',JSON.stringify({reason:result.reason,detail:result.detail}).slice(0,12000));
    const weeks=result.proposal.weeks;assert.equal(weeks.length,2);
    for(const w of weeks){assert.equal(w.audit.status,'pass');assert.ok(w.audit.days.every(d=>d.seconds<=7200));
        const recovery=w.sessions[1].exercises;assert.ok(recovery.reduce((n,e)=>n+e.sets,0)<=12);
        assert.ok(recovery.filter(e=>!e.prescription.percentageProtocol).every(e=>e.sets===2&&e.prescription.rir>=4&&!e.prescription.advancedTechnique));
        assert.ok(w.sessions[2].exercises.reduce((n,e)=>n+e.sets,0)<=20);
        assert.ok(w.sessions[0].exercises.reduce((n,e)=>n+e.sets,0)>w.sessions[2].exercises.reduce((n,e)=>n+e.sets,0));
        for(const [i,d] of w.sessions.entries()){const mains=d.exercises.filter(e=>e.prescription.percentageProtocol);
            assert.equal(mains.length,2);assert.ok(mains.every(e=>e.sets===[5,2,1][i]&&e.prescription.percentageProtocol.dayType===['tx_volume','tx_recovery','tx_intensity'][i]));
        }}
    let w={revision:0,plans:[],history:[]};const planId='named-texas',gymId='texas-gym',inventory={kind:'grid',unit:'lb',minimum:5,maximum:500,increment:.5};
    const apply=async r=>{assert.equal(r.status,'operation_review',JSON.stringify({reason:r.reason,detail:r.detail}).slice(0,9000));const a=await applyPlanOperation(w,r,{accepted:true,fingerprint:r.approvalFingerprint});assert.equal(a.status,'operation_applied_for_persistence',a.reason);w=a.workspace;};
    await apply(await reviewPlanOperation(w,{operation:'create_cycle',expectedWorkspaceRevision:0,targetPolicyVersion:'rewrite-v1',newPlanId:planId,preferences:n.preferences,
        construction:{kind:'automatic',preferences:n.preferences,input},calendar:n.calendar,recordConstructionRecipe:true}));
    const exercises=[...new Set(weeks.flatMap(w=>w.sessions.flatMap(d=>d.exercises.map(e=>e.exerciseId))))];
    const gym={id:gymId,label:'Texas test gym',active:true,equipment:q.equipment,stocks:[{id:'stock',label:'Stock',inventory}],movements:exercises.map(exerciseId=>({exerciseId,defaultId:exerciseId,variants:[{id:exerciseId,label:exerciseId,active:true,stockId:'stock',attachments:['none'],defaultAttachmentId:'none'}]}))};
    const grq={operationId:'texas-stock',expectedWorkspaceRevision:w.revision,expectedRegistryRevision:0,defaultGymId:gymId,gyms:[gym]},gr=await reviewGymRegistryUpdate(w,grq);
    const ga=await applyGymRegistryUpdate(w,{request:grq,review:gr,approval:{accepted:true,fingerprint:gr.approvalFingerprint}});assert.equal(ga.status,'gym_registry_update_ready',ga.reason);w=ga.workspace;
    const identity=a=>({exerciseId:a.exerciseId,slotId:a.dayId+':'+a.exerciseId,gymId,equipmentInstanceId:a.exerciseId,attachmentId:'none'});
    const basisRequest=(exerciseId,block,asOf)=>{const ids=q.anchors.filter(a=>a.exerciseId===exerciseId).map(identity);return {operation:'configure_training_max',sourcePlanId:planId,expectedWorkspaceRevision:w.revision,expectedPlanRevision:w.plans[0].revision,targetPolicyVersion:'rewrite-v1',trainingMax:{action:block===0?'initialize':'advance',identity:ids[0],groupIdentities:ids,groupKind:'texas-v1',blockId:'block'+block,revision:'basis-'+block+'-'+exerciseId,asOf,unit:'lb',inventory,...(block===0?{load:100}:{predecessorBlockId:'block0',increment:1})}};};
    const planned=structuredClone(w.plans[0].weeks.map(w=>w.sessions)),lifts=['back_squat','barbell_bench'];let sets=0,percentageSets=0,receipts=0,advances=[];
    for(let block=0;block<2;block++){
        const asOf=Date.UTC(2026,11,1+block*7,12);
        for(const exerciseId of lifts){const request=basisRequest(exerciseId,block,asOf);
            const r=await reviewPlanOperation(w,request);assert.equal(r.status,'operation_review',JSON.stringify({reason:r.reason,detail:r.detail}).slice(0,9000));
            await apply(r);
            const bases=w.plans[0].trainingMaxBases.filter(b=>b.blockId==='block'+block&&b.identity.exerciseId===exerciseId);
            assert.equal(bases.length,3);assert.ok(bases.every(b=>b.sharedGroup==='texas-v1'&&b.load===bases[0].load));
            if(block)advances.push(bases[0].load);
        }
        for(let dayIndex=0;dayIndex<3;dayIndex++){
            const today=new Date(Date.UTC(2026,11,1+block*7+dayIndex*2)).toISOString().slice(0,10),plan=w.plans[0],day=planned[block][dayIndex],issuedAt=Date.parse(today+'T15:00Z');
            const issue=startScheduledWorkout(w,{expectedWorkspaceRevision:w.revision,expectedPlanRevision:plan.revision,planId,sessionId:calendarToday(plan,today).next.id,workoutId:'texas-'+block+'-'+dayIndex,today,issuedAt,
                equipment:day.exercises.map(e=>({slotId:e.slotId,gymId,equipmentInstanceId:e.exerciseId,attachmentId:'none',inventory,...(e.prescription.percentageProtocol?{}:{calibrationLoad:40})}))});
            assert.equal(issue.status,'training_ready',JSON.stringify({reason:issue.reason,detail:issue.detail}).slice(0,6000));w=issue.workspace;
            const main=w.activeWorkout.rows.filter(r=>r.kind==='working'&&day.exercises.some(e=>e.slotId===r.identity.slotId&&e.prescription.percentageProtocol));assert.equal(main.length,2*[5,2,1][dayIndex]);percentageSets+=main.length;
            for(const r of main){const basis=plan.trainingMaxBases.find(b=>b.blockId==='block'+block&&b.identity.slotId===r.identity.slotId);assert.equal(r.target.load,Math.floor(basis.load*[.9,.8,1][dayIndex]*2)/2);}
            const act=(type,extra={})=>{const active=w.activeWorkout,out=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today,event:{id:active.workoutId+':'+(active.revision+1),type,workoutId:active.workoutId,expectedRevision:active.revision,at:active.lastEventAt+1000,...extra}});assert.equal(out.status,'training_ready',out.reason);w=out.workspace;};
            for(const r of w.activeWorkout.rows){act('complete',{rowId:r.id,actual:{load:r.target.load,reps:r.target.reps+(r.target.amrap?2:0),rir:r.target.rir+1,unit:r.target.unit}});if(r.kind==='working')sets++;}
            act('finish');const finished=w.finishedWorkouts.at(-1),cold=restoreWorkout(JSON.parse(JSON.stringify(finished)));assert.deepEqual(cold.state,finished);
            const derived=workoutReceipts(cold.state);assert.equal(derived.status,'receipts_ready');assert.deepEqual(w.coachingReceipts.filter(r=>r.workoutId===finished.workoutId),derived.receipts);receipts+=derived.receipts.length;
        }
    }
    assert.equal(percentageSets,32);assert.equal(w.finishedWorkouts.length,6);assert.deepEqual(w.plans[0].weeks.map(w=>w.sessions),planned);assert.deepEqual(q,before);
    console.log('M3E_NAMED_TEXAS_EXECUTION',JSON.stringify({workouts:6,sets,percentageSets,receipts,weeklySets:weeks.map(w=>w.audit.workingSets),advances,atomicGroups:true,exactLoads:true,coldReplay:true}));
});

test('named Beginner method executes two linked waves with atomic basis advancement',async()=>{
    const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
    const {planAutomaticCycle,compileAutomaticIntent}=await import('./automatic-intent.mjs');
    const {reviewPlanOperation,applyPlanOperation}=await import('./plan-operations.mjs');
    const {reviewGymRegistryUpdate,applyGymRegistryUpdate}=await import('./gym-registry.mjs');
    const {calendarToday}=await import('./training-calendar.mjs');
    const {startScheduledWorkout,applyScheduledWorkoutEvent}=await import('./scheduled-workout.mjs');
    const {restoreWorkout,workoutReceipts}=await import('./session-runtime.mjs');
    const q0=editBuilderTopology({...choices,name:'Named Beginner',operation:'create_cycle',goal:'manual',experience:'novice',volumeApproach:'balanced',
        minutes:120,barbellCap:2,automaticPairing:'none',strengthStyle:'straight_curve',includeWarmups:false,allowTricepsOnLower:false,
        equipment:['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','bands'],
        musclePriorities:{},excludedExerciseIds:['barbell_ohp'],anchors:[],phases:[{phase:'hypertrophy_accumulation',weeks:4}]},'five31_beginner',3);
    const q={...q0,phases:[q0.phases[0],{...q0.phases[0]}]},before=structuredClone(q),n=normalizeBuilderChoices(q);
    assert.equal(n.status,'builder_ready',n.reason);assert.equal(q.anchors.length,6);
    assert.deepEqual(n.input.days.map(d=>d.intent),['squat_focus','bench_focus','deadlift_focus']);
    assert.equal(normalizeBuilderChoices({...q,anchors:q.anchors.slice(1)}).reason,'BEGINNER_LINKED_WAVE_REQUIRED');
    assert.equal(normalizeBuilderChoices({...q,phases:[{phase:'strength_accumulation',weeks:2}]}).reason,'BEGINNER_LINKED_WAVE_REQUIRED');
    const input={...n.input,catalog:EXERCISES};
    assert.equal(compileAutomaticIntent({...input,phases:input.phases.map(p=>({...p,anchors:p.anchors.slice(1)}))}).reason,'BEGINNER_LINKED_WAVE_REQUIRED');
    const compiled=compileAutomaticIntent(input);
    assert.equal(compiled.status,'automatic_intent_compiled');
    assert.deepEqual(compiled.assumptions.namedBeginnerGluteReference,{policy:'named-beginner-mandatory-glute-v1',previousCeiling:10000,ceiling:12000,requiredFractionalDose:12000,empiricalIndividualLimit:false});
    assert.equal(compiled.contract.athleteDoseBounds.find(t=>t.id==='fractional.glutes').max,12000);
    assert.equal(compiled.contract.athleteDoseBounds.find(t=>t.id==='direct.glutes').max,10000);
    const explicit={...input,athlete:{...input.athlete,reviewedDoseBounds:[{id:'fractional.glutes',min:4000,preferred:6000,max:10000}]}};
    const explicitCompiled=compileAutomaticIntent(explicit);
    assert.equal(explicitCompiled.status,'automatic_intent_compiled');
    assert.equal(explicitCompiled.assumptions.namedBeginnerGluteReference,undefined);
    assert.equal(explicitCompiled.contract.athleteDoseBounds.find(t=>t.id==='fractional.glutes').max,10000);
    assert.notEqual(planAutomaticCycle(explicit).status,'cycle_constructed_for_review');
    const result=planAutomaticCycle(input);assert.equal(result.status,'cycle_constructed_for_review',JSON.stringify({reason:result.reason,detail:result.detail}).slice(0,12000));
    const weeks=result.proposal.weeks;assert.equal(weeks.length,8);
    for(const w of weeks){assert.equal(w.audit.status,'pass');assert.ok(w.audit.days.every(d=>d.seconds<=7200));
        if(w.weekInBlock===4)assert.ok(w.sessions.flatMap(d=>d.exercises).filter(e=>!e.prescription.percentageProtocol).every(e=>e.prescription.rir>=4));
        for(const [i,d] of w.sessions.entries()){const mains=d.exercises.filter(e=>e.prescription.percentageProtocol);
            assert.equal(mains.length,2);assert.deepEqual(mains.map(e=>e.sets).sort((a,b)=>a-b),[3,5]);assert.ok(mains.every(e=>e.prescription.percentageProtocol.scheme==='531beg'));
        }}
    let w={revision:0,plans:[],history:[]};const planId='named-beginner',gymId='beginner-gym',inventory={kind:'grid',unit:'lb',minimum:5,maximum:500,increment:.5};
    const apply=async r=>{assert.equal(r.status,'operation_review',JSON.stringify({reason:r.reason,detail:r.detail}).slice(0,9000));const a=await applyPlanOperation(w,r,{accepted:true,fingerprint:r.approvalFingerprint});assert.equal(a.status,'operation_applied_for_persistence',a.reason);w=a.workspace;};
    await apply(await reviewPlanOperation(w,{operation:'create_cycle',expectedWorkspaceRevision:0,targetPolicyVersion:'rewrite-v1',newPlanId:planId,preferences:n.preferences,
        construction:{kind:'automatic',preferences:n.preferences,input},calendar:n.calendar,recordConstructionRecipe:true}));
    const exercises=[...new Set(weeks.flatMap(w=>w.sessions.flatMap(d=>d.exercises.map(e=>e.exerciseId))))];
    const gym={id:gymId,label:'Beginner test gym',active:true,equipment:q.equipment,stocks:[{id:'stock',label:'Stock',inventory}],movements:exercises.map(exerciseId=>({exerciseId,defaultId:exerciseId,variants:[{id:exerciseId,label:exerciseId,active:true,stockId:'stock',attachments:['none'],defaultAttachmentId:'none'}]}))};
    const grq={operationId:'beginner-stock',expectedWorkspaceRevision:w.revision,expectedRegistryRevision:0,defaultGymId:gymId,gyms:[gym]},gr=await reviewGymRegistryUpdate(w,grq);
    const ga=await applyGymRegistryUpdate(w,{request:grq,review:gr,approval:{accepted:true,fingerprint:gr.approvalFingerprint}});assert.equal(ga.status,'gym_registry_update_ready',ga.reason);w=ga.workspace;
    const identity=a=>({exerciseId:a.exerciseId,slotId:a.dayId+':'+a.exerciseId,gymId,equipmentInstanceId:a.exerciseId,attachmentId:'none'});
    const basisRequest=(exerciseId,block,asOf)=>{const ids=q.anchors.filter(a=>a.exerciseId===exerciseId).sort((a,b)=>a.percentage.tier.localeCompare(b.percentage.tier)).map(identity);return {operation:'configure_training_max',sourcePlanId:planId,expectedWorkspaceRevision:w.revision,expectedPlanRevision:w.plans[0].revision,targetPolicyVersion:'rewrite-v1',trainingMax:{action:block===0?'initialize':'advance',identity:ids[0],groupIdentities:ids,groupKind:'531beg-fsl-v1',blockId:'block'+block,revision:'basis-'+block+'-'+exerciseId,asOf,unit:'lb',inventory,...(block===0?{load:100}:{predecessorBlockId:'block0',increment:1})}};};
    const planned=structuredClone(w.plans[0].weeks.map(w=>w.sessions)),lifts=['back_squat','barbell_bench','conventional_deadlift'];let sets=0,percentageSets=0,receipts=0,advances=[];
    for(let block=0;block<2;block++){
        const asOf=Date.UTC(2026,11,1+block*28,12);
        for(const exerciseId of lifts){const request=basisRequest(exerciseId,block,asOf);
            const r=await reviewPlanOperation(w,request);assert.equal(r.status,'operation_review',JSON.stringify({reason:r.reason,detail:r.detail}).slice(0,9000));
            await apply(r);
            const bases=w.plans[0].trainingMaxBases.filter(b=>b.blockId==='block'+block&&b.identity.exerciseId===exerciseId);
            assert.equal(bases.length,2);assert.ok(bases.every(b=>b.sharedGroup==='531beg-fsl-v1'&&b.load===bases[0].load));
            if(block)advances.push(bases[0].load);
        }
        for(let weekIndex=0;weekIndex<4;weekIndex++)for(let dayIndex=0;dayIndex<3;dayIndex++){
            const today=new Date(Date.UTC(2026,11,1+block*28+weekIndex*7+dayIndex*2)).toISOString().slice(0,10),plan=w.plans[0],day=planned[block*4+weekIndex][dayIndex],issuedAt=Date.parse(today+'T15:00Z');
            const issue=startScheduledWorkout(w,{expectedWorkspaceRevision:w.revision,expectedPlanRevision:plan.revision,planId,sessionId:calendarToday(plan,today).next.id,workoutId:'beginner-'+block+'-'+weekIndex+'-'+dayIndex,today,issuedAt,
                equipment:day.exercises.map(e=>({slotId:e.slotId,gymId,equipmentInstanceId:e.exerciseId,attachmentId:'none',inventory,...(e.prescription.percentageProtocol?{}:{calibrationLoad:40})}))});
            assert.equal(issue.status,'training_ready',JSON.stringify({reason:issue.reason,detail:issue.detail}).slice(0,6000));w=issue.workspace;
            const main=w.activeWorkout.rows.filter(r=>r.kind==='working'&&day.exercises.some(e=>e.slotId===r.identity.slotId&&e.prescription.percentageProtocol));assert.equal(main.length,8);percentageSets+=main.length;
            for(const r of main){const basis=plan.trainingMaxBases.find(b=>b.blockId==='block'+block&&b.identity.slotId===r.identity.slotId);const protocol=day.exercises.find(e=>e.slotId===r.identity.slotId).prescription.percentageProtocol;assert.equal(r.target.load,Math.floor(basis.load*protocol.rows[r.position-1].permille/1000*2)/2);}
            const act=(type,extra={})=>{const active=w.activeWorkout,out=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today,event:{id:active.workoutId+':'+(active.revision+1),type,workoutId:active.workoutId,expectedRevision:active.revision,at:active.lastEventAt+1000,...extra}});assert.equal(out.status,'training_ready',out.reason);w=out.workspace;};
            for(const r of w.activeWorkout.rows){act('complete',{rowId:r.id,actual:{load:r.target.load,reps:r.target.reps+(r.target.amrap?2:0),rir:r.target.rir+1,unit:r.target.unit}});if(r.kind==='working')sets++;}
            act('finish');const finished=w.finishedWorkouts.at(-1),cold=restoreWorkout(JSON.parse(JSON.stringify(finished)));assert.deepEqual(cold.state,finished);
            const derived=workoutReceipts(cold.state);assert.equal(derived.status,'receipts_ready');assert.deepEqual(w.coachingReceipts.filter(r=>r.workoutId===finished.workoutId),derived.receipts);receipts+=derived.receipts.length;
        }
    }
    assert.equal(percentageSets,192);assert.equal(w.finishedWorkouts.length,24);assert.deepEqual(w.plans[0].weeks.map(w=>w.sessions),planned);assert.deepEqual(q,before);
    console.log('M3E_NAMED_BEGINNER_EXECUTION',JSON.stringify({workouts:24,sets,percentageSets,receipts,weeklySets:weeks.map(w=>w.audit.workingSets),advances,atomicGroups:true,exactLoads:true,coldReplay:true}));
});

test('named tiered wave methods construct and execute two complete independently reviewed T1/T2 blocks',async()=>{
    const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
    const {planAutomaticCycle,compileAutomaticIntent}=await import('./automatic-intent.mjs');
    const {reviewPlanOperation,applyPlanOperation}=await import('./plan-operations.mjs');
    const {reviewGymRegistryUpdate,applyGymRegistryUpdate}=await import('./gym-registry.mjs');
    const {calendarToday}=await import('./training-calendar.mjs');
    const {startScheduledWorkout,applyScheduledWorkoutEvent}=await import('./scheduled-workout.mjs');
    const {restoreWorkout,workoutReceipts}=await import('./session-runtime.mjs');
    const {compilePercentagePrescription}=await import('./percentage-prescription.mjs');
    const {reviewPercentageLoading}=await import('./strength-loading.mjs');
    for(const scheme of ['rippler','jt']){
        const q0=editBuilderTopology({...choices,name:'Named '+scheme,operation:'create_cycle',goal:'manual',experience:'intermediate',volumeApproach:'balanced',
            minutes:120,barbellCap:2,automaticPairing:'none',strengthStyle:'straight_curve',includeWarmups:false,allowTricepsOnLower:false,
            equipment:['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','bands'],
            musclePriorities:{},excludedExerciseIds:[],anchors:[],phases:[{phase:'hypertrophy_accumulation',weeks:3}]},scheme,4);
        const q={...q0,phases:[q0.phases[0],{...q0.phases[0]}]},before=structuredClone(q),n=normalizeBuilderChoices(q);
        assert.equal(n.status,'builder_ready',n.reason);assert.equal(q.anchors.length,8);
        assert.deepEqual(n.input.days.map(d=>d.intent),['squat_focus','bench_focus','deadlift_focus','press_focus']);
        assert.equal(normalizeBuilderChoices({...q,anchors:q.anchors.slice(1)}).reason,'TIERED_WAVE_COMPLETE_ANCHORS_REQUIRED');
        const input={...n.input,catalog:EXERCISES};
        assert.equal(compileAutomaticIntent({...input,phases:input.phases.map(p=>({...p,anchors:p.anchors.slice(1)}))}).reason,'TIERED_WAVE_COMPLETE_ANCHORS_REQUIRED');
        const result=planAutomaticCycle(input);
        assert.equal(result.status,'cycle_constructed_for_review',JSON.stringify({scheme,reason:result.reason,detail:result.detail}).slice(0,12000));
        const weeks=result.proposal.weeks;assert.equal(weeks.length,6);
        for(const w of weeks){
            assert.equal(w.audit.status,'pass');assert.ok(w.audit.days.every(d=>d.seconds<=7200));
            for(const d of w.sessions){
                const mains=d.exercises.filter(e=>e.prescription.percentageProtocol);
                assert.equal(mains.length,2);
                assert.deepEqual(mains.map(e=>e.prescription.percentageProtocol.tier).sort(),['t1','t2']);
                for(const e of mains){
                    const p=e.prescription.percentageProtocol;
                    assert.deepEqual(p,compilePercentagePrescription({scheme,tier:p.tier,blockId:w.blockId,week:w.weekInBlock,weeks:3,phase:w.phase}));
                    assert.equal(e.sets,p.rows.length);
                }
            }
        }
        let w={revision:0,plans:[],history:[]};const planId='named-'+scheme,gymId=scheme+'-gym',inventory={kind:'grid',unit:'lb',minimum:5,maximum:500,increment:.5};
        const apply=async r=>{assert.equal(r.status,'operation_review',JSON.stringify({reason:r.reason,detail:r.detail}).slice(0,9000));const a=await applyPlanOperation(w,r,{accepted:true,fingerprint:r.approvalFingerprint});assert.equal(a.status,'operation_applied_for_persistence',a.reason);w=a.workspace;};
        await apply(await reviewPlanOperation(w,{operation:'create_cycle',expectedWorkspaceRevision:0,targetPolicyVersion:'rewrite-v1',newPlanId:planId,preferences:n.preferences,
            construction:{kind:'automatic',preferences:n.preferences,input},calendar:n.calendar,recordConstructionRecipe:true}));
        const exercises=[...new Set(weeks.flatMap(w=>w.sessions.flatMap(d=>d.exercises.map(e=>e.exerciseId))))];
        const gym={id:gymId,label:scheme+' test gym',active:true,equipment:q.equipment,stocks:[{id:'stock',label:'Stock',inventory}],movements:exercises.map(exerciseId=>({exerciseId,defaultId:exerciseId,variants:[{id:exerciseId,label:exerciseId,active:true,stockId:'stock',attachments:['none'],defaultAttachmentId:'none'}]}))};
        const grq={operationId:scheme+'-stock',expectedWorkspaceRevision:w.revision,expectedRegistryRevision:0,defaultGymId:gymId,gyms:[gym]},gr=await reviewGymRegistryUpdate(w,grq);
        const ga=await applyGymRegistryUpdate(w,{request:grq,review:gr,approval:{accepted:true,fingerprint:gr.approvalFingerprint}});assert.equal(ga.status,'gym_registry_update_ready',ga.reason);w=ga.workspace;
        const identity=a=>({exerciseId:a.exerciseId,slotId:a.dayId+':'+a.exerciseId,gymId,equipmentInstanceId:a.exerciseId,attachmentId:'none'});
        const planned=structuredClone(w.plans[0].weeks.map(w=>w.sessions));let sets=0,percentageSets=0,receipts=0,advances=[];
        for(let block=0;block<2;block++){
            const asOf=Date.UTC(2026,11,1+block*21,12),previousReceipts=structuredClone(w.coachingReceipts??[]);
            for(const anchor of q.anchors){
                const id=identity(anchor),request={operation:'configure_training_max',sourcePlanId:planId,expectedWorkspaceRevision:w.revision,expectedPlanRevision:w.plans[0].revision,targetPolicyVersion:'rewrite-v1',trainingMax:{action:block===0?'initialize':'advance',identity:id,blockId:'block'+block,revision:'basis-'+block+'-'+id.slotId,asOf,unit:'lb',inventory,...(block===0?{load:100}:{predecessorBlockId:'block0',increment:1})}};
                await apply(await reviewPlanOperation(w,request));
                const basis=w.plans[0].trainingMaxBases.find(b=>b.blockId==='block'+block&&b.identity.slotId===id.slotId);
                assert.ok(basis);assert.equal(basis.sharedGroup,undefined);
                if(block){assert.ok([100,101].includes(basis.load));advances.push({slot:id.slotId,tier:anchor.percentage.tier,load:basis.load});}
            }
            assert.deepEqual(w.coachingReceipts??[],previousReceipts);
            for(let weekIndex=0;weekIndex<3;weekIndex++)for(let dayIndex=0;dayIndex<4;dayIndex++){
                const today=new Date(Date.UTC(2026,11,1+block*21+weekIndex*7+[0,2,4,6][dayIndex])).toISOString().slice(0,10),plan=w.plans[0],day=planned[block*3+weekIndex][dayIndex],issuedAt=Date.parse(today+'T15:00Z');
                const issue=startScheduledWorkout(w,{expectedWorkspaceRevision:w.revision,expectedPlanRevision:plan.revision,planId,sessionId:calendarToday(plan,today).next.id,workoutId:scheme+'-'+block+'-'+weekIndex+'-'+dayIndex,today,issuedAt,
                    equipment:day.exercises.map(e=>({slotId:e.slotId,gymId,equipmentInstanceId:e.exerciseId,attachmentId:'none',inventory,...(e.prescription.percentageProtocol?{}:{calibrationLoad:40})}))});
                assert.equal(issue.status,'training_ready',JSON.stringify({scheme,reason:issue.reason,detail:issue.detail}).slice(0,6000));w=issue.workspace;
                const main=w.activeWorkout.rows.filter(r=>r.kind==='working'&&day.exercises.some(e=>e.slotId===r.identity.slotId&&e.prescription.percentageProtocol));
                assert.equal(main.length,scheme==='rippler'?8:9);percentageSets+=main.length;
                for(const r of main){
                    const basis=plan.trainingMaxBases.find(b=>b.blockId==='block'+block&&b.identity.slotId===r.identity.slotId);
                    const protocol=day.exercises.find(e=>e.slotId===r.identity.slotId).prescription.percentageProtocol;
                    const expected=reviewPercentageLoading({basis,inventory,rows:protocol.rows});
                    assert.equal(expected.status,'progression_review');
                    assert.equal(r.target.load,expected.targets[r.position-1].load);
                }
                const act=(type,extra={})=>{const active=w.activeWorkout,out=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today,event:{id:active.workoutId+':'+(active.revision+1),type,workoutId:active.workoutId,expectedRevision:active.revision,at:active.lastEventAt+1000,...extra}});assert.equal(out.status,'training_ready',out.reason);w=out.workspace;};
                for(const r of w.activeWorkout.rows){const percent=main.some(m=>m.id===r.id);act('complete',{rowId:r.id,actual:{load:r.target.load,reps:r.target.reps+(percent?2:0),rir:r.target.rir+1,unit:r.target.unit}});if(r.kind==='working')sets++;}
                act('finish');const finished=w.finishedWorkouts.at(-1),cold=restoreWorkout(JSON.parse(JSON.stringify(finished)));assert.deepEqual(cold.state,finished);
                const derived=workoutReceipts(cold.state);assert.equal(derived.status,'receipts_ready');assert.deepEqual(w.coachingReceipts.filter(r=>r.workoutId===finished.workoutId),derived.receipts);receipts+=derived.receipts.length;
            }
        }
        assert.equal(percentageSets,scheme==='rippler'?192:216);assert.equal(w.finishedWorkouts.length,24);
        assert.ok(advances.some(a=>a.tier==='t1'&&a.load>100));assert.ok(advances.some(a=>a.tier==='t2'&&a.load>100));
        assert.deepEqual(w.plans[0].weeks.map(w=>w.sessions),planned);assert.deepEqual(q,before);
        console.log('M3E_NAMED_TIERED_WAVE_EXECUTION',JSON.stringify({scheme,workouts:24,sets,percentageSets,receipts,weeklySets:weeks.map(w=>w.audit.workingSets),advances,independentBases:true,exactLoads:true,coldReplay:true}));
    }
});


test('UI sample ULPPL anchors discover first actual strength loads in hypertrophy and without a gym',async()=>{
    // Exact preference/anchor shape reported by UI-e02bdb35-1, not an illustrative plan.
    const choices={name:'Shared integration fixture',operation:'create_cycle',experience:'advanced',volumeApproach:'high_volume',
        minutes:75,barbellCap:2,equipment:['barbell','bench','rack','dumbbell','machine','cable','inclinebench','leg_press','pullup_bar'],
        musclePriorities:{chest:'high',biceps:'high',triceps:'high',traps:'high',forearms:'high'},
        allowBodyweight:true,allowTricepsOnLower:true,allowSupersets:true,includeWarmups:true,automaticPairing:'none',
        strengthStyle:'top_backoff',split:'ulppl',count:5,
        phases:[{phase:'hypertrophy_accumulation',weeks:5},{phase:'strength_accumulation',weeks:4}],
        anchors:[{dayId:'d1',exerciseId:'barbell_bench',sets:4,role:'primary_strength'},{dayId:'d2',exerciseId:'back_squat',sets:4,role:'primary_strength'},
            {dayId:'d3',exerciseId:'incline_db_press',sets:3,role:'secondary_strength'}],excludedExerciseIds:[]};
    const normal=normalizeBuilderChoices(choices);assert.equal(normal.status,'builder_ready',JSON.stringify(normal));
    const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
    const {createBrowserTrainingController}=await import('./browser-training-controller.mjs');
    const {reviewGymRegistryUpdate,applyGymRegistryUpdate}=await import('./gym-registry.mjs');
    const {fingerprint}=await import('./plan-operations.mjs');
    const {restoreWorkout,workoutReceipts}=await import('./session-runtime.mjs');
    let w={revision:0,plans:[],history:[]},serial=0,elapsedMs=0;
    const store={async read(){return structuredClone(w);},async compareAndSwap(expected,next){
        if(expected.revision!==w.revision||expected.fingerprint!==await fingerprint(w))return false;
        w=structuredClone(next);return true;
    }};
    const screen=createTrainingScreenSession(createBrowserTrainingController(store),{today:()=> '2026-12-01',
        clock:()=>({timebaseId:'shared-anchor-fixture',elapsedMs,wallMs:Date.UTC(2026,11,1,15)+elapsedMs}),newId:()=> 'shared-anchor-'+(++serial)});
    const review=await screen.reviewCreatePlan({...normal,workspaceRevision:0});
    assert.equal(review.status,'operation_review',JSON.stringify({reason:review.reason,detail:review.detail}).slice(0,3000));
    const saved=await screen.acceptPlanSettings({accepted:true,fingerprint:review.approvalFingerprint});
    assert.equal(saved.status,'transaction_committed',saved.reason);
    const before=structuredClone(w),day=w.plans[0].weeks[0].sessions[0],bench=day.exercises.find(e=>e.exerciseId==='barbell_bench');
    assert.ok(bench);assert.equal(bench.prescription.role,'primary_strength');
    assert.equal(w.plans[0].weeks[0].phase,'hypertrophy_accumulation');
    assert.equal(bench.prescription.strengthScheme,undefined);
    const trace=[];
    for(const registered of [false,true]){
        w=structuredClone(before);
        if(registered){
            const gym={id:'test-gym',label:'Synthetic gym',active:true,equipment:choices.equipment,
                stocks:[{id:'load',label:'Synthetic grid',inventory:{kind:'grid',unit:'lb',minimum:5,maximum:200,increment:5}},
                    {id:'body',label:'Zero added',inventory:{kind:'exact',unit:'lb',loads:[0]}}],
                movements:day.exercises.map(e=>({exerciseId:e.exerciseId,defaultId:'A',
                    variants:[{id:'A',label:'A',active:true,stockId:e.prescription.loadingMode==='bodyweight'?'body':'load',
                        attachments:['none'],defaultAttachmentId:'none'}]}))};
            const request={operationId:'shared-anchor-gym',expectedWorkspaceRevision:w.revision,expectedRegistryRevision:0,defaultGymId:gym.id,gyms:[gym]};
            const gr=await reviewGymRegistryUpdate(w,request);assert.equal(gr.status,'gym_registry_review',JSON.stringify(gr));
            w=(await applyGymRegistryUpdate(w,{request,review:gr,approval:{accepted:true,fingerprint:gr.approvalFingerprint}})).workspace;
        }
        const baseline=structuredClone(w);assert.equal((await screen.read()).status,'training_screen_ready');
        const preview=await screen.reviewStart({workspaceRevision:w.revision,calibrations:[]});
        assert.equal(preview.status,'workout_start_review',JSON.stringify({reason:preview.reason,detail:preview.detail,registered}).slice(0,3000));
        const issued=preview.issuance.exercises.find(e=>e.identity.slotId===bench.slotId);
        assert.equal(issued.firstExposureLoad.policyVersion,registered?'first-strength-discovery-v1':'unconfigured-manual-load-v1');
        assert.ok(issued.targets.every(r=>r.load===null));
        assert.deepEqual(w,baseline);
        const start=await screen.acceptStart();assert.equal(start.status,'training_ready',JSON.stringify(start).slice(0,2000));
        const rows=w.activeWorkout.rows.filter(r=>r.identity.slotId===bench.slotId);
        for(const row of w.activeWorkout.rows){
            elapsedMs+=1000;
            const actual={load:row.issuedTarget.load??(row.kind==='warmup'?20:40),reps:row.target.reps,rir:row.kind==='warmup'?null:row.target.rir,unit:row.target.unit};
            const logged=await screen.event({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,type:'complete',rowId:row.id,actual});
            assert.equal(logged.status,'training_ready',JSON.stringify({reason:logged.reason,detail:logged.detail,registered,slot:row.identity.slotId}).slice(0,2000));
        }
        elapsedMs+=1000;
        const done=await screen.event({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,type:'finish'});
        assert.equal(done.status,'training_ready',JSON.stringify(done).slice(0,2000));
        const receipt=w.coachingReceipts.find(r=>r.identity.slotId===bench.slotId);
        assert.equal(receipt.sets.length,bench.sets);assert.ok(receipt.sets.every(r=>r.load===40&&r.status==='performed'));
        if(!registered)assert.ok(receipt.sets.every(r=>r.recordIneligible===true));
        const restored=restoreWorkout(JSON.parse(JSON.stringify(w.finishedWorkouts[0])));
        assert.equal(restored.status,'session_ready');assert.deepEqual(workoutReceipts(restored.state).receipts,w.coachingReceipts);
        assert.deepEqual(w.gymRegistry,baseline.gymRegistry);assert.deepEqual(w.history,baseline.history);
        assert.deepEqual(w.plans[0].weeks.map(x=>x.sessions),baseline.plans[0].weeks.map(x=>x.sessions));
        trace.push({registered,phase:'hypertrophy_accumulation',blankIssued:true,warmups:rows.filter(r=>r.kind==='warmup').length,workingSets:receipt.sets.length,coldReplay:true});
    }
    console.log('M3E_UI_SAMPLE_STRENGTH_DISCOVERY',JSON.stringify(trace));
});


test('named GZCLP tiered construction issues independent stage transitions from actual completed workouts',async()=>{
    const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
    const {planAutomaticCycle,compileAutomaticIntent}=await import('./automatic-intent.mjs');
    const {reviewPlanOperation,applyPlanOperation}=await import('./plan-operations.mjs');
    const {reviewGymRegistryUpdate,applyGymRegistryUpdate}=await import('./gym-registry.mjs');
    const {calendarToday}=await import('./training-calendar.mjs');
    const {startScheduledWorkout,applyScheduledWorkoutEvent}=await import('./scheduled-workout.mjs');
    const {restoreWorkout,workoutReceipts}=await import('./session-runtime.mjs');
    const {compilePercentagePrescription}=await import('./percentage-prescription.mjs');
    const q0=editBuilderTopology({...choices,name:'Named GZCLP',operation:'create_cycle',goal:'manual',experience:'intermediate',volumeApproach:'balanced',
        minutes:120,barbellCap:2,automaticPairing:'none',strengthStyle:'straight_curve',includeWarmups:false,allowTricepsOnLower:false,
        equipment:['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','bands'],
        musclePriorities:{},excludedExerciseIds:[],anchors:[],phases:[{phase:'hypertrophy_accumulation',weeks:3}]},'gzclp',4);
    const q={...q0,phases:Array.from({length:2},()=>({...q0.phases[0]})),
        anchors:q0.anchors.map(a=>({...a,percentageStages:a.dayId==='d1'?[1,2]:[1,1]}))};
    const original=structuredClone(q),n=normalizeBuilderChoices(q);assert.equal(n.status,'builder_ready',n.reason);
    assert.equal(q.anchors.length,8);assert.deepEqual(n.input.days.map(d=>d.intent),['squat_focus','bench_focus','deadlift_focus','press_focus']);
    assert.equal(normalizeBuilderChoices({...q,anchors:q.anchors.slice(1)}).reason,'GZCLP_COMPLETE_TIERED_ANCHORS_REQUIRED');
    const input={...n.input,catalog:EXERCISES};
    assert.equal(compileAutomaticIntent({...input,phases:input.phases.map(p=>({...p,anchors:p.anchors.slice(1)}))}).reason,'GZCLP_COMPLETE_TIERED_ANCHORS_REQUIRED');
    const constructed=planAutomaticCycle(input);
    assert.equal(constructed.status,'cycle_constructed_for_review',JSON.stringify({reason:constructed.reason,detail:constructed.detail}).slice(0,12000));
    const weeks=constructed.proposal.weeks;assert.equal(weeks.length,2);
    for(const wk of weeks){
        assert.equal(wk.audit.status,'pass');assert.ok(wk.audit.days.every(d=>d.seconds<=7200));
        for(const d of wk.sessions){
            const mains=d.exercises.filter(e=>e.prescription.percentageProtocol);
            assert.equal(mains.length,2);assert.deepEqual(mains.map(e=>e.prescription.percentageProtocol.tier).sort(),['t1','t2']);
            assert.ok(d.exercises.some(e=>!e.prescription.percentageProtocol));
            for(const e of mains){
                const p=e.prescription.percentageProtocol;
                assert.deepEqual(p,compilePercentagePrescription({scheme:'gzclp',tier:p.tier,stage:p.stage,blockId:wk.blockId,week:1,weeks:1,phase:wk.phase}));
                assert.equal(e.sets,p.rows.length);
            }
        }
    }
    let w={revision:0,plans:[],history:[]};const planId='named-gzclp',gymId='gzclp-gym',inventory={kind:'grid',unit:'lb',minimum:5,maximum:500,increment:.5};
    const apply=async r=>{assert.equal(r.status,'operation_review',JSON.stringify({reason:r.reason,detail:r.detail}).slice(0,9000));const a=await applyPlanOperation(w,r,{accepted:true,fingerprint:r.approvalFingerprint});assert.equal(a.status,'operation_applied_for_persistence',a.reason);w=a.workspace;};
    await apply(await reviewPlanOperation(w,{operation:'create_cycle',expectedWorkspaceRevision:0,targetPolicyVersion:'rewrite-v1',newPlanId:planId,preferences:n.preferences,
        construction:{kind:'automatic',preferences:n.preferences,input},calendar:n.calendar,recordConstructionRecipe:true}));
    const exercises=[...new Set(weeks.flatMap(w=>w.sessions.flatMap(d=>d.exercises.map(e=>e.exerciseId))))];
    const gym={id:gymId,label:'Synthetic GZCLP gym',active:true,equipment:q.equipment,stocks:[{id:'stock',label:'Stock',inventory}],movements:exercises.map(exerciseId=>({exerciseId,defaultId:exerciseId,variants:[{id:exerciseId,label:exerciseId,active:true,stockId:'stock',attachments:['none'],defaultAttachmentId:'none'}]}))};
    const grq={operationId:'gzclp-stock',expectedWorkspaceRevision:w.revision,expectedRegistryRevision:0,defaultGymId:gymId,gyms:[gym]},gr=await reviewGymRegistryUpdate(w,grq);
    const ga=await applyGymRegistryUpdate(w,{request:grq,review:gr,approval:{accepted:true,fingerprint:gr.approvalFingerprint}});assert.equal(ga.status,'gym_registry_update_ready',ga.reason);w=ga.workspace;
    const identity=a=>({exerciseId:a.exerciseId,slotId:a.dayId+':'+a.exerciseId,gymId,equipmentInstanceId:a.exerciseId,attachmentId:'none'});
    const planned=structuredClone(w.plans[0].weeks.map(w=>w.sessions));let sets=0,percentageSets=0,receipts=0,advances=[];
    for(let block=0;block<2;block++){
        const asOf=Date.UTC(2026,11,1+block*7,12),previousReceipts=structuredClone(w.coachingReceipts??[]);
        for(const anchor of q.anchors){
            const id=identity(anchor),request={operation:'configure_training_max',sourcePlanId:planId,expectedWorkspaceRevision:w.revision,expectedPlanRevision:w.plans[0].revision,targetPolicyVersion:'rewrite-v1',trainingMax:{action:block===0?'initialize':'advance',identity:id,blockId:'block'+block,revision:'basis-'+block+'-'+id.slotId,asOf,unit:'lb',inventory,...(block===0?{load:100}:{predecessorBlockId:'block0',increment:1})}};
            await apply(await reviewPlanOperation(w,request));
            const basis=w.plans[0].trainingMaxBases.find(b=>b.blockId==='block'+block&&b.identity.slotId===id.slotId);
            assert.ok(basis);assert.equal(basis.sharedGroup,undefined);
            if(block){assert.equal(basis.load,anchor.dayId==='d1'?100:100.5);advances.push({slot:id.slotId,tier:anchor.percentage.tier,stage:anchor.percentageStages[1],load:basis.load});}
        }
        assert.deepEqual(w.coachingReceipts??[],previousReceipts);
        for(let dayIndex=0;dayIndex<4;dayIndex++){
            const today=new Date(Date.UTC(2026,11,1+block*7+[0,2,4,6][dayIndex])).toISOString().slice(0,10),plan=w.plans[0],day=planned[block][dayIndex],issuedAt=Date.parse(today+'T15:00Z');
            const issue=startScheduledWorkout(w,{expectedWorkspaceRevision:w.revision,expectedPlanRevision:plan.revision,planId,sessionId:calendarToday(plan,today).next.id,workoutId:'gzclp-'+block+'-'+dayIndex,today,issuedAt,
                equipment:day.exercises.map(e=>({slotId:e.slotId,gymId,equipmentInstanceId:e.exerciseId,attachmentId:'none',inventory,...(e.prescription.percentageProtocol?{}:{calibrationLoad:40})}))});
            assert.equal(issue.status,'training_ready',JSON.stringify({reason:issue.reason,detail:issue.detail}).slice(0,6000));w=issue.workspace;
            const main=w.activeWorkout.rows.filter(r=>r.kind==='working'&&day.exercises.some(e=>e.slotId===r.identity.slotId&&e.prescription.percentageProtocol));
            assert.equal(main.length,block===1&&dayIndex===0?9:8);percentageSets+=main.length;
            const act=(type,extra={})=>{const active=w.activeWorkout,out=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today,event:{id:active.workoutId+':'+(active.revision+1),type,workoutId:active.workoutId,expectedRevision:active.revision,at:active.lastEventAt+1000,...extra}});assert.equal(out.status,'training_ready',out.reason);w=out.workspace;};
            for(const r of w.activeWorkout.rows){
                const e=day.exercises.find(e=>e.slotId===r.identity.slotId),p=e.prescription.percentageProtocol;
                if(p){const basis=plan.trainingMaxBases.find(b=>b.blockId==='block'+block&&b.identity.slotId===r.identity.slotId);assert.equal(r.target.load,basis.load);}
                const miss=p&&block===0&&dayIndex===0&&r.position===e.sets;
                act('complete',{rowId:r.id,actual:{load:r.target.load,reps:miss?r.target.reps-1:r.target.reps+(p?2:0),rir:miss?0:r.target.rir,unit:r.target.unit}});
                if(r.kind==='working')sets++;
            }
            act('finish');const finished=w.finishedWorkouts.at(-1),cold=restoreWorkout(JSON.parse(JSON.stringify(finished)));assert.deepEqual(cold.state,finished);
            const derived=workoutReceipts(cold.state);assert.equal(derived.status,'receipts_ready');assert.deepEqual(w.coachingReceipts.filter(r=>r.workoutId===finished.workoutId),derived.receipts);receipts+=derived.receipts.length;
        }
    }
    assert.equal(percentageSets,65);assert.equal(w.finishedWorkouts.length,8);assert.deepEqual(w.plans[0].weeks.map(w=>w.sessions),planned);assert.deepEqual(q,original);
    console.log('M3E_NAMED_GZCLP_EXECUTION',JSON.stringify({workouts:8,sets,percentageSets,receipts,weeklySets:weeks.map(w=>w.audit.workingSets),advances,independentBases:true,exactLoads:true,coldReplay:true}));
});


test('shared feedback F5 copied nine-week program composes dose and rest in both orders',async()=>{
    const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
    const {reviewPlanOperation,applyPlanOperation,restoreSavedConstruction,programRestEditable}=await import('./plan-operations.mjs');
    const {manualProgramPrescriptionBounds}=await import('./prescription-policy.mjs');
    for(const exactUiDefaults of [false,true]){
    const q={...choices,name:'Shared duplicate fixture',operation:'create_cycle',experience:'intermediate',volumeApproach:'balanced',
        split:'upper_lower',count:4,minutes:60,barbellCap:2,equipment:['barbell','bench','rack','dumbbell','machine','cable'],
        musclePriorities:{},anchors:[],excludedExerciseIds:[],allowBodyweight:exactUiDefaults,allowSupersets:exactUiDefaults,automaticPairing:'none',
        allowTricepsOnLower:exactUiDefaults,includeWarmups:true,phases:[{phase:'hypertrophy_accumulation',weeks:5},{phase:'mixed_accumulation',weeks:4}]};
    const n=normalizeBuilderChoices(q);assert.equal(n.status,'builder_ready',n.reason);
    const construction={kind:'automatic',preferences:n.preferences,input:{...n.input,catalog:EXERCISES}};
    let w={revision:0,plans:[],history:[]};
    const accept=async(w,r)=>{assert.equal(r.status,'operation_review',JSON.stringify({reason:r.reason,detail:r.detail,retention:r.retentionAttempt}).slice(0,4000));const a=await applyPlanOperation(w,r,{accepted:true,fingerprint:r.approvalFingerprint});assert.equal(a.status,'operation_applied_for_persistence',a.reason);return a.workspace;};
    w=await accept(w,await reviewPlanOperation(w,{operation:'create_cycle',expectedWorkspaceRevision:0,targetPolicyVersion:'rewrite-v1',newPlanId:'source',preferences:n.preferences,construction,calendar:n.calendar,recordConstructionRecipe:true}));
    const source=structuredClone(w.plans[0]);
    const saved=await restoreSavedConstruction(source,EXERCISES);assert.equal(saved.status,'saved_construction_ready');
    w=await accept(w,await reviewPlanOperation(w,{operation:'duplicate',expectedWorkspaceRevision:w.revision,sourcePlanId:'source',expectedPlanRevision:source.revision,targetPolicyVersion:'rewrite-v1',newPlanId:'copy',preferences:n.preferences,construction:saved.construction,calendar:n.calendar,recordConstructionRecipe:true}));
    const origin=structuredClone(w),p=origin.plans.find(p=>p.id==='copy'),week=p.weeks[0],day=week.sessions.find(s=>s.dayId==='d1'),row=day.exercises.find(e=>e.slotId==='d1:chest_supported_row');
    assert.ok(row,'reported exact row must exist');assert.equal(row.sets,2);assert.equal(row.prescription.restSeconds,150);
    if(!exactUiDefaults){
        const refused=await reviewPlanOperation(w,{operation:'edit_program_prescription',expectedWorkspaceRevision:w.revision,sourcePlanId:p.id,
            expectedPlanRevision:p.revision,targetPolicyVersion:p.policyVersion,catalog:EXERCISES,
            prescriptionEdit:{weekId:week.id,dayId:day.dayId,slotId:row.slotId,sets:3,reps:row.prescription.reps,rir:row.prescription.rir}});
        assert.equal(refused.reason,'PROGRAM_PRESCRIPTION_DOSE_OR_TIME_REVIEW_REQUIRED');
        assert.ok(refused.detail.issues.includes('TIME:d1'));assert.deepEqual(w,origin);
        console.log('M3E_DUPLICATE_TIME_CAP_REFUSAL',JSON.stringify({seconds:refused.detail.days.find(d=>d.dayId==='d1').seconds,cap:3600,unchanged:true}));
        continue;
    }
    for(const order of [['dose','rest'],['rest','dose']]){
        w=structuredClone(origin);
        for(const action of order){
            const p=w.plans.find(p=>p.id==='copy'),week=p.weeks[0],session=week.sessions.find(s=>s.dayId==='d1'),row=session.exercises.find(e=>e.slotId==='d1:chest_supported_row');
            const base={expectedWorkspaceRevision:w.revision,sourcePlanId:p.id,expectedPlanRevision:p.revision,targetPolicyVersion:p.policyVersion,catalog:EXERCISES},scope={weekId:week.id,dayId:session.dayId,slotId:row.slotId};
            assert.ok(action==='rest'?programRestEditable(week,session,row,EXERCISES,p):manualProgramPrescriptionBounds(week,session,row,EXERCISES));
            const before=structuredClone(w),review=await reviewPlanOperation(w,action==='rest'?{...base,operation:'edit_program_rest',restEdit:{...scope,restSeconds:165}}:{...base,operation:'edit_program_prescription',prescriptionEdit:{...scope,sets:3,reps:row.prescription.reps,rir:row.prescription.rir}});
            assert.deepEqual(w,before);assert.equal(review.status,'operation_review',JSON.stringify({order,action,reason:review.reason,detail:review.detail}).slice(0,3000));w=await accept(w,review);
        }
        const copy=w.plans.find(p=>p.id==='copy'),r=copy.weeks[0].sessions.find(s=>s.dayId==='d1').exercises.find(e=>e.slotId===row.slotId);
        assert.equal(r.sets,3);assert.equal(r.prescription.restSeconds,165);assert.deepEqual(copy.weeks.slice(1),p.weeks.slice(1));assert.deepEqual(w.plans.find(p=>p.id==='source'),source);assert.deepEqual(w.history,origin.history);
        const recipe=await restoreSavedConstruction(copy,EXERCISES);assert.equal(recipe.status,'saved_construction_ready');
        for(const operation of ['optimize','refresh']){
            const rr=await reviewPlanOperation(w,{operation,expectedWorkspaceRevision:w.revision,sourcePlanId:copy.id,expectedPlanRevision:copy.revision,targetPolicyVersion:copy.policyVersion,construction:recipe.construction,scopeWeekIds:copy.weeks.map(w=>w.id),recordConstructionRecipe:true});
            assert.ok(['operation_unchanged','operation_review'].includes(rr.status),JSON.stringify({operation,reason:rr.reason,detail:rr.detail,retention:rr.retentionAttempt}).slice(0,3000));
            if(rr.status==='operation_review')assert.deepEqual(rr.proposal.plan.weeks[0].sessions.find(s=>s.dayId==='d1').exercises.find(e=>e.slotId===row.slotId),r);
        }
        console.log('M3E_DUPLICATE_REST_DOSE',JSON.stringify({order,sets:3,rest:165,sourceUnchanged:true,otherWeeksUnchanged:true,optimize:true,refresh:true}));
    }
    }
});


test('initial individual percentage review accepts explicitly confirmed deferred stock and issues exact working sets',async()=>{
    const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
    const {reviewPlanOperation,applyPlanOperation,fingerprint}=await import('./plan-operations.mjs');
    const {reviewGymRegistryUpdate,applyGymRegistryUpdate}=await import('./gym-registry.mjs');
    const {createBrowserTrainingController}=await import('./browser-training-controller.mjs');
    const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
    const {restoreWorkout,workoutReceipts}=await import('./session-runtime.mjs');
    const q=editBuilderTopology({...choices,name:'Deferred stock GZCLP',operation:'create_program',goal:'manual',experience:'intermediate',volumeApproach:'balanced',
        minutes:120,barbellCap:2,automaticPairing:'none',strengthStyle:'straight_curve',includeWarmups:false,allowTricepsOnLower:false,
        equipment:['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','bands'],
        musclePriorities:{},excludedExerciseIds:[],anchors:[],phases:[{phase:'hypertrophy_accumulation',weeks:3}]},'gzclp',4);
    const n=normalizeBuilderChoices(q);assert.equal(n.status,'builder_ready',n.reason);
    let w={revision:0,plans:[],history:[]};
    const created=await reviewPlanOperation(w,{operation:'create_program',expectedWorkspaceRevision:0,targetPolicyVersion:'rewrite-v1',newPlanId:'deferred-gzclp',preferences:n.preferences,
        construction:{kind:'automatic',preferences:n.preferences,input:{...n.input,catalog:EXERCISES}},calendar:n.calendar,recordConstructionRecipe:true});
    assert.equal(created.status,'operation_review',JSON.stringify({reason:created.reason,detail:created.detail}).slice(0,4000));
    w=(await applyPlanOperation(w,created,{accepted:true,fingerprint:created.approvalFingerprint})).workspace;
    const plan=w.plans[0],day=plan.weeks[0].sessions[0],slot=day.exercises.find(e=>e.exerciseId==='rdl').slotId;
    const inventory={kind:'exact',unit:'lb',loads:[40,50,75,100,105]},deferred={kind:'deferred',scope:'rdl-bar',unit:'lb',minimum:40,maximum:200};
    const gym={id:'g',label:'Synthetic partial stock',active:true,equipment:q.equipment,
        stocks:[{id:'exact',label:'Known',inventory},{id:'deferred',label:'Confirm RDL stock',inventory:deferred}],
        movements:[...new Set(day.exercises.map(e=>e.exerciseId))].map(exerciseId=>({exerciseId,defaultId:'A',
            variants:[{id:'A',label:'A',active:true,stockId:exerciseId==='rdl'?'deferred':'exact',attachments:['none'],defaultAttachmentId:'none'}]}))};
    const grq={operationId:'deferred-gym',expectedWorkspaceRevision:w.revision,expectedRegistryRevision:0,defaultGymId:'g',gyms:[gym]},gr=await reviewGymRegistryUpdate(w,grq);
    assert.equal(gr.status,'gym_registry_review',JSON.stringify(gr));w=(await applyGymRegistryUpdate(w,{request:grq,review:gr,approval:{accepted:true,fingerprint:gr.approvalFingerprint}})).workspace;
    const original=structuredClone(w),store={read:async()=>structuredClone(w),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==w.revision||expected.fingerprint!==await fingerprint(w))return false;w=structuredClone(next);return true;
    }};
    let serial=0,elapsedMs=0;
    const screen=createTrainingScreenSession(createBrowserTrainingController(store),{today:()=> '2026-12-01',clock:()=>({timebaseId:'deferred-gz',elapsedMs,wallMs:Date.UTC(2026,11,1,15)+elapsedMs}),newId:()=> 'deferred-gz-'+(++serial)});
    assert.equal((await screen.read()).status,'training_screen_ready');
    const options=await screen.readInitialPercentageOptions({workspaceRevision:w.revision});
    assert.equal(options.status,'initial_percentage_options_ready');
    const missing=options.scopes.find(x=>x.slotId===slot);assert.equal(missing.bindings[0].deferredStock,true);assert.equal(missing.bindings[0].requiresStockConfirmation,true);
    const args={workspaceRevision:w.revision,scopeId:missing.id,gymId:'g',equipmentInstanceId:'A',attachmentId:'none',load:100};
    assert.equal((await screen.reviewInitialPercentageBasis(args)).reason,'EXACT_PERCENTAGE_STOCK_REQUIRED');
    assert.equal((await screen.reviewInitialPercentageBasis({...args,manualInventory:{kind:'exact',unit:'kg',loads:[100]}})).reason,'EXACT_PERCENTAGE_STOCK_REQUIRED');
    assert.equal((await screen.reviewInitialPercentageBasis({...args,manualInventory:{kind:'exact',unit:'lb',loads:[250]}})).reason,'EXACT_PERCENTAGE_STOCK_REQUIRED');
    const reviewed=await screen.reviewInitialPercentageBasis({...args,manualInventory:inventory});
    assert.equal(reviewed.status,'operation_review',JSON.stringify({reason:reviewed.reason,detail:reviewed.detail}).slice(0,4000));
    assert.equal(reviewed.initialPercentageForecast.deferredStock,true);assert.equal(reviewed.initialPercentageForecast.requiresWorkoutStockConfirmation,true);
    assert.deepEqual(reviewed.initialPercentageForecast.forecasts[0].targets.map(t=>[t.load,t.reps]),[[100,10],[100,10],[100,10]]);
    assert.deepEqual(w,original);
    assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:reviewed.approvalFingerprint})).status,'transaction_committed');
    const bench=day.exercises.find(e=>e.prescription.percentageProtocol?.tier==='t1');
    const remaining=await screen.readInitialPercentageOptions({workspaceRevision:w.revision}),main=remaining.scopes.find(x=>x.slotId===bench.slotId);
    assert.ok(main);const primary=await screen.reviewInitialPercentageBasis({workspaceRevision:w.revision,scopeId:main.id,gymId:'g',equipmentInstanceId:'A',attachmentId:'none',load:100});
    assert.equal(primary.status,'operation_review',JSON.stringify(primary).slice(0,2000));assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:primary.approvalFingerprint})).status,'transaction_committed');
    const before=structuredClone(w),unconfirmed=await screen.reviewStart({workspaceRevision:w.revision,calibrations:[]});
    assert.notEqual(unconfirmed.status,'workout_start_review');
    const selections=[{slotId:slot,gymId:'g',equipmentInstanceId:'A',attachmentId:'none',manualInventory:inventory}];
    const preview=await screen.reviewStart({workspaceRevision:w.revision,calibrations:[],selections});
    assert.equal(preview.status,'workout_start_review',JSON.stringify({reason:preview.reason,detail:preview.detail}).slice(0,4000));
    assert.deepEqual(w,before);assert.equal((await screen.acceptStart()).status,'training_ready');
    for(const row of w.activeWorkout.rows){elapsedMs+=1000;const r=await screen.event({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,type:'complete',rowId:row.id,actual:{load:row.target.load??40,reps:row.target.reps,rir:row.target.rir,unit:row.target.unit}});assert.equal(r.status,'training_ready',JSON.stringify({reason:r.reason,detail:r.detail}).slice(0,2000));}
    elapsedMs+=1000;assert.equal((await screen.event({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,type:'finish'})).status,'training_ready');
    const finished=w.finishedWorkouts[0],cold=restoreWorkout(JSON.parse(JSON.stringify(finished)));assert.deepEqual(cold.state,finished);assert.deepEqual(workoutReceipts(cold.state).receipts,w.coachingReceipts);
    assert.deepEqual(w.gymRegistry,original.gymRegistry);assert.deepEqual(w.history,original.history);
    assert.equal(w.plans[0].trainingMaxBases.length,2);
    console.log('M3E_DEFERRED_PERCENTAGE_BASIS',JSON.stringify({explicitStock:true,wrongUnitRefused:true,ceilingRefused:true,unconfirmedStartRefused:true,threeT2Sets:true,todayOnly:true,registryUnchanged:true,coldReplay:true}));
});


test('named Strength Full Body uses actual three-day strength anchors and accessory construction',async()=>{
    const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
    const {planAutomaticCycle,compileAutomaticIntent}=await import('./automatic-intent.mjs');
    const {reviewPlanOperation,applyPlanOperation}=await import('./plan-operations.mjs');
    const {calendarToday}=await import('./training-calendar.mjs');
    const {startScheduledWorkout,applyScheduledWorkoutEvent}=await import('./scheduled-workout.mjs');
    const {restoreWorkout,workoutReceipts}=await import('./session-runtime.mjs');
    const q=editBuilderTopology({...choices,name:'Strength Full Body fixture',operation:'create_program',goal:'manual',experience:'intermediate',volumeApproach:'balanced',
        minutes:120,barbellCap:2,automaticPairing:'none',strengthStyle:'straight_curve',includeWarmups:false,allowTricepsOnLower:false,
        equipment:['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','bands'],
        musclePriorities:{},excludedExerciseIds:['conventional_deadlift','barbell_ohp'],anchors:[],phases:[{phase:'hypertrophy_accumulation',weeks:2}]},'strength_fb',3);
    const before=structuredClone(q),n=normalizeBuilderChoices(q);assert.equal(n.status,'builder_ready',n.reason);
    assert.equal(q.anchors.length,6);assert.deepEqual(n.input.days.map(d=>d.intent),['strength_full','strength_full','strength_full']);
    assert.equal(normalizeBuilderChoices({...q,anchors:q.anchors.slice(1)}).reason,'STRENGTH_FULL_BODY_ANCHORS_REQUIRED');
    const input={...n.input,catalog:EXERCISES};
    assert.equal(compileAutomaticIntent({...input,phases:input.phases.map(p=>({...p,anchors:[]}))}).reason,'STRENGTH_FULL_BODY_ANCHORS_REQUIRED');
    const built=planAutomaticCycle(input);assert.equal(built.status,'cycle_constructed_for_review',JSON.stringify({reason:built.reason,detail:built.detail}).slice(0,12000));
    const weeks=built.proposal.weeks;assert.equal(weeks.length,2);
    for(const wk of weeks){
        assert.equal(wk.audit.status,'pass');assert.ok(wk.audit.days.every(d=>d.seconds<=7200));
        for(const day of wk.sessions){
            assert.deepEqual(day.exercises.filter(e=>e.prescription.role.endsWith('_strength')).map(e=>[e.exerciseId,e.sets,e.prescription.role]).sort(),
                q.anchors.filter(a=>a.dayId===day.dayId).map(a=>[a.exerciseId,a.sets,a.role]).sort());
            assert.ok(day.exercises.some(e=>e.prescription.role.startsWith('hypertrophy_')));
            assert.ok(day.exercises.every(e=>e.sets>=2&&!q.excludedExerciseIds.includes(e.exerciseId)));
        }
    }
    let w={revision:0,plans:[],history:[]};
    const review=await reviewPlanOperation(w,{operation:'create_program',expectedWorkspaceRevision:0,targetPolicyVersion:'rewrite-v1',newPlanId:'strength-fb',preferences:n.preferences,
        construction:{kind:'automatic',preferences:n.preferences,input},calendar:n.calendar,recordConstructionRecipe:true});
    assert.equal(review.status,'operation_review',JSON.stringify({reason:review.reason,detail:review.detail}).slice(0,4000));
    const applied=await applyPlanOperation(w,review,{accepted:true,fingerprint:review.approvalFingerprint});assert.equal(applied.status,'operation_applied_for_persistence');w=applied.workspace;
    const planned=structuredClone(w.plans[0].weeks.map(w=>w.sessions));let sets=0,receipts=0;
    for(let i=0;i<6;i++){
        const plan=w.plans[0],today=new Date(Date.UTC(2026,11,1+Math.floor(i/3)*7+[0,2,4][i%3])).toISOString().slice(0,10),day=planned[Math.floor(i/3)][i%3];
        const start=startScheduledWorkout(w,{expectedWorkspaceRevision:w.revision,expectedPlanRevision:plan.revision,planId:plan.id,workoutId:'strength-fb-'+i,
            sessionId:calendarToday(plan,today).next.id,today,issuedAt:Date.parse(today+'T15:00Z'),
            equipment:day.exercises.map(e=>({slotId:e.slotId,gymId:'synthetic',equipmentInstanceId:e.exerciseId,attachmentId:'none',
                inventory:{kind:'grid',unit:'lb',minimum:5,maximum:200,increment:2.5},calibrationLoad:40}))});
        assert.equal(start.status,'training_ready',JSON.stringify({reason:start.reason,detail:start.detail}).slice(0,5000));w=start.workspace;
        const act=(type,extra={})=>{const active=w.activeWorkout,out=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today,event:{id:active.workoutId+':'+(active.revision+1),type,workoutId:active.workoutId,expectedRevision:active.revision,at:active.lastEventAt+1000,...extra}});assert.equal(out.status,'training_ready',out.reason);w=out.workspace;};
        for(const row of w.activeWorkout.rows){act('complete',{rowId:row.id,actual:{load:row.target.load,reps:row.target.reps,rir:row.target.rir,unit:row.target.unit}});if(row.kind==='working')sets++;}
        act('finish');const finished=w.finishedWorkouts.at(-1),cold=restoreWorkout(JSON.parse(JSON.stringify(finished)));assert.deepEqual(cold.state,finished);
        const derived=workoutReceipts(cold.state);assert.equal(derived.status,'receipts_ready');assert.deepEqual(w.coachingReceipts.filter(r=>r.workoutId===finished.workoutId),derived.receipts);receipts+=derived.receipts.length;
    }
    assert.equal(sets,weeks.reduce((n,w)=>n+w.audit.workingSets,0));assert.equal(w.finishedWorkouts.length,6);assert.deepEqual(w.plans[0].weeks.map(w=>w.sessions),planned);assert.deepEqual(q,before);
    console.log('M3E_NAMED_STRENGTH_FULL_BODY',JSON.stringify({workouts:6,sets,receipts,weeklySets:weeks.map(w=>w.audit.workingSets),sixAnchors:true,accessoryVolume:true,noForcedDeadlift:true,stableSplit:true,coldReplay:true}));
});


test('explicit logical percentage stock starts a named Rippler workout without gym or movement registration',async()=>{
    const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
    const {reviewPlanOperation,applyPlanOperation,fingerprint}=await import('./plan-operations.mjs');
    const {reviewGymRegistryUpdate,applyGymRegistryUpdate}=await import('./gym-registry.mjs');
    const {createBrowserTrainingController}=await import('./browser-training-controller.mjs');
    const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
    const {restoreWorkout,workoutReceipts}=await import('./session-runtime.mjs');
    const q=editBuilderTopology({...choices,name:'Logical Rippler',operation:'create_program',goal:'manual',experience:'intermediate',volumeApproach:'balanced',
        minutes:120,barbellCap:2,automaticPairing:'none',strengthStyle:'straight_curve',includeWarmups:false,allowTricepsOnLower:false,
        equipment:['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','bands'],
        musclePriorities:{},excludedExerciseIds:[],anchors:[],phases:[{phase:'hypertrophy_accumulation',weeks:3}]},'rippler',4);
    const n=normalizeBuilderChoices(q);assert.equal(n.status,'builder_ready',n.reason);
    const inventory={kind:'exact',unit:'lb',loads:Array.from({length:31},(_,i)=>40+i*5)};
    for(const partial of [false,true]){
        let w={revision:0,plans:[],history:[]};
        const created=await reviewPlanOperation(w,{operation:'create_program',expectedWorkspaceRevision:0,targetPolicyVersion:'rewrite-v1',newPlanId:'logical-rippler',preferences:n.preferences,
            construction:{kind:'automatic',preferences:n.preferences,input:{...n.input,catalog:EXERCISES}},calendar:n.calendar,recordConstructionRecipe:true});
        assert.equal(created.status,'operation_review',JSON.stringify({reason:created.reason,detail:created.detail}).slice(0,4000));
        w=(await applyPlanOperation(w,created,{accepted:true,fingerprint:created.approvalFingerprint})).workspace;
        const day=w.plans[0].weeks[0].sessions[0],percent=day.exercises.filter(e=>e.prescription.percentageProtocol);
        assert.equal(percent.length,2);
        if(partial){
            const gym={id:'home',label:'Synthetic partial gym',active:true,equipment:q.equipment,
                stocks:[{id:'exact',label:'Known',inventory}],
                movements:[{exerciseId:'back_squat',defaultId:'A',variants:[{id:'A',label:'A',active:true,stockId:'exact',attachments:['none'],defaultAttachmentId:'none'}]}]};
            const rq={operationId:'partial',expectedWorkspaceRevision:w.revision,expectedRegistryRevision:0,defaultGymId:'home',gyms:[gym]},gr=await reviewGymRegistryUpdate(w,rq);
            assert.equal(gr.status,'gym_registry_review',JSON.stringify(gr));w=(await applyGymRegistryUpdate(w,{request:rq,review:gr,approval:{accepted:true,fingerprint:gr.approvalFingerprint}})).workspace;
        }
        const original=structuredClone(w),store={read:async()=>structuredClone(w),compareAndSwap:async(expected,next)=>{
            if(expected.revision!==w.revision||expected.fingerprint!==await fingerprint(w))return false;w=structuredClone(next);return true;
        }};
        let serial=0,elapsedMs=0;
        const screen=createTrainingScreenSession(createBrowserTrainingController(store),{today:()=> '2026-12-01',clock:()=>({timebaseId:'logical-rippler',elapsedMs,wallMs:Date.UTC(2026,11,1,15)+elapsedMs}),newId:()=> 'logical-rippler-'+(++serial)});
        assert.equal((await screen.read()).status,'training_screen_ready');
        const selections=[];
        for(const e of percent){
            const options=await screen.readInitialPercentageOptions({workspaceRevision:w.revision}),scope=options.scopes.find(x=>x.slotId===e.slotId),b=scope.bindings[0];
            assert.ok(b);const logical=!partial||e.exerciseId==='rdl';assert.equal(b.logicalPercentageStock===true,logical);
            const args={workspaceRevision:w.revision,scopeId:scope.id,gymId:b.gymId,equipmentInstanceId:b.equipmentInstanceId,attachmentId:b.attachmentId,load:100};
            if(logical){
                assert.equal((await screen.reviewInitialPercentageBasis(args)).reason,'EXACT_PERCENTAGE_STOCK_REQUIRED');
                assert.equal((await screen.reviewInitialPercentageBasis({...args,gymId:'unconfigured-training-v1:other',manualInventory:inventory})).reason,'EXACT_PERCENTAGE_STOCK_REQUIRED');
            }
            const before=structuredClone(w),review=await screen.reviewInitialPercentageBasis({...args,...(logical?{manualInventory:inventory}:{})});
            assert.equal(review.status,'operation_review',JSON.stringify({partial,reason:review.reason,detail:review.detail}).slice(0,4000));
            assert.equal(review.initialPercentageForecast.logicalPercentageStock===true,logical);
            assert.equal(review.initialPercentageForecast.forecasts.length,3);
            assert.deepEqual(w,before);
            assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:review.approvalFingerprint})).status,'transaction_committed');
            selections.push({slotId:e.slotId,gymId:b.gymId,equipmentInstanceId:b.equipmentInstanceId,attachmentId:b.attachmentId,...(logical?{manualInventory:inventory}:{})});
        }
        assert.equal(w.plans[0].trainingMaxBases.length,2);
        const before=structuredClone(w);
        const refused=await screen.reviewStart({workspaceRevision:w.revision,calibrations:[]});
        assert.notEqual(refused.status,'workout_start_review');
        const preview=await screen.reviewStart({workspaceRevision:w.revision,calibrations:[],selections});
        assert.equal(preview.status,'workout_start_review',JSON.stringify({partial,reason:preview.reason,detail:preview.detail}).slice(0,4000));
        assert.deepEqual(w,before);assert.equal((await screen.acceptStart()).status,'training_ready');
        for(const row of w.activeWorkout.rows){elapsedMs+=1000;const result=await screen.event({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,type:'complete',rowId:row.id,actual:{load:row.target.load??40,reps:row.target.reps,rir:row.target.rir,unit:row.target.unit}});assert.equal(result.status,'training_ready',JSON.stringify({reason:result.reason,detail:result.detail}).slice(0,2000));}
        elapsedMs+=1000;assert.equal((await screen.event({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,type:'finish'})).status,'training_ready');
        const receipts=w.coachingReceipts.filter(r=>r.percentageProtocol);
        assert.equal(receipts.length,2);assert.equal(receipts.reduce((n,r)=>n+r.sets.length,0),8);
        for(const r of receipts){
            const logical=!partial||r.identity.exerciseId==='rdl';
            assert.equal(r.logicalPercentageStock===true,logical);
            assert.ok(r.sets.every(s=>s.load===s.issuedLoad&&(s.recordIneligible===true)===logical));
        }
        const finished=w.finishedWorkouts[0],cold=restoreWorkout(JSON.parse(JSON.stringify(finished)));assert.deepEqual(cold.state,finished);assert.deepEqual(workoutReceipts(cold.state).receipts,w.coachingReceipts);
        assert.deepEqual(w.gymRegistry,original.gymRegistry);assert.deepEqual(w.history,original.history);
        console.log('M3E_LOGICAL_PERCENTAGE_ISSUANCE',JSON.stringify({partial,registeredBases:2,workingProtocolSets:8,explicitStock:true,unconfirmedRefused:true,wrongScopeRefused:true,physicalPRExcluded:true,registryUnchanged:true,coldReplay:true}));
    }
});


test('logical GZCLP renews both tiers from actual completed work without gym registration',async()=>{
    const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
    const {planAutomaticCycle,compileAutomaticIntent}=await import('./automatic-intent.mjs');
    const {reviewPlanOperation,applyPlanOperation}=await import('./plan-operations.mjs');
    const {reviewGymBinding,reviewUnconfiguredWorkoutBinding}=await import('./gym-registry.mjs');
    const {createBrowserTrainingController}=await import('./browser-training-controller.mjs');
    const {calendarToday}=await import('./training-calendar.mjs');
    const {startScheduledWorkout,applyScheduledWorkoutEvent}=await import('./scheduled-workout.mjs');
    const {restoreWorkout,workoutReceipts}=await import('./session-runtime.mjs');
    const {compilePercentagePrescription}=await import('./percentage-prescription.mjs');
    const q0=editBuilderTopology({...choices,name:'Named GZCLP',operation:'create_cycle',goal:'manual',experience:'intermediate',volumeApproach:'balanced',
        minutes:120,barbellCap:2,automaticPairing:'none',strengthStyle:'straight_curve',includeWarmups:false,allowTricepsOnLower:false,
        equipment:['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','bands'],
        musclePriorities:{},excludedExerciseIds:[],anchors:[],phases:[{phase:'hypertrophy_accumulation',weeks:3}]},'gzclp',4);
    const q={...q0,phases:Array.from({length:2},()=>({...q0.phases[0]})),
        anchors:q0.anchors.map(a=>({...a,percentageStages:a.dayId==='d1'?[1,2]:[1,1]}))};
    const original=structuredClone(q),n=normalizeBuilderChoices(q);assert.equal(n.status,'builder_ready',n.reason);
    assert.equal(q.anchors.length,8);assert.deepEqual(n.input.days.map(d=>d.intent),['squat_focus','bench_focus','deadlift_focus','press_focus']);
    assert.equal(normalizeBuilderChoices({...q,anchors:q.anchors.slice(1)}).reason,'GZCLP_COMPLETE_TIERED_ANCHORS_REQUIRED');
    const input={...n.input,catalog:EXERCISES};
    assert.equal(compileAutomaticIntent({...input,phases:input.phases.map(p=>({...p,anchors:p.anchors.slice(1)}))}).reason,'GZCLP_COMPLETE_TIERED_ANCHORS_REQUIRED');
    const constructed=planAutomaticCycle(input);
    assert.equal(constructed.status,'cycle_constructed_for_review',JSON.stringify({reason:constructed.reason,detail:constructed.detail}).slice(0,12000));
    const weeks=constructed.proposal.weeks;assert.equal(weeks.length,2);
    for(const wk of weeks){
        assert.equal(wk.audit.status,'pass');assert.ok(wk.audit.days.every(d=>d.seconds<=7200));
        for(const d of wk.sessions){
            const mains=d.exercises.filter(e=>e.prescription.percentageProtocol);
            assert.equal(mains.length,2);assert.deepEqual(mains.map(e=>e.prescription.percentageProtocol.tier).sort(),['t1','t2']);
            assert.ok(d.exercises.some(e=>!e.prescription.percentageProtocol));
            for(const e of mains){
                const p=e.prescription.percentageProtocol;
                assert.deepEqual(p,compilePercentagePrescription({scheme:'gzclp',tier:p.tier,stage:p.stage,blockId:wk.blockId,week:1,weeks:1,phase:wk.phase}));
                assert.equal(e.sets,p.rows.length);
            }
        }
    }
    let w={revision:0,plans:[],history:[]};const planId='named-gzclp',inventory={kind:'exact',unit:'lb',loads:Array.from({length:100},(_,i)=>75+i*.5)};
    const apply=async r=>{assert.equal(r.status,'operation_review',JSON.stringify({reason:r.reason,detail:r.detail}).slice(0,9000));const a=await applyPlanOperation(w,r,{accepted:true,fingerprint:r.approvalFingerprint});assert.equal(a.status,'operation_applied_for_persistence',a.reason);w=a.workspace;};
    await apply(await reviewPlanOperation(w,{operation:'create_cycle',expectedWorkspaceRevision:0,targetPolicyVersion:'rewrite-v1',newPlanId:planId,preferences:n.preferences,
        construction:{kind:'automatic',preferences:n.preferences,input},calendar:n.calendar,recordConstructionRecipe:true}));
    const controller=createBrowserTrainingController({read:async()=>structuredClone(w),compareAndSwap:async()=>{throw Error('READ_ONLY_REVIEW_MUST_NOT_WRITE');}});
    const identity=a=>({exerciseId:a.exerciseId,slotId:a.dayId+':'+a.exerciseId,gymId:'unconfigured-training-v1',equipmentInstanceId:'unconfigured:'+a.exerciseId,attachmentId:'not-recorded'});
    const planned=structuredClone(w.plans[0].weeks.map(w=>w.sessions));let sets=0,percentageSets=0,receipts=0,advances=[];
    for(let block=0;block<2;block++){
        const asOf=Date.UTC(2026,11,1+block*7,12),previousReceipts=structuredClone(w.coachingReceipts??[]);
        for(const anchor of q.anchors){
            const id=identity(anchor),request={operation:'configure_training_max',sourcePlanId:planId,expectedWorkspaceRevision:w.revision,expectedPlanRevision:w.plans[0].revision,targetPolicyVersion:'rewrite-v1',trainingMax:{action:block===0?'initialize':'advance',identity:id,blockId:'block'+block,revision:'basis-'+block+'-'+id.slotId,asOf,unit:'lb',inventory,...(block===0?{load:100}:{predecessorBlockId:'block0',increment:1})}};
            const opts=await controller.readInitialPercentageOptions({workspaceRevision:w.revision,planId});
            const scopes=block?opts.protocolAdvanceScopes:opts.scopes,scope=scopes.find(s=>s.slotId===id.slotId&&s.blockId==='block'+block);
            assert.ok(scope,JSON.stringify({block,id,opts}).slice(0,3000));assert.equal(scope.bindings[0].logicalPercentageStock,true);
            if(block){
                const bad=await reviewPlanOperation(w,{...request,trainingMax:{...request.trainingMax,inventory:{...inventory,loads:inventory.loads.slice(1)}}});
                assert.equal(bad.status,'operation_unresolved');assert.ok(JSON.stringify(bad).includes('LOGICAL_RENEWAL_EXACT_COMPARABLE_STOCK_REQUIRED'));
            }
            const review=await controller.reviewInitialPercentageBasis({workspaceRevision:w.revision,planId,scopeId:scope.id,gymId:id.gymId,
                equipmentInstanceId:id.equipmentInstanceId,attachmentId:id.attachmentId,load:block?1:100,asOf,basisRevision:'basis-'+block+'-'+id.slotId,
                mode:block?'protocol_advance':'initialize',manualInventory:inventory});
            assert.equal(review.initialPercentageForecast?.logicalPercentageStock,true,JSON.stringify({reason:review.reason,detail:review.detail}).slice(0,3000));
            await apply(review);
            const basis=w.plans[0].trainingMaxBases.find(b=>b.blockId==='block'+block&&b.identity.slotId===id.slotId);
            assert.ok(basis);assert.equal(basis.sharedGroup,undefined);
            if(block){assert.equal(basis.load,anchor.dayId==='d1'?100:100.5);advances.push({slot:id.slotId,tier:anchor.percentage.tier,stage:anchor.percentageStages[1],load:basis.load});}
        }
        assert.deepEqual(w.coachingReceipts??[],previousReceipts);
        for(let dayIndex=0;dayIndex<4;dayIndex++){
            const today=new Date(Date.UTC(2026,11,1+block*7+[0,2,4,6][dayIndex])).toISOString().slice(0,10),plan=w.plans[0],day=planned[block][dayIndex],issuedAt=Date.parse(today+'T15:00Z');
            const issue=startScheduledWorkout(w,{expectedWorkspaceRevision:w.revision,expectedPlanRevision:plan.revision,planId,sessionId:calendarToday(plan,today).next.id,workoutId:'gzclp-'+block+'-'+dayIndex,today,issuedAt,
                equipment:day.exercises.map(e=>e.prescription.percentageProtocol?reviewGymBinding(w,{...identity({dayId:day.dayId,exerciseId:e.exerciseId}),manualInventory:inventory}).binding:reviewUnconfiguredWorkoutBinding(w,{slotId:e.slotId,exerciseId:e.exerciseId}).binding)});
            assert.equal(issue.status,'training_ready',JSON.stringify({reason:issue.reason,detail:issue.detail}).slice(0,6000));w=issue.workspace;
            const main=w.activeWorkout.rows.filter(r=>r.kind==='working'&&day.exercises.some(e=>e.slotId===r.identity.slotId&&e.prescription.percentageProtocol));
            assert.equal(main.length,block===1&&dayIndex===0?9:8);percentageSets+=main.length;
            const act=(type,extra={})=>{const active=w.activeWorkout,out=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today,event:{id:active.workoutId+':'+(active.revision+1),type,workoutId:active.workoutId,expectedRevision:active.revision,at:active.lastEventAt+1000,...extra}});assert.equal(out.status,'training_ready',out.reason);w=out.workspace;};
            for(const r of w.activeWorkout.rows){
                const e=day.exercises.find(e=>e.slotId===r.identity.slotId),p=e.prescription.percentageProtocol;
                if(p){const basis=plan.trainingMaxBases.find(b=>b.blockId==='block'+block&&b.identity.slotId===r.identity.slotId);assert.equal(r.target.load,basis.load);}
                const miss=p&&block===0&&dayIndex===0&&r.position===e.sets;
                act('complete',{rowId:r.id,actual:{load:r.target.load??40,reps:miss?r.target.reps-1:r.target.reps+(p?2:0),rir:miss?0:r.target.rir,unit:r.target.unit}});
                if(r.kind==='working')sets++;
            }
            act('finish');const finished=w.finishedWorkouts.at(-1),cold=restoreWorkout(JSON.parse(JSON.stringify(finished)));assert.deepEqual(cold.state,finished);
            const derived=workoutReceipts(cold.state);assert.equal(derived.status,'receipts_ready');assert.deepEqual(w.coachingReceipts.filter(r=>r.workoutId===finished.workoutId),derived.receipts);receipts+=derived.receipts.length;
        }
    }
    assert.equal(percentageSets,65);assert.equal(w.finishedWorkouts.length,8);assert.deepEqual(w.plans[0].weeks.map(w=>w.sessions),planned);assert.deepEqual(q,original);
    assert.equal(w.gymRegistry,undefined);assert.ok(w.coachingReceipts.filter(r=>r.percentageProtocol).every(r=>r.logicalPercentageStock&&r.sets.every(s=>s.recordIneligible)));
    console.log('M3E_LOGICAL_GZCLP_RENEWAL',JSON.stringify({workouts:8,sets,percentageSets,receipts,weeklySets:weeks.map(w=>w.audit.workingSets),advances,independentBases:true,exactLoads:true,coldReplay:true}));
});



test('logical Rippler and J&T renew both tiers through two complete real blocks',async()=>{
    const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
    const {planAutomaticCycle,compileAutomaticIntent}=await import('./automatic-intent.mjs');
    const {reviewPlanOperation,applyPlanOperation}=await import('./plan-operations.mjs');
    const {reviewGymBinding,reviewUnconfiguredWorkoutBinding}=await import('./gym-registry.mjs');
    const {createBrowserTrainingController}=await import('./browser-training-controller.mjs');
    const {calendarToday}=await import('./training-calendar.mjs');
    const {startScheduledWorkout,applyScheduledWorkoutEvent}=await import('./scheduled-workout.mjs');
    const {restoreWorkout,workoutReceipts}=await import('./session-runtime.mjs');
    const {compilePercentagePrescription}=await import('./percentage-prescription.mjs');
    const {reviewPercentageLoading}=await import('./strength-loading.mjs');
    for(const scheme of ['rippler','jt']){
        const q0=editBuilderTopology({...choices,name:'Named '+scheme,operation:'create_cycle',goal:'manual',experience:'intermediate',volumeApproach:'balanced',
            minutes:120,barbellCap:2,automaticPairing:'none',strengthStyle:'straight_curve',includeWarmups:false,allowTricepsOnLower:false,
            equipment:['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','bands'],
            musclePriorities:{},excludedExerciseIds:[],anchors:[],phases:[{phase:'hypertrophy_accumulation',weeks:3}]},scheme,4);
        const q={...q0,phases:[q0.phases[0],{...q0.phases[0]}]},before=structuredClone(q),n=normalizeBuilderChoices(q);
        assert.equal(n.status,'builder_ready',n.reason);assert.equal(q.anchors.length,8);
        assert.deepEqual(n.input.days.map(d=>d.intent),['squat_focus','bench_focus','deadlift_focus','press_focus']);
        assert.equal(normalizeBuilderChoices({...q,anchors:q.anchors.slice(1)}).reason,'TIERED_WAVE_COMPLETE_ANCHORS_REQUIRED');
        const input={...n.input,catalog:EXERCISES};
        assert.equal(compileAutomaticIntent({...input,phases:input.phases.map(p=>({...p,anchors:p.anchors.slice(1)}))}).reason,'TIERED_WAVE_COMPLETE_ANCHORS_REQUIRED');
        const result=planAutomaticCycle(input);
        assert.equal(result.status,'cycle_constructed_for_review',JSON.stringify({scheme,reason:result.reason,detail:result.detail}).slice(0,12000));
        const weeks=result.proposal.weeks;assert.equal(weeks.length,6);
        for(const w of weeks){
            assert.equal(w.audit.status,'pass');assert.ok(w.audit.days.every(d=>d.seconds<=7200));
            for(const d of w.sessions){
                const mains=d.exercises.filter(e=>e.prescription.percentageProtocol);
                assert.equal(mains.length,2);
                assert.deepEqual(mains.map(e=>e.prescription.percentageProtocol.tier).sort(),['t1','t2']);
                for(const e of mains){
                    const p=e.prescription.percentageProtocol;
                    assert.deepEqual(p,compilePercentagePrescription({scheme,tier:p.tier,blockId:w.blockId,week:w.weekInBlock,weeks:3,phase:w.phase}));
                    assert.equal(e.sets,p.rows.length);
                }
            }
        }
        let w={revision:0,plans:[],history:[]};const planId='named-'+scheme,inventory={kind:'exact',unit:'lb',loads:Array.from({length:100},(_,i)=>55+i*.5)};
        const apply=async r=>{assert.equal(r.status,'operation_review',JSON.stringify({reason:r.reason,detail:r.detail}).slice(0,9000));const a=await applyPlanOperation(w,r,{accepted:true,fingerprint:r.approvalFingerprint});assert.equal(a.status,'operation_applied_for_persistence',a.reason);w=a.workspace;};
        await apply(await reviewPlanOperation(w,{operation:'create_cycle',expectedWorkspaceRevision:0,targetPolicyVersion:'rewrite-v1',newPlanId:planId,preferences:n.preferences,
            construction:{kind:'automatic',preferences:n.preferences,input},calendar:n.calendar,recordConstructionRecipe:true}));
        const controller=createBrowserTrainingController({read:async()=>structuredClone(w),compareAndSwap:async()=>{throw Error('READ_ONLY_REVIEW_MUST_NOT_WRITE');}});
        const identity=a=>({exerciseId:a.exerciseId,slotId:a.dayId+':'+a.exerciseId,gymId:'unconfigured-training-v1',equipmentInstanceId:'unconfigured:'+a.exerciseId,attachmentId:'not-recorded'});
        const planned=structuredClone(w.plans[0].weeks.map(w=>w.sessions));let sets=0,percentageSets=0,receipts=0,advances=[];
        for(let block=0;block<2;block++){
            const asOf=Date.UTC(2026,11,1+block*21,12),previousReceipts=structuredClone(w.coachingReceipts??[]);
            for(const anchor of q.anchors){
                const id=identity(anchor),request={operation:'configure_training_max',sourcePlanId:planId,expectedWorkspaceRevision:w.revision,expectedPlanRevision:w.plans[0].revision,targetPolicyVersion:'rewrite-v1',trainingMax:{action:block===0?'initialize':'advance',identity:id,blockId:'block'+block,revision:'basis-'+block+'-'+id.slotId,asOf,unit:'lb',inventory,...(block===0?{load:100}:{predecessorBlockId:'block0',increment:1})}};
                const opts=await controller.readInitialPercentageOptions({workspaceRevision:w.revision,planId}),scope=(block?opts.protocolAdvanceScopes:opts.scopes).find(s=>s.slotId===id.slotId&&s.blockId==='block'+block);
                assert.ok(scope,JSON.stringify({block,id,opts}).slice(0,3000));assert.equal(scope.bindings[0].logicalPercentageStock,true);
                if(block){
                    const bad=await reviewPlanOperation(w,{...request,trainingMax:{...request.trainingMax,inventory:{...inventory,loads:inventory.loads.slice(1)}}});
                    assert.equal(bad.status,'operation_unresolved');
                }
                const review=await controller.reviewInitialPercentageBasis({workspaceRevision:w.revision,planId,scopeId:scope.id,gymId:id.gymId,
                    equipmentInstanceId:id.equipmentInstanceId,attachmentId:id.attachmentId,load:block?1:100,asOf,basisRevision:'basis-'+block+'-'+id.slotId,
                    mode:block?'protocol_advance':'initialize',manualInventory:inventory});
                assert.equal(review.initialPercentageForecast?.logicalPercentageStock,true,JSON.stringify({reason:review.reason,detail:review.detail}).slice(0,3000));
                await apply(review);
                const basis=w.plans[0].trainingMaxBases.find(b=>b.blockId==='block'+block&&b.identity.slotId===id.slotId);
                assert.ok(basis);assert.equal(basis.sharedGroup,undefined);
                if(block){assert.ok([100,101].includes(basis.load));advances.push({slot:id.slotId,tier:anchor.percentage.tier,load:basis.load});}
            }
            assert.deepEqual(w.coachingReceipts??[],previousReceipts);
            for(let weekIndex=0;weekIndex<3;weekIndex++)for(let dayIndex=0;dayIndex<4;dayIndex++){
                const today=new Date(Date.UTC(2026,11,1+block*21+weekIndex*7+[0,2,4,6][dayIndex])).toISOString().slice(0,10),plan=w.plans[0],day=planned[block*3+weekIndex][dayIndex],issuedAt=Date.parse(today+'T15:00Z');
                const issue=startScheduledWorkout(w,{expectedWorkspaceRevision:w.revision,expectedPlanRevision:plan.revision,planId,sessionId:calendarToday(plan,today).next.id,workoutId:scheme+'-'+block+'-'+weekIndex+'-'+dayIndex,today,issuedAt,
                    equipment:day.exercises.map(e=>e.prescription.percentageProtocol?reviewGymBinding(w,{...identity({dayId:day.dayId,exerciseId:e.exerciseId}),manualInventory:inventory}).binding:reviewUnconfiguredWorkoutBinding(w,{slotId:e.slotId,exerciseId:e.exerciseId}).binding)});
                assert.equal(issue.status,'training_ready',JSON.stringify({scheme,reason:issue.reason,detail:issue.detail}).slice(0,6000));w=issue.workspace;
                const main=w.activeWorkout.rows.filter(r=>r.kind==='working'&&day.exercises.some(e=>e.slotId===r.identity.slotId&&e.prescription.percentageProtocol));
                assert.equal(main.length,scheme==='rippler'?8:9);percentageSets+=main.length;
                for(const r of main){
                    const basis=plan.trainingMaxBases.find(b=>b.blockId==='block'+block&&b.identity.slotId===r.identity.slotId);
                    const protocol=day.exercises.find(e=>e.slotId===r.identity.slotId).prescription.percentageProtocol;
                    const expected=reviewPercentageLoading({basis,inventory,rows:protocol.rows});
                    assert.equal(expected.status,'progression_review');
                    assert.equal(r.target.load,expected.targets[r.position-1].load);
                }
                const act=(type,extra={})=>{const active=w.activeWorkout,out=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today,event:{id:active.workoutId+':'+(active.revision+1),type,workoutId:active.workoutId,expectedRevision:active.revision,at:active.lastEventAt+1000,...extra}});assert.equal(out.status,'training_ready',out.reason);w=out.workspace;};
                for(const r of w.activeWorkout.rows){const percent=main.some(m=>m.id===r.id);act('complete',{rowId:r.id,actual:{load:r.target.load??40,reps:r.target.reps+(percent?2:0),rir:r.target.rir+1,unit:r.target.unit}});if(r.kind==='working')sets++;}
                act('finish');const finished=w.finishedWorkouts.at(-1),cold=restoreWorkout(JSON.parse(JSON.stringify(finished)));assert.deepEqual(cold.state,finished);
                const derived=workoutReceipts(cold.state);assert.equal(derived.status,'receipts_ready');assert.deepEqual(w.coachingReceipts.filter(r=>r.workoutId===finished.workoutId),derived.receipts);receipts+=derived.receipts.length;
            }
        }
        assert.equal(percentageSets,scheme==='rippler'?192:216);assert.equal(w.finishedWorkouts.length,24);
        assert.ok(advances.some(a=>a.tier==='t1'&&a.load>100));assert.ok(advances.some(a=>a.tier==='t2'&&a.load>100));
        assert.deepEqual(w.plans[0].weeks.map(w=>w.sessions),planned);assert.deepEqual(q,before);
        assert.equal(w.gymRegistry,undefined);assert.ok(w.coachingReceipts.filter(r=>r.percentageProtocol).every(r=>r.logicalPercentageStock&&r.sets.every(s=>s.recordIneligible)));
        console.log('M3E_LOGICAL_WAVE_RENEWAL',JSON.stringify({scheme,workouts:24,sets,percentageSets,receipts,weeklySets:weeks.map(w=>w.audit.workingSets),advances,independentBases:true,exactLoads:true,coldReplay:true}));
    }
});



test('named SBD Power executes actual competition lift days at both frequencies',async()=>{
    const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
    const {planAutomaticCycle,compileAutomaticIntent}=await import('./automatic-intent.mjs');
    const {reviewPlanOperation,applyPlanOperation}=await import('./plan-operations.mjs');
    const {calendarToday}=await import('./training-calendar.mjs');
    const {startScheduledWorkout,applyScheduledWorkoutEvent}=await import('./scheduled-workout.mjs');
    const {restoreWorkout,workoutReceipts}=await import('./session-runtime.mjs');
    for(const count of [3,4]){
    const q=editBuilderTopology({...choices,name:'SBD Power fixture',operation:'create_program',goal:'manual',experience:'intermediate',volumeApproach:'balanced',
        minutes:120,barbellCap:2,automaticPairing:'none',strengthStyle:'straight_curve',includeWarmups:false,allowTricepsOnLower:false,
        equipment:['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','bands'],
        musclePriorities:{},excludedExerciseIds:['barbell_ohp'],anchors:[],phases:[{phase:'hypertrophy_accumulation',weeks:2}]},'sbd_power',count);
    const before=structuredClone(q),n=normalizeBuilderChoices(q);assert.equal(n.status,'builder_ready',n.reason);
    assert.equal(q.anchors.length,count);assert.deepEqual(n.input.days.map(d=>d.intent),['squat_focus','bench_focus','deadlift_focus',...(count===4?['upper']:[])]);
    assert.equal(normalizeBuilderChoices({...q,anchors:q.anchors.slice(1)}).reason,'SBD_COMPETITION_ANCHORS_REQUIRED');
    const input={...n.input,catalog:EXERCISES};
    assert.equal(compileAutomaticIntent({...input,phases:input.phases.map(p=>({...p,anchors:[]}))}).reason,'SBD_COMPETITION_ANCHORS_REQUIRED');
    const built=planAutomaticCycle(input);assert.equal(built.status,'cycle_constructed_for_review',JSON.stringify({reason:built.reason,detail:built.detail}).slice(0,12000));
    const weeks=built.proposal.weeks;assert.equal(weeks.length,2);
    for(const wk of weeks){
        assert.equal(wk.audit.status,'pass');assert.ok(wk.audit.days.every(d=>d.seconds<=7200));
        for(const day of wk.sessions){
            assert.deepEqual(day.exercises.filter(e=>e.prescription.role.endsWith('_strength')).map(e=>[e.exerciseId,e.sets,e.prescription.role]).sort(),
                q.anchors.filter(a=>a.dayId===day.dayId).map(a=>[a.exerciseId,a.sets,a.role]).sort());
            assert.ok(day.exercises.some(e=>e.prescription.role.startsWith('hypertrophy_')));
            assert.ok(day.exercises.every(e=>e.sets>=2&&!q.excludedExerciseIds.includes(e.exerciseId)));
        }
    }
    let w={revision:0,plans:[],history:[]};
    const review=await reviewPlanOperation(w,{operation:'create_program',expectedWorkspaceRevision:0,targetPolicyVersion:'rewrite-v1',newPlanId:'sbd-power',preferences:n.preferences,
        construction:{kind:'automatic',preferences:n.preferences,input},calendar:n.calendar,recordConstructionRecipe:true});
    assert.equal(review.status,'operation_review',JSON.stringify({reason:review.reason,detail:review.detail}).slice(0,4000));
    const applied=await applyPlanOperation(w,review,{accepted:true,fingerprint:review.approvalFingerprint});assert.equal(applied.status,'operation_applied_for_persistence');w=applied.workspace;
    const planned=structuredClone(w.plans[0].weeks.map(w=>w.sessions));let sets=0,receipts=0;
    for(let i=0;i<count*2;i++){
        const plan=w.plans[0],today=new Date(Date.UTC(2026,11,1+Math.floor(i/count)*7+[0,2,4,6][i%count])).toISOString().slice(0,10),day=planned[Math.floor(i/count)][i%count];
        const start=startScheduledWorkout(w,{expectedWorkspaceRevision:w.revision,expectedPlanRevision:plan.revision,planId:plan.id,workoutId:'strength-fb-'+i,
            sessionId:calendarToday(plan,today).next.id,today,issuedAt:Date.parse(today+'T15:00Z'),
            equipment:day.exercises.map(e=>({slotId:e.slotId,gymId:'synthetic',equipmentInstanceId:e.exerciseId,attachmentId:'none',
                inventory:{kind:'grid',unit:'lb',minimum:5,maximum:200,increment:2.5},calibrationLoad:40}))});
        assert.equal(start.status,'training_ready',JSON.stringify({reason:start.reason,detail:start.detail}).slice(0,5000));w=start.workspace;
        const act=(type,extra={})=>{const active=w.activeWorkout,out=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today,event:{id:active.workoutId+':'+(active.revision+1),type,workoutId:active.workoutId,expectedRevision:active.revision,at:active.lastEventAt+1000,...extra}});assert.equal(out.status,'training_ready',out.reason);w=out.workspace;};
        for(const row of w.activeWorkout.rows){act('complete',{rowId:row.id,actual:{load:row.target.load,reps:row.target.reps,rir:row.target.rir,unit:row.target.unit}});if(row.kind==='working')sets++;}
        act('finish');const finished=w.finishedWorkouts.at(-1),cold=restoreWorkout(JSON.parse(JSON.stringify(finished)));assert.deepEqual(cold.state,finished);
        const derived=workoutReceipts(cold.state);assert.equal(derived.status,'receipts_ready');assert.deepEqual(w.coachingReceipts.filter(r=>r.workoutId===finished.workoutId),derived.receipts);receipts+=derived.receipts.length;
    }
    assert.equal(sets,weeks.reduce((n,w)=>n+w.audit.workingSets,0));assert.equal(w.finishedWorkouts.length,count*2);assert.deepEqual(w.plans[0].weeks.map(w=>w.sessions),planned);assert.deepEqual(q,before);
    console.log('M3E_NAMED_SBD_POWER',JSON.stringify({count,workouts:count*2,sets,receipts,weeklySets:weeks.map(w=>w.audit.workingSets),exactCompetitionAnchors:true,accessoryVolume:true,stableSplit:true,coldReplay:true}));
    }
});



test('named Academy Prep executes actual three strength days and optional full-body day at both frequencies',async()=>{
    const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
    const {planAutomaticCycle,compileAutomaticIntent}=await import('./automatic-intent.mjs');
    const {reviewPlanOperation,applyPlanOperation}=await import('./plan-operations.mjs');
    const {calendarToday}=await import('./training-calendar.mjs');
    const {startScheduledWorkout,applyScheduledWorkoutEvent}=await import('./scheduled-workout.mjs');
    const {restoreWorkout,workoutReceipts}=await import('./session-runtime.mjs');
    for(const count of [3,4]){
    const q=editBuilderTopology({...choices,name:'Academy Prep fixture',operation:'create_program',goal:'manual',experience:'intermediate',volumeApproach:'balanced',
        minutes:120,barbellCap:2,automaticPairing:'none',strengthStyle:'straight_curve',includeWarmups:false,allowTricepsOnLower:false,
        equipment:['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','bands'],
        musclePriorities:{},excludedExerciseIds:['conventional_deadlift','barbell_ohp'],anchors:[],phases:[{phase:'hypertrophy_accumulation',weeks:2}]},'academy_prep',count);
    const before=structuredClone(q),n=normalizeBuilderChoices(q);assert.equal(n.status,'builder_ready',n.reason);
    assert.equal(q.anchors.length,6);assert.deepEqual(n.input.days.map(d=>d.intent),['strength_full','strength_full','strength_full',...(count===4?['full']:[])]);
    if(count===4)assert.equal(normalizeBuilderChoices({...q,anchors:[...q.anchors,{dayId:'d4',exerciseId:'barbell_bench',sets:3,role:'primary_strength'}]}).reason,'ACADEMY_PREP_STRENGTH_DAYS_REQUIRED');
    assert.equal(normalizeBuilderChoices({...q,anchors:q.anchors.slice(1)}).reason,'ACADEMY_PREP_STRENGTH_DAYS_REQUIRED');
    const input={...n.input,catalog:EXERCISES};
    assert.equal(compileAutomaticIntent({...input,phases:input.phases.map(p=>({...p,anchors:[]}))}).reason,'ACADEMY_PREP_STRENGTH_DAYS_REQUIRED');
    const built=planAutomaticCycle(input);assert.equal(built.status,'cycle_constructed_for_review',JSON.stringify({reason:built.reason,detail:built.detail}).slice(0,12000));
    const weeks=built.proposal.weeks;assert.equal(weeks.length,2);
    for(const wk of weeks){
        assert.equal(wk.audit.status,'pass');assert.ok(wk.audit.days.every(d=>d.seconds<=7200));
        for(const day of wk.sessions){
            assert.deepEqual(day.exercises.filter(e=>e.prescription.role.endsWith('_strength')).map(e=>[e.exerciseId,e.sets,e.prescription.role]).sort(),
                q.anchors.filter(a=>a.dayId===day.dayId).map(a=>[a.exerciseId,a.sets,a.role]).sort());
            assert.ok(day.exercises.some(e=>e.prescription.role.startsWith('hypertrophy_')));
            assert.ok(day.exercises.every(e=>e.sets>=2&&!q.excludedExerciseIds.includes(e.exerciseId)));
        }
    }
    let w={revision:0,plans:[],history:[]};
    const review=await reviewPlanOperation(w,{operation:'create_program',expectedWorkspaceRevision:0,targetPolicyVersion:'rewrite-v1',newPlanId:'academy-prep',preferences:n.preferences,
        construction:{kind:'automatic',preferences:n.preferences,input},calendar:n.calendar,recordConstructionRecipe:true});
    assert.equal(review.status,'operation_review',JSON.stringify({reason:review.reason,detail:review.detail}).slice(0,4000));
    const applied=await applyPlanOperation(w,review,{accepted:true,fingerprint:review.approvalFingerprint});assert.equal(applied.status,'operation_applied_for_persistence');w=applied.workspace;
    const planned=structuredClone(w.plans[0].weeks.map(w=>w.sessions));let sets=0,receipts=0;
    for(let i=0;i<count*2;i++){
        const plan=w.plans[0],today=new Date(Date.UTC(2026,11,1+Math.floor(i/count)*7+[0,2,4,6][i%count])).toISOString().slice(0,10),day=planned[Math.floor(i/count)][i%count];
        const start=startScheduledWorkout(w,{expectedWorkspaceRevision:w.revision,expectedPlanRevision:plan.revision,planId:plan.id,workoutId:'strength-fb-'+i,
            sessionId:calendarToday(plan,today).next.id,today,issuedAt:Date.parse(today+'T15:00Z'),
            equipment:day.exercises.map(e=>({slotId:e.slotId,gymId:'synthetic',equipmentInstanceId:e.exerciseId,attachmentId:'none',
                inventory:{kind:'grid',unit:'lb',minimum:5,maximum:200,increment:2.5},calibrationLoad:40}))});
        assert.equal(start.status,'training_ready',JSON.stringify({reason:start.reason,detail:start.detail}).slice(0,5000));w=start.workspace;
        const act=(type,extra={})=>{const active=w.activeWorkout,out=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today,event:{id:active.workoutId+':'+(active.revision+1),type,workoutId:active.workoutId,expectedRevision:active.revision,at:active.lastEventAt+1000,...extra}});assert.equal(out.status,'training_ready',out.reason);w=out.workspace;};
        for(const row of w.activeWorkout.rows){act('complete',{rowId:row.id,actual:{load:row.target.load,reps:row.target.reps,rir:row.target.rir,unit:row.target.unit}});if(row.kind==='working')sets++;}
        act('finish');const finished=w.finishedWorkouts.at(-1),cold=restoreWorkout(JSON.parse(JSON.stringify(finished)));assert.deepEqual(cold.state,finished);
        const derived=workoutReceipts(cold.state);assert.equal(derived.status,'receipts_ready');assert.deepEqual(w.coachingReceipts.filter(r=>r.workoutId===finished.workoutId),derived.receipts);receipts+=derived.receipts.length;
    }
    assert.equal(sets,weeks.reduce((n,w)=>n+w.audit.workingSets,0));assert.equal(w.finishedWorkouts.length,count*2);assert.deepEqual(w.plans[0].weeks.map(w=>w.sessions),planned);assert.deepEqual(q,before);
    console.log('M3E_NAMED_ACADEMY_PREP',JSON.stringify({count,workouts:count*2,sets,receipts,weeklySets:weeks.map(w=>w.audit.workingSets),threeStrengthDays:true,optionalGeneralDay:count===4,noForcedDeadlift:true,accessoryVolume:true,stableSplit:true,coldReplay:true}));
    }
});




test('named Full Body Patterns executes actual stable movement pattern rotation at every frequency at both frequencies',async()=>{
    const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
    const {planAutomaticCycle,compileAutomaticIntent}=await import('./automatic-intent.mjs');
    const {reviewPlanOperation,applyPlanOperation}=await import('./plan-operations.mjs');
    const {calendarToday}=await import('./training-calendar.mjs');
    const {startScheduledWorkout,applyScheduledWorkoutEvent}=await import('./scheduled-workout.mjs');
    const {restoreWorkout,workoutReceipts}=await import('./session-runtime.mjs');
    for(const count of [2,3,4,5,6]){
    const q=editBuilderTopology({...choices,name:'Full Body Patterns fixture',operation:'create_program',goal:'manual',experience:'intermediate',volumeApproach:'balanced',
        minutes:120,barbellCap:2,automaticPairing:'none',strengthStyle:'straight_curve',includeWarmups:false,allowTricepsOnLower:false,
        equipment:['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','bands'],
        musclePriorities:{},excludedExerciseIds:['conventional_deadlift','barbell_ohp'],anchors:[],phases:[{phase:'hypertrophy_accumulation',weeks:2}]},'full_body_patterns',count);
    const before=structuredClone(q),n=normalizeBuilderChoices(q);assert.equal(n.status,'builder_ready',n.reason);
    assert.equal(q.anchors.length,0);assert.deepEqual(n.input.days.map(d=>d.intent),Array(count).fill('full'));
    const {FULL_BODY_PATTERN_ROTATION}=await import('./automatic-topologies.mjs');
    const input={...n.input,catalog:EXERCISES};
    const patterns=compileAutomaticIntent(input);assert.equal(patterns.status,'automatic_intent_compiled',JSON.stringify(patterns).slice(0,3000));
    assert.equal(compileAutomaticIntent({...input,excludedExerciseIds:EXERCISES.filter(e=>e.movementFamily==='hip_hinge').map(e=>e.id)}).reason,'FULL_BODY_PATTERN_UNAVAILABLE');
    const hasPattern=(e,pattern)=>{const ex=EXERCISES.find(x=>x.id===e.exerciseId);return ex?.flags.compound&&
        (ex.movementFamily===pattern||pattern==='leg_press'&&ex.movementFamily==='squat');};
    const built=planAutomaticCycle(input);assert.equal(built.status,'cycle_constructed_for_review',JSON.stringify({reason:built.reason,detail:built.detail}).slice(0,12000));
    const weeks=built.proposal.weeks;assert.equal(weeks.length,2);
    for(const wk of weeks){
        assert.equal(wk.audit.status,'pass');assert.ok(wk.audit.days.every(d=>d.seconds<=7200));
        for(const [i,day] of wk.sessions.entries()){
            assert.ok(FULL_BODY_PATTERN_ROTATION[i].every(pattern=>day.exercises.some(e=>e.sets>=2&&hasPattern(e,pattern))));
            assert.ok(day.exercises.every(e=>!e.prescription.role.endsWith('_strength')));
            assert.ok(day.exercises.some(e=>e.prescription.role.startsWith('hypertrophy_')));
            assert.ok(day.exercises.every(e=>e.sets>=2&&!q.excludedExerciseIds.includes(e.exerciseId)));
        }
    }
    let w={revision:0,plans:[],history:[]};
    const review=await reviewPlanOperation(w,{operation:'create_program',expectedWorkspaceRevision:0,targetPolicyVersion:'rewrite-v1',newPlanId:'full-body-patterns',preferences:n.preferences,
        construction:{kind:'automatic',preferences:n.preferences,input},calendar:n.calendar,recordConstructionRecipe:true});
    assert.equal(review.status,'operation_review',JSON.stringify({reason:review.reason,detail:review.detail}).slice(0,4000));
    const applied=await applyPlanOperation(w,review,{accepted:true,fingerprint:review.approvalFingerprint});assert.equal(applied.status,'operation_applied_for_persistence');w=applied.workspace;
    const planned=structuredClone(w.plans[0].weeks.map(w=>w.sessions));let sets=0,receipts=0;
    for(let i=0;i<count*2;i++){
        const plan=w.plans[0],today=new Date(Date.UTC(2026,11,1+Math.floor(i/count)*7+[0,1,2,3,4,5][i%count])).toISOString().slice(0,10),day=planned[Math.floor(i/count)][i%count];
        const start=startScheduledWorkout(w,{expectedWorkspaceRevision:w.revision,expectedPlanRevision:plan.revision,planId:plan.id,workoutId:'strength-fb-'+i,
            sessionId:calendarToday(plan,today).next.id,today,issuedAt:Date.parse(today+'T15:00Z'),
            equipment:day.exercises.map(e=>({slotId:e.slotId,gymId:'synthetic',equipmentInstanceId:e.exerciseId,attachmentId:'none',
                inventory:{kind:'grid',unit:'lb',minimum:5,maximum:200,increment:2.5},calibrationLoad:40}))});
        assert.equal(start.status,'training_ready',JSON.stringify({reason:start.reason,detail:start.detail}).slice(0,5000));w=start.workspace;
        const act=(type,extra={})=>{const active=w.activeWorkout,out=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today,event:{id:active.workoutId+':'+(active.revision+1),type,workoutId:active.workoutId,expectedRevision:active.revision,at:active.lastEventAt+1000,...extra}});assert.equal(out.status,'training_ready',out.reason);w=out.workspace;};
        for(const row of w.activeWorkout.rows){act('complete',{rowId:row.id,actual:{load:row.target.load,reps:row.target.reps,rir:row.target.rir,unit:row.target.unit}});if(row.kind==='working')sets++;}
        act('finish');const finished=w.finishedWorkouts.at(-1),cold=restoreWorkout(JSON.parse(JSON.stringify(finished)));assert.deepEqual(cold.state,finished);
        const derived=workoutReceipts(cold.state);assert.equal(derived.status,'receipts_ready');assert.deepEqual(w.coachingReceipts.filter(r=>r.workoutId===finished.workoutId),derived.receipts);receipts+=derived.receipts.length;
    }
    assert.equal(sets,weeks.reduce((n,w)=>n+w.audit.workingSets,0));assert.equal(w.finishedWorkouts.length,count*2);assert.deepEqual(w.plans[0].weeks.map(w=>w.sessions),planned);assert.deepEqual(q,before);
    console.log('M3E_NAMED_FULL_BODY_PATTERNS',JSON.stringify({count,workouts:count*2,sets,receipts,weeklySets:weeks.map(w=>w.audit.workingSets),patternRotation:true,requiredCompoundVisits:true,noForcedDeadlift:true,accessoryVolume:true,stableSplit:true,coldReplay:true}));
    }
});


test('named Upper Lower Alternate executes actual alternating three-day weeks with stable day IDs',async()=>{
    const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
    const {planAutomaticCycle,compileAutomaticIntent}=await import('./automatic-intent.mjs');
    const {reviewPlanOperation,applyPlanOperation}=await import('./plan-operations.mjs');
    const {calendarToday}=await import('./training-calendar.mjs');
    const {startScheduledWorkout,applyScheduledWorkoutEvent}=await import('./scheduled-workout.mjs');
    const {restoreWorkout,workoutReceipts}=await import('./session-runtime.mjs');
    for(const count of [3]){
    const q=editBuilderTopology({...choices,name:'Upper Lower Alternate fixture',operation:'create_program',goal:'manual',experience:'intermediate',volumeApproach:'balanced',
        minutes:120,barbellCap:2,automaticPairing:'none',strengthStyle:'straight_curve',includeWarmups:false,allowTricepsOnLower:false,
        equipment:['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','bands'],
        musclePriorities:{},excludedExerciseIds:['conventional_deadlift','barbell_ohp'],anchors:[],phases:[{phase:'hypertrophy_accumulation',weeks:4}]},'upper_lower_alt',count);
    const before=structuredClone(q),n=normalizeBuilderChoices(q);assert.equal(n.status,'builder_ready',n.reason);
    assert.equal(q.anchors.length,0);assert.deepEqual(n.input.days.map(d=>d.intent),['upper','lower','upper']);
    assert.equal(normalizeBuilderChoices({...q,operation:'create_continuous'}).reason,'ALTERNATING_UPPER_LOWER_FINITE_EVEN_BLOCK_REQUIRED');
    assert.equal(normalizeBuilderChoices({...q,phases:[{phase:'hypertrophy_accumulation',weeks:3}]}).reason,'ALTERNATING_UPPER_LOWER_FINITE_EVEN_BLOCK_REQUIRED');
    const input={...n.input,catalog:EXERCISES};
    const {compileCyclePolicy}=await import('./phase-policy.mjs');
    const {constructCycle}=await import('./construct-cycle.mjs');
    const {validatePlanHistory}=await import('./continuous-history.mjs');
    const compiled=compileAutomaticIntent(input);assert.equal(compiled.status,'automatic_intent_compiled');
    const contract=compileCyclePolicy(compiled.contract).contract;
    const tampered=structuredClone(contract);delete tampered.blocks[0].alternatingUpperLower;
    assert.equal(constructCycle(tampered).reason,'UNAUTHORIZED_IN_BLOCK_SPLIT_CHANGE');
    const built=planAutomaticCycle(input);assert.equal(built.status,'cycle_constructed_for_review',JSON.stringify({reason:built.reason,detail:built.detail}).slice(0,12000));
    const weeks=built.proposal.weeks;assert.equal(weeks.length,4);
    for(const [weekIndex,wk] of weeks.entries()){
        assert.deepEqual(wk.sessions.map(s=>s.intent),weekIndex%2?['lower','upper','lower']:['upper','lower','upper']);
        assert.deepEqual(wk.sessions.map(s=>s.dayId),['d1','d2','d3']);
        assert.equal(wk.audit.status,'pass');assert.ok(wk.audit.days.every(d=>d.seconds<=7200));
        for(const [i,day] of wk.sessions.entries()){
            assert.ok(day.exercises.length>0);
            assert.ok(day.exercises.every(e=>!e.prescription.role.endsWith('_strength')));
            assert.ok(day.exercises.some(e=>e.prescription.role.startsWith('hypertrophy_')));
            assert.ok(day.exercises.every(e=>e.sets>=2&&!q.excludedExerciseIds.includes(e.exerciseId)));
        }
    }
    let w={revision:0,plans:[],history:[]};
    const review=await reviewPlanOperation(w,{operation:'create_program',expectedWorkspaceRevision:0,targetPolicyVersion:'rewrite-v1',newPlanId:'upper-lower-alt',preferences:n.preferences,
        construction:{kind:'automatic',preferences:n.preferences,input},calendar:n.calendar,recordConstructionRecipe:true});
    assert.equal(review.status,'operation_review',JSON.stringify({reason:review.reason,detail:review.detail}).slice(0,4000));
    const applied=await applyPlanOperation(w,review,{accepted:true,fingerprint:review.approvalFingerprint});assert.equal(applied.status,'operation_applied_for_persistence');w=applied.workspace;
    assert.equal(validatePlanHistory(w.plans[0]),true);
    const invalid=structuredClone(w.plans[0]);invalid.weeks[1].sessions[0].intent='upper';assert.equal(validatePlanHistory(invalid),false);
    const planned=structuredClone(w.plans[0].weeks.map(w=>w.sessions));let sets=0,receipts=0;
    for(let i=0;i<count*4;i++){
        const plan=w.plans[0],today=new Date(Date.UTC(2026,11,1+Math.floor(i/count)*7+[0,1,2,3,4,5][i%count])).toISOString().slice(0,10),day=planned[Math.floor(i/count)][i%count];
        const start=startScheduledWorkout(w,{expectedWorkspaceRevision:w.revision,expectedPlanRevision:plan.revision,planId:plan.id,workoutId:'strength-fb-'+i,
            sessionId:calendarToday(plan,today).next.id,today,issuedAt:Date.parse(today+'T15:00Z'),
            equipment:day.exercises.map(e=>({slotId:e.slotId,gymId:'synthetic',equipmentInstanceId:e.exerciseId,attachmentId:'none',
                inventory:{kind:'grid',unit:'lb',minimum:5,maximum:200,increment:2.5},calibrationLoad:40}))});
        assert.equal(start.status,'training_ready',JSON.stringify({reason:start.reason,detail:start.detail}).slice(0,5000));w=start.workspace;
        const act=(type,extra={})=>{const active=w.activeWorkout,out=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today,event:{id:active.workoutId+':'+(active.revision+1),type,workoutId:active.workoutId,expectedRevision:active.revision,at:active.lastEventAt+1000,...extra}});assert.equal(out.status,'training_ready',out.reason);w=out.workspace;};
        for(const row of w.activeWorkout.rows){act('complete',{rowId:row.id,actual:{load:row.target.load,reps:row.target.reps,rir:row.target.rir,unit:row.target.unit}});if(row.kind==='working')sets++;}
        act('finish');const finished=w.finishedWorkouts.at(-1),cold=restoreWorkout(JSON.parse(JSON.stringify(finished)));assert.deepEqual(cold.state,finished);
        const derived=workoutReceipts(cold.state);assert.equal(derived.status,'receipts_ready');assert.deepEqual(w.coachingReceipts.filter(r=>r.workoutId===finished.workoutId),derived.receipts);receipts+=derived.receipts.length;
    }
    assert.equal(sets,weeks.reduce((n,w)=>n+w.audit.workingSets,0));assert.equal(w.finishedWorkouts.length,count*4);assert.deepEqual(w.plans[0].weeks.map(w=>w.sessions),planned);assert.deepEqual(q,before);
    console.log('M3E_NAMED_UPPER_LOWER_ALT',JSON.stringify({count,workouts:count*4,sets,receipts,weeklySets:weeks.map(w=>w.audit.workingSets),alternatingWeeks:true,explicitSelection:true,noForcedDeadlift:true,accessoryVolume:true,stableDayIds:true,coldReplay:true}));
    }
});


test('advanced weekly volume ramp controls actual audited finite hypertrophy targets and persists draft intent',async()=>{
    const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
    const {compileAutomaticIntent,planAutomaticCycle}=await import('./automatic-intent.mjs');
    const {compileCyclePolicy}=await import('./phase-policy.mjs');
    const {reviewPlanOperation,applyPlanOperation}=await import('./plan-operations.mjs');
    const q={...choices,name:'Flat ramp fixture',operation:'create_program',goal:'manual',split:'full_body',count:3,
        experience:'intermediate',volumeApproach:'balanced',minutes:120,barbellCap:2,automaticPairing:'none',strengthStyle:'straight_curve',
        equipment:['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','bands'],
        musclePriorities:{},anchors:[],excludedExerciseIds:[],phases:[{phase:'hypertrophy_accumulation',weeks:3}],weeklyVolumeRamp:'flat'};
    const store=openBuilderDraftStore({scope:'flat-ramp',storage:inMemoryStorage()}),draft={choices:q,lift:null,step:2};
    assert.equal(store.write(draft),true);assert.deepEqual(store.read(),draft);
    assert.equal(normalizeBuilderChoices({...q,weeklyVolumeRamp:'unknown'}).status,'builder_unresolved');
    assert.equal(normalizeBuilderChoices({...q,operation:'create_continuous'}).reason,'FLAT_VOLUME_RAMP_ORDINARY_FINITE_HYPERTROPHY_REQUIRED');
    const normalized=normalizeBuilderChoices(q);assert.equal(normalized.status,'builder_ready');
    assert.equal(normalized.preferences.weeklyVolumeRamp,'flat');
    const input={...normalized.input,catalog:EXERCISES};
    const normal=normalizeBuilderChoices({...q,weeklyVolumeRamp:'standard'});
    const standard=compileAutomaticIntent({...normal.input,catalog:EXERCISES}),flat=compileAutomaticIntent(input);
    assert.equal(flat.status,'automatic_intent_compiled');assert.equal(standard.status,'automatic_intent_compiled');
    const f=compileCyclePolicy(flat.contract),s=compileCyclePolicy(standard.contract);
    assert.equal(f.status,'policy_compiled');assert.equal(s.status,'policy_compiled');
    const targets=x=>x.contract.blocks[0].weeks.map(w=>w.targets);
    assert.deepEqual(targets(f)[0],targets(f)[1]);assert.deepEqual(targets(f)[0],targets(f)[2]);
    assert.deepEqual(targets(f)[0],targets(s)[0]);assert.notDeepEqual(targets(s)[0],targets(s)[2]);
    const built=planAutomaticCycle(input);assert.equal(built.status,'cycle_constructed_for_review',JSON.stringify(built).slice(0,3000));
    assert.ok(built.proposal.weeks.every(w=>w.audit.status==='pass'&&w.audit.days.every(d=>d.seconds<=7200)&&w.sessions.every(s=>s.exercises.every(e=>e.sets>=2))));
    let w={revision:0,plans:[],history:[]};
    const review=await reviewPlanOperation(w,{operation:'create_program',expectedWorkspaceRevision:0,targetPolicyVersion:'rewrite-v1',newPlanId:'flat-ramp',
        preferences:normalized.preferences,construction:{kind:'automatic',preferences:normalized.preferences,input},calendar:normalized.calendar,recordConstructionRecipe:true});
    assert.equal(review.status,'operation_review',JSON.stringify(review).slice(0,3000));
    const applied=await applyPlanOperation(w,review,{accepted:true,fingerprint:review.approvalFingerprint});
    assert.equal(applied.status,'operation_applied_for_persistence');assert.equal(applied.workspace.plans[0].preferences.weeklyVolumeRamp,'flat');
    assert.equal(applied.workspace.plans[0].constructionRecipe.input.phases[0].weeklyVolumeRamp,'flat');
    console.log('M3E_ADVANCED_WEEKLY_VOLUME_RAMP',JSON.stringify({flatTargets:true,standardRampRetained:true,actualConstruction:true,draftAndRecipePersisted:true,weeklySets:built.proposal.weeks.map(w=>w.audit.workingSets)}));
});


test('advanced direct session caps constrain actual audited muscle dose without lowering weekly targets',async()=>{
    const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
    const {compileAutomaticIntent,planAutomaticCycle}=await import('./automatic-intent.mjs');
    const {reviewPlanOperation,applyPlanOperation}=await import('./plan-operations.mjs');
    const q={...choices,name:'Direct session cap fixture',operation:'create_program',goal:'manual',split:'full_body',count:3,
        experience:'intermediate',volumeApproach:'balanced',minutes:120,barbellCap:2,automaticPairing:'none',strengthStyle:'straight_curve',
        equipment:['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','bands'],
        musclePriorities:{},anchors:[],excludedExerciseIds:[],phases:[{phase:'hypertrophy_accumulation',weeks:3}],directSessionCaps:{chest:4,biceps:4}};
    const store=openBuilderDraftStore({scope:'direct-caps',storage:inMemoryStorage()}),draft={choices:q,lift:null,step:2};
    assert.equal(store.write(draft),true);assert.deepEqual(store.read(),draft);
    assert.equal(normalizeBuilderChoices({...q,directSessionCaps:{chest:0}}).reason,'DIRECT_SESSION_CAPS_ORDINARY_FINITE_HYPERTROPHY_REQUIRED');
    assert.equal(normalizeBuilderChoices({...q,operation:'create_continuous'}).reason,'DIRECT_SESSION_CAPS_ORDINARY_FINITE_HYPERTROPHY_REQUIRED');
    const normalized=normalizeBuilderChoices(q);assert.equal(normalized.status,'builder_ready');
    const input={...normalized.input,catalog:EXERCISES},compiled=compileAutomaticIntent(input);
    assert.equal(compiled.status,'automatic_intent_compiled');
    const ordinary=normalizeBuilderChoices({...q,directSessionCaps:undefined});
    assert.deepEqual(compiled.contract.athleteDoseBounds,compileAutomaticIntent({...ordinary.input,catalog:EXERCISES}).contract.athleteDoseBounds);
    assert.equal(compiled.contract.phases[0].muscleWindowBudgets.length,6);
    const built=planAutomaticCycle(input);assert.equal(built.status,'cycle_constructed_for_review',JSON.stringify(built).slice(0,6000));
    const actual=[];
    for(const wk of built.proposal.weeks){
        assert.equal(wk.audit.status,'pass');
        for(const day of wk.sessions){
            const dose=Object.fromEntries(Object.keys(q.directSessionCaps).map(m=>[m,day.exercises.reduce((n,e)=>n+(EXERCISES.find(x=>x.id===e.exerciseId)?.muscles[m]?.credit===1?e.sets:0),0)]));
            assert.ok(Object.entries(dose).every(([m,n])=>n<=q.directSessionCaps[m]));
            actual.push({week:wk.weekInBlock,day:day.dayId,...dose});
        }
    }
    let w={revision:0,plans:[],history:[]};
    const review=await reviewPlanOperation(w,{operation:'create_program',expectedWorkspaceRevision:0,targetPolicyVersion:'rewrite-v1',newPlanId:'direct-caps',
        preferences:normalized.preferences,construction:{kind:'automatic',preferences:normalized.preferences,input},calendar:normalized.calendar,recordConstructionRecipe:true});
    assert.equal(review.status,'operation_review',JSON.stringify(review).slice(0,4000));
    const applied=await applyPlanOperation(w,review,{accepted:true,fingerprint:review.approvalFingerprint});
    assert.equal(applied.status,'operation_applied_for_persistence');
    assert.deepEqual(applied.workspace.plans[0].preferences.directSessionCaps,q.directSessionCaps);
    assert.deepEqual(applied.workspace.plans[0].constructionRecipe.input.phases[0].directSessionCaps,q.directSessionCaps);
    console.log('M3E_ADVANCED_DIRECT_SESSION_CAPS',JSON.stringify({weeklyTargetsUnchanged:true,actual,draftAndRecipePersisted:true,weeklySets:built.proposal.weeks.map(w=>w.audit.workingSets)}));
});


for(const {nonFinal,reset} of [{nonFinal:false,reset:false},{nonFinal:true,reset:false},{nonFinal:false,reset:true}])test('earned GZCLP stage reconstruction rebuilds an actual preplanned stage-one block '+(reset?'after stage-three reset':nonFinal?'with future block':'at final block'),async()=>{
    const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
    const {planAutomaticCycle,compileAutomaticIntent}=await import('./automatic-intent.mjs');
    const {reviewPlanOperation,applyPlanOperation}=await import('./plan-operations.mjs');
    const {reviewGymBinding,reviewUnconfiguredWorkoutBinding}=await import('./gym-registry.mjs');
    const {createBrowserTrainingController}=await import('./browser-training-controller.mjs');
    const {calendarToday}=await import('./training-calendar.mjs');
    const {startScheduledWorkout,applyScheduledWorkoutEvent}=await import('./scheduled-workout.mjs');
    const {restoreWorkout,workoutReceipts}=await import('./session-runtime.mjs');
    const {compilePercentagePrescription}=await import('./percentage-prescription.mjs');
    const q0=editBuilderTopology({...choices,name:'Named GZCLP',operation:'create_cycle',goal:'manual',experience:'intermediate',volumeApproach:'balanced',
        minutes:120,barbellCap:2,automaticPairing:'none',strengthStyle:'straight_curve',includeWarmups:false,allowTricepsOnLower:false,
        equipment:['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','bands'],
        musclePriorities:{},excludedExerciseIds:[],anchors:[],phases:[{phase:'hypertrophy_accumulation',weeks:3}]},'gzclp',4);
    const q={...q0,phases:Array.from({length:reset?4:nonFinal?3:2},()=>({...q0.phases[0]})),
        anchors:q0.anchors.map(a=>({...a,percentageStages:reset?(a.dayId==='d1'?[1,2,3,3]:[1,1,1,1]):nonFinal?[1,1,1]:[1,1]}))};
    const original=structuredClone(q),n=normalizeBuilderChoices(q);assert.equal(n.status,'builder_ready',n.reason);
    assert.equal(q.anchors.length,8);assert.deepEqual(n.input.days.map(d=>d.intent),['squat_focus','bench_focus','deadlift_focus','press_focus']);
    assert.equal(normalizeBuilderChoices({...q,anchors:q.anchors.slice(1)}).reason,'GZCLP_COMPLETE_TIERED_ANCHORS_REQUIRED');
    const input={...n.input,catalog:EXERCISES};
    assert.equal(compileAutomaticIntent({...input,phases:input.phases.map(p=>({...p,anchors:p.anchors.slice(1)}))}).reason,'GZCLP_COMPLETE_TIERED_ANCHORS_REQUIRED');
    const constructed=planAutomaticCycle(input);
    assert.equal(constructed.status,'cycle_constructed_for_review',JSON.stringify({reason:constructed.reason,detail:constructed.detail}).slice(0,12000));
    const weeks=constructed.proposal.weeks;assert.equal(weeks.length,reset?4:nonFinal?3:2);
    for(const wk of weeks){
        assert.equal(wk.audit.status,'pass');assert.ok(wk.audit.days.every(d=>d.seconds<=7200));
        for(const d of wk.sessions){
            const mains=d.exercises.filter(e=>e.prescription.percentageProtocol);
            assert.equal(mains.length,2);assert.deepEqual(mains.map(e=>e.prescription.percentageProtocol.tier).sort(),['t1','t2']);
            assert.ok(d.exercises.some(e=>!e.prescription.percentageProtocol));
            for(const e of mains){
                const p=e.prescription.percentageProtocol;
                assert.deepEqual(p,compilePercentagePrescription({scheme:'gzclp',tier:p.tier,stage:p.stage,blockId:wk.blockId,week:1,weeks:1,phase:wk.phase}));
                assert.equal(e.sets,p.rows.length);
            }
        }
    }
    let w={revision:0,plans:[],history:[]};const planId='named-gzclp',inventory={kind:'exact',unit:'lb',loads:Array.from({length:100},(_,i)=>75+i*.5)};
    const apply=async r=>{assert.equal(r.status,'operation_review',JSON.stringify({reason:r.reason,detail:r.detail}).slice(0,9000));const a=await applyPlanOperation(w,r,{accepted:true,fingerprint:r.approvalFingerprint});assert.equal(a.status,'operation_applied_for_persistence',a.reason);w=a.workspace;};
    await apply(await reviewPlanOperation(w,{operation:'create_cycle',expectedWorkspaceRevision:0,targetPolicyVersion:'rewrite-v1',newPlanId:planId,preferences:n.preferences,
        construction:{kind:'automatic',preferences:n.preferences,input},calendar:n.calendar,recordConstructionRecipe:true}));
    const controller=createBrowserTrainingController({read:async()=>structuredClone(w),compareAndSwap:async()=>{throw Error('READ_ONLY_REVIEW_MUST_NOT_WRITE');}});
    const identity=a=>({exerciseId:a.exerciseId,slotId:a.dayId+':'+a.exerciseId,gymId:'unconfigured-training-v1',equipmentInstanceId:'unconfigured:'+a.exerciseId,attachmentId:'not-recorded'});
    const planned=structuredClone(w.plans[0].weeks.map(w=>w.sessions));let sets=0,percentageSets=0,receipts=0,advances=[],rebuilds=0;
    for(let block=0;block<(reset?4:2);block++){
        const asOf=Date.UTC(2026,11,1+block*7,12),previousReceipts=structuredClone(w.coachingReceipts??[]);
        for(const anchor of q.anchors){
            const id=identity(anchor),request={operation:'configure_training_max',sourcePlanId:planId,expectedWorkspaceRevision:w.revision,expectedPlanRevision:w.plans[0].revision,targetPolicyVersion:'rewrite-v1',trainingMax:{action:block===0?'initialize':'advance',identity:id,blockId:'block'+block,revision:'basis-'+block+'-'+id.slotId,asOf,unit:'lb',inventory,...(block===0?{load:100}:{predecessorBlockId:'block0',increment:1})}};
            const resetting=reset&&block===3&&anchor.dayId==='d1',mode=resetting?'protocol_reset':block?'protocol_advance':'initialize';
            const opts=await controller.readInitialPercentageOptions({workspaceRevision:w.revision,planId});
            const scopes=resetting?opts.protocolResetScopes:block?opts.protocolAdvanceScopes:opts.scopes,scope=scopes.find(s=>s.slotId===id.slotId&&s.blockId==='block'+block);
            assert.ok(scope,JSON.stringify({block,id,opts}).slice(0,3000));assert.equal(scope.bindings[0].logicalPercentageStock,true);
            if(block&&!reset){
                const bad=await reviewPlanOperation(w,{...request,trainingMax:{...request.trainingMax,inventory:{...inventory,loads:inventory.loads.slice(1)}}});
                assert.equal(bad.status,'operation_unresolved');assert.ok(JSON.stringify(bad).includes('LOGICAL_RENEWAL_EXACT_COMPARABLE_STOCK_REQUIRED'));
            }
            let review=await controller.reviewInitialPercentageBasis({workspaceRevision:w.revision,planId,scopeId:scope.id,gymId:id.gymId,
                equipmentInstanceId:id.equipmentInstanceId,attachmentId:id.attachmentId,load:resetting?85:block?1:100,asOf,basisRevision:'basis-'+block+'-'+id.slotId,
                mode,manualInventory:inventory});
            if(resetting||!reset&&block&&anchor.dayId==='d1'){
                assert.equal(review.detail?.reason,'GZCLP_NEXT_STAGE_CONSTRUCTION_REQUIRED',JSON.stringify(review).slice(0,3000));
                if(resetting){const bad=await controller.reviewInitialPercentageBasis({workspaceRevision:w.revision,planId,scopeId:scope.id,gymId:id.gymId,equipmentInstanceId:id.equipmentInstanceId,attachmentId:id.attachmentId,load:95,asOf,basisRevision:'invalid-reset-'+id.slotId,mode,manualInventory:inventory,reconstructEarnedStage:true});assert.notEqual(bad.status,'operation_review');assert.ok(JSON.stringify(bad).includes('GZCLP_RESET_LOAD_REVIEW_REQUIRED'));}
                const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
                const store={read:async()=>structuredClone(w),compareAndSwap:async(expected,next)=>{
                    if(expected.revision!==w.revision)return false;
                    const {fingerprint}=await import('./plan-operations.mjs');if(expected.fingerprint!==await fingerprint(w))return false;
                    w=structuredClone(next);return true;
                }};
                let serial=0;
                const screen=createTrainingScreenSession(createBrowserTrainingController(store),{
                    today:()=>new Date(asOf).toISOString().slice(0,10),clock:()=>({timebaseId:'earned-stage',wallMs:asOf,elapsedMs:0}),
                    newId:()=> 'earned-stage-'+id.slotId+'-'+(++serial)});
                await screen.select(planId);
                const before=structuredClone(w);
                review=await screen.reviewInitialPercentageBasis({workspaceRevision:w.revision,scopeId:scope.id,
                    gymId:id.gymId,equipmentInstanceId:id.equipmentInstanceId,attachmentId:id.attachmentId,
                    load:resetting?85:1,mode,manualInventory:inventory,reconstructEarnedStage:true});
                assert.equal(review.status,'operation_review',JSON.stringify({reason:review.reason,detail:review.detail}).slice(0,6000));
                assert.deepEqual(w,before);const tr=review.proposal.transition.earnedStageReconstruction;
                assert.equal(tr.toStage,resetting?1:2);assert.equal(tr.fromStage,resetting?3:1);assert.equal(tr.slotId,id.slotId);
                assert.equal(review.initialPercentageForecast.forecasts[0].targets.length,anchor.percentage.tier==='t1'?(resetting?5:6):3);
                assert.deepEqual(review.proposal.plan.weeks.slice(0,block),before.plans[0].weeks.slice(0,block));
                assert.equal(tr.futureWeekReviews.length,nonFinal?1:0);
                if(nonFinal){const mainRows=wk=>wk.sessions.flatMap(d=>d.exercises.filter(e=>e.prescription.percentageProtocol));
                    assert.deepEqual(mainRows(review.proposal.plan.weeks[2]),mainRows(before.plans[0].weeks[2]));
                    assert.equal(review.proposal.plan.weeks[2].status,'planned');}
                assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:'forged'})).status,'training_screen_unresolved');
                assert.deepEqual(w,before);
                assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:review.approvalFingerprint})).status,'transaction_committed');
                assert.deepEqual(w.finishedWorkouts,before.finishedWorkouts);assert.deepEqual(w.coachingReceipts,before.coachingReceipts);
                assert.equal((await screen.undoPlanSettings({workspaceRevision:w.revision,accepted:true})).status,'transaction_undone');
                assert.deepEqual(w.plans[0].weeks,before.plans[0].weeks);
                review=await screen.reviewInitialPercentageBasis({workspaceRevision:w.revision,scopeId:scope.id,
                    gymId:id.gymId,equipmentInstanceId:id.equipmentInstanceId,attachmentId:id.attachmentId,
                    load:resetting?85:1,mode,manualInventory:inventory,reconstructEarnedStage:true});
                assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:review.approvalFingerprint})).status,'transaction_committed');
                rebuilds++;
            }else{
                assert.equal(review.initialPercentageForecast?.logicalPercentageStock,true,JSON.stringify({reason:review.reason,detail:review.detail}).slice(0,3000));
                await apply(review);
            }
            const basis=w.plans[0].trainingMaxBases.find(b=>b.blockId==='block'+block&&b.identity.slotId===id.slotId);
            assert.ok(basis);assert.equal(basis.sharedGroup,undefined);
            if(block){assert.equal(basis.load,anchor.dayId==='d1'?(resetting?85:100):100+.5*block);advances.push({slot:id.slotId,tier:anchor.percentage.tier,stage:anchor.dayId==='d1'?(reset?(resetting?1:block+1):2):1,load:basis.load});}
        }
        assert.deepEqual(w.coachingReceipts??[],previousReceipts);
        for(let dayIndex=0;dayIndex<4;dayIndex++){
            const today=new Date(Date.UTC(2026,11,1+block*7+[0,2,4,6][dayIndex])).toISOString().slice(0,10),plan=w.plans[0],day=plan.weeks[block].sessions[dayIndex],issuedAt=Date.parse(today+'T15:00Z');
            const issue=startScheduledWorkout(w,{expectedWorkspaceRevision:w.revision,expectedPlanRevision:plan.revision,planId,sessionId:calendarToday(plan,today).next.id,workoutId:'gzclp-'+block+'-'+dayIndex,today,issuedAt,
                equipment:day.exercises.map(e=>e.prescription.percentageProtocol?reviewGymBinding(w,{...identity({dayId:day.dayId,exerciseId:e.exerciseId}),manualInventory:inventory}).binding:reviewUnconfiguredWorkoutBinding(w,{slotId:e.slotId,exerciseId:e.exerciseId}).binding)});
            assert.equal(issue.status,'training_ready',JSON.stringify({reason:issue.reason,detail:issue.detail}).slice(0,6000));w=issue.workspace;
            const main=w.activeWorkout.rows.filter(r=>r.kind==='working'&&day.exercises.some(e=>e.slotId===r.identity.slotId&&e.prescription.percentageProtocol));
            assert.equal(main.length,dayIndex===0?(reset?([8,9,13,8][block]):block===1?9:8):8);percentageSets+=main.length;
            const act=(type,extra={})=>{const active=w.activeWorkout,out=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today,event:{id:active.workoutId+':'+(active.revision+1),type,workoutId:active.workoutId,expectedRevision:active.revision,at:active.lastEventAt+1000,...extra}});assert.equal(out.status,'training_ready',out.reason);w=out.workspace;};
            for(const r of w.activeWorkout.rows){
                const e=day.exercises.find(e=>e.slotId===r.identity.slotId),p=e.prescription.percentageProtocol;
                if(p){const basis=plan.trainingMaxBases.find(b=>b.blockId==='block'+block&&b.identity.slotId===r.identity.slotId);assert.equal(r.target.load,basis.load);}
                const miss=p&&(reset?block<3:block===0)&&dayIndex===0&&r.position===e.sets;
                act('complete',{rowId:r.id,actual:{load:r.target.load??40,reps:miss?Math.max(1,r.target.reps-1):r.target.reps+(p?2:0),rir:miss?0:r.target.rir,unit:r.target.unit}});
                if(r.kind==='working')sets++;
            }
            act('finish');const finished=w.finishedWorkouts.at(-1),cold=restoreWorkout(JSON.parse(JSON.stringify(finished)));assert.deepEqual(cold.state,finished);
            const derived=workoutReceipts(cold.state);assert.equal(derived.status,'receipts_ready');assert.deepEqual(w.coachingReceipts.filter(r=>r.workoutId===finished.workoutId),derived.receipts);receipts+=derived.receipts.length;
        }
    }
    assert.equal(percentageSets,reset?134:65);assert.equal(w.finishedWorkouts.length,reset?16:8);assert.deepEqual(w.plans[0].weeks[0].sessions,planned[0]);assert.equal(rebuilds,2);assert.deepEqual(q,original);
    assert.equal(w.gymRegistry,undefined);assert.ok(w.coachingReceipts.filter(r=>r.percentageProtocol).every(r=>r.logicalPercentageStock&&r.sets.every(s=>s.recordIneligible)));
    if(nonFinal){
        assert.equal(w.plans[0].weeks[2].status,'planned');
        assert.equal(w.plans[0].trainingMaxBases.filter(b=>b.blockId==='block2').length,0);
        const nextOpts=await controller.readInitialPercentageOptions({workspaceRevision:w.revision,planId});
        const stale=nextOpts.protocolAdvanceScopes.find(s=>s.blockId==='block2'&&s.slotId===identity(q.anchors[0]).slotId);
        assert.ok(stale,'stale future stage must remain reviewable');
        const id=identity(q.anchors[0]);
        const review=await controller.reviewInitialPercentageBasis({workspaceRevision:w.revision,planId,scopeId:stale.id,gymId:id.gymId,
            equipmentInstanceId:id.equipmentInstanceId,attachmentId:id.attachmentId,load:1,asOf:Date.UTC(2026,11,15,12),basisRevision:'future-earned',
            mode:'protocol_advance',manualInventory:inventory,reconstructEarnedStage:true});
        assert.equal(review.status,'operation_review',JSON.stringify(review).slice(0,6000));
        assert.equal(review.proposal.transition.earnedStageReconstruction.toStage,2);
        assert.deepEqual(review.proposal.plan.weeks.slice(0,2),w.plans[0].weeks.slice(0,2));
        console.log('M3E_NONFINAL_GZCLP_STAGE_RECONSTRUCTION',JSON.stringify({actualScreen:true,completedBlocks:2,untouchedFutureAnchors:true,staleFutureReviewable:true,earnedHoldOrIncrement:true,noPrematureBasis:true}));
    }
    if(reset)console.log('M3E_GZCLP_STAGE_THREE_RESET_LIFECYCLE',JSON.stringify({actualScreen:true,workouts:16,percentageSets,rebuilds,resetLoad:85,stageOneIssued:true,undoReapply:true,coldReplay:true,completedPrefixUnchanged:true}));
    console.log('M3E_EARNED_GZCLP_STAGE_RECONSTRUCTION',JSON.stringify({workouts:reset?16:8,sets,percentageSets,receipts,weeklySets:weeks.map(w=>w.audit.workingSets),advances,independentBases:true,exactLoads:true,coldReplay:true,rebuilds,actualScreen:true,undoReapply:true,completedPrefixUnchanged:true}));
});


// UI-F11: a real builder-produced day has ordinary accessories in addition
// to its two percentage slots. A synthetic two-exercise day cannot prove this.
for(const scheme of ['rippler','jt'])for(const withWarmups of [false,true])
test('actual named tiered builder partial completion preserves accessories and issues late entry '+scheme+' '+withWarmups,async()=>{
    const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
    const {createBrowserTrainingController}=await import('./browser-training-controller.mjs');
    const {reviewGymRegistryUpdate,applyGymRegistryUpdate}=await import('./gym-registry.mjs');
    const {fingerprint}=await import('./plan-operations.mjs');
    const {restoreWorkout,workoutReceipts}=await import('./session-runtime.mjs');
    const q=editBuilderTopology({...choices,name:'Real partial '+scheme,operation:'create_program',goal:'manual',
        experience:'intermediate',volumeApproach:'balanced',minutes:120,barbellCap:2,automaticPairing:'none',
        strengthStyle:'straight_curve',includeWarmups:withWarmups,allowTricepsOnLower:false,
        equipment:['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','bands'],
        musclePriorities:{},excludedExerciseIds:[],anchors:[],phases:[{phase:'hypertrophy_accumulation',weeks:3}]},scheme,4);
    const normal=normalizeBuilderChoices(q);assert.equal(normal.status,'builder_ready',normal.reason);
    let w={revision:0,plans:[],history:[]},serial=0,elapsedMs=0,day='2026-12-01',timebaseId='builder-partial';
    const store={read:async()=>structuredClone(w),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==w.revision||expected.fingerprint!==await fingerprint(w))return false;
        w=structuredClone(next);return true;
    }};
    const reopen=()=>createTrainingScreenSession(createBrowserTrainingController(store),{today:()=>day,
        clock:()=>({timebaseId,elapsedMs,wallMs:Date.parse(day+'T15:00Z')+elapsedMs}),
        newId:()=> 'builder-partial-'+(++serial)});
    let screen=reopen();await screen.read();
    const create=await screen.reviewCreatePlan({...normal,workspaceRevision:w.revision});
    assert.equal(create.status,'operation_review',JSON.stringify(create).slice(0,4000));
    assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:create.approvalFingerprint})).status,'transaction_committed');
    const initial=structuredClone(w.plans[0]),firstDay=initial.weeks[0].sessions[0],mains=firstDay.exercises.filter(e=>e.prescription.percentageProtocol);
    const accessories=firstDay.exercises.filter(e=>!e.prescription.percentageProtocol);
    assert.equal(mains.length,2);assert.ok(accessories.length>0);
    const primary=mains.find(e=>e.prescription.percentageProtocol.tier==='t1'),secondary=mains.find(e=>e.prescription.percentageProtocol.tier==='t2');
    assert.equal(primary.exerciseId,'back_squat');assert.equal(secondary.exerciseId,'rdl');
    const allExercises=[...new Set(initial.weeks.flatMap(w=>w.sessions.flatMap(d=>d.exercises.map(e=>e.exerciseId))))];
    const strengthExercises=new Set(initial.weeks.flatMap(w=>w.sessions.flatMap(d=>d.exercises.filter(e=>e.prescription.percentageProtocol).map(e=>e.exerciseId))));
    const gym={id:'g',label:'Registered fixture',active:true,equipment:q.equipment,stocks:[
        {id:'bar',label:'Bar stock',inventory:{kind:'grid',unit:'lb',minimum:45,maximum:500,increment:5}},
        {id:'accessory',label:'Accessory stock',inventory:{kind:'grid',unit:'lb',minimum:5,maximum:300,increment:5}}],
        movements:allExercises.map(exerciseId=>({exerciseId,defaultId:'A',variants:[{id:'A',label:'A',active:true,
            stockId:strengthExercises.has(exerciseId)?'bar':'accessory',attachments:['none'],defaultAttachmentId:'none'}]}))};
    const request={operationId:'builder-partial-gym',expectedWorkspaceRevision:w.revision,expectedRegistryRevision:0,defaultGymId:'g',gyms:[gym]};
    const gr=await reviewGymRegistryUpdate(w,request);assert.equal(gr.status,'gym_registry_review',JSON.stringify(gr));
    const ga=await applyGymRegistryUpdate(w,{request,review:gr,approval:{accepted:true,fingerprint:gr.approvalFingerprint}});
    assert.equal(ga.status,'gym_registry_update_ready',ga.reason);w=ga.workspace;screen=reopen();await screen.read();
    // Other days have explicit approved bases; only day one's pair uses
    // in-session discovery. This keeps calendar history genuine.
    const inWeekCase=scheme==='rippler'&&!withWarmups;
    const laterDays=initial.weeks[0].sessions.slice(inWeekCase?2:1);
    for(const e of laterDays.flatMap(s=>s.exercises.filter(e=>e.prescription.percentageProtocol))){
        const basis=await screen.reviewInitialPercentageBasis({workspaceRevision:w.revision,
            scopeId:JSON.stringify([initial.weeks[0].blockId,e.slotId,e.exerciseId]),gymId:'g',equipmentInstanceId:'A',attachmentId:'none',load:150});
        assert.equal(basis.status,'operation_review',JSON.stringify(basis).slice(0,3000));
        assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:basis.approvalFingerprint})).status,'transaction_committed');
    }
    const start=async(extra={})=>{
        const review=await screen.reviewStart({workspaceRevision:w.revision,...extra});
        assert.equal(review.status,'workout_start_review',JSON.stringify(review).slice(0,4000));
        assert.equal((await screen.acceptStart()).status,'training_ready');
    };
    const event=async(type,extra={})=>{elapsedMs+=1000;return screen.event({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,type,...extra});};
    const log=async(row,load=row.target.load??40,rir=row.target.rir)=>{const result=await event('complete',{rowId:row.id,actual:{load,reps:row.target.reps,rir,unit:'lb'}});
        assert.equal(result.status,'training_ready',JSON.stringify({row:row.id,result}).slice(0,3500));};
    const review=slotId=>screen.reviewSameWorkoutPercentage({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,slotId});
    const approve=r=>screen.acceptSameWorkoutPercentage({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,review:r,accepted:true});
    const performCalibration=async(slotId,load)=>{
        const rows=w.activeWorkout.rows.filter(r=>r.identity.slotId===slotId&&r.kind==='warmup');
        for(const row of rows.slice(0,-1))await log(row,45,null);
        await log(rows.at(-1),load,2);return review(slotId);
    };
    await start({percentageDiscoverySlotIds:[primary.slotId,secondary.slotId],percentageDiscoverySequence:'per-slot-v1'});
    const early=w.activeWorkout.rows.find(r=>r.identity.slotId===accessories[0].slotId&&r.kind==='working');
    const before=structuredClone(w);
    assert.equal((await event('complete',{rowId:early.id,actual:{load:40,reps:early.target.reps,rir:early.target.rir,unit:'lb'}})).reason,'CALIBRATION_MUST_BE_RESOLVED_FIRST');
    assert.deepEqual(w,before);
    const first=await performCalibration(primary.slotId,225);assert.equal(first.status,'same_workout_percentage_review',JSON.stringify(first));
    assert.equal((await approve(first)).status,'training_ready');
    for(const row of w.activeWorkout.rows.filter(r=>r.identity.slotId===primary.slotId&&r.kind==='working'))await log(row);
    const omitted=await performCalibration(secondary.slotId,45);
    assert.ok(['SAME_WORKOUT_PERCENTAGE_FORECAST_UNRESOLVED','SAME_WORKOUT_PERCENTAGE_BLOCK_FORECAST_UNRESOLVED'].includes(omitted.reason),JSON.stringify(omitted));
    const stop=()=>screen.finishPartialSameWorkoutPercentage({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,slotId:secondary.slotId,accepted:true});
    assert.equal((await stop()).reason,'EXACT_PARTIAL_PERCENTAGE_COMPLETION_REQUIRED');
    // In one configuration explicitly skip a whole accessory first visit,
    // and perform all others; never silently discard pending accessories.
    const skipSlot=withWarmups&&accessories.length>1?accessories.at(-1).slotId:null;
    const accessoryRows=w.activeWorkout.rows.filter(r=>accessories.some(e=>e.slotId===r.identity.slotId));
    for(const row of accessoryRows){
        if(row.identity.slotId===skipSlot)assert.equal((await event('skip',{rowId:row.id})).status,'training_ready');
        else await log(row);
    }
    const saved=structuredClone(w.activeWorkout);w=JSON.parse(JSON.stringify(w));screen=reopen();await screen.read();
    assert.equal((await stop()).status,'training_ready');
    assert.equal(w.activeWorkout,null);
    const done=w.finishedWorkouts.at(-1),derived=workoutReceipts(restoreWorkout(done).state);
    assert.deepEqual(restoreWorkout(done).state,done);
    assert.equal(derived.receipts.length,1+accessories.length);
    assert.ok(!derived.receipts.some(r=>r.identity.slotId===secondary.slotId));
    assert.deepEqual(derived.receipts,w.coachingReceipts);
    for(const receipt of derived.receipts){
        const rows=saved.rows.filter(r=>r.kind==='working'&&r.identity.slotId===receipt.identity.slotId);
        assert.deepEqual(receipt.sets.map(r=>r.status),rows.map(r=>r.status));
        assert.deepEqual(receipt.sets.filter(r=>r.status==='performed').map(r=>[r.load,r.reps,r.rir]),
            rows.filter(r=>r.status==='performed').map(r=>[r.actual.load,r.actual.reps,r.actual.rir]));
    }
    assert.deepEqual(derived.warmupReceipts,w.warmupReceipts);
    const firstReceipts=structuredClone(w.coachingReceipts),firstSnapshot=structuredClone(done);
    for(const date of ['2026-12-03','2026-12-05','2026-12-07']){
        day=date;elapsedMs=0;screen=reopen();await screen.read();
        if(inWeekCase&&date==='2026-12-03'){
            const expected=initial.weeks[0].sessions[1].exercises.filter(e=>e.prescription.percentageProtocol).map(e=>e.slotId);
            const saved=structuredClone(w);
            assert.equal(w.plans[0].weeks[0].status,'issued');
            const opts=await screen.readInitialPercentageOptions({workspaceRevision:w.revision});
            assert.deepEqual(opts.inWeekDiscoveryScopes.map(x=>x.slotId),expected);
            assert.ok(opts.inWeekDiscoveryScopes.every(x=>x.discoveryOnly&&x.bindings.length===1));
            assert.equal((await screen.reviewInitialPercentageBasis({workspaceRevision:w.revision,scopeId:opts.inWeekDiscoveryScopes[0].id,
                mode:'in_week_discovery',gymId:'g',equipmentInstanceId:'A',attachmentId:'none',load:150})).reason,'EXACT_IN_WORKOUT_FIRST_WEEK_DISCOVERY_REQUIRED');
            assert.deepEqual(w,saved);
            assert.notEqual((await screen.reviewStart({workspaceRevision:w.revision})).status,'workout_start_review');
            // An altered prior day's receipt cannot establish an independent unissued slot.
            w.coachingReceipts[0].sets[0].reps+=1;
            const corrupted=structuredClone(w);screen=reopen();await screen.read();
            assert.deepEqual((await screen.readInitialPercentageOptions({workspaceRevision:w.revision})).inWeekDiscoveryScopes,[]);
            assert.notEqual((await screen.reviewStart({workspaceRevision:w.revision,percentageDiscoverySlotIds:expected,percentageDiscoverySequence:'per-slot-v1'})).status,'workout_start_review');
            assert.deepEqual(w,corrupted);
            w=structuredClone(saved);screen=reopen();await screen.read();
            await start({percentageDiscoverySlotIds:expected,percentageDiscoverySequence:'per-slot-v1'});
            for(const slotId of expected){
                const found=await performCalibration(slotId,225);
                assert.equal(found.status,'same_workout_percentage_review',JSON.stringify(found).slice(0,4000));
                assert.equal((await approve(found)).status,'training_ready');
                for(const row of w.activeWorkout.rows.filter(r=>r.identity.slotId===slotId&&r.kind==='working'))await log(row);
            }
            console.log('M3E_FIRST_WEEK_UNISSUED_PERCENTAGE_DISCOVERY',JSON.stringify({actualScreen:true,scheme,slots:expected.length,priorReplayRequired:true,typedMaxRefused:true,corruptReceiptsRefused:true,approved:true}));
        }else await start();
        for(const row of w.activeWorkout.rows.filter(r=>r.status==='pending'))await log(row);
        assert.equal((await event('finish')).status,'training_ready');
    }
    assert.equal(w.plans[0].weeks[0].status,'completed');
    day='2026-12-08';elapsedMs=0;w=JSON.parse(JSON.stringify(w));screen=reopen();await screen.read();
    // The actual UI preparation projection must expose the replay-proven
    // late-entry choice; a missing initial basis is not enough authority.
    const options=await screen.readInitialPercentageOptions({workspaceRevision:w.revision});
    assert.equal(options.status,'initial_percentage_options_ready',JSON.stringify(options).slice(0,3000));
    assert.equal(options.scopes.some(s=>s.slotId===secondary.slotId),false);
    assert.equal(options.lateEntryScopes.length,1);
    const lateScope=options.lateEntryScopes[0];
    assert.equal(lateScope.slotId,secondary.slotId);assert.equal(lateScope.discoveryOnly,true);
    assert.equal(lateScope.lateEntry.omittedWorkoutId,firstSnapshot.workoutId);
    assert.equal(lateScope.bindings.length,1);assert.equal(lateScope.bindings[0].equipmentInstanceId,'A');
    assert.equal((await screen.reviewInitialPercentageBasis({workspaceRevision:w.revision,scopeId:lateScope.id,
        mode:'late_entry',gymId:'g',equipmentInstanceId:'A',attachmentId:'none',load:150})).reason,'EXACT_IN_WORKOUT_LATE_ENTRY_REQUIRED');
    const intact=structuredClone(w);
    w.finishedWorkouts[0].partialPercentageCompletion.eventId='forged-option';
    const damaged=structuredClone(w);screen=reopen();await screen.read();
    assert.deepEqual((await screen.readInitialPercentageOptions({workspaceRevision:w.revision})).lateEntryScopes,[]);
    assert.deepEqual(w,damaged);
    w=structuredClone(intact);screen=reopen();await screen.read();
    // The explicit late-entry choice is still required, even with all
    // accessory receipts present.
    assert.notEqual((await screen.reviewStart({workspaceRevision:w.revision})).status,'workout_start_review');
    if(skipSlot){
        const skipped=w.coachingReceipts.find(r=>r.identity.slotId===skipSlot);
        assert.equal(skipped.firstExposureLoad,'first-exposure-load-v2');
        assert.ok(skipped.sets.every(r=>r.status==='skipped'));
        const clean=structuredClone(w);
        skipped.sets[0].status='performed';
        const corrupt=structuredClone(w);screen=reopen();await screen.read();
        assert.notEqual((await screen.reviewStart({workspaceRevision:w.revision,percentageDiscoverySlotIds:[secondary.slotId]})).status,'workout_start_review');
        assert.deepEqual(w,corrupt);
        w=structuredClone(clean);screen=reopen();await screen.read();
    }
    await start({percentageDiscoverySlotIds:[secondary.slotId]});
    if(skipSlot){
        const rows=w.activeWorkout.rows.filter(r=>r.identity.slotId===skipSlot&&r.kind==='working');
        assert.ok(rows.length>0&&rows.every(r=>r.target.load===null));
    }
    const beforeReopen=await performCalibration(secondary.slotId,150);
    assert.equal(beforeReopen.status,'same_workout_percentage_review',JSON.stringify(beforeReopen));
    const actualBefore=structuredClone(w.activeWorkout.rows.find(r=>r.id===beforeReopen.basis.discovery.rowId));
    const beforeClock=structuredClone(w);timebaseId='builder-partial-reopen';elapsedMs+=2000;
    w=JSON.parse(JSON.stringify(w));screen=reopen();await screen.read();
    const clockArgs={workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,choice:'restart_remaining'};
    assert.equal((await screen.recoverClock({...clockArgs,accepted:false})).reason,'EXPLICIT_CLOCK_RECOVERY_REQUIRED');
    assert.deepEqual(w,beforeClock);
    const recovered=await screen.recoverClock({...clockArgs,accepted:true});
    assert.equal(recovered.status,'training_ready',JSON.stringify(recovered).slice(0,4000));
    assert.deepEqual(w.activeWorkout.rows.find(r=>r.id===actualBefore.id),actualBefore);
    const recoveredState=structuredClone(w);
    assert.notEqual((await approve(beforeReopen)).status,'training_ready');assert.deepEqual(w,recoveredState);
    const late=await review(secondary.slotId);
    assert.equal(late.status,'same_workout_percentage_review',JSON.stringify(late));
    assert.deepEqual(late.basis.discovery,beforeReopen.basis.discovery);
    assert.equal(late.basis.load,beforeReopen.basis.load);
    assert.deepEqual(late.targets,beforeReopen.targets);
    assert.deepEqual(restoreWorkout(w.activeWorkout).state,w.activeWorkout);
    console.log('M3E_PERCENTAGE_CALIBRATION_CLOCK_RECOVERY',JSON.stringify({scheme,withWarmups,actualScreen:true,exactActual:true,staleApprovalRefused:true,freshReview:true,sameForecast:true,coldReplay:true}));
    assert.equal(late.basis.discovery.lateEntry.omittedWorkoutId,firstSnapshot.workoutId);
    assert.equal((await approve(late)).status,'training_ready');
    for(const row of w.activeWorkout.rows.filter(r=>r.status==='pending'))await log(row);
    assert.equal((await event('finish')).status,'training_ready');
    assert.deepEqual(w.finishedWorkouts[0],firstSnapshot);
    assert.deepEqual(w.coachingReceipts.slice(0,firstReceipts.length),firstReceipts);
    assert.equal(w.coachingReceipts.filter(r=>r.identity.slotId===secondary.slotId).length,1);
    const clean=structuredClone(w),integrity=await screen.readProgramIntegrity({workspaceRevision:w.revision});
    assert.equal(integrity.status,'program_integrity_ready',JSON.stringify(integrity));
    assert.equal(integrity.summary.needsReview,0,JSON.stringify(integrity));
    assert.equal(integrity.plans[0].checks.find(c=>c.kind==='finished_workouts').checkedWorkouts,5);
    assert.deepEqual(w,clean);
    assert.notEqual((await screen.readProgramIntegrity({workspaceRevision:w.revision-1})).status,'program_integrity_ready');
    w.finishedWorkouts[0].partialPercentageCompletion.eventId='forged-integrity';
    const badIntegrity=structuredClone(w),report=await screen.readProgramIntegrity({workspaceRevision:w.revision});
    assert.equal(report.status,'program_integrity_ready');
    assert.ok(report.plans[0].checks.some(c=>c.kind==='finished_workouts'&&c.status==='review_required'));
    assert.ok(report.plans[0].checks.some(c=>c.kind==='discovered_bases'&&c.status==='review_required'));
    assert.deepEqual(w,badIntegrity);w=structuredClone(clean);
    console.log('M3E_READ_ONLY_PROGRAM_INTEGRITY',JSON.stringify({scheme,withWarmups,actualScreen:true,clean:integrity.summary,corruptSnapshotDetected:true,corruptBasisDetected:true,staleRefused:true,noWrites:true}));
    console.log('M3E_BUILDER_PARTIAL_ACCESSORIES',JSON.stringify({actualBuilder:true,actualScreen:true,scheme,withWarmups,
        accessories:accessories.length,explicitlySkippedAccessory:skipSlot!==null,firstWeekWorkouts:4,
        ordinaryLockedBeforeApproval:true,ordinaryUnlockedAfterApproval:true,unfinishedAccessoryRefused:true,
        exactReceipts:true,partialOmission:true,lateEntryCompleted:true,lateEntryOptionVerified:true,corruptOptionRefused:true,skippedAccessoryReissuedUnset:skipSlot!==null,coldReplay:true}));
});

for(const scenario of ['ordinary','focused','composed','composed_recovery','composed_recovery_dense','composed_recovery_dense_fine'])test('actual custom builder fixed program converts to adaptive Coach without changing authored days '+(scenario==='focused'?'advanced focused five-day':scenario==='composed'?'composed advanced constraints':scenario==='composed_recovery'?'composed actual bounded recovery refusal':scenario==='composed_recovery_dense'?'composed actual high volume recovery stock refusal':scenario==='composed_recovery_dense_fine'?'composed actual high volume recovery restoration':'ordinary three-day'),async()=>{
    const fine=scenario==='composed_recovery_dense_fine',dense=scenario==='composed_recovery_dense'||fine,highVolume=scenario==='focused'||dense,recovering=scenario==='composed_recovery'||dense,composed=scenario==='composed'||recovering;
    const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
    const {createBrowserTrainingController}=await import('./browser-training-controller.mjs');
    const {fingerprint}=await import('./plan-operations.mjs');
    const {startScheduledWorkout,applyScheduledWorkoutEvent}=await import('./scheduled-workout.mjs');
    const intents=highVolume?['upper','lower','push','pull','legs']:composed?['full','full','full']:['lower','upper','full'];
    const focus={chest:'high',triceps:'specialization',biceps:'high',traps:'high',forearms:'high',front_delts:'maintenance'};
    const q={...choices,name:'Custom Coach parity fixture',operation:'create_program',split:'custom',count:intents.length,
        customDayIntents:intents,minutes:120,experience:highVolume?'advanced':composed?'intermediate':'novice',volumeApproach:highVolume?'high_volume':'balanced',
        ...(composed?{maximumAccessorySets:dense?5:3,weeklyVolumeRamp:'flat',directSessionCaps:dense?{chest:6,biceps:5}:{chest:4,biceps:4}}:{}),
        automaticPairing:'none',equipment:['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','bands'],
        musclePriorities:highVolume?focus:{},anchors:[],excludedExerciseIds:highVolume?['conventional_deadlift','barbell_ohp']:[],
        includeWarmups:false,phases:[{phase:'hypertrophy_accumulation',weeks:4}],
        scheduleMode:'strict',scheduleAnchor:'2027-03-01',scheduleOffsets:highVolume?{d1:0,d2:1,d3:3,d4:4,d5:5}:{d1:0,d2:2,d3:4}};
    const normal=normalizeBuilderChoices(q);assert.equal(normal.status,'builder_ready',JSON.stringify(normal));
    let w={revision:0,plans:[],history:[{id:'old-reference'}]},day='2027-03-01',serial=0,ordinal=0;
    const store={read:async()=>structuredClone(w),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==w.revision||expected.fingerprint!==await fingerprint(w))return false;
        w=structuredClone(next);return true;}};
    const reopen=()=>createTrainingScreenSession(createBrowserTrainingController(store),{today:()=>day,
        clock:()=>({timebaseId:'custom-coach',wallMs:Date.parse(day+'T15:00Z'),elapsedMs:0}),newId:()=> 'custom-coach-'+(++serial)});
    let screen=reopen();await screen.read();
    const created=await screen.reviewCreatePlan({...normal,workspaceRevision:w.revision});assert.equal(created.status,'operation_review',JSON.stringify(created).slice(0,3000));
    assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:created.approvalFingerprint})).status,'transaction_committed');
    const authored=intents.map((intent,i)=>['d'+(i+1),intent]);
    const fixed=structuredClone(w);
    const convert=()=>screen.reviewPlanSettings({workspaceRevision:w.revision,kind:'coaching',preset:'auto_coach',permissions:{phase:recovering,...(composed?{exercises:false,split:false,frequency:false}:{})}});
    const changed=await convert();assert.equal(changed.status,'operation_review',JSON.stringify(changed).slice(0,4000));
    const emptyHistory=await screen.readCoachingDecisionHistory({workspaceRevision:w.revision});
    assert.equal(emptyHistory.status,'coaching_decision_history_ready',JSON.stringify(emptyHistory));
    assert.equal(emptyHistory.total,0);
    assert.deepEqual(w,fixed);
    assert.deepEqual(changed.proposal.plan.weeks,fixed.plans[0].weeks);assert.deepEqual(changed.proposal.plan.preferences,fixed.plans[0].preferences);
    assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:changed.approvalFingerprint})).status,'transaction_committed');
    const firstHistory=await screen.readCoachingDecisionHistory({workspaceRevision:w.revision});
    assert.equal(firstHistory.total,1);assert.equal(firstHistory.entries[0].outcome,'approved');
    assert.equal(firstHistory.entries[0].mayUndo,true);assert.equal(firstHistory.entries[0].sourcePlanRevision,fixed.plans[0].revision);
    assert.equal(firstHistory.entries[0].resultPlanRevision,w.plans[0].revision);
    assert.equal(firstHistory.entries[0].recordedAt,Date.parse(day+'T15:00Z'));
    w=JSON.parse(JSON.stringify(w));screen=reopen();await screen.read();
    const undoArgs={workspaceRevision:w.revision,operationId:firstHistory.entries[0].operationId,accepted:true};
    assert.equal((await screen.undoCoachingDecision({...undoArgs,accepted:false})).reason,'EXACT_COACHING_DECISION_UNDO_REQUIRED');
    assert.equal((await screen.undoCoachingDecision({...undoArgs,operationId:'not-a-coach-decision'})).reason,'EXACT_COACHING_DECISION_UNDO_REQUIRED');
    assert.equal((await screen.undoCoachingDecision(undoArgs)).status,'transaction_undone');
    const reversedHistory=await screen.readCoachingDecisionHistory({workspaceRevision:w.revision});
    assert.equal(reversedHistory.total,1);assert.equal(reversedHistory.entries[0].outcome,'undone');
    assert.equal(reversedHistory.entries[0].undo.resultPlanRevision,w.plans[0].revision);
    assert.equal(reversedHistory.entries[0].mayUndo,false);
    const second=await convert();assert.equal(second.status,'operation_review');
    assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:second.approvalFingerprint})).status,'transaction_committed');
    const omittedCalibrations=new Set();
    const performNext=({hardMisses=false}={})=>{
        const p=w.plans[0],entry=p.calendar.entries.find(x=>x.status==='planned'),week=p.weeks.find(x=>x.id===entry.weekId),session=week.sessions.find(s=>s.dayId===entry.dayId);
        assert.equal(typeof entry.date,'string','strict calendar must supply the actual date');
        day=entry.date;
        const equipment=session.exercises.map(e=>({slotId:e.slotId,gymId:'g',equipmentInstanceId:'stock:'+e.exerciseId,attachmentId:'none',
            inventory:{kind:'grid',unit:'lb',minimum:5,maximum:300,increment:fine?0.1:recovering?1:5},
            ...(!(w.coachingReceipts??[]).some(r=>r.identity.slotId===e.slotId&&r.identity.exerciseId===e.exerciseId)?{calibrationLoad:50}:{})}));
        const req={expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,planId:p.id,sessionId:entry.id,workoutId:'custom-coach-workout-'+(++ordinal),
            today:day,issuedAt:Date.parse(day+'T15:00Z'),equipment};
        let started=startScheduledWorkout(w,req);
        if(week.coachRecoveryDecision?.action==='review_productive_restoration'){
            const unchanged=structuredClone(w),reviewed=new Set();
            // Explicitly accept each exact productive/recovery receipt pair.
            // A first refusal is not a completed issuance or a silent bypass.
            while(['EXACT_PRODUCTIVE_RESTORATION_START_REVIEW_REQUIRED','EXACT_OMITTED_PRODUCTIVE_START_REVIEW_REQUIRED'].includes(started.reason)){
                const {slotId,restoration,reviewed:loadReview}=started.detail;
                assert.ok(!reviewed.has(slotId)&&restoration.approved===true);
                assert.equal(loadReview.status,'progression_review');
                assert.deepEqual(w,unchanged);
                const binding=req.equipment.find(e=>e.slotId===slotId);
                assert.ok(binding&&!binding.restoration);
                if(restoration.omittedRecoveryCalibration){
                    const q=restoration.omittedRecoveryCalibration;
                    assert.equal(loadReview.reason,'REVIEWED_OMITTED_PRODUCTIVE_CALIBRATION');
                    assert.equal(restoration.recoveryReceiptId,undefined);
                    assert.equal(q.policyVersion,'omitted-productive-calibration-v1');
                    assert.deepEqual(q.targets,loadReview.targets);
                    assert.ok(q.targets.every((t,i)=>Math.round(t.load*100)>=q.limits[i].minimum&&Math.round(t.load*100)<=q.limits[i].ceiling));
                    const forged=structuredClone(req);forged.equipment.find(e=>e.slotId===slotId).restoration=structuredClone(restoration);
                    forged.equipment.find(e=>e.slotId===slotId).restoration.omittedRecoveryCalibration.omittedWorkoutId='forged';
                    assert.equal(startScheduledWorkout(w,forged).reason,'OMITTED_PRODUCTIVE_CALIBRATION_APPROVAL_MISMATCH');
                    assert.deepEqual(w,unchanged);
                    omittedCalibrations.add(slotId);
                }
                if(restoration.reentryCalibration){
                    const q=restoration.reentryCalibration;
                    assert.equal(loadReview.reason,'REVIEWED_PRODUCTIVE_REENTRY_CALIBRATION');
                    assert.equal(q.policyVersion,'productive-reentry-calibration-v1');
                    assert.deepEqual(q.targets,loadReview.targets);
                    assert.ok(q.targets.every((t,i)=>Math.round(t.load*100)>=q.limits[i].minimum&&Math.round(t.load*100)<=q.limits[i].ceiling));
                    const forged=structuredClone(req);forged.equipment.find(e=>e.slotId===slotId).restoration=structuredClone(restoration);
                    forged.equipment.find(e=>e.slotId===slotId).restoration.reentryCalibration.targets[0].load+=1;
                    assert.equal(startScheduledWorkout(w,forged).reason,'PRODUCTIVE_REENTRY_CALIBRATION_APPROVAL_MISMATCH');
                    assert.deepEqual(w,unchanged);
                    console.log('M3E_PRODUCTIVE_REENTRY_CALIBRATION_REVIEW',JSON.stringify({slotId,normalBoundary:q.normalBoundary,targets:q.targets,
                        exactConsent:true,forgedRefused:true,noWrite:true,repFlex:!!q.context.repFlex,inRange:q.targets.every(t=>t.reps>=q.context.reps[0]&&t.reps<=q.context.reps[1]),stockIncrement:fine?0.1:1}));
                }
                if(!restoration.reentryCalibration&&!restoration.omittedRecoveryCalibration&&week.coachRecoveryDecision.nativeReplay){
                    const forged=structuredClone(req),bad=forged.equipment.find(e=>e.slotId===slotId);
                    bad.restoration={...structuredClone(restoration),productiveReceiptId:'forged-productive-receipt'};
                    assert.equal(startScheduledWorkout(w,forged).reason,'EXACT_NATIVE_PRODUCTIVE_RESTORATION_APPROVAL_MISMATCH');
                    assert.deepEqual(w,unchanged);
                }
                binding.restoration=structuredClone(restoration);
                reviewed.add(slotId);
                started=startScheduledWorkout(w,req);
            }
            if(dense&&!fine&&started.reason==='LOAD_REVIEW_REQUIRED'&&started.detail?.reviewed?.reason==='BOUNDARY_LOAD_REQUIRES_CALIBRATION'){
                const {minimum,ceiling,stockBelow,stockAbove}=started.detail.reviewed.detail.sharedLimits;
                assert.ok(minimum<=ceiling&&stockBelow<minimum&&stockAbove>ceiling);
                assert.deepEqual(w,unchanged);
                return {stockRefusal:true,minimum,ceiling,stockBelow,stockAbove,slotId:started.detail.slotId};
            }
            assert.equal(started.status,'training_ready',JSON.stringify({week:week.absoluteWeek,day,reviewedSlots:[...reviewed],result:started}).slice(0,6000));
            assert.ok(reviewed.size>0,'restored session must receive actual exact receipt review');
            assert.equal(req.equipment.filter(b=>b.restoration).length,reviewed.size,'every requested exact receipt review is supplied');
            for(const b of req.equipment.filter(b=>b.restoration?.omittedRecoveryCalibration)){
                const issued=started.workspace.activeWorkout.issuance.exercises.find(e=>e.identity.slotId===b.slotId);
                assert.deepEqual(issued.omittedProductiveCalibration,b.restoration.omittedRecoveryCalibration);
            }
            for(const b of req.equipment.filter(b=>b.restoration?.reentryCalibration)){
                const issued=started.workspace.activeWorkout.issuance.exercises.find(e=>e.identity.slotId===b.slotId);
                assert.deepEqual(issued.productiveReentryCalibration,b.restoration.reentryCalibration);
            }
            assert.deepEqual(w,unchanged);
        }
        assert.equal(started.status,'training_ready',JSON.stringify({week:week.absoluteWeek,day,result:started}).slice(0,3500));w=started.workspace;
        const event=(type,extra={})=>{const live=w.activeWorkout,r=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today:day,
            event:{id:'e'+live.revision,type,workoutId:live.workoutId,expectedRevision:live.revision,at:live.lastEventAt+1000,...extra}});
            assert.equal(r.status,'training_ready',JSON.stringify(r).slice(0,3000));w=r.workspace;};
        for(const row of w.activeWorkout.rows)event('complete',{rowId:row.id,actual:{load:row.target.load,reps:hardMisses?1:row.target.reps,rir:hardMisses?0:row.target.rir,unit:row.target.unit}});
        event('finish');
    };
    while(w.plans[0].weeks.some(x=>x.status!=='completed')){
        const nextWeek=w.plans[0].weeks.find(x=>x.status!=='completed');
        performNext({hardMisses:recovering&&nextWeek.absoluteWeek>=3});
    }
    assert.equal(ordinal,4*intents.length);
    day='2027-03-29';w=JSON.parse(JSON.stringify(w));screen=reopen();await screen.read();
    const before=structuredClone(w);let renewal=await screen.reviewNextBlock({workspaceRevision:w.revision});
    let approvedOmissions=null;
    if(recovering&&!dense){
        assert.equal(renewal.status,'renewal_waiting',JSON.stringify(renewal).slice(0,3000));
        assert.equal(renewal.detail?.action,'review_recovery_week');
        assert.equal(renewal.detail?.review?.detail?.detail?.reason,'ADAPTATION_OUTSIDE_BOUNDED_DOSE');
        assert.deepEqual(renewal.detail.review.detail.detail.detail,{original:80,proposedSets:68});
        assert.deepEqual(w,before);
        console.log('M3E_ADVANCED_CONSTRAINED_RECOVERY_REFUSAL',JSON.stringify({actualWorkouts:ordinal,productive:80,minimumTwoSetRoster:68,maximumRecovery:60,actualHardMissEvidence:true,noWrite:true,noSingleSetAccessories:true}));
        const {deriveBrowserRenewalInputs}=await import('./browser-renewal-inputs.mjs');
        const {deriveRecoveryConstruction}=await import('./recovery-construction.mjs');
        const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
        const inputs=await deriveBrowserRenewalInputs(w.plans[0],EXERCISES,'temporary-omission-preview');
        assert.equal(inputs.status,'renewal_inputs_ready',JSON.stringify(inputs).slice(0,2000));
        const reviewRequest={workspace:w,plan:w.plans[0],asOf:Date.parse(day+'T15:00Z'),
            constraints:inputs.recoveryConstraints,previewTemporaryAccessoryOmission:true};
        const preview=deriveRecoveryConstruction(reviewRequest);
        assert.equal(preview.status,'temporary_recovery_omission_review',JSON.stringify(preview).slice(0,6000));
        assert.equal(preview.originalSets,80);assert.ok(preview.proposedSets>=40&&preview.proposedSets<=60);
        assert.equal(preview.candidate.audit.status,'pass');
        assert.equal(preview.mayAccept,false);assert.equal(preview.mayAutoApply,false);
        const baseline=before.plans[0].weeks.at(-1);
        assert.deepEqual(preview.restorationBaseline,baseline.sessions.map(d=>({dayId:d.dayId,intent:d.intent??null,
            visits:d.exercises.map(e=>({slotId:e.slotId,exerciseId:e.exerciseId,sets:e.sets}))})));
        const omitted=new Set(preview.omissions.map(x=>x.slotId));
        assert.ok(omitted.size>0&&omitted.size===preview.omissions.length);
        for(const omission of preview.omissions){
            const e=baseline.sessions.flatMap(d=>d.exercises).find(e=>e.slotId===omission.slotId);
            assert.equal(e.prescription.role,'hypertrophy_isolation');assert.ok(!e.protected&&!e.userOwned&&!baseline.protectedSlotIds.includes(e.slotId));
            assert.ok(omission.recoverySetsOmitted>=2&&omission.hardMisses>0);
        }
        assert.deepEqual(preview.candidate.sessions.map(d=>[d.dayId,d.intent,d.exercises.map(e=>[e.slotId,e.exerciseId])]),
            baseline.sessions.map(d=>[d.dayId,d.intent,d.exercises.filter(e=>!omitted.has(e.slotId)).map(e=>[e.slotId,e.exerciseId])]));
        assert.ok(preview.candidate.sessions.flatMap(d=>d.exercises).every(e=>e.sets>=2&&e.sets<=q.maximumAccessorySets));
        assert.deepEqual(deriveRecoveryConstruction(reviewRequest),preview);
        assert.deepEqual(w,before);
        const corrupt=structuredClone(w);corrupt.coachingReceipts.at(-1).sets[0].reps+=1;
        assert.notEqual(deriveRecoveryConstruction({...reviewRequest,workspace:corrupt,plan:corrupt.plans[0]}).status,'temporary_recovery_omission_review');
        assert.deepEqual(w,before);
        console.log('M3E_TEMPORARY_RECOVERY_OMISSION_PREVIEW',JSON.stringify({actualWorkouts:ordinal,productive:80,proposed:preview.proposedSets,
            omissions:preview.omissions.length,exactBaseline:true,independentAudit:true,deterministic:true,corruptEvidenceRefused:true,noWrite:true,mayAccept:false}));
        renewal=await screen.reviewNextBlock({workspaceRevision:w.revision,reviewTemporaryAccessoryOmission:true});
        assert.equal(renewal.status,'renewal_review_ready',JSON.stringify(renewal).slice(0,7000));
        approvedOmissions=renewal.review.proposal.plan.weeks.at(-1).coachRecoveryDecision.temporaryAccessoryOmissions;
        assert.deepEqual(approvedOmissions,preview.omissions);
        assert.equal(renewal.review.proposal.plan.weeks.at(-1).audit.workingSets,60);
        assert.equal(renewal.review.proposal.plan.continuous.permissions.exercises,false);
        assert.deepEqual(w,before);
        const {applyPlanOperation}=await import('./plan-operations.mjs');
        const forged=structuredClone(renewal.review);
        forged.proposal.plan.weeks.at(-1).coachRecoveryDecision.temporaryAccessoryOmissions[0].exerciseId='forged';
        forged.approvalFingerprint=await fingerprint(forged.proposal);
        assert.equal((await applyPlanOperation(w,forged,{accepted:true,fingerprint:forged.approvalFingerprint})).reason,'ADVANCED_DOSE_CONTROL_REVIEW_CHANGED');
        assert.deepEqual(w,before);
    }
    assert.equal(renewal.status,'renewal_review_ready',JSON.stringify(renewal).slice(0,7000));
    if(recovering){
        const productive=before.plans[0].weeks.at(-1);
        assert.equal(renewal.action,'review_recovery_week',JSON.stringify(renewal).slice(0,2000));
        const reduced=renewal.review.proposal.plan.weeks.at(-1);
        assert.equal(reduced.phase,'recovery');assert.ok(reduced.audit.workingSets<productive.audit.workingSets);
        assert.deepEqual(w,before);
        const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
        const checkLimits=week=>{
            assert.equal(week.audit.status,'pass');
            assert.ok(week.sessions.flatMap(s=>s.exercises).every(e=>e.sets>=2&&e.sets<=q.maximumAccessorySets));
            for(const day of week.sessions)for(const [muscle,cap] of Object.entries(q.directSessionCaps))
                assert.ok(day.exercises.reduce((n,e)=>n+(EXERCISES.find(x=>x.id===e.exerciseId)?.muscles[muscle]?.credit===1?e.sets:0),0)<=cap);
            assert.deepEqual(week.sessions.map(s=>[s.dayId,s.intent]),authored);
            assert.ok(week.audit.days.every(d=>d.seconds<=7200));
        };
        checkLimits(reduced);
        const verifyConstrainedReplay=async review=>{
            const {applyPlanOperation}=await import('./plan-operations.mjs');
            const original=review.proposal.transition.advancedDoseRequest;
            assert.deepEqual(original,review.proposal.transition.automaticRecoveryRequest);
            assert.equal(original.construction,undefined,'derived construction is not a valid external recovery request');
            const forged=structuredClone(review);
            forged.proposal.transition.advancedDoseRequest={...original,construction:{kind:'explicit'}};
            forged.approvalFingerprint=await fingerprint(forged.proposal);
            const unchanged=structuredClone(w);
            const rejected=await applyPlanOperation(w,forged,{accepted:true,fingerprint:forged.approvalFingerprint});
            assert.equal(rejected.reason,'ADVANCED_DOSE_CONTROL_REVIEW_CHANGED',JSON.stringify(rejected).slice(0,3000));
            assert.deepEqual(w,unchanged);
        };
        await verifyConstrainedReplay(renewal.review);
        if(approvedOmissions){
            const refused=await screen.acceptPlanSettings({accepted:false,fingerprint:renewal.review.approvalFingerprint});
            assert.notEqual(refused.status,'transaction_committed');assert.deepEqual(w,before);
            // A decline need not retain the transient preview; explicitly rebuild.
            renewal=await screen.reviewNextBlock({workspaceRevision:w.revision,reviewTemporaryAccessoryOmission:true});
            assert.equal(renewal.status,'renewal_review_ready',JSON.stringify(renewal).slice(0,5000));
        }
        const recoveryCommit=await screen.acceptPlanSettings({accepted:true,fingerprint:renewal.review.approvalFingerprint});
        assert.equal(recoveryCommit.status,'transaction_committed',JSON.stringify({reason:recoveryCommit.reason,detail:recoveryCommit.detail}).slice(0,4000));
        for(const operation of ['optimize','refresh']){
            const saved=structuredClone(w),r=await screen.reviewReconstruction({workspaceRevision:w.revision,operation});
            assert.equal(r.status,'operation_unchanged',JSON.stringify(r).slice(0,4000));assert.deepEqual(w,saved);
        }
        while(w.plans[0].weeks.at(-1).status!=='completed')performNext();
        if(approvedOmissions){
            const reducedWeek=w.plans[0].weeks.at(-1);
            assert.equal(reducedWeek.audit.workingSets,60);assert.deepEqual(reducedWeek.coachRecoveryDecision.temporaryAccessoryOmissions,approvedOmissions);
            assert.ok(approvedOmissions.every(o=>!w.coachingReceipts.some(r=>r.weekId===reducedWeek.id&&r.identity.slotId===o.slotId)));
            console.log('M3E_TEMPORARY_RECOVERY_OMISSION_ACCEPTED',JSON.stringify({actualWorkouts:ordinal,productive:80,recovery:60,omissions:approvedOmissions.length,exactConsent:true,forgedRefused:true,optimizeRefresh:true,noInventedReceipts:true}));
        }
        day='2027-04-05';w=JSON.parse(JSON.stringify(w));screen=reopen();await screen.read();
        const returnReview=await screen.reviewNextBlock({workspaceRevision:w.revision});
        assert.equal(returnReview.status,'renewal_review_ready',JSON.stringify(returnReview).slice(0,7000));
        assert.equal(returnReview.action,'review_productive_restoration');
        const restored=returnReview.review.proposal.plan.weeks.at(-1);
        if(approvedOmissions)assert.deepEqual(restored.coachRecoveryDecision.restoredTemporaryAccessoryOmissions,approvedOmissions);
        checkLimits(restored);
        assert.equal(restored.audit.workingSets,productive.audit.workingSets);
        assert.deepEqual(restored.sessions.map(s=>s.exercises.map(e=>[e.slotId,e.exerciseId,e.sets])),
            productive.sessions.map(s=>s.exercises.map(e=>[e.slotId,e.exerciseId,e.sets])));
        assert.deepEqual(restored.audit.ledgers.map(l=>[l.id,l.actual]),productive.audit.ledgers.map(l=>[l.id,l.actual]));
        await verifyConstrainedReplay(returnReview.review);
        const restorationCommit=await screen.acceptPlanSettings({accepted:true,fingerprint:returnReview.review.approvalFingerprint});
        assert.equal(restorationCommit.status,'transaction_committed',JSON.stringify({reason:restorationCommit.reason,detail:restorationCommit.detail}).slice(0,4000));
        for(const operation of ['optimize','refresh']){
            const saved=structuredClone(w),r=await screen.reviewReconstruction({workspaceRevision:w.revision,operation});
            assert.equal(r.status,'operation_unchanged',JSON.stringify(r).slice(0,4000));assert.deepEqual(w,saved);
        }
        if(approvedOmissions){
            console.log('M3E_TEMPORARY_RECOVERY_PRODUCTIVE_PLAN_RESTORED',JSON.stringify({actualWorkouts:ordinal,productive:80,recovery:60,restored:80,exactRoster:true,exactDose:true,optimizeRefresh:true,noInventedReceipts:true}));
            assert.deepEqual(w.finishedWorkouts.slice(0,4*intents.length),before.finishedWorkouts);
        }
        while(w.plans[0].weeks.at(-1).status!=='completed'){
            const started=performNext();
            if(started?.stockRefusal){
                assert.equal(fine,false);assert.equal(w.activeWorkout??null,null);
                assert.deepEqual(w.finishedWorkouts.slice(0,4*intents.length),before.finishedWorkouts);
                console.log('M3E_ADVANCED_RESTORATION_STOCK_REFUSAL',JSON.stringify({actualWorkouts:w.finishedWorkouts.length,productive:productive.audit.workingSets,recovery:reduced.audit.workingSets,restored:restored.audit.workingSets,...started,noWrite:true,optimizeRefresh:true,forgedReplayRefused:true}));
                return;
            }
        }
        assert.equal(ordinal,6*intents.length);
        assert.deepEqual(w.finishedWorkouts.slice(0,4*intents.length),before.finishedWorkouts);
        assert.deepEqual(w.coachingReceipts.slice(0,before.coachingReceipts.length),before.coachingReceipts);
        if(approvedOmissions){
            assert.deepEqual([...omittedCalibrations].sort(),approvedOmissions.map(o=>o.slotId).sort());
            assert.ok(approvedOmissions.every(o=>!w.coachingReceipts.some(r=>r.weekId===w.plans[0].weeks.at(-2).id&&r.identity.slotId===o.slotId)));
            console.log('M3E_TEMPORARY_RECOVERY_OMISSION_FULL_LIFECYCLE',JSON.stringify({actualWorkouts:ordinal,productive:80,recovery:60,restored:80,omissions:approvedOmissions.length,exactCalibration:true,forgedRefused:true,noInventedReceipts:true,optimizeRefresh:true}));
        }
        console.log('M3E_ADVANCED_CONSTRAINED_RECOVERY_RESTORATION',JSON.stringify({actualWorkouts:ordinal,
            productive:productive.audit.workingSets,recovery:reduced.audit.workingSets,restored:restored.audit.workingSets,
            exactDirectDose:true,stableRoster:true,allCaps:true,optimizeRefresh:true,coldReplay:true,actualHistoryPreserved:true}));
        // A restored productive round is not two fresh comparable weeks.
        // Demand one explicit unchanged evidence week before ordinary coaching.
        day='2027-04-12';w=JSON.parse(JSON.stringify(w));screen=reopen();await screen.read();
        const restoredHistory=structuredClone(w),completedRestoration=w.plans[0].weeks.at(-1);
        const bridge=await screen.reviewNextBlock({workspaceRevision:w.revision});
        assert.equal(bridge.status,'renewal_review_ready',JSON.stringify(bridge).slice(0,6000));
        assert.equal(bridge.action,'review_evidence_maintenance');
        const evidenceWeek=bridge.review.proposal.plan.weeks.at(-1);
        checkLimits(evidenceWeek);
        assert.deepEqual(evidenceWeek.sessions,completedRestoration.sessions);
        assert.deepEqual(evidenceWeek.audit.ledgers.map(l=>[l.id,l.actual]),completedRestoration.audit.ledgers.map(l=>[l.id,l.actual]));
        assert.equal(evidenceWeek.coachMaintenanceDecision.action,'review_evidence_maintenance');
        assert.deepEqual(evidenceWeek.coachMaintenanceDecision.evidenceWeekIds,[completedRestoration.id]);
        assert.deepEqual(w,restoredHistory);
        const {applyPlanOperation}=await import('./plan-operations.mjs');
        const corrupt=structuredClone(w);
        corrupt.coachingReceipts.at(-1).sets[0].reps+=1;
        const corruptBefore=structuredClone(corrupt);
        const rejected=await applyPlanOperation(corrupt,bridge.review,{accepted:true,fingerprint:bridge.review.approvalFingerprint});
        assert.notEqual(rejected.status,'operation_applied_for_persistence');
        assert.deepEqual(corrupt,corruptBefore);
        assert.equal((await screen.acceptPlanSettings({accepted:false,fingerprint:bridge.review.approvalFingerprint})).reason,'EXACT_PLAN_SETTINGS_APPROVAL_REQUIRED');
        assert.deepEqual(w,restoredHistory);
        const bridgeCommit=await screen.acceptPlanSettings({accepted:true,fingerprint:bridge.review.approvalFingerprint});
        assert.equal(bridgeCommit.status,'transaction_committed',JSON.stringify(bridgeCommit).slice(0,5000));
        for(const operation of ['optimize','refresh']){
            const saved=structuredClone(w),r=await screen.reviewReconstruction({workspaceRevision:w.revision,operation});
            assert.equal(r.status,'operation_unchanged',JSON.stringify(r).slice(0,5000));assert.deepEqual(w,saved);
        }
        while(w.plans[0].weeks.at(-1).status!=='completed')performNext();
        assert.equal(ordinal,7*intents.length);
        assert.deepEqual(w.finishedWorkouts.slice(0,restoredHistory.finishedWorkouts.length),restoredHistory.finishedWorkouts);
        assert.deepEqual(w.coachingReceipts.slice(0,restoredHistory.coachingReceipts.length),restoredHistory.coachingReceipts);
        day='2027-04-19';w=JSON.parse(JSON.stringify(w));screen=reopen();await screen.read();
        const afterBridge=structuredClone(w),nextReview=await screen.reviewNextBlock({workspaceRevision:w.revision});
        assert.equal(nextReview.status,'renewal_review_ready',JSON.stringify(nextReview).slice(0,6000));
        assert.equal(nextReview.action,'review_maintain_structure');
        assert.equal(nextReview.review.proposal.plan.weeks.at(-1).audit.workingSets,productive.audit.workingSets);
        assert.deepEqual(w,afterBridge);
        console.log('M3E_ADVANCED_POST_RECOVERY_EVIDENCE_BRIDGE',JSON.stringify({actualWorkouts:ordinal,
            productive:productive.audit.workingSets,omissions:approvedOmissions?.length??0,
            exactPrescription:true,explicitConsent:true,corruptReceiptRefused:true,optimizeRefresh:true,
            actualEvidenceWeekComplete:true,nextOrdinaryMaintenance:true,historyPreserved:true,stockIncrement:fine?0.1:1}));
        return;
    }
    assert.equal(renewal.action,'review_maintain_structure');
    const coldHistory=await screen.readCoachingDecisionHistory({workspaceRevision:w.revision});
    assert.equal(coldHistory.total,2);assert.deepEqual(coldHistory.entries.map(e=>e.outcome),['approved','undone']);
    assert.ok(coldHistory.entries.every(e=>!e.mayUndo));
    assert.equal((await screen.undoCoachingDecision({workspaceRevision:w.revision,operationId:coldHistory.entries[0].operationId,accepted:true})).reason,'UNDO_SOURCE_CHANGED_OR_EXPIRED');
    assert.deepEqual(w,before);
    const next=renewal.review.proposal.plan.weeks.at(-1);
    assert.deepEqual(next.sessions.map(s=>[s.dayId,s.intent]),authored);
    assert.equal(next.audit.status,'pass');assert.deepEqual(w,before);
    const direct=x=>Object.fromEntries(x.audit.ledgers.filter(l=>['chest','triceps','biceps','traps','forearms'].some(m=>l.id==='direct.'+m)).map(l=>[l.id,l.actual]));
    if(highVolume||composed){
        const prior=before.plans[0].weeks.at(-1);
        assert.deepEqual(direct(next),direct(prior));
        assert.equal(next.audit.workingSets,prior.audit.workingSets);
        assert.ok(next.audit.days.every(d=>d.seconds<=7200));
        assert.ok(next.sessions.flatMap(s=>s.exercises).filter(e=>e.prescription.role.startsWith('hypertrophy_')).every(e=>e.sets>=2));
        assert.deepEqual(next.sessions.map(s=>s.exercises.map(e=>[e.slotId,e.exerciseId,e.sets])),
            prior.sessions.map(s=>s.exercises.map(e=>[e.slotId,e.exerciseId,e.sets])));
        if(highVolume)console.log('M3E_CUSTOM_HIGH_VOLUME_DOSE',JSON.stringify({directBefore:direct(prior),directAfter:direct(next),
            weeklySets:next.audit.workingSets,stableRoster:true,noSingleSetAccessories:true,timeCaps:true}));
        if(composed){
            const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
            assert.equal(next.audit.workingSets,80);
            assert.ok(next.sessions.flatMap(s=>s.exercises).every(e=>e.sets>=2&&e.sets<=3));
            for(const day of next.sessions)for(const [muscle,cap] of Object.entries(q.directSessionCaps))
                assert.ok(day.exercises.reduce((n,e)=>n+(EXERCISES.find(x=>x.id===e.exerciseId)?.muscles[muscle]?.credit===1?e.sets:0),0)<=cap);
            const blocked=await screen.reviewPlanSettings({workspaceRevision:w.revision,kind:'coaching',preset:'auto_coach',permissions:{phase:true}});
            assert.equal(blocked.reason,'ADVANCED_DOSE_CONTROL_SCOPE_REQUIRES_REVIEW');
            // A new review invalidates the previous screen proposal; repeat the exact renewal.
            const rereview=await screen.reviewNextBlock({workspaceRevision:w.revision});
            assert.equal(rereview.status,'renewal_review_ready');
            renewal.review=rereview.review;
            console.log('M3E_ADVANCED_DOSE_CONTROL_RENEWAL',JSON.stringify({weeklySets:80,cap:3,directCaps:true,flatRamp:true,stableRoster:true,unsafePermissionRefused:true}));
        }
    }
    assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:renewal.review.approvalFingerprint})).status,'transaction_committed');
    assert.deepEqual(w.plans[0].weeks.slice(0,4),before.plans[0].weeks);assert.deepEqual(w.coachingReceipts,before.coachingReceipts);
    while(w.plans[0].weeks.at(-1).status!=='completed')performNext();
    assert.equal(ordinal,5*intents.length);
    assert.deepEqual(w.finishedWorkouts.slice(0,4*intents.length),before.finishedWorkouts);assert.deepEqual(w.history,before.history);
    const finalHistory=await screen.readCoachingDecisionHistory({workspaceRevision:w.revision,limit:2});
    assert.equal(finalHistory.total,3);assert.equal(finalHistory.hasMore,true);
    assert.equal(finalHistory.entries[0].operation,'advance_continuous');
    assert.equal(finalHistory.entries[0].outcome,'approved');assert.equal(finalHistory.entries[0].mayUndo,false);
    assert.equal((await screen.readCoachingDecisionHistory({workspaceRevision:w.revision-1})).reason,'COACHING_HISTORY_STALE');
    const historyBefore=structuredClone(w),legacy=structuredClone(w);
    for(const r of legacy.operationJournal)delete r.decision;
    const oldController=createBrowserTrainingController({read:async()=>legacy,compareAndSwap:async()=>{throw Error('read-only');}});
    const old=await oldController.readCoachingDecisionHistory({workspaceRevision:legacy.revision,planId:legacy.plans[0].id});
    assert.equal(old.total,3);assert.ok(old.entries.every(e=>e.recordedAt===null&&e.resultPlanRevision===null));
    const corrupt=structuredClone(w);corrupt.operationJournal.find(r=>r.kind==='undo').approvalFingerprint='bad';
    const corruptController=createBrowserTrainingController({read:async()=>corrupt,compareAndSwap:async()=>{throw Error('read-only');}});
    assert.equal((await corruptController.readCoachingDecisionHistory({workspaceRevision:corrupt.revision,planId:corrupt.plans[0].id})).reason,'INVALID_COACHING_DECISION_UNDO_RECEIPT');
    assert.deepEqual(w,historyBefore);
    const decline=await screen.reviewPlanSettings({workspaceRevision:w.revision,kind:'coaching',preset:'guided'});
    assert.equal(decline.status,'operation_review',JSON.stringify(decline));
    assert.equal((await screen.declineCoachingReview({fingerprint:decline.approvalFingerprint,declined:false})).reason,'EXACT_COACHING_DECLINE_REQUIRED');
    assert.equal((await screen.declineCoachingReview({fingerprint:'wrong',declined:true})).reason,'EXACT_COACHING_DECLINE_REQUIRED');
    assert.deepEqual(w,historyBefore);
    const declined=await screen.declineCoachingReview({fingerprint:decline.approvalFingerprint,declined:true});
    assert.equal(declined.status,'coaching_decline_recorded',JSON.stringify(declined));
    assert.equal(w.revision,historyBefore.revision+1);
    assert.deepEqual(w.plans,historyBefore.plans);assert.deepEqual(w.finishedWorkouts,historyBefore.finishedWorkouts);
    assert.deepEqual(w.coachingReceipts,historyBefore.coachingReceipts);
    assert.equal((await screen.acceptPlanSettings({fingerprint:decline.approvalFingerprint,accepted:true})).reason,'EXACT_PLAN_SETTINGS_APPROVAL_REQUIRED');
    w=JSON.parse(JSON.stringify(w));screen=reopen();await screen.read();
    const disposition=await screen.readCoachingDecisionHistory({workspaceRevision:w.revision});
    assert.equal(disposition.total,4);assert.equal(disposition.coverage,'recorded_dispositions_only');
    assert.equal(disposition.entries[0].outcome,'declined');assert.equal(disposition.entries[0].resultPlanRevision,null);
    assert.equal(disposition.entries[0].mayUndo,false);
    assert.equal(disposition.entries[0].recordedAt,Date.parse(day+'T15:00Z'));
    assert.equal(disposition.entries[0].sourcePlanRevision,w.plans[0].revision);
    const retry=await createBrowserTrainingController(store).declineCoachingReview(decline,
        {operationId:declined.receipt.id,fingerprint:decline.approvalFingerprint,declined:true,recordedAt:declined.receipt.decision.recordedAt});
    assert.equal(retry.status,'coaching_decline_already_recorded');
    const reconsider=()=>screen.reviewPlanSettings({workspaceRevision:w.revision,kind:'coaching',preset:'guided'});
    const renewedProposal=await reconsider();assert.equal(renewedProposal.status,'operation_review');
    const beforeLink=structuredClone(w);
    assert.equal((await screen.acceptPlanSettings({fingerprint:renewedProposal.approvalFingerprint,accepted:true,reconsideredDeclineId:'unrelated'})).reason,'EXACT_COACHING_RECONSIDERATION_REQUIRED');
    assert.deepEqual(w,beforeLink);
    const exact=await reconsider();assert.equal(exact.status,'operation_review');
    const approved=await screen.acceptPlanSettings({fingerprint:exact.approvalFingerprint,accepted:true,reconsideredDeclineId:declined.receipt.id});
    assert.equal(approved.status,'transaction_committed',JSON.stringify(approved).slice(0,3000));
    w=JSON.parse(JSON.stringify(w));screen=reopen();await screen.read();
    const lineage=await screen.readCoachingDecisionHistory({workspaceRevision:w.revision});
    assert.equal(lineage.total,5);assert.equal(lineage.entries[0].reconsiders,declined.receipt.id);
    assert.equal(lineage.entries[1].outcome,'declined');assert.equal(lineage.entries[1].reconsideredBy,approved.receipt.id);
    const invalidLineage=structuredClone(w);invalidLineage.operationJournal.find(r=>r.id===approved.receipt.id).decision.reconsiders='forged';
    const invalidController=createBrowserTrainingController({read:async()=>invalidLineage,compareAndSwap:async()=>{throw Error('read-only');}});
    assert.equal((await invalidController.readCoachingDecisionHistory({workspaceRevision:w.revision,planId:w.plans[0].id})).reason,'INVALID_COACHING_RECONSIDERATION_LINK');
    const {createEncryptedWorkspaceBackup,verifyEncryptedWorkspaceBackup}=await import('./workspace-backup.mjs');
    const lineageBackup=await createEncryptedWorkspaceBackup(w,'synthetic-lineage-password');
    assert.equal(lineageBackup.status,'encrypted_backup_ready',JSON.stringify(lineageBackup).slice(0,1000));
    assert.equal((await verifyEncryptedWorkspaceBackup(lineageBackup.backup,'synthetic-lineage-password')).status,'encrypted_backup_verified');
    assert.equal((await createEncryptedWorkspaceBackup(invalidLineage,'synthetic-lineage-password')).reason,'INVALID_COACHING_DECISION_LINEAGE');
    console.log('M3E_COACHING_RECONSIDERATION_LINEAGE',JSON.stringify({actualScreen:true,explicitLink:true,declineRetained:true,exactCandidate:true,wrongLinkRefused:true,coldReplay:true,forgeryRefused:true,backupVerified:true}));
    console.log('M3E_COACHING_EXPLICIT_DECLINE',JSON.stringify({actualScreen:true,explicit:true,wrongConsentRefused:true,noProgramChange:true,
        noHistoryChange:true,coldReplay:true,idempotent:true,notUndoable:true,noResultRevision:true}));
    console.log('M3E_COACHING_DECISION_HISTORY',JSON.stringify({actualBuilder:true,actualScreen:true,approved:2,undone:1,
        previewsNotRecorded:true,exactRevision:true,realDate:true,coldReplay:true,expiredUndo:true,pagination:true,legacyUnknown:true,corruptRefused:true,readOnly:true}));
    console.log('M3E_CUSTOM_FIXED_ADAPTIVE_RENEWAL',JSON.stringify({actualBuilder:true,actualScreen:true,authoredDays:authored,strictCalendar:true,
        completedOriginalWorkouts:4*intents.length,completedRenewedWorkouts:intents.length,highVolume,renewedSets:next.audit.workingSets,historyUnchanged:true,undoReapply:true,coldReplay:true}));
});


test('actual advanced accessory cap composes with flat ramp and direct session caps without changing dose bounds',async()=>{
    const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
    const {compileAutomaticIntent,planAutomaticCycle}=await import('./automatic-intent.mjs');
    const {reviewPlanOperation,applyPlanOperation}=await import('./plan-operations.mjs');
    const q={...choices,name:'Composed accessory cap fixture',operation:'create_program',goal:'manual',split:'full_body',count:3,
        experience:'intermediate',volumeApproach:'balanced',minutes:120,barbellCap:2,automaticPairing:'none',strengthStyle:'straight_curve',
        equipment:['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','bands'],
        musclePriorities:{},anchors:[],excludedExerciseIds:[],phases:[{phase:'hypertrophy_accumulation',weeks:3}],
        maximumAccessorySets:3,weeklyVolumeRamp:'flat',directSessionCaps:{chest:4,biceps:4}};
    const draft={choices:q,lift:null,step:2},store=openBuilderDraftStore({scope:'accessory-cap',storage:inMemoryStorage()});
    assert.equal(store.write(draft),true);assert.deepEqual(store.read(),draft);
    assert.equal(normalizeBuilderChoices({...q,maximumAccessorySets:1}).reason,'ACCESSORY_SET_CAP_ORDINARY_FINITE_HYPERTROPHY_REQUIRED');
    const normalized=normalizeBuilderChoices(q),defaulted=normalizeBuilderChoices({...q,maximumAccessorySets:undefined});
    assert.equal(normalized.status,'builder_ready',JSON.stringify(normalized));assert.equal(defaulted.status,'builder_ready');
    assert.equal(defaulted.input.phases[0].maximumAccessorySets,4);
    const input={...normalized.input,catalog:EXERCISES};
    const compiled=compileAutomaticIntent(input),original=compileAutomaticIntent({...defaulted.input,catalog:EXERCISES});
    assert.equal(compiled.status,'automatic_intent_compiled');assert.equal(original.status,'automatic_intent_compiled');
    assert.deepEqual(compiled.contract.athleteDoseBounds,original.contract.athleteDoseBounds);
    const built=planAutomaticCycle(input);assert.equal(built.status,'cycle_constructed_for_review',JSON.stringify(built).slice(0,6000));
    for(const wk of built.proposal.weeks){
        assert.equal(wk.audit.status,'pass');
        for(const day of wk.sessions){
            assert.ok(day.exercises.filter(e=>e.prescription.role.startsWith('hypertrophy_')).every(e=>e.sets>=2&&e.sets<=3));
            for(const [muscle,cap] of Object.entries(q.directSessionCaps)){
                const dose=day.exercises.reduce((n,e)=>n+(EXERCISES.find(x=>x.id===e.exerciseId)?.muscles[muscle]?.credit===1?e.sets:0),0);
                assert.ok(dose<=cap);
            }
        }
    }
    const w={revision:0,plans:[],history:[]};
    const review=await reviewPlanOperation(w,{operation:'create_program',expectedWorkspaceRevision:0,targetPolicyVersion:'rewrite-v1',newPlanId:'accessory-cap',
        preferences:normalized.preferences,construction:{kind:'automatic',preferences:normalized.preferences,input},calendar:normalized.calendar,recordConstructionRecipe:true});
    assert.equal(review.status,'operation_review',JSON.stringify(review).slice(0,3000));
    const applied=await applyPlanOperation(w,review,{accepted:true,fingerprint:review.approvalFingerprint});
    assert.equal(applied.status,'operation_applied_for_persistence');
    assert.equal(applied.workspace.plans[0].preferences.maximumAccessorySets,3);
    assert.equal(applied.workspace.plans[0].constructionRecipe.input.phases[0].maximumAccessorySets,3);
    console.log('M3E_ADVANCED_ACCESSORY_CAP_COMPOSITION',JSON.stringify({actualConstruction:true,cap:3,flatRamp:true,directCaps:true,weeklyBoundsUnchanged:true,
        noSingleSets:true,recipePersisted:true,weeklySets:built.proposal.weeks.map(w=>w.audit.workingSets)}));
});
