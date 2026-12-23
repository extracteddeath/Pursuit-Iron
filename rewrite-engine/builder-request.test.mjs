import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewBuilderRequest} from './builder-request.mjs';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';

const draft=(extra={})=>({state:{kind:0,goal:2,exp:1,split:'full_body',days:3,len:60,mus:{}},...extra});
const bars=c=>c.anchors.filter(a=>EXERCISES.find(e=>e.id===a.exerciseId).flags.barbell);

test('the goal\'s default lifts bend to the gym and the barbell cap; the athlete\'s own do not',()=>{
    const full=reviewBuilderRequest(draft());
    assert.equal(full.status,'builder_request_ready');assert.ok(bars(full.choices).length>=3,'squat, bench and deadlift');
    const dumbbells=reviewBuilderRequest(draft({equip:{list:['dumbbell','bench']}}));
    assert.equal(dumbbells.status,'builder_request_ready');assert.deepEqual(dumbbells.choices.anchors,[]);
    const none=reviewBuilderRequest(draft({adv:{barbellCap:0}}));
    assert.equal(none.status,'builder_request_ready');assert.deepEqual(bars(none.choices),[]);
    const one=reviewBuilderRequest(draft({adv:{barbellCap:1}})),days=bars(one.choices).map(a=>a.dayId);
    assert.equal(one.status,'builder_request_ready');assert.ok(days.length);assert.equal(new Set(days).size,days.length,'one a day');
    const off={on:false,imp:'normal',n:1,variant:0};
    const own=reviewBuilderRequest(draft({adv:{barbellCap:0},lifts:{bench:{...off,on:true},squat:off,deadlift:off,ohp:off}}));
    assert.equal(own.reason,'MAIN_LIFTS_EXCEED_BARBELL_CAP','a lift the athlete picked is never dropped');
});
