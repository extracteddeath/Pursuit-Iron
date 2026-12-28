import test from 'node:test';
import assert from 'node:assert/strict';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {exerciseGroup,primaryRegions,EXERCISE_GROUPS} from './exercise-groups.mjs';
test('every lift has a group, and none is "Back"',()=>{
    for(const e of EXERCISES){const g=exerciseGroup(e);assert.ok(EXERCISE_GROUPS.includes(g),e.id+' '+g);}
});
test('pulldowns are Lats, rows Upper back, deadlifts Lower back',()=>{
    const named=n=>EXERCISES.find(e=>e.name===n);
    assert.equal(exerciseGroup(named('Lat Pulldown')),'Lats');
    assert.equal(exerciseGroup(named('Pull-Up')),'Lats');
    assert.equal(exerciseGroup(named('Barbell Row')),'Upper back');
    assert.equal(exerciseGroup(named('Seated Cable Row')),'Upper back');
    assert.equal(exerciseGroup(named('Deadlift')),'Lower back');
    assert.ok(!EXERCISES.some(e=>primaryRegions(e).includes('back')));
});
