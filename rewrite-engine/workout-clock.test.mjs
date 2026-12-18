import test from 'node:test';
import assert from 'node:assert/strict';
import {issueWorkout,reduceWorkout,restoreWorkout} from './session-runtime.mjs';
import {captureWorkoutClock,projectWorkoutClock,reviewWorkoutClockRecovery,clockInterruptedExposure,timerIdentity,reviewRestAlert,reconcileRestAlert} from './workout-clock.mjs';
import {workoutReceipts} from './session-runtime.mjs';
import {performanceComparisonContext,reviewPerformanceReceipts} from './performance-records.mjs';
import {constrainAmplifierProgression} from './amplifier-progression.mjs';
import {resolveLoadInventory} from './load-inventory.mjs';
const wall=Date.UTC(2026,11,4,15),identity={slotId:'upper:curl',exerciseId:'db_curl',
    gymId:'gym',equipmentInstanceId:'db',attachmentId:'none'};
const target={kind:'working',load:35,reps:8,rir:2,unit:'lb',restSeconds:90,owner:'prescription'};
function sample(elapsedMs,wallMs=wall+elapsedMs,timebaseId='boot-a'){return {elapsedMs,wallMs,timebaseId};}
function setup(){
    const issued=issueWorkout({workoutId:'clock-workout',planRevision:'1',issuedAt:wall,
        exercises:[{identity,unit:'lb',targets:[target,target,target]}]});
    assert.equal(issued.status,'session_ready');
    const state=issued.state;
    const logged=reduceWorkout(state,{id:'first',type:'complete',workoutId:state.workoutId,
        expectedRevision:state.revision,at:wall+1000,rowId:state.rows[0].id,
        actual:{load:35,reps:8,rir:2,unit:'lb'}});
    assert.equal(logged.status,'session_ready');return logged.state;
}
test('monotonic clock preserves timer through wall rollback, forward jump and process reopen',()=>{
    const state=setup(),before=structuredClone(state);
    const anchor=captureWorkoutClock(state,sample(1000)).anchor;
    const restored=restoreWorkout(JSON.parse(JSON.stringify(state))).state;
    const persisted=JSON.parse(JSON.stringify(anchor));
    for(const wallTime of [wall-3600000,wall+86400000,wall+31000]){
        const read=projectWorkoutClock(restored,persisted,sample(31000,wallTime));
        assert.equal(read.status,'workout_clock_ready');
        assert.equal(read.remainingSeconds,60);
        assert.equal(read.logicalNow,wall+31000);
        assert.equal(read.wallDiscontinuity,wallTime!==wall+31000);
    }
    assert.equal(projectWorkoutClock(state,anchor,sample(91000,wall-3600000)).remainingSeconds,0);
    assert.equal(projectWorkoutClock(state,anchor,sample(999999)).remainingSeconds,0);
    assert.deepEqual(state,before);
});
test('clock anchors reject reboot, stale revision, timer mismatch and monotonic rollback',()=>{
    const s=setup(),anchor=captureWorkoutClock(s,sample(1000)).anchor;
    assert.equal(projectWorkoutClock(s,anchor,sample(10,wall+2000,'boot-b')).reason,'CLOCK_TIMEBASE_CHANGED_REVIEW_REQUIRED');
    assert.equal(projectWorkoutClock(s,anchor,sample(999)).reason,'MONOTONIC_CLOCK_ROLLBACK');
    assert.equal(projectWorkoutClock(s,{...anchor,revision:0},sample(2000)).reason,'STALE_WORKOUT_CLOCK_ANCHOR');
    assert.equal(projectWorkoutClock(s,{...anchor,timerIdentity:null},sample(2000)).reason,'STALE_WORKOUT_CLOCK_ANCHOR');
    assert.equal(projectWorkoutClock(s,anchor,{...sample(2000),elapsedMs:NaN}).reason,'INVALID_WORKOUT_CLOCK_SAMPLE');
});
test('normalized event timestamps continue logging after wall rollback without changing earlier actuals',()=>{
    const s=setup(),anchor=captureWorkoutClock(s,sample(1000)).anchor;
    const observation=sample(92000,wall-3600000);
    const read=projectWorkoutClock(s,anchor,observation);
    const logged=reduceWorkout(s,{id:'second',type:'complete',workoutId:s.workoutId,
        expectedRevision:s.revision,at:read.logicalNow,rowId:s.rows[1].id,
        actual:{load:35,reps:9,rir:2,unit:'lb'}});
    assert.equal(logged.status,'session_ready');
    assert.deepEqual(logged.state.rows[0],s.rows[0]);
    const next=captureWorkoutClock(logged.state,observation).anchor;
    const resumed=projectWorkoutClock(logged.state,next,sample(102000,wall-3590000));
    assert.equal(resumed.remainingSeconds,80);
    assert.equal(projectWorkoutClock(logged.state,anchor,observation).reason,'STALE_WORKOUT_CLOCK_ANCHOR');
    assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(logged.state))).state,logged.state);
});

test('clock-interrupted straight work remains logged but cannot award automatic overload or comparable plateau evidence',()=>{
    let s=setup();
    const anchor=captureWorkoutClock(s,sample(1000)).anchor;
    const q=reviewWorkoutClockRecovery(s,anchor,sample(2000,wall+600000,'boot-b'),'restart_remaining');
    const apply=(type,extra={})=>{
        const r=reduceWorkout(s,{id:'event-'+s.revision,type,workoutId:s.workoutId,
            expectedRevision:s.revision,at:s.lastEventAt+1000,...extra});
        assert.equal(r.status,'session_ready',JSON.stringify(r));s=r.state;
    };
    apply('recover_clock',{at:q.at,recovery:q,approved:true});
    assert.equal(clockInterruptedExposure(s,identity.slotId),false);
    for(const row of s.rows.filter(r=>r.status==='pending'))apply('complete',{rowId:row.id,
        actual:{load:35,reps:10,rir:2,unit:'lb'}});
    apply('finish');
    s=restoreWorkout(JSON.parse(JSON.stringify(s))).state;
    const r=workoutReceipts(s).receipts[0];
    assert.equal(clockInterruptedExposure(s,identity.slotId),true);
    assert.equal(clockInterruptedExposure(s,'unrelated-slot'),false);
    assert.equal(r.sets.length,3);assert.ok(r.sets.every(x=>x.status==='performed'));
    const context={phase:'hypertrophy_accumulation',method:'double',sets:3,reps:[8,10],rir:2};
    const review=reviewPerformanceReceipts([{...r,progressionContext:context,...performanceComparisonContext(s,r)}]);
    assert.equal(Object.values(review.plateaus)[0].status,'insufficient_comparable_history');
    const candidate={status:'progression_review',reason:'ALL_SETS_EARNED_NEXT_INCREMENT',
        referenceId:r.receiptId,targets:[1,2,3].map(position=>({position,load:40,reps:8,rir:2,unit:'lb'}))};
    const constrained=constrainAmplifierProgression({workspace:{finishedWorkouts:[s],coachingReceipts:[r]},
        reviewed:candidate,identity,unit:'lb',context,inventory:resolveLoadInventory({kind:'grid',unit:'lb',minimum:5,maximum:100,increment:5})});
    assert.equal(constrained.reason,'HOLD_AFTER_CLOCK_INTERRUPTION',JSON.stringify(constrained));
    assert.ok(constrained.targets.every(x=>x.load===35));
    assert.equal(constrained.evidence.amplifierGuard.clockInterrupted,true);
});

test('original pause, resume and retained maximum are replayed without changing issued or actual rows',()=>{
    let s=setup();
    const rows=structuredClone(s.rows),legacyIdentity=timerIdentity(s);
    assert.equal(JSON.parse(legacyIdentity).length,4);
    function apply(type,at,extra={}){
        const result=reduceWorkout(s,{id:'rest-'+s.revision,workoutId:s.workoutId,
            expectedRevision:s.revision,type,at:wall+at,...extra});
        assert.equal(result.status,'session_ready',JSON.stringify(result));s=result.state;
    }
    const fields=()=>({sourceRowId:s.timer.sourceRowId,startedAt:s.timer.startedAt,
        expectedDeadline:s.timer.deadline,expectedTimerIdentity:timerIdentity(s)});
    // Pre-upgrade adjustment has no new metadata; maximum must be reconstructed.
    apply('adjust_rest',11000,{...fields(),remainingSeconds:120});
    apply('adjust_rest',21000,{...fields(),remainingSeconds:60});
    const oldAnchor=captureWorkoutClock(s,sample(21000)).anchor;
    const previousAlert=reviewRestAlert(s,oldAnchor,sample(21000)).alert;
    const stale=timerIdentity(s);
    apply('control_rest',31000,{expectedTimerIdentity:stale,control:'pause'});
    assert.equal(s.timer.control.maximumMs,120000);
    const anchor=captureWorkoutClock(s,sample(31000)).anchor;
    const cold=restoreWorkout(JSON.parse(JSON.stringify(s))).state;
    assert.deepEqual(cold,s);
    assert.equal(projectWorkoutClock(cold,anchor,sample(231000)).remainingSeconds,50);
    assert.equal(projectWorkoutClock(cold,anchor,sample(231000)).paused,true);
    const pausedAlert=reviewRestAlert(cold,anchor,sample(231000));
    assert.equal(pausedAlert.status,'rest_alert_idle');
    assert.equal(reconcileRestAlert(pausedAlert,previousAlert,null).cancelAlertId,previousAlert.id);
    assert.equal(reduceWorkout(s,{id:'stale',workoutId:s.workoutId,expectedRevision:s.revision,
        type:'control_rest',at:wall+231000,expectedTimerIdentity:stale,control:'resume'}).reason,'STALE_REST_TIMER');
    // Restart stays paused and uses retained max, not the latest short remainder.
    apply('control_rest',231000,{expectedTimerIdentity:timerIdentity(s),control:'restart'});
    assert.equal(s.timer.control.pausedRemainingMs,120000);
    const recovery=reviewWorkoutClockRecovery(s,captureWorkoutClock(s,sample(231000)).anchor,
        sample(1,wall+400000,'boot-b'),'restart_remaining');
    assert.equal(recovery.remainingMs,120000);
    apply('recover_clock',400000,{recovery,approved:true});
    assert.equal(s.timer.control.pausedRemainingMs,120000);
    apply('control_rest',401000,{expectedTimerIdentity:timerIdentity(s),control:'resume'});
    const resumedAnchor=captureWorkoutClock(s,sample(1001,wall+401000,'boot-b')).anchor;
    assert.equal(projectWorkoutClock(s,resumedAnchor,sample(31001,wall+431000,'boot-b')).remainingSeconds,90);
    assert.notEqual(reviewRestAlert(s,resumedAnchor,sample(1001,wall+401000,'boot-b')).alert.id,previousAlert.id);
    assert.deepEqual(s.rows,rows);
    assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(s))).state,s);
});
