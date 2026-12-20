import test from 'node:test';
import assert from 'node:assert/strict';
import {recapVolume,recapVolumeDisplay,recapRecordScope} from './recap-volume.mjs';
const catalog={
    curl:{equipment:['dumbbell'],flags:{bodyweight:false}},
    band:{equipment:['bands'],flags:{bodyweight:false}},
    pullup:{equipment:['bodyweight'],flags:{bodyweight:true}}
};
const row=(exerciseId,load,unit,reps,extra={})=>({kind:'working',status:'performed',identity:{exerciseId},actual:{load,unit,reps},...extra});
test('mixed resistance and units never form one total; zero-added bodyweight remains explicit',()=>{
    const rows=[row('curl',20,'lb',12),row('curl',15,'kg',8),row('band',10,'lb',15),row('pullup',0,'kg',10),
        row('pullup',5,'kg',5),row('unknown',12,'lb',4),row('curl',50,'lb',10,{kind:'warmup'}),
        row('curl',50,'lb',10,{status:'skipped'}),row('curl',50,'lb',10,{kind:'extension'})];
    const before=JSON.stringify(rows),r=recapVolume(rows,id=>catalog[id]);
    assert.deepEqual(r,{groups:[
        {kind:'added_bodyweight',unit:'kg',volume:25,sets:2,reps:15},
        {kind:'external',unit:'kg',volume:120,sets:1,reps:8},
        {kind:'external',unit:'lb',volume:240,sets:1,reps:12},
        {kind:'nominal_band',unit:'lb',volume:150,sets:1,reps:15},
        {kind:'recorded',unit:'lb',volume:48,sets:1,reps:4}],unclassified:0});
    const display=recapVolumeDisplay(r);
    assert.equal(display.heroValue,'Mixed');
    assert.equal(display.heroLabel,'load groups');
    assert.match(display.detail,/25 kg added/);
    assert.match(display.detail,/150 lb nominal/);
    assert.equal(JSON.stringify(rows),before);
});
test('single exact group, fractional load, invalid actuals, empty recap and record scope',()=>{
    const read=id=>catalog[id];
    assert.deepEqual(recapVolumeDisplay(recapVolume([row('curl',20.25,'lb',12)],read)),
        {heroValue:'243',heroLabel:'lb × reps',detail:'243 lb × reps'});
    assert.equal(recapVolumeDisplay(recapVolume([row('curl',20,'lb',12),row('curl',NaN,'kg',12)],read)).heroValue,'—');
    assert.equal(recapVolumeDisplay(recapVolume([],read)).heroValue,'—');
    assert.deepEqual(recapRecordScope(JSON.stringify(['curl','gym','db','none','kg'])),{exerciseId:'curl',unit:'kg'});
    assert.equal(recapRecordScope('["curl"]'),null);
    assert.equal(recapRecordScope('not-json'),null);
});
