import test from 'node:test';
import assert from 'node:assert/strict';
import {rankExercises,recordedRowScope,recordedScopeTrends} from './discovery-trends.mjs';
const exercise=(id,name,equipment,muscles,extra={})=>({id,name,equipment,muscles,...extra});
test('exercise search ranks exact compound terms, aliases, custom identity and international names',()=>{
    const a=exercise('db_curl','Dumbbell Curl',['dumbbell'],{biceps:{role:'primary',credit:1}});
    const b=exercise('db_press','Dumbbell Bench Press',['dumbbell'],{chest:{role:'primary',credit:1}});
    const c=exercise('cable_curl','Cable Curl',['cable'],{biceps:{role:'primary',credit:1}});
    const d=exercise('custom:curl','Café Curl',['dumbbell'],{biceps:{role:'primary',credit:1}},{aliases:['morning curl']});
    const e=exercise('custom:jp','スクワット',['barbell'],{quads:{role:'primary',credit:1}});
    const catalog=[d,b,c,a,e,{...d,name:'Old duplicate'}],before=structuredClone(catalog);
    assert.equal(rankExercises(catalog,'dumbbell curl')[0].id,a.id);
    assert.deepEqual(rankExercises(catalog,'db curl').map(x=>x.id).sort(),[a.id,d.id].sort());
    assert.deepEqual(rankExercises(catalog,'cable biceps').map(x=>x.id),[c.id]);
    assert.deepEqual(rankExercises(catalog,'cafe curl').map(x=>x.id),[d.id]);
    assert.deepEqual(rankExercises(catalog,'morning curl').map(x=>x.id),[d.id]);
    assert.deepEqual(rankExercises(catalog,'スクワット').map(x=>x.id),[e.id]);
    assert.deepEqual(rankExercises(catalog,'constructor'),[]);
    assert.deepEqual(rankExercises(catalog,'barbell curl'),[]);
    assert.equal(rankExercises(catalog,'').length,5);
    assert.deepEqual(catalog,before);
});
const row=(load,unit='lb',equipmentInstanceId='db',gymId='gym',attachmentId='none',reps=6,exerciseId='curl')=>({
    kind:'working',status:'performed',identity:{exerciseId,gymId,equipmentInstanceId,attachmentId},actual:{load,unit,reps}});
test('recorded trends separate exact unit, equipment, gym and attachment and ignore ineligible rows',()=>{
    const a={workoutId:'a',finishedAt:1000,rows:[row(30),row(35),row(15,'kg'),row(90,'lb','other'),
        row(40,'lb','db','other'),row(50,'lb','db','gym','handle'),row(0),row(90,'lb','db','gym','none',12),
        {...row(100),kind:'warmup'},{...row(120),status:'skipped'},row(20,'lb','db','gym','none',6,'band')]};
    const b={workoutId:'b',finishedAt:2000,rows:[row(40),row(20,'kg')]};
    const before=structuredClone([b,a]),r=recordedScopeTrends([b,a],id=>id==='curl');
    assert.equal(r.length,5);assert.equal(r.filter(x=>x.points.length===2).length,2);
    const exact=r.find(x=>x.scope===recordedRowScope(row(30)));
    assert.deepEqual(exact.points.map(x=>x.workoutId),['a','b']);
    assert.deepEqual(exact.points.map(x=>x.value),[42,48]);
    const metric=r.find(x=>x.unit==='kg');assert.deepEqual(metric.points.map(x=>x.value),[18,24]);
    assert.deepEqual([b,a],before);
    assert.equal(recordedRowScope(row(30,'unknown')),null);
    assert.equal(recordedRowScope({...row(30),identity:{exerciseId:'curl'}}),null);
    console.log('M3E_DISCOVERY_SCOPED_TRENDS',JSON.stringify({ranked:true,scopes:r.length,comparableSeries:2,readOnly:true}));
});
