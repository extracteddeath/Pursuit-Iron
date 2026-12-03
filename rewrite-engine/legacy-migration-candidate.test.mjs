import test from 'node:test';
import assert from 'node:assert/strict';
import {generateNextProgramForShell,EXERCISES} from '../modules/engine-api.js';
import {config,ids} from '../verification/m265-generation-fixture.mjs';
import {captureLegacyProgram} from './legacy-capture.mjs';
import {reviewLegacyMigrationCandidate} from './legacy-migration-candidate.mjs';
import {deriveLegacyMigrationContract} from './legacy-migration-contract.mjs';
import {reviewLegacyStage,commitLegacyStage,discardLegacyStage} from './legacy-migration-staging.mjs';
import {fingerprint} from './plan-operations.mjs';

export async function ordinaryFixture(){
    const built=generateNextProgramForShell({legacyExercises:EXERCISES,seed:7010,
        config:{...config,goal:'hypertrophy',weeks:2,deload:false,progressionStyle:'double',noSupersets:true,noBodyweight:true},
        makeId:ids('ordinary-migration')});
    const program=built.program;
    const current={program,legacyExercises:EXERCISES,history:[]};
    const capture=await captureLegacyProgram(current);
    assert.equal(capture.status,'legacy_capture_ready',JSON.stringify(capture.detail));
    const derived=await deriveLegacyMigrationContract(capture,current,{currentWeekIndex:1,newPlanId:'migrated',
        targetPolicyVersion:'rewrite-v1',preferences:{includeWarmups:false,split:program.config.split},engineRirResolution:'upper'});
    assert.equal(derived.status,'legacy_contract_ready',JSON.stringify(derived.detail));
    const request=derived.contract;
    for(const d of derived.clock)assert.equal(Math.round(d.seconds/60),d.legacyMinutes);
    return {current,capture,request};
}

test('exact legacy future baseline is reconstructed and independently audited with no set or dose loss',async()=>{
    const {current,capture,request}=await ordinaryFixture(),before=structuredClone(current);
    const r=await reviewLegacyMigrationCandidate(capture,current,request);
    assert.equal(r.status,'legacy_candidate_review',JSON.stringify(r.detail));
    const w=r.proposal.plan.weeks[0],old=capture.packet.weeks[1];
    assert.equal(w.audit.status,'pass');assert.equal(w.audit.workingSets,old.workingSets);
    for(const day of w.audit.days){
        assert.equal(Math.round(day.seconds/60),old.sessions.find(s=>s.dayId===day.dayId).estimatedMinutes);
        assert.ok(day.seconds<=request.weekContracts[0].days.find(d=>d.id===day.dayId).maximumSeconds);
    }
    assert.ok(request.weekContracts[0].days.every(d=>d.maxBarbellVisits<=current.program.config.barbellCap));
    assert.deepEqual(request.excludedExerciseIds,[...new Set(current.program.nextEngine.request.preferences.avoidedExercises)].sort());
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

function storage(initial){
    let current=structuredClone(initial),fault=null;
    return {read:async()=>structuredClone(current),setFault:v=>{fault=v;},
        mutate:fn=>{const next=structuredClone(current);fn(next);current=next;},
        compareAndSwap:async(expected,next)=>{
            const before=current,hash=await fingerprint(before);
            if(current!==before||expected.revision!==before.revision||expected.fingerprint!==hash)return false;
            if(fault==='before'){fault=null;throw Error('interrupted before write');}
            current=structuredClone(next);
            if(fault==='after'){fault=null;throw Error('lost write response');}
            return true;
        }};
}
test('audited migration candidate stages atomically, recovers lost responses and discards without rewriting legacy source',async()=>{
    const {current,request}=await ordinaryFixture();
    const initial={revision:0,plans:[],history:[{id:'unrelated'}],coachingReceipts:[],
        activeWorkout:null,legacyMigrationSources:[{id:current.program.id,kind:'program',input:current}]};
    const db=storage(initial),req={expectedWorkspaceRevision:0,sourceId:current.program.id,stageId:'stage-1',candidate:request};
    const r=await reviewLegacyStage(initial,req);
    assert.equal(r.status,'legacy_stage_review',JSON.stringify(r));
    const approval={accepted:true,fingerprint:r.approvalFingerprint};
    assert.equal((await commitLegacyStage(db,req,r,{...approval,accepted:false},'op')).reason,'EXACT_LEGACY_STAGE_APPROVAL_REQUIRED');
    db.setFault('before');
    assert.equal((await commitLegacyStage(db,req,r,approval,'op')).reason,'LEGACY_STAGE_PERSISTENCE_RESULT_UNKNOWN');
    assert.deepEqual(await db.read(),initial);
    db.setFault('after');
    assert.equal((await commitLegacyStage(db,req,r,approval,'op')).reason,'LEGACY_STAGE_PERSISTENCE_RESULT_UNKNOWN');
    const staged=await db.read();
    assert.equal(staged.revision,1);assert.equal(staged.legacyMigrationStaging.length,1);
    assert.equal(staged.legacyMigrationJournal.length,1);
    assert.deepEqual(staged.plans,initial.plans);assert.deepEqual(staged.history,initial.history);
    assert.deepEqual(staged.coachingReceipts,initial.coachingReceipts);
    assert.deepEqual(staged.legacyMigrationSources,initial.legacyMigrationSources);
    assert.equal((await commitLegacyStage(db,req,r,approval,'op')).status,'legacy_stage_already_applied');
    assert.equal((await commitLegacyStage(db,req,r,approval,'op-other')).reason,'LEGACY_STAGE_REVIEW_STALE');
    const stage=staged.legacyMigrationStaging[0],discard={accepted:true,stageId:stage.id,operationId:'discard',
        expectedWorkspaceRevision:1,stageFingerprint:await fingerprint(stage)};
    assert.equal((await discardLegacyStage(db,{...discard,stageFingerprint:'wrong'})).reason,'LEGACY_STAGE_DISCARD_STALE_OR_ACTIVE');
    // New history must survive discard; it is never replaced by the
    // original captured rollback source.
    db.mutate(w=>{w.history.push({id:'new-history'});w.revision++;});
    assert.equal((await discardLegacyStage(db,discard)).reason,'LEGACY_STAGE_DISCARD_STALE_OR_ACTIVE');
    const done=await discardLegacyStage(db,{...discard,expectedWorkspaceRevision:2});
    assert.equal(done.status,'legacy_stage_discarded',JSON.stringify(done));
    assert.deepEqual(done.workspace.legacyMigrationStaging,[]);
    assert.deepEqual(done.workspace.legacyMigrationSources,initial.legacyMigrationSources);
    assert.deepEqual(done.workspace.history,[...initial.history,{id:'new-history'}]);
    assert.equal((await discardLegacyStage(db,{...discard,expectedWorkspaceRevision:2})).status,'legacy_stage_already_applied');
    const race=storage(initial);
    const results=await Promise.all([commitLegacyStage(race,req,r,approval,'a'),commitLegacyStage(race,req,r,approval,'b')]);
    assert.equal(results.filter(x=>x.status==='legacy_stage_committed').length,1);
    assert.equal((await race.read()).legacyMigrationStaging.length,1);
});
