import test from 'node:test';
import assert from 'node:assert/strict';
import {generateNextProgramForShell,EXERCISES} from '../modules/engine-api.js';
import {EXERCISES as CATALOG} from '../modules/next-engine/exercise-db.js';
import {config,ids} from '../verification/m265-generation-fixture.mjs';
import {captureLegacyProgram} from './legacy-capture.mjs';
import {reviewLegacyMigrationCandidate} from './legacy-migration-candidate.mjs';

export async function ordinaryFixture(){
    const built=generateNextProgramForShell({legacyExercises:EXERCISES,seed:7010,
        config:{...config,goal:'hypertrophy',weeks:2,deload:false,progressionStyle:'double',noSupersets:true,noBodyweight:true},
        makeId:ids('ordinary-migration')});
    const program=built.program;
    const current={program,legacyExercises:EXERCISES,history:[]};
    const capture=await captureLegacyProgram(current);
    assert.equal(capture.status,'legacy_capture_ready',JSON.stringify(capture.detail));
    const request={currentWeekIndex:1,newPlanId:'migrated',targetPolicyVersion:'rewrite-v1',
        preferences:{includeWarmups:false,split:program.config.split},engineRirResolution:'upper',
        catalog:CATALOG,equipment:['barbell','rack','bench','dumbbell','cable','machine','smith','inclinebench','leg_press','bands','pullup','dip'],
        excludedExerciseIds:[],allowBodyweight:false,
        weekContracts:capture.packet.weeks.slice(1).map(w=>({absoluteWeek:w.weekIndex,
            days:w.sessions.map(s=>({id:s.dayId,intent:s.intent,maximumSeconds:s.maximumMinutes*60,
                overheadSeconds:0,maxVisits:30,maxBarbellVisits:30})),
            rows:w.sessions.flatMap(s=>s.exercises.map(e=>({slotId:e.slotId,activeSeconds:30,setupSeconds:45,
                loadingConvention:program.nextEngine.displayLoadingModes?.[e.exerciseId]??'machine_stack'})))}))};
    return {current,capture,request};
}

test('exact legacy future baseline is reconstructed and independently audited with no set or dose loss',async()=>{
    const {current,capture,request}=await ordinaryFixture(),before=structuredClone(current);
    const r=await reviewLegacyMigrationCandidate(capture,current,request);
    assert.equal(r.status,'legacy_candidate_review',JSON.stringify(r.detail));
    const w=r.proposal.plan.weeks[0],old=capture.packet.weeks[1];
    assert.equal(w.audit.status,'pass');assert.equal(w.audit.workingSets,old.workingSets);
    assert.deepEqual(w.sessions.flatMap(s=>s.exercises.map(e=>[e.slotId,e.exerciseId,e.sets])),
        old.sessions.flatMap(s=>s.exercises.map(e=>[e.slotId,e.exerciseId,e.sets])));
    assert.equal(r.proposal.mapping[0].legacyWeekIndex,2);
    assert.equal(r.proposal.activationBlocked,true);
    assert.deepEqual(current,before);
    assert.deepEqual(await reviewLegacyMigrationCandidate(capture,current,request),r);
    const tiny=structuredClone(request);tiny.weekContracts[0].days[0].maximumSeconds=1;
    assert.equal((await reviewLegacyMigrationCandidate(capture,current,tiny)).reason,'LEGACY_BASELINE_AUDIT_REFUSED');
    const cap=structuredClone(request);cap.weekContracts[0].days[0].maximumSeconds++;
    assert.equal((await reviewLegacyMigrationCandidate(capture,current,cap)).reason,'LEGACY_SESSION_CAP_UNRESOLVED');
    const changed=structuredClone(current);changed.program.name+=' edited';
    assert.equal((await reviewLegacyMigrationCandidate(capture,changed,request)).reason,'LEGACY_PRESCRIPTIONS_NOT_READY');
    console.log('LEGACY_EXACT_BASELINE',JSON.stringify({sets:w.audit.workingSets,
        days:w.audit.days.map(d=>d.seconds),representationChanges:r.proposal.representationChanges.length}));
});
