import test from 'node:test';
import assert from 'node:assert/strict';
import {generateNextProgramForShell,EXERCISES} from '../modules/engine-api.js';
import {config,ids} from '../verification/m265-generation-fixture.mjs';
import {captureLegacyProgram} from './legacy-capture.mjs';
import {reviewLegacyPercentageMigration} from './legacy-percentage-review.mjs';
import {percentagePlanFor} from '../modules/training-domain/prescriptions.js';
import {shellDayForWeek,markUserPrescriptionOverride} from '../modules/next-engine/shell-projection.js';
import {fingerprint} from './plan-operations.mjs';

test('saved percentage review uses actual legacy workout targets and protects a partial block',async()=>{
    const built=generateNextProgramForShell({legacyExercises:EXERCISES,seed:7010,
        config:{...config,goal:'hypertrophy',weeks:4,deload:false,noSupersets:true,noBodyweight:true,progressionStyle:'double'},
        makeId:ids('percentage-review')});
    const p=built.program;
    // Use real shell roster and the persisted percentage configuration,
    // rather than inventing a separate percentage-only workout.
    p.config.percentScheme='531';
    p.trainingMaxUnit='lb';
    p.trainingMax=Object.fromEntries(p.days.map(d=>[d.exercises[d.primaryIndex],200]));
    const current={program:p,legacyExercises:EXERCISES,history:[]};
    const capture=await captureLegacyProgram(current);
    assert.equal(capture.status,'legacy_capture_ready',JSON.stringify(capture.detail));
    const before=await fingerprint(current),request={currentWeekIndex:1};
    const r=await reviewLegacyPercentageMigration(capture,current,request);
    assert.equal(r.status,'legacy_percentage_review_ready',JSON.stringify(r.detail));
    assert.equal(r.proposal.activationBlocked,true);
    assert.equal(r.mayApply,false);
    assert.deepEqual(r.proposal.weeks.map(w=>w.weekIndex),[2,3,4]);
    assert.ok(r.proposal.weeks.every(w=>w.completeBlock===false));
    for(const w of r.proposal.weeks)for(const s of w.sessions){
        const day=shellDayForWeek(p,p.days.find(d=>d.id===s.dayId),w.weekIndex);
        assert.ok(s.rows.length>0);
        for(const row of s.rows){
            const ex=EXERCISES.find(e=>e.id===row.legacyExerciseId),slot=day.primaryIndex;
            const old=percentagePlanFor(p,day,ex,slot,w.weekIndex,'lb',[]);
            assert.deepEqual(row.legacyTargets.map(t=>[t.weight,t.reps,t.amrap]),old.sets.map(t=>[t.weight,parseInt(t.reps),!!t.amrap]));
            assert.ok(row.issues.includes('PARTIAL_PERCENTAGE_BLOCK'));
            assert.ok(row.issues.includes('EXACT_EQUIPMENT_BASIS_APPROVAL_REQUIRED'));
            assert.equal(row.legacyTargets.length,row.legacySetBudget);
        }
    }
    assert.equal(await fingerprint(current),before);
    assert.deepEqual(await reviewLegacyPercentageMigration(capture,current,request),r);
    const changed=structuredClone(current);changed.program.trainingMax[Object.keys(p.trainingMax)[0]]=205;
    assert.equal((await reviewLegacyPercentageMigration(capture,changed,request)).reason,'LEGACY_CAPTURE_NOT_CURRENT');
    const manual=structuredClone(current),day=manual.program.days[0],slot=day.id+':'+day.primaryIndex;
    manual.program.overrides[slot]=markUserPrescriptionOverride(manual.program.overrides[slot],'reps','8-10');
    const mc=await captureLegacyProgram(manual);
    assert.equal(mc.status,'legacy_capture_ready');
    const mr=await reviewLegacyPercentageMigration(mc,manual,request);
    assert.equal(mr.status,'legacy_percentage_review_ready',JSON.stringify(mr.detail));
    assert.ok(mr.proposal.blockers.some(b=>b.issues.includes('MANUAL_PERCENTAGE_OVERRIDE_REQUIRES_REVIEW')));
    console.log('LEGACY_PERCENTAGE_REVIEW',JSON.stringify({weeks:r.proposal.weeks.length,
        rows:r.proposal.blockers.length,issues:[...new Set(r.proposal.blockers.flatMap(b=>b.issues))]}));
});
