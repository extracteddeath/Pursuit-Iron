import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewPerformanceReceipts} from './performance-records.mjs';
import {projectStrengthProfile} from './strength-profile.mjs';
const scope=(exerciseId,gymId='home',unit='lb')=>JSON.stringify([exerciseId,gymId,'freebar','none',unit]);
const receipt=(exerciseId,load,reps,n,gymId='home',unit='lb')=>({verified:true,completed:true,
    receiptId:'r'+n,workoutId:'w'+n,identity:{exerciseId,slotId:'slot'+n,gymId,equipmentInstanceId:'freebar',attachmentId:'none'},
    unit,completedAt:n*1000,plannedWorkingSets:1,sets:[{position:1,status:'performed',load,reps,rir:1}]});
test('strength profile uses exact selected PR scopes, separates actual singles and estimated max, and never invents missing deadlift',()=>{
    const r=reviewPerformanceReceipts([
        receipt('barbell_bench',225,1,1),receipt('barbell_bench',215,5,2),
        receipt('back_squat',315,1,3),receipt('back_squat',300,5,4),
        receipt('barbell_bench',500,1,5,'other'),
        receipt('conventional_deadlift',200,5,6,'home','kg')]);
    assert.equal(r.status,'performance_review');
    const selections={bench:scope('barbell_bench'),squat:scope('back_squat')};
    const p=projectStrengthProfile(r,{selections,bodyWeight:{value:180,unit:'lb'}});
    assert.equal(p.status,'strength_profile_ready',JSON.stringify(p));
    assert.equal(p.choices.bench.length,2);
    assert.equal(p.lifts.bench.actualSingle.load,225);
    assert.equal(p.lifts.bench.estimated1RM.load,250.83);
    assert.equal(p.lifts.bench.actualBodyweightMultiple,1.25);
    assert.equal(p.benchSquatTotal.actual,540);
    assert.equal(p.threeLiftTotal.actual,null);assert.equal(p.threeLiftTotal.estimate,null);
    assert.deepEqual(p.thousandPoundClub.missingActualLifts,['deadlift']);
    assert.equal(p.thousandPoundClub.actualReached,null);
    const full=projectStrengthProfile(r,{selections:{...selections,deadlift:scope('conventional_deadlift','home','kg')}});
    assert.equal(full.thousandPoundClub.actualReached,null);
    assert.equal(full.thousandPoundClub.estimatedReached,true);
    assert.ok(full.threeLiftTotal.estimate>1000);
    assert.equal(full.combinedBestLiftsNotCompetitionTotal,true);
    assert.equal(projectStrengthProfile(r,{selections:{bench:scope('barbell_bench','missing')}}).reason,'SELECTED_STRENGTH_SCOPE_UNAVAILABLE');
    const kg=projectStrengthProfile(r,{selections,displayUnit:'kg'});
    assert.equal(kg.benchSquatTotal.actual,244.94);
    assert.equal(projectStrengthProfile(r).benchSquatTotal.actual,null);
    assert.deepEqual(projectStrengthProfile({...r,historyCoverage:{unmatchedReceipts:2,scope:'replay_history_only'}},{selections}).historyCoverage,
        {unmatchedReceipts:2,scope:'replay_history_only'});
});
