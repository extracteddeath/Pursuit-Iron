import test from 'node:test';
import assert from 'node:assert/strict';
import {readTrainingNotes,applyTrainingNote,commitTrainingNote,readArchivedExerciseNotes,readArchivedExerciseNoteInventory} from './training-notes.mjs';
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
