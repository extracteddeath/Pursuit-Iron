import test from 'node:test';
import assert from 'node:assert/strict';
import {exerciseDirectory} from './exercise-directory.mjs';
import {EXERCISES,EXERCISE_MAP} from '../modules/next-engine/exercise-db.js';
import {compileTechnique,reviewTechniqueLoads} from './technique-policy.mjs';
import {compilePairSchedule,compileLiveAlternatingSchedule,normalizePairs,validateCatalogPairs} from './pair-policy.mjs';

test('directory covers all source IDs and retains their original search names without mutating the catalog',()=>{
    const before=JSON.stringify(EXERCISES),rows=exerciseDirectory();
    assert.deepEqual(new Set(rows.flatMap(r=>r.sourceIds)),new Set(EXERCISES.map(e=>e.id)));
    assert.equal(new Set(rows.map(r=>r.variantId)).size,rows.length);
    assert.equal(new Set(rows.map(r=>r.name.toLowerCase())).size,rows.length);
    for(const r of rows){
        assert.ok(r.sourceIds.includes(r.exerciseId));
        for(const id of r.sourceIds)assert.ok(r.searchNames.includes(EXERCISE_MAP.get(id).name));
        if(r.attachment)assert.ok(r.setups.length&&r.setups.every(s=>s.includes('attachment:'+r.attachment)));
    }
    assert.equal(JSON.stringify(EXERCISES),before);
});
test('history aliases merge in discovery only and exclusions survive',()=>{
    const rows=exerciseDirectory();
    assert.ok(rows.find(r=>r.exerciseId==='db_rdl').sourceIds.includes('db-rdl'));
    assert.ok(!exerciseDirectory({excludedExerciseIds:['db-rdl']}).some(r=>r.exerciseId==='db_rdl'));
    assert.ok(rows.some(r=>r.exerciseId==='paused_bench')&&rows.some(r=>r.exerciseId==='pause-bench'));
    assert.ok(rows.find(r=>r.variantId==='straight-bar-pushdown:straight_bar').sourceIds.includes('pushdown'));
});
test('attachment variants require stated station and attachment, unknown is distinct from absent',()=>{
    const extra=exerciseDirectory().filter(r=>r.explicitOnly);
    assert.ok(extra.length>=12);
    for(const r of extra){
        const lookup=gear=>exerciseDirectory({gear}).find(x=>x.variantId===r.variantId);
        assert.equal(r.gearMatch,null);
        assert.equal(lookup(r.setups[0]).gearMatch,true);
        assert.equal(lookup(r.setups[0].filter(k=>!k.startsWith('attachment:'))).gearMatch,false);
        assert.equal(lookup(['attachment:'+r.attachment]).gearMatch,false);
    }
    const rows=exerciseDirectory({gear:['cable','attachment:rope']});
    assert.equal(rows.find(x=>x.exerciseId==='dual-rope-pushdown').gearMatch,false);
    assert.equal(rows.find(x=>x.exerciseId==='rope-pushdown').gearMatch,true);
    assert.equal(rows.find(x=>x.exerciseId==='ez-pushdown').gearMatch,false);
});
const a={id:'a',exerciseId:'preacher_curl',role:'hypertrophy_isolation',dayId:'d',requiredSets:3,maximumSets:3,activeSeconds:35,restSeconds:90};
const b={...a,id:'b',exerciseId:'cable_triceps'};
const pair={id:'p',optionIds:['a','b'],kind:'superset',transitionSeconds:15};
test('no automatic superset without consent, no same-muscle discount, no hidden extension',()=>{
    const check=(ok,y)=>validateCatalogPairs({allowSupersets:ok,pairs:[pair]},[a,y],EXERCISE_MAP);
    assert.equal(check(false,b).reason,'SUPERSETS_NOT_AUTHORIZED');
    assert.equal(check(true,b).status,'pairs_ready');
    assert.equal(check(true,{...b,exerciseId:'cable_curl'}).reason,'SUPERSET_MUSCLE_INTERFERENCE');
    assert.equal(normalizePairs([pair],[a,{...b,extensionSeconds:25}]).status,'pair_unresolved');
    const clock=compilePairSchedule(a,b,3,15);
    assert.equal(clock.savedSeconds,235);
    assert.equal(clock.recoverySecondsA,90);
    assert.equal(clock.recoverySecondsB,90);
});
test('ordered sequence has no savings and preserves unequal doses, live alternating has an explicit tail',()=>{
    const short={...b,requiredSets:2,maximumSets:2};
    assert.equal(normalizePairs([pair],[a,short]).status,'pair_unresolved');
    const seq=normalizePairs([{...pair,kind:'ordered_sequence'}],[a,short]);
    assert.equal(seq.pairs[0].schedule,null);
    for(const [x,y,tail] of [[3,2,'A'],[2,3,'B']]){
        const schedule=compileLiveAlternatingSchedule(a,b,x,y,15);
        assert.equal(schedule.tailMember,tail);
        assert.equal(schedule.tailSets,1);
    }
});
test('extensions respect eligibility, time and zero extra straight-set credit',()=>{
    for(const [type,time] of [['myo_reps',120],['drop_set',90],['lengthened_partials',25]]){
        const compile=(level,phase,id='preacher_curl')=>compileTechnique(EXERCISE_MAP.get(id),'hypertrophy_isolation',phase,level,type);
        for(const level of ['intermediate','advanced']){
            const p=compile(level,'hypertrophy_accumulation').proposal;
            assert.equal(p.appliesTo,'last_working_set');
            assert.equal(p.extraSeconds,time);
            assert.equal(p.additionalWorkingSets,0);
            assert.equal(p.extraDoseCredit,0);
        }
        assert.equal(compile('novice','hypertrophy_accumulation').status,'technique_unresolved');
        for(const phase of ['peak','recovery','strength_accumulation'])assert.equal(compile('advanced',phase).status,'technique_unresolved');
        assert.equal(compile('advanced','mixed_accumulation','barbell_bench').status,'technique_unresolved');
    }
});
test('drop targets come from verified final set and cannot reuse an unavailable load',()=>{
    const technique=compileTechnique(EXERCISE_MAP.get('preacher_curl'),'hypertrophy_isolation','mixed_accumulation','advanced','drop_set').proposal;
    const baseSet={slotId:'s',receiptId:'r',position:3,kind:'working',verified:true,status:'performed',load:25,unit:'kg',reps:10,rir:1};
    const review=(loads,override={})=>reviewTechniqueLoads({technique,workingSets:3,slotId:'s',baseSet:{...baseSet,...override},inventory:{kind:'exact',unit:'kg',loads}});
    assert.deepEqual(review([15,20,25]).proposal.rows.map(r=>r.load),[20,15]);
    assert.equal(review([20,25]).reason,'EXTENSION_LOAD_UNAVAILABLE');
    assert.equal(review([15,20,25],{position:1}).reason,'VERIFIED_FINAL_WORKING_SET_REQUIRED');
});

test('configured options preserve the exact attachment and active station identity',()=>{
    const gym={id:'g',movements:[{exerciseId:'seated-row',variants:[
        {id:'s1',active:true,attachments:['rope','ez_bar']},{id:'s2',active:false,attachments:['ez_bar']}
    ]}]};
    const options=(key,gear)=>exerciseDirectory({gear},gym).find(r=>r.variantId==='seated-row:'+key).stationOptions;
    assert.deepEqual(options('ez_bar',['cablerow','attachment:ez_bar']),[
        {gymId:'g',exerciseId:'seated-row',equipmentInstanceId:'s1',attachmentId:'ez_bar'}]);
    assert.deepEqual(options('straight_bar',['cablerow','attachment:straight_bar']),[]);
    assert.deepEqual(options('ez_bar',[]),[]);
});
