// B1115: a main lift on a strength scheme shows the method it actually runs.
import test from 'node:test';
import assert from 'node:assert/strict';
import {METHODS,methodKey} from './today.mjs';
test('strength schemes and e1RM are named, plain methods unchanged',()=>{
    assert.equal(METHODS[methodKey({progressionMethod:'double',strengthScheme:{kind:'top_backoff'}})],'Top set + back-off');
    assert.equal(METHODS[methodKey({progressionMethod:'double',straightCurve:{}})],'Strength curve');
    assert.equal(METHODS[methodKey({progressionMethod:'e1rm'})],'e1RM autoregulation');
    assert.equal(METHODS[methodKey({progressionMethod:'dynamic'})],'Dynamic double progression');
    assert.equal(methodKey(null),null);
});
