// Development-only actual standalone-removal journeys. Existing tests use
// these exact setup, review and execution paths; no receipt rows fabricated.
import assert from 'node:assert/strict';
import {createBrowserTrainingController} from '../browser-training-controller.mjs';
import {startScheduledWorkout,applyScheduledWorkoutEvent} from '../scheduled-workout.mjs';
import {restoreWorkout,workoutReceipts} from '../session-runtime.mjs';
import {initializeCalendar,calendarToday} from '../training-calendar.mjs';
import {fingerprint} from '../plan-operations.mjs';
import {EXERCISES} from '../../modules/next-engine/exercise-db.js';

const exercise=(slotId,exerciseId)=>({slotId,exerciseId,sets:3,activeSeconds:35,setupSeconds:45,
    prescription:{role:'hypertrophy_isolation',reps:[8,12],rir:2,restSeconds:90,progressionMethod:'double'}});
const week=n=>({id:'p:week:'+n,absoluteWeek:n,weekInBlock:n,blockId:'h',phase:'hypertrophy_accumulation',
    status:'planned',protectedSlotIds:[],sessions:[
        {dayId:'upper',exercises:[exercise('upper:curl','db_curl')]},
        {dayId:'lower',exercises:[exercise('lower:curl','seated_leg_curl')]}]});
function setup(strict=false){
    const p={id:'p',revision:1,policyVersion:'v1',preferences:{},weeks:[week(1),week(2)]};
    p.calendar=initializeCalendar(p,strict?{anchorDate:'2026-12-01',patterns:[{dayId:'upper',offset:0},{dayId:'lower',offset:2}]}:{}).calendar;
    return {revision:0,plans:[p],history:[{id:'old-actual'}]};
}
function startReq(w,today='2026-12-01',id='workout-1'){
    const p=w.plans[0],v=calendarToday(p,today),s=p.weeks.find(w=>w.id===v.next.weekId).sessions.find(s=>s.dayId===v.next.dayId);
    return {expectedWorkspaceRevision:w.revision,expectedPlanRevision:p.revision,planId:p.id,
        workoutId:id,sessionId:v.next.id,today,issuedAt:Date.parse(today+'T15:00:00Z'),
        equipment:s.exercises.map(e=>({slotId:e.slotId,gymId:'g',equipmentInstanceId:'machine-a',
            attachmentId:'none',inventory:{kind:'grid',unit:'lb',minimum:20,maximum:100,increment:2.5},calibrationLoad:40}))};
}
function event(w,type,more={}){
    const s=w.activeWorkout;
    return {expectedWorkspaceRevision:w.revision,today:s.issuance.issuedAt?new Date(s.issuance.issuedAt).toISOString().slice(0,10):'2026-12-01',
        event:{id:s.workoutId+':'+(s.revision+1),workoutId:s.workoutId,type,expectedRevision:s.revision,
            at:s.lastEventAt+1000,...more}};
}
function complete(w){
    for(const row of w.activeWorkout.rows){
        const r=applyScheduledWorkoutEvent(w,event(w,'complete',{rowId:row.id,
            actual:{load:row.issuedTarget.load,reps:12,rir:2,unit:'lb'}}));
        assert.equal(r.status,'training_ready',JSON.stringify(r));w=r.workspace;
    }
    const finish=event(w,'finish'),r=applyScheduledWorkoutEvent(w,finish);
    assert.equal(r.status,'training_ready',JSON.stringify(r));
    return {result:r,finish};
}

export const REMOVAL_SCENARIOS=['removal_detached','removal_fresh','removal_fresh_planned','removal_partial','removal_completed'];
async function snapshot(workspace,scenario,stage,targetWorkoutId,removalId=null){
    const saved=structuredClone(workspace),today='2026-12-01';
    assert.equal(saved.activeWorkout??null,null);
    const target=saved.finishedWorkouts?.find(w=>w.workoutId===targetWorkoutId);
    if(stage==='removal_boundary')assert.ok(target);
    else assert.ok(!target&&removalId);
    const full='removal_'+scenario;
    const lastAt=Math.max(Date.parse(today+'T15:00Z'),...((saved.finishedWorkouts??[]).map(x=>x.finishedAt+1)),
        ...((saved.finishedWorkoutRemovalJournal??[]).map(x=>(x.removedAt??0)+1)));
    return {schemaVersion:1,synthetic:true,scenario:full,stage,today,selectedPlanId:saved.plans[0]?.id??null,
        targetWorkoutId,removalId,clock:{timebaseId:'fixture-'+full,wallMs:lastAt,elapsedMs:0},
        nextIdPrefix:'fixture-'+full+'-'+stage+'-',workspaceFingerprint:await fingerprint(saved),workspace:saved};
}
export async function runStandaloneRemovalJourney(scenario,{stopAt}={}){
    if(!REMOVAL_SCENARIOS.includes('removal_'+scenario)||stopAt!==undefined&&!['removal_boundary','removed'].includes(stopAt))
        throw Error('Unknown standalone removal fixture stage');
    if(['detached','fresh','fresh_planned'].includes(scenario))return runBasic(scenario,stopAt);
    return runEarlier(scenario,stopAt);
}
async function runBasic(scenario,stopAt){
    const fresh=scenario!=='detached',planned=scenario==='fresh_planned';
    const {createFreshAuthorityGenesis,verifyBrowserEngineAuthority}=await import('../browser-engine-authority.mjs');
    const {reviewGymRegistryUpdate,applyGymRegistryUpdate}=await import('../gym-registry.mjs');
    const {createTrainingScreenSession}=await import('../browser-training-screen.mjs');
    const {reviewFreestyleRoutine}=await import('../scheduled-workout.mjs');
    const initial=fresh?await createFreshAuthorityGenesis('synthetic-removal-genesis'):{revision:0,plans:[],history:[]},gym={id:'g',label:'Gym',active:true,equipment:['dumbbell'],
        stocks:[{id:'rack',label:'rack',inventory:{kind:'exact',unit:'lb',loads:[20,30,40,50]}}],
        movements:[{exerciseId:'db_curl',defaultId:'A',variants:[{id:'A',label:'A',active:true,stockId:'rack',attachments:['none'],defaultAttachmentId:'none'}]}]};
    const q={operationId:'freestyle-gym',expectedWorkspaceRevision:0,expectedRegistryRevision:0,defaultGymId:'g',gyms:[gym]};
    const gr=await reviewGymRegistryUpdate(initial,q);
    assert.equal(gr.status,'gym_registry_review');
    let current=(await applyGymRegistryUpdate(initial,{request:q,review:gr,approval:{accepted:true,fingerprint:gr.approvalFingerprint}})).workspace;
    let before=structuredClone(current);
    let loseResponse=false;
    const store={read:async()=>structuredClone(current),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==current.revision||expected.fingerprint!==await fingerprint(current))return false;
        current=structuredClone(next);if(loseResponse){loseResponse=false;throw Error('lost response after write');}return true;
    }};
    let elapsedMs=0,ids=0;
    const clock=()=>({wallMs:Date.parse('2026-12-01T15:00:00Z')+elapsedMs,elapsedMs,timebaseId:'freestyle-blank-weight'});
    const screen=createTrainingScreenSession(createBrowserTrainingController(store),{clock,today:()=> '2026-12-01',newId:()=> 'freestyle-blank-'+(++ids)});
    assert.equal((await screen.read()).status,'training_screen_selection_required');
    if(planned){
        const {normalizeBuilderChoices}=await import('../browser-builder-choices.mjs');
        const normalized=normalizeBuilderChoices({name:'Independent unissued program',operation:'create_program',goal:'manual',preset:'guided',
            experience:'novice',volumeApproach:'balanced',split:'full_body',count:3,minutes:120,barbellCap:2,automaticPairing:'none',
            strengthStyle:'straight_curve',allowBodyweight:false,allowTricepsOnLower:true,allowSupersets:false,includeWarmups:false,
            equipment:['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','bands'],
            musclePriorities:{},phases:[{phase:'hypertrophy_accumulation',weeks:2}],anchors:[],excludedExerciseIds:[],scheduleMode:'flexible'});
        assert.equal(normalized.status,'builder_ready',JSON.stringify(normalized));
        const created=await screen.reviewCreatePlan({...normalized,workspaceRevision:current.revision});
        assert.equal(created.status,'operation_review',JSON.stringify(created).slice(0,3000));
        assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:created.approvalFingerprint})).status,'transaction_committed');
        before=structuredClone(current);
    }
    const choices=[{exerciseId:'db_curl',gymId:'g',equipmentInstanceId:'A',attachmentId:'none',
        targets:Array.from({length:3},()=>({load:null,reps:10,rir:2,restSeconds:90,unit:'lb'}))}];
    const preview=await screen.reviewFreestyleStart({workspaceRevision:current.revision,choices});
    assert.equal(preview.status,'freestyle_issuance_review',JSON.stringify(preview).slice(0,3000));
    assert.ok(preview.state.rows.every(r=>r.issuedTarget.load===null&&r.actual===null));
    assert.deepEqual(current,before);
    const started=await screen.acceptFreestyleStart({accepted:true,review:preview});
    assert.equal(started.status,'training_ready',JSON.stringify(started).slice(0,2000));
    const first=current.activeWorkout.rows[0];
    const invalid=await screen.event({workspaceRevision:current.revision,workoutRevision:current.activeWorkout.revision,
        type:'complete',rowId:first.id,actual:{load:35,reps:10,rir:2,unit:'lb'}});
    assert.notEqual(invalid.status,'training_ready');
    for(const row of current.activeWorkout.rows){
        elapsedMs+=1000;
        const logged=await screen.event({workspaceRevision:current.revision,workoutRevision:current.activeWorkout.revision,
            type:'complete',rowId:row.id,actual:{load:30,reps:12,rir:2,unit:'lb'}});
        assert.equal(logged.status,'training_ready',JSON.stringify(logged).slice(0,2000));
    }
    elapsedMs+=1000;
    const done=await screen.event({workspaceRevision:current.revision,workoutRevision:current.activeWorkout.revision,type:'finish'});
    assert.equal(done.status,'training_ready',JSON.stringify(done).slice(0,2000));
    assert.deepEqual(current.plans,before.plans);assert.deepEqual(current.gymRegistry,before.gymRegistry);
    const finished=current.finishedWorkouts[0],replay=restoreWorkout(JSON.parse(JSON.stringify(finished)));
    assert.equal(replay.status,'session_ready');assert.deepEqual(workoutReceipts(replay.state).receipts,current.coachingReceipts);
    const args={workspaceRevision:current.revision,workoutId:finished.workoutId,workoutRevision:finished.revision};
    const saved=structuredClone(current);
    if(stopAt==='removal_boundary')return await snapshot(saved,scenario,stopAt,finished.workoutId);
    const previewRemoval=await screen.reviewFinishedWorkoutRemovalPreflight(args);
    assert.equal(previewRemoval.status,'finished_workout_removal_preflight_ready',JSON.stringify({result:previewRemoval,keys:Object.keys(current),events:finished.events.map(e=>e.type)}));
    assert.equal(previewRemoval.mayRemove,false);assert.equal(previewRemoval.mayAutoApply,false);
    assert.equal(previewRemoval.proof.independentPlannedPrograms,planned?1:0);assert.equal(previewRemoval.proof.freshAuthorityVerified,fresh);
    assert.equal(previewRemoval.proof.comparison.before.workouts,1);assert.equal(previewRemoval.proof.comparison.after.workouts,0);
    assert.equal(previewRemoval.proof.receiptsRemoved.coachingReceipts,1);
    assert.deepEqual(current,saved);
    const check=async(mutator,reason)=>{
        const candidate=structuredClone(saved);mutator(candidate);
        const c=createBrowserTrainingController({read:async()=>structuredClone(candidate),compareAndSwap:async()=>{throw Error('read-only');}});
        assert.equal((await c.reviewFinishedWorkoutRemovalPreflight({...args,asOf:clock().wallMs})).reason,reason);
    };
    await check(w=>w.coachingReceipts[0].sets[0].load=999,'REMOVAL_REPLAY_AND_RECEIPTS_REQUIRED');
    await check(w=>w.csvHistoryImports=[{unknown:true}],'REMOVAL_OTHER_EVIDENCE_REVIEW_REQUIRED');
    await check(w=>w.plans=setup().plans,'REMOVAL_PROGRAM_DEPENDENCY_REVIEW_REQUIRED');
    if(fresh)await check(w=>w.engineAuthority.integrityFingerprint='bad','REMOVAL_ENGINE_AUTHORITY_REVIEW_REQUIRED');
    await check(w=>w.activeWorkout={workoutId:'active'},'ACTIVE_WORKOUT_LOCK');
    await check(w=>w.finishedWorkouts.push({...structuredClone(finished),workoutId:'later',finishedAt:finished.finishedAt+1}),'REMOVAL_LATER_WORKOUT_DEPENDENCY');
    assert.equal((await screen.reviewFinishedWorkoutRemovalPreflight({...args,workspaceRevision:args.workspaceRevision-1})).reason,'REMOVAL_VIEW_STALE');
    assert.deepEqual(current,saved);
    const removal=await screen.reviewFinishedWorkoutRemoval(args);
    assert.equal(removal.status,'finished_workout_removal_review',JSON.stringify(removal));
    assert.equal((await screen.acceptFinishedWorkoutRemoval({accepted:false,fingerprint:removal.approvalFingerprint})).reason,'EXACT_REMOVAL_APPROVAL_REQUIRED');
    assert.equal((await screen.acceptFinishedWorkoutRemoval({accepted:true,fingerprint:'bad'})).reason,'EXACT_REMOVAL_APPROVAL_REQUIRED');
    assert.deepEqual(current,saved);
    loseResponse=true;
    const uncertain=await screen.acceptFinishedWorkoutRemoval({accepted:true,fingerprint:removal.approvalFingerprint});
    assert.equal(uncertain.reason,'PERSISTENCE_RESULT_UNKNOWN');
    assert.equal(screen.cancelFinishedWorkoutRemoval().reason,'REMOVAL_RETRY_REQUIRED');
    const removed=await screen.acceptFinishedWorkoutRemoval({accepted:true,fingerprint:removal.approvalFingerprint});
    assert.equal(removed.status,'finished_workout_removal_already_applied',JSON.stringify(removed));
    assert.equal(current.finishedWorkoutRemovalJournal.length,1);
    assert.equal(current.finishedWorkouts.length,0);assert.equal(current.coachingReceipts.length,0);
    assert.deepEqual(current.gymRegistry,saved.gymRegistry);
    assert.deepEqual(current.plans,saved.plans);assert.deepEqual(current.operationJournal,saved.operationJournal);
    assert.deepEqual(current.engineAuthority,saved.engineAuthority);assert.equal(await verifyBrowserEngineAuthority(current),true);
    const {reservedRemovedWorkoutIds,verifyFinishedWorkoutRemovalJournal}=await import('../finished-workout-removal-journal.mjs');
    assert.equal(reservedRemovedWorkoutIds(current).has(finished.workoutId),true);
    assert.equal(await verifyFinishedWorkoutRemovalJournal(current),true);
    if(stopAt==='removed')return await snapshot(current,scenario,stopAt,finished.workoutId,removed.receipt.operationId);
    const {reviewFreestyleIssuance,startScheduledWorkout}=await import('../scheduled-workout.mjs');
    assert.equal(reviewFreestyleIssuance(current,{...preview.request,expectedWorkspaceRevision:current.revision}).reason,'WORKOUT_ID_ALREADY_USED');
    assert.equal(startScheduledWorkout(current,{expectedWorkspaceRevision:current.revision,workoutId:finished.workoutId,today:'2026-12-01',issuedAt:clock().wallMs}).reason,'WORKOUT_ID_ALREADY_USED');
    const {reviewCsvHistoryImport}=await import('../csv-history-import.mjs');
    const csv='date,workout,program,exercise,set,kind,status,load,unit,reps,rir,rpe_source\r\n'+
        '2026-12-01,'+finished.workoutId+',Freestyle,Curl,1,working,performed,30,lb,12,2,reported\r\n';
    const duplicate=await reviewCsvHistoryImport(current,{workspaceRevision:current.revision,csv});
    assert.equal(duplicate.status,'csv_history_import_unchanged',JSON.stringify(duplicate));
    const {createEncryptedWorkspaceBackup,verifyEncryptedWorkspaceBackup,reviewWorkspaceRestore,restoreWorkspaceBackup}=await import('../workspace-backup.mjs');
    const backup=await createEncryptedWorkspaceBackup(current,'synthetic-removal-password');
    assert.equal(backup.status,'encrypted_backup_ready',JSON.stringify(backup).slice(0,500));
    assert.equal((await verifyEncryptedWorkspaceBackup(backup.backup,'synthetic-removal-password')).status,'encrypted_backup_verified');
    let destination=fresh?await createFreshAuthorityGenesis('synthetic-removal-destination'):{revision:0,plans:[],history:[]};
    const restoreStore={read:async()=>structuredClone(destination),compareAndSwapRestore:async(expected,next)=>{
        if(expected.revision!==destination.revision||expected.fingerprint!==await fingerprint(destination))return false;
        destination=structuredClone(next);return true;}};
    const safety=await createEncryptedWorkspaceBackup(destination,'synthetic-safety-password');
    const rr=await reviewWorkspaceRestore(destination,backup.backup,'synthetic-removal-password');
    assert.equal(rr.status,'workspace_restore_review',JSON.stringify(rr));
    assert.ok(rr.proposal.replacementCoverage.some(x=>x.key==='finishedWorkoutRemovalJournal'&&x.replacement===1));
    assert.equal((await restoreWorkspaceBackup(restoreStore,{backup:backup.backup,password:'synthetic-removal-password',review:rr,
        approval:{accepted:true,fingerprint:rr.approvalFingerprint},safetyBackup:safety.backup,safetyPassword:'synthetic-safety-password'})).status,'workspace_restored');
    assert.equal(destination.finishedWorkouts.length,0);assert.equal(destination.finishedWorkoutRemovalUndo,undefined);
    assert.equal(reservedRemovedWorkoutIds(destination).has(finished.workoutId),true);
    assert.equal(await verifyFinishedWorkoutRemovalJournal(destination),true);
    assert.deepEqual(destination.plans,saved.plans);assert.equal(await verifyBrowserEngineAuthority(destination),true);
    const corruptRemoval=structuredClone(current);corruptRemoval.finishedWorkoutRemovalUndo.retained.snapshot.value.rows[0].actual.load=999;
    assert.equal(await verifyFinishedWorkoutRemovalJournal(corruptRemoval),false);
    current=JSON.parse(JSON.stringify(current));
    const reopened=createTrainingScreenSession(createBrowserTrainingController(store),{clock,today:()=> '2026-12-01',newId:()=> 'freestyle-blank-'+(++ids)});
    await reopened.read();
    const removedHistory=await reopened.readFinishedWorkoutRemovals({workspaceRevision:current.revision});
    assert.equal(removedHistory.status,'finished_workout_removal_history_ready');
    assert.equal(removedHistory.entries[0].removalId,removed.receipt.operationId);
    assert.equal(removedHistory.entries[0].mayUndo,true);
    const undo=await reopened.reviewFinishedWorkoutRemovalUndo({workspaceRevision:current.revision,removalId:removed.receipt.operationId});
    assert.equal(undo.status,'finished_workout_removal_undo_review',JSON.stringify(undo));
    const stale=structuredClone(current);stale.revision++;
    const {reviewFinishedWorkoutRemovalUndo}=await import('../finished-workout-removal.mjs');
    assert.equal((await reviewFinishedWorkoutRemovalUndo(stale,{workspaceRevision:stale.revision,removalId:removed.receipt.operationId})).reason,'REMOVAL_UNDO_EXPIRED');
    assert.equal((await reopened.acceptFinishedWorkoutRemoval({accepted:true,fingerprint:undo.approvalFingerprint})).status,'finished_workout_removal_undone');
    assert.deepEqual(current.finishedWorkouts,saved.finishedWorkouts);assert.deepEqual(current.coachingReceipts,saved.coachingReceipts);
    assert.deepEqual(current.plans,saved.plans);assert.deepEqual(current.operationJournal,saved.operationJournal);
    assert.deepEqual(current.engineAuthority,saved.engineAuthority);
    assert.deepEqual(current.extensionReceipts,saved.extensionReceipts);assert.deepEqual(current.warmupReceipts,saved.warmupReceipts);
    assert.equal(reservedRemovedWorkoutIds(current).has(finished.workoutId),false);
    assert.equal(await verifyFinishedWorkoutRemovalJournal(current),true);
    const restoredHistory=await reopened.readFinishedWorkoutRemovals({workspaceRevision:current.revision});
    assert.equal(restoredHistory.entries[0].outcome,'undone');assert.equal(restoredHistory.entries[0].mayUndo,false);
    console.log('M3E_FINISHED_WORKOUT_REMOVAL_TRANSACTION',JSON.stringify({scenario,freshAuthority:fresh,independentProgram:planned,actualScreen:true,explicitConsent:true,removedFromHistory:true,
        reservedIdentity:true,actualReissueRefused:true,csvDuplicateRefused:true,encryptedBackup:true,encryptedRestore:true,lostResponseRetry:true,corruptionRefused:true,coldUndo:true,expiredUndoRefused:true,exactActualsRestored:true}));
    console.log('M3E_FINISHED_WORKOUT_REMOVAL_PREFLIGHT',JSON.stringify({actualFreestyle:true,readOnly:true,recordsRecomputed:true,
        corruptReceiptRefused:true,programRefused:true,activeRefused:true,laterRefused:true,unknownRefused:true,staleRefused:true,mayRemove:false}));
}
async function runEarlier(scenario,stopAt){
    const {createFreshAuthorityGenesis,verifyBrowserEngineAuthority}=await import('../browser-engine-authority.mjs');
    const {reviewGymRegistryUpdate,applyGymRegistryUpdate}=await import('../gym-registry.mjs');
    const {createTrainingScreenSession}=await import('../browser-training-screen.mjs');
    const {normalizeBuilderChoices}=await import('../browser-builder-choices.mjs');
    const {reviewProgramIntegrity}=await import('../program-integrity.mjs');
    let current=await createFreshAuthorityGenesis('synthetic-removal-earlier-program-'+scenario);
    let day='2026-11-01',elapsedMs=0,ids=0;
    const clock=()=>({wallMs:Date.parse(day+'T15:00Z')+elapsedMs,elapsedMs,timebaseId:'earlier-program-removal'});
    const store={read:async()=>structuredClone(current),compareAndSwap:async(expected,next)=>{
        if(expected.revision!==current.revision||expected.fingerprint!==await fingerprint(current))return false;
        current=structuredClone(next);return true;}};
    const reopen=()=>createTrainingScreenSession(createBrowserTrainingController(store),{clock,today:()=>day,newId:()=> 'earlier-removal-'+(++ids)});
    let screen=reopen();await screen.read();
    const normalized=normalizeBuilderChoices({name:'Earlier fixed native program',operation:'create_program',goal:'manual',preset:'guided',
        experience:'intermediate',volumeApproach:'balanced',split:'custom',count:3,customDayIntents:['full','full','full'],minutes:120,barbellCap:2,automaticPairing:'none',
        weeklyVolumeRamp:'flat',maximumAccessorySets:3,directSessionCaps:{chest:4,biceps:4},
        strengthStyle:'straight_curve',allowBodyweight:false,allowTricepsOnLower:true,allowSupersets:false,includeWarmups:false,
        equipment:['barbell','bench','rack','dumbbell','machine','cable','smith','inclinebench','leg_press','bands'],
        musclePriorities:{},phases:[{phase:'hypertrophy_accumulation',weeks:2}],anchors:[],excludedExerciseIds:[],scheduleMode:'flexible'});
    assert.equal(normalized.status,'builder_ready',JSON.stringify(normalized));
    const created=await screen.reviewCreatePlan({...normalized,workspaceRevision:current.revision});
    assert.equal(created.status,'operation_review',JSON.stringify(created).slice(0,4000));
    assert.equal((await screen.acceptPlanSettings({accepted:true,fingerprint:created.approvalFingerprint})).status,'transaction_committed');
    const count=scenario==='partial'?1:current.plans[0].calendar.entries.length;
    for(let i=0;i<count;i++){
        day=new Date(Date.UTC(2026,10,1+2*i)).toISOString().slice(0,10);
        const p=current.plans[0],entry=p.calendar.entries.find(e=>e.status==='planned'),week=p.weeks.find(w=>w.id===entry.weekId),session=week.sessions.find(s=>s.dayId===entry.dayId);
        const equipment=session.exercises.map(e=>({slotId:e.slotId,gymId:'g',equipmentInstanceId:'stock:'+e.exerciseId,attachmentId:'none',
            inventory:{kind:'grid',unit:'lb',minimum:5,maximum:300,increment:5},
            ...(!(current.coachingReceipts??[]).some(r=>r.identity.slotId===e.slotId&&r.identity.exerciseId===e.exerciseId)?{calibrationLoad:50}:{})}));
        const start=startScheduledWorkout(current,{expectedWorkspaceRevision:current.revision,expectedPlanRevision:p.revision,planId:p.id,
            sessionId:entry.id,workoutId:'earlier-fixed-'+i,today:day,issuedAt:clock().wallMs,equipment});
        assert.equal(start.status,'training_ready',JSON.stringify(start).slice(0,4000));
        current=complete(start.workspace).result.workspace;
    }
    assert.equal(current.plans[0].revision,1+2*count);
    assert.equal(current.plans[0].weeks[0].status,scenario==='partial'?'issued':'completed');
    const gym={id:'g',label:'Gym',active:true,equipment:['dumbbell'],stocks:[{id:'rack',label:'rack',inventory:{kind:'exact',unit:'lb',loads:[20,30,40,50]}}],
        movements:[{exerciseId:'db_curl',defaultId:'A',variants:[{id:'A',label:'A',active:true,stockId:'rack',attachments:['none'],defaultAttachmentId:'none'}]}]};
    const q={operationId:'earlier-program-removal-gym',expectedWorkspaceRevision:current.revision,expectedRegistryRevision:0,defaultGymId:'g',gyms:[gym]};
    const gr=await reviewGymRegistryUpdate(current,q);
    assert.equal(gr.status,'gym_registry_review',JSON.stringify(gr));
    const gymApplied=await applyGymRegistryUpdate(current,{request:q,review:gr,approval:{accepted:true,fingerprint:gr.approvalFingerprint}});
    assert.ok(gymApplied.workspace,JSON.stringify(gymApplied).slice(0,4000));current=gymApplied.workspace;
    day='2026-12-01';screen=reopen();await screen.read();
    const before=structuredClone(current);
    const choices=[{exerciseId:'db_curl',gymId:'g',equipmentInstanceId:'A',attachmentId:'none',
        targets:Array.from({length:3},()=>({load:null,reps:10,rir:2,restSeconds:90,unit:'lb'}))}];
    const start=await screen.reviewFreestyleStart({workspaceRevision:current.revision,choices});
    assert.equal(start.status,'freestyle_issuance_review',JSON.stringify(start).slice(0,4000));
    assert.equal((await screen.acceptFreestyleStart({accepted:true,review:start})).status,'training_ready');
    for(const row of current.activeWorkout.rows){
        elapsedMs+=1000;
        const e=await screen.event({workspaceRevision:current.revision,workoutRevision:current.activeWorkout.revision,
            type:'complete',rowId:row.id,actual:{load:30,reps:12,rir:2,unit:'lb'}});
        assert.equal(e.status,'training_ready',JSON.stringify(e).slice(0,3000));
    }
    elapsedMs+=1000;
    assert.equal((await screen.event({workspaceRevision:current.revision,workoutRevision:current.activeWorkout.revision,type:'finish'})).status,'training_ready');
    const saved=structuredClone(current),target=current.finishedWorkouts.at(-1),args={workspaceRevision:current.revision,workoutId:target.workoutId,workoutRevision:target.revision};
    if(stopAt==='removal_boundary')return await snapshot(saved,scenario,stopAt,target.workoutId);
    const check=async(mutator,reason)=>{
        const candidate=structuredClone(saved);mutator(candidate);
        const c=createBrowserTrainingController({read:async()=>structuredClone(candidate),compareAndSwap:async()=>{throw Error('read-only');}});
        const r=await c.reviewFinishedWorkoutRemovalPreflight({...args,asOf:clock().wallMs});
        assert.equal(r.reason,reason,JSON.stringify(r));
    };
    await check(w=>w.plans[0].revision++,'REMOVAL_PROGRAM_DEPENDENCY_REVIEW_REQUIRED');
    await check(w=>w.finishedWorkouts[0].issuance.planRevision='99','REMOVAL_PROGRAM_DEPENDENCY_REVIEW_REQUIRED');
    await check(w=>w.finishedWorkouts[0].finishedAt=target.issuance.issuedAt,'REMOVAL_PROGRAM_DEPENDENCY_REVIEW_REQUIRED');
    const preflight=await screen.reviewFinishedWorkoutRemovalPreflight(args);
    assert.equal(preflight.status,'finished_workout_removal_preflight_ready',JSON.stringify(preflight));
    assert.equal(preflight.proof.independentEarlierScheduledWorkouts,count);
    assert.equal(preflight.mayRemove,false);assert.deepEqual(current,saved);
    const originalIntegrity=await reviewProgramIntegrity(current,EXERCISES,{workspaceRevision:current.revision,asOf:clock().wallMs});
    assert.equal(originalIntegrity.summary.needsReview,0);assert.equal(originalIntegrity.summary.unavailable,0);
    const review=await screen.reviewFinishedWorkoutRemoval(args);
    assert.equal(review.status,'finished_workout_removal_review',JSON.stringify(review));
    assert.equal((await screen.acceptFinishedWorkoutRemoval({accepted:false,fingerprint:review.approvalFingerprint})).reason,'EXACT_REMOVAL_APPROVAL_REQUIRED');
    const removed=await screen.acceptFinishedWorkoutRemoval({accepted:true,fingerprint:review.approvalFingerprint});
    assert.equal(removed.status,'finished_workout_removed',JSON.stringify(removed));
    for(const key of ['plans','operationJournal','finishedWorkouts','coachingReceipts','warmupReceipts','extensionReceipts','engineAuthority'])
        assert.deepEqual(current[key],before[key],key);
    assert.equal(await verifyBrowserEngineAuthority(current),true);
    if(stopAt==='removed')return await snapshot(current,scenario,stopAt,target.workoutId,removed.receipt.operationId);
    current=JSON.parse(JSON.stringify(current));screen=reopen();await screen.read();
    const undo=await screen.reviewFinishedWorkoutRemovalUndo({workspaceRevision:current.revision,removalId:removed.receipt.operationId});
    assert.equal(undo.status,'finished_workout_removal_undo_review',JSON.stringify(undo));
    assert.equal((await screen.acceptFinishedWorkoutRemoval({accepted:true,fingerprint:undo.approvalFingerprint})).status,'finished_workout_removal_undone');
    for(const key of ['plans','operationJournal','finishedWorkouts','coachingReceipts','warmupReceipts','extensionReceipts','engineAuthority'])
        assert.deepEqual(current[key],saved[key],key);
    console.log('M3E_REMOVAL_INDEPENDENT_EARLIER_PROGRAM',JSON.stringify({scenario,actualScheduledWorkouts:count,exactProgramAndReceiptsPreserved:true,coldUndo:true,freshAuthorityVerified:true,unknownRevisionRefused:true,chronologyRefused:true}));
}
