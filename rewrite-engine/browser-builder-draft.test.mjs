import assert from 'node:assert/strict';
import {test} from 'node:test';
import {openBuilderDraftStore,PLAN_BUILDER_DRAFT_KEY} from './browser-builder-draft.mjs';
import {normalizeBuilderChoices,editBuilderTopology,removeBuilderBlock,unresolvedBuilderAnchors} from './browser-builder-choices.mjs';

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
    for(const raw of ['{', 'x'.repeat(250001), JSON.stringify({version:2,scope,draft:{choices,lift}}),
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
    assert.equal(store.write({...draft,step:5}),false);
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
