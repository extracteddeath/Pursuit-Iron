import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewWarmupPreset,WARMUP_PRESETS} from './warmup-policy.mjs';

const barbell={kind:'barbell',unit:'lb',barWeight:45,platePairs:[{weight:45,pairs:2},{weight:25,pairs:1},{weight:10,pairs:1},{weight:5,pairs:1},{weight:2.5,pairs:1}]};
const db={kind:'exact',unit:'lb',loads:[10,15,20,25,30,35,40,45,50]};

test('standard ramp is the issued primary ramp, rounded to stock, opening with the empty bar',()=>{
    const r=reviewWarmupPreset({preset:'standard',target:225,inventory:barbell,emptyBar:45});
    assert.equal(r.status,'warmup_preset_ready');
    assert.deepEqual(r.targets.map(t=>[t.step,t.load,t.reps]),[['empty_bar',45,10],['ramp',110,5],['ramp',155,3],['primer',190,1]]);
    assert.ok(r.targets.every(t=>t.load<225));
    assert.equal(WARMUP_PRESETS.standard.length,3);
});
test('presets differ in length; minimal never adds the empty bar',()=>{
    const n=p=>reviewWarmupPreset({preset:p,target:225,inventory:barbell,emptyBar:45}).targets.length;
    assert.deepEqual(['minimal','express','standard','heavy_ramp'].map(n),[1,3,4,6]);
});
test('light working load: no duplicate or working-weight warm-ups',()=>{
    const r=reviewWarmupPreset({preset:'heavy_ramp',target:65,inventory:barbell,emptyBar:45});
    const loads=r.targets.map(t=>t.load);
    assert.deepEqual(loads,[...new Set(loads)].sort((a,b)=>a-b));
    assert.ok(loads.every(l=>l<65));
    assert.equal(r.targets[0].step,'empty_bar');
});
test('dumbbells use their own stock; nothing lighter gives an empty ramp',()=>{
    assert.deepEqual(reviewWarmupPreset({preset:'express',target:40,inventory:db}).targets.map(t=>t.load),[20,30]);
    assert.equal(reviewWarmupPreset({preset:'standard',target:10,inventory:db}).reason,'NO_LIGHTER_STOCK');
});
test('refuses unknown presets and loads that are not in stock',()=>{
    assert.equal(reviewWarmupPreset({preset:'fast',target:40,inventory:db}).reason,'UNKNOWN_WARMUP_PRESET');
    assert.equal(reviewWarmupPreset({preset:'standard',target:42,inventory:db}).reason,'INVALID_WARMUP_WORKING_BASE');
    assert.equal(reviewWarmupPreset({preset:'standard',target:225,inventory:barbell,emptyBar:44}).reason,'INVALID_EMPTY_BAR');
});
test('an empty bar near the working weight takes the reps and rest of the ramp step it stands in for',()=>{
    const inventory={kind:'grid',unit:'lb',minimum:45,maximum:500,increment:5};
    const sets=(target,preset='standard')=>reviewWarmupPreset({preset,target,inventory,emptyBar:45}).targets.map(t=>[t.load,t.reps,t.restSeconds]);
    assert.deepEqual(sets(55),[[45,3,90]]);
    assert.deepEqual(sets(55,'express'),[[45,2,90]]);
    assert.deepEqual(sets(65)[0],[45,5,60]);
    // A light bar still opens with 10 easy reps.
    assert.deepEqual(sets(135)[0],[45,10,45]);
});
