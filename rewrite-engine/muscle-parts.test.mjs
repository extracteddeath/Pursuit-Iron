// Haiden, Dec 30 2026: every breakdown lists every muscle, "including obliques,
// serratus, abs, brachialis, tibialis, all shoulder heads, upper back, lower
// back, lats" (muscle-parts.mjs), and the engine's own numbers don't move.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';
import {ORDER,LABEL,CORE_PARTS,withParts,muscleDose,ledgersWithParts} from './muscle-parts.mjs';
import {weekDose} from './program-audit.mjs';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';

const ONE=[{dayId:'d1',exercises:EXERCISES.map(e=>({exerciseId:e.id,sets:2}))}];
test('one list of muscles, and every lift trains only muscles on it',()=>{
    for(const k of ['obliques','serratus','abs','brachialis','tibialis','front_delts','side_delts','rear_delts','upper_back','lower_back','lats'])assert.ok(ORDER.includes(k),k);
    assert.ok(!ORDER.includes('core')&&!ORDER.includes('back')&&!ORDER.includes('shoulders'));
    assert.deepEqual(Object.keys(muscleDose({sessions:ONE})).filter(k=>k!=='back'&&!ORDER.includes(k)),[]);
    assert.ok(ORDER.every(k=>LABEL[k]));
});
test('the catalog and every other muscle\'s number stay as they were',()=>{
    const before=JSON.stringify(EXERCISES),was=weekDose({sessions:ONE},EXERCISES),now=muscleDose({sessions:ONE});
    assert.equal(JSON.stringify(EXERCISES),before);
    for(const k of Object.keys(was))if(!['core','calves'].includes(k)){assert.equal(now[k].sets,was[k].sets,k);assert.equal(now[k].direct,was[k].direct,k);}
    // Calves lose only the tibialis raises, which have a row of their own.
    assert.equal(now.calves.sets+now.tibialis.sets,was.calves.sets);
    // Each trunk lift is direct work for exactly one of the three.
    for(const e of EXERCISES.filter(x=>x.muscles.core?.credit===1))
        assert.equal(CORE_PARTS.filter(k=>withParts(e).muscles[k]?.credit===1).length,1,e.id);
});
test('one set counts the way Haiden picked (Dec 30)',()=>{
    const of=id=>{const m=withParts(EXERCISES.find(e=>e.id===id)).muscles;return k=>m[k]?.credit??0;};
    assert.equal(of('hammer')('brachialis'),1);assert.equal(of('bb-curl')('brachialis'),.5);
    const chop=of('cable-woodchop');assert.deepEqual(['obliques','serratus','abs'].map(chop),[1,.5,.25]);
    assert.equal(of('barbell_ohp')('serratus'),.25);assert.equal(of('pushup')('serratus'),.25);assert.equal(of('barbell_bench')('serratus'),0);
    const tib=of('tibialis-raise');assert.deepEqual([tib('tibialis'),tib('calves')],[1,0]);
    // Rows and pulldowns count for the brachialis what they count for the biceps.
    for(const e of EXERCISES.filter(x=>/_pull$/.test(x.movementFamily)&&x.muscles.biceps))assert.equal(withParts(e).muscles.brachialis.credit,e.muscles.biceps.credit,e.id);
});
test('a week read from its ledgers and from its lifts comes to the same',()=>{
    const direct=(L,k)=>(L.find(l=>l.id==='direct.'+k)?.actual??0)/1000;
    const saved=[{id:'direct.core',actual:0,min:4000},{id:'fractional.core',actual:0,min:0},{id:'direct.calves',actual:6000,min:2000},{id:'direct.chest',actual:3000,min:1000}];
    const week=[{dayId:'d1',exercises:[{exerciseId:'machine-crunch',sets:3},{exerciseId:'cable-woodchop',sets:2},{exerciseId:'tibialis-raise',sets:2},{exerciseId:'hammer',sets:4}]}];
    const L=ledgersWithParts(saved,week),dose=muscleDose({sessions:week});
    for(const k of ['abs','obliques','serratus','brachialis','tibialis'])assert.equal(direct(L,k),dose[k]?.direct??0,k);
    assert.equal(direct(L,'calves'),4);assert.equal(direct(L,'chest'),3);
    assert.ok(!L.some(l=>l.id.endsWith('.core')));
    assert.equal(L.find(l=>l.id==='direct.abs').min,2000,'what the oblique lifts leave of the week\'s minimum');
});
test('Plan, the program page, the editor and the muscle map list every muscle with the same sets',{timeout:300000},async()=>{
    let clock=Date.parse('2026-12-14T15:00:00Z');
    const e=await createSharedEngine({today:'2026-12-14',newId:randomUUID,now:()=>clock+=200});
    const call=async(m,a)=>{const r=JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a)));assert.equal(r.error,undefined,m+' '+r.message);return r.result;};
    assert.equal((await call('createPlanFromDraft',{state:{kind:0,goal:0,exp:1,split:'upper_lower',days:4,len:60,mus:{}},adv:{equipment:'full'}})).status,'transaction_committed');
    const plan=(await call('planWeeks')).weeks[0].muscles,detail=(await call('programDetail',{})).muscles.rows,editor=(await call('programEditor')).muscles,map=(await call('muscleMap')).muscles;
    for(const [name,rows] of Object.entries({plan:plan.map(m=>m.id),detail:detail.map(m=>m.key).sort((a,b)=>ORDER.indexOf(a)-ORDER.indexOf(b)),editor:editor.map(m=>m.key),map:map.map(m=>m.key)}))
        assert.deepEqual(rows,[...ORDER],name);
    for(const p of plan){
        assert.equal(p.direct,editor.find(m=>m.key===p.id).direct,p.name+' in the editor');
        assert.equal(p.direct,map.find(m=>m.key===p.id).planned.direct,p.name+' on the map');
        assert.equal(p.direct,detail.find(m=>m.key===p.id).direct,p.name+' on the program page');
    }
});
