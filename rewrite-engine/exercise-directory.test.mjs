import test from 'node:test';
import assert from 'node:assert/strict';
import {exerciseDirectory,variationHistoryScope} from './exercise-directory.mjs';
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
    const extra=exerciseDirectory().filter(r=>r.explicitOnly&&r.attachment);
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

test('confirmed aliases, grip differences and reclined presses retain separate history',()=>{
    const rows=exerciseDirectory({selectedVariantIds:['barbell_ohp','rope-pushdown:rope']});
    const by=id=>rows.find(r=>r.variantId===id);
    assert.equal(by('deadlift'),undefined);
    assert.ok(by('conventional_deadlift').sourceIds.includes('deadlift'));
    assert.equal(by('conventional_deadlift@hook-grip').manualExecution,true);
    assert.equal(by('conventional_deadlift@hook-grip').explicitOnly,true);
    assert.ok(by('cross-hammer').sourceIds.includes('pinwheel-curl'));
    for(const id of ['ad-press-barbell','ad-press-smith']){
        assert.match(by(id).name,/Anterior Deltoid Press.*Reclined/);
        assert.ok(by(id).searchNames.some(s=>s.includes('AD Press')));
        assert.ok(by(id).repeatsSelection);
    }
    assert.ok(by('dual-rope-pushdown:dual_rope').repeatsSelection);
    assert.ok(!by('overhead_cable_triceps:rope').repeatsSelection);
    assert.ok(!exerciseDirectory({excludedExerciseIds:['deadlift']}).some(r=>r.exerciseId==='conventional_deadlift'));
});
test('history comparison requires the same execution and exact equipment identity',()=>{
    const rows=exerciseDirectory();
    const row=rows.find(r=>r.variantId==='cable_curl:straight_bar@reverse-grip');
    const now={exerciseId:row.exerciseId,variantId:row.variantId,attachmentId:'straight_bar',gymId:'g',
        equipmentInstanceId:'c1',unit:'kg',loadingMode:'cable_stack',side:'both',setupId:'low'};
    assert.equal(variationHistoryScope(row,{...now},now),'comparable');
    for(const k of Object.keys(now)){
        const prior={...now};
        delete prior[k];
        assert.notEqual(variationHistoryScope(row,prior,now),'comparable',k);
        assert.notEqual(variationHistoryScope(row,{...now,[k]:'changed'},now),'comparable',k);
    }
    const dl=rows.find(r=>r.variantId==='conventional_deadlift');
    const current={...now,exerciseId:dl.exerciseId,variantId:dl.variantId,attachmentId:'none',loadingMode:'barbell_total'};
    assert.equal(variationHistoryScope(dl,{...current,exerciseId:'deadlift'},current),'review');
});
test('Double Rope, wrist and ankle cuffs require independent station and inventory choices',()=>{
    for(const [exerciseId,key] of [['dual-rope-pushdown','dual_rope'],['cuff-cable-lat-raise','wrist_cuff'],['cable-kickback','ankle_strap']]){
        const gym={id:'g',movements:[{exerciseId,variants:[
            {id:'a',active:true,attachments:[key]},{id:'b',active:true,attachments:['rope','single_handle']}
        ]}]};
        const lookup=gear=>exerciseDirectory({gear},gym).find(r=>r.exerciseId===exerciseId);
        const gear=['cable','attachment:'+key];
        assert.equal(lookup(gear).gearMatch,true);
        assert.deepEqual(lookup(gear).stationOptions.map(s=>s.equipmentInstanceId),['a']);
        assert.equal(lookup(['cable','attachment:rope']).stationOptions.length,0);
    }
});
test('manual variations require setup review and retain base gear constraints',()=>{
    const rows=exerciseDirectory({gear:[]});
    const variants=rows.filter(r=>r.manualExecution);
    assert.ok(variants.length>=73);
    for(const r of variants){
        assert.ok(r.explicitOnly&&r.requiresSetupReview);
        assert.equal(r.gearMatch,false,r.variantId);
        assert.equal(r.selectionGroup,rows.find(x=>x.variantId===r.variantId.split('@')[0]).selectionGroup);
    }
});
