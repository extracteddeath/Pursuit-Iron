// A started workout can be thrown away: nothing is recorded and the session
// is back on the calendar. Skipped sets can be brought back.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createSharedEngine} from './shared-host.mjs';

const CHOICES={name:'Discard',operation:'create_cycle',experience:'intermediate',volumeApproach:'balanced',minutes:60,barbellCap:2,
    equipment:['barbell','bench','rack','dumbbell','machine','cable'],musclePriorities:{},allowBodyweight:true,allowTricepsOnLower:true,allowSupersets:false,
    includeWarmups:false,automaticPairing:'none',strengthStyle:'top_backoff',split:'upper_lower',count:4,
    phases:[{phase:'hypertrophy_accumulation',weeks:4}],anchors:[],excludedExerciseIds:[]};

test('skip everything, finish is refused, a skip comes back, and discard reopens the session',{timeout:300000},async()=>{
    const e=await createSharedEngine({today:'2026-12-14',newId:randomUUID});
    const call=async(m,a)=>JSON.parse(await e.call(m,a===undefined?null:JSON.stringify(a))).result;
    assert.equal((await call('createPlanFromChoices',CHOICES)).status,'transaction_committed');
    let s=await call('read');
    const next=s.view.calendar.next;
    const ex=s.view.nextSession.session.exercises;
    let start=await call('reviewStart',{workspaceRevision:s.workspaceRevision,calibrations:[]});
    assert.equal(start.status,'workout_start_review',JSON.stringify(start).slice(0,600));
    assert.ok(['training_ready','training_screen_ready'].includes((await call('acceptStart',{})).status));
    const ev=async(type,extra={})=>{const s=await call('read');return call('event',{workspaceRevision:s.workspaceRevision,workoutRevision:s.view.activeWorkout.revision,type,...extra});};
    for(const r of (await call('read')).view.activeWorkout.rows.filter(r=>r.status==='pending'))
        assert.equal((await ev('skip',{rowId:r.id})).status,'training_ready');
    assert.equal((await ev('finish')).reason,'NO_COMPLETED_WORK');
    const first=(await call('read')).view.activeWorkout.rows[0];
    assert.equal((await ev('undo',{rowId:first.id})).status,'training_ready','a skipped set can be brought back');
    assert.equal((await call('read')).view.activeWorkout.rows[0].status,'pending');
    assert.equal((await ev('discard_workout')).reason,'EXPLICIT_EMPTY_DISCARD_APPROVAL_REQUIRED','discard needs approval');
    const d=await ev('discard_workout',{approved:true});
    assert.equal(d.status,'training_ready',JSON.stringify(d).slice(0,300));
    s=await call('read');
    assert.equal(s.view.activeWorkout,null);
    assert.equal(s.view.calendar.next.id,next.id,'the same session is next again');
    const h=await call('readHistory',{workspaceRevision:s.workspaceRevision,limit:5});
    assert.equal(h.workouts.length,0,'nothing reached history');
    start=await call('reviewStart',{workspaceRevision:s.workspaceRevision,calibrations:[]});
    assert.equal(start.status,'workout_start_review','again '+JSON.stringify(start).slice(0,600));
});
