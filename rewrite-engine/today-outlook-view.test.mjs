import test from 'node:test';
import assert from 'node:assert/strict';
import {outlookView} from './today-view.mjs';

test('today\'s plan by muscle reads plainly: no zeros, no raw ids, back as its regions',()=>{
    const v=outlookView({week:{absoluteWeek:1,completedCalendarSessions:0,explicitlySkippedSessions:0,outstandingCalendarSessions:5},
        session:{auditedPlannedSeconds:4790,directMilliSets:{'direct.abductors':0,'direct.back':7000,'direct.lats':7000,'direct.chest':3000,
            'direct.front_delts':0,'direct.lower_back':0,'direct.neck':0,'direct.rear_delts':4000,'direct.forearms':3000}},
        nextPlannedBlock:{phase:'strength_accumulation',absoluteWeek:6}});
    assert.equal(v.title,'Today\'s plan');
    assert.equal(v.week,'Week 1 · 5 workouts to go');
    assert.equal(v.time,'About 80 min');
    assert.deepEqual(v.muscles.map(m=>m.name+' '+m.text),['Lats 7 sets','Rear delts 4 sets','Chest 3 sets','Forearms 3 sets']);
    assert.equal(v.next,'Next block: Strength from week 6');
    const done=outlookView({week:{absoluteWeek:2,completedCalendarSessions:2,explicitlySkippedSessions:1,outstandingCalendarSessions:1},
        session:{auditedPlannedSeconds:600,directMilliSets:{'direct.back':1000}},nextPlannedBlock:null});
    assert.equal(done.week,'Week 2 · 2 done · 1 skipped · 1 workout to go');
    assert.deepEqual(done.muscles.map(m=>m.text),['1 set'],'back stays when no region is listed');
    assert.equal(outlookView(null),null);
});
