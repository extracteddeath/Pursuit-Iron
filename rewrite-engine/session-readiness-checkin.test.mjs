import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewSessionReadiness,readinessCheckIn,readinessModeFor} from './session-readiness.mjs';

// The lifter's own check-in is advice: a low score asks for a review of the
// session options, and turns readiness on for that day only. Nothing changes
// the prescription; mayAutoApply stays false.
const catalog=[{id:'a',muscles:{chest:{credit:1}},fatigue:{systemic:2,axial:0,lowerBack:0}}];
const base={session:{exercises:[{exerciseId:'a',sets:3}]},catalog,asOf:Date.parse('2026-12-22T15:00Z'),
    workspaceRevision:1,planId:'p',planRevision:1,sessionId:'s'};
test('a check-in for today feeds readiness advice and never applies anything',()=>{
    const events=[{type:'daily_checkin',value:{date:'2026-12-22',energy:4,sleep:2,soreness:3,note:''}},
        {type:'daily_checkin',value:{date:'2026-12-22',energy:4,sleep:1,soreness:3,note:''}},
        {type:'daily_checkin',value:{date:'2026-12-21',energy:1,sleep:1,soreness:1,note:''}}];
    const today=readinessCheckIn(events,'2026-12-22');
    assert.deepEqual(today,{date:'2026-12-22',energy:4,sleep:1,soreness:3},'the latest report for the day');
    assert.equal(readinessCheckIn(events,'2026-12-23'),null,'yesterday\'s report is not today\'s');
    const none=reviewSessionReadiness(base);
    assert.equal(none.reviewRequired,false);
    const low=reviewSessionReadiness({...base,checkIn:today});
    assert.equal(low.status,'readiness_ready');assert.equal(low.reviewRequired,true);assert.equal(low.mayAutoApply,false);
    assert.deepEqual(low.signals,[{kind:'self_reported_low_readiness',date:'2026-12-22',low:['sleep'],energy:4,sleep:1,soreness:3}]);
    assert.equal(reviewSessionReadiness({...base,checkIn:{...today,sleep:4}}).reviewRequired,false,'a fine day asks nothing');
    assert.equal(reviewSessionReadiness({...base,checkIn:{...today,sleep:0}}).reason,'INVALID_READINESS_CHECKIN');
    assert.equal(readinessModeFor('off',today),'advisory');
    assert.equal(readinessModeFor('off',{...today,sleep:4}),'off');
    assert.equal(readinessModeFor('off',null),'off');
    assert.equal(readinessModeFor('review',today),'review','a stricter saved mode stays');
});
