import test from 'node:test';
import assert from 'node:assert/strict';
import {readTrainingProfile,reviewHistoricalBodyWeight,projectBodyWeightTrend,projectBodyMeasurementTrend,savedStrengthOptions,applyProfileEvent,commitProfileEvent,trainingProfileIndex,readArchivedExerciseGoals,archivedGoalCopyValue} from './training-profile.mjs';
import {createEncryptedWorkspaceBackup,reviewWorkspaceRestore} from './workspace-backup.mjs';
import {fingerprint} from './plan-operations.mjs';
const date=s=>Date.parse(s+'T12:00Z');
const event=(id,type,at,previousEventId,value)=>({id,type,at:date(at),previousEventId,value});
const profile=event('profile','profile','2026-11-01',null,{reference:'male',birthDate:'1990-12-02',birthEstimated:false,bodyWeightOverride:null});
const weigh=(id,at,observedAt,mass,previousEventId=null,measurementId=id)=>event(id,'weigh_in',at,previousEventId,{measurementId,observedAt:date(observedAt),mass});
const initial={revision:0,plans:[],history:[{id:'actual'}]};
test('profile journal uses explicit bodyweight units, preserves observed dates, and separates profile override from historical mass',async()=>{
    let w=structuredClone(initial);
    const apply=async e=>{const r=await applyProfileEvent(w,{expectedWorkspaceRevision:w.revision,event:e});assert.equal(r.status,'profile_event_ready',JSON.stringify(r));w=r.workspace;};
    await apply(profile);
    await apply(weigh('first','2026-11-01','2026-11-01',{value:200,unit:'lb'}));
    await apply(weigh('second','2026-11-15','2026-11-15',{value:90.718474,unit:'kg'}));
    await apply(weigh('third','2026-11-22','2026-11-22',{value:190,unit:'lb'}));
    const now=readTrainingProfile(w,date('2026-12-01'));
    assert.equal(now.age,35);assert.equal(readTrainingProfile(w,date('2026-12-02')).age,36);
    assert.equal(now.bodyWeight.value,190);
    const trend=projectBodyWeightTrend(w);
    assert.equal(trend.summary.changeAbs,-10);assert.equal(trend.summary.spanWeeks,3);assert.equal(trend.summary.weeksOfData,3);
    assert.equal(trend.summary.changePerWeek,-3.33);
    assert.equal(reviewHistoricalBodyWeight(w,{at:date('2026-11-08')}).bodyWeight.value,200);
    assert.equal(reviewHistoricalBodyWeight(w,{at:date('2026-11-09')}).reason,'HISTORICAL_WEIGH_IN_NOT_AVAILABLE');
    assert.equal(reviewHistoricalBodyWeight(w,{at:date('2026-10-31')}).reason,'HISTORICAL_WEIGH_IN_NOT_AVAILABLE');
    await apply(event('override','profile','2026-11-23','profile',{...profile.value,bodyWeightOverride:{value:195,unit:'lb'}}));
    const saved=savedStrengthOptions(w,{asOf:date('2026-12-04')});
    assert.equal(saved.options.bodyWeight.value,195);assert.equal(saved.options.age,36);
    assert.equal(saved.provenance.bodyWeightSource,'explicit_profile_override');
    assert.equal(reviewHistoricalBodyWeight(w,{at:date('2026-11-23')}).bodyWeight.value,190);
    await apply(weigh('correct','2026-11-24','2026-11-22',{value:191,unit:'lb'},'third','third'));
    assert.equal(reviewHistoricalBodyWeight(w,{at:date('2026-11-23')}).bodyWeight.value,191);
    await apply(event('remove','remove_weigh_in','2026-11-25','correct',{measurementId:'third'}));
    assert.equal(trainingProfileIndex(w.profileEvents).weights.length,2);
    await apply(weigh('new-current','2026-11-26','2026-11-26',{value:194,unit:'lb'}));
    assert.equal(readTrainingProfile(w,date('2026-12-04')).bodyWeight.value,194);
    assert.equal(readTrainingProfile(w,date('2026-12-04')).bodyWeightSource,'latest_weigh_in');
    assert.deepEqual(w.history,initial.history);
    assert.equal((await applyProfileEvent(w,{expectedWorkspaceRevision:w.revision,event:weigh('resurrect','2026-11-27','2026-11-22',{value:192,unit:'lb'},'remove','third')})).reason,'INVALID_WEIGH_IN_LINEAGE');
});
test('profile transaction is revision safe, idempotent, and encrypted restore rejects invalid history',async()=>{
    let saved=structuredClone(initial);
    const store={async read(){return structuredClone(saved);},async compareAndSwap(expected,next){
        if(expected.revision!==saved.revision||expected.fingerprint!==await fingerprint(saved)||next.revision!==saved.revision+1)return false;
        saved=structuredClone(next);return true;}};
    const q={expectedWorkspaceRevision:0,event:profile};
    assert.equal((await commitProfileEvent(store,q)).status,'profile_event_ready');
    assert.equal((await commitProfileEvent(store,q)).status,'profile_already_applied');
    assert.equal((await commitProfileEvent(store,{...q,event:{...profile,value:{...profile.value,reference:'unadjusted'}}})).reason,'PROFILE_EVENT_ID_CONFLICT');
    const first=weigh('first','2026-11-01','2026-11-01',{value:200,unit:'lb'});
    assert.equal((await commitProfileEvent(store,{expectedWorkspaceRevision:1,event:first})).status,'profile_event_ready');
    assert.equal((await commitProfileEvent(store,{expectedWorkspaceRevision:1,event:weigh('stale','2026-11-02','2026-11-02',{value:199,unit:'lb'})})).reason,'STALE_WORKSPACE');
    assert.equal((await commitProfileEvent(store,{expectedWorkspaceRevision:2,event:weigh('duplicate','2026-11-02','2026-11-01',{value:199,unit:'lb'})})).reason,'AMBIGUOUS_WEIGH_IN_TIME');
    const pass='test profile passphrase';
    const backup=await createEncryptedWorkspaceBackup(saved,pass);
    assert.equal(backup.status,'encrypted_backup_ready');assert.equal(backup.summary.bodyWeightMeasurements,1);assert.equal(backup.summary.profileConfigured,true);
    const restore=await reviewWorkspaceRestore(initial,backup.backup,pass);
    assert.equal(restore.status,'workspace_restore_review');assert.equal(restore.proposal.after.bodyWeightMeasurements,1);
    const malformed=structuredClone(saved);malformed.profileEvents[1].value.mass.unit='unknown';
    assert.equal((await createEncryptedWorkspaceBackup(malformed,pass)).reason,'INVALID_TRAINING_PROFILE_HISTORY');
});

test('body measurements preserve independent sites, dimensions, explicit units, edits and backup integrity',async()=>{
    let w=structuredClone(initial);
    const body=(id,at,observedAt,site,measurement,previousEventId=null,measurementId=id)=>
        event(id,'body_measurement',at,previousEventId,{measurementId,observedAt:date(observedAt),site,measurement});
    const request=async e=>applyProfileEvent(w,{expectedWorkspaceRevision:w.revision,event:e});
    const apply=async e=>{const r=await request(e);assert.equal(r.status,'profile_event_ready',JSON.stringify(r));w=r.workspace;};
    await apply(body('waist1','2026-11-01','2026-11-01','waist',{value:30,unit:'in'}));
    await apply(body('waist2','2026-11-15','2026-11-15','waist',{value:80,unit:'cm'}));
    await apply(body('arm1','2026-11-15','2026-11-15','left_arm',{value:35,unit:'cm'}));
    await apply(body('fat1','2026-11-15','2026-11-15','body_fat',{value:20,unit:'percent'}));
    const trend=projectBodyMeasurementTrend(w,{site:'waist'});
    assert.equal(trend.rows.length,2);assert.equal(trend.rows[0].value,76.2);
    assert.ok(Math.abs(trend.summary.change-3.8)<1e-9);assert.equal(trend.summary.elapsedDays,14);
    assert.equal(trend.missingNotInterpolated,true);
    assert.equal(projectBodyMeasurementTrend(w,{site:'body_fat',displayUnit:'cm'}).reason,'BODY_MEASUREMENT_DIMENSION_MISMATCH');
    assert.equal(projectBodyMeasurementTrend(w,{site:'body_fat',displayUnit:'percent'}).rows[0].value,20);
    assert.equal((await request(body('duplicate','2026-11-16','2026-11-15','waist',{value:82,unit:'cm'}))).reason,'AMBIGUOUS_BODY_MEASUREMENT_SCOPE');
    assert.equal((await request(body('mixed','2026-11-16','2026-11-16','waist',{value:21,unit:'percent'}))).reason,'AMBIGUOUS_BODY_MEASUREMENT_SCOPE');
    assert.equal((await request(body('wrong-site','2026-11-16','2026-11-15','chest',{value:80,unit:'cm'},'waist2','waist2'))).reason,'INVALID_BODY_MEASUREMENT');
    assert.equal((await request(body('wrong-date','2026-11-16','2026-11-16','waist',{value:80,unit:'cm'},'waist2','waist2'))).reason,'INVALID_BODY_MEASUREMENT');
    assert.equal((await request(body('future','2026-11-16','2026-11-17','waist',{value:80,unit:'cm'}))).reason,'INVALID_BODY_MEASUREMENT');
    const correction=body('correct-waist','2026-11-16','2026-11-15','waist',{value:31,unit:'in'},'waist2','waist2');
    await apply(correction);
    assert.equal((await request(correction)).status,'profile_already_applied');
    assert.equal(projectBodyMeasurementTrend(w,{site:'waist',displayUnit:'in'}).summary.change,1);
    await apply(event('remove-arm','remove_body_measurement','2026-11-17','arm1',{measurementId:'arm1'}));
    assert.equal(projectBodyMeasurementTrend(w,{site:'left_arm'}).rows.length,0);
    assert.equal((await request(body('resurrect-arm','2026-11-17','2026-11-15','left_arm',{value:36,unit:'cm'},'remove-arm','arm1'))).reason,'INVALID_BODY_MEASUREMENT_LINEAGE');
    assert.equal(readTrainingProfile(w,date('2026-12-04')).bodyMeasurements.length,3);
    assert.deepEqual(w.history,initial.history);assert.equal(readTrainingProfile(w,date('2026-12-04')).bodyWeight,null);
    const pass='measurement test passphrase';
    const backup=await createEncryptedWorkspaceBackup(w,pass);
    assert.equal(backup.status,'encrypted_backup_ready',JSON.stringify(backup));assert.equal(backup.summary.bodyMeasurements,3);
    const restore=await reviewWorkspaceRestore(initial,backup.backup,pass);
    assert.equal(restore.status,'workspace_restore_review');assert.equal(restore.proposal.after.bodyMeasurements,3);
    const malformed=structuredClone(w);malformed.profileEvents[0].value.measurement.unit='lb';
    assert.equal((await createEncryptedWorkspaceBackup(malformed,pass)).reason,'INVALID_TRAINING_PROFILE_HISTORY');
});


test('known and custom body measurement dimensions survive deletion without mixing unrelated physical units',async()=>{
    let w=structuredClone(initial);
    const body=(id,site,unit,value,at='2026-11-01')=>event(id,'body_measurement',at,null,
        {measurementId:id,observedAt:date(at),site,measurement:{unit,value}});
    const review=e=>applyProfileEvent(w,{expectedWorkspaceRevision:w.revision,event:e});
    const apply=async e=>{const r=await review(e);assert.equal(r.status,'profile_event_ready',JSON.stringify(r));w=r.workspace;};
    assert.equal((await review(body('fat-length','body_fat','cm',20))).reason,'AMBIGUOUS_BODY_MEASUREMENT_SCOPE');
    assert.equal((await review(body('waist-ratio','waist','percent',30))).reason,'AMBIGUOUS_BODY_MEASUREMENT_SCOPE');
    await apply(body('custom1','custom_measure','cm',30));
    await apply(event('remove-custom','remove_body_measurement','2026-11-02','custom1',{measurementId:'custom1'}));
    assert.equal(projectBodyMeasurementTrend(w,{site:'custom_measure',displayUnit:'percent'}).reason,'BODY_MEASUREMENT_DIMENSION_MISMATCH');
    assert.equal(projectBodyMeasurementTrend(w,{site:'custom_measure',displayUnit:'cm'}).rows.length,0);
    assert.equal((await review(body('custom2','custom_measure','percent',20,'2026-11-03'))).reason,'AMBIGUOUS_BODY_MEASUREMENT_SCOPE');
    await apply(body('custom3','custom_measure','in',12,'2026-11-03'));
    assert.equal(projectBodyMeasurementTrend(w,{site:'custom_measure',displayUnit:'in'}).rows[0].value,12);
    assert.equal(trainingProfileIndex(w.profileEvents).bodyMeasurementDimensions.custom_measure,'length');
    assert.equal((await createEncryptedWorkspaceBackup(w,'profile dimensional history passphrase')).status,'encrypted_backup_ready');
});


test('exercise load goals are revision-bound, exact equipment scoped, removable and retained by encrypted backup',async()=>{
    const scope=JSON.stringify(['db_curl','gym','dumbbell-a','none','lb']);
    const other=JSON.stringify(['db_curl','gym','dumbbell-b','none','lb']);
    let w=structuredClone(initial);
    const goal=(id,s,targetLoad,previousEventId=null)=>event(id,'exercise_goal','2026-12-04',previousEventId,{scope:s,targetLoad});
    const apply=async e=>{const result=await applyProfileEvent(w,{expectedWorkspaceRevision:w.revision,event:e});assert.equal(result.status,'profile_event_ready');w=result.workspace;};
    await apply(goal('goal-a',scope,45));await apply(goal('goal-b',other,30));
    const stale=await applyProfileEvent(w,{expectedWorkspaceRevision:0,event:goal('stale',scope,50,'goal-a')});assert.equal(stale.reason,'STALE_WORKSPACE');
    for(const invalid of [goal('wrong-lineage',scope,50),goal('zero',scope,0,'goal-a'),goal('wrong-scope','db_curl',50),goal('wrong-unit',JSON.stringify(['db_curl','gym','dumbbell-a','none','stone']),40),goal('remove-missing',JSON.stringify(['bench','gym','bar','none','lb']),null)])
        assert.equal((await applyProfileEvent(w,{expectedWorkspaceRevision:w.revision,event:invalid})).reason,'INVALID_EXERCISE_GOAL');
    await apply(goal('edit-a',scope,50,'goal-a'));await apply(goal('remove-a',scope,null,'edit-a'));
    assert.deepEqual(trainingProfileIndex(w.profileEvents).exerciseGoals,[{scope,targetLoad:null,eventId:'remove-a'},{scope:other,targetLoad:30,eventId:'goal-b'}]);
    await apply(goal('readd-a',scope,55,'remove-a'));
    assert.deepEqual(w.history,initial.history);assert.deepEqual(w.plans,initial.plans);
    assert.equal(readTrainingProfile(w,date('2026-12-05')).bodyWeight,null);
    const backup=await createEncryptedWorkspaceBackup(w,'exercise goal test passphrase');assert.equal(backup.status,'encrypted_backup_ready');
    const review=await reviewWorkspaceRestore(initial,backup.backup,'exercise goal test passphrase');assert.equal(review.status,'workspace_restore_review');
    const bad=structuredClone(w);bad.profileEvents.at(-1).value.targetLoad=-1;
    assert.equal((await createEncryptedWorkspaceBackup(bad,'exercise goal test passphrase')).reason,'INVALID_TRAINING_PROFILE_HISTORY');
});


test('archived exercise goals remain read-only and require an explicit same-unit physical scope',async()=>{
    const archive={store:JSON.stringify({unit:'lb',goals:{db_curl:45,'cable-triceps':'60.5',bad:'unknown'}}),live:null},rawFingerprint=await fingerprint(archive);
    const w={...structuredClone(initial),legacyLibraryStage:{archive,integrityFingerprint:'stage',inventory:{rawFingerprint}},legacyLibraryMaterialization:{stageFingerprint:'stage',sourceFingerprint:rawFingerprint}};
    const before=structuredClone(w),r=await readArchivedExerciseGoals(w);assert.equal(r.status,'archived_exercise_goals_ready');
    const ref=r.goals.find(g=>g.exerciseId==='db_curl'),scope=JSON.stringify(['db_curl','gym','db-a','none','lb']);
    assert.deepEqual(ref,{exerciseId:'db_curl',targetLoad:45,unit:'lb'});assert.equal(r.goals.find(g=>g.exerciseId==='bad').targetLoad,null);
    const value=archivedGoalCopyValue(ref,scope,null);assert.deepEqual(value,{scope,targetLoad:45});
    assert.equal(archivedGoalCopyValue(ref,JSON.stringify(['db_curl','gym','db-a','none','kg']),null),null);
    assert.equal(archivedGoalCopyValue(ref,JSON.stringify(['other','gym','db-a','none','lb']),null),null);
    assert.equal(archivedGoalCopyValue(ref,scope,{targetLoad:null,eventId:'removed'}),null);
    const applied=await applyProfileEvent(w,{expectedWorkspaceRevision:w.revision,event:event('copied-goal','exercise_goal','2026-12-08',null,value)});
    assert.equal(applied.status,'profile_event_ready');assert.deepEqual(applied.workspace.legacyLibraryStage,w.legacyLibraryStage);assert.deepEqual(applied.workspace.legacyLibraryMaterialization,w.legacyLibraryMaterialization);
    assert.deepEqual(applied.workspace.history,w.history);assert.deepEqual(w,before);
    const corrupt=structuredClone(w);corrupt.legacyLibraryStage.archive.store='{}';assert.equal((await readArchivedExerciseGoals(corrupt)).reason,'ARCHIVED_GOAL_SOURCE_MISMATCH');
    const absent=await readArchivedExerciseGoals(initial);assert.deepEqual(absent.goals,[]);
});


test('custom exercise definitions are revision-bound durable reference records, not executable catalog mutations',async()=>{
    const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
    const catalog=await fingerprint(EXERCISES),source=structuredClone(initial);
    let saved=structuredClone(source);
    const store={async read(){return structuredClone(saved);},async compareAndSwap(expected,next){
        if(expected.revision!==saved.revision||expected.fingerprint!==await fingerprint(saved)||next.revision!==saved.revision+1)return false;
        saved=structuredClone(next);return true;}};
    const definition={exerciseId:'custom:press-1',name:'Personal press setup',baseExerciseId:'barbell_bench',notes:'Seat setting 3',archived:false};
    const request=(id,value,previousEventId=null)=>({expectedWorkspaceRevision:saved.revision,event:event(id,'custom_exercise','2026-12-01',previousEventId,value)});
    const create=request('create-custom',definition);
    const preview=await applyProfileEvent(saved,create);
    assert.equal(preview.status,'profile_event_ready');assert.deepEqual(saved,source);
    assert.equal((await commitProfileEvent(store,create)).status,'profile_event_ready');
    assert.equal((await commitProfileEvent(store,create)).status,'profile_already_applied');
    assert.equal((await applyProfileEvent(saved,request('unknown',{...definition,exerciseId:'custom:unknown',baseExerciseId:'unknown'}))).reason,'CUSTOM_EXERCISE_REFERENCE_REQUIRED');
    assert.equal((await applyProfileEvent(saved,request('duplicate',{...definition,exerciseId:'custom:duplicate',name:definition.name.toUpperCase()}))).reason,'DUPLICATE_CUSTOM_EXERCISE_NAME');
    assert.equal((await applyProfileEvent(saved,request('wrong-lineage',{...definition,name:'Renamed'}))).reason,'INVALID_CUSTOM_EXERCISE_LINEAGE');
    assert.equal((await applyProfileEvent(saved,request('swap-reference',{...definition,baseExerciseId:'back_squat'},'create-custom'))).reason,'INVALID_CUSTOM_EXERCISE_LINEAGE');
    const changed={...definition,name:'Personal press setup B',notes:'Seat setting 4'};
    assert.equal((await commitProfileEvent(store,request('edit-custom',changed,'create-custom'))).status,'profile_event_ready');
    assert.equal((await commitProfileEvent(store,request('archive-custom',{...changed,archived:true},'edit-custom'))).status,'profile_event_ready');
    assert.equal(trainingProfileIndex(saved.profileEvents).customExercises[0].archived,true);
    assert.equal((await commitProfileEvent(store,request('restore-custom',changed,'archive-custom'))).status,'profile_event_ready');
    const projection=readTrainingProfile(saved,date('2026-12-02'));
    assert.deepEqual(projection.customExercises,[{...changed,eventId:'restore-custom'}]);
    assert.equal(saved.profileEvents.length,4);assert.deepEqual(saved.history,source.history);assert.deepEqual(saved.plans,source.plans);
    assert.equal(await fingerprint(EXERCISES),catalog);
    console.log('CUSTOM_EXERCISE_DEFINITION_ACCEPTANCE',JSON.stringify({create:true,edit:true,archive:true,restore:true,duplicateRefused:true,lineageProtected:true,catalogUnchanged:true,historyUnchanged:true}));
});

 test('exercise favorites preserve explicit identity, lineage, source bytes and journal replay',async()=>{
    let w=structuredClone(initial);
    const favorite=(id,exerciseId,value,previous=null)=>event(id,'exercise_favorite','2026-12-01',previous,{exerciseId,favorite:value});
    const apply=e=>applyProfileEvent(w,{expectedWorkspaceRevision:w.revision,event:e});
    assert.equal((await apply(favorite('bad','unknown-exercise',true))).reason,'EXERCISE_FAVORITE_REFERENCE_REQUIRED');
    assert.equal((await apply(favorite('none','db_curl',false))).reason,'INVALID_EXERCISE_FAVORITE');
    const first=favorite('star','db_curl',true);
    const saved=await apply(first);assert.equal(saved.status,'profile_event_ready');w=saved.workspace;
    assert.deepEqual(readTrainingProfile(w,date('2026-12-02')).exerciseFavorites,[{exerciseId:'db_curl',favorite:true,eventId:'star'}]);
    assert.equal((await apply(first)).status,'profile_already_applied');
    assert.equal((await apply(favorite('duplicate','db_curl',true,'star'))).reason,'INVALID_EXERCISE_FAVORITE');
    assert.equal((await apply(favorite('stale','db_curl',false))).reason,'INVALID_EXERCISE_FAVORITE');
    const live={...w,activeWorkout:{id:'active',rows:[{id:'r1',target:{load:20},actual:{load:20,reps:8}}]}};
    const liveBefore=structuredClone(live);
    const liveChange=await applyProfileEvent(live,{expectedWorkspaceRevision:w.revision,event:favorite('live-unstar','db_curl',false,'star')});
    assert.equal(liveChange.status,'profile_event_ready');
    assert.deepEqual(liveChange.workspace.activeWorkout,liveBefore.activeWorkout);
    assert.deepEqual(liveChange.workspace.plans,liveBefore.plans);
    assert.deepEqual(live,liveBefore);
    assert.equal(trainingProfileIndex(liveChange.workspace.profileEvents).exerciseFavorites[0].favorite,false);
    const removed=await apply(favorite('unstar','db_curl',false,'star'));assert.equal(removed.status,'profile_event_ready');w=removed.workspace;
    const replay=trainingProfileIndex(structuredClone(w.profileEvents));assert.equal(replay.status,'training_profile_index_ready');assert.deepEqual(replay.exerciseFavorites,[{exerciseId:'db_curl',favorite:false,eventId:'unstar'}]);
    assert.deepEqual(w.history,initial.history);assert.deepEqual(w.plans,initial.plans);
    const created=await apply(event('personal','custom_exercise','2026-12-01',null,{exerciseId:'custom:favorite',name:'Favorite curl',baseExerciseId:'db_curl',notes:'',archived:false}));
    assert.equal(created.status,'profile_event_ready');w=created.workspace;
    const starred=await apply(favorite('personal-star','custom:favorite',true));assert.equal(starred.status,'profile_event_ready');w=starred.workspace;
    const archive=await apply(event('personal-archive','custom_exercise','2026-12-01','personal',{exerciseId:'custom:favorite',name:'Favorite curl',baseExerciseId:'db_curl',notes:'',archived:true}));
    assert.equal(archive.status,'profile_event_ready');w=archive.workspace;
    assert.equal(trainingProfileIndex(w.profileEvents).exerciseFavorites.find(x=>x.exerciseId==='custom:favorite').favorite,true);
    const unstar=await apply(favorite('personal-unstar','custom:favorite',false,'personal-star'));assert.equal(unstar.status,'profile_event_ready');w=unstar.workspace;
    assert.equal((await apply(favorite('personal-restar','custom:favorite',true,'personal-unstar'))).reason,'EXERCISE_FAVORITE_REFERENCE_REQUIRED');
});

 test('structured exercise setup cues are revision-bound metadata and never change physical loading or workout data',async()=>{
    let w=structuredClone(initial);
    const make=(id,previous,exerciseId,fields)=>event(id,'exercise_setup','2026-12-01',previous,{exerciseId,fields});
    const apply=e=>applyProfileEvent(w,{expectedWorkspaceRevision:w.revision,event:e});
    const fields=[{key:'seat',value:' 4 '},{key:'retired_field',value:'Original marker'}];
    assert.equal((await apply(make('unknown',null,'retired-id',fields))).reason,'EXERCISE_SETUP_REFERENCE_REQUIRED');
    assert.equal((await apply(make('dup',null,'db_curl',[fields[0],fields[0]]))).reason,'INVALID_EXERCISE_SETUP');
    assert.equal((await apply(make('empty',null,'db_curl',[]))).reason,'INVALID_EXERCISE_SETUP');
    const first=make('setup-1',null,'db_curl',fields),saved=await apply(first);
    assert.equal(saved.status,'profile_event_ready');w=saved.workspace;
    assert.deepEqual(readTrainingProfile(w,date('2026-12-02')).exerciseSetups,[{exerciseId:'db_curl',fields,eventId:'setup-1'}]);
    assert.equal((await apply(first)).status,'profile_already_applied');
    assert.equal((await apply(make('same','setup-1','db_curl',fields))).reason,'INVALID_EXERCISE_SETUP');
    assert.equal((await apply(make('stale',null,'db_curl',[]))).reason,'INVALID_EXERCISE_SETUP');
    const live={...w,activeWorkout:{id:'w',rows:[{id:'r1',target:{load:20},actual:null}]}};
    const liveBefore=structuredClone(live);
    const liveChange=await applyProfileEvent(live,{expectedWorkspaceRevision:w.revision,event:make('live-setup','setup-1','db_curl',[{key:'seat',value:'6'}])});
    assert.equal(liveChange.status,'profile_event_ready');
    assert.deepEqual(liveChange.workspace.activeWorkout,liveBefore.activeWorkout);
    assert.deepEqual(liveChange.workspace.plans,liveBefore.plans);
    assert.deepEqual(live,liveBefore);
    assert.equal(trainingProfileIndex(liveChange.workspace.profileEvents).exerciseSetups[0].fields[0].value,'6');
    assert.equal((await applyProfileEvent(live,{expectedWorkspaceRevision:w.revision-1,event:make('stale-live','setup-1','db_curl',[])})).reason,'STALE_WORKSPACE');
    const edited=await apply(make('setup-2','setup-1','db_curl',[{key:'seat',value:'5'}]));assert.equal(edited.status,'profile_event_ready');w=edited.workspace;
    const cleared=await apply(make('setup-3','setup-2','db_curl',[]));assert.equal(cleared.status,'profile_event_ready');w=cleared.workspace;
    assert.deepEqual(trainingProfileIndex(JSON.parse(JSON.stringify(w.profileEvents))).exerciseSetups,[{exerciseId:'db_curl',fields:[],eventId:'setup-3'}]);
    assert.deepEqual(w.history,initial.history);assert.deepEqual(w.plans,initial.plans);
});

 test('explicit original note links bind exact source bytes and known target without merging training identities',async()=>{
    const archive={store:JSON.stringify({exNotes:{'retired-id':'Original cue',db_curl:'Known cue'},exSetup:{'retired-id':{seat:'4'}}}),live:null};
    const sourceFingerprint=await fingerprint(archive),referenceFingerprint=await fingerprint({exerciseId:'retired-id',text:'Original cue',setup:[{key:'seat',value:'4'}]});
    let w={...structuredClone(initial),legacyLibraryStage:{archive,integrityFingerprint:'stage',inventory:{rawFingerprint:sourceFingerprint}},legacyLibraryMaterialization:{stageFingerprint:'stage',sourceFingerprint}};
    const before=structuredClone(w);
    const make=(id,previous,target,extra={})=>event(id,'legacy_note_link','2026-12-01',previous,{sourceExerciseId:'retired-id',targetExerciseId:target,sourceFingerprint,referenceFingerprint,...extra});
    const apply=e=>applyProfileEvent(w,{expectedWorkspaceRevision:w.revision,event:e});
    assert.equal((await apply(make('bad',null,'no-target'))).reason,'LEGACY_NOTE_LINK_IDENTITY_REQUIRED');
    assert.equal((await apply(make('tampered',null,'db_curl',{referenceFingerprint:'0'.repeat(64)}))).reason,'LEGACY_NOTE_LINK_SOURCE_REQUIRED');
    const first=make('link-1',null,'db_curl'),saved=await apply(first);
    assert.equal(saved.status,'profile_event_ready');w=saved.workspace;
    assert.deepEqual(readTrainingProfile(w,date('2026-12-02')).legacyNoteLinks,[{...first.value,eventId:first.id}]);
    assert.equal((await apply(make('stale',null,'barbell_bench'))).reason,'INVALID_LEGACY_NOTE_LINK');
    assert.equal((await applyProfileEvent({...w,activeWorkout:{id:'active'}},{expectedWorkspaceRevision:w.revision,event:make('locked','link-1',null)})).reason,'LEGACY_NOTE_LINK_ACTIVE_WORKOUT_LOCK');
    const removed=await apply(make('link-2','link-1',null));assert.equal(removed.status,'profile_event_ready');w=removed.workspace;
    assert.equal(trainingProfileIndex(JSON.parse(JSON.stringify(w.profileEvents))).legacyNoteLinks[0].targetExerciseId,null);
    const protect=({revision,profileEvents,...rest})=>rest;
    assert.deepEqual(protect(w),protect(before));
});


test('preferred unit journal is independently revisioned and never relabels historical mass',async()=>{
    let w=structuredClone(initial);
    const apply=async e=>{const r=await applyProfileEvent(w,{expectedWorkspaceRevision:w.revision,event:e});assert.equal(r.status,'profile_event_ready',JSON.stringify(r));w=r.workspace;};
    assert.equal(trainingProfileIndex().preferredUnit,'lb');assert.equal(trainingProfileIndex().preferredUnitEventId,null);
    await apply(profile);await apply(weigh('actual','2026-11-02','2026-11-02',{value:200,unit:'lb'}));
    await apply(event('units-kg','preferred_unit','2026-11-03',null,{unit:'kg'}));
    const current=readTrainingProfile(w,date('2026-11-04'));
    assert.equal(current.preferredUnit,'kg');assert.equal(current.preferredUnitEventId,'units-kg');assert.equal(current.profileEventId,'profile');
    assert.deepEqual(current.bodyWeight,{value:200,unit:'lb'});
    assert.ok(Math.abs(projectBodyWeightTrend(w).rows[0].value-90.718474)<1e-9);
    assert.equal(projectBodyWeightTrend(w,{displayUnit:'lb'}).rows[0].value,200);
    for(const e of [event('bad-unit','preferred_unit','2026-11-04','units-kg',{unit:'stone'}),event('wrong-lineage','preferred_unit','2026-11-04',null,{unit:'lb'}),event('same','preferred_unit','2026-11-04','units-kg',{unit:'kg'})])
        assert.equal((await applyProfileEvent(w,{expectedWorkspaceRevision:w.revision,event:e})).reason,'INVALID_PREFERRED_UNIT_LINEAGE');
    await apply(event('units-lb','preferred_unit','2026-11-04','units-kg',{unit:'lb'}));
    assert.equal(trainingProfileIndex(JSON.parse(JSON.stringify(w.profileEvents))).preferredUnit,'lb');assert.deepEqual(w.history,initial.history);
    const backup=await createEncryptedWorkspaceBackup(w,'test preferred unit backup');
    assert.equal(backup.status,'encrypted_backup_ready');assert.equal((await reviewWorkspaceRestore(initial,backup.backup,'test preferred unit backup')).status,'workspace_restore_review');
});

test('profile keeps training experience from onboarding and rejects unknown levels',async()=>{
    const base={reference:'male',birthDate:'1990-12-02',birthEstimated:false,bodyWeightOverride:null};
    const r=await applyProfileEvent(structuredClone(initial),{expectedWorkspaceRevision:0,event:event('p','profile','2026-11-01',null,{...base,experience:'advanced'})});
    assert.equal(r.status,'profile_event_ready',JSON.stringify(r));
    assert.equal(readTrainingProfile(r.workspace,date('2026-12-01')).settings.experience,'advanced');
    const bad=await applyProfileEvent(structuredClone(initial),{expectedWorkspaceRevision:0,event:event('p','profile','2026-11-01',null,{...base,experience:'expert'})});
    assert.notEqual(bad.status,'profile_event_ready');
    const plain=await applyProfileEvent(structuredClone(initial),{expectedWorkspaceRevision:0,event:profile});
    assert.equal(plain.status,'profile_event_ready','experience stays optional');
});

test('daily check-ins, block focus notes and custom lifts made during a workout',async()=>{
    let w={revision:0,plans:[{id:'plan-a'}],history:[]};
    const apply=async(e,ws=w)=>applyProfileEvent(ws,{expectedWorkspaceRevision:ws.revision,event:e});
    const ok=async e=>{const r=await apply(e);assert.equal(r.status,'profile_event_ready',JSON.stringify(r));w=r.workspace;};
    const check=(id,at,prev,v)=>event(id,'daily_checkin',at,prev,{date:'2026-12-22',energy:3,sleep:3,soreness:3,note:'',...v});
    await ok(check('c1','2026-12-22',null,{energy:2,note:'Slept badly'}));
    // A second report for the same day corrects the first; it must name it.
    assert.equal((await apply(check('c2','2026-12-22',null,{energy:4}))).reason,'INVALID_DAILY_CHECKIN');
    await ok(check('c2','2026-12-22','c1',{energy:4}));
    for(const bad of [{energy:0},{sleep:6},{soreness:2.5},{date:'2026-02-30'},{note:'x'.repeat(281)}])
        assert.equal((await apply(check('bad','2026-12-22','c2',bad))).reason,'INVALID_DAILY_CHECKIN',JSON.stringify(bad));
    let p=readTrainingProfile(w,date('2026-12-23'));
    assert.deepEqual(p.dailyCheckIns.map(c=>[c.date,c.energy,c.note]),[['2026-12-22',4,'']]);
    // A focus note belongs to an existing plan; clearing it leaves none.
    const focus=(id,prev,note,planId='plan-a')=>event(id,'block_focus','2026-12-22',prev,{planId,note});
    assert.equal((await apply(focus('f0',null,'Arms','missing'))).reason,'BLOCK_FOCUS_PLAN_REQUIRED');
    await ok(focus('f1',null,'Bring up my arms; shoulder is touchy'));
    assert.equal((await apply(focus('f2','f1','Bring up my arms; shoulder is touchy'))).reason,'INVALID_BLOCK_FOCUS','no change is no event');
    p=readTrainingProfile(w,date('2026-12-23'));
    assert.deepEqual(p.blockFocus.map(f=>[f.planId,f.note]),[['plan-a','Bring up my arms; shoulder is touchy']]);
    await ok(focus('f2','f1',''));
    p=readTrainingProfile(w,date('2026-12-23'));
    assert.deepEqual(p.blockFocus,[]);assert.equal(p.blockFocusEventIds['plan-a'],'f2');
    // During a workout: a new custom lift, a check-in and a note may be saved;
    // editing a custom lift waits, since the workout holds its own copy.
    const live={...w,activeWorkout:{workoutId:'live',rows:[]}};
    const custom=(id,prev,v)=>event(id,'custom_exercise','2026-12-22',prev,{exerciseId:'custom:mine',name:'Cable curl, rope',baseExerciseId:'db_curl',notes:'',archived:false,...v});
    const made=await apply(custom('k1',null,{}),live);
    assert.equal(made.status,'profile_event_ready',JSON.stringify(made));
    assert.deepEqual(made.workspace.activeWorkout,live.activeWorkout,'the workout itself is untouched');
    assert.equal((await apply(custom('k2','k1',{notes:'slow'}),made.workspace)).reason,'CUSTOM_EXERCISE_ACTIVE_WORKOUT_LOCK');
    assert.equal((await apply(check('c3','2026-12-22','c2',{sleep:1}),made.workspace)).status,'profile_event_ready');
});
