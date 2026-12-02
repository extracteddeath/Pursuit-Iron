import test from 'node:test';
import assert from 'node:assert/strict';
import {EXERCISES} from '../modules/next-engine/exercise-db.js';
import {compileTechnique} from './technique-policy.mjs';
import {issueWorkout,reduceWorkout,restoreWorkout,restRemainingSeconds,workoutReceipts} from './session-runtime.mjs';
import {reviewLiveAdjustment} from './live-adjustment.mjs';
const identity={slotId:'triceps',exerciseId:'overhead_cable_triceps',gymId:'gym-a',
    equipmentInstanceId:'cable-a',attachmentId:'rope'};
const target=(load=100)=>({kind:'working',load,reps:10,rir:1,unit:'lb',owner:'prescription',restSeconds:90});
const setup=(type='myo_reps')=>({workoutId:'technique-session',planRevision:'p1',issuedAt:1000,
    exercises:[{identity,unit:'lb',targets:[target(100),target(100),target(100)],
        technique:{protocol:compileTechnique(EXERCISES.find(e=>e.id===identity.exerciseId),
            'hypertrophy_isolation','hypertrophy_accumulation','advanced',type).proposal,
            inventory:{kind:'grid',unit:'lb',minimum:5,maximum:200,increment:5}}}]});
const start=type=>{const r=issueWorkout(setup(type));assert.equal(r.status,'session_ready');return r.state;};
const event=(s,type,extra={})=>({id:'e'+(s.revision+1),type,workoutId:s.workoutId,
    expectedRevision:s.revision,at:s.lastEventAt+1000,...extra});
const apply=(s,type,extra)=>{const r=reduceWorkout(s,event(s,type,extra));
    assert.equal(r.status,'session_ready',JSON.stringify(r));return r.state;};
const actual=(load,reps=10,rir=1)=>({load,reps,rir,unit:'lb'});
const complete=(s,i,a)=>apply(s,'complete',{rowId:s.rows[i].id,actual:a});
const base=type=>{let s=start(type);s=complete(s,0,actual(100));s=complete(s,1,actual(100));return complete(s,2,actual(90));};
test('myoreps derive from actual final set, maintain extension timing and separate actual receipt streams',()=>{
    let s=base('myo_reps');
    assert.equal(s.rows.length,6);
    assert.deepEqual(s.rows.slice(3).map(r=>r.issuedTarget.load),[90,90,90]);
    assert.equal(restRemainingSeconds(s,s.lastEventAt),20);
    assert.equal(s.timer.sourceRowId,s.rows[2].id);
    assert.equal(reduceWorkout(s,event(s,'complete',{rowId:s.rows[4].id,actual:actual(90,4)})).reason,
        'EXTENSION_SEQUENCE_OR_LOAD_MISMATCH');
    s=complete(s,3,actual(90,4));assert.equal(restRemainingSeconds(s,s.lastEventAt),20);
    s=complete(s,4,actual(90,4));assert.equal(restRemainingSeconds(s,s.lastEventAt),20);
    s=complete(s,5,actual(90,4));assert.equal(restRemainingSeconds(s,s.lastEventAt),90);
    assert.deepEqual(restoreWorkout(s).state,s);
    s=apply(s,'finish');
    const r=workoutReceipts(s);
    assert.equal(r.receipts[0].plannedWorkingSets,3);
    assert.deepEqual(r.receipts[0].sets.map(x=>x.load),[100,100,90]);
    assert.equal(r.extensionReceipts.length,3);
    assert.ok(r.extensionReceipts.every(x=>x.actual.load===90&&x.status==='performed'));
});
test('drop loads descend using available equipment and partials use no intra-extension rest',()=>{
    let s=base('drop_set');
    assert.deepEqual(s.rows.slice(3).map(r=>r.target.load),[70,50]);
    assert.equal(restRemainingSeconds(s,s.lastEventAt),10);
    s=complete(s,3,actual(70,8));
    assert.equal(restRemainingSeconds(s,s.lastEventAt),10);
    s=complete(s,4,actual(50,8));
    assert.equal(restRemainingSeconds(s,s.lastEventAt),90);
    s=base('lengthened_partials');
    assert.equal(s.timer,null);
    assert.equal(s.rows[3].target.rangeOfMotion,'lengthened_partial');
});
test('technique breakdown and athlete stop resolve pending stages without inventing performance',()=>{
    let s=base('myo_reps');
    s=complete(s,3,{...actual(90,2),techniqueBreakdown:true});
    assert.deepEqual(s.rows.slice(3).map(r=>r.status),['performed','skipped','skipped']);
    assert.equal(restRemainingSeconds(s,s.lastEventAt),90);
    s=apply(s,'finish');assert.equal(workoutReceipts(s).extensionReceipts[1].actual,null);
    s=base('myo_reps');
    assert.equal(reduceWorkout(s,event(s,'finish')).reason,'PENDING_ROWS_REQUIRE_RESOLUTION');
    s=apply(s,'stop_extensions',{rowId:s.rows[3].id});
    assert.ok(s.rows.slice(3).every(r=>r.status==='skipped'&&r.stopReason==='ATHLETE_STOP'));
    assert.equal(restRemainingSeconds(s,s.lastEventAt),89);
});
test('undo final working set removes only unperformed derived extensions; resolved extensions protect source',()=>{
    let s=base('myo_reps'),source=s.rows[2].id;
    s=apply(s,'undo',{rowId:source});
    assert.equal(s.rows.length,3);assert.equal(s.timer,null);
    s=complete(s,2,actual(85));
    assert.deepEqual(s.rows.slice(3).map(r=>r.target.load),[85,85,85]);
    s=complete(s,3,actual(85,4));
    assert.equal(reduceWorkout(s,event(s,'undo',{rowId:source})).reason,'RESOLVED_EXTENSION_PROTECTS_BASE');
    assert.equal(reduceWorkout(s,event(s,'edit_actual',{rowId:source,actual:actual(80)})).reason,
        'EXTENSION_CORRECTION_REQUIRES_REVIEW');
    assert.equal(reviewLiveAdjustment(s,'triceps').status,'live_hold');
});
test('invalid technique definitions, incomplete base work and unverified effort cannot issue extensions',()=>{
    const raw=setup();raw.exercises[0].technique.protocol.stages[0].loadPermille=800;
    assert.equal(issueWorkout(raw).reason,'INVALID_ISSUED_TECHNIQUE');
    let s=start('myo_reps');s=apply(s,'skip',{rowId:s.rows[0].id});
    s=complete(s,1,actual(90));s=complete(s,2,actual(90));
    assert.equal(s.rows.length,3);assert.equal(s.rows[2].extensionResolution,'BASE_EXPOSURE_NOT_ELIGIBLE');
    s=start('myo_reps');s=complete(s,0,actual(90));s=complete(s,1,actual(90));s=complete(s,2,actual(90,10,null));
    assert.equal(s.rows.length,3);
});
