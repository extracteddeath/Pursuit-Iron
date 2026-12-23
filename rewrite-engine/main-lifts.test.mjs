import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultMainLifts} from './main-lifts.mjs';
import * as web from '../ui-next/models/strength-lifts.mjs';
import * as shared from './main-lifts.mjs';
import {BUILDER_SPLITS} from './browser-builder-choices.mjs';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';

const q={split:'ulppl',count:5,minutes:60,barbellCap:2,mainLifts:'strength'},any=()=>true;
test('strength and powerbuilding get squat, bench and deadlift; hypertrophy gets none',()=>{
    const ids=defaultMainLifts(q,EXERCISES,any).filter(a=>a.role==='primary_strength').map(a=>a.exerciseId).sort();
    assert.deepEqual(ids,['back_squat','barbell_bench','conventional_deadlift']);
    assert.deepEqual(defaultMainLifts({...q,mainLifts:'hypertrophy'},EXERCISES,any),[]);
});
test('only lifts the gym can do, within the barbell limit of each day',()=>{
    assert.ok(!defaultMainLifts(q,EXERCISES,e=>e.id!=='back_squat').some(a=>a.exerciseId==='back_squat'));
    assert.deepEqual(defaultMainLifts({...q,barbellCap:0},EXERCISES,any),[]);
    const days=defaultMainLifts({...q,split:'full_body',count:3,barbellCap:1},EXERCISES,any).map(a=>a.dayId);
    assert.equal(new Set(days).size,days.length);
});
test('placement is the web builder’s, for every split',()=>{
    for(const [split,counts] of Object.entries(BUILDER_SPLITS)){if(split==='custom')continue;
        for(const count of counts){const lifts=web.defaultLifts(1,split,count,60);
            assert.deepEqual(shared.placeLifts(split,count,shared.defaultLifts(1,split,count,60)).anchors,web.placeLifts(split,count,lifts).anchors,split+' '+count);}}
});
