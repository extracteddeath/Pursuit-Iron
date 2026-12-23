import test from 'node:test';
import assert from 'node:assert/strict';
import {setCardBar,setCardRir,setCardE1rm,standardBarInventory} from './logger-set-card.mjs';

const home={kind:'barbell',unit:'lb',barWeight:45,platePairs:[{weight:45,pairs:4},{weight:25,pairs:2},{weight:10,pairs:2},{weight:5,pairs:2},{weight:2.5,pairs:2}]};
test('the set card bar: the gym\'s plates, or a standard bar when none are registered',()=>{
    const b=setCardBar(home,'lb','220');
    assert.equal(b.text,'45 · 25 · 10 · 5 · 2.5 / side');assert.equal(b.preset,false);
    assert.deepEqual(b.plates.map(p=>[p.weight,p.color]),[[45,'pl45'],[25,'pl25'],[10,'pl10'],[5,'pl10'],[2.5,'amb']]);
    assert.ok(b.plates.every((p,i,a)=>i===0||p.height<=a[i-1].height),'heavier plates are taller');
    assert.equal(setCardBar(home,'lb','').text,'Bar 45 lb','nothing typed shows the empty bar');
    assert.equal(setCardBar(home,'lb','45').text,'Bar only · 45 lb');
    assert.match(setCardBar(home,'lb','221').text,/^Can’t make this load · nearby 220 \/ 225 lb$/);
    const preset=setCardBar(null,'lb','');assert.equal(preset.preset,true);assert.equal(preset.text,'Bar 45 lb');
    assert.equal(setCardBar(null,'lb','315').text,'45 · 45 · 45 / side');
    assert.equal(setCardBar(null,'kg','100').text,'25 · 15 / side');assert.equal(standardBarInventory('kg').barWeight,20);
});
test('RIR 0 to 4 with the plan as the goal, and the live e1RM',()=>{
    assert.deepEqual(setCardRir(2,'').map(v=>[v.label,v.goal,v.on]),[['0',false,false],['1',false,false],['2',true,false],['3',false,false],['4',false,false]]);
    assert.deepEqual(setCardRir(6,'5').filter(v=>v.goal||v.on).map(v=>v.value),[4],'above 4 is shown on 4');
    assert.equal(setCardRir(null,'1').some(v=>v.goal),false);
    assert.deepEqual(setCardE1rm('220','8','lb'),{value:278.67,text:'e1RM 279 lb'});
    assert.equal(setCardE1rm('','8','lb'),null);assert.equal(setCardE1rm('220','12','lb'),null,'past 10 reps the estimate is not given');
});
