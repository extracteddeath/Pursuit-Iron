import {fingerprint} from './plan-operations.mjs';
import {INJURY_REGIONS,readInjuryJournal} from './injury-journal.mjs';
const key=s=>typeof s==='string'&&s.length>0&&s.length<=160;
const fail=(reason,detail=null)=>({status:'training_note_unresolved',reason,detail});
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const validScope=s=>s&&(
    (s.kind==='session'&&key(s.workoutId)&&Object.keys(s).length===2)||
    (s.kind==='exercise'&&key(s.exerciseId)&&Object.keys(s).length===2));
// How long a lift's note shows. Absent: always. next_session: through the next
// finished workout with the lift, not counting the one it was written in. That
// one is writtenIn, or, with during, the first to finish in the same sitting:
// the phone's logger opens a workout here only at its first logged set, and
// opens another when that set is taken back.
// injury: only while an injury is open, in one region or (null) in any.
const SITTING_MS=12*3600000;
const validLasts=l=>l===undefined||!!l&&typeof l==='object'&&(
    l.kind==='next_session'&&(Object.keys(l).length===2&&(l.writtenIn===null||key(l.writtenIn))||
        Object.keys(l).length===3&&l.writtenIn===null&&l.during===true)||
    l.kind==='injury'&&Object.keys(l).length===2&&(l.region===null||Object.hasOwn(INJURY_REGIONS,l.region)));
const validRow=n=>n&&key(n.id)&&validScope(n.scope)&&typeof n.text==='string'&&
    n.text.length<=4000&&typeof n.pinned==='boolean'&&
    (n.scope.kind!=='session'||n.pinned===false)&&Number.isSafeInteger(n.revision)&&n.revision>=1&&
    Number.isSafeInteger(n.updatedAt)&&n.updatedAt>0&&typeof n.deleted==='boolean'&&
    validLasts(n.lasts)&&(n.lasts===undefined||n.scope.kind==='exercise'&&!n.deleted)&&
    (n.deleted?n.text===''&&!n.pinned:n.text.trim().length>0);
function validState(w){
    const rows=w?.trainingNotes??[],journal=w?.trainingNoteJournal??[];
    return Number.isSafeInteger(w?.revision)&&w.revision>=0&&
        Array.isArray(rows)&&rows.every(validRow)&&new Set(rows.map(n=>n.id)).size===rows.length&&
        Array.isArray(journal)&&journal.every(j=>key(j?.id)&&key(j.fingerprint)&&key(j.noteId)&&
            Number.isSafeInteger(j.workspaceRevision)&&j.workspaceRevision<=w.revision)&&
        new Set(journal.map(j=>j.id)).size===journal.length;
}
function knownSession(w,id){
    return w.activeWorkout?.workoutId===id||
        (w.finishedWorkouts??[]).some(x=>x.workoutId===id);
}
export function readTrainingNotes(w,scope){
    if(!validState(w)||!validScope(scope))return fail('INVALID_NOTE_SCOPE_OR_STATE');
    const notes=(w.trainingNotes??[]).filter(n=>!n.deleted&&equal(n.scope,scope))
        .sort((a,b)=>Number(b.pinned)-Number(a.pinned)||b.updatedAt-a.updatedAt||
            (a.id<b.id?-1:a.id>b.id?1:0));
    return {status:'training_notes_ready',workspaceRevision:w.revision,notes:structuredClone(notes)};
}
// Whether a note shows now. Nothing is rewritten when one stops showing, so a
// workout taken back, or an injury reported again, brings its note back.
export function trainingNoteShows(w,note){
    const l=note.lasts;
    if(!l)return true;
    if(l.kind==='injury')return (readInjuryJournal(w).active??[]).some(e=>l.region===null||e.report?.region===l.region);
    const since=(w.finishedWorkouts??[]).filter(x=>x.finishedAt>note.updatedAt);
    const first=l.during?since.reduce((a,x)=>!a||x.finishedAt<a.finishedAt?x:a,null):null;
    const own=l.during?(first&&first.finishedAt-note.updatedAt<=SITTING_MS?first.workoutId:null):l.writtenIn;
    return !since.some(x=>x.workoutId!==own&&
        (x.rows??[]).some(r=>r.status==='performed'&&r.identity?.exerciseId===note.scope.exerciseId));
}
// Incumbent App.js persisted exNotes[id] and exSetup[id][field] as
// user-authored strings. Preserve original text; never interpret setup
// labels as equipment bindings, units or current physical calibration.
const archiveRecord=x=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length<=10000;
async function archivedExerciseNoteSource(w){
    const stage=w?.legacyLibraryStage,materialized=w?.legacyLibraryMaterialization;
    if(!stage&&!materialized)return {status:'archived_note_source_ready',notes:{},setup:{}};
    if(!stage||!materialized)return fail('ARCHIVED_NOTE_SOURCE_MISMATCH');
    try{
        if(materialized.stageFingerprint!==stage.integrityFingerprint||materialized.sourceFingerprint!==stage.inventory?.rawFingerprint||
            typeof stage.archive?.store!=='string'||await fingerprint(stage.archive)!==materialized.sourceFingerprint)
            return fail('ARCHIVED_NOTE_SOURCE_MISMATCH');
        const data=JSON.parse(stage.archive.store),notes=data.exNotes??{},setup=data.exSetup??{};
        if(!archiveRecord(notes)||!archiveRecord(setup))return fail('ARCHIVED_NOTE_FORMAT_REQUIRES_REVIEW');
        return {status:'archived_note_source_ready',notes,setup};
    }catch{return fail('ARCHIVED_NOTE_SOURCE_UNREADABLE');}
}
function archivedNoteReference(source,exerciseId){
    const {notes,setup}=source;
    const note=Object.hasOwn(notes,exerciseId)?notes[exerciseId]:null;
    const fields=Object.hasOwn(setup,exerciseId)?setup[exerciseId]:{};
    if(!key(exerciseId)||note!==null&&(typeof note!=='string'||note.length>4000)||!archiveRecord(fields)||Object.entries(fields).some(([k,v])=>!key(k)||typeof v!=='string'||v.length>4000))
        return fail('ARCHIVED_NOTE_FORMAT_REQUIRES_REVIEW');
    return {status:'archived_exercise_notes_ready',reference:note?.trim()||Object.keys(fields).length?
        {exerciseId,text:note??'',setup:Object.entries(fields).map(([key,value])=>({key,value}))}:null};
}
export async function readArchivedExerciseNotes(w,exerciseId){
    if(!key(exerciseId))return fail('INVALID_NOTE_SCOPE_OR_STATE');
    const source=await archivedExerciseNoteSource(w);
    return source.status==='archived_note_source_ready'?archivedNoteReference(source,exerciseId):source;
}
// Enumerate every original key, including unrecognized or malformed entries.
// No alias matching, auto-copy, or physical equipment calibration.
export async function readArchivedExerciseNoteInventory(w,{catalog=[],offset=0,limit=25,query='',filter='all'}={}){
    if(!Array.isArray(catalog)||catalog.some(e=>!key(e?.id)||!key(e?.name))||new Set(catalog.map(e=>e.id)).size!==catalog.length||
        !Number.isSafeInteger(offset)||offset<0||!Number.isSafeInteger(limit)||limit<1||limit>50||
        typeof query!=='string'||query.length>160||!['all','matched','unmatched','review'].includes(filter))
        return fail('INVALID_ARCHIVED_NOTE_QUERY');
    const source=await archivedExerciseNoteSource(w);
    if(source.status!=='archived_note_source_ready')return source;
    const names=new Map(catalog.map(e=>[e.id,e.name]));
    const ids=[...new Set([...Object.keys(source.notes),...Object.keys(source.setup)])].sort();
    const rows=ids.map(exerciseId=>{
        const result=archivedNoteReference(source,exerciseId),matched=names.has(exerciseId);
        return {exerciseId,name:names.get(exerciseId)??exerciseId,matched,
            issue:result.status!=='archived_exercise_notes_ready'?result.reason:null,reference:result.reference??null};
    });
    const counts={total:rows.length,matched:rows.filter(r=>r.matched).length,unmatched:rows.filter(r=>!r.matched).length,
        review:rows.filter(r=>r.issue).length,notes:Object.keys(source.notes).length,setup:Object.keys(source.setup).length};
    const terms=query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const filtered=rows.filter(r=>(filter==='all'||filter==='matched'&&r.matched||filter==='unmatched'&&!r.matched||filter==='review'&&!!r.issue)&&
        terms.every(term=>(r.exerciseId+' '+r.name).toLowerCase().includes(term)));
    return {status:'archived_note_inventory_ready',workspaceRevision:w.revision,counts,rows:filtered.slice(offset,offset+limit),
        total:filtered.length,offset,limit,hasMore:offset+limit<filtered.length,query,filter};
}
// Select once from the same durable revision as the workout projection.
// One note scan for all active movements, never a storage read per set.
export function readPinnedWorkoutNotes(w,exerciseIds){
    if(!validState(w)||!Array.isArray(exerciseIds)||exerciseIds.some(id=>!key(id)))
        return fail('INVALID_NOTE_SCOPE_OR_STATE');
    const ids=new Set(exerciseIds);
    const notes=(w.trainingNotes??[]).filter(n=>!n.deleted&&n.pinned&&n.scope.kind==='exercise'&&ids.has(n.scope.exerciseId)&&trainingNoteShows(w,n))
        .sort((a,b)=>b.updatedAt-a.updatedAt||a.id.localeCompare(b.id));
    return {status:'pinned_workout_notes_ready',workspaceRevision:w.revision,notes:structuredClone(notes)};
}
// Notes are independent athlete-owned metadata. Never feed note prose
// into progression, PRs, fatigue, plan generation or receipt evidence.
// Explicit feedback has a separate structured owner.
export async function applyTrainingNote(w,request){
    try{
        if(!validState(w)||!key(request?.operationId)||!key(request.noteId)||
            !['save','delete'].includes(request.action)||
            !Number.isSafeInteger(request.at)||request.at<=0)
            return fail('INVALID_NOTE_REQUEST');
        const digest=await fingerprint(request);
        const previous=(w.trainingNoteJournal??[]).find(j=>j.id===request.operationId);
        if(previous)return previous.fingerprint===digest?
            {status:'training_note_already_applied',workspace:w,receipt:structuredClone(previous)}:
            fail('NOTE_OPERATION_ID_CONFLICT');
        if(request.expectedWorkspaceRevision!==w.revision)return fail('STALE_WORKSPACE');
        const rows=w.trainingNotes??[],old=rows.find(n=>n.id===request.noteId);
        if((old?.revision??0)!==request.expectedNoteRevision||old?.deleted)
            return fail('STALE_OR_DELETED_NOTE');
        if(request.action==='delete'&&!old)return fail('NOTE_NOT_FOUND');
        const scope=old?.scope??request.scope;
        if(!validScope(scope)||request.scope!==undefined&&!equal(scope,request.scope)||
            (scope.kind==='session'&&!knownSession(w,scope.workoutId)))
            return fail('NOTE_SCOPE_NOT_AVAILABLE');
        if(old&&request.at<old.updatedAt)return fail('NOTE_TIMESTAMP_REGRESSION');
        if(request.action==='save'&&(typeof request.text!=='string'||!request.text.trim()||
            request.text.length>4000||typeof request.pinned!=='boolean'||
            scope.kind==='session'&&request.pinned))
            return fail('INVALID_NOTE_CONTENT');
        // lasts left out keeps the note's own; null shows it always. The engine
        // says which workout a next-session note was written in.
        const asked=request.action==='delete'?null:request.lasts===undefined?old?.lasts??null:request.lasts;
        const lasts=asked?.kind==='next_session'&&request.lasts!==undefined?
            asked.during?{kind:'next_session',writtenIn:null,during:true}:{kind:'next_session',writtenIn:w.activeWorkout?.workoutId??null}:asked;
        if(lasts!==null&&(!validLasts(lasts)||scope.kind!=='exercise'))return fail('INVALID_NOTE_LIFETIME');
        const note={id:request.noteId,scope:structuredClone(scope),
            text:request.action==='delete'?'':request.text,pinned:request.action==='delete'?false:request.pinned,
            revision:(old?.revision??0)+1,updatedAt:request.at,deleted:request.action==='delete',
            ...(lasts?{lasts:structuredClone(lasts)}:{})};
        const next=structuredClone(w);next.revision++;
        next.trainingNotes=[...rows.filter(n=>n.id!==note.id).map(n=>structuredClone(n)),note];
        const receipt={id:request.operationId,noteId:note.id,fingerprint:digest,workspaceRevision:next.revision};
        next.trainingNoteJournal=[...structuredClone(w.trainingNoteJournal??[]),receipt];
        return {status:'training_note_ready',workspace:next,receipt,note:structuredClone(note)};
    }catch(e){return fail('NOTE_CONTRACT_INVALID',String(e?.message??e));}
}
export async function commitTrainingNote(store,request){
    if(typeof store?.read!=='function'||typeof store?.compareAndSwap!=='function')
        return fail('INVALID_NOTE_STORE');
    try{
        request=structuredClone(request);
        const current=await store.read(),r=await applyTrainingNote(current,request);
        if(r.status!=='training_note_ready')return r;
        if(await store.compareAndSwap({revision:current.revision,fingerprint:await fingerprint(current)},r.workspace))
            return r;
        const latest=await store.read(),retry=await applyTrainingNote(latest,request);
        return retry.status==='training_note_already_applied'?retry:fail('CONCURRENT_WORKSPACE_CHANGE');
    }catch(e){return fail('PERSISTENCE_RESULT_UNKNOWN',String(e?.message??e));}
}
