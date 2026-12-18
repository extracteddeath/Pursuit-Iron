import test from 'node:test';
import assert from 'node:assert/strict';
import {projectOriginalWeekVolume} from './original-plan-read-model.mjs';
const catalog=[{id:'curl',muscles:{biceps:{credit:1},forearms:{credit:.5}}}];
const week={id:'w1',sessions:[{dayId:'d1',exercises:[{slotId:'s1',exerciseId:'curl',sets:4}]}],
    audit:{status:'pass',ledgers:[{id:'direct.biceps',actual:4000,min:3000,preferred:4000,max:6000},
        {id:'fractional.forearms',actual:1000,min:1000,preferred:2000,max:3000}]}};
test('original Plan volume is exact, read only, and does not invent bounds',()=>{
    const before=JSON.stringify(week),r=projectOriginalWeekVolume(week,catalog);
    assert.equal(r.status,'ready');assert.equal(r.workingSets,4);
    assert.deepEqual(r.direct,[{id:'direct.biceps',name:'biceps',kind:'direct',sets:4,bounds:{minimum:3,target:4,maximum:6}}]);
    assert.equal(r.credited.find(x=>x.name==='forearms').sets,2);
    assert.equal(r.credited.find(x=>x.name==='forearms').bounds,null);
    assert.equal(JSON.stringify(week),before);
    assert.equal(projectOriginalWeekVolume({...week,sessions:[{dayId:'d1',exercises:[{slotId:'s1',exerciseId:'missing',sets:4}]}]},catalog).status,'unavailable');
});
