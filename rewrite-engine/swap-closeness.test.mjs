// Swap choices list the closest lifts first (Haiden, Dec 28): a cross-body
// hammer curl offers the other brachialis curls before plain curls.
import test from 'node:test';
import assert from 'node:assert/strict';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {closeness} from './exercise-alternatives.mjs';

const byId=new Map(EXERCISES.map(e=>[e.id,e]));
const ranked=(id,ids)=>ids.map(x=>byId.get(x)).sort((a,b)=>closeness(byId.get(id),b)-closeness(byId.get(id),a)).map(e=>e.id);

test('a brachialis curl ranks other brachialis curls first',()=>{
    const order=ranked('cross-hammer',['machine-curl','preacher_curl','cable-curl','concentration-curl','hammer','incline-hammer','rope-hammer-curl'].filter(x=>byId.has(x)));
    assert.deepEqual(order.slice(0,3).sort(),['hammer','incline-hammer','rope-hammer-curl']);
    assert.ok(closeness(byId.get('cross-hammer'),byId.get('hammer'))>closeness(byId.get('cross-hammer'),byId.get('rope-hammer-curl')),'same equipment breaks the tie');
});
test('a plain lift does not gain a region it lacks',()=>{
    const src=byId.get('lat-pulldown');
    assert.ok(closeness(src,byId.get('cross-hammer'))<4);
});
import {curlShare,brachialisCurl} from './curl-bias.mjs';
test('the brachialis share counts hammer, reverse and pinwheel curls among the curl sets',()=>{
    assert.ok(brachialisCurl(byId.get('hammer'))&&brachialisCurl(byId.get('cross-hammer')));
    assert.ok(!brachialisCurl(byId.get('concentration-curl')));
    assert.deepEqual(curlShare([{exerciseId:'hammer',sets:3},{exerciseId:'concentration-curl',sets:2},{exerciseId:'lat-pulldown',sets:4}],EXERCISES),
        {label:'Brachialis curls',sets:3,of:5});
    assert.equal(curlShare([{exerciseId:'lat-pulldown',sets:4}],EXERCISES),null);
});
