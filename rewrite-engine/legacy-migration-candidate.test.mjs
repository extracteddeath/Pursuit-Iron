import test from 'node:test';
import assert from 'node:assert/strict';
import {generateNextCycleForShell,generateNextProgramForShell,EXERCISES,STORE_VERSION} from '../modules/engine-api.js';
import {config,ids,completedHistory} from '../verification/m265-generation-fixture.mjs';
import {captureLegacyProgram} from './legacy-capture.mjs';
import {reviewLegacyPairs} from './legacy-pair-bridge.mjs';
import {EXERCISE_MAP} from '../modules/next-engine/exercise-db.js';
import {markUserPrescriptionOverride,getNextShellCell,snapshotIssuedShellRoster} from '../modules/next-engine/shell-projection.js';
import {reviewManualPrescriptionIssuance} from './manual-prescription-issuance.mjs';
import {issueWorkout,reduceWorkout,restoreWorkout} from './session-runtime.mjs';
import {nextWorkoutFocusRow} from './pair-runtime.mjs';
import {compileLegacyEffortProfile} from './legacy-effort-profile.mjs';
import {compileTechnique} from './technique-policy.mjs';
import {reviewLegacyTechnique} from './legacy-technique-bridge.mjs';
import {workingSetRirRange} from '../modules/next-engine/realizer-prescriptions.js';
import {reviewLegacyMigrationCandidate} from './legacy-migration-candidate.mjs';
import {deriveLegacyMigrationContract} from './legacy-migration-contract.mjs';
import {reviewLegacyStage,commitLegacyStage,discardLegacyStage} from './legacy-migration-staging.mjs';
import {fingerprint} from './plan-operations.mjs';
import {captureLegacyAppSource,verifyLegacyAppSource,reviewLegacyLibraryInventory,verifyLegacyLibraryInventory,reviewLegacyLibraryCandidates} from './legacy-app-source.mjs';
import {initializeCalendar,calendarToday} from './training-calendar.mjs';
import {reviewLibraryStage,commitLibraryStage,verifyLibraryStageArchive,reviewLibraryCutoverContinuity} from './legacy-library-stage.mjs';
import {createBrowserTrainingController} from './browser-training-controller.mjs';
import {createEncryptedWorkspaceBackup,reviewWorkspaceRestore,restoreWorkspaceBackup} from './workspace-backup.mjs';
import {startScheduledWorkout,applyScheduledWorkoutEvent} from './scheduled-workout.mjs';

export async function ordinaryFixture(seed=7010){
    const built=generateNextProgramForShell({legacyExercises:EXERCISES,seed,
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
    // A migrated week must retain the exact constraint provenance used
    // by protected exercise-swap review, including cold serialization.
    const limits=JSON.parse(JSON.stringify(w)).constructionLimits;
    assert.equal(limits.schemaVersion,1);
    const approved=request.weekContracts[0];
    assert.deepEqual(limits.days,approved.days.map(d=>({dayId:d.id,maximumSeconds:d.maximumSeconds,
        overheadSeconds:d.overheadSeconds,maxVisits:d.maxVisits,minVisits:d.minVisits??0,maxBarbellVisits:d.maxBarbellVisits})));
    assert.deepEqual(limits.swapPolicy.dayEquipment,approved.days.map(d=>({dayId:d.id,
        equipment:[...new Set(d.equipmentOverride??request.equipment)].sort()})));
    assert.deepEqual(limits.swapPolicy.excludedExerciseIds,request.excludedExerciseIds);
    assert.equal(limits.swapPolicy.allowSupersets,false);
    assert.equal(limits.swapPolicy.allowBodyweight,request.allowBodyweight);
    assert.deepEqual(limits.swapPolicy.pairs,approved.pairs??[]);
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
    // A staged candidate must not be authorized by a forged current
    // pointer, permissive equipment, understated time or altered catalog.
    const wrongWeek=structuredClone(req);wrongWeek.candidate.currentWeekIndex=2;
    assert.equal((await reviewLegacyStage(initial,wrongWeek)).reason,'LEGACY_STAGE_CURRENT_WEEK_MISMATCH');
    for(const mutate of [
        x=>{x.weekContracts[0].rows[0].activeSeconds=1;},
        x=>{x.weekContracts[0].days[0].overheadSeconds=0;},
        x=>{x.weekContracts[0].days[0].maxBarbellVisits=30;},
        x=>{x.equipment.push('invented-equipment');},
        x=>{x.catalog[0].flags.barbell=!x.catalog[0].flags.barbell;},
        x=>{x.weekContracts[0].days[0].equipmentOverride=[];}
    ]){
        const altered=structuredClone(req);mutate(altered.candidate);
        assert.equal((await reviewLegacyStage(initial,altered)).reason,'LEGACY_STAGE_CONTRACT_MISMATCH');
    }
    assert.deepEqual(await db.read(),initial);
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

test('actual app store snapshot produces an isolated migrated week that issues, logs, reopens and completes',async()=>{
    const {current}=await ordinaryFixture(),program=current.program;
    // Saved Mon/Tue/Thu/Fri training order, independent of generation's
    // internal day numbering. Retain it if the athlete chooses strict mode.
    assert.equal(program.days.length,4);
    program.schedule=Array(7).fill(null);
    [1,2,4,5].forEach((weekday,i)=>{program.schedule[weekday]=program.days[i].id;});
    const blob={v:STORE_VERSION,savedAt:1000,saved:[program],cycles:[],history:[],custom:[],drafts:{},
        pinnedId:program.id,unit:'lb',warmupCard:false,restScale:1};
    const raw=JSON.stringify(blob),data=new Map([['wpb:v1',raw]]);
    const storage={getItem:k=>data.get(k)??null,setItem(){throw Error('read-only source adapter must not write');}};
    const selection={sourceId:program.id,kind:'program',baseCatalog:EXERCISES};
    const captured=await captureLegacyAppSource(storage,selection);
    assert.equal(captured.status,'legacy_app_source_ready',JSON.stringify(captured.detail));
    assert.equal(captured.packet.raw.store,raw);
    assert.equal(captured.packet.cursor.weekIndex,1);
    assert.equal(captured.packet.cursor.programId,program.id);
    assert.equal((await verifyLegacyAppSource(storage,captured)).status,'legacy_app_source_verified');
    const {capture,source,cursor}=captured.packet;
    const currentOptions={currentWeekIndex:cursor.weekIndex,currentWeekMode:'include_unstarted',newPlanId:'current-week-migrated',
        targetPolicyVersion:'rewrite-v1',engineRirResolution:'upper',preferences:{includeWarmups:false,split:program.config.split}};
    const currentContract=await deriveLegacyMigrationContract(capture,source.input,currentOptions);
    assert.equal(currentContract.status,'legacy_contract_ready',JSON.stringify(currentContract.detail));
    assert.equal(currentContract.contract.currentWeekMode,'include_unstarted');
    const currentCandidate=await reviewLegacyMigrationCandidate(capture,source.input,currentContract.contract);
    assert.equal(currentCandidate.status,'legacy_candidate_review',JSON.stringify(currentCandidate.detail));
    assert.equal(currentCandidate.proposal.protectedThrough,0);
    assert.deepEqual(currentCandidate.proposal.mapping.map(m=>m.legacyWeekIndex),[1,2]);
    assert.deepEqual(currentCandidate.proposal.plan.weeks.map(w=>w.audit.workingSets),capture.packet.weeks.map(w=>w.workingSets));
    assert.deepEqual(currentCandidate.proposal.plan.weeks[0].sessions.flatMap(s=>s.exercises.map(e=>[e.slotId,e.exerciseId,e.sets])),
        capture.packet.weeks[0].sessions.flatMap(s=>s.exercises.map(e=>[e.slotId,e.exerciseId,e.sets])));
    assert.equal(currentCandidate.proposal.activationBlocked,true);
    const contract=await deriveLegacyMigrationContract(capture,source.input,{currentWeekIndex:cursor.weekIndex,
        newPlanId:'shadow-migrated',targetPolicyVersion:'rewrite-v1',engineRirResolution:'upper',
        preferences:{includeWarmups:false,split:program.config.split}});
    assert.equal(contract.status,'legacy_contract_ready',JSON.stringify(contract.detail));
    const candidate=await reviewLegacyMigrationCandidate(capture,source.input,contract.contract);
    assert.equal(candidate.status,'legacy_candidate_review',JSON.stringify(candidate.detail));
    // Deliberately detached verification workspace: never persisted,
    // never the real app's active plan, no fabricated historical receipts.
    const plan=structuredClone(candidate.proposal.plan),originalPlan=structuredClone(plan);
    plan.calendar=initializeCalendar(plan).calendar;
    let w={revision:0,plans:[plan],coachingReceipts:[],finishedWorkouts:[],activeWorkout:null};
    const total=plan.weeks[0].audit.workingSets,exerciseCount=plan.weeks[0].sessions.flatMap(s=>s.exercises).length;
    let issuedSets=0;
    for(const [i,session] of plan.weeks[0].sessions.entries()){
        const today='2026-12-0'+(i+1),issuedAt=Date.parse(today+'T15:00:00Z'),currentPlan=w.plans[0];
        const next=calendarToday(currentPlan,today);
        assert.equal(next.next.dayId,session.dayId);
        const issued=startScheduledWorkout(w,{expectedWorkspaceRevision:w.revision,expectedPlanRevision:currentPlan.revision,
            planId:currentPlan.id,sessionId:next.next.id,today,issuedAt,workoutId:'shadow-'+i,
            equipment:session.exercises.map(e=>({slotId:e.slotId,gymId:'fixture-gym',
                equipmentInstanceId:'fixture-'+e.exerciseId,attachmentId:'none',
                inventory:{kind:'exact',unit:'lb',loads:[20,40,45]},calibrationLoad:40}))});
        assert.equal(issued.status,'training_ready',JSON.stringify(issued));
        w=issued.workspace;issuedSets+=w.activeWorkout.rows.length;
        assert.ok(w.activeWorkout.rows.every(r=>r.issuedTarget.load===40));
        for(const row of [...w.activeWorkout.rows]){
            const state=w.activeWorkout;
            const event={id:state.workoutId+':'+(state.revision+1),workoutId:state.workoutId,type:'complete',
                expectedRevision:state.revision,at:state.lastEventAt+1000,rowId:row.id,
                actual:{load:row.issuedTarget.load,reps:row.issuedTarget.reps,rir:row.issuedTarget.rir,unit:'lb'}};
            const completed=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today,event});
            assert.equal(completed.status,'training_ready',JSON.stringify(completed));
            w=JSON.parse(JSON.stringify(completed.workspace)); // cold replay at every set
        }
        const state=w.activeWorkout;
        const finished=applyScheduledWorkoutEvent(w,{expectedWorkspaceRevision:w.revision,today,
            event:{id:state.workoutId+':'+(state.revision+1),workoutId:state.workoutId,type:'finish',
                expectedRevision:state.revision,at:state.lastEventAt+1000}});
        assert.equal(finished.status,'training_ready',JSON.stringify(finished));w=finished.workspace;
    }
    assert.equal(issuedSets,total);
    assert.equal(w.coachingReceipts.length,exerciseCount);
    assert.equal(w.coachingReceipts.reduce((n,r)=>n+r.sets.length,0),total);
    assert.equal(w.plans[0].weeks[0].status,'completed');
    assert.equal(w.activeWorkout,null);
    assert.deepEqual(w.plans[0].weeks[0].sessions,originalPlan.weeks[0].sessions);
    assert.equal(data.get('wpb:v1'),raw);
    assert.equal((await verifyLegacyAppSource(storage,captured)).status,'legacy_app_source_verified');
    // A selected migration must not pretend to cover the whole library.
    // Review actual saved program identity, another saved program,
    // deleted-program history and drafts without issuing or writing.
    let owned=true;
    const ownership={require(){},writable:()=>owned};
    const inventory=await reviewLegacyLibraryInventory(storage,{ownership});
    assert.equal(inventory.status,'legacy_library_inventory_ready');
    assert.deepEqual(inventory.packet.sources.map(s=>[s.kind,s.id]),[['program',program.id]]);
    assert.deepEqual(inventory.packet.activeSource,{kind:'program',id:program.id});
    assert.equal(inventory.packet.activationBlocked,true);
    assert.equal((await verifyLegacyLibraryInventory(storage,inventory,{ownership})).status,'legacy_library_inventory_verified');
    const batchRequest={ownership,inventory,baseCatalog:EXERCISES,requests:[{kind:'program',sourceId:program.id,
        newPlanId:'shadow-migrated',targetPolicyVersion:'rewrite-v1',engineRirResolution:'upper',
        preferences:{includeWarmups:false,split:program.config.split}}]};
    const batch=await reviewLegacyLibraryCandidates(storage,batchRequest);
    assert.equal(batch.status,'legacy_library_candidates_reviewed',JSON.stringify(batch.detail));
    assert.equal(batch.packet.reviewedSources,1);
    assert.equal(batch.packet.results[0].candidateFingerprint,candidate.approvalFingerprint);
    assert.equal(batch.packet.activationBlocked,true);
    assert.equal((await reviewLegacyLibraryCandidates(storage,{...batchRequest,requests:[]})).reason,'COMPLETE_LIBRARY_REQUEST_REQUIRED');
    const additional=structuredClone(program);additional.id='another-saved-program';
    const library={...structuredClone(blob),saved:[program,additional],history:[{id:'orphan-record',programId:'deleted-program',date:1000}],
        drafts:{[additional.id]:additional}};
    data.set('wpb:v1',JSON.stringify(library));
    const expanded=await reviewLegacyLibraryInventory(storage,{ownership});
    assert.equal(expanded.status,'legacy_library_inventory_ready');
    assert.equal(expanded.packet.sources.length,2);
    assert.equal(expanded.packet.history.total,1);
    assert.equal(expanded.packet.history.deletedOrUnknownSource,1);
    assert.equal(expanded.packet.history.requiresArchive,true);
    assert.ok(expanded.packet.blockers.some(x=>x.reason==='LEGACY_UNSAVED_PROGRAM_DRAFTS'));
    assert.equal((await verifyLegacyLibraryInventory(storage,inventory,{ownership})).reason,'LEGACY_LIBRARY_INVENTORY_STALE');
    assert.equal((await reviewLegacyLibraryCandidates(storage,batchRequest)).reason,'LEGACY_LIBRARY_INVENTORY_STALE');
    const requestBoth={...batchRequest,inventory:expanded,requests:[batchRequest.requests[0],
        {...batchRequest.requests[0],sourceId:additional.id,newPlanId:'shadow-other'}]};
    const blockedBatch=await reviewLegacyLibraryCandidates(storage,requestBoth);
    assert.equal(blockedBatch.status,'legacy_library_candidates_reviewed');
    assert.equal(blockedBatch.packet.reviewedSources,1);
    assert.equal(blockedBatch.packet.unresolvedSources,1);
    assert.equal(blockedBatch.packet.results.find(r=>r.sourceId===additional.id).reason,'LEGACY_UNSAVED_PROGRAM_DRAFT');
    assert.equal(blockedBatch.packet.activationBlocked,true);
    const cleanLibrary=structuredClone(library);cleanLibrary.drafts={};
    data.set('wpb:v1',JSON.stringify(cleanLibrary));
    const cleanInventory=await reviewLegacyLibraryInventory(storage,{ownership});
    const all=await reviewLegacyLibraryCandidates(storage,{...requestBoth,inventory:cleanInventory});
    assert.equal(all.status,'legacy_library_candidates_reviewed',JSON.stringify(all.detail));
    assert.equal(all.packet.reviewedSources,2,JSON.stringify(all.packet.results.map(r=>({status:r.status,reason:r.reason}))));
    assert.equal(all.packet.unresolvedSources,0);
    assert.equal(all.packet.activationBlocked,true);
    assert.equal(data.get('wpb:v1'),JSON.stringify(cleanLibrary));
    // The entire reviewed library and the exact original bytes travel
    // together in a single CAS. Staging cannot activate any candidate.
    const options={...requestBoth,inventory:cleanInventory};
    let checkpoint={revision:0,plans:[],history:[],activeWorkout:null},writes=0;
    const stageStore={read:async()=>structuredClone(checkpoint),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==checkpoint.revision||expected.fingerprint!==await fingerprint(checkpoint))return false;
        checkpoint=JSON.parse(JSON.stringify(next));writes++;return true;
    }};
    const stage=await reviewLibraryStage(checkpoint,storage,options);
    assert.equal(stage.status,'library_stage_review',JSON.stringify(stage.detail));
    const command={...options,review:stage,approval:{accepted:true,fingerprint:stage.approvalFingerprint},operationId:'batch-stage'};
    assert.equal((await commitLibraryStage(stageStore,storage,{...command,approval:{accepted:false}})).reason,'EXACT_LIBRARY_STAGE_APPROVAL_REQUIRED');
    assert.equal(writes,0);
    const staged=await commitLibraryStage(stageStore,storage,command);
    assert.equal(staged.status,'library_stage_committed',JSON.stringify(staged.detail));
    assert.equal(writes,1);assert.equal(checkpoint.plans.length,0);
    assert.deepEqual(checkpoint.history,[]);assert.equal(checkpoint.activeWorkout,null);
    assert.equal(checkpoint.legacyLibraryStage.archive.store,JSON.stringify(cleanLibrary));
    assert.equal(checkpoint.legacyLibraryStage.batch.results.length,2);
    assert.equal(await verifyLibraryStageArchive(checkpoint),true);
    assert.equal((await commitLibraryStage(stageStore,storage,command)).status,'library_stage_already_applied');
    assert.equal(writes,1);
    // The ordinary suffix intentionally excludes the current week. It
    // may be archived, but must not replace the user's next workout.
    const badCutover=await reviewLibraryCutoverContinuity(checkpoint,storage,{...options,today:'2026-12-02'});
    assert.equal(badCutover.reason,'CUTOVER_NEXT_SESSION_MISMATCH',JSON.stringify(badCutover));
    assert.equal(badCutover.detail.cursor.weekIndex,1);
    assert.equal(badCutover.detail.candidate.weekIndex,2);
    const fullOptions={...options,requests:options.requests.map(q=>({...q,currentWeekMode:'include_unstarted'})),
        replaceStageFingerprint:checkpoint.legacyLibraryStage.integrityFingerprint};
    // Correct the staged database, not a fresh empty one. Its raw archive
    // and prior revision must survive, and old reviews cannot be reused.
    const fullDb=structuredClone(checkpoint);
    const fullStore={read:async()=>structuredClone(fullDb),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==fullDb.revision||expected.fingerprint!==await fingerprint(fullDb))return false;
        Object.assign(fullDb,structuredClone(next));return true;
    }};
    const controller=createBrowserTrainingController(fullStore,{legacyMigration:{storage,ownership,baseCatalog:EXERCISES}});
    assert.equal((await controller.reviewLegacyLibraryStage({...fullOptions,replaceStageFingerprint:'wrong'})).reason,'EXACT_PRIOR_LIBRARY_STAGE_REQUIRED');
    const fullReview=await controller.reviewLegacyLibraryStage(fullOptions);
    assert.equal(fullReview.status,'library_stage_review',JSON.stringify(fullReview.detail));
    assert.equal(fullReview.proposal.replacesStageFingerprint,checkpoint.legacyLibraryStage.integrityFingerprint);
    const fullCommand={...fullOptions,review:fullReview,
        approval:{accepted:true,fingerprint:fullReview.approvalFingerprint},operationId:'cutover-full-stage'};
    const fullStage=await controller.acceptLegacyLibraryStage(fullCommand);
    assert.equal(fullStage.status,'library_stage_committed',JSON.stringify(fullStage.detail));
    assert.equal(fullDb.revision,checkpoint.revision+1);
    assert.equal(fullDb.legacyLibraryStage.archive.store,checkpoint.legacyLibraryStage.archive.store);
    assert.equal(fullDb.legacyLibraryStage.replacesStageFingerprint,checkpoint.legacyLibraryStage.integrityFingerprint);
    assert.equal((await controller.acceptLegacyLibraryStage(fullCommand)).status,'library_stage_already_applied');
    assert.equal((await commitLibraryStage(fullStore,storage,command)).reason,'LIBRARY_STAGE_ALREADY_EXISTS');
    const beforeCutover=structuredClone(fullDb);
    const continuity=await controller.reviewLegacyCutover({requests:fullOptions.requests,today:'2026-12-02'});
    assert.equal(continuity.status,'library_cutover_continuity_review',JSON.stringify(continuity.detail??continuity));
    assert.equal(continuity.mayActivate,false);
    assert.equal(continuity.proposal.selectedPlanId,fullOptions.requests[0].newPlanId);
    assert.equal(continuity.proposal.plans.length,2);
    for(const entry of continuity.proposal.sources){
        assert.equal(entry.next.weekIndex,1);
        assert.equal(entry.next.dayId,program.days[0].id);
        assert.equal(entry.workingSets,capture.packet.weeks.reduce((n,w)=>n+w.workingSets,0));
    }
    assert.deepEqual(fullDb,beforeCutover);
    const strictChoices=fullOptions.requests.map(q=>({planId:q.newPlanId,mode:'strict',anchorDate:'2026-12-07'}));
    const strict=await controller.reviewLegacyCutover({requests:fullOptions.requests,today:'2026-12-05',calendarChoices:strictChoices});
    assert.equal(strict.status,'library_cutover_continuity_review',JSON.stringify(strict.detail??strict));
    for(const plan of strict.proposal.plans){
        assert.deepEqual(plan.calendar.entries.slice(0,4).map(e=>e.date),
            ['2026-12-07','2026-12-08','2026-12-10','2026-12-11']);
        assert.equal(calendarToday(plan,'2026-12-05').issueEligible,false);
        assert.equal(calendarToday(plan,'2026-12-07').issueEligible,true);
        assert.equal(calendarToday(plan,'2026-12-07').next.dayId,program.days[0].id);
    }
    assert.ok(strict.proposal.sources.every(s=>s.calendar.mode==='strict'&&s.calendar.explicitChoice&&
        s.calendar.nextDate==='2026-12-07'&&!s.calendar.issueEligibleToday));
    const past=await controller.reviewLegacyCutover({requests:fullOptions.requests,today:'2026-12-08',calendarChoices:strictChoices});
    assert.equal(past.reason,'CUTOVER_SAVED_SCHEDULE_UNRESOLVED');
    assert.equal(past.detail.reason,'STRICT_SCHEDULE_PAST_DATE');
    assert.equal((await controller.reviewLegacyCutover({requests:fullOptions.requests,today:'2026-12-05',
        calendarChoices:strictChoices.slice(0,1)})).reason,'EXACT_CALENDAR_CHOICES_REQUIRED');
    const flexible=await controller.reviewLegacyCutover({requests:fullOptions.requests,today:'2026-12-05',
        calendarChoices:strictChoices.map(c=>({planId:c.planId,mode:'flexible'}))});
    assert.equal(flexible.status,'library_cutover_continuity_review');
    assert.ok(flexible.proposal.sources.every(s=>s.calendar.mode==='flexible'&&s.calendar.explicitChoice&&s.calendar.issueEligibleToday));
    assert.deepEqual(fullDb,beforeCutover);
    const archivedHistory=await controller.readArchivedHistory({programId:'deleted-program',limit:1});
    assert.equal(archivedHistory.status,'archived_history_ready',JSON.stringify(archivedHistory));
    assert.equal(archivedHistory.total,1);
    assert.deepEqual(archivedHistory.records,[{ordinal:0,record:cleanLibrary.history[0],replayVerified:false,mayAuthorizeLoad:false}]);
    assert.equal((await controller.readArchivedHistory({offset:1,limit:1})).records.length,0);
    assert.equal((await controller.readArchivedHistory({programId:program.id})).total,0);
    assert.deepEqual(fullDb.history,[]);
    // An actual durably staged deleted-program record must not vanish
    // from lifetime coverage just because it is not a replay receipt.
    const historicalPerformance=await controller.reviewPerformance();
    assert.equal(historicalPerformance.status,'performance_review');
    assert.equal(historicalPerformance.historyCoverage.scope,'replay_history_only');
    assert.deepEqual(historicalPerformance.historyCoverage.referenceOnly,{rawRecords:0,archivedRecords:1,unknown:true});
    const achievements=await controller.achievements({});
    assert.equal(achievements.coverage,'partial_replay_history');
    assert.equal(achievements.archivedHistoryCount,1);
    assert.equal(achievements.unmatchedHistoryCount,0);
    assert.deepEqual(fullDb,beforeCutover);
    assert.equal((await reviewLibraryCutoverContinuity(fullDb,storage,{...options,today:'2026-12-02'})).reason,'STAGED_LIBRARY_REPLAY_MISMATCH');
    const corrupted=structuredClone(checkpoint);corrupted.legacyLibraryStage.archive.store+=' ';
    assert.equal(await verifyLibraryStageArchive(corrupted),false);
    // Internally consistent fingerprints are not proof of full migration
    // coverage: a damaged or reconstructed manifest must still describe
    // every source in the unchanged original app archive.
    const omitted=structuredClone(checkpoint),omittedStage=omitted.legacyLibraryStage;
    omittedStage.inventory.sources.pop();
    omittedStage.batch.results.pop();
    omittedStage.batch.reviewedSources--;
    omittedStage.batch.inventoryFingerprint=await fingerprint(omittedStage.inventory);
    const {integrityFingerprint:ignoredOmission,...omittedPayload}=omittedStage;
    omittedStage.integrityFingerprint=await fingerprint(omittedPayload);
    assert.equal(await verifyLibraryStageArchive(omitted),false,
        'A rehashed manifest cannot omit a saved program still present in the original archive');
    const missingHistory=structuredClone(checkpoint),historyStage=missingHistory.legacyLibraryStage;
    historyStage.inventory.history.total=0;
    historyStage.inventory.history.deletedOrUnknownSource=0;
    historyStage.inventory.history.requiresArchive=false;
    historyStage.batch.inventoryFingerprint=await fingerprint(historyStage.inventory);
    const {integrityFingerprint:ignoredHistory,...historyPayload}=historyStage;
    historyStage.integrityFingerprint=await fingerprint(historyPayload);
    assert.equal(await verifyLibraryStageArchive(missingHistory),false,
        'A rehashed history summary cannot erase the archived deleted-program record');
    const password='isolated library archive test';
    assert.equal((await createEncryptedWorkspaceBackup(corrupted,password)).reason,'INVALID_LEGACY_LIBRARY_STAGE');
    const encrypted=await createEncryptedWorkspaceBackup(checkpoint,password);
    assert.equal(encrypted.status,'encrypted_backup_ready',JSON.stringify(encrypted));
    const restored=await reviewWorkspaceRestore({revision:0,plans:[]},encrypted.backup,password);
    assert.equal(restored.status,'workspace_restore_review',JSON.stringify(restored));
    assert.equal(restored.proposal.after.stagedLegacySources,2);
    assert.equal((await reviewLegacyLibraryCandidates(storage,{...requestBoth,inventory:cleanInventory,
        requests:requestBoth.requests.map(r=>({...r,newPlanId:'duplicate'}))})).reason,'EXACT_LIBRARY_SOURCE_MAPPING_REQUIRED');
    owned=false;
    assert.equal((await reviewLegacyLibraryInventory(storage,{ownership})).reason,'LEGACY_LIBRARY_OWNERSHIP_REQUIRED');
    owned=true;
    data.set('wpb:v1',raw);
    data.set('wpb:live',JSON.stringify({programId:program.id,dayId:program.days[0].id,weekIndex:1}));
    assert.equal((await captureLegacyAppSource(storage,selection)).reason,'LEGACY_ACTIVE_WORKOUT_REQUIRES_RESOLUTION');
    assert.equal((await verifyLegacyAppSource(storage,captured)).reason,'LEGACY_APP_SOURCE_STALE');
    data.delete('wpb:live');
    const draft=structuredClone(blob);draft.drafts[program.id]=program;
    data.set('wpb:v1',JSON.stringify(draft));
    assert.equal((await captureLegacyAppSource(storage,selection)).reason,'LEGACY_UNSAVED_PROGRAM_DRAFT');
    const skipped=structuredClone(blob);
    skipped.saved[0].skips=[{programId:program.id,dayId:program.days[0].id,week:2,at:1000}];
    data.set('wpb:v1',JSON.stringify(skipped));
    const partial=structuredClone(blob);
    partial.saved[0].skips=[{programId:program.id,dayId:program.days[0].id,week:1,at:Date.parse('2026-12-01T15:00Z')}];
    data.set('wpb:v1',JSON.stringify(partial));
    const partialCapture=await captureLegacyAppSource(storage,selection);
    assert.equal(partialCapture.status,'legacy_app_source_ready',JSON.stringify(partialCapture.detail));
    assert.equal(partialCapture.packet.cursor.dayId,program.days[1].id);
    const partialOptions={...currentOptions,currentWeekMode:'include_remaining',currentWeekTimeZone:'America/Los_Angeles'};
    const partialContract=await deriveLegacyMigrationContract(partialCapture.packet.capture,partialCapture.packet.source.input,partialOptions);
    assert.equal(partialContract.status,'legacy_contract_ready',JSON.stringify(partialContract.detail));
    const partialCandidate=await reviewLegacyMigrationCandidate(partialCapture.packet.capture,partialCapture.packet.source.input,partialContract.contract);
    assert.equal(partialCandidate.status,'legacy_candidate_review',JSON.stringify(partialCandidate.detail));
    const partialPlan=partialCandidate.proposal.plan;
    assert.deepEqual(partialPlan.weeks.map(w=>w.audit.workingSets),capture.packet.weeks.map(w=>w.workingSets));
    assert.equal(partialPlan.calendar.entries[0].status,'skipped');
    assert.equal(partialPlan.calendar.entries[0].resolvedOn,'2026-12-01');
    assert.equal(calendarToday(partialPlan,'2026-12-02').next.dayId,program.days[1].id);
    assert.equal(partialPlan.legacyCurrentWeekBoundary.replayVerified,false);
    assert.equal(partialPlan.weeks[0].protectedSlotIds.length,partialPlan.weeks[0].sessions.flatMap(s=>s.exercises).length);
    assert.equal(partialCandidate.proposal.activationBlocked,true);
    // An actual logged prefix retains its legacy record identity rather
    // than inventing a finished workout or a new performance receipt.
    const logged=structuredClone(blob),day=program.days[0];
    logged.history=[{id:'legacy-day-one',programId:program.id,dayId:day.id,dayLabel:day.label,weekIndex:1,
        date:Date.parse('2026-12-01T15:00Z'),unit:'lb',perf:{[day.exercises[0]]:{sets:[{w:40,r:10,workingSetIndex:0}]}}}];
    data.set('wpb:v1',JSON.stringify(logged));
    const loggedCapture=await captureLegacyAppSource(storage,selection);
    assert.equal(loggedCapture.status,'legacy_app_source_ready',JSON.stringify(loggedCapture.detail));
    const loggedContract=await deriveLegacyMigrationContract(loggedCapture.packet.capture,loggedCapture.packet.source.input,partialOptions);
    assert.equal(loggedContract.status,'legacy_contract_ready',JSON.stringify(loggedContract.detail));
    const loggedCandidate=await reviewLegacyMigrationCandidate(loggedCapture.packet.capture,loggedCapture.packet.source.input,loggedContract.contract);
    assert.equal(loggedCandidate.status,'legacy_candidate_review',JSON.stringify(loggedCandidate.detail));
    const loggedPlan=loggedCandidate.proposal.plan;
    assert.equal(loggedPlan.weeks[0].status,'issued');
    assert.equal(loggedPlan.calendar.entries[0].legacyRecordId,'legacy-day-one');
    assert.equal(loggedPlan.calendar.entries[0].legacyReplayVerified,false);
    assert.equal(calendarToday(JSON.parse(JSON.stringify(loggedPlan)),'2026-12-02').next.dayId,program.days[1].id);
    const unfinishedLog=structuredClone(logged);unfinishedLog.history[0].perf[day.exercises[0]].sets[0].done=false;
    data.set('wpb:v1',JSON.stringify(unfinishedLog));
    const unfinishedCapture=await captureLegacyAppSource(storage,selection);
    const unfinishedScope=await deriveLegacyMigrationContract(unfinishedCapture.packet.capture,unfinishedCapture.packet.source.input,partialOptions);
    assert.equal(unfinishedScope.status,'legacy_contract_unresolved');
    assert.equal(unfinishedScope.detail.detail.reason,'PARTIAL_WEEK_RECORDED_SESSION_REQUIRED');
    console.log('LEGACY_COMPLETED_ONLY_SCOPE',JSON.stringify({recordedSetWithoutDone:true,explicitUnfinishedRefused:true,sourceRecordId:loggedPlan.calendar.entries[0].legacyRecordId}));
    const outOfOrder=structuredClone(partial);outOfOrder.saved[0].skips[0].dayId=program.days[1].id;
    data.set('wpb:v1',JSON.stringify(outOfOrder));
    const bad=await captureLegacyAppSource(storage,selection);
    assert.equal(bad.status,'legacy_app_source_ready');
    const blocked=await deriveLegacyMigrationContract(bad.packet.capture,bad.packet.source.input,partialOptions);
    assert.equal(blocked.status,'legacy_contract_unresolved');
    assert.equal(blocked.detail.detail.reason,'PARTIAL_WEEK_NONCONTIGUOUS_ACTIVITY');
    data.set('wpb:v1',JSON.stringify(skipped));
    const skipCapture=await captureLegacyAppSource(storage,selection);
    assert.equal(skipCapture.status,'legacy_app_source_ready',JSON.stringify(skipCapture.detail));
    assert.ok(skipCapture.packet.capture.packet.weeks[1].locks.some(x=>x.kind==='scheduled_skip'));
    const unsafe=await deriveLegacyMigrationContract(skipCapture.packet.capture,skipCapture.packet.source.input,currentOptions);
    assert.equal(unsafe.status,'legacy_contract_unresolved');
    assert.equal(unsafe.detail.detail.reason,'CURRENT_OR_LATER_WEEK_HAS_LEGACY_ACTIVITY');
    assert.deepEqual(skipCapture.packet.source.input.history,[]);
    console.log('LEGACY_SHADOW_WORKOUTS',JSON.stringify({sessions:w.finishedWorkouts.length,sets:issuedSets,
        receipts:w.coachingReceipts.length,weekStatus:w.plans[0].weeks[0].status}));
});

test('saved equal-set noninterfering supersets preserve exact identities and explicit recovery schedule',async()=>{
    const row=(slotId,exerciseId)=>({slotId,exerciseId,sets:3,restSeconds:90,role:'hypertrophy_isolation',supersetGroup:'d:pair:0'});
    const session={dayId:'d',rows:[row('d:0','db_curl'),row('d:1','overhead_cable_triceps')]};
    const args={session,catalog:EXERCISE_MAP,transitionSeconds:10,authorized:true};
    const r=reviewLegacyPairs(args);
    assert.equal(r.status,'legacy_pairs_ready',JSON.stringify(r));
    assert.deepEqual(r.pairs[0].optionIds,['d:0','d:1']);
    assert.equal(r.legacySavings,135);assert.equal(r.rewriteSavings,240);
    assert.equal(r.executionGroups[0].schedule.recoverySecondsA,90);
    assert.equal(r.executionGroups[0].schedule.recoverySecondsB,90);
    assert.equal(reviewLegacyPairs({...args,authorized:false}).reason,'LEGACY_PAIR_REVIEW_REQUIRED');
    const uneven=structuredClone(session);uneven.rows[1].sets=2;
    assert.equal(reviewLegacyPairs({...args,session:uneven}).reason,'LEGACY_PAIR_REQUIRES_EXACT_COMPATIBILITY');
    const protectedPair=structuredClone(session);protectedPair.rows[0].protected=true;
    assert.equal(reviewLegacyPairs({...args,session:protectedPair}).reason,'LEGACY_PAIR_REQUIRES_EXACT_COMPATIBILITY');
    const overlapping=structuredClone(session);overlapping.rows[1].exerciseId='db_curl';
    assert.equal(reviewLegacyPairs({...args,session:overlapping}).reason,'SUPERSET_MUSCLE_INTERFERENCE');
    // Source-bound, explicitly owned terminal finisher, not an automatic
    // same-muscle superset. No fictional time credit or changed row dose.
    const finisher={dayId:'d',rows:[row('d:0','hammer'),row('d:1','reverse-curl')].map(e=>({
        ...e,protected:true,ownership:{sets:'user'}}))};
    const before=structuredClone(finisher);
    const serial=reviewLegacyPairs({...args,session:finisher});
    assert.equal(serial.status,'legacy_pairs_ready',JSON.stringify(serial));
    assert.deepEqual(serial.pairs,[{id:'d:pair:0',kind:'ordered_sequence',optionIds:['d:0','d:1']}]);
    assert.deepEqual(serial.executionGroups,[{...serial.pairs[0],dayId:'d',schedule:null}]);
    assert.equal(serial.legacySavings,135);assert.equal(serial.rewriteSavings,0);
    assert.deepEqual(finisher,before);
    assert.equal(reviewLegacyPairs({...args,session:finisher,authorized:false}).reason,'LEGACY_PAIR_REVIEW_REQUIRED');
    const methodOnly=structuredClone(finisher);methodOnly.rows[0].ownership={progressionStyle:'user'};
    assert.equal(reviewLegacyPairs({...args,session:methodOnly}).reason,'LEGACY_PAIR_REQUIRES_EXACT_COMPATIBILITY');
    const reversed=structuredClone(finisher);reversed.rows.reverse();
    assert.equal(reviewLegacyPairs({...args,session:reversed}).reason,'LEGACY_PAIR_REQUIRES_EXACT_COMPATIBILITY');
    const nonterminal=structuredClone(finisher);nonterminal.rows.push({...row('d:2','db_curl'),supersetGroup:null});
    assert.equal(reviewLegacyPairs({...args,session:nonterminal}).reason,'LEGACY_PAIR_REQUIRES_EXACT_COMPATIBILITY');
    const advanced=structuredClone(finisher);advanced.rows[1].sourceTechnique={type:'myoreps'};
    assert.equal(reviewLegacyPairs({...args,session:advanced}).reason,'LEGACY_PAIR_REQUIRES_EXACT_COMPATIBILITY');
    const cold=JSON.parse(JSON.stringify(finisher));
    assert.deepEqual(reviewLegacyPairs({...args,session:cold}),serial);
    // An explicit sequential choice is not an alternating superset, even
    // with unequal sets, overlapping muscles, or supersets disabled.
    const custom=structuredClone(finisher);
    custom.rows[1].sets=2;
    custom.rows[1].restSeconds=120;
    const original=structuredClone(custom);
    const sequential=reviewLegacyPairs({session:custom,catalog:EXERCISE_MAP,authorized:false,migrationMode:'reviewed_sequential'});
    assert.equal(sequential.status,'legacy_pairs_ready',JSON.stringify(sequential));
    assert.equal(sequential.rewriteSavings,0);
    assert.deepEqual(sequential.pairs,[{id:'d:pair:0',kind:'ordered_sequence',optionIds:['d:0','d:1']}]);
    assert.deepEqual(custom,original);
    const progression=structuredClone(custom);
    progression.rows[0].blockers=['PROGRESSION_CONTEXT_REVIEW_REQUIRED'];
    progression.rows[0].progressionStyle='wave';
    const pending=reviewLegacyPairs({session:progression,catalog:EXERCISE_MAP,migrationMode:'reviewed_sequential'});
    assert.ok(pending.detail.rows[0].reasons.includes('PAIRED_ADVANCED_PROGRESSION_REVIEW_REQUIRED'));
    assert.deepEqual(reviewLegacyPairs({session:progression,catalog:EXERCISE_MAP,migrationMode:'reviewed_sequential',advancedProgressionMode:'reviewed_preservation'}).pairs,sequential.pairs);
    const percentage=structuredClone(custom);percentage.rows[0].blockers=['PERCENTAGE_CONTEXT_REVIEW_REQUIRED'];
    assert.ok(reviewLegacyPairs({session:percentage,catalog:EXERCISE_MAP,migrationMode:'reviewed_sequential',advancedProgressionMode:'reviewed_preservation'}).detail.rows[0].reasons.includes('PAIRED_PERCENTAGE_CONTEXT_REVIEW_REQUIRED'));
    const unsupported=structuredClone(custom);unsupported.rows[1].sourceTechnique={type:'myoreps'};
    assert.equal(reviewLegacyPairs({session:unsupported,catalog:EXERCISE_MAP,migrationMode:'reviewed_sequential'}).reason,'LEGACY_SEQUENTIAL_PAIR_REQUIRES_SUPPORTED_ORDINARY_ROWS');

    const makeExercise=(slotId,exerciseId,role,sets,restSeconds,warmups=[])=>({
        identity:{slotId,exerciseId,gymId:'fixture',equipmentInstanceId:slotId,attachmentId:'none'},role,unit:'lb',activeSeconds:35,
        targets:[...warmups,...Array.from({length:sets},()=>({kind:'working',load:40,reps:10,rir:2,unit:'lb',owner:'prescription',restSeconds}))]});
    const warmup={kind:'warmup',load:20,reps:5,rir:null,unit:'lb',owner:'prescription',restSeconds:60};
    const exercises=[makeExercise('a','db_curl','hypertrophy_isolation',3,120,[warmup]),makeExercise('b','hammer','hypertrophy_isolation',2,90)];
    const issued=issueWorkout({workoutId:'serial-unequal',planRevision:'1',issuedAt:1000,exercises,
        executionGroups:[{id:'serial',kind:'ordered_sequence',optionIds:['a','b'],schedule:null}],allowSupersets:false});
    assert.equal(issued.status,'session_ready',JSON.stringify(issued));
    let live=issued.state;
    const rowIds=live.executionGroups[0].rowIds;
    assert.deepEqual(rowIds.map(id=>live.rows.find(r=>r.id===id).identity.slotId),['a','a','a','a','b','b']);
    const eventFor=(rowId,at,type='complete')=>{
        const row=live.rows.find(r=>r.id===rowId);
        return {id:'serial-'+(live.revision+1),type,workoutId:live.workoutId,expectedRevision:live.revision,at,rowId,
            ...(type==='complete'?{actual:{load:row.target.load,reps:row.target.reps,rir:row.target.rir,unit:'lb'}}:{})};
    };
    assert.equal(reduceWorkout(live,eventFor(rowIds[4],2000)).reason,'EXECUTION_GROUP_ORDER_REQUIRED');
    for(const [i,id] of rowIds.entries()){
        const at=Math.max(live.lastEventAt+35000,live.timer?.deadline??0),row=live.rows.find(r=>r.id===id);
        const result=reduceWorkout(live,eventFor(id,at));
        assert.equal(result.status,'session_ready',JSON.stringify(result));
        live=result.state;
        assert.equal(live.timer.deadline,at+row.target.restSeconds*1000);
        if(i<rowIds.length-1)assert.equal(live.timer.nextRowId,rowIds[i+1]);
        const recovered=restoreWorkout(JSON.parse(JSON.stringify(live)));
        assert.equal(recovered.status,'session_ready',JSON.stringify(recovered));
        assert.deepEqual(recovered.state,live);
        if(i===4)assert.equal(reduceWorkout(live,eventFor(rowIds[3],at+1000,'undo')).reason,'EXECUTION_GROUP_UNDO_REQUIRES_REVERSE_ORDER');
    }
    const finish=reduceWorkout(live,{id:'serial-finish',type:'finish',workoutId:live.workoutId,expectedRevision:live.revision,at:live.lastEventAt+1000});
    assert.equal(finish.status,'session_ready',JSON.stringify(finish));
    assert.equal(finish.state.rows.filter(r=>r.kind==='working'&&r.status==='performed').length,5);
    console.log('SEQUENTIAL_PAIR_RUNTIME',JSON.stringify({workingSets:5,warmups:1,unequal:true,normalRest:true,orderEnforced:true,coldReplay:true,reverseUndoProtected:true}));
});
test('a generated legacy program with an explicitly saved compatible pair converts through the audited candidate',async()=>{
    let fixture=null;
    for(let seed=7010;seed<7022&&!fixture;seed++){
        const generated=generateNextProgramForShell({legacyExercises:EXERCISES,seed,
            config:{...config,goal:'hypertrophy',weeks:2,deload:false,progressionStyle:'double',noSupersets:true,noBodyweight:true},
            makeId:ids('paired-migration-'+seed)});
        const program=generated.program,current={program,legacyExercises:EXERCISES,history:[]};
        const before=await captureLegacyProgram(current);
        assert.equal(before.status,'legacy_capture_ready');
        outer:for(const s of before.packet.weeks[1].sessions)for(let i=0;i<s.exercises.length-1;i++){
            const [a,b]=s.exercises.slice(i,i+2);
            const rows=[a,b].map(e=>({slotId:e.slotId,exerciseId:e.exerciseId,sets:e.sets,
                restSeconds:e.projectedPrescription.prescription.restSeconds,role:e.resolvedCell.role,
                protected:e.protected,technique:e.resolvedCell.tech,effortProfile:e.resolvedCell.effortProfile,supersetGroup:s.dayId+':pair:'+i}));
            const p=reviewLegacyPairs({session:{dayId:s.dayId,rows},catalog:EXERCISE_MAP,transitionSeconds:10,authorized:true});
            if(p.status!=='legacy_pairs_ready')continue;
            program.config.noSupersets=false;program.nextEngine.request.restrictions.allowSupersets=true;
            program.ss={[s.dayId+':'+i]:true};
            const first=program.nextWeekPrescriptions?.[s.dayId+':0']?.[2];
            if(first&&Object.hasOwn(first,'supersetLinks'))first.supersetLinks=[i];
            fixture={current,expected:p,dayId:s.dayId};break outer;
        }
    }
    assert.ok(fixture,'generated fixture needs compatible adjacent isolation visits');
    const {current,expected,dayId}=fixture,capture=await captureLegacyProgram(current);
    assert.equal(capture.status,'legacy_capture_ready',JSON.stringify(capture));
    const intent={currentWeekIndex:1,newPlanId:'paired-migrated',targetPolicyVersion:'rewrite-v1',
        preferences:{includeWarmups:false,allowSupersets:true,split:current.program.config.split},engineRirResolution:'upper',pairTransitionSeconds:10};
    const d=await deriveLegacyMigrationContract(capture,current,intent);
    assert.equal(d.status,'legacy_contract_ready',JSON.stringify(d.detail));
    const r=await reviewLegacyMigrationCandidate(capture,current,d.contract);
    assert.equal(r.status,'legacy_candidate_review',JSON.stringify(r.detail));
    const w=r.proposal.plan.weeks[0],session=w.sessions.find(s=>s.dayId===dayId);
    assert.equal(w.audit.workingSets,capture.packet.weeks[1].workingSets);
    assert.deepEqual(session.executionGroups,expected.executionGroups);
    assert.deepEqual(session.exercises.map(e=>[e.slotId,e.exerciseId,e.sets]),
        capture.packet.weeks[1].sessions.find(s=>s.dayId===dayId).exercises.map(e=>[e.slotId,e.exerciseId,e.sets]));
    assert.equal(w.audit.days.find(d=>d.dayId===dayId).seconds,d.clock.find(d=>d.dayId===dayId).seconds);
    assert.equal((await deriveLegacyMigrationContract(capture,current,{...intent,preferences:{...intent.preferences,allowSupersets:false}})).reason,'LEGACY_PAIR_CONTRACT_UNRESOLVED');
    const sequential=await deriveLegacyMigrationContract(capture,current,{...intent,pairTransitionSeconds:undefined,pairMigrationMode:'reviewed_sequential'});
    assert.equal(sequential.status,'legacy_contract_ready',JSON.stringify(sequential.detail));
    const sequenceCandidate=await reviewLegacyMigrationCandidate(capture,current,sequential.contract);
    assert.equal(sequenceCandidate.status,'legacy_candidate_review',JSON.stringify(sequenceCandidate.detail));
    const serialSession=sequenceCandidate.proposal.plan.weeks[0].sessions.find(s=>s.dayId===dayId);
    assert.deepEqual(serialSession.exercises,session.exercises);
    assert.equal(serialSession.executionGroups[0].kind,'ordered_sequence');
    assert.equal(serialSession.executionGroups[0].schedule,null);
    assert.equal(sequenceCandidate.proposal.plan.weeks[0].audit.workingSets,w.audit.workingSets);
    assert.equal(sequenceCandidate.proposal.plan.weeks[0].audit.days.find(x=>x.dayId===dayId).seconds,
        w.audit.days.find(x=>x.dayId===dayId).seconds+expected.rewriteSavings);
    const altered=structuredClone(d.contract);
    altered.weekContracts[0].rows.find(x=>x.slotId===session.executionGroups[0].optionIds[0]).activeSeconds=1;
    assert.equal((await reviewLegacyMigrationCandidate(capture,current,altered)).reason,'LEGACY_PAIR_ACTIVE_CLOCK_MISMATCH');
    // Execute the full migrated week, not just a numeric pair audit.
    // The equipment and calibration below are synthetic, deliberately
    // independent of any imported historical load authorization.
    for(const mode of ['superset','ordered_sequence']){
    const plan=structuredClone(mode==='superset'?r.proposal.plan:sequenceCandidate.proposal.plan),originalSessions=structuredClone(plan.weeks[0].sessions);
    // Verify week-local permission with a different plan-wide preference.
    plan.preferences.allowSupersets=false;
    plan.calendar=initializeCalendar(plan).calendar;
    let state={revision:0,plans:[plan],coachingReceipts:[],finishedWorkouts:[],activeWorkout:null};
    let completedSets=0,groupRows=0,timerChecks=0;
    const originalSource=await fingerprint(current);
    for(const [i,s] of originalSessions.entries()){
        const today='2026-12-0'+(i+1),at=Date.parse(today+'T15:00:00Z'),p=state.plans[0],next=calendarToday(p,today);
        assert.equal(next.next.dayId,s.dayId);
        const start={expectedWorkspaceRevision:state.revision,expectedPlanRevision:p.revision,
            planId:p.id,sessionId:next.next.id,today,issuedAt:at,workoutId:'migrated-pair-'+mode+'-'+i,
            equipment:s.exercises.map(e=>({slotId:e.slotId,gymId:'pair-fixture-gym',equipmentInstanceId:'fixture-'+e.exerciseId,
                attachmentId:'none',inventory:{kind:'exact',unit:'lb',loads:[20,40,45]},calibrationLoad:40}))};
        const issued=startScheduledWorkout(state,start);
        assert.equal(issued.status,'training_ready',JSON.stringify(issued));
        state=issued.workspace;
        const issuedRows=state.activeWorkout.rows,groups=state.activeWorkout.executionGroups;
        assert.equal(groups.length,s.executionGroups?.length??0);
        const byId=new Map(issuedRows.map(row=>[row.id,row])),ordered=[],seen=new Set();
        for(const row of issuedRows){
            if(seen.has(row.id))continue;
            const group=groups.find(g=>g.rowIds.includes(row.id));
            const ids=group?.rowIds??[row.id];
            ids.forEach(id=>{seen.add(id);ordered.push(id);});
        }
        const eventFor=(rowId,time)=>{
            const live=state.activeWorkout,row=live.rows.find(r=>r.id===rowId);
            return {id:live.workoutId+':'+(live.revision+1),workoutId:live.workoutId,type:'complete',
                expectedRevision:live.revision,at:time,rowId,
                actual:{load:row.issuedTarget.load,reps:row.issuedTarget.reps,rir:row.issuedTarget.rir,unit:'lb'}};
        };
        for(const group of groups){
            const [a,b]=group.optionIds;
            assert.deepEqual(group.rowIds.map(id=>byId.get(id).identity.slotId),mode==='superset'?[a,b,a,b,a,b]:[a,a,a,b,b,b]);
            const invalid=eventFor(group.rowIds[1],at+1000),before=await fingerprint(state);
            assert.equal(applyScheduledWorkoutEvent(state,{expectedWorkspaceRevision:state.revision,today,event:invalid}).reason,'EXECUTION_GROUP_ORDER_REQUIRED');
            assert.equal(await fingerprint(state),before);
        }
        for(const id of ordered){
            const live=state.activeWorkout,group=groups.find(g=>g.rowIds.includes(id)),groupIndex=group?.rowIds.indexOf(id);
            const time=Math.max(live.lastEventAt+35000,live.timer?.deadline??0);
            const event=eventFor(id,time);
            const result=applyScheduledWorkoutEvent(state,{expectedWorkspaceRevision:state.revision,today,event});
            assert.equal(result.status,'training_ready',JSON.stringify(result));
            state=JSON.parse(JSON.stringify(result.workspace));
            completedSets++;
            if(group){
                groupRows++;
                const timer=state.activeWorkout.timer;
                if(groupIndex<group.rowIds.length-1){
                    const nextId=group.rowIds[groupIndex+1],nextRow=byId.get(nextId);
                    const earlier=state.activeWorkout.rows.filter(r=>r.status==='performed'&&
                        r.identity.slotId===nextRow.identity.slotId).at(-1);
                    const expected=mode==='superset'?Math.max(time+group.schedule.transitionSeconds*1000,
                        earlier?earlier.completedAt+Math.max(earlier.issuedTarget.restSeconds,earlier.target.restSeconds)*1000:0):
                        time+byId.get(id).target.restSeconds*1000;
                    assert.equal(timer.nextRowId,nextId);assert.equal(timer.deadline,expected);
                    timerChecks++;
                }
            }
        }
        const live=state.activeWorkout,event={id:live.workoutId+':'+(live.revision+1),workoutId:live.workoutId,
            expectedRevision:live.revision,type:'finish',at:live.lastEventAt+1000};
        const done=applyScheduledWorkoutEvent(state,{expectedWorkspaceRevision:state.revision,today,event});
        assert.equal(done.status,'training_ready',JSON.stringify(done));
        state=done.workspace;
    }
    assert.equal(groupRows,6);assert.equal(timerChecks,5);
    assert.equal(completedSets,w.audit.workingSets);
    assert.equal(state.coachingReceipts.reduce((n,r)=>n+r.sets.length,0),completedSets);
    assert.equal(state.plans[0].weeks[0].status,'completed');
    assert.deepEqual(state.plans[0].weeks[0].sessions,originalSessions);
    assert.equal(await fingerprint(current),originalSource);
    console.log('LEGACY_PAIR_RUNTIME',JSON.stringify({mode,sets:completedSets,groupRows,timerChecks,
        sessions:state.finishedWorkouts.length,receipts:state.coachingReceipts.length}));
    }
    console.log('LEGACY_PAIR_MIGRATION',JSON.stringify({sets:w.audit.workingSets,clock:d.clock.find(d=>d.dayId===dayId),groups:session.executionGroups}));
});

for(const mode of ['scalar','range','mixed','paired-mixed'])test('migrated user-owned '+mode+' requires exact manual target consent and never earns automatic progression',async()=>{
    const ranged=mode!=='scalar',mixed=mode==='mixed'||mode==='paired-mixed',paired=mode==='paired-mixed';
    const {current}=await ordinaryFixture(),p=current.program,day=p.days[0],slot=day.id+':0';
    const original=getNextShellCell(p,day,0,2);
    p.overrides[slot]=markUserPrescriptionOverride(p.overrides[slot],'sets',original.sets);
    if(ranged)p.overrides[slot]=markUserPrescriptionOverride(p.overrides[slot],'rir','1–3');
    if(paired){
        p.config.noSupersets=false;p.nextEngine.request.restrictions.allowSupersets=true;
        p.ss={[day.id+':0']:true};
        const first=p.nextWeekPrescriptions?.[day.id+':0']?.[2];
        if(first&&Object.hasOwn(first,'supersetLinks'))first.supersetLinks=[0];
    }
    const capture=await captureLegacyProgram(current);
    assert.equal(capture.status,'legacy_capture_ready');
    assert.equal(capture.packet.weeks[1].sessions[0].exercises[0].protected,true);
    const d=await deriveLegacyMigrationContract(capture,current,{currentWeekIndex:1,newPlanId:'manual-migrated',
        targetPolicyVersion:'rewrite-v1',preferences:{includeWarmups:false,split:p.config.split},engineRirResolution:'upper',
        ...(ranged?{manualRirMode:'preserve_range'}:{}),...(paired?{pairMigrationMode:'reviewed_sequential'}:{})});
    assert.equal(d.status,'legacy_contract_ready',JSON.stringify(d.detail));
    const r=await reviewLegacyMigrationCandidate(capture,current,d.contract);
    assert.equal(r.status,'legacy_candidate_review',JSON.stringify(r.detail));
    const plan=structuredClone(r.proposal.plan),week=plan.weeks[0],session=week.sessions[0],exercise=session.exercises[0];
    if(ranged){
        assert.equal(exercise.prescription.ownership.rir,'user');
        assert.deepEqual(exercise.prescription.manualRirRange,[1,3]);
        assert.ok(!r.proposal.representationChanges.some(c=>c.field==='rir'&&c.slotId===slot));
        const missingMode=structuredClone(d.contract);delete missingMode.manualRirMode;
        const refused=await reviewLegacyMigrationCandidate(capture,current,missingMode);
        assert.equal(refused.reason,paired?'LEGACY_PAIR_CANDIDATE_UNRESOLVED':'LEGACY_RIR_RANGE_REQUIRES_EXACT_REPRESENTATION');
        if(paired)assert.ok(refused.detail.paired.detail.rows.some(r=>r.slotId===slot&&r.reasons.includes('PRESERVE_MANUAL_RIR_RANGE')));
    }
    assert.equal(exercise.prescription.ownership.sets,'user');
    assert.equal(exercise.sets,original.sets);
    assert.ok(week.protectedSlotIds.includes(slot));
    plan.calendar=initializeCalendar(plan).calendar;
    const w={revision:0,plans:[plan],coachingReceipts:[],finishedWorkouts:[],activeWorkout:null},today='2026-12-01',issuedAt=Date.parse(today+'T15:00:00Z');
    const start={expectedWorkspaceRevision:0,expectedPlanRevision:plan.revision,planId:plan.id,
        sessionId:calendarToday(plan,today).next.id,today,issuedAt,workoutId:'manual-migration',
        equipment:session.exercises.map(e=>({slotId:e.slotId,gymId:'manual-gym',equipmentInstanceId:'fixture-'+e.exerciseId,
            attachmentId:'none',inventory:{kind:'exact',unit:'lb',loads:[20,40,45]},calibrationLoad:40}))};
    const b=start.equipment[0],identity={exerciseId:exercise.exerciseId,slotId:slot,gymId:b.gymId,
        equipmentInstanceId:b.equipmentInstanceId,attachmentId:b.attachmentId};
    const targets=Array.from({length:exercise.sets},(_,i)=>({position:i+1,load:i===0?45:40,
        unit:'lb',reps:exercise.prescription.reps[0],rir:mixed?(i===0?3:1):ranged?2:exercise.prescription.rir}));
    const review=reviewManualPrescriptionIssuance({workspaceRevision:w.revision,plan,week,session,exercise,identity,
        inventory:b.inventory,targets,issuedAt});
    assert.equal(review.status,'manual_issuance_review',JSON.stringify(review));
    if(ranged){
        assert.equal(review.context.rir,mixed?3:2);
        const outside=targets.map(t=>({...t,rir:4}));
        assert.equal(reviewManualPrescriptionIssuance({workspaceRevision:w.revision,plan,week,session,exercise,identity,
            inventory:b.inventory,targets:outside,issuedAt}).reason,'MANUAL_RIR_RANGE_TARGET_REQUIRED');
        const positional=targets.map((t,i)=>({...t,rir:i===0?1:2}));
        const posReview=reviewManualPrescriptionIssuance({workspaceRevision:w.revision,plan,week,session,exercise,identity,
            inventory:b.inventory,targets:positional,issuedAt});
        assert.equal(posReview.status,'manual_issuance_review');
        assert.deepEqual(posReview.manualEffort.rirByPosition,positional.map(t=>t.rir));
    }
    assert.equal(startScheduledWorkout(w,start).reason,'EXACT_MANUAL_PRESCRIPTION_REVIEW_REQUIRED');
    b.manualPrescription={accepted:true,targets,review};
    const invalid=structuredClone(start);invalid.equipment[0].manualPrescription.targets[0].load=20;
    assert.equal(startScheduledWorkout(w,invalid).reason,'EXACT_MANUAL_PRESCRIPTION_REVIEW_REQUIRED');
    const stale=structuredClone(start);stale.equipment[0].manualPrescription.review.workspaceRevision=99;
    assert.equal(startScheduledWorkout(w,stale).reason,'EXACT_MANUAL_PRESCRIPTION_REVIEW_REQUIRED');
    let issued;
    if(paired){
        const db=storage(w),controller=createBrowserTrainingController(db),draft=structuredClone(start);
        draft.equipment[0].manualPrescription={accepted:false,targets};
        assert.equal(startScheduledWorkout(w,draft).reason,'EXACT_MANUAL_PRESCRIPTION_REVIEW_REQUIRED');
        const preview=await controller.reviewStart(draft);
        assert.equal(preview.status,'workout_start_review',JSON.stringify(preview));
        assert.equal(preview.mayAutoApply,false);
        assert.deepEqual(await db.read(),w);
        assert.deepEqual(preview.request.equipment[0].manualPrescription,{accepted:true,targets,review});
        issued=startScheduledWorkout(w,preview.request);
        assert.deepEqual(issued.workspace.activeWorkout.rows,preview.rows);
        console.log('BROWSER_MANUAL_PAIR_PREVIEW',JSON.stringify({sets:targets.length,exactReview:true,readOnly:true}));
    }else issued=startScheduledWorkout(w,start);
    assert.equal(issued.status,'training_ready',JSON.stringify(issued));
    let state=issued.workspace;
    const manual=state.activeWorkout.rows.filter(row=>row.identity.slotId===slot);
    assert.deepEqual(manual.map(row=>row.issuedTarget.load),targets.map(t=>t.load));
    assert.ok(manual.every((row,i)=>row.issuedTarget.owner==='manual'&&row.issuedTarget.rir===targets[i].rir));
    if(mixed){
        const issuedInput=structuredClone(state.activeWorkout.issuance),ex=issuedInput.exercises[0];
        assert.deepEqual(ex.manualEffort.rirByPosition,targets.map(t=>t.rir));
        const tampered=structuredClone(issuedInput);tampered.exercises[0].manualEffort.rirByPosition[0]=0;
        assert.equal(issueWorkout(tampered).reason,'INVALID_MANUAL_EFFORT_ISSUANCE');
        const unowned=structuredClone(issuedInput);unowned.exercises[0].targets[0].owner='prescription';
        assert.equal(issueWorkout(unowned).reason,'INVALID_MANUAL_EFFORT_ISSUANCE');
    }
    assert.ok(state.activeWorkout.rows.filter(row=>row.identity.slotId!==slot).every(row=>row.issuedTarget.owner==='prescription'));
    for(const row of [...state.activeWorkout.rows]){
        const live=state.activeWorkout,event={id:live.workoutId+':'+(live.revision+1),workoutId:live.workoutId,
            type:'complete',expectedRevision:live.revision,at:live.lastEventAt+1000,rowId:row.id,
            actual:{load:row.issuedTarget.load,reps:row.issuedTarget.reps,rir:row.issuedTarget.rir,unit:'lb'}};
        const next=applyScheduledWorkoutEvent(state,{expectedWorkspaceRevision:state.revision,today,event});
        assert.equal(next.status,'training_ready',JSON.stringify(next));state=JSON.parse(JSON.stringify(next.workspace));
    }
    const live=state.activeWorkout,done=applyScheduledWorkoutEvent(state,{expectedWorkspaceRevision:state.revision,today,
        event:{id:live.workoutId+':'+(live.revision+1),workoutId:live.workoutId,expectedRevision:live.revision,type:'finish',at:live.lastEventAt+1000}});
    assert.equal(done.status,'training_ready',JSON.stringify(done));
    const receipt=done.workspace.coachingReceipts.find(x=>x.identity.slotId===slot);
    assert.ok(receipt.sets.every(s=>s.nonComparable===true));
    if(ranged){assert.equal(receipt.progressionContext.rir,mixed?3:2);assert.deepEqual(done.workspace.plans[0].weeks[0].sessions[0].exercises[0].prescription.manualRirRange,[1,3]);}
    if(mixed){assert.deepEqual(receipt.manualEffort.rirByPosition,targets.map(t=>t.rir));assert.deepEqual(receipt.sets.map(s=>s.issuedRir),targets.map(t=>t.rir));}
    assert.deepEqual(receipt.sets.map(s=>s.load),targets.map(t=>t.load));
    assert.deepEqual(done.workspace.plans[0].weeks[0].sessions,plan.weeks[0].sessions);
    if(paired){
        assert.equal(session.executionGroups[0].kind,'ordered_sequence');
        assert.equal(session.executionGroups[0].optionIds[0],slot);
        assert.equal(restoreWorkout(JSON.parse(JSON.stringify(live))).status,'session_ready');
        console.log('LEGACY_SEQUENTIAL_MANUAL_RIR',JSON.stringify({sets:receipt.sets.length,rirByPosition:receipt.manualEffort.rirByPosition,sourcePreserved:true}));
    }
    console.log('LEGACY_MANUAL_ISSUANCE',JSON.stringify({slot,ranged,mixed,sets:receipt.sets.length,loads:receipt.sets.map(s=>s.load),issuedRir:receipt.progressionContext.rir}));
});

test('legacy progressive effort profile exactly matches incumbent positional ranges across supported bands and set counts',()=>{
    for(const role of ['hypertrophy_compound','hypertrophy_isolation'])for(let sets=1;sets<=20;sets++)
        for(let lo=0;lo<=10;lo++)for(let hi=lo;hi<=10;hi++){
            const range=[lo,hi],profile='progressive_rir_v1';
            const result=compileLegacyEffortProfile({profile,range,sets,role});
            assert.deepEqual(result.ranges,Array.from({length:sets},(_,i)=>workingSetRirRange(range,i,sets,profile,role)));
        }
});
for(const paired of [false,true])test('saved engine-owned progressive effort profile preserves original ownership and issues reviewed positional effort'+(paired?' with sequential pairing':''),async()=>{
    const {current}=await ordinaryFixture(),p=current.program;
    const original=await captureLegacyProgram(current);
    const s=original.packet.weeks[1].sessions[0],e=s.exercises.find((x,i)=>x.sets>=2&&['hypertrophy_isolation','hypertrophy_compound'].includes(x.resolvedCell.role)&&
        (!paired||i+1<s.exercises.length&&!s.exercises[i+1].protected&&!s.exercises[i+1].resolvedCell.tech&&!s.exercises[i+1].resolvedCell.effortProfile));
    assert.ok(e);
    const cell=p.nextWeekPrescriptions[e.slotId][2];
    cell.rir=[1,3];cell.effortProfile='progressive_rir_v1';
    if(paired){
        const i=s.exercises.indexOf(e);
        p.config.noSupersets=false;p.nextEngine.request.restrictions.allowSupersets=true;
        p.ss={[s.dayId+':'+i]:true};
        const first=p.nextWeekPrescriptions?.[s.dayId+':0']?.[2];
        if(first&&Object.hasOwn(first,'supersetLinks'))first.supersetLinks=[i];
    }
    const capture=await captureLegacyProgram(current);
    assert.equal(capture.status,'legacy_capture_ready');
    const saved=capture.packet.weeks[1].sessions[0].exercises.find(x=>x.slotId===e.slotId);
    assert.equal(saved.resolvedCell.effortProfile,'progressive_rir_v1');
    const intent={currentWeekIndex:1,newPlanId:'profile-migrated',targetPolicyVersion:'rewrite-v1',
        preferences:{includeWarmups:false,split:p.config.split},engineRirResolution:'upper',...(paired?{pairMigrationMode:'reviewed_sequential'}:{})};
    const missing=await deriveLegacyMigrationContract(capture,current,intent);
    assert.equal(missing.reason,paired?'LEGACY_PAIR_CONTRACT_UNRESOLVED':'LEGACY_EFFORT_CONTRACT_UNRESOLVED');
    if(paired)assert.ok(missing.detail.paired.detail.rows.some(r=>r.slotId===e.slotId&&r.reasons.includes('REVIEW_SAVED_EFFORT_PROFILE')));
    const derived=await deriveLegacyMigrationContract(capture,current,{...intent,effortProfileMode:'reviewed_profile'});
    assert.equal(derived.status,'legacy_contract_ready',JSON.stringify(derived.detail));
    const r=await reviewLegacyMigrationCandidate(capture,current,derived.contract);
    assert.equal(r.status,'legacy_candidate_review',JSON.stringify(r.detail));
    const plan=structuredClone(r.proposal.plan),week=plan.weeks[0],session=week.sessions[0],exercise=session.exercises.find(x=>x.slotId===e.slotId);
    const profile=exercise.prescription.legacyEffortProfile;
    assert.deepEqual(profile.ranges,Array.from({length:exercise.sets},(_,i)=>workingSetRirRange([1,3],i,exercise.sets,'progressive_rir_v1',exercise.prescription.role)));
    assert.deepEqual(exercise.prescription.ownership,saved.resolvedCell.ownership);
    assert.ok(week.protectedSlotIds.includes(e.slotId));
    assert.equal(week.audit.workingSets,original.packet.weeks[1].workingSets);
    plan.calendar=initializeCalendar(plan).calendar;
    const workspace={revision:0,plans:[plan],coachingReceipts:[],finishedWorkouts:[],activeWorkout:null},today='2026-12-01',issuedAt=Date.parse(today+'T15:00:00Z');
    const start={expectedWorkspaceRevision:0,expectedPlanRevision:plan.revision,planId:plan.id,sessionId:calendarToday(plan,today).next.id,today,issuedAt,
        workoutId:'profile-migration',equipment:session.exercises.map(x=>({slotId:x.slotId,gymId:'fixture-gym',equipmentInstanceId:'fixture-'+x.exerciseId,
            attachmentId:'none',inventory:{kind:'exact',unit:'lb',loads:[20,40,45]},calibrationLoad:40}))};
    const b=start.equipment.find(x=>x.slotId===e.slotId),identity={exerciseId:exercise.exerciseId,slotId:e.slotId,gymId:b.gymId,equipmentInstanceId:b.equipmentInstanceId,attachmentId:b.attachmentId};
    const targets=profile.ranges.map((range,i)=>({position:i+1,load:40,unit:'lb',reps:exercise.prescription.reps[0],rir:range[0]}));
    const args={workspaceRevision:0,plan,week,session,exercise,identity,inventory:b.inventory,targets,issuedAt};
    const review=reviewManualPrescriptionIssuance(args);
    assert.equal(review.status,'manual_issuance_review',JSON.stringify(review));
    const bad=structuredClone(targets);bad[0].rir=1;
    assert.equal(reviewManualPrescriptionIssuance({...args,targets:bad}).reason,'LEGACY_POSITIONAL_EFFORT_TARGET_REQUIRED');
    assert.equal(startScheduledWorkout(workspace,start).reason,'EXACT_MANUAL_PRESCRIPTION_REVIEW_REQUIRED');
    b.manualPrescription={accepted:true,targets,review};
    let issued;
    if(paired){
        const db=storage(workspace),controller=createBrowserTrainingController(db),draft=structuredClone(start);
        draft.equipment.find(x=>x.slotId===e.slotId).manualPrescription={accepted:false,targets};
        const preview=await controller.reviewStart(draft);
        assert.equal(preview.status,'workout_start_review',JSON.stringify(preview));
        assert.deepEqual(await db.read(),workspace);
        assert.deepEqual(preview.request.equipment.find(x=>x.slotId===e.slotId).manualPrescription,{accepted:true,targets,review});
        issued=startScheduledWorkout(workspace,preview.request);
        assert.deepEqual(issued.workspace.activeWorkout.rows,preview.rows);
        console.log('BROWSER_EFFORT_PAIR_PREVIEW',JSON.stringify({sets:targets.length,exactReview:true,readOnly:true}));
    }else issued=startScheduledWorkout(workspace,start);
    assert.equal(issued.status,'training_ready',JSON.stringify(issued));
    assert.deepEqual(issued.workspace.activeWorkout.rows.filter(x=>x.identity.slotId===e.slotId).map(x=>x.issuedTarget.rir),targets.map(t=>t.rir));
    if(paired){
        const group=session.executionGroups[0];
        assert.equal(group.kind,'ordered_sequence');assert.equal(group.optionIds[0],e.slotId);
        let state=issued.workspace;
        const ids=state.activeWorkout.executionGroups[0].rowIds;
        const bRow=state.activeWorkout.rows.find(x=>x.id===ids.at(-1));
        assert.equal(reduceWorkout(state.activeWorkout,{id:'early-b',workoutId:state.activeWorkout.workoutId,type:'complete',
            expectedRevision:state.activeWorkout.revision,at:issuedAt+1000,rowId:bRow.id,
            actual:{load:bRow.target.load,reps:bRow.target.reps,rir:bRow.target.rir,unit:'lb'}}).reason,'EXECUTION_GROUP_ORDER_REQUIRED');
        while(nextWorkoutFocusRow(state.activeWorkout)){
            const live=state.activeWorkout,row=nextWorkoutFocusRow(live),at=Math.max(live.lastEventAt+35000,live.timer?.deadline??0);
            const next=applyScheduledWorkoutEvent(state,{expectedWorkspaceRevision:state.revision,today,event:{
                id:live.workoutId+':'+(live.revision+1),workoutId:live.workoutId,type:'complete',expectedRevision:live.revision,
                at,rowId:row.id,actual:{load:row.issuedTarget.load,reps:row.issuedTarget.reps,rir:row.issuedTarget.rir,unit:'lb'}}});
            assert.equal(next.status,'training_ready',JSON.stringify(next));state=JSON.parse(JSON.stringify(next.workspace));
        }
        const live=state.activeWorkout,done=applyScheduledWorkoutEvent(state,{expectedWorkspaceRevision:state.revision,today,event:{
            id:live.workoutId+':'+(live.revision+1),workoutId:live.workoutId,type:'finish',expectedRevision:live.revision,at:live.lastEventAt+1000}});
        assert.equal(done.status,'training_ready',JSON.stringify(done));
        const receipt=done.workspace.coachingReceipts.find(x=>x.identity.slotId===e.slotId);
        assert.deepEqual(receipt.manualEffort.rirByPosition,targets.map(t=>t.rir));
        assert.ok(receipt.sets.every(s=>s.nonComparable===true));
        assert.equal(restoreWorkout(JSON.parse(JSON.stringify(live))).status,'session_ready');
        console.log('LEGACY_SEQUENTIAL_EFFORT_PROFILE',JSON.stringify({sets:exercise.sets,ranges:profile.ranges,normalRest:true,order:true,coldReplay:true}));
    }
    console.log('LEGACY_EFFORT_PROFILE',JSON.stringify({sets:exercise.sets,ranges:profile.ranges,issuedRir:targets.map(t=>t.rir)}));
});

// B1115: the athlete asked that saved amplifier sets not block the upgrade.
// With engine_managed the saved amplifier is not copied: sets, reps and
// method carry over, the engine decides when an amplifier applies, and the
// original is disclosed in the changes. A saved pair runs sequentially.
for(const scenario of [
    {type:'myo_reps',cue:'Myo-reps',legacySeconds:75},
    {type:'drop_set',cue:'Drop set',legacySeconds:60},
    {type:'myo_reps',cue:'Myo-reps',legacySeconds:75,paired:true}
])test('engine-managed legacy '+scenario.type+(scenario.paired?' in a saved pair':'')+' carries sets and reps without the saved amplifier',async()=>{
    let chosen=null;
    for(let seed=7010;seed<7026&&!chosen;seed++){
        const {current}=await ordinaryFixture(seed),p=current.program,original=await captureLegacyProgram(current);
        for(const s of original.packet.weeks[1].sessions){
            const e=s.exercises.find((x,i)=>x.sets>=2&&!x.protected&&
                (!scenario.paired||i+1<s.exercises.length&&s.exercises[i+1].sets>=2&&!s.exercises[i+1].protected&&
                    !s.exercises[i+1].resolvedCell.tech&&!s.exercises[i+1].resolvedCell.effortProfile)&&
                !x.resolvedCell.effortProfile&&['double','dynamic','linear'].includes(x.resolvedCell.progressionStyle)&&
                compileTechnique(EXERCISE_MAP.get(x.exerciseId),x.resolvedCell.role,
                    'hypertrophy_accumulation',p.nextEngine.request.athlete.experience,scenario.type).status==='technique_compiled'&&
                s.estimatedMinutes*60+scenario.legacySeconds<=s.maximumMinutes*60);
            if(e){chosen={current,p,s,e};break;}
        }
    }
    assert.ok(chosen,'generated compatible fixture required for '+scenario.type);
    const {current,p,s,e}=chosen,cell=p.nextWeekPrescriptions[e.slotId][2];
    cell.rir=[2,2];cell.tech=scenario.cue;
    if(scenario.paired){
        const i=s.exercises.indexOf(e);p.config.noSupersets=false;p.nextEngine.request.restrictions.allowSupersets=true;
        p.ss={[s.dayId+':'+i]:true};const first=p.nextWeekPrescriptions?.[s.dayId+':0']?.[2];
        if(first&&Object.hasOwn(first,'supersetLinks'))first.supersetLinks=[i];
    }
    const capture=await captureLegacyProgram(current);
    assert.equal(capture.status,'legacy_capture_ready');
    const intent={currentWeekIndex:1,newPlanId:'technique-engine-managed',targetPolicyVersion:'rewrite-v1',
        preferences:{includeWarmups:false,split:p.config.split},engineRirResolution:'upper',techniqueMigrationMode:'engine_managed',
        ...(scenario.paired?{pairMigrationMode:'reviewed_sequential'}:{})};
    const d=await deriveLegacyMigrationContract(capture,current,intent);
    assert.equal(d.status,'legacy_contract_ready',JSON.stringify(d.detail));
    const r=await reviewLegacyMigrationCandidate(capture,current,d.contract);
    assert.equal(r.status,'legacy_candidate_review',JSON.stringify(r.detail));
    const week=r.proposal.plan.weeks[0],row=week.sessions.find(x=>x.dayId===s.dayId).exercises.find(x=>x.slotId===e.slotId);
    assert.equal(row.sets,e.sets);
    assert.equal(row.prescription.rir,2);
    assert.equal(row.prescription.advancedTechnique,undefined,'the saved amplifier is not copied');
    assert.equal(week.audit.workingSets,capture.packet.weeks[1].workingSets);
    assert.ok(!week.protectedSlotIds.includes(e.slotId));
    const diff=r.proposal.representationChanges.find(c=>c.field==='engineManagedTechnique'&&c.slotId===e.slotId);
    assert.equal(diff.before.type,scenario.type);
    assert.equal(diff.after,null);
    assert.equal(diff.legacySeconds,scenario.legacySeconds);
    const clock=d.clock.find(x=>x.dayId===s.dayId);
    assert.equal(clock.techniqueClockDifferenceSeconds,-scenario.legacySeconds);
    if(scenario.paired)assert.equal(week.sessions.find(x=>x.dayId===s.dayId).executionGroups[0].kind,'ordered_sequence');
});

for(const scenario of [
    {type:'drop_set',cue:'Drop set',legacySeconds:60,rewriteSeconds:90,loads:[70,50],rests:[10,10]},
    {type:'myo_reps',cue:'Myo-reps',legacySeconds:75,rewriteSeconds:120,loads:[90,90,90],rests:[20,20,20]},
    {type:'myo_reps',cue:'Myo-reps',legacySeconds:75,rewriteSeconds:120,loads:[90,90,90],rests:[20,20,20],targetRir:3},
    {type:'myo_reps',cue:'Myo-reps',legacySeconds:75,rewriteSeconds:120,loads:[90,90,90],rests:[20,20,20],targetRir:2,baseSets:1},
    {type:'lengthened_partials',cue:'Lengthened partials',legacySeconds:45,rewriteSeconds:25,loads:[90],rests:[0]},
    {type:'myo_reps',cue:'Myo-reps',legacySeconds:75,rewriteSeconds:120,loads:[90,90,90],rests:[20,20,20],paired:true}
])test('reviewed legacy '+scenario.type+' at RIR '+(scenario.targetRir??2)+' with '+(scenario.baseSets??'original')+' straight sets: conversion and full runtime retain all straight sets'+(scenario.paired?' with sequential pairing':''),async()=>{
    let chosen=null;
    // Search bounded deterministic real generated rosters, not an invented
    // catalog exercise or a fabricated legacy prescription/clock.
    for(let seed=7010;seed<7026&&!chosen;seed++){
        const {current}=await ordinaryFixture(seed),p=current.program,original=await captureLegacyProgram(current);
        for(const s of original.packet.weeks[1].sessions){
            const e=s.exercises.find((x,i)=>x.sets>=2&&!x.protected&&
                (!scenario.paired||i+1<s.exercises.length&&s.exercises[i+1].sets>=2&&!s.exercises[i+1].protected&&
                    !s.exercises[i+1].resolvedCell.tech&&!s.exercises[i+1].resolvedCell.effortProfile&&
                    ['double','dynamic','linear'].includes(s.exercises[i+1].resolvedCell.progressionStyle))&&
                !x.resolvedCell.effortProfile&&['double','dynamic','linear'].includes(x.resolvedCell.progressionStyle)&&
                compileTechnique(EXERCISE_MAP.get(x.exerciseId),x.resolvedCell.role,
                    'hypertrophy_accumulation',p.nextEngine.request.athlete.experience,scenario.type).status==='technique_compiled'&&
                s.estimatedMinutes*60+scenario.rewriteSeconds<=s.maximumMinutes*60);
            if(e){chosen={current,p,original,s,e,seed};break;}
        }
    }
    assert.ok(chosen,'generated compatible fixture required for '+scenario.type);
    const {current,p,original,s,e,seed}=chosen,cell=p.nextWeekPrescriptions[e.slotId][2];
    cell.rir=[scenario.targetRir??2,scenario.targetRir??2];cell.tech=scenario.cue;
    if(scenario.baseSets!==undefined)cell.sets=scenario.baseSets;
    if(scenario.paired){
        const i=s.exercises.indexOf(e);p.config.noSupersets=false;p.nextEngine.request.restrictions.allowSupersets=true;
        p.ss={[s.dayId+':'+i]:true};const first=p.nextWeekPrescriptions?.[s.dayId+':0']?.[2];
        if(first&&Object.hasOwn(first,'supersetLinks'))first.supersetLinks=[i];
    }
    const capture=await captureLegacyProgram(current);
    assert.equal(capture.status,'legacy_capture_ready');
    const intent={currentWeekIndex:1,newPlanId:'technique-migrated',targetPolicyVersion:'rewrite-v1',
        preferences:{includeWarmups:false,split:p.config.split},engineRirResolution:'upper'};
    assert.equal((await deriveLegacyMigrationContract(capture,current,intent)).reason,scenario.paired?'LEGACY_PAIR_CONTRACT_UNRESOLVED':'LEGACY_TECHNIQUE_CONTRACT_UNRESOLVED');
    const d=await deriveLegacyMigrationContract(capture,current,{...intent,techniqueMigrationMode:'reviewed_replacement',
        ...(scenario.paired?{pairMigrationMode:'reviewed_sequential'}:{})});
    assert.equal(d.status,'legacy_contract_ready',JSON.stringify(d.detail));
    const r=await reviewLegacyMigrationCandidate(capture,current,d.contract);
    assert.equal(r.status,'legacy_candidate_review',JSON.stringify(r.detail));
    const week=r.proposal.plan.weeks[0],row=week.sessions.find(x=>x.dayId===s.dayId).exercises.find(x=>x.slotId===e.slotId);
    if(scenario.paired){const group=week.sessions.find(x=>x.dayId===s.dayId).executionGroups[0];
        assert.equal(group.kind,'ordered_sequence');assert.equal(group.schedule,null);assert.equal(group.optionIds[0],e.slotId);}
    assert.equal(row.sets,scenario.baseSets??e.sets);
    assert.equal(row.prescription.rir,scenario.targetRir??2);
    assert.equal(week.audit.workingSets,capture.packet.weeks[1].workingSets);
    assert.ok(week.protectedSlotIds.includes(e.slotId));
    const diff=r.proposal.representationChanges.find(c=>c.field==='advancedTechnique'&&c.slotId===e.slotId);
    assert.equal(diff.before.type,scenario.type);
    if(scenario.type==='drop_set')assert.deepEqual(diff.before.drops.map(x=>x.restSeconds),[15,15]);
    if(scenario.type==='myo_reps')assert.deepEqual(diff.before.miniSets,{minimum:3,maximum:5,targetReps:5,restSeconds:15});
    if(scenario.type==='lengthened_partials')assert.deepEqual(diff.before.partials,{onLastSet:true,position:'lengthened'});
    assert.deepEqual(diff.after.stages.map(x=>x.restBeforeSeconds),scenario.rests);
    assert.equal(diff.legacySeconds,scenario.legacySeconds);assert.equal(diff.rewriteSeconds,scenario.rewriteSeconds);
    assert.equal(diff.after.additionalWorkingSets,0);
    const clock=d.clock.find(x=>x.dayId===s.dayId);
    assert.equal(clock.techniqueClockDifferenceSeconds,scenario.rewriteSeconds-scenario.legacySeconds);
    assert.equal(week.audit.days.find(x=>x.dayId===s.dayId).seconds,clock.seconds);
    assert.equal(reviewLegacyTechnique({technique:scenario.cue,sourceTechnique:diff.before,protected:true,sets:3},
        {mode:'reviewed_replacement'}).status,'legacy_technique_unresolved');
    // Exercise every scheduled session through the same runtime used by
    // normal plans. The final performed load deliberately differs from
    // both the initial calibration and the previous working-set load.
    const plan=structuredClone(r.proposal.plan),originalSessions=structuredClone(plan.weeks[0].sessions);
    const sourceFingerprint=await fingerprint(current);
    plan.calendar=initializeCalendar(plan).calendar;
    let state={revision:0,plans:[plan],coachingReceipts:[],finishedWorkouts:[],activeWorkout:null};
    let ordinary=0,extensions=0,stopChecked=false;
    for(const [i,session] of originalSessions.entries()){
        const today='2026-12-0'+(i+1),issuedAt=Date.parse(today+'T15:00:00Z'),activePlan=state.plans[0];
        const next=calendarToday(activePlan,today);
        assert.equal(next.next.dayId,session.dayId);
        const started=startScheduledWorkout(state,{expectedWorkspaceRevision:state.revision,expectedPlanRevision:activePlan.revision,
            planId:activePlan.id,sessionId:next.next.id,today,issuedAt,workoutId:'technique-migration-'+i,
            equipment:session.exercises.map(x=>({slotId:x.slotId,gymId:'fixture-gym',equipmentInstanceId:'fixture-'+x.exerciseId,
                attachmentId:'none',inventory:{kind:'grid',unit:'lb',minimum:5,maximum:200,increment:5},calibrationLoad:100}))});
        assert.equal(started.status,'training_ready',JSON.stringify(started));state=started.workspace;
        const eventFor=(type,extra={})=>{const live=state.activeWorkout;return {id:live.workoutId+':'+(live.revision+1),
            workoutId:live.workoutId,expectedRevision:live.revision,type,
            at:Math.max(live.lastEventAt+35000,live.timer?.deadline??0),...extra};};
        const apply=event=>applyScheduledWorkoutEvent(state,{expectedWorkspaceRevision:state.revision,today,event});
        while(state.activeWorkout.rows.some(x=>x.status==='pending')){
            const live=state.activeWorkout,x=live.rows.find(x=>x.status==='pending');
            const final=x.kind==='working'&&x.identity.slotId===e.slotId&&session.dayId===s.dayId&&x.position===row.sets;
            if(x.kind==='extension'){
                extensions++;
                assert.equal(x.identity.slotId,e.slotId);
                assert.equal(x.issuedTarget.load,scenario.loads[x.stage-1]);
                assert.equal(x.issuedTarget.rangeOfMotion,scenario.type==='lengthened_partials'?'lengthened_partial':'full');
                if(scenario.rests[x.stage-1]===0)assert.equal(live.timer,null);
                else assert.equal(live.timer.deadline-live.timer.startedAt,scenario.rests[x.stage-1]*1000);
                if(x.stage===1){
                    const base=live.rows.find(r=>r.id===x.baseRowId);
                    assert.equal(base.actual.load,90);assert.equal(base.position,row.sets);
                    assert.equal(apply(eventFor('finish')).reason,'PENDING_ROWS_REQUIRE_RESOLUTION');
                    const tail=live.rows.find(r=>r.kind==='extension'&&r.stage===2);
                    if(tail)assert.equal(apply(eventFor('complete',{rowId:tail.id,actual:{load:scenario.loads[1],reps:tail.issuedTarget.reps,rir:0,unit:'lb'}})).reason,scenario.paired?'EXECUTION_GROUP_ORDER_REQUIRED':'EXTENSION_SEQUENCE_OR_LOAD_MISMATCH');
                    assert.equal(apply(eventFor('complete',{rowId:x.id,actual:{load:x.issuedTarget.load+5,reps:x.issuedTarget.reps,rir:0,unit:'lb'}})).reason,'EXTENSION_SEQUENCE_OR_LOAD_MISMATCH');
                    const stopped=apply(eventFor('stop_extensions',{rowId:x.id}));
                    assert.equal(stopped.status,'training_ready');
                    assert.ok(stopped.workspace.activeWorkout.rows.filter(r=>r.kind==='extension').every(r=>r.status==='skipped'&&r.actual===null));
                    stopChecked=true;
                }
            }else ordinary++;
            if(final&&scenario.targetRir===3){
                const noExtension=apply(eventFor('complete',{rowId:x.id,actual:{load:90,
                    reps:x.issuedTarget.reps,rir:3,unit:'lb'}}));
                assert.equal(noExtension.status,'training_ready',JSON.stringify(noExtension));
                assert.equal(noExtension.workspace.activeWorkout.rows.filter(r=>r.kind==='extension').length,0);
                assert.equal(noExtension.workspace.activeWorkout.rows.find(r=>r.id===x.id).extensionResolution,'VERIFIED_FINAL_WORKING_SET_REQUIRED');
                assert.equal(x.issuedTarget.rir,3);
            }
            const event=eventFor('complete',{rowId:x.id,actual:{load:final?90:x.issuedTarget.load,
                reps:x.issuedTarget.reps,rir:final?2:x.issuedTarget.rir,unit:'lb'}});
            const result=apply(event);
            assert.equal(result.status,'training_ready',JSON.stringify(result));
            state=JSON.parse(JSON.stringify(result.workspace));
            if(final){
                const extra=state.activeWorkout.rows.filter(r=>r.kind==='extension');
                assert.deepEqual(extra.map(r=>r.issuedTarget.load),scenario.loads);
                assert.ok(extra.every(r=>r.baseRowId===x.id));
            }
        }
        const done=apply(eventFor('finish'));
        assert.equal(done.status,'training_ready',JSON.stringify(done));state=done.workspace;
    }
    assert.equal(ordinary,week.audit.workingSets);assert.equal(extensions,scenario.loads.length);assert.equal(stopChecked,true);
    assert.equal(state.coachingReceipts.reduce((n,r)=>n+r.sets.length,0),ordinary);
    assert.deepEqual(state.extensionReceipts.map(r=>r.actual.load),scenario.loads);
    assert.ok(state.extensionReceipts.every(r=>r.status==='performed'));
    assert.equal(state.plans[0].weeks[0].status,'completed');
    assert.deepEqual(state.plans[0].weeks[0].sessions,originalSessions);
    assert.equal(await fingerprint(current),sourceFingerprint);
    console.log('LEGACY_TECHNIQUE_RUNTIME',JSON.stringify({type:scenario.type,seed,ordinary,extensions,finalLoad:90,extensionLoads:scenario.loads,
        sessions:state.finishedWorkouts.length,receiptCount:state.coachingReceipts.length,stopChecked}));
    console.log('LEGACY_TECHNIQUE_REPLACEMENT',JSON.stringify({sets:week.audit.workingSets,type:diff.after.type,clock}));
    if(scenario.paired){const snapshot=state.finishedWorkouts.find(w=>w.executionGroups?.length);assert.ok(snapshot);
        const g=snapshot.executionGroups[0];assert.deepEqual(snapshot.events.filter(e=>e.type==='complete'&&g.rowIds.includes(e.rowId)).map(e=>e.rowId),g.rowIds);
        assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(snapshot))).state,snapshot);
        console.log('LEGACY_SEQUENTIAL_AMPLIFIER_RUNTIME',JSON.stringify({sets:ordinary,extensions,receipts:state.coachingReceipts.length,sourceUnchanged:true}));}
});


test('a completed saved cycle is explicitly archived without creating a new training plan',async()=>{
    const built=generateNextCycleForShell({legacyExercises:EXERCISES,seed:7010,templateId:'custom',
        blocks:[{phase:'hypertrophy_accumulation',weeks:4},{phase:'strength_accumulation',weeks:3}],
        config:{...config,split:'ulppl',days:5,session:'s90',noSupersets:true},
        adaptBetweenBlocks:false,adaptTrainingSplit:false,makeId:ids('completed-library-cycle')});
    const cycle={...built.cycle,done:true,activeBlock:built.blocks.length-1};
    const old=structuredClone(built.blocks),day=old[0].days[0];
    const blob={v:STORE_VERSION,savedAt:1000,saved:old,cycles:[cycle],
        history:[{id:'old-cycle-session',programId:old[0].id,dayId:day.id,weekIndex:1,date:1000,unit:'lb',
            perf:{[day.exercises[0]]:{sets:[{done:true,w:40,r:10}]}}}],
        custom:[],drafts:{},pinnedId:null,unit:'lb'};
    const raw=JSON.stringify(blob),data=new Map([['wpb:v1',raw]]);
    const legacy={getItem:k=>data.get(k)??null,setItem(){throw Error('Legacy source must remain read-only');}};
    const ownership={require(){},writable:()=>true};
    const request={kind:'cycle',sourceId:cycle.id,disposition:'archive_completed_cycle'};
    const inventory=await reviewLegacyLibraryInventory(legacy,{ownership});
    assert.equal(inventory.status,'legacy_library_inventory_ready',JSON.stringify(inventory));
    assert.deepEqual(inventory.packet.blockers,[]);
    const {reviewInitialLegacyTransfer}=await import('./legacy-app-source.mjs');
    const hint=await reviewInitialLegacyTransfer(legacy,{ownership});
    assert.equal(hint.status,'initial_transfer_inventory_ready');
    assert.equal(hint.sources[0].completedArchiveReady,true);
    assert.equal(data.get('wpb:v1'),raw);
    const options={ownership,inventory,baseCatalog:EXERCISES,requests:[request]};
    const initial={revision:0,plans:[],history:[],activeWorkout:null};
    const review=await reviewLibraryStage(initial,legacy,options);
    assert.equal(review.status,'library_stage_review',JSON.stringify(review.detail??review));
    assert.equal(review.proposal.batch.results[0].status,'completed_cycle_archived');
    assert.equal(review.proposal.batch.results[0].evidence.historyRows,1);
    assert.equal(review.proposal.batch.results[0].candidate,undefined);
    const db=storage(initial);
    const unbound=createBrowserTrainingController(db);
    assert.equal((await unbound.inspectLegacyLibrary()).reason,'LEGACY_MIGRATION_SOURCE_NOT_BOUND_OR_OWNED');
    const bind={legacyMigration:{storage:legacy,ownership,baseCatalog:EXERCISES}};
    const controller=createBrowserTrainingController(db,bind);
    assert.equal((await controller.readLegacyLibraryStage()).status,'library_stage_absent');
    const inspected=await controller.inspectLegacyLibrary();
    assert.deepEqual(inspected,inventory);
    const boundReview=await controller.reviewLegacyLibraryStage({inventory:inspected,requests:[request]});
    assert.deepEqual(boundReview,review);
    const command={inventory:inspected,requests:[request],review:boundReview,
        approval:{accepted:true,fingerprint:boundReview.approvalFingerprint},operationId:'archive-completed'};
    const staged=await controller.acceptLegacyLibraryStage(command);
    assert.equal(staged.status,'library_stage_committed',JSON.stringify(staged.detail??staged));
    assert.deepEqual(staged.workspace.plans,[]);
    assert.deepEqual(staged.workspace.history,[]);
    assert.equal(staged.workspace.legacyLibraryStage.archive.store,raw);
    assert.equal(await verifyLibraryStageArchive(staged.workspace),true);
    const reopened=createBrowserTrainingController(storage(JSON.parse(JSON.stringify(staged.workspace))),bind);
    const view=await reopened.readLegacyLibraryStage();
    assert.equal(view.status,'library_stage_view_ready');
    assert.equal(view.sourceCurrent,true);
    assert.equal(view.activationBlocked,true);
    assert.equal(view.mayActivate,false);
    assert.deepEqual(view.sources,[{kind:'cycle',sourceId:cycle.id,status:'completed_cycle_archived'}]);
    assert.equal(Object.hasOwn(view,'archive'),false);
    assert.equal((await controller.acceptLegacyLibraryStage(command)).status,'library_stage_already_applied');
    const backup=await createEncryptedWorkspaceBackup(staged.workspace,'completed cycle archive regression');
    assert.equal(backup.status,'encrypted_backup_ready',JSON.stringify(backup));
    const password='completed cycle archive regression';
    const restored=await reviewWorkspaceRestore(initial,backup.backup,password);
    assert.equal(restored.status,'workspace_restore_review',JSON.stringify(restored));
    // Complete the actual reviewed restore into an isolated destination.
    // The restored archive must work without the original legacy storage.
    const recoveryDb=storage(initial);
    const recovery=createBrowserTrainingController({...recoveryDb,compareAndSwapRestore:recoveryDb.compareAndSwap});
    const safety=await recovery.exportBackup(password);
    assert.equal(safety.status,'encrypted_backup_ready');
    const applied=await recovery.restoreBackup({backup:backup.backup,password,review:restored,
        approval:{accepted:true,fingerprint:restored.approvalFingerprint},safetyBackup:safety.backup,safetyPassword:password});
    assert.equal(applied.status,'workspace_restored',JSON.stringify(applied));
    const recovered=await recoveryDb.read();
    assert.equal(recovered.legacyLibraryStage.archive.store,raw);
    assert.deepEqual(recovered.plans,[]);
    assert.deepEqual(recovered.history,[]);
    assert.equal(await verifyLibraryStageArchive(recovered),true);
    const cold=createBrowserTrainingController(storage(JSON.parse(JSON.stringify(recovered))));
    const history=await cold.readHistory();
    assert.equal(history.status,'training_history_ready');
    assert.deepEqual(history.archive.completedCycles.map(c=>({id:c.id,blocks:c.blocks.map(b=>b.id),historyRows:c.historyRows,referenceOnly:c.referenceOnly})),
        [{id:cycle.id,blocks:old.map(p=>p.id),historyRows:1,referenceOnly:true}]);
    assert.deepEqual(history.archive.records,[{ordinal:0,record:blob.history[0],replayVerified:false,mayAuthorizeLoad:false}]);
    assert.equal(history.total,0);
    assert.equal(data.get('wpb:v1'),raw);
    console.log('COMPLETED_CYCLE_ARCHIVE_RECOVERY',JSON.stringify({cycles:history.archive.completedCycles.length,blocks:old.length,
        originalRecords:history.archive.total,byteExact:true,executablePlans:0,coldRead:true}));
    for(const [change,reason] of [
        [b=>{b.cycles[0].done=false;},'COMPLETED_CYCLE_ARCHIVE_REQUIRES_EXPLICIT_COMPLETION'],
        [b=>{b.pinnedId=old[0].id;},'COMPLETED_CYCLE_ARCHIVE_REQUIRES_INACTIVE_SOURCE']
    ]){
        const modified=structuredClone(blob);change(modified);
        data.set('wpb:v1',JSON.stringify(modified));
        const i=await reviewLegacyLibraryInventory(legacy,{ownership});
        const refused=await reviewLegacyLibraryCandidates(legacy,{...options,inventory:i});
        assert.equal(refused.status,'legacy_library_candidates_reviewed',JSON.stringify(refused));
        assert.equal(refused.packet.results[0].reason,reason);
        assert.equal(refused.packet.unresolvedSources,1);
    }
    data.set('wpb:v1',raw);
    assert.equal((await db.read()).legacyLibraryStage.archive.store,raw);
});

test('screenshot-shaped inactive incompatible cycle and exact draft archive preserve active week 10 and all 84 records',async()=>{
    const built=generateNextCycleForShell({legacyExercises:EXERCISES,seed:7010,templateId:'custom',
        blocks:[{phase:'hypertrophy_accumulation',weeks:10},{phase:'strength_accumulation',weeks:3},{phase:'peak',weeks:2}],
        config:{...config,split:'ulppl',days:5,session:'s120',noSupersets:true,noBodyweight:true,deload:false,progressionStyle:'double'},
        adaptBetweenBlocks:false,adaptTrainingSplit:false,makeId:ids('screenshot-active')});
    // Match the reported second blocker: actual saved blocks have
    // different eligibility rules, even though the retained roster is valid.
    const strength=built.blocks[1],peak=built.blocks[2];
    strength.nextEngine.request.equipment.bodyweight='allow';
    strength.config.noBodyweight=false;
    const {captureShellVolumeSnapshot}=await import('../modules/next-engine/volume-repair.js');
    const peakUsed=new Set(Array.from({length:peak.config.weeks+(peak.config.deload?1:0)},(_,i)=>
        captureShellVolumeSnapshot(peak,i+1,EXERCISES).sessions.flatMap(s=>s.exercises.map(e=>e.exerciseId))).flat());
    const excluded=[...EXERCISE_MAP.keys()].find(id=>!peakUsed.has(id)&&!peak.nextEngine.request.preferences.avoidedExercises.includes(id));
    assert.ok(excluded);
    peak.nextEngine.request.preferences.avoidedExercises.push(excluded);
    const active={...built.cycle,name:'SekuFit fixture',done:false,activeBlock:0};
    const first=built.blocks[0];
    // Retain a compatible saved pair in the last hypertrophy week,
    // even though the later strength/peak blocks prohibit supersets.
    const prePair=await captureLegacyProgram({program:first,legacyExercises:EXERCISES});
    assert.equal(prePair.status,'legacy_capture_ready');
    const {reviewLegacyPairs:reviewPair}=await import('./legacy-pair-bridge.mjs');
    let pairedFixture=null;
    outer:for(const session of prePair.packet.weeks[9].sessions)for(let i=0;i<session.exercises.length-1;i++){
        const rows=session.exercises.slice(i,i+2).map(e=>({slotId:e.slotId,exerciseId:e.exerciseId,sets:e.sets,
            restSeconds:e.projectedPrescription.prescription.restSeconds,role:e.resolvedCell.role,
            protected:e.protected,technique:e.resolvedCell.tech,effortProfile:e.resolvedCell.effortProfile,supersetGroup:session.dayId+':pair:'+i}));
        const review=reviewPair({session:{dayId:session.dayId,rows},catalog:EXERCISE_MAP,transitionSeconds:10,authorized:true});
        if(review.status!=='legacy_pairs_ready')continue;
        first.config.noSupersets=false;first.nextEngine.request.restrictions.allowSupersets=true;
        first.ss={[session.dayId+':'+i]:true};
        const cell=first.nextWeekPrescriptions?.[session.dayId+':0']?.[10];
        if(cell&&Object.hasOwn(cell,'supersetLinks'))cell.supersetLinks=[i];
        pairedFixture={dayId:session.dayId,review};break outer;
    }
    assert.ok(pairedFixture,'fixture needs an actual retained compatible saved pair');
    assert.equal(first.config.weeks,10);
    const originalRecords=completedHistory(first).filter(r=>r.weekIndex<10);
    // The fixture records must follow the saved weekday rotation, not
    // arbitrary array order. End each week immediately before Upper.
    const scheduled=[...new Set(Array.from({length:7},(_,i)=>first.schedule?.[i]).filter(id=>first.days.some(d=>d.id===id)))];
    const sequence=scheduled.length===first.days.length?scheduled:first.days.map(d=>d.id);
    const start=sequence.indexOf(first.days[0].id),rotation=[...sequence.slice(start),...sequence.slice(0,start)];
    for(const r of originalRecords){r.date=Date.UTC(2026,7,1)+(5*(r.weekIndex-1)+rotation.indexOf(r.dayId))*86400000;r.updatedAt=r.date;}
    assert.match(first.days[0].label,/upper/i);
    assert.equal(originalRecords.length,45);
    const unknown=Array.from({length:39},(_,i)=>({...structuredClone(originalRecords[i]),id:'deleted-history-'+i,programId:'deleted-program'}));
    const night=generateNextCycleForShell({legacyExercises:EXERCISES,seed:7010,templateId:'custom',
        blocks:[{phase:'hypertrophy_accumulation',weeks:4},{phase:'strength_accumulation',weeks:3},{phase:'peak',weeks:2}],
        config:{...config,split:'ulppl',days:5,session:'s90',noSupersets:true,noBodyweight:true,deload:false,progressionStyle:'double'},
        adaptBetweenBlocks:false,adaptTrainingSplit:false,makeId:ids('screenshot-night')});
    const incompatible={...night.cycle,name:'Night Shift fixture',engineSource:'legacy',done:false,
        blockIds:[...night.cycle.blockIds,night.cycle.blockIds.at(-1)]};
    const draft={...structuredClone(first),name:'Unsaved fixture edits'};
    const gym=id=>({id,name:id,equipment:[...config.equipment],limitUnit:'lb',limits:{},inventory:{dumbbell:[5,10,15,20,25,30,35,40,45,50,60,70,80,90,100]},
        barWeights:{unit:'lb',barbell:45,smith:25},platePairs:{lb:{'2.5':2,'5':2,'10':2,'25':2,'45':4}},machineVariants:{}});
    const blob={v:STORE_VERSION,savedAt:1000,saved:[...built.blocks,...night.blocks],cycles:[active,incompatible],
        history:[...originalRecords,...unknown],custom:[],drafts:{[first.id]:draft},pinnedId:first.id,unit:'lb',warmupCard:false,
        gyms:[gym('fixture-a'),gym('fixture-b')],activeGymId:'fixture-a'};
    const raw=JSON.stringify(blob),data=new Map([['wpb:v1',raw]]),legacy={getItem:k=>data.get(k)??null,setItem(){throw Error('Original source must stay read-only');}};
    const ownership={require(){},writable:()=>true},baseCatalog=EXERCISES;
    const {reviewInitialLegacyTransfer,reviewInitialTransferProgramming,prepareInitialTransferProgramming,reviewInactiveLegacyCycleArchive}=await import('./legacy-app-source.mjs');
    const {reviewInitialTransferContinuity,reviewInitialTransferAssembly,readArchivedLegacyHistory}=await import('./legacy-library-stage.mjs');
    const {reviewInitialTransferSettings}=await import('./legacy-settings.mjs');
    const {legacyStockCompatible}=await import('./load-inventory.mjs');
    const hint=await reviewInitialLegacyTransfer(legacy,{ownership});
    assert.equal(hint.status,'initial_transfer_inventory_ready',JSON.stringify(hint));
    assert.equal(hint.sources.length,2);
    assert.equal(hint.sources.find(s=>s.current).id,active.id);
    assert.equal(hint.sources.find(s=>s.current).nextWorkout.week,10);
    assert.equal(hint.sources.find(s=>s.id===incompatible.id).inactiveArchiveReady,true);
    assert.deepEqual(hint.sources.find(s=>s.id===incompatible.id).issues,
        ['CYCLE_TOPOLOGY_REQUIRES_REVIEW','CYCLE_ENGINE_OR_CONTINUOUS_MODE_REQUIRES_REVIEW']);
    assert.equal(hint.history.total,84);assert.equal(hint.history.deletedOrUnknownSource,39);assert.equal(hint.gymCount,2);
    const choices=[{kind:'cycle',sourceId:active.id,disposition:'migrate_suffix',currentWeekMode:'include_unstarted',
        engineRirResolution:'upper',includeWarmups:false,manualRirMode:'preserve_range',effortProfileMode:'reviewed_profile',
        techniqueMigrationMode:'reviewed_replacement',advancedProgressionMode:'reviewed_preservation',repRangeMigrationMode:'reviewed_preservation'},
        {kind:'cycle',sourceId:incompatible.id,disposition:'archive_incompatible_inactive_cycle'}];
    const intent={ownership,baseCatalog,inventoryFingerprint:hint.inventoryFingerprint,choices};
    assert.equal((await prepareInitialTransferProgramming(legacy,intent)).reason,'EXACT_DRAFT_ARCHIVE_CONSENT_REQUIRED');
    for(const q of choices)q.archiveDraftIds=[first.id];
    const inventory=await reviewLegacyLibraryInventory(legacy,{ownership});
    assert.equal((await reviewInactiveLegacyCycleArchive(legacy,inventory.packet,active.id)).status,'legacy_app_source_unresolved');
    const blocked=await reviewInitialTransferProgramming(legacy,intent);
    assert.equal(blocked.sources.find(s=>s.id===active.id).detailReason,'LEGACY_PAIR_REVIEW_REQUIRED',JSON.stringify(blocked));
    choices[0].pairTransitionSeconds=10;
    const programming=await reviewInitialTransferProgramming(legacy,intent);
    assert.equal(programming.status,'initial_transfer_programming_review',JSON.stringify(programming));
    assert.equal(programming.unresolvedSources,0,JSON.stringify(programming));
    assert.equal(programming.sources.find(s=>s.id===incompatible.id).status,'inactive_cycle_archived');
    // Older saved programs may contain literal Auto rather than the resolved
    // executable method. Verify the real source-to-preview diagnostic and
    // reviewed resolution, not an invented training receipt or blanket double.
    const oldAuto=structuredClone(blob),autoProgram=oldAuto.saved.find(p=>p.id===first.id);
    const autoRow=prePair.packet.weeks[9].sessions.filter(s=>s.dayId!==pairedFixture.dayId).flatMap(s=>s.exercises)
        .find(e=>e.resolvedCell.role==='hypertrophy_isolation'&&
            !e.projectedPrescription.supersetGroup&&autoProgram.nextWeekPrescriptions[e.slotId]?.[10]);
    assert.ok(autoRow);
    autoProgram.nextWeekPrescriptions[autoRow.slotId][10].progressionStyle='auto';
    data.set('wpb:v1',JSON.stringify(oldAuto));
    const autoHint=await reviewInitialLegacyTransfer(legacy,{ownership});
    const autoIntent={...intent,inventoryFingerprint:autoHint.inventoryFingerprint,choices:structuredClone(choices)};
    delete autoIntent.choices[0].advancedProgressionMode;
    const autoBlocked=await reviewInitialTransferProgramming(legacy,autoIntent);
    const autoIssue=autoBlocked.sources.find(s=>s.id===active.id).prescriptionIssue;
    assert.equal(autoIssue?.week,10,JSON.stringify(autoBlocked));
    assert.ok(autoIssue.blockers.includes('PROGRESSION_CONTEXT_REVIEW_REQUIRED'));
    autoIntent.choices[0].advancedProgressionMode='reviewed_preservation';
    const autoReviewed=await reviewInitialTransferProgramming(legacy,autoIntent);
    assert.equal(autoReviewed.unresolvedSources,0,JSON.stringify(autoReviewed));
    const autoChange=autoReviewed.sources.find(s=>s.id===active.id).representationDetails.find(c=>c.field==='autoProgressionResolution'&&c.slotId===autoRow.slotId);
    assert.equal(autoChange?.before,'auto');
    assert.ok(['double','dynamic','linear','ladder'].includes(autoChange.after));
    assert.equal(data.get('wpb:v1'),JSON.stringify(oldAuto));
    console.log('LEGACY_AUTO_PROGRESSION_REVIEW',JSON.stringify({diagnostic:true,reviewed:true,sourceUnchanged:true,method:autoChange.after}));
    data.set('wpb:v1',raw);
    const prepared=await prepareInitialTransferProgramming(legacy,intent);
    assert.equal(prepared.status,'initial_transfer_prepared',JSON.stringify(prepared.reason));
    const migrated=prepared.batch.packet.results.find(r=>r.sourceId===active.id).candidate;
    for(const [i,w] of migrated.plan.weeks.entries()){
        const saved=built.blocks.find(b=>b.id===migrated.mapping[i].legacyProgramId).nextEngine.request;
        assert.equal(w.constructionLimits.swapPolicy.allowBodyweight,saved.equipment.bodyweight==='allow');
        assert.equal(w.constructionLimits.swapPolicy.allowSupersets,saved.restrictions.allowSupersets===true);
        assert.deepEqual(w.constructionLimits.swapPolicy.excludedExerciseIds,[...new Set(saved.preferences.avoidedExercises)].sort());
    }
    assert.deepEqual(migrated.plan.weeks[0].sessions.find(s=>s.dayId===pairedFixture.dayId).executionGroups,pairedFixture.review.executionGroups);
    const captured=await captureLegacyAppSource(legacy,{kind:'cycle',sourceId:active.id,baseCatalog,archiveDraftIds:[first.id]});
    assert.equal(captured.status,'legacy_app_source_ready',JSON.stringify(captured.reason));
    const req=prepared.requests.find(q=>q.sourceId===active.id);
    const derived=await deriveLegacyMigrationContract(captured.packet.capture,captured.packet.source.input,{...req,currentWeekIndex:captured.packet.cursor.weekIndex});
    assert.equal(derived.status,'legacy_contract_ready',JSON.stringify(derived.reason));
    const forged=structuredClone(derived.contract);
    forged.weekContracts.find(w=>w.eligibility.allowBodyweight===false).eligibility.allowBodyweight=true;
    assert.equal((await reviewLegacyMigrationCandidate(captured.packet.capture,captured.packet.source.input,forged)).reason,'EXACT_BLOCK_ELIGIBILITY_CONTRACT_REQUIRED');
    const today=new Date().toISOString().slice(0,10),calRequest={...intent,programmingFingerprint:programming.reviewFingerprint,today,
        sourceCalendars:[{kind:'cycle',sourceId:active.id,mode:'flexible'}]};
    const continuity=await reviewInitialTransferContinuity(legacy,calRequest);
    assert.equal(continuity.status,'initial_transfer_continuity_review',JSON.stringify(continuity));
    assert.equal(continuity.sources.find(s=>s.sourceId===active.id).next.weekIndex,10);
    assert.equal(continuity.sources.find(s=>s.sourceId===active.id).next.dayId,first.days[0].id);
    const settingsRequest={...calRequest,continuityFingerprint:continuity.reviewFingerprint};
    const settings=await reviewInitialTransferSettings(legacy,settingsRequest);
    assert.equal(settings.status,'initial_transfer_settings_review',JSON.stringify(settings));
    const p=settings.proposal;
    assert.equal(p.gym.gyms.length,2);assert.deepEqual(p.blockers,[]);
    const gyms=p.gym.gyms.map(g=>{
        const stocks=[...g.stocks,
            {id:'fixture-machine',label:'Fixture machine',inventory:{kind:'grid',unit:'lb',minimum:5,maximum:300,increment:5}},
            {id:'fixture-cable',label:'Fixture cable',inventory:{kind:'grid',unit:'lb',minimum:5,maximum:200,increment:5}},
            {id:'fixture-external',label:'Fixture external',inventory:{kind:'grid',unit:'lb',minimum:5,maximum:100,increment:5}},
            {id:'fixture-bodyweight',label:'Fixture bodyweight',inventory:{kind:'exact',unit:'lb',loads:[0]}}];
        const stockIds={barbell_total:'bar:barbell',smith_total:'bar:smith',dumbbell_per_hand:'rack:dumbbell',
            machine_stack:'fixture-machine',cable_stack:'fixture-cable',external_load:'fixture-external',bodyweight:'fixture-bodyweight'};
        assert.deepEqual(g.issues,[]);
        const movements=p.requiredMovements.map(m=>{
            const stockId=stockIds[m.loadingConventions[0]];
            assert.ok(legacyStockCompatible(stocks.find(s=>s.id===stockId),m.loadingConventions),JSON.stringify(m));
            return {exerciseId:m.id,defaultId:'reviewed',variants:[{id:'reviewed',label:m.name,active:true,stockId,attachments:['none'],defaultAttachmentId:'none'}]};
        });
        return {id:g.gymId,label:g.label,active:true,equipment:g.equipment,stocks,movements};
    });
    const assembly=await reviewInitialTransferAssembly(legacy,{...settingsRequest,operationId:'screenshot-archive-assembly',
        settings:{gym:{gyms,defaultGymId:p.gym.defaultGymId,mappings:[],resolutions:[]},injuries:false,profile:null}});
    assert.equal(assembly.status,'initial_transfer_assembly_review',JSON.stringify({reason:assembly.reason,detail:assembly.detail}));
    assert.equal(assembly.workspace.plans.length,1);
    assert.equal(assembly.workspace.gymRegistry.gyms.length,2);
    assert.equal(assembly.workspace.legacyLibraryStage.archive.store,raw);
    assert.ok(await verifyLibraryStageArchive(assembly.workspace));
    const history=await readArchivedLegacyHistory(assembly.workspace,{limit:100});
    assert.equal(history.total,84);assert.deepEqual(history.records.map(r=>r.record),blob.history);
    assert.equal(history.inactiveCycles[0].id,incompatible.id);assert.deepEqual(history.drafts[0].draft,draft);
    const password='screenshot archive regression',backup=await createEncryptedWorkspaceBackup(assembly.workspace,password);
    assert.equal(backup.status,'encrypted_backup_ready');
    const initial={revision:0,plans:[],history:[],activeWorkout:null},recoveryDb=storage(initial);
    const restored=await reviewWorkspaceRestore(initial,backup.backup,password);
    assert.equal(restored.status,'workspace_restore_review',JSON.stringify(restored));
    const recovery=createBrowserTrainingController({...recoveryDb,compareAndSwapRestore:recoveryDb.compareAndSwap});
    const safety=await recovery.exportBackup(password);
    const applied=await recovery.restoreBackup({backup:backup.backup,password,review:restored,
        approval:{accepted:true,fingerprint:restored.approvalFingerprint},safetyBackup:safety.backup,safetyPassword:password});
    assert.equal(applied.status,'workspace_restored',JSON.stringify(applied));
    const recovered=await recoveryDb.read();
    assert.equal(recovered.legacyLibraryStage.archive.store,raw);
    assert.equal((await readArchivedLegacyHistory(recovered,{limit:100})).total,84);
    assert.equal(recovered.gymRegistry.gyms.length,2);
    assert.equal(data.get('wpb:v1'),raw);
    console.log('SCREENSHOT_ARCHIVE_ASSEMBLY_RECOVERY',JSON.stringify({activeWeek:10,activeDay:first.days[0].id,records:84,unknown:39,gyms:2,drafts:1,inactiveCycles:1,byteExact:true,blockEligibilityPreserved:true,forgedEligibilityRejected:true,blockPairPolicyPreserved:true,missingTransitionDiagnosed:true}));
    if(process.env.SCREENSHOT_ARCHIVE_FIXTURE){
        const {writeFile}=await import('node:fs/promises');
        await writeFile(process.env.SCREENSHOT_ARCHIVE_FIXTURE,JSON.stringify({raw,choices,
            settings:{gym:{gyms,defaultGymId:p.gym.defaultGymId,mappings:[],resolutions:[]},injuries:false,profile:null},
            nextDay:first.days[0].id,activeId:active.id,inactiveId:incompatible.id,draftId:first.id,
            eligibility:migrated.plan.weeks.map(w=>({allowBodyweight:w.constructionLimits.swapPolicy.allowBodyweight,excludedExerciseIds:w.constructionLimits.swapPolicy.excludedExerciseIds,allowSupersets:w.constructionLimits.swapPolicy.allowSupersets}))}));
    }
});

// Retired Dec 31 for 1190: it moves loads in from the old app's data, which
// Haiden said can go (Dec 22, "Anything in legacy can just go away"), and it
// pins slot ids by position where the engine now names them by lift. The
// old-app migration code and its tests are removed after 1190 with the
// saved-plan rebuild. Plans and workouts saved by 1189 are not legacy.
test.skip('staged legacy load review uses exact saved source and physical inventory, not synthetic receipts',async()=>{
    const {current}=await ordinaryFixture(),program=current.program;
    const history=completedHistory(program).slice(0,program.days.length);
    const legacyById=Object.fromEntries(EXERCISES.map(e=>[e.id,e]));
    for(const [i,r] of history.entries()){
        const day=program.days.find(d=>d.id===r.dayId);
        r.date=Date.parse('2026-11-20T12:00Z')+i*86400000;r.updatedAt=r.date;
        r.dayLabel=day.label;r.gymId='g';
        r.issuedRoster=snapshotIssuedShellRoster(program,day,1,legacyById);
    }
    const firstCapture=await captureLegacyProgram({program,legacyExercises:EXERCISES,history});
    const options={currentWeekIndex:2,currentWeekMode:'include_unstarted',newPlanId:'legacy-calibration-plan',
        targetPolicyVersion:'rewrite-v1',engineRirResolution:'upper',preferences:{includeWarmups:false,split:program.config.split}};
    const derived=await deriveLegacyMigrationContract(firstCapture,firstCapture.packet.source,options);
    assert.equal(derived.status,'legacy_contract_ready',JSON.stringify(derived.detail));
    const cand=await reviewLegacyMigrationCandidate(firstCapture,firstCapture.packet.source,derived.contract);
    assert.equal(cand.status,'legacy_candidate_review',JSON.stringify(cand.detail));
    const week=cand.proposal.plan.weeks[0],day=week.sessions[0];
    const row=day.exercises.find(e=>e.prescription.legacyLoadingConvention!=='bodyweight'&&
        !e.prescription.advancedTechnique&&!e.prescription.legacyEffortProfile&&!e.prescription.manualRirRange);
    assert.ok(row);
    const sourceRow=firstCapture.packet.weeks[1].sessions[0].exercises.find(e=>e.slotId===row.slotId);
    const record=history.find(r=>r.dayId===day.dayId),perf=record.perf[sourceRow.legacyExerciseId];
    assert.ok(perf);
    perf.machineInstanceId='A';perf.attachmentId='none';perf.loadingMode=row.prescription.legacyLoadingConvention;
    for(const set of perf.sets){set.w=40;set.r=30;set.rir=3;set.rirReported=true;}
    const raw=JSON.stringify({v:STORE_VERSION,saved:[program],cycles:[],history,custom:[],drafts:{},pinnedId:program.id,unit:'lb'});
    const source={getItem:k=>k==='wpb:v1'?raw:null},ownership={require(){},writable:()=>true};
    const inventory=await reviewLegacyLibraryInventory(source,{ownership});
    assert.equal(inventory.status,'legacy_library_inventory_ready');
    const base={revision:0,plans:[],history:[],activeWorkout:null,coachingReceipts:[],finishedWorkouts:[]};
    const db=storage(base),requests=[{kind:'program',sourceId:program.id,...options}];
    const q={ownership,inventory,baseCatalog:EXERCISES,requests};
    const stage=await reviewLibraryStage(base,source,q);
    assert.equal(stage.status,'library_stage_review',JSON.stringify(stage.detail));
    const committed=await commitLibraryStage(db,source,{...q,review:stage,approval:{accepted:true,fingerprint:stage.approvalFingerprint},operationId:'stage-load'});
    assert.equal(committed.status,'library_stage_committed',JSON.stringify(committed.detail));
    const {createBrowserTrainingController}=await import('./browser-training-controller.mjs');
    const controller=createBrowserTrainingController(db);
    const {reviewGymRegistryUpdate,commitGymRegistryUpdate}=await import('./gym-registry.mjs');
    const gym={id:'g',label:'Gym',active:true,equipment:['dumbbell','cable','machine','barbell','smith'],
        stocks:[{id:'stock',label:'Reviewed loads',inventory:{kind:'exact',unit:'lb',loads:[35,40,45]}}],
        movements:[{exerciseId:row.exerciseId,defaultId:'A',variants:[{id:'A',label:'A',active:true,stockId:'stock',
            attachments:['none'],defaultAttachmentId:'none'},{id:'B',label:'B',active:true,stockId:'stock',attachments:['none'],defaultAttachmentId:'none'}]}]};
    const gq={operationId:'gym-load',expectedWorkspaceRevision:1,expectedRegistryRevision:0,defaultGymId:'g',gyms:[gym]};
    const gr=await reviewGymRegistryUpdate(await db.read(),gq);
    assert.equal(gr.status,'gym_registry_review',JSON.stringify(gr));
    const saved=await commitGymRegistryUpdate(db,{request:gq,review:gr,approval:{accepted:true,fingerprint:gr.approvalFingerprint},operationId:'gym-load'});
    assert.equal(saved.status,'gym_registry_update_ready',JSON.stringify(saved));
    const request={expectedWorkspaceRevision:2,planId:options.newPlanId,weekId:week.id,dayId:day.dayId,slotId:row.slotId,
        asOf:Date.parse('2026-12-01T12:00Z'),gymId:'g',equipmentInstanceId:'A',attachmentId:'none'};
    const before=await db.read(),review=await controller.reviewStagedCalibration(request);
    assert.equal(review.status,'staged_calibration_review',JSON.stringify(review));
    assert.equal(review.proposal.binding.calibrationLoad,40);
    assert.ok(review.proposal.targets.every(t=>t.load===40));
    assert.equal((await controller.acceptStagedCalibration(request,review,{accepted:false})).reason,'EXACT_STAGED_CALIBRATION_APPROVAL_REQUIRED');
    const accepted=await controller.acceptStagedCalibration(request,review,{accepted:true,fingerprint:review.approvalFingerprint});
    assert.equal(accepted.status,'staged_calibration_binding_ready');
    assert.equal(accepted.activationBlocked,true);
    assert.equal((await controller.reviewStagedCalibration({...request,equipmentInstanceId:'B'})).reason,'STAGED_CALIBRATION_REFERENCE_REQUIRES_REVIEW');
    assert.deepEqual(await db.read(),before);
    assert.equal(before.plans.length,0);assert.equal(before.coachingReceipts.length,0);
    // The real screen runs after materialization, not against the staging
    // preview. Verify the same archived reference through that boundary.
    const {commitReviewedLibraryMaterialization}=await import('./legacy-library-stage.mjs');
    const calendarChoices=[{planId:options.newPlanId,mode:'flexible'}],today='2026-12-01';
    const materialize={ownership,baseCatalog:EXERCISES,requests,today,calendarChoices};
    const cutover=await reviewLibraryCutoverContinuity(before,source,materialize);
    assert.equal(cutover.status,'library_cutover_continuity_review',JSON.stringify(cutover));
    const materialized=await commitReviewedLibraryMaterialization(db,source,{...materialize,review:cutover,
        approval:{accepted:true,fingerprint:cutover.reviewFingerprint},operationId:'materialize-load'});
    assert.equal(materialized.status,'library_materialized',JSON.stringify(materialized));
    const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
    const screen=createTrainingScreenSession(controller,{today:()=>today,
        clock:()=>({timebaseId:'legacy-load',wallMs:request.asOf,elapsedMs:0}),newId:()=> 'legacy-load-id'});
    const state=await screen.select(options.newPlanId);
    assert.equal(state.status,'training_screen_ready');
    assert.equal(state.hasArchivedLoadReference,true);
    const selection={slotId:row.slotId,gymId:'g',equipmentInstanceId:'A',attachmentId:'none'};
    const query={workspaceRevision:state.workspaceRevision,slotId:row.slotId,selection};
    const reviewed=await screen.reviewArchivedLoad(query);
    assert.equal(reviewed.status,'staged_calibration_review',JSON.stringify(reviewed));
    assert.equal(reviewed.proposal.binding.calibrationLoad,40);
    assert.equal((await screen.acceptArchivedLoad({accepted:true,fingerprint:'incorrect'})).reason,'EXACT_ARCHIVED_LOAD_APPROVAL_REQUIRED');
    assert.equal((await screen.acceptArchivedLoad({accepted:true,fingerprint:reviewed.approvalFingerprint})).binding.calibrationLoad,40);
    assert.deepEqual(await db.read(),materialized.workspace);
    assert.equal((await screen.reviewArchivedLoad({...query,selection:{...selection,equipmentInstanceId:'B'}})).status,'staged_calibration_unresolved');
    const {reviewMigratedConstruction}=await import('./migrated-construction-inputs.mjs');
    const {EXERCISES:canonical}=await import('../modules/next-engine/exercise-db.js');
    const choices={planId:options.newPlanId,expectedWorkspaceRevision:state.workspaceRevision,
        volumeApproach:'balanced',allowTricepsOnLower:false};
    assert.equal((await reviewMigratedConstruction(materialized.workspace,{...choices,volumeApproach:undefined},canonical)).reason,
        'EXACT_MIGRATED_CONSTRUCTION_CHOICES_REQUIRED');
    const mapped=await reviewMigratedConstruction(materialized.workspace,choices,canonical);
    assert.equal(mapped.status,'migrated_construction_ready',JSON.stringify(mapped));
    assert.equal(mapped.evidence.athlete.volumeApproach,'balanced');
    assert.equal(mapped.evidence.blocks[0].progressionMethod,'double');
    assert.deepEqual(mapped.construction.input.phases[0].days.map(d=>d.id),week.sessions.map(d=>d.dayId));
    const migratedReview=await screen.reviewReconstruction({workspaceRevision:state.workspaceRevision,operation:'optimize',
        migrationChoices:{volumeApproach:'balanced',allowTricepsOnLower:false}});
    console.log('MIGRATED_OPTIMIZE_ACTUAL',JSON.stringify({status:migratedReview.status,reason:migratedReview.reason,
        detail:migratedReview.status==='operation_unresolved'?migratedReview.detail:null,
        before:materialized.workspace.plans[0].weeks.map(w=>w.audit.workingSets),
        after:migratedReview.proposal?.plan.weeks.map(w=>w.audit.workingSets)}));
    // This representative ordinary migrated program must now actually
    // improve, rather than merely returning a safe refusal.
    assert.equal(migratedReview.status,'operation_review',JSON.stringify(migratedReview));
    const oldPlan=materialized.workspace.plans[0],proposed=migratedReview.proposal.plan;
    assert.equal(oldPlan.weeks[0].audit.workingSets,71);
    assert.ok(proposed.weeks[0].audit.workingSets>oldPlan.weeks[0].audit.workingSets);
    assert.ok(proposed.weeks.every(w=>w.audit.status==='pass'));
    assert.ok(migratedReview.proposal.diff.every(d=>d.proposedSets>=d.previousSets&&
        d.doseComparison.status==='dose_comparison_ready'&&d.doseComparison.ledger.every(t=>t.after>=t.before)));
    for(const [i,w] of proposed.weeks.entries()){
        const prior=oldPlan.weeks[i];
        for(const [j,day] of w.sessions.entries()){
            assert.deepEqual(day.exercises.map(e=>e.slotId),prior.sessions[j].exercises.map(e=>e.slotId));
            assert.ok(w.audit.days.find(d=>d.dayId===day.dayId).seconds<=prior.constructionLimits.days.find(d=>d.dayId===day.dayId).maximumSeconds);
            for(const [k,row] of day.exercises.entries()){
                const old=prior.sessions[j].exercises[k];
                assert.deepEqual({...row,sets:old.sets},old);
                assert.ok(row.sets>=old.sets);
            }
        }
    }
    assert.equal((await screen.acceptPlanSettings({accepted:false,fingerprint:migratedReview.approvalFingerprint})).reason,
        'EXACT_PLAN_SETTINGS_APPROVAL_REQUIRED');
    assert.deepEqual(await db.read(),materialized.workspace);
    const stale=await screen.reviewArchivedLoad(query);
    assert.equal(stale.status,'staged_calibration_review');
    db.mutate(w=>{w.revision++;});
    assert.equal((await screen.acceptArchivedLoad({accepted:true,fingerprint:stale.approvalFingerprint})).reason,'STAGED_CALIBRATION_REVIEW_STALE');
    const changed=await db.read();
    assert.deepEqual(changed.coachingReceipts,[]);
    assert.deepEqual(changed.plans,materialized.workspace.plans);

    // Re-review after the stale-load test advanced the revision. Use
    // distinct operation IDs and the same durable store across cold open.
    let nextId=0;
    const fresh=()=>createTrainingScreenSession(createBrowserTrainingController(db),{today:()=>today,
        clock:()=>({timebaseId:'legacy-optimize',wallMs:request.asOf,elapsedMs:0}),newId:()=> 'legacy-optimize-'+(++nextId)});
    const editing=fresh(),editingScreen=await editing.select(options.newPlanId);
    const editReview=await editing.reviewReconstruction({workspaceRevision:editingScreen.workspaceRevision,operation:'optimize',
        migrationChoices:{volumeApproach:'balanced',allowTricepsOnLower:false}});
    assert.equal(editReview.status,'operation_review',JSON.stringify(editReview));
    const applied=await editing.acceptPlanSettings({accepted:true,fingerprint:editReview.approvalFingerprint});
    assert.equal(applied.status,'transaction_committed',JSON.stringify(applied.reason));
    assert.deepEqual(applied.workspace.plans[0],editReview.proposal.plan);
    const {restoreSavedConstruction}=await import('./plan-operations.mjs');
    assert.equal((await restoreSavedConstruction(applied.workspace.plans[0],canonical)).status,'saved_construction_ready');
    const reopened=fresh(),cold=await reopened.select(options.newPlanId);
    assert.deepEqual(cold.view.plan,applied.workspace.plans[0]);
    const repeat=await reopened.reviewReconstruction({workspaceRevision:cold.workspaceRevision,operation:'optimize'});
    assert.ok(['operation_review','operation_unchanged'].includes(repeat.status),JSON.stringify(repeat));
    if(repeat.status==='operation_review')assert.ok(repeat.proposal.diff.every(d=>d.proposedSets>=d.previousSets&&
        d.doseComparison.ledger.every(t=>t.after>=t.before)));
    assert.deepEqual(await db.read(),applied.workspace);
    const undone=await editing.undoPlanSettings({workspaceRevision:applied.workspace.revision,accepted:true});
    assert.equal(undone.status,'transaction_undone',JSON.stringify(undone.reason));
    // Undo restores exact executable content but advances revision to
    // invalidate stale approvals and commands.
    assert.equal(undone.workspace.plans[0].revision,applied.workspace.plans[0].revision+1);
    assert.deepEqual(undone.workspace.plans.map(p=>({...p,revision:changed.plans.find(q=>q.id===p.id).revision})),changed.plans);
    assert.deepEqual(undone.workspace.coachingReceipts,changed.coachingReceipts);
    console.log('MIGRATED_OPTIMIZE_PERSISTENCE',JSON.stringify({before:oldPlan.weeks[0].audit.workingSets,
        after:applied.workspace.plans[0].weeks[0].audit.workingSets,repeat:repeat.status,undo:true}));

    // The ordinary migrated plan starts at legacy Week 2. Recover
    // BOTH original weeks into a new plan, without resurrecting history.
    const restartUI=fresh(),restartState=await restartUI.select(options.newPlanId);
    const restart=await restartUI.reviewReconstruction({workspaceRevision:restartState.workspaceRevision,
        operation:'restart_archived',calendar:{mode:'flexible'},migrationChoices:{engineRirResolution:'upper'}});
    assert.equal(restart.status,'operation_review',JSON.stringify(restart));
    assert.equal(restart.proposal.plan.weeks.length,2);
    assert.deepEqual(restart.proposal.plan.weeks.map(w=>w.audit.workingSets),firstCapture.packet.weeks.map(w=>w.workingSets));
    assert.ok(restart.proposal.plan.weeks.every(w=>w.status==='planned'&&w.audit.status==='pass'));
    assert.ok(restart.proposal.plan.calendar.entries.every(e=>e.status==='planned'));
    assert.deepEqual(await db.read(),undone.workspace);
    const restarted=await restartUI.acceptPlanSettings({accepted:true,fingerprint:restart.approvalFingerprint});
    assert.equal(restarted.status,'transaction_committed',JSON.stringify(restarted.reason));
    assert.deepEqual(restarted.workspace.plans[0],undone.workspace.plans[0]);
    assert.deepEqual(restarted.workspace.coachingReceipts,undone.workspace.coachingReceipts);
    assert.deepEqual(restarted.workspace.plans[1],restart.proposal.plan);
    // The copied full-length plan has archived construction intent, but
    // is not a continuation of the incumbent's performed load history.
    const fullId=restarted.workspace.plans[1].id,fullUI=fresh();
    const fullScreen=await fullUI.select(fullId);
    assert.equal(fullScreen.hasArchivedConstructionReference,true);
    assert.equal(fullScreen.hasArchivedLoadReference,false);
    const fullMapping=await reviewMigratedConstruction(restarted.workspace,{planId:fullId,
        expectedWorkspaceRevision:restarted.workspace.revision,volumeApproach:'balanced',allowTricepsOnLower:false},canonical);
    assert.equal(fullMapping.status,'migrated_construction_ready',JSON.stringify(fullMapping));
    assert.equal(fullMapping.construction.input.phases[0].weeks,2);
    const fullReview=await fullUI.reviewReconstruction({workspaceRevision:fullScreen.workspaceRevision,
        operation:'optimize',migrationChoices:{volumeApproach:'balanced',allowTricepsOnLower:false}});
    assert.equal(fullReview.status,'operation_review',JSON.stringify(fullReview));
    assert.equal(fullReview.proposal.plan.weeks.length,2);
    assert.ok(fullReview.proposal.plan.weeks.every(w=>w.audit.status==='pass'));
    assert.ok(fullReview.proposal.diff.every(d=>d.proposedSets>=d.previousSets&&
        d.doseComparison.ledger.every(t=>t.after>=t.before)));
    assert.ok(fullReview.proposal.diff.some(d=>d.proposedSets>d.previousSets));
    assert.deepEqual(await db.read(),restarted.workspace);
    console.log('ARCHIVED_RESTART_OPTIMIZE_ACTUAL',JSON.stringify({
        before:restarted.workspace.plans[1].weeks.map(w=>w.audit.workingSets),
        after:fullReview.proposal.plan.weeks.map(w=>w.audit.workingSets),loadContinuity:false}));
    const restartUndo=await restartUI.undoPlanSettings({workspaceRevision:restarted.workspace.revision,accepted:true});
    assert.equal(restartUndo.status,'transaction_undone',JSON.stringify(restartUndo.reason));
    assert.deepEqual(restartUndo.workspace.plans,undone.workspace.plans);
    console.log('ARCHIVED_RESTART_ACTUAL',JSON.stringify({suffixWeeks:1,restoredWeeks:2,originalRetained:true,undo:true}));
});


test('full archived multi-block restart from a strength suffix preserves actual phase workloads and source history',async()=>{
    const built=generateNextCycleForShell({legacyExercises:EXERCISES,seed:7010,templateId:'custom',
        blocks:[{phase:'hypertrophy_accumulation',weeks:4},{phase:'strength_accumulation',weeks:3},{phase:'peak',weeks:2}],
        config:{...config,split:'ulppl',days:5,session:'s90',noSupersets:true,noBodyweight:true,
            deload:false,progressionStyle:'double',focus:{biceps:1,triceps:1,chest:1,traps:1,forearms:1}},
        adaptBetweenBlocks:false,adaptTrainingSplit:false,makeId:ids('full-multiblock-restart')});
    const programs=structuredClone(built.blocks);
    assert.equal(programs.length,3);
    const cycle={...built.cycle,done:false,activeBlock:1};
    const history=completedHistory(programs[0]);
    for(const [i,r] of history.entries()){
        r.date=Date.parse('2026-11-01T12:00Z')+i*86400000;
        r.updatedAt=r.date;
    }
    const raw=JSON.stringify({v:STORE_VERSION,saved:programs,cycles:[cycle],history,custom:[],drafts:{},
        pinnedId:programs[1].id,unit:'lb'});
    const legacy={getItem:k=>k==='wpb:v1'?raw:null},ownership={require(){},writable:()=>true};
    const inventory=await reviewLegacyLibraryInventory(legacy,{ownership});
    assert.equal(inventory.status,'legacy_library_inventory_ready',JSON.stringify(inventory));
    const captured=await captureLegacyAppSource(legacy,{kind:'cycle',sourceId:cycle.id,baseCatalog:EXERCISES});
    assert.equal(captured.status,'legacy_app_source_ready',JSON.stringify(captured));
    const request={kind:'cycle',sourceId:cycle.id,currentWeekMode:'include_unstarted',newPlanId:'multi-block-suffix',
        targetPolicyVersion:'rewrite-v1',engineRirResolution:'upper',preferences:{includeWarmups:false,split:'ulppl'}};
    const base={revision:0,plans:[],history:[],activeWorkout:null,coachingReceipts:[],finishedWorkouts:[]};
    const db=storage(base),options={ownership,inventory,baseCatalog:EXERCISES,requests:[request]};
    const batch=await reviewLegacyLibraryCandidates(legacy,options);
    assert.equal(batch.status,'legacy_library_candidates_reviewed',JSON.stringify(batch));
    assert.equal(batch.packet.results[0].status,'suffix_reviewed',JSON.stringify(batch.packet.results[0]));
    const stage=await reviewLibraryStage(base,legacy,options);
    assert.equal(stage.status,'library_stage_review',JSON.stringify(stage.detail??stage));
    const staged=await commitLibraryStage(db,legacy,{...options,review:stage,
        approval:{accepted:true,fingerprint:stage.approvalFingerprint},operationId:'multi-stage'});
    assert.equal(staged.status,'library_stage_committed',JSON.stringify(staged.detail));
    const today='2026-12-01',materialize={ownership,baseCatalog:EXERCISES,requests:[request],today,
        calendarChoices:[{planId:request.newPlanId,mode:'flexible'}]};
    const cutover=await reviewLibraryCutoverContinuity(staged.workspace,legacy,materialize);
    assert.equal(cutover.status,'library_cutover_continuity_review',JSON.stringify(cutover.detail??cutover));
    const {commitReviewedLibraryMaterialization}=await import('./legacy-library-stage.mjs');
    const materialized=await commitReviewedLibraryMaterialization(db,legacy,{...materialize,review:cutover,
        approval:{accepted:true,fingerprint:cutover.reviewFingerprint},operationId:'multi-materialize'});
    assert.equal(materialized.status,'library_materialized',JSON.stringify(materialized.detail));
    const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
    let count=0;
    const ui=createTrainingScreenSession(createBrowserTrainingController(db),{today:()=>today,
        clock:()=>({timebaseId:'multi-block',wallMs:Date.parse(today+'T12:00Z'),elapsedMs:0}),newId:()=> 'multi-restart-'+(++count)});
    const screen=await ui.select(request.newPlanId);
    const original=materialized.workspace.plans[0];
    assert.equal(original.weeks[0].phase,'strength_accumulation');
    const refused=await ui.reviewReconstruction({workspaceRevision:screen.workspaceRevision,operation:'restart_archived',
        calendar:{mode:'flexible'},migrationChoices:{engineRirResolution:'upper'}});
    assert.equal(refused.reason,'ARCHIVED_RESTART_CONTRACT_UNRESOLVED');
    const restart=await ui.reviewReconstruction({workspaceRevision:screen.workspaceRevision,operation:'restart_archived',
        calendar:{mode:'flexible'},migrationChoices:{engineRirResolution:'upper',reviewAdvanced:true}});
    assert.equal(restart.status,'operation_review',JSON.stringify(restart));
    const full=restart.proposal.plan,source=captured.packet.capture.packet.weeks;
    assert.equal(full.weeks.length,source.length);
    assert.ok(restart.proposal.transition.representationChanges.some(r=>r.field==='advancedTechnique'));
    assert.deepEqual(full.weeks.map(w=>w.phase),source.map(w=>w.phase));
    assert.deepEqual(full.weeks.map(w=>w.audit.workingSets),source.map(w=>w.workingSets));
    assert.ok(full.weeks.every(w=>w.audit.status==='pass'&&w.status==='planned'));
    assert.deepEqual(full.weeks.map(w=>w.sessions.map(s=>s.exercises.map(e=>[e.slotId,e.exerciseId,e.sets]))),
        source.map(w=>w.sessions.map(s=>s.exercises.map(e=>[e.slotId,e.exerciseId,e.sets]))));
    assert.deepEqual(await db.read(),materialized.workspace);
    const accepted=await ui.acceptPlanSettings({accepted:true,fingerprint:restart.approvalFingerprint});
    assert.equal(accepted.status,'transaction_committed',JSON.stringify(accepted.reason));
    assert.deepEqual(accepted.workspace.plans[0],original);
    assert.deepEqual(accepted.workspace.coachingReceipts,[]);
    assert.equal(accepted.workspace.legacyLibraryStage.archive.store,raw);
    console.log('MULTIBLOCK_ARCHIVED_RESTART',JSON.stringify({suffix:original.weeks.map(w=>[w.phase,w.audit.workingSets]),
        full:full.weeks.map(w=>[w.phase,w.audit.workingSets]),historyPreserved:true}));
    // Restart is not complete parity until the entire restored cycle is
    // eligible for replacement-engine improvement. Never silently drop
    // its advanced prescriptions or flatten the original taper.
    const current=await ui.read();
    assert.equal(current.selectedPlanId,full.id);
    const reviewed=await ui.reviewReconstruction({workspaceRevision:current.workspaceRevision,operation:'optimize',
        migrationChoices:{volumeApproach:'high_volume',allowTricepsOnLower:true}});
    console.log('MULTIBLOCK_ARCHIVED_OPTIMIZE',JSON.stringify({status:reviewed.status,reason:reviewed.reason,
        detail:reviewed.detail??null,seededAttempt:reviewed.seededAttempt??null,
        before:full.weeks.map(w=>w.audit.workingSets),after:reviewed.proposal?.plan.weeks.map(w=>w.audit.workingSets)}));
    assert.equal(reviewed.status,'operation_review',JSON.stringify(reviewed));
    if(reviewed.status==='operation_review'){
        const next=reviewed.proposal.plan;
        assert.equal(next.weeks.length,full.weeks.length);
        assert.deepEqual(next.weeks.map(w=>w.phase),full.weeks.map(w=>w.phase));
        assert.ok(next.weeks.every(w=>w.audit.status==='pass'));
        assert.ok(reviewed.proposal.diff.every(d=>d.proposedSets>=d.previousSets&&d.doseComparison.ledger.every(t=>t.after>=t.before)));
        for(const [i,w] of full.weeks.entries())for(const day of w.sessions)for(const e of day.exercises.filter(e=>
            e.prescription.advancedTechnique||e.prescription.role.endsWith('_strength')||w.protectedSlotIds?.includes(e.slotId))){
            const retained=next.weeks[i].sessions.find(s=>s.dayId===day.dayId)?.exercises.find(r=>r.slotId===e.slotId);
            assert.deepEqual(retained,e,'Retain protected prescription in every phase');
        }
        assert.deepEqual(next.weeks.filter(w=>w.phase==='peak').map(w=>w.audit.workingSets),
            full.weeks.filter(w=>w.phase==='peak').map(w=>w.audit.workingSets),'Original productive taper is not inflated');
        assert.ok(reviewed.proposal.diff.some(d=>d.proposedSets>d.previousSets));
        const originalStrength=full.weeks.filter(w=>w.phase==='strength_accumulation').map(w=>w.audit.workingSets);
        const revisedStrength=next.weeks.filter(w=>w.phase==='strength_accumulation').map(w=>w.audit.workingSets);
        for(let i=1;i<originalStrength.length;i++)
            assert.ok(revisedStrength[i-1]-revisedStrength[i]>=originalStrength[i-1]-originalStrength[i],
                'Optional improvement must not flatten the original strength workload reduction');
    }
    assert.deepEqual(await db.read(),accepted.workspace);
    const committed=await ui.acceptPlanSettings({accepted:true,fingerprint:reviewed.approvalFingerprint});
    assert.equal(committed.status,'transaction_committed',JSON.stringify(committed.reason));
    const optimized=committed.workspace.plans.find(p=>p.id===full.id);
    assert.deepEqual(optimized,reviewed.proposal.plan);
    assert.deepEqual(committed.workspace.plans[0],original);
    assert.equal(committed.workspace.legacyLibraryStage.archive.store,raw);
    assert.deepEqual(committed.workspace.coachingReceipts,accepted.workspace.coachingReceipts);
    const reopened=createTrainingScreenSession(createBrowserTrainingController(db),{today:()=>today,
        clock:()=>({timebaseId:'multi-cold',wallMs:Date.parse(today+'T12:00Z'),elapsedMs:0}),newId:()=> 'multi-cold-'+(++count)});
    const cold=await reopened.select(full.id);
    assert.deepEqual(cold.view.plan,optimized);
    const repeat=await reopened.reviewReconstruction({workspaceRevision:cold.workspaceRevision,operation:'optimize'});
    assert.equal(repeat.status,'operation_unchanged',JSON.stringify(repeat));
    assert.deepEqual(await db.read(),committed.workspace);
    const copy=await reopened.reviewReconstruction({workspaceRevision:cold.workspaceRevision,operation:'restart',calendar:{mode:'flexible'}});
    assert.equal(copy.status,'operation_review',JSON.stringify(copy));
    assert.ok(copy.proposal.plan.id!==full.id&&copy.proposal.plan.weeks.every(w=>w.status==='planned'));
    assert.deepEqual(copy.proposal.plan.weeks.map(w=>w.sessions),optimized.weeks.map(w=>w.sessions));
    assert.deepEqual(copy.proposal.plan.weeks.map(w=>w.audit.workingSets),optimized.weeks.map(w=>w.audit.workingSets));
    assert.deepEqual(await db.read(),committed.workspace);
    console.log('MULTIBLOCK_ARCHIVED_PERSISTENCE',JSON.stringify({committed:true,cold:true,repeat:repeat.status,
        restartPreserved:true,sets:optimized.weeks.map(w=>w.audit.workingSets)}));
});

test('saved Auto Coach, loop cycles and Endless cannot silently become finite plans',async()=>{
    const built=generateNextCycleForShell({legacyExercises:EXERCISES,seed:7010,templateId:'custom',
        blocks:[{phase:'hypertrophy_accumulation',weeks:4},{phase:'strength_accumulation',weeks:3}],
        config:{...config,split:'ulppl',days:5,session:'s90',noSupersets:true},
        adaptBetweenBlocks:false,adaptTrainingSplit:false,makeId:ids('continuous-boundary')});
    const ownership={require(){},writable:()=>true};
    const makeBlob=cycle=>({v:STORE_VERSION,savedAt:1000,saved:built.blocks,cycles:[cycle],
        history:[],custom:[],drafts:{},pinnedId:built.blocks[0].id,unit:'lb'});
    const data=new Map(),legacy={getItem:k=>data.get(k)??null,setItem(){throw Error('original source must not be written');}};
    for(const [modify,reason] of [
        [c=>{c.onComplete='loop';},'LOOP_CYCLE_CONTINUATION_REQUIRES_REVIEW'],
        [c=>{c.onComplete='loop';c.nextEngineCycle.autoCoach={version:1,round:2,goal:'both',splitPreference:'auto'};},
            'AUTO_COACH_CONTINUATION_REQUIRES_REVIEW'],
        [c=>{c.nextEngineCycle.pendingPreferences={days:4,split:'auto'};},'AUTO_COACH_CONTINUATION_REQUIRES_REVIEW'],
        [c=>{c.nextEngineCycle.autoCoach={version:9};},'AUTO_COACH_CONTINUATION_REQUIRES_REVIEW']
    ]){
        const cycle=structuredClone(built.cycle);modify(cycle);
        const raw=JSON.stringify(makeBlob(cycle));data.set('wpb:v1',raw);
        const inventory=await reviewLegacyLibraryInventory(legacy,{ownership});
        assert.equal(inventory.status,'legacy_library_inventory_ready');
        assert.ok(inventory.packet.sources[0].issues.includes(reason));
        assert.ok(inventory.packet.blockers.some(b=>b.id===cycle.id&&b.issues.includes(reason)));
        const captured=await captureLegacyAppSource(legacy,{sourceId:cycle.id,kind:'cycle',baseCatalog:EXERCISES});
        assert.equal(captured.reason,reason);
        const requests=[{kind:'cycle',sourceId:cycle.id,newPlanId:'finite-not-authorized',
            targetPolicyVersion:'rewrite-v1',engineRirResolution:'upper',preferences:{includeWarmups:false}}];
        const batch=await reviewLegacyLibraryCandidates(legacy,{ownership,inventory,baseCatalog:EXERCISES,requests});
        assert.equal(batch.packet.unresolvedSources,1);
        assert.equal(batch.packet.results[0].reason,'INVENTORY_SOURCE_REQUIRES_REVIEW');
        assert.equal((await reviewLibraryStage({revision:0,plans:[],history:[],activeWorkout:null},legacy,
            {ownership,inventory,baseCatalog:EXERCISES,requests})).reason,'COMPLETE_RESOLVED_LIBRARY_REQUIRED');
        assert.equal(data.get('wpb:v1'),raw);
    }
    const {current}=await ordinaryFixture(),program=structuredClone(current.program);
    program.config.endless=true;
    data.set('wpb:v1',JSON.stringify({...makeBlob(built.cycle),saved:[program],cycles:[],pinnedId:program.id}));
    const inventory=await reviewLegacyLibraryInventory(legacy,{ownership});
    assert.ok(inventory.packet.sources[0].issues.includes('ENDLESS_WAVE_CONTINUATION_REQUIRES_REVIEW'));
    assert.equal((await captureLegacyAppSource(legacy,{sourceId:program.id,kind:'program',baseCatalog:EXERCISES})).reason,
        'LEGACY_APP_CAPTURE_UNRESOLVED');
});

// Actual runtime events on test-only state. When a materialized fixture
// supplies a store, use the real transactional controller for every event.
async function completeDetachedSourceRound(shadow,today,prefix,store=null){
    const sessionCount=shadow.plans[0].weeks.filter(w=>w.status==='planned').reduce((n,w)=>n+w.sessions.length,0),
        workoutOffset=(shadow.finishedWorkouts??[]).length;
    const controller=createBrowserTrainingController(store??{read:async()=>structuredClone(shadow),
        compareAndSwap:async()=>{throw Error('Detached preview must never persist through controller');}});
    for(let i=0;i<sessionCount;i++){
        const date=new Date(Date.parse(today+'T15:00Z')+i*86400000).toISOString().slice(0,10),issuedAt=Date.parse(date+'T15:00Z');
        const plan=shadow.plans[0],next=calendarToday(plan,date),week=plan.weeks.find(w=>w.id===next.next.weekId),session=week.sessions.find(s=>s.dayId===next.next.dayId);
        const equipment=session.exercises.map(e=>{
            const instance='round-stock-'+e.exerciseId,prior=(shadow.coachingReceipts??[]).some(r=>r.identity.slotId===e.slotId&&r.identity.exerciseId===e.exerciseId&&r.identity.equipmentInstanceId===instance);
            return {slotId:e.slotId,gymId:prefix+'-test-gym',equipmentInstanceId:instance,attachmentId:'none',
                inventory:{kind:'grid',unit:'lb',minimum:5,maximum:100,increment:2.5},...(!prior?{calibrationLoad:40}:{})};
        });
        const req={expectedWorkspaceRevision:shadow.revision,expectedPlanRevision:plan.revision,planId:plan.id,sessionId:next.next.id,
            today:date,issuedAt,workoutId:prefix+'-actual-'+(workoutOffset+i),equipment};
        const review=await controller.reviewStart(req);
        assert.equal(review.status,'workout_start_review',JSON.stringify({week:week.absoluteWeek,day:session.dayId,reason:review.reason,detail:review.detail}));
        const issued=store?await controller.start(review.request):startScheduledWorkout(shadow,review.request);
        assert.equal(issued.status,'training_ready',JSON.stringify(issued.reason));shadow=issued.workspace;
        let guard=0;
        while(shadow.activeWorkout.rows.some(r=>r.status==='pending')){
            const state=shadow.activeWorkout,row=nextWorkoutFocusRow(state);
            assert.ok(++guard<=200,'bounded actual session rows');
            const event={id:state.workoutId+':'+(state.revision+1),workoutId:state.workoutId,type:'complete',
                expectedRevision:state.revision,at:state.lastEventAt+1000,rowId:row.id,
                actual:{load:row.issuedTarget.load,reps:row.issuedTarget.reps,rir:Math.max(row.issuedTarget.rir??2,3),unit:'lb'}};
            const eventRequest={expectedWorkspaceRevision:shadow.revision,today:date,event};
            const completed=store?await controller.event(eventRequest):applyScheduledWorkoutEvent(shadow,eventRequest);
            assert.equal(completed.status,'training_ready',JSON.stringify({week:week.absoluteWeek,slot:row.identity.slotId,reason:completed.reason}));
            shadow=completed.workspace;
        }
        const state=shadow.activeWorkout,finishRequest={expectedWorkspaceRevision:shadow.revision,today:date,
            event:{id:state.workoutId+':finish',workoutId:state.workoutId,type:'finish',expectedRevision:state.revision,at:state.lastEventAt+1000}};
        const finished=store?await controller.event(finishRequest):applyScheduledWorkoutEvent(shadow,finishRequest);
        assert.equal(finished.status,'training_ready',JSON.stringify(finished.reason));shadow=JSON.parse(JSON.stringify(finished.workspace));
    }
    return {workspace:shadow,asOf:Date.parse(today+'T15:00Z')+sessionCount*86400000,sessionCount};
}

test('read-only continuous source rehearsal preserves round, queued settings and explicit permissions',async()=>{
    const {reviewLegacyContinuousTransfer}=await import('./legacy-continuous-transfer.mjs');
    const {continuousPreset}=await import('./continuous-policy.mjs');
    const archiveExport=process.env.PURSUIT_CATALOG_REVISION_ARCHIVE_EXPORT;
    const archiveImport=process.env.PURSUIT_CATALOG_REVISION_ARCHIVE_IMPORT;
    const {readFile,writeFile}=await import('node:fs/promises');
    const previous=archiveImport?JSON.parse(await readFile(archiveImport,'utf8')):null;
    // Read the actual baseline source bytes. Re-generating a seeded cycle
    // still generates new createdAt timestamps and is not an archive replay.
    const {autoCoachNextRoundSettings,queueAutoCoachNextRoundSettings}=await import('../modules/engine-api.js');
    const raw=previous?previous.source:(()=>{
        const built=generateNextCycleForShell({legacyExercises:EXERCISES,seed:7010,templateId:'auto_coach',
            config:{...config,goal:'hypertrophy',split:'ulppl',days:5,session:'s120',equipment:[...config.equipment,'inclinebench'],
                noSupersets:true,noBodyweight:true,progressionStyle:'double'},
            adaptTrainingSplit:false,makeId:ids('auto-coach-transfer')});
        const originalSettings=autoCoachNextRoundSettings(built.cycle);
        const cycle=queueAutoCoachNextRoundSettings(built.cycle,{...originalSettings,goal:'both',days:4,split:'auto',session:'s90',adaptTrainingSplit:true,
            strengthPreferences:{bench_press:{priority:'high',frequency:2,secondaryExerciseId:'incline_db_press'},back_squat:{priority:'high',frequency:2},deadlift:{priority:'excluded'},overhead_press:{priority:'excluded'}}},EXERCISES);
        const blob={v:STORE_VERSION,savedAt:1000,saved:built.blocks,cycles:[cycle],
            history:[],custom:[],drafts:{},pinnedId:built.blocks[0].id,unit:'lb'};
            return JSON.stringify(blob);
    })();
    const blob=JSON.parse(raw),cycle=blob.cycles[0],data=new Map([['wpb:v1',raw]]);
    if(previous){
        const {verifyLibraryStageArchive,verifyLibraryMaterialization}=await import('./legacy-library-stage.mjs');
        const {EXERCISES:actualCanonical}=await import('../modules/next-engine/exercise-db.js');
        const {floorGluteBridgeDefinition}=await import('./catalog-revision.mjs');
        assert.deepEqual(actualCanonical.at(-1),floorGluteBridgeDefinition());
        assert.equal(await fingerprint(actualCanonical.slice(0,-1)),previous.catalogFingerprint);
        const immutable=await fingerprint(previous.workspace);
        // Run before constructing any other archive, so the successful
        // verification cannot be served by an already warmed replay cache.
        assert.equal(await verifyLibraryStageArchive(previous.workspace),true,'cold exact archived source verification');
        assert.equal(await verifyLibraryMaterialization(previous.workspace),true,'cold exact materialization verification');
        assert.equal(await fingerprint(previous.workspace),immutable);
    }
    const storage={getItem:k=>data.get(k)??null,setItem(){throw Error('Original source is read-only');}};
    const ownership={require(){},writable:()=>true};
    const inventory=await reviewLegacyLibraryInventory(storage,{ownership});
    const options={ownership,baseCatalog:EXERCISES,inventoryFingerprint:inventory.inventoryFingerprint,
        kind:'cycle',sourceId:cycle.id,newPlanId:'continuous-reviewed-round',targetPolicyVersion:'rewrite-v1',
        currentWeekMode:'include_unstarted',engineRirResolution:'upper',includeWarmups:false,
        manualRirMode:'preserve_range',effortProfileMode:'reviewed_profile',techniqueMigrationMode:'reviewed_replacement',
        configuration:continuousPreset('auto_coach',{split:false,frequency:false}).configuration};
    const r=await reviewLegacyContinuousTransfer(storage,options);
    assert.equal(r.status,'legacy_continuous_transfer_review',JSON.stringify({reason:r.reason,detail:r.detail}));
    assert.equal(r.proposal.plan.kind,'continuous');
    assert.deepEqual(r.proposal.plan.continuous,options.configuration);
    assert.deepEqual(r.proposal.queuedPreferences,cycle.nextEngineCycle.pendingPreferences);
    assert.equal(r.proposal.queuedPreferenceReview.status,'source_queue_validated');
    assert.equal(r.proposal.queuedPreferenceReview.effectiveBoundary,'next_round_only');
    assert.equal(r.proposal.queuedPreferenceReview.sourceQueueFingerprint,await fingerprint(cycle.nextEngineCycle.pendingPreferences));
    assert.equal(r.proposal.queuedPreferenceReview.mayApply,false);
    assert.equal(r.proposal.boundary.round,cycle.nextEngineCycle.autoCoach.round);
    assert.equal(r.proposal.boundary.splitPreference,cycle.nextEngineCycle.autoCoach.splitPreference);
    assert.ok(r.proposal.renewalRequirements.includes('QUEUED_COACH_PREFERENCES_TRANSLATION_REQUIRED'));
    assert.equal(r.proposal.plan.constructionRecipe,undefined);
    assert.equal(r.proposal.renewalConstraintReview.status,'renewal_baseline_review',JSON.stringify(r.proposal.renewalConstraintReview));
    const baseline=r.proposal.plan.weeks.find(w=>w.id===r.proposal.renewalConstraintReview.productiveWeekId);
    assert.equal(r.proposal.renewalConstraintReview.workingSets,baseline.audit.workingSets);
    assert.equal(r.proposal.renewalConstraintReview.sourceWeekFingerprint,await fingerprint(baseline));
    assert.equal(r.proposal.renewalConstraintReview.completedBoundaryVerified,false);
    assert.equal(r.proposal.renewalConstraintReview.mayApply,false);
    assert.equal(r.activationBlocked,true);assert.equal(r.mayWrite,false);
    assert.equal((await reviewLegacyContinuousTransfer(storage,options)).reviewFingerprint,r.reviewFingerprint);
    const queuedRenewalChoices={split:'upper_lower',volumeApproach:'balanced',strengthStyle:'straight_curve',allowTricepsOnLower:true,
        phases:[{phase:'hypertrophy_accumulation',weeks:4},{phase:'strength_accumulation',weeks:3},{phase:'peak',weeks:2}],
        anchors:[{lift:'bench_press',dayId:'d1',exerciseId:'barbell_bench',role:'primary_strength',sets:3},
            {lift:'bench_press',dayId:'d3',exerciseId:'incline_db_press',role:'secondary_strength',sets:3},
            {lift:'back_squat',dayId:'d2',exerciseId:'back_squat',role:'primary_strength',sets:3},
            {lift:'back_squat',dayId:'d4',exerciseId:'back_squat',role:'secondary_strength',sets:3}]};
    const translated=await reviewLegacyContinuousTransfer(storage,{...options,queuedRenewalChoices});
    assert.equal(translated.status,'legacy_continuous_transfer_review',JSON.stringify(translated.detail));
    const q=translated.proposal.queuedRenewalReview;
    assert.equal(q.status,'queued_renewal_review',JSON.stringify({reason:q.reason,detail:q.detail}).slice(0,7000));
    assert.equal(q.effectiveBoundary,'next_round_only');assert.equal(q.mayApply,false);assert.equal(q.completedBoundaryVerified,false);
    assert.deepEqual(translated.proposal.plan,r.proposal.plan);assert.equal(translated.activationBlocked,true);
    assert.deepEqual(q.sourceFrequencies,{bench_press:2,back_squat:2});
    assert.ok(translated.proposal.renewalRequirements.includes('QUEUED_RENEWAL_BOUNDARY_CONSENT_REQUIRED'));
    const {reviewLegacyQueuedContinuousBoundary}=await import('./legacy-continuous-transfer.mjs');
    const queuedOptions={...options,queuedRenewalChoices};
    const currentPlan=structuredClone(translated.proposal.plan);
    currentPlan.calendar=initializeCalendar(currentPlan).calendar;
    const detached={revision:0,plans:[currentPlan],history:[],activeWorkout:null,coachingReceipts:[],finishedWorkouts:[]};
    const startDate='2026-12-01';
    assert.equal((await reviewLegacyQueuedContinuousBoundary(storage,queuedOptions,detached,{
        expectedWorkspaceRevision:0,asOf:Date.parse(startDate+'T15:00Z')})).reason,'EXACT_COMPLETED_SOURCE_ROUND_REQUIRED');
    const {ownership:unusedOwner,baseCatalog:unusedCatalog,inventoryFingerprint:unusedFingerprint,...queueIntent}=queuedOptions;
    const requests=[{...queueIntent,disposition:'migrate_continuous_rehearsal',acceptInactiveSourceArchive:true}];
    let materialized={revision:0,plans:[],history:[],activeWorkout:null,coachingReceipts:[],finishedWorkouts:[]};
    const db={read:async()=>structuredClone(materialized),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==materialized.revision||expected.fingerprint!==await fingerprint(materialized))return false;
        materialized=JSON.parse(JSON.stringify(next));return true;
    }};
    const archiveOptions={ownership,inventory,baseCatalog:EXERCISES,requests};
    const archive=await reviewLibraryStage(materialized,storage,archiveOptions);
    assert.equal(archive.status,'library_stage_review',JSON.stringify({reason:archive.reason,detail:archive.detail}));
    const staged=await commitLibraryStage(db,storage,{...archiveOptions,review:archive,
        approval:{accepted:true,fingerprint:archive.approvalFingerprint},operationId:'queue-source-archive'});
    assert.equal(staged.status,'library_stage_committed',JSON.stringify({reason:staged.reason,detail:staged.detail}));
    const {commitReviewedLibraryMaterialization,verifyLibraryMaterialization}=await import('./legacy-library-stage.mjs');
    const cutoverOptions={ownership,baseCatalog:EXERCISES,requests,today:startDate,calendarChoices:[{planId:options.newPlanId,mode:'flexible'}]};
    const cutover=await reviewLibraryCutoverContinuity(materialized,storage,cutoverOptions);
    assert.equal(cutover.status,'library_cutover_continuity_review',JSON.stringify({reason:cutover.reason,detail:cutover.detail}));
    const saved=await commitReviewedLibraryMaterialization(db,storage,{...cutoverOptions,review:cutover,
        approval:{accepted:true,fingerprint:cutover.reviewFingerprint},operationId:'queue-source-materialization'});
    assert.equal(saved.status,'library_materialized',JSON.stringify({reason:saved.reason,detail:saved.detail}));
    // Development-only dual-checkout rehearsal: baseline writes only
    // disposable generated test data, expanded checkout must independently
    // verify the exact archived source and materialized plan from that file.
    if(archiveExport||archiveImport){
        const {verifyLibraryStageArchive}=await import('./legacy-library-stage.mjs');
        const {EXERCISES:actualCanonical}=await import('../modules/next-engine/exercise-db.js');
        const {floorGluteBridgeDefinition}=await import('./catalog-revision.mjs');
        const known=floorGluteBridgeDefinition(),definition=actualCanonical.find(e=>e.id===known.id);
        if(archiveExport){
            assert.equal(definition,undefined,'baseline catalog must not contain the candidate');
            assert.equal(await verifyLibraryStageArchive(materialized),true);
            assert.equal(await verifyLibraryMaterialization(materialized),true);
            await writeFile(archiveExport,JSON.stringify({workspace:materialized,source:raw,translation:translated.proposal,
                catalogFingerprint:await fingerprint(actualCanonical)}));
            if(process.env.PURSUIT_CATALOG_REVISION_EXPORT_ONLY==='1'){
                console.log('M3E_CATALOG_REVISION_BASELINE_EXPORTED',JSON.stringify({actualArchive:true,actualMaterialization:true,sourceBytes:true}));
                return;
            }
        }
        if(archiveImport){
            assert.deepEqual(definition,known,'expanded checkout uses the exact new canonical definition');
            const immutable=await fingerprint(previous.workspace);
            assert.equal(await fingerprint(actualCanonical.slice(0,-1)),previous.catalogFingerprint);
            assert.equal(previous.source,raw);
            assert.deepEqual(translated.proposal,previous.translation);
            assert.deepEqual(materialized.legacyLibraryStage,previous.workspace.legacyLibraryStage);
            assert.deepEqual(materialized.legacyLibraryMaterialization,previous.workspace.legacyLibraryMaterialization);
            assert.equal(await verifyLibraryStageArchive(previous.workspace),true);
            assert.equal(await verifyLibraryMaterialization(previous.workspace),true);
            assert.equal(await fingerprint(previous.workspace),immutable);
            console.log('M3E_CATALOG_REVISION_ARCHIVE_REPLAY',JSON.stringify({actualOldArchive:true,expandedRuntimeFixture:true,
                exactCatalogPrefix:true,sourceBytes:true,exactTranslation:true,exactStage:true,exactMaterialization:true,
                verifiedArchive:true,verifiedMaterialization:true,immutableWorkspace:true}));
            // Subsequent actual completion and consented queued renewal
            // operate on the baseline's materialized workspace, not a copy
            // freshly constructed by the expanded catalog.
            materialized=structuredClone(previous.workspace);
            if(process.env.PURSUIT_CATALOG_REVISION_REPLAY_ONLY==='1')return;
        }
    }
    const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
    const queuedScreen=createTrainingScreenSession(createBrowserTrainingController(db),{
        today:()=>startDate,clock:()=>({timebaseId:'queue-projection',wallMs:Date.parse(startDate+'T15:00Z'),elapsedMs:0}),newId:()=> 'queue-projection'});
    await queuedScreen.select(options.newPlanId);
    const immutableBefore=await fingerprint(materialized);
    const pending=await queuedScreen.readMigratedQueuedPreferences({workspaceRevision:materialized.revision});
    assert.equal(pending.status,'queued_preferences_ready',JSON.stringify(pending).slice(0,2000));
    assert.equal(pending.pending.kind,'migrated_preferences');
    assert.deepEqual(pending.pending.queued,q.preferenceManifest);
    assert.deepEqual(pending.pending.before,materialized.plans[0].preferences);
    assert.equal(pending.pending.boundaryReached,false);assert.equal(pending.mayApply,false);
    assert.equal(pending.pending.requiresSeparateDoseConsent,true);
    assert.equal(await fingerprint(materialized),immutableBefore);
    const damagedProjection=structuredClone(materialized);
    damagedProjection.legacyLibraryMaterialization.integrityFingerprint='0'.repeat(64);
    const damagedController=createBrowserTrainingController({read:async()=>damagedProjection,compareAndSwap:async()=>{throw Error('READ_ONLY');}});
    assert.equal((await damagedController.readMigratedQueuedPreferences({workspaceRevision:damagedProjection.revision,planId:options.newPlanId})).reason,
        'VERIFIED_CONTINUOUS_REHEARSAL_REQUIRED');
    const actual=await completeDetachedSourceRound(materialized,startDate,'auto-coach-queue',db),completed=actual.workspace;
    const boundaryProjection=await queuedScreen.readMigratedQueuedPreferences({workspaceRevision:materialized.revision});
    assert.equal(boundaryProjection.pending.boundaryReached,true);
    assert.deepEqual(boundaryProjection.pending.queued,q.preferenceManifest);
    assert.deepEqual(completed,materialized);
    const beforeBoundary=await fingerprint(completed);
    const reviewBoundary=userDirectedChanges=>reviewLegacyQueuedContinuousBoundary(storage,queuedOptions,completed,{
        expectedWorkspaceRevision:completed.revision,asOf:actual.asOf,userDirectedChanges});
    const blocked=await reviewBoundary([]);
    assert.equal(blocked.reason,'COACH_PERMISSION_REQUIRED',JSON.stringify({reason:blocked.reason,detail:blocked.detail}));
    const boundary=await reviewBoundary(['split','frequency']);
    assert.equal(boundary.status,'queued_completed_boundary_review',JSON.stringify({reason:boundary.reason,detail:boundary.detail}));
    assert.equal(boundary.proposal.completedEvidence.length,actual.sessionCount);
    assert.equal(boundary.proposal.sourceQueueFingerprint,q.sourceQueueFingerprint);
    assert.equal(boundary.proposal.nextRoundSummary.length,q.preview.weeks.length);
    assert.equal(boundary.proposal.transition.requiresReview,true);
    const continuity=boundary.proposal.programming;
    assert.equal(continuity.status,'queued_programming_continuity_review',JSON.stringify({reason:continuity.reason,detail:continuity.detail}));
    assert.equal(continuity.baseline.workingSets,completed.plans[0].weeks.findLast(w=>!['peak','recovery'].includes(w.phase)).audit.workingSets);
    assert.equal(continuity.initial.workingSets,q.preview.weeks[0].audit.workingSets);
    assert.equal(continuity.mayApply,false);
    assert.deepEqual(continuity.topologyReview,{splitChanged:true,frequencyChanged:true,explicitlyReviewed:true,mayApply:false});
    assert.notEqual(continuity.predecessorAware.reason,'UNAUTHORIZED_BLOCK_SPLIT_CHANGE');
    if(continuity.freshComparison.doseLoss.length)assert.equal(continuity.requiresSeparateDoseReview,true);
    assert.equal(q.preferenceManifest.days,4);assert.equal(q.preferenceManifest.split,'upper_lower');
    assert.equal(q.preferenceManifest.sessionLimits.length,4);
    console.log('LEGACY_QUEUED_PROGRAMMING_CONTINUITY',JSON.stringify({baselineSets:continuity.baseline.workingSets,baselineMinutes:continuity.baseline.minutes,
        freshSets:continuity.initial.workingSets,freshMinutes:continuity.initial.minutes,delta:continuity.freshComparison.workingSetsDelta,
        directLoss:continuity.freshComparison.doseLoss.filter(d=>d.id.startsWith('direct.')),topologyReview:continuity.topologyReview,trial:continuity.predecessorAware,
        separateReview:continuity.requiresSeparateDoseReview}));
    assert.equal(boundary.proposal.activationBlocked,true);assert.equal(boundary.mayApply,false);
    assert.equal(await fingerprint(completed),beforeBoundary);assert.equal(data.get('wpb:v1'),raw);
    assert.equal(await verifyLibraryMaterialization(completed),true);
    console.log('LEGACY_QUEUED_COMPLETED_BOUNDARY_REVIEW',JSON.stringify({sessions:actual.sessionCount,
        receipts:completed.coachingReceipts.length,nextWeeks:boundary.proposal.nextRoundSummary.length,
        nextSets:boundary.proposal.nextRoundSummary.map(w=>w.workingSets),protectedConflicts:boundary.proposal.protectedConflicts.length,
        explicitTopologyReview:true,activationBlocked:true}));
    // One exact plan transaction, with independent preference and dose
    // consent; the archived queue and all actuals remain immutable.
    const controller=createBrowserTrainingController(db),request={operation:'advance_legacy_queued_round',
        sourcePlanId:options.newPlanId,expectedWorkspaceRevision:completed.revision,expectedPlanRevision:completed.plans[0].revision,
        targetPolicyVersion:completed.plans[0].policyVersion,asOf:actual.asOf,userDirectedChanges:['split','frequency']};
    const review=await controller.reviewPlan(request);
    assert.equal(review.status,'operation_review',JSON.stringify({reason:review.reason,detail:review.detail}).slice(0,9000));
    const transition=review.proposal.transition;
    assert.ok(transition.doseLossReview.weeks[0].losses.some(x=>x.id==='direct.lats'));
    assert.equal(transition.preferenceReview.queued.split,'upper_lower');
    const approval={accepted:true,fingerprint:review.approvalFingerprint,queuedPreferenceFingerprint:transition.preferenceFingerprint,
        queuedDoseLossFingerprint:transition.doseLossFingerprint};
    const refused=await controller.acceptPlan(review,{...approval,queuedDoseLossFingerprint:undefined},'queue-round-advance');
    assert.equal(refused.reason,'EXACT_QUEUED_PREFERENCE_AND_DOSE_CONSENT_REQUIRED');
    assert.equal(await fingerprint(materialized),beforeBoundary);
    const applied=await controller.acceptPlan(review,approval,'queue-round-advance');
    assert.equal(applied.status,'transaction_committed',JSON.stringify({reason:applied.reason,detail:applied.detail}));
    const reopened=await db.read(),plan=reopened.plans[0];
    assert.deepEqual(plan.weeks.slice(0,completed.plans[0].weeks.length),completed.plans[0].weeks);
    assert.equal(plan.weeks.length,completed.plans[0].weeks.length+q.preview.weeks.length);
    assert.equal(plan.preferences.split,'upper_lower');assert.equal(plan.preferences.days,4);
    assert.equal(plan.legacyQueuedRenewal.sourceQueueFingerprint,q.sourceQueueFingerprint);
    const consumedProjection=await queuedScreen.readMigratedQueuedPreferences({workspaceRevision:reopened.revision});
    assert.equal(consumedProjection.status,'queued_preferences_ready');assert.equal(consumedProjection.pending,null);
    assert.equal((await queuedScreen.readMigratedQueuedPreferences({workspaceRevision:completed.revision})).reason,'QUEUED_PREFERENCE_VIEW_STALE');
    console.log('M3E_MIGRATED_QUEUE_PROJECTION',JSON.stringify({actualScreen:true,archiveVerified:true,beforeBoundary:true,
        boundaryReached:true,consumedCleared:true,staleRefused:true,damagedArchiveRefused:true,noWrites:true}));
    assert.equal(plan.legacyQueuedRenewal.doseLossFingerprint,transition.doseLossFingerprint);
    for(const key of ['legacyLibraryStage','legacyLibraryMaterialization','finishedWorkouts','coachingReceipts','history'])
        assert.deepEqual(reopened[key],completed[key]);
    assert.equal(reopened.engineAuthority,undefined);assert.equal(await verifyLibraryMaterialization(reopened),true);
    assert.equal((await controller.acceptPlan(review,approval,'queue-round-advance')).status,'transaction_already_applied');
    assert.equal((await controller.reviewPlan({...request,expectedWorkspaceRevision:reopened.revision,expectedPlanRevision:plan.revision})).reason,
        'INACTIVE_MATERIALIZED_QUEUED_ROUND_REQUIRED');
    assert.equal(data.get('wpb:v1'),raw);
    console.log('LEGACY_QUEUED_ROUND_TRANSACTION',JSON.stringify({sessions:actual.sessionCount,receipts:reopened.coachingReceipts.length,
        appendedWeeks:q.preview.weeks.length,sets:plan.weeks.slice(-q.preview.weeks.length).map(w=>w.audit.workingSets),
        explicitPreferenceConsent:true,explicitDoseConsent:true,immutableArchive:true,idempotent:true,authorityBlocked:true}));
    if(archiveImport){
        const {restoreSavedConstruction}=await import('./plan-operations.mjs');
        const {EXERCISES:actualCanonical}=await import('../modules/next-engine/exercise-db.js');
        const restored=await restoreSavedConstruction(plan,actualCanonical);
        assert.equal(restored.status,'saved_construction_ready',JSON.stringify(restored));
        assert.equal(await fingerprint(restored.construction.input.catalog),q.catalogFingerprint);
        assert.ok(!restored.construction.input.catalog.some(e=>e.id==='bodyweight-floor-glute-bridge'));
        console.log('M3E_CATALOG_REVISION_QUEUED_EXECUTION',JSON.stringify({actualCompletedSource:true,exactHistoricalRecipe:true,
            exactQueuedConsent:true,immutableArchive:true,immutableActuals:true,authorityBlocked:true,
            workouts:actual.sessionCount,receipts:reopened.coachingReceipts.length,appendedWeeks:q.preview.weeks.length}));
    }
    // Reuse the exact consented queue transaction to exercise the subsequent
    // ordinary phase rotation. No second source construction, fabricated
    // completed weeks, or second browser copy of these 36 workouts.
    const queueReceiptHash=await fingerprint(plan.legacyQueuedRenewal),queueArchiveHash=await fingerprint(reopened.legacyLibraryStage);
    const nextStart=new Date(actual.asOf).toISOString().slice(0,10);
    const nextRound=await completeDetachedSourceRound(reopened,nextStart,'auto-coach-queue',db);
    assert.equal(nextRound.sessionCount,36);
    const nextBoundary=await db.read(),nextPlan=nextBoundary.plans[0];
    assert.equal(nextBoundary.finishedWorkouts.length,actual.sessionCount+nextRound.sessionCount);
    assert.equal(await fingerprint(nextPlan.legacyQueuedRenewal),queueReceiptHash);
    assert.equal(await fingerprint(nextBoundary.legacyLibraryStage),queueArchiveHash);
    console.log('LEGACY_QUEUED_NEXT_ROUND_ACTUALS',JSON.stringify({sessions:nextRound.sessionCount,
        totalSessions:nextBoundary.finishedWorkouts.length,receipts:nextBoundary.coachingReceipts.length}));
    const {EXERCISES:canonical}=await import('../modules/next-engine/exercise-db.js');
    const {deriveBrowserRenewalInputs}=await import('./browser-renewal-inputs.mjs');
    const inputs=await deriveBrowserRenewalInputs(nextPlan,canonical,'queued-recurring-phase');
    assert.equal(inputs.status,'renewal_inputs_ready',JSON.stringify({reason:inputs.reason,detail:inputs.detail}).slice(0,9000));
    const adaptiveRequest={planId:nextPlan.id,expectedWorkspaceRevision:nextBoundary.revision,
        expectedPlanRevision:nextPlan.revision,targetPolicyVersion:nextPlan.policyVersion,asOf:nextRound.asOf,
        templates:inputs.templates,recoveryConstraints:inputs.recoveryConstraints,restorationConstraints:inputs.restorationConstraints};
    const adaptive=await controller.reviewRenewal(adaptiveRequest);
    assert.equal(adaptive.status,'renewal_review_ready',JSON.stringify({reason:adaptive.reason,detail:adaptive.detail}).slice(0,16000));
    assert.equal(adaptive.action,'review_next_phase');
    const preference=adaptive.review.proposal.transition.queuedPhaseMethodPreference;
    assert.deepEqual(preference,{method:'double',sourceQueueFingerprint:q.sourceQueueFingerprint,preservesExplicitSlotLocks:true});
    const renewedWeeks=adaptive.review.proposal.plan.weeks.slice(nextPlan.weeks.length);
    assert.ok(renewedWeeks.every(w=>w.sessions.every(s=>s.exercises.every(e=>
        e.prescription.progressionSelection?.method==='double'&&e.prescription.progressionSelection?.source==='manual'))));
    // A real explicit lock is not the same thing as the global method.
    // Exercise the same completed evidence without writing a new fixture.
    const {reviewPlanOperation}=await import('./plan-operations.mjs');
    const explicitlyLocked=structuredClone(nextBoundary),lockedExit=explicitlyLocked.plans[0].weeks.at(-1);
    const lockedSlot=lockedExit.sessions.flatMap(s=>s.exercises).find(e=>e.exerciseId==='barbell_bench').slotId;
    lockedExit.protectedSlotIds=[...new Set([...lockedExit.protectedSlotIds,lockedSlot])];
    const exactPhaseRequest=adaptive.review.proposal.transition.coachPhaseRequest;
    const refusedLock=await reviewPlanOperation(explicitlyLocked,exactPhaseRequest);
    assert.equal(refusedLock.reason,'PROTECTED_PROGRAMMING_CHANGED');
    assert.equal(refusedLock.detail.conflict,'PROTECTED_SLOT_CHANGED:'+lockedSlot);
    const changedMethod=structuredClone(exactPhaseRequest);changedMethod.construction.input.progressionMethod='auto';
    const refusedMethod=await reviewPlanOperation(nextBoundary,changedMethod);
    assert.equal(refusedMethod.status,'operation_unresolved');
    const boundaryHash=await fingerprint(nextBoundary);
    assert.equal((await controller.acceptPlan(adaptive.review,{accepted:false,fingerprint:adaptive.review.approvalFingerprint},'queued-recurring-phase')).status,'transaction_unresolved');
    assert.equal(await fingerprint(await db.read()),boundaryHash);
    const advanced=await controller.acceptPlan(adaptive.review,{accepted:true,fingerprint:adaptive.review.approvalFingerprint},'queued-recurring-phase');
    assert.equal(advanced.status,'transaction_committed',JSON.stringify({reason:advanced.reason,detail:advanced.detail}).slice(0,9000));
    const continued=await db.read(),continuedPlan=continued.plans[0];
    assert.deepEqual(continuedPlan.weeks.slice(0,nextPlan.weeks.length),nextPlan.weeks);
    assert.equal(continuedPlan.weeks.length,nextPlan.weeks.length+4);
    assert.ok(continuedPlan.weeks.slice(-4).every(w=>w.phase==='hypertrophy_accumulation'&&w.audit.status==='pass'&&w.status==='planned'));
    assert.equal(await fingerprint(continuedPlan.legacyQueuedRenewal),queueReceiptHash);
    assert.equal(await fingerprint(continued.legacyLibraryStage),queueArchiveHash);
    assert.deepEqual(continued.finishedWorkouts,nextBoundary.finishedWorkouts);
    assert.deepEqual(continued.coachingReceipts,nextBoundary.coachingReceipts);
    assert.equal(await verifyLibraryMaterialization(continued),true);
    assert.equal(continued.engineAuthority,undefined);
    console.log('LEGACY_QUEUED_RECURRING_RENEWAL',JSON.stringify({sessions:continued.finishedWorkouts.length,receipts:continued.coachingReceipts.length,
        phase:continuedPlan.weeks.at(-1).phase,appendedWeeks:4,sets:continuedPlan.weeks.slice(-4).map(w=>w.audit.workingSets),
        separateConsent:true,archiveUnchanged:true,authorityBlocked:true}));
    const badChoices=structuredClone(queuedRenewalChoices);badChoices.anchors.pop();
    const badTranslation=await reviewLegacyContinuousTransfer(storage,{...options,queuedRenewalChoices:badChoices});
    assert.equal(badTranslation.proposal.queuedRenewalReview.reason,'QUEUED_STRENGTH_FREQUENCY_OR_VARIANT_MISMATCH');
    assert.equal(data.get('wpb:v1'),raw);
    assert.equal((await reviewLegacyContinuousTransfer(storage,{...options,configuration:continuousPreset('guided').configuration})).reason,
        'LEGACY_CONTINUOUS_MAPPING_REQUIRED');
    assert.equal(data.get('wpb:v1'),raw);
    // A corrupted queued edit remains archived and fenced, never filled
    // from the current round or treated as a valid translation.
    const invalidCycle=structuredClone(cycle);delete invalidCycle.nextEngineCycle.pendingPreferences.focus;
    const invalidRaw=JSON.stringify({...blob,cycles:[invalidCycle]});data.set('wpb:v1',invalidRaw);
    const invalidInventory=await reviewLegacyLibraryInventory(storage,{ownership});
    const invalid=await reviewLegacyContinuousTransfer(storage,{...options,inventoryFingerprint:invalidInventory.inventoryFingerprint});
    assert.equal(invalid.status,'legacy_continuous_transfer_review',JSON.stringify({reason:invalid.reason,detail:invalid.detail}));
    assert.deepEqual(invalid.proposal.queuedPreferences,invalidCycle.nextEngineCycle.pendingPreferences);
    assert.equal(invalid.proposal.queuedPreferenceReview.status,'queued_preferences_unresolved');
    assert.ok(invalid.proposal.renewalRequirements.includes('QUEUED_SOURCE_PREFERENCES_REVIEW_REQUIRED'));
    assert.equal(invalid.activationBlocked,true);assert.equal(data.get('wpb:v1'),invalidRaw);
    data.set('wpb:v1',JSON.stringify({...blob,savedAt:1001}));
    assert.equal((await reviewLegacyContinuousTransfer(storage,options)).reason,'CONTINUOUS_TRANSFER_SOURCE_STALE');
});

test('unstarted Endless wave is rehearsed as guided only with an explicit permission mapping',async()=>{
    const {reviewLegacyContinuousTransfer}=await import('./legacy-continuous-transfer.mjs');
    const {continuousPreset}=await import('./continuous-policy.mjs');
    const built=generateNextProgramForShell({legacyExercises:EXERCISES,seed:7010,
        config:{...config,goal:'hypertrophy',weeks:2,deload:true,endless:true,progressionStyle:'double',noSupersets:true,noBodyweight:true},
        makeId:ids('endless-transfer')});
    const program=built.program;
    assert.equal(program.config.endless,true);
    assert.equal(program.config.deload,true);
    const blob={v:STORE_VERSION,savedAt:1000,saved:[program],cycles:[],history:[],custom:[],drafts:{},pinnedId:program.id,unit:'lb'};
    const raw=JSON.stringify(blob),data=new Map([['wpb:v1',raw]]);
    const storage={getItem:k=>data.get(k)??null,setItem(){throw Error('Original source is read-only');}};
    const ownership={require(){},writable:()=>true};
    const inventory=await reviewLegacyLibraryInventory(storage,{ownership});
    const options={ownership,baseCatalog:EXERCISES,inventoryFingerprint:inventory.inventoryFingerprint,
        kind:'program',sourceId:program.id,newPlanId:'guided-reviewed-wave',targetPolicyVersion:'rewrite-v1',
        currentWeekMode:'include_unstarted',engineRirResolution:'upper',includeWarmups:false,
        manualRirMode:'preserve_range',effortProfileMode:'reviewed_profile',techniqueMigrationMode:'reviewed_replacement',
        configuration:continuousPreset('guided').configuration};
    const r=await reviewLegacyContinuousTransfer(storage,options);
    assert.equal(r.status,'legacy_continuous_transfer_review',JSON.stringify({reason:r.reason,detail:r.detail}));
    assert.equal(r.proposal.boundary.kind,'unstarted_wave');
    assert.equal(r.proposal.plan.continuous.preset,'guided');
    assert.deepEqual(r.proposal.plan.weeks.map(w=>w.phase),['hypertrophy_accumulation','hypertrophy_accumulation','recovery']);
    assert.equal(r.proposal.renewalConstraintReview.status,'renewal_baseline_review',JSON.stringify(r.proposal.renewalConstraintReview));
    assert.equal(r.proposal.renewalConstraintReview.productiveWeekId,r.proposal.plan.weeks[1].id);
    assert.equal(r.proposal.renewalConstraintReview.completedBoundaryVerified,false);
    assert.equal(r.activationBlocked,true);
    assert.equal(data.get('wpb:v1'),raw);
    const {reviewInitialContinuousSource}=await import('./legacy-continuous-transfer.mjs');
    const summary=await reviewInitialContinuousSource(storage,options);
    assert.equal(summary.status,'initial_continuous_source_review',JSON.stringify({reason:summary.reason,detail:summary.detail}));
    assert.equal(summary.weeks.length,3);assert.equal(summary.productiveBaseline.workingSets,r.proposal.plan.weeks[1].audit.workingSets);
    assert.deepEqual(summary.libraryBlockers,inventory.packet.blockers);assert.equal(summary.mayWrite,false);
    assert.equal(summary.activationBlocked,true);assert.equal(summary.plan,undefined);assert.equal(data.get('wpb:v1'),raw);
    // Keep the complete-library gate honest: this source remains unresolved
    // at the inventory layer. A successful source candidate is not a
    // materialization receipt and does not authorize a production transfer.
    const {ownership:unusedOwner,baseCatalog:unusedCatalog,inventoryFingerprint:unusedFingerprint,...intent}=options;
    const requests=[{...intent,disposition:'migrate_continuous_rehearsal',configuration:continuousPreset('guided',{
        volume:true,phase:true,exercises:true,deload:true}).configuration}];
    const empty={revision:0,plans:[],history:[],activeWorkout:null};
    const stagedReview=await reviewLibraryStage(empty,storage,{ownership,inventory,baseCatalog:EXERCISES,requests});
    assert.equal(stagedReview.reason,'COMPLETE_RESOLVED_LIBRARY_REQUIRED');
    assert.equal(stagedReview.detail.unresolvedSources,0);
    assert.ok(stagedReview.detail.blockers.some(b=>b.kind==='program'&&b.id===program.id&&b.reason==='LEGACY_SOURCE_REQUIRES_REVIEW'));
    assert.deepEqual(empty,{revision:0,plans:[],history:[],activeWorkout:null});
    // Explicit inactive archive disposition resolves only this exact
    // source's continuation issues, without clearing the raw inventory.
    const acceptedRequests=requests.map(q=>({...q,acceptInactiveSourceArchive:true}));
    const archiveOptions={ownership,inventory,baseCatalog:EXERCISES,requests:acceptedRequests};
    let archived=structuredClone(empty);
    const archiveDb={read:async()=>structuredClone(archived),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==archived.revision||expected.fingerprint!==await fingerprint(archived))return false;
        archived=JSON.parse(JSON.stringify(next));return true;
    }};
    const archiveReview=await reviewLibraryStage(archived,storage,archiveOptions);
    assert.equal(archiveReview.status,'library_stage_review',JSON.stringify({reason:archiveReview.reason,detail:archiveReview.detail}));
    assert.deepEqual(archiveReview.proposal.inventory.blockers,inventory.packet.blockers);
    assert.deepEqual(archiveReview.proposal.batch.inventoryBlockers,inventory.packet.blockers);
    const staged=await commitLibraryStage(archiveDb,storage,{...archiveOptions,review:archiveReview,
        approval:{accepted:true,fingerprint:archiveReview.approvalFingerprint},operationId:'endless-source-archive'});
    assert.equal(staged.status,'library_stage_committed',JSON.stringify({reason:staged.reason,detail:staged.detail}));
    assert.equal(await verifyLibraryStageArchive(JSON.parse(JSON.stringify(archived))),true);
    const {commitReviewedLibraryMaterialization,verifyLibraryMaterialization}=await import('./legacy-library-stage.mjs');
    const materializeOptions={ownership,baseCatalog:EXERCISES,requests:acceptedRequests,today:'2026-12-01',
        calendarChoices:[{planId:options.newPlanId,mode:'flexible'}]};
    const cutover=await reviewLibraryCutoverContinuity(archived,storage,materializeOptions);
    assert.equal(cutover.status,'library_cutover_continuity_review',JSON.stringify({reason:cutover.reason,detail:cutover.detail}));
    const materialized=await commitReviewedLibraryMaterialization(archiveDb,storage,{...materializeOptions,review:cutover,
        approval:{accepted:true,fingerprint:cutover.reviewFingerprint},operationId:'endless-inactive-materialization'});
    assert.equal(materialized.status,'library_materialized',JSON.stringify({reason:materialized.reason,detail:materialized.detail}));
    assert.equal(await verifyLibraryMaterialization(JSON.parse(JSON.stringify(archived))),true);
    assert.equal(archived.plans[0].legacyContinuousRehearsal.activationBlocked,true);
    assert.equal(archived.legacyLibraryMaterialization.productionActivation,false);
    assert.equal(archived.engineAuthority,undefined);
    assert.deepEqual(archived.legacyLibraryStage.inventory.blockers,inventory.packet.blockers);
    assert.equal(data.get('wpb:v1'),raw);
    console.log('LEGACY_ENDLESS_INACTIVE_ARCHIVE',JSON.stringify({staged:true,materialized:true,
        rawBlockers:archived.legacyLibraryStage.inventory.blockers.length,authorityBlocked:true,
        serializedVerification:true,rawUnchanged:true}));
    // Continue the SAME consented, materialized archive through the actual
    // transactional workout and renewal owners; no detached shadow, no
    // invented receipts, no extra copy of the old algorithm-only journey.
    const live=structuredClone(archived.plans[0]),today='2026-12-01';
    assert.deepEqual(live.weeks,r.proposal.plan.weeks);
    const {reviewBrowserEngineHandoff}=await import('./browser-engine-authority.mjs');
    const handoff=await reviewBrowserEngineHandoff(archived,storage,ownership,{operationId:'endless-handoff'});
    assert.notEqual(handoff.status,'engine_handoff_review');
    assert.equal(archived.engineAuthority,undefined);
    const {EXERCISES:canonical}=await import('../modules/next-engine/exercise-db.js');
    const controller=createBrowserTrainingController(archiveDb);
    const renew=()=>controller.reviewLegacyContinuousRenewal({planId:live.id,expectedWorkspaceRevision:archived.revision,
        asOf:Date.parse('2026-12-20T15:00Z'),blockId:'endless-restored'},canonical);
    assert.equal((await renew()).reason,'EXACT_COMPLETED_CONTINUOUS_SOURCE_BOUNDARY_REQUIRED');
    assert.equal(data.get('wpb:v1'),raw);
    console.log('LEGACY_ENDLESS_LIBRARY_GATE',JSON.stringify({source:program.id,reason:stagedReview.reason,authorityBlocked:true,rawUnchanged:true}));
    const originalWeeks=structuredClone(live.weeks),sessionCount=live.weeks.reduce((n,w)=>n+w.sessions.length,0);
    const completedRound=await completeDetachedSourceRound(archived,today,'endless',archiveDb);
    assert.deepEqual(archived,completedRound.workspace);
    assert.ok(archived.plans[0].weeks.every(w=>w.status==='completed'));
    assert.equal(archived.finishedWorkouts.length,sessionCount);
    assert.equal(await verifyLibraryMaterialization(await archiveDb.read()),true);
    const beforeRenewal=await fingerprint(archived),receiptsHash=await fingerprint(archived.coachingReceipts),
        snapshotsHash=await fingerprint(archived.finishedWorkouts),archiveHash=await fingerprint(archived.legacyLibraryStage);
    const renewal=await renew();
    assert.equal(renewal.status,'renewal_review_ready',JSON.stringify({reason:renewal.reason,detail:renewal.detail}).slice(0,10000));
    assert.equal(renewal.action,'review_productive_restoration');
    assert.equal(renewal.legacySourceRehearsal,true);
    assert.equal(await fingerprint(archived),beforeRenewal);
    const denied=await controller.acceptPlan(renewal.review,{accepted:false,fingerprint:renewal.review.approvalFingerprint},'endless-restore');
    assert.equal(denied.status,'transaction_unresolved');
    assert.equal(await fingerprint(archived),beforeRenewal);
    const renewed=await controller.acceptPlan(renewal.review,{accepted:true,fingerprint:renewal.review.approvalFingerprint},'endless-restore');
    assert.equal(renewed.status,'transaction_committed',JSON.stringify({reason:renewed.reason,detail:renewed.detail}));
    const reopened=await archiveDb.read(),after=reopened.plans[0],restored=after.weeks.at(-1);
    assert.equal(restored.status,'planned');assert.equal(restored.phase,'hypertrophy_accumulation');
    assert.equal(restored.audit.workingSets,originalWeeks.at(-2).audit.workingSets);
    assert.deepEqual(after.weeks.slice(0,originalWeeks.length).map(w=>({...w,status:'planned'})),originalWeeks);
    assert.equal(await fingerprint(reopened.coachingReceipts),receiptsHash);assert.equal(await fingerprint(reopened.finishedWorkouts),snapshotsHash);
    assert.equal(await fingerprint(reopened.legacyLibraryStage),archiveHash);
    assert.equal(await verifyLibraryMaterialization(reopened),true);
    assert.equal(reopened.legacyLibraryMaterialization.productionActivation,false);assert.equal(reopened.engineAuthority,undefined);
    assert.equal(data.get('wpb:v1'),raw);
    console.log('LEGACY_ENDLESS_MATERIALIZED_RENEWAL_ACCEPTANCE',JSON.stringify({sessions:sessionCount,receipts:reopened.coachingReceipts.length,
        productiveSets:originalWeeks.at(-2).audit.workingSets,recoverySets:originalWeeks.at(-1).audit.workingSets,
        restoredSets:restored.audit.workingSets,serializedReopen:true,consented:true,authorityBlocked:true}));
    // Continue the same materialized training journey: a completed first
    // restored productive week is not sufficient for adaptive decisions.
    const firstRestored=await completeDetachedSourceRound(reopened,'2026-12-21','endless',archiveDb);
    const {assessContinuousCoaching}=await import('./coach-assessment.mjs');
    const context=()=>({plan:archived.plans[0],receipts:archived.coachingReceipts,finishedWorkouts:archived.finishedWorkouts,
        asOf:Date.parse('2027-01-10T15:00Z')});
    assert.equal(assessContinuousCoaching(context()).reason,'FRESH_COMPARABLE_PRODUCTIVE_WEEKS_REQUIRED');
    const request={planId:live.id,expectedWorkspaceRevision:archived.revision,asOf:firstRestored.asOf,blockId:'endless-evidence'};
    const bridge=await controller.reviewLegacyContinuousRenewal(request,canonical);
    assert.equal(bridge.status,'renewal_review_ready',JSON.stringify({reason:bridge.reason,detail:bridge.detail}).slice(0,12000));
    assert.equal(bridge.action,'review_evidence_maintenance');
    assert.equal(bridge.review.proposal.transition.observedAdaptationCertified,false);
    const beforeBridge=await fingerprint(archived),beforeBridgeWeeks=structuredClone(archived.plans[0].weeks);
    assert.deepEqual(bridge.review.proposal.plan.weeks.at(-1).sessions,beforeBridgeWeeks.at(-1).sessions);
    assert.equal((await controller.acceptPlan(bridge.review,{accepted:false,fingerprint:bridge.review.approvalFingerprint},'endless-evidence')).status,'transaction_unresolved');
    assert.equal(await fingerprint(archived),beforeBridge);
    const acceptedBridge=await controller.acceptPlan(bridge.review,{accepted:true,fingerprint:bridge.review.approvalFingerprint},'endless-evidence');
    assert.equal(acceptedBridge.status,'transaction_committed',JSON.stringify({reason:acceptedBridge.reason,detail:acceptedBridge.detail}));
    assert.deepEqual(archived.plans[0].weeks.slice(0,-1),beforeBridgeWeeks);
    assert.equal(archived.plans[0].weeks.at(-1).audit.workingSets,71);
    assert.equal(archived.engineAuthority,undefined);
    const second=await completeDetachedSourceRound(await archiveDb.read(),'2026-12-28','endless',archiveDb);
    const ordinary=assessContinuousCoaching(context());
    assert.equal(ordinary.state,'maintain',JSON.stringify(ordinary));
    assert.equal(ordinary.evidence.length,2);
    const recurring=await controller.reviewLegacyContinuousRenewal({planId:live.id,expectedWorkspaceRevision:archived.revision,
        asOf:second.asOf,blockId:'endless-recurring'},canonical);
    assert.equal(recurring.status,'renewal_review_ready',JSON.stringify({reason:recurring.reason,detail:recurring.detail}).slice(0,10000));
    const third=await controller.acceptPlan(recurring.review,{accepted:true,fingerprint:recurring.review.approvalFingerprint},'endless-recurring');
    assert.equal(third.status,'transaction_committed',JSON.stringify({reason:third.reason,detail:third.detail}));
    assert.equal(await verifyLibraryMaterialization(archived),true);
    assert.equal(await fingerprint(archived.legacyLibraryStage),archiveHash);
    assert.equal(data.get('wpb:v1'),raw);assert.equal(archived.engineAuthority,undefined);
    console.log('LEGACY_ENDLESS_RECURRING_RENEWAL',JSON.stringify({firstRestoredSessions:firstRestored.sessionCount,
        secondProductiveSessions:second.sessionCount,adaptiveEvidenceWeeks:ordinary.evidence.length,
        sets:archived.plans[0].weeks.map(w=>w.audit.workingSets),receipts:archived.coachingReceipts.length,
        separateConsent:true,archiveUnchanged:true,authorityBlocked:true}));
    // Any partial or ambiguous wave remains blocked, even if the current
    // repeated week number would be legal in a fixed-plan migration.
    const day=program.days[0];
    data.set('wpb:v1',JSON.stringify({...blob,history:[{id:'partial',programId:program.id,weekIndex:1,dayId:day.id,date:1000}]}));
    const changed=await reviewLegacyLibraryInventory(storage,{ownership});
    const blocked=await reviewLegacyContinuousTransfer(storage,{...options,inventoryFingerprint:changed.inventoryFingerprint});
    assert.equal(blocked.reason,'ENDLESS_RECOVERY_ROTATION_NOT_VERIFIED');
    // Two chronological completed waves deliberately repeat week
    // numbers. The original rows stay in the archive; none are mistaken
    // for activity in the next unstarted wave or certified as new receipts.
    const {shellDayForWeek}=await import('../modules/next-engine/shell-projection.js');
    const {endlessWaveBoundary}=await import('../modules/engine-api.js');
    const defs=Object.fromEntries(EXERCISES.map(e=>[e.id,e])),history=[];
    for(let wave=0;wave<2;wave++)for(let week=1;week<=program.config.weeks+1;week++)for(const authored of program.days){
        const day=shellDayForWeek(program,authored,week);
        const issuedRoster=snapshotIssuedShellRoster(program,day,week,defs);
        assert.ok(issuedRoster);
        const perf=Object.fromEntries(issuedRoster.slots.map(row=>[row.legacyId,{prescription:row.prescription,
            sets:Array.from({length:row.prescription.sets},()=>({done:true,w:40,r:Math.max(...String(row.prescription.reps).match(/\d+/g).map(Number)),
                rir:2,rirReported:true}))}]));
        history.push({id:'wave-log-'+history.length,programId:program.id,weekIndex:week,dayId:day.id,
            date:Date.parse('2026-10-01T12:00Z')+history.length*86400000,unit:'lb',issuedRoster,perf});
    }
    assert.ok(endlessWaveBoundary(program,history),'exact source recovery rotation');
    const completedRaw=JSON.stringify({...blob,history});data.set('wpb:v1',completedRaw);
    const finished=await reviewLegacyLibraryInventory(storage,{ownership});
    const next=await reviewLegacyContinuousTransfer(storage,{...options,inventoryFingerprint:finished.inventoryFingerprint});
    assert.equal(next.status,'legacy_continuous_transfer_review',JSON.stringify({reason:next.reason,detail:next.detail}));
    assert.equal(next.proposal.boundary.kind,'verified_recovery_rotation');
    assert.equal(next.proposal.archivedHistoryCount,history.length);
    assert.equal(next.proposal.historyFingerprint,await fingerprint(history));
    assert.equal(next.proposal.cursor.weekIndex,1);
    assert.deepEqual(next.proposal.plan.weeks,r.proposal.plan.weeks);
    assert.equal(data.get('wpb:v1'),completedRaw);
    assert.equal(next.activationBlocked,true);
    const corrupt=structuredClone(history);delete corrupt[0].issuedRoster;
    data.set('wpb:v1',JSON.stringify({...blob,history:corrupt}));
    const bad=await reviewLegacyLibraryInventory(storage,{ownership});
    assert.equal((await reviewLegacyContinuousTransfer(storage,{...options,inventoryFingerprint:bad.inventoryFingerprint})).reason,
        'ENDLESS_RECOVERY_ROTATION_NOT_VERIFIED');
});

// Actual saved pair through continuous-source review, not a newly authored plan.
test('a generated legacy program with an explicitly saved compatible pair retains reviewed sequential execution in continuous transfer',async()=>{
    const {reviewLegacyContinuousTransfer,reviewInitialContinuousSource}=await import('./legacy-continuous-transfer.mjs');
    const {continuousPreset}=await import('./continuous-policy.mjs');
    let fixture=null;
    for(let seed=7010;seed<7022&&!fixture;seed++){
        const built=generateNextProgramForShell({legacyExercises:EXERCISES,seed,
            config:{...config,goal:'hypertrophy',weeks:2,deload:true,endless:true,progressionStyle:'double',noSupersets:true,noBodyweight:true},
            makeId:ids('paired-guided-'+seed)});
        const program=built.program,projected=structuredClone(program);projected.config.endless=false;
        const before=await captureLegacyProgram({program:projected,legacyExercises:EXERCISES,history:[]});
        assert.equal(before.status,'legacy_capture_ready',JSON.stringify(before.reason));
        outer:for(const s of before.packet.weeks[0].sessions)for(let i=0;i<s.exercises.length-1;i++){
            const rows=s.exercises.slice(i,i+2).map(e=>({slotId:e.slotId,exerciseId:e.exerciseId,sets:e.sets,
                restSeconds:e.projectedPrescription.prescription.restSeconds,role:e.resolvedCell.role,
                protected:e.protected,technique:e.resolvedCell.tech,effortProfile:e.resolvedCell.effortProfile,supersetGroup:s.dayId+':pair:'+i}));
            if(reviewLegacyPairs({session:{dayId:s.dayId,rows},catalog:EXERCISE_MAP,transitionSeconds:10,authorized:true}).status!=='legacy_pairs_ready')continue;
            program.config.noSupersets=false;program.nextEngine.request.restrictions.allowSupersets=true;
            program.ss={[s.dayId+':'+i]:true};
            const first=program.nextWeekPrescriptions?.[s.dayId+':0']?.[2];
            if(first&&Object.hasOwn(first,'supersetLinks'))first.supersetLinks=[i];
            fixture={program,dayId:s.dayId,slots:rows.map(e=>e.slotId),sets:rows.map(e=>e.sets)};break outer;
        }
    }
    assert.ok(fixture,'guided source needs an adjacent saved pair');
    const {program,dayId,slots,sets}=fixture;
    const raw=JSON.stringify({v:STORE_VERSION,savedAt:1000,saved:[program],cycles:[],history:[],custom:[],drafts:{},pinnedId:program.id,unit:'lb'});
    const storage={getItem:k=>k==='wpb:v1'?raw:null,setItem(){throw Error('Original source is read-only');}};
    const ownership={require(){},writable:()=>true};
    const inventory=await reviewLegacyLibraryInventory(storage,{ownership});
    const options={ownership,baseCatalog:EXERCISES,inventoryFingerprint:inventory.inventoryFingerprint,
        kind:'program',sourceId:program.id,newPlanId:'paired-guided-reviewed',targetPolicyVersion:'rewrite-v1',
        currentWeekMode:'include_unstarted',engineRirResolution:'upper',includeWarmups:true,
        manualRirMode:'preserve_range',effortProfileMode:'reviewed_profile',techniqueMigrationMode:'reviewed_replacement',
        configuration:continuousPreset('guided',{volume:true,phase:true,exercises:true,deload:true}).configuration,pairMigrationMode:'reviewed_sequential'};
    const result=await reviewLegacyContinuousTransfer(storage,options);
    assert.equal(result.status,'legacy_continuous_transfer_review',JSON.stringify({reason:result.reason,detail:result.detail}));
    const session=result.proposal.plan.weeks[0].sessions.find(s=>s.dayId===dayId);
    const group=session.executionGroups.find(g=>g.optionIds.every((id,i)=>id===slots[i]));
    assert.equal(group.kind,'ordered_sequence');assert.equal(group.schedule,null);
    assert.deepEqual(slots.map(id=>session.exercises.find(e=>e.slotId===id).sets),sets);
    const summary=await reviewInitialContinuousSource(storage,options);
    assert.equal(summary.status,'initial_continuous_source_review',JSON.stringify({reason:summary.reason,detail:summary.detail}));
    assert.equal(summary.mayWrite,false);assert.equal(summary.activationBlocked,true);
    assert.equal((await reviewLegacyContinuousTransfer(storage,{...options,pairMigrationMode:'invalid'})).reason,'EXACT_CONTINUOUS_TRANSFER_INTENT_REQUIRED');
    assert.equal(storage.getItem('wpb:v1'),raw);
    console.log('GUIDED_SEQUENTIAL_SOURCE_REVIEW',JSON.stringify({slots,sets,kind:group.kind,sourceUnchanged:true,activationBlocked:true,renewalBaseline:result.proposal.renewalConstraintReview.status}));
    const {ownership:unusedOwner,baseCatalog:unusedCatalog,inventoryFingerprint:unusedFingerprint,...intent}=options;
    const requests=[{...intent,disposition:'migrate_continuous_rehearsal',acceptInactiveSourceArchive:true}];
    const empty={revision:0,plans:[],history:[],activeWorkout:null};
    let stored=structuredClone(empty);
    const db={read:async()=>structuredClone(stored),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==stored.revision||expected.fingerprint!==await fingerprint(stored))return false;
        stored=JSON.parse(JSON.stringify(next));return true;
    }};
    const stageOptions={ownership,inventory,baseCatalog:EXERCISES,requests};
    const staged=await reviewLibraryStage(stored,storage,stageOptions);
    assert.equal(staged.status,'library_stage_review',JSON.stringify({reason:staged.reason,detail:staged.detail}));
    const committed=await commitLibraryStage(db,storage,{...stageOptions,review:staged,
        approval:{accepted:true,fingerprint:staged.approvalFingerprint},operationId:'paired-guided-archive'});
    assert.equal(committed.status,'library_stage_committed',JSON.stringify(committed.reason));
    const {commitReviewedLibraryMaterialization,verifyLibraryMaterialization}=await import('./legacy-library-stage.mjs');
    const materialize={ownership,baseCatalog:EXERCISES,requests,today:'2026-12-01',
        calendarChoices:[{planId:options.newPlanId,mode:'flexible'}]};
    const cutover=await reviewLibraryCutoverContinuity(stored,storage,materialize);
    assert.equal(cutover.status,'library_cutover_continuity_review',JSON.stringify({reason:cutover.reason,detail:cutover.detail}));
    const materialized=await commitReviewedLibraryMaterialization(db,storage,{...materialize,review:cutover,
        approval:{accepted:true,fingerprint:cutover.reviewFingerprint},operationId:'paired-guided-materialize'});
    assert.equal(materialized.status,'library_materialized',JSON.stringify({reason:materialized.reason,detail:materialized.detail}));
    assert.equal(await verifyLibraryMaterialization(stored),true);
    const sourceWeeks=structuredClone(stored.plans[0].weeks);
    const completed=await completeDetachedSourceRound(stored,'2026-12-01','paired-guided',db);
    assert.deepEqual(completed.workspace,stored);
    const snapshots=stored.finishedWorkouts.filter(s=>s.executionGroups?.some(g=>g.kind==='ordered_sequence'));
    assert.ok(snapshots.length>0,'actual migrated group must issue');
    for(const snapshot of snapshots){
        const replay=restoreWorkout(JSON.parse(JSON.stringify(snapshot)));
        assert.equal(replay.status,'session_ready');assert.deepEqual(replay.state,snapshot);
        for(const g of snapshot.executionGroups){
            const actual=snapshot.events.filter(e=>e.type==='complete'&&g.rowIds.includes(e.rowId)).map(e=>e.rowId);
            assert.deepEqual(actual,g.rowIds);
        }
    }
    const {EXERCISES:canonical}=await import('../modules/next-engine/exercise-db.js');
    const controller=createBrowserTrainingController(db);
    const receiptHash=await fingerprint(stored.coachingReceipts),snapshotHash=await fingerprint(stored.finishedWorkouts);
    const renew=await controller.reviewLegacyContinuousRenewal({planId:options.newPlanId,expectedWorkspaceRevision:stored.revision,
        asOf:completed.asOf,blockId:'paired-guided-restoration'},canonical);
    assert.equal(renew.status,'renewal_review_ready',JSON.stringify({reason:renew.reason,detail:renew.detail}).slice(0,16000));
    const reviewedWeek=renew.review.proposal.plan.weeks.at(-1),productive=sourceWeeks.at(-2);
    assert.equal(reviewedWeek.audit.workingSets,productive.audit.workingSets);
    assert.deepEqual(reviewedWeek.sessions.map(s=>s.executionGroups??[]),productive.sessions.map(s=>s.executionGroups??[]));
    const accepted=await controller.acceptPlan(renew.review,{accepted:true,fingerprint:renew.review.approvalFingerprint},'paired-guided-renewal');
    assert.equal(accepted.status,'transaction_committed',JSON.stringify({reason:accepted.reason,detail:accepted.detail}));
    assert.equal(await fingerprint(stored.coachingReceipts),receiptHash);
    assert.equal(await fingerprint(stored.finishedWorkouts),snapshotHash);
    assert.equal(await verifyLibraryMaterialization(stored),true);
    const password='paired guided local test passphrase',backup=await createEncryptedWorkspaceBackup(stored,password);
    assert.equal(backup.status,'encrypted_backup_ready',JSON.stringify({reason:backup.reason,detail:backup.detail}));
    let restored=structuredClone(empty);
    const restoreDb={read:async()=>structuredClone(restored),compareAndSwapRestore:async(expected,next)=>{
        if(expected.revision!==restored.revision||expected.fingerprint!==await fingerprint(restored))return false;
        restored=JSON.parse(JSON.stringify(next));return true;
    }};
    const review=await reviewWorkspaceRestore(restored,backup.backup,password);
    assert.equal(review.status,'workspace_restore_review',JSON.stringify({reason:review.reason,detail:review.detail}));
    const safety=await createEncryptedWorkspaceBackup(restored,password);
    const reopened=await restoreWorkspaceBackup(restoreDb,{backup:backup.backup,password,review,
        approval:{accepted:true,fingerprint:review.approvalFingerprint},safetyPassword:password,safetyBackup:safety.backup});
    assert.equal(reopened.status,'workspace_restored',JSON.stringify({reason:reopened.reason,detail:reopened.detail}));
    assert.deepEqual(restored.plans,stored.plans);
    assert.equal(await fingerprint(restored.finishedWorkouts),snapshotHash);
    assert.equal(await fingerprint(restored.coachingReceipts),receiptHash);
    assert.equal(await verifyLibraryMaterialization(restored),true);
    assert.equal(storage.getItem('wpb:v1'),raw);
    console.log('GUIDED_PAIRED_MATERIALIZED_RENEWAL_BACKUP',JSON.stringify({workouts:completed.sessionCount,pairedWorkouts:snapshots.length,
        receipts:stored.coachingReceipts.length,restoredSets:reviewedWeek.audit.workingSets,sourceUnchanged:true,encryptedRestore:true,activationBlocked:true}));
});

test('actual paired queued renewal preserves authored sequential group and source receipts',async()=>{
    const {reviewLegacyContinuousTransfer}=await import('./legacy-continuous-transfer.mjs');
    const {continuousPreset}=await import('./continuous-policy.mjs');
    const {autoCoachNextRoundSettings,queueAutoCoachNextRoundSettings}=await import('../modules/engine-api.js');
    const built=generateNextCycleForShell({legacyExercises:EXERCISES,seed:7010,templateId:'auto_coach',
        config:{...config,goal:'hypertrophy',split:'ulppl',days:5,session:'s120',equipment:[...config.equipment,'inclinebench'],
            noSupersets:true,noBodyweight:true,progressionStyle:'double'},
        adaptTrainingSplit:false,makeId:ids('paired-queue')});
    const originalSettings=autoCoachNextRoundSettings(built.cycle);
    const cycle=queueAutoCoachNextRoundSettings(built.cycle,{...originalSettings},EXERCISES);
    assert.ok(cycle.nextEngineCycle.pendingPreferences);
    let raw;
    const serialize=()=>JSON.stringify({v:STORE_VERSION,savedAt:1000,saved:built.blocks,cycles:[cycle],
        history:[],custom:[],drafts:{},pinnedId:built.blocks[0].id,unit:'lb'});
    raw=serialize();
    const storage={getItem:k=>k==='wpb:v1'?raw:null,setItem(){throw Error('Original source is read-only');}};
    const ownership={require(){},writable:()=>true};
    const choices={split:'ulppl',volumeApproach:'balanced',strengthStyle:'straight_curve',allowTricepsOnLower:true,
        phases:[{phase:'hypertrophy_accumulation',weeks:4}],anchors:[]};
    let inventory=await reviewLegacyLibraryInventory(storage,{ownership});
    const options={ownership,baseCatalog:EXERCISES,inventoryFingerprint:inventory.inventoryFingerprint,
        kind:'cycle',sourceId:cycle.id,newPlanId:'paired-queued-round',targetPolicyVersion:'rewrite-v1',
        currentWeekMode:'include_unstarted',engineRirResolution:'upper',includeWarmups:false,
        manualRirMode:'preserve_range',effortProfileMode:'reviewed_profile',techniqueMigrationMode:'reviewed_replacement',
        configuration:continuousPreset('auto_coach',{split:false,frequency:false}).configuration,
        queuedRenewalChoices:choices,pairMigrationMode:'reviewed_sequential'};
    const before=await reviewLegacyContinuousTransfer(storage,options);
    assert.equal(before.status,'legacy_continuous_transfer_review',JSON.stringify({reason:before.reason,detail:before.detail}));
    assert.equal(before.proposal.queuedRenewalReview.status,'queued_renewal_review',JSON.stringify(before.proposal.queuedRenewalReview.reason));
    const baseline=before.proposal.plan.weeks.findLast(w=>!['peak','recovery'].includes(w.phase));
    const mapping=before.proposal.mapping.find(m=>m.weekId===baseline.id),program=built.blocks.find(p=>p.id===mapping.legacyProgramId);
    assert.ok(program);
    const queue=before.proposal.queuedRenewalReview;
    const {planAutomaticCycle}=await import('./automatic-intent.mjs');
    const {EXERCISES:canonical}=await import('../modules/next-engine/exercise-db.js');
    const sourceCapture=await captureLegacyProgram({program,legacyExercises:EXERCISES,history:[]});
    assert.equal(sourceCapture.status,'legacy_capture_ready',JSON.stringify(sourceCapture.reason));
    const sourceWeek=sourceCapture.packet.weeks.find(w=>w.weekIndex===mapping.legacyWeekIndex)??sourceCapture.packet.weeks[mapping.legacyWeekIndex-1];
    let selected;const rejected=[];
    outer:for(const s of sourceWeek.sessions)for(let i=0;i<s.exercises.length-1;i++){
        const rows=s.exercises.slice(i,i+2);
        if(rows.some(e=>e.protected||e.resolvedCell.tech||e.resolvedCell.effortProfile||e.sets<2||
            e.resolvedCell.role!=='hypertrophy_isolation'||!['double','dynamic','linear'].includes(e.resolvedCell.progressionStyle)))continue;
        // Do not require the unconstrained fresh recipe to coincidentally
        // have selected both members at their old counts. Exercise the
        // actual constructive reservation and independent destination audit.
        const predecessor=structuredClone(baseline),day=predecessor.sessions.find(d=>d.dayId===s.dayId);
        const slots=rows.map(e=>e.slotId);
        if(!day||!slots.every(id=>day.exercises.some(e=>e.slotId===id)))continue;
        day.executionGroups=[{id:s.dayId+':pair:'+i,kind:'ordered_sequence',dayId:s.dayId,optionIds:slots,schedule:null}];
        const trial=planAutomaticCycle({...queue.construction.input,catalog:canonical,predecessorWeek:predecessor,carryPairPredecessor:true},
            {allowConstrainedReview:false});
        if(trial.status!=='cycle_constructed_for_review'){rejected.push({members:rows.map(e=>[e.exerciseId,e.sets]),reason:trial.reason,detail:trial.detail?.reason??trial.detail?.reserved??trial.detail});continue;}
        if(!trial.proposal.weeks.every(w=>w.sessions.find(d=>d.dayId===s.dayId)?.executionGroups?.some(g=>JSON.stringify(g.optionIds)===JSON.stringify(slots))))continue;
        selected={s,i,rows};break outer;
    }
    assert.ok(selected,'same-topology queue fixture needs an audited paired destination: '+JSON.stringify(rejected));
    const {s,i,rows}=selected,slots=rows.map(e=>e.slotId);
    program.config.noSupersets=false;program.nextEngine.request.restrictions.allowSupersets=true;
    program.ss={[s.dayId+':'+i]:true};
    const cell=program.nextWeekPrescriptions?.[s.dayId+':0']?.[mapping.legacyWeekIndex];
    if(cell&&Object.hasOwn(cell,'supersetLinks'))cell.supersetLinks=[i];
    raw=serialize();inventory=await reviewLegacyLibraryInventory(storage,{ownership});
    options.inventoryFingerprint=inventory.inventoryFingerprint;
    const translated=await reviewLegacyContinuousTransfer(storage,options);
    assert.equal(translated.status,'legacy_continuous_transfer_review',JSON.stringify({reason:translated.reason,detail:translated.detail}));
    const productive=translated.proposal.plan.weeks.findLast(w=>!['peak','recovery'].includes(w.phase));
    const group=productive.sessions.find(d=>d.dayId===s.dayId).executionGroups?.find(g=>JSON.stringify(g.optionIds)===JSON.stringify(slots));
    assert.ok(group,'saved productive pair must be captured');
    const {ownership:unusedOwner,baseCatalog:unusedCatalog,inventoryFingerprint:unusedFingerprint,...intent}=options;
    const requests=[{...intent,disposition:'migrate_continuous_rehearsal',acceptInactiveSourceArchive:true}];
    let stored={revision:0,plans:[],history:[],activeWorkout:null,coachingReceipts:[],finishedWorkouts:[]};
    const db={read:async()=>structuredClone(stored),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==stored.revision||expected.fingerprint!==await fingerprint(stored))return false;
        stored=JSON.parse(JSON.stringify(next));return true;
    }};
    const stageOptions={ownership,inventory,baseCatalog:EXERCISES,requests};
    const staged=await reviewLibraryStage(stored,storage,stageOptions);
    assert.equal(staged.status,'library_stage_review',JSON.stringify({reason:staged.reason,detail:staged.detail}));
    assert.equal((await commitLibraryStage(db,storage,{...stageOptions,review:staged,
        approval:{accepted:true,fingerprint:staged.approvalFingerprint},operationId:'paired-queue-archive'})).status,'library_stage_committed');
    const {commitReviewedLibraryMaterialization,verifyLibraryMaterialization}=await import('./legacy-library-stage.mjs');
    const materialize={ownership,baseCatalog:EXERCISES,requests,today:'2026-12-01',calendarChoices:[{planId:options.newPlanId,mode:'flexible'}]};
    const cutover=await reviewLibraryCutoverContinuity(stored,storage,materialize);
    assert.equal(cutover.status,'library_cutover_continuity_review',JSON.stringify({reason:cutover.reason,detail:cutover.detail}));
    const materialized=await commitReviewedLibraryMaterialization(db,storage,{...materialize,review:cutover,
        approval:{accepted:true,fingerprint:cutover.reviewFingerprint},operationId:'paired-queue-materialize'});
    assert.equal(materialized.status,'library_materialized',JSON.stringify({reason:materialized.reason,detail:materialized.detail}));
    const completed=await completeDetachedSourceRound(stored,'2026-12-01','paired-queue',db);
    const snapshots=stored.finishedWorkouts.filter(w=>w.executionGroups?.length);
    assert.ok(snapshots.length);
    const historyHash=await fingerprint(stored.finishedWorkouts),receiptHash=await fingerprint(stored.coachingReceipts),sourceWeeks=structuredClone(stored.plans[0].weeks);
    const controller=createBrowserTrainingController(db);
    const review=await controller.reviewPlan({operation:'advance_legacy_queued_round',sourcePlanId:options.newPlanId,
        expectedWorkspaceRevision:stored.revision,expectedPlanRevision:stored.plans[0].revision,
        targetPolicyVersion:stored.plans[0].policyVersion,asOf:completed.asOf,userDirectedChanges:[]});
    assert.equal(review.status,'operation_review',JSON.stringify({reason:review.reason,detail:review.detail}).slice(0,20000));
    const tr=review.proposal.transition,appended=review.proposal.plan.weeks.slice(sourceWeeks.length);
    assert.equal(appended.length,4);
    for(const week of appended){const d=week.sessions.find(d=>d.dayId===s.dayId),g=d.executionGroups.find(g=>g.id===group.id);
        assert.equal(g.kind,'ordered_sequence');assert.equal(g.schedule,null);assert.deepEqual(g.optionIds,slots);
        assert.deepEqual(slots.map(id=>d.exercises.find(e=>e.slotId===id).sets),rows.map(e=>e.sets));assert.equal(week.audit.status,'pass');}
    const approval={accepted:true,fingerprint:review.approvalFingerprint,queuedPreferenceFingerprint:tr.preferenceFingerprint,
        queuedDoseLossFingerprint:tr.doseLossFingerprint};
    assert.equal((await controller.acceptPlan(review,{...approval,queuedDoseLossFingerprint:undefined},'paired-queue-advance')).reason,
        'EXACT_QUEUED_PREFERENCE_AND_DOSE_CONSENT_REQUIRED');
    assert.equal((await controller.acceptPlan(review,approval,'paired-queue-advance')).status,'transaction_committed');
    assert.equal(await fingerprint(stored.finishedWorkouts),historyHash);assert.equal(await fingerprint(stored.coachingReceipts),receiptHash);
    assert.deepEqual(stored.plans[0].weeks.slice(0,sourceWeeks.length),sourceWeeks);
    assert.equal(await verifyLibraryMaterialization(stored),true);assert.equal(storage.getItem('wpb:v1'),raw);
    const {restoreSavedConstruction,reviewPlanOperation,applyPlanOperation}=await import('./plan-operations.mjs');
    const persisted=await db.read(),p=persisted.plans[0],recipe=await restoreSavedConstruction(p,canonical);
    assert.equal(recipe.status,'saved_construction_ready',JSON.stringify(recipe.reason));
    const reconstruction=[];
    for(const operation of ['optimize','refresh','restart','duplicate']){
        const copy=['restart','duplicate'].includes(operation);
        const q={operation,sourcePlanId:p.id,expectedWorkspaceRevision:persisted.revision,
            expectedPlanRevision:p.revision,targetPolicyVersion:p.policyVersion,construction:recipe.construction,
            recordConstructionRecipe:true,retentionMode:'constructive',
            ...(copy?{newPlanId:'paired-queued-'+operation,calendar:{mode:'flexible'}}:{scopeWeekIds:p.weeks.filter(w=>w.status==='planned').map(w=>w.id)})};
        const rebuilt=await reviewPlanOperation(persisted,q);
        assert.ok(['operation_review','operation_unchanged'].includes(rebuilt.status),JSON.stringify({operation,reason:rebuilt.reason,detail:rebuilt.detail}).slice(0,18000));
        assert.ok(!copy||rebuilt.status==='operation_review');
        const next=rebuilt.proposal?.plan??p;
        if(copy){
            assert.deepEqual(next.weeks.slice(0,sourceWeeks.length).map(w=>w.sessions),sourceWeeks.map(w=>w.sessions));
            assert.ok(next.weeks.every(w=>w.status==='planned'));
        }else assert.deepEqual(next.weeks.slice(0,sourceWeeks.length),sourceWeeks);
        for(const w of next.weeks.slice(sourceWeeks.length)){
            const d=w.sessions.find(d=>d.dayId===s.dayId),g=d.executionGroups.find(g=>g.id===group.id);
            assert.deepEqual(g.optionIds,slots);assert.equal(g.kind,'ordered_sequence');assert.equal(g.schedule,null);
            assert.deepEqual(slots.map(id=>d.exercises.find(e=>e.slotId===id).sets),rows.map(e=>e.sets));
        }
        if(rebuilt.status==='operation_review'){
            const accepted=await applyPlanOperation(persisted,rebuilt,{accepted:true,fingerprint:rebuilt.approvalFingerprint});
            assert.equal(accepted.status,'operation_applied_for_persistence',JSON.stringify({operation,reason:accepted.reason,detail:accepted.detail}));
            assert.equal(await fingerprint(accepted.workspace.finishedWorkouts),historyHash);
            assert.equal(await fingerprint(accepted.workspace.coachingReceipts),receiptHash);
        }
        reconstruction.push({operation,status:rebuilt.status});
    }
    console.log('RENEWED_PAIR_RECIPE_RECONCILIATION',JSON.stringify({operations:reconstruction,historicalWeeks:sourceWeeks.length,renewedWeeks:appended.length,sourceUnchanged:true}));
    const nextDate=new Date(completed.asOf).toISOString().slice(0,10);
    const renewed=await completeDetachedSourceRound(stored,nextDate,'paired-queue',db);
    const newSnapshots=stored.finishedWorkouts.slice(completed.sessionCount).filter(w=>w.executionGroups?.length);
    assert.equal(newSnapshots.length,4);
    for(const snapshot of newSnapshots){const g=snapshot.executionGroups[0];
        assert.deepEqual(snapshot.events.filter(e=>e.type==='complete'&&g.rowIds.includes(e.rowId)).map(e=>e.rowId),g.rowIds);
        assert.deepEqual(restoreWorkout(JSON.parse(JSON.stringify(snapshot))).state,snapshot);}
    console.log('ACTUAL_PAIRED_QUEUED_RENEWAL',JSON.stringify({sourceWorkouts:completed.sessionCount,sourcePaired:snapshots.length,
        renewedWorkouts:renewed.sessionCount,renewedPaired:newSnapshots.length,sets:appended.map(w=>w.audit.workingSets),sourceUnchanged:true,exactConsent:true,coldReplay:true}));
});

test('disposable legacy copy preflight verifies exact bytes, exposes only counts and refuses changed copies',async()=>{
    const {mkdtempSync,writeFileSync,readFileSync,rmSync,symlinkSync}=await import('node:fs');
    const {tmpdir}=await import('node:os');
    const {join}=await import('node:path');
    const {createHash}=await import('node:crypto');
    const {spawnSync}=await import('node:child_process');
    const {current}=await ordinaryFixture(7011),program=structuredClone(current.program);
    program.name='private-synthetic-program-marker';
    const raw=JSON.stringify({v:STORE_VERSION,savedAt:1000,saved:[program],cycles:[],history:[],custom:[],drafts:{},
        pinnedId:program.id,unit:'lb',warmupCard:false,restScale:1});
    const hash=createHash('sha256').update(raw).digest('hex'),dir=mkdtempSync(join(tmpdir(),'iron-legacy-copy-'));
    const path=join(dir,'copy.json');
    const run=(digest,live='--no-live')=>spawnSync(process.execPath,['release-candidate/audit-disposable-legacy-copy.mjs',
        path,digest,live],{encoding:'utf8',timeout:60000});
    try{
        writeFileSync(path,raw,{flag:'wx'});
        const ok=run(hash);assert.equal(ok.status,0,ok.stderr);
        const report=JSON.parse(ok.stdout);
        assert.equal(report.status,'disposable_legacy_copy_reviewed');
        assert.deepEqual(report.sourceCounts,{program:1,cycle:0});
        assert.equal(report.history.total,0);assert.equal(report.mayWrite,false);assert.equal(report.activationBlocked,true);
        assert.equal(report.liveSnapshotSupplied,false);
        assert.match(report.sourceFingerprint,/^[a-f0-9]{64}$/);assert.match(report.inventoryFingerprint,/^[a-f0-9]{64}$/);
        assert.ok(!ok.stdout.includes(program.name));assert.ok(!ok.stdout.includes(program.id));
        assert.equal(readFileSync(path,'utf8'),raw);
        const bad=run('0'.repeat(64));assert.equal(bad.status,1);
        assert.equal(JSON.parse(bad.stderr).reason,'APPROVED_COPY_DIGEST_MISMATCH');assert.equal(bad.stdout,'');
        const missing=run(hash,'not-an-approved-live-copy');assert.equal(missing.status,1);
        assert.equal(JSON.parse(missing.stderr).reason,'EXACT_LIVE_COPY_OR_EXPLICIT_ABSENCE_REQUIRED');
        assert.equal(readFileSync(path,'utf8'),raw);
        const alias=join(dir,'alias.json');symlinkSync(path,alias);
        const linked=spawnSync(process.execPath,['release-candidate/audit-disposable-legacy-copy.mjs',alias,hash,'--no-live'],
            {encoding:'utf8',timeout:60000});
        assert.equal(linked.status,1);assert.equal(JSON.parse(linked.stderr).reason,'DISPOSABLE_COPY_OUTSIDE_REPOSITORY_REQUIRED');
        assert.equal(linked.stdout,'');assert.equal(readFileSync(path,'utf8'),raw);
        console.log('IRON_DISPOSABLE_LEGACY_COPY_AUDIT',JSON.stringify({exactBytes:true,aggregateOnly:true,changedRefused:true,liveChoiceRequired:true,symlinkRefused:true,sourceUnchanged:true}));
    }finally{rmSync(dir,{recursive:true,force:true});}
});
