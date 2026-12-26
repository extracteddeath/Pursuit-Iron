import test from 'node:test';
import assert from 'node:assert/strict';
import {liftNotesView,noteLastsOf} from './lift-notes-view.mjs';
import {readPinnedWorkoutNotes,readTrainingNotes,applyTrainingNote,commitTrainingNote,readArchivedExerciseNotes,readArchivedExerciseNoteInventory} from './training-notes.mjs';
import {fingerprint} from './plan-operations.mjs';
test('pinned exercise and session notes are athlete-owned, revision-bound and independent from coaching',async()=>{
    const w={revision:0,plans:[{id:'p'}],history:[{id:'actual'}],
        activeWorkout:{workoutId:'w'},coachingReceipts:[{id:'receipt'}]};
    const before=structuredClone(w),scope={kind:'exercise',exerciseId:'db_curl'};
    const request={operationId:'note-1',noteId:'curl',action:'save',scope,text:'Use controlled eccentric.',
        pinned:true,expectedWorkspaceRevision:0,expectedNoteRevision:0,at:100};
    let saved=structuredClone(w);
    const store={async read(){return structuredClone(saved);},async compareAndSwap(expected,next){
        const old=saved,h=await fingerprint(old);
        if(saved!==old||old.revision!==expected.revision||h!==expected.fingerprint)return false;
        saved=structuredClone(next);return true;}};
    const r=await commitTrainingNote(store,request);
    assert.equal(r.status,'training_note_ready',JSON.stringify(r));
    assert.equal(readTrainingNotes(saved,scope).notes[0].pinned,true);
    assert.equal((await commitTrainingNote(store,request)).status,'training_note_already_applied');
    assert.equal((await commitTrainingNote(store,{...request,text:'changed'})).reason,'NOTE_OPERATION_ID_CONFLICT');
    const edit={...request,operationId:'note-2',text:'Edited cue',expectedWorkspaceRevision:1,expectedNoteRevision:1,at:200};
    assert.equal((await commitTrainingNote(store,edit)).status,'training_note_ready');
    const s={...request,operationId:'note-3',noteId:'session',scope:{kind:'session',workoutId:'w'},
        pinned:false,expectedWorkspaceRevision:2,at:300};
    assert.equal((await commitTrainingNote(store,{...s,scope:{kind:'session',workoutId:'missing'}})).reason,'NOTE_SCOPE_NOT_AVAILABLE');
    assert.equal((await commitTrainingNote(store,{...s,pinned:true})).reason,'INVALID_NOTE_CONTENT');
    assert.equal((await commitTrainingNote(store,s)).status,'training_note_ready');
    const del={operationId:'note-4',noteId:'curl',action:'delete',expectedWorkspaceRevision:3,expectedNoteRevision:2,at:400};
    assert.equal((await commitTrainingNote(store,del)).status,'training_note_ready');
    saved=JSON.parse(JSON.stringify(saved));
    assert.equal(readTrainingNotes(saved,scope).notes.length,0);
    assert.equal(readTrainingNotes(saved,s.scope).notes.length,1);
    assert.equal((await commitTrainingNote(store,del)).status,'training_note_already_applied');
    assert.equal((await applyTrainingNote(saved,{...edit,operationId:'resurrect',expectedWorkspaceRevision:4,expectedNoteRevision:3})).reason,'STALE_OR_DELETED_NOTE');
    for(const k of ['plans','history','activeWorkout','coachingReceipts'])assert.deepEqual(saved[k],before[k]);
    assert.deepEqual(w,before);
});

 test('original pinned notes and setup are exact archived references, never silently applied',async()=>{
    const archive={store:JSON.stringify({exNotes:{db_curl:'  Original cue  ',unknown:'Keep original'},exSetup:{db_curl:{seat:' 4 ',old_field:'Unmapped'}}}),live:null};
    const sourceFingerprint=await fingerprint(archive);
    const w={revision:0,plans:[],legacyLibraryStage:{archive,integrityFingerprint:'stage',inventory:{rawFingerprint:sourceFingerprint}},legacyLibraryMaterialization:{stageFingerprint:'stage',sourceFingerprint}};
    const before=structuredClone(w);
    const r=await readArchivedExerciseNotes(w,'db_curl');
    assert.deepEqual(r.reference,{exerciseId:'db_curl',text:'  Original cue  ',setup:[{key:'seat',value:' 4 '},{key:'old_field',value:'Unmapped'}]});
    assert.equal((await readArchivedExerciseNotes(w,'other')).reference,null);
    assert.equal(readTrainingNotes(w,{kind:'exercise',exerciseId:'db_curl'}).notes.length,0);
    assert.deepEqual(w,before);
    const forged=structuredClone(w);forged.legacyLibraryStage.archive.store='{}';
    assert.equal((await readArchivedExerciseNotes(forged,'db_curl')).reason,'ARCHIVED_NOTE_SOURCE_MISMATCH');
    const copied=await applyTrainingNote(w,{operationId:'copy',noteId:'new-note',action:'save',scope:{kind:'exercise',exerciseId:'db_curl'},text:r.reference.text,pinned:true,expectedWorkspaceRevision:0,expectedNoteRevision:0,at:100});
    assert.equal(copied.status,'training_note_ready');assert.deepEqual(copied.workspace.legacyLibraryStage,w.legacyLibraryStage);
    assert.deepEqual(readTrainingNotes(copied.workspace,{kind:'exercise',exerciseId:'db_curl'}).notes.map(n=>n.text),['  Original cue  ']);
});

 test('archived note inventory preserves unmatched and malformed IDs with independent source counts',async()=>{
    const archive={store:JSON.stringify({exNotes:{db_curl:'Original cue','retired-id':'Do not lose this',broken:12},exSetup:{db_curl:{seat:'4'},'setup-only':{old:'2'}}}),live:null};
    const sourceFingerprint=await fingerprint(archive),w={revision:7,legacyLibraryStage:{archive,integrityFingerprint:'stage',inventory:{rawFingerprint:sourceFingerprint}},legacyLibraryMaterialization:{stageFingerprint:'stage',sourceFingerprint}};
    const before=structuredClone(w),catalog=[{id:'db_curl',name:'Dumbbell Curl'}];
    const all=await readArchivedExerciseNoteInventory(w,{catalog,limit:2});
    assert.deepEqual(all.counts,{total:4,matched:1,unmatched:3,review:1,notes:3,setup:2});assert.equal(all.hasMore,true);
    const unknown=await readArchivedExerciseNoteInventory(w,{catalog,filter:'unmatched',query:'retired-id'});
    assert.equal(unknown.total,1);assert.equal(unknown.rows[0].reference.text,'Do not lose this');
    assert.equal(unknown.rows[0].matched,false);assert.deepEqual(unknown.counts,all.counts);
    const review=await readArchivedExerciseNoteInventory(w,{catalog,filter:'review'});
    assert.equal(review.total,1);assert.equal(review.rows[0].issue,'ARCHIVED_NOTE_FORMAT_REQUIRES_REVIEW');
    const next=await readArchivedExerciseNoteInventory(w,{catalog,offset:2,limit:2});
    assert.equal(next.hasMore,false);assert.equal(new Set([...all.rows,...next.rows].map(r=>r.exerciseId)).size,4);
    assert.deepEqual(w,before);
});

test('a note shows always, through the next session with its lift, or while an injury is open',async()=>{
    const row=(exerciseId,status='performed')=>({status,identity:{exerciseId}});
    const workout=(workoutId,finishedAt,...rows)=>({workoutId,finishedAt,rows});
    let w={revision:0,plans:[],finishedWorkouts:[workout('old',50,row('db_curl'))],injuryEvents:[]};
    let n=0;
    const save=async(noteId,lasts,extra={})=>{
        const old=(w.trainingNotes??[]).find(x=>x.id===noteId);
        const r=await applyTrainingNote(w,{operationId:'op-'+ ++n,noteId,action:'save',scope:{kind:'exercise',exerciseId:'db_curl'},text:'Note '+noteId,
            pinned:true,expectedWorkspaceRevision:w.revision,expectedNoteRevision:old?.revision??0,at:100+n,...(lasts===undefined?{}:{lasts}),...extra});
        if(r.workspace)w=r.workspace;return r;
    };
    const shown=()=>readPinnedWorkoutNotes(w,['db_curl']).notes.map(x=>x.id).sort();
    await save('always');await save('next',{kind:'next_session'});await save('knee',{kind:'injury',region:'knee'});await save('any',{kind:'injury',region:null});
    assert.deepEqual(shown(),['always','next']);
    // A workout without the lift, or one where it was skipped, isn't its next session.
    w={...w,finishedWorkouts:[...w.finishedWorkouts,workout('legs',200,row('back_squat')),workout('skipped',210,row('db_curl','skipped'))]};
    assert.deepEqual(shown(),['always','next']);
    w={...w,finishedWorkouts:[...w.finishedWorkouts,workout('arms',220,row('db_curl'))]};
    assert.deepEqual(shown(),['always']);
    // Deleting that workout brings the note back; nothing was rewritten.
    w={...w,finishedWorkouts:w.finishedWorkouts.slice(0,-1)};
    assert.deepEqual(shown(),['always','next']);
    // Written during a workout, it is for the one after.
    w={...w,activeWorkout:{workoutId:'today'}};
    await save('mid',{kind:'next_session'});
    assert.deepEqual(w.trainingNotes.find(x=>x.id==='mid').lasts,{kind:'next_session',writtenIn:'today'});
    w={...w,activeWorkout:null,finishedWorkouts:[...w.finishedWorkouts,workout('today',300,row('db_curl'))]};
    assert.deepEqual(shown(),['always','mid']);
    w={...w,finishedWorkouts:[...w.finishedWorkouts,workout('later',400,row('db_curl'))]};
    assert.deepEqual(shown(),['always']);
    // Injury notes come and go with the journal.
    const report=(id,injuryId,region,action='report',previousEventId=null)=>({id,injuryId,previousEventId,at:500,action,
        report:action==='report'?{region,side:'left',level:'sore',impact:'reduce',note:''}:null});
    w={...w,injuryEvents:[report('e1','i1','shoulder')]};
    assert.deepEqual(shown(),['always','any']);
    w={...w,injuryEvents:[...w.injuryEvents,report('e2','i2','knee')]};
    assert.deepEqual(shown(),['always','any','knee']);
    w={...w,injuryEvents:[...w.injuryEvents,report('e3','i2',null,'resolve','e2')]};
    assert.deepEqual(shown(),['always','any']);
    // Saving the words alone keeps how long it shows; null shows it always.
    await save('knee',undefined,{at:600});
    assert.deepEqual(w.trainingNotes.find(x=>x.id==='knee').lasts,{kind:'injury',region:'knee'});
    await save('knee',null,{at:601});
    assert.equal(w.trainingNotes.find(x=>x.id==='knee').lasts,undefined);
    assert.equal((await save('bad',{kind:'injury',region:'tail'})).reason,'INVALID_NOTE_LIFETIME');
    assert.equal((await save('bad',{kind:'until_friday'})).reason,'INVALID_NOTE_LIFETIME');
    // A backup with an unknown lifetime is refused, not guessed at.
    assert.equal(readPinnedWorkoutNotes({...w,trainingNotes:[{...w.trainingNotes[0],lasts:{kind:'x',region:null}}]},[]).status,'training_note_unresolved');
});

test('a next-session note written on the phone before its workout opened here outlasts that workout',async()=>{
    const H=3600000,row=exerciseId=>({status:'performed',identity:{exerciseId}});
    const workout=(workoutId,finishedAt,...lifts)=>({workoutId,finishedAt,rows:lifts.map(row)});
    // Another live workout may be open here and be replaced before the phone's is finished.
    const r=await applyTrainingNote({revision:0,plans:[],finishedWorkouts:[],injuryEvents:[],activeWorkout:{workoutId:'replaced'}},
        {operationId:'op',noteId:'n',action:'save',scope:{kind:'exercise',exerciseId:'db_curl'},text:'Seat 4',pinned:true,
            expectedWorkspaceRevision:0,expectedNoteRevision:0,at:H,lasts:{kind:'next_session',during:true}});
    assert.deepEqual(r.note.lasts,{kind:'next_session',writtenIn:null,during:true});
    const shows=(...finished)=>readPinnedWorkoutNotes({...r.workspace,activeWorkout:null,finishedWorkouts:finished},['db_curl']).notes.length===1;
    const own=workout('own',2*H,'db_curl'),next=workout('next',50*H,'db_curl');
    assert.equal(shows(own),true);
    assert.equal(shows(own,workout('legs',40*H,'back_squat')),true);
    assert.equal(shows(own,next),false);
    assert.equal(shows(next,own),false);
    // Its own workout was discarded: the next one with the lift is still the next session.
    assert.equal(shows(next),false);
    // Its own workout ended without the lift.
    assert.equal(shows(workout('own',2*H,'back_squat'),next),false);
});
test('both loggers list a lift\'s notes with how long each shows, and the choices for a new one',async()=>{
    let w={revision:0,plans:[],finishedWorkouts:[{workoutId:'arms',finishedAt:300,rows:[{status:'performed',identity:{exerciseId:'db_curl'}}]}],injuryEvents:[],trainingNotes:[
        {id:'a',scope:{kind:'exercise',exerciseId:'db_curl'},text:'Seat 4',pinned:true,revision:1,updatedAt:100,deleted:false},
        {id:'b',scope:{kind:'exercise',exerciseId:'db_curl'},text:'Try 30s',pinned:true,revision:1,updatedAt:200,deleted:false,lasts:{kind:'next_session',writtenIn:null}},
        {id:'c',scope:{kind:'exercise',exerciseId:'db_curl'},text:'Slow down',pinned:true,revision:1,updatedAt:250,deleted:false,lasts:{kind:'injury',region:'elbow'}}]};
    let v=liftNotesView(w,'db_curl');
    assert.deepEqual(v.notes.map(n=>[n.id,n.showing,n.label]),[['a',true,'Always'],['c',false,'Hidden until your elbow is hurt'],['b',false,'Done: your next session has passed']]);
    assert.deepEqual(v.choices.map(c=>c.id),['always','next_session','injury:any','injury:elbow']);
    assert.match(v.injuryNote,/stays hidden until you report one/);
    w={...w,injuryEvents:[{id:'e1',injuryId:'i1',previousEventId:null,at:500,action:'report',report:{region:'elbow',side:'left',level:'sore',impact:'reduce',note:''}}]};
    v=liftNotesView(w,'db_curl');
    assert.deepEqual(v.notes.find(n=>n.id==='c'),{id:'c',revision:1,text:'Slow down',pinned:true,lasts:'injury:elbow',showing:true,label:'While your elbow is hurt'});
    assert.deepEqual(v.choices.map(c=>c.label),['Always','Until next session','While your elbow is hurt']);
    assert.equal(v.injuryNote,null);
    for(const c of v.choices)assert.notEqual(noteLastsOf(c.id),undefined);
    assert.equal(noteLastsOf('injury:tail'),undefined);
});
