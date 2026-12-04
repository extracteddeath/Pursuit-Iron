import test from 'node:test';
import assert from 'node:assert/strict';
import {readTrainingNotes,applyTrainingNote,commitTrainingNote} from './training-notes.mjs';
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
