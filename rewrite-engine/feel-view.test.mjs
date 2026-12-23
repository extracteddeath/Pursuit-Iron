import test from 'node:test';
import assert from 'node:assert/strict';
import {feelCard,feelCheckIn,feelOf} from './feel-view.mjs';
import {readinessModeFor} from './session-readiness.mjs';

test('How do you feel? stands for the daily check-in, and only beat up asks for advice',()=>{
    assert.equal(feelCard(null).chosen,null);
    for(const id of ['fresh','normal','beat_up']){
        const c=feelCheckIn(id,'2026-12-23');
        assert.equal(feelOf(c),id);assert.equal(feelCard(c).options.filter(o=>o.on).map(o=>o.id).join(),id);
        assert.equal(readinessModeFor('off',c),id==='beat_up'?'advisory':'off');
    }
    assert.equal(feelOf({energy:5,sleep:1,soreness:5}),'beat_up','any 1 or 2 is a hard day');
    assert.equal(feelOf({energy:4,sleep:3,soreness:5}),'normal');
    assert.equal(feelCheckIn('nope','2026-12-23'),null);
});
