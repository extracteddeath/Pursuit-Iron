import {verifyCoachingDecisionLineage} from './plan-transactions.mjs';
import {verifyFinishedWorkoutRemovalJournal} from './finished-workout-removal-journal.mjs';
import {verifyLegacyProfileArchive} from './legacy-profile-import.mjs';
import {verifyLibraryStageArchive,verifyLibraryMaterialization,verifyInitialTransferAssemblyReceipt} from './legacy-library-stage.mjs';
import {verifyBrowserEngineAuthority} from './browser-engine-authority.mjs';
import {trainingProfileIndex} from './training-profile.mjs';
import {fingerprint,validateWorkspace} from './plan-operations.mjs';
import {reviewFinishedReceiptRepair,readFreestyleRoutines} from './scheduled-workout.mjs';
import {planWeekHistory} from './continuous-history.mjs';
import {injuryJournalIndex} from './injury-journal.mjs';
import {verifyInjuryAdjustmentHistory} from './injury-adjustment.mjs';
import {validGymWorkspace} from './gym-registry.mjs';
import {verifyLegacyInjuryImports} from './legacy-injury-import.mjs';
import {verifyLegacyGymArchive} from './captured-gym-import.mjs';
import {readPinnedWorkoutNotes} from './training-notes.mjs';
import {exerciseFeedbackIndex} from './exercise-feedback.mjs';
import {verifyCsvHistoryImports} from './csv-history-import.mjs';

const VERSION='pursuit-iron-encrypted-workspace-v1',ITERATIONS=600000,MAX=32*1024*1024;
const encoder=new TextEncoder(),decoder=new TextDecoder('utf-8',{fatal:true});
const fail=(reason,detail=null)=>({status:'backup_unresolved',reason,detail});
const passwordOk=p=>typeof p==='string'&&p.length>=12&&p.length<=1024;
const hex=b=>Array.from(b,v=>v.toString(16).padStart(2,'0')).join('');
const unhex=(s,n)=>typeof s==='string'&&s.length===2*n&&/^[0-9a-f]+$/.test(s)?
    Uint8Array.from(s.match(/../g),x=>parseInt(x,16)):null;
const b64=b=>{let s='';for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode(...b.subarray(i,i+8192));return btoa(s);};
const from64=s=>typeof s==='string'&&s.length<=Math.ceil((MAX+16)/3)*4&&
    /^[A-Za-z0-9+/]*={0,2}$/.test(s)&&s.length%4===0?Uint8Array.from(atob(s),c=>c.charCodeAt(0)):null;
async function key(password,salt){
    const material=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveKey']);
    return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:ITERATIONS},
        material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
const summary=w=>({revision:w.revision,plans:w.plans.length,
    ...(w.sekuFit?{sekuFitWeek:w.sekuFit.week,sekuFitSessions:w.sekuFit.history.filter(h=>h.logs.length).length}:{}),
    weeks:w.plans.reduce((n,p)=>n+planWeekHistory(p).length,0),
    finishedWorkouts:(w.finishedWorkouts??[]).length,receipts:(w.coachingReceipts??[]).length,
    notes:(w.trainingNotes??[]).filter(n=>!n.deleted).length,
    exerciseFeedbackRecords:(w.exerciseFeedbackEvents??[]).length,
    injuryReports:(w.injuryEvents??[]).filter(e=>e.action==='report').length,
    activeInjuries:[...injuryJournalIndex(w.injuryEvents).latest.values()].filter(e=>e.action==='report').length,
    legacyInjuryImports:(w.legacyInjuryImports??[]).length,legacyGymImported:!!w.legacyGymImport,
    stagedLegacySources:w.legacyLibraryStage?.batch.results.length??0,
    savedFreestyleRoutines:readFreestyleRoutines(w).routines?.length??0,
    otherStoredHistoryRecords:(w.history??[]).length,
    ...(w.csvHistoryImports?{csvReferenceSets:w.csvHistoryImports.reduce((n,b)=>n+b.rows.length,0),csvReferenceBatches:w.csvHistoryImports.length}:{}),
    originalArchivePresent:!!w.legacyLibraryStage,
    ...(w.legacyLibraryStage?{
        originalHistoryRecords:w.legacyLibraryStage.inventory.history.total,
        originalHistorySavedSource:w.legacyLibraryStage.inventory.history.savedSource,
        originalHistoryDeletedOrUnknownSource:w.legacyLibraryStage.inventory.history.deletedOrUnknownSource,
        originalHistoryAmbiguousSource:w.legacyLibraryStage.inventory.history.ambiguousSource,
        originalArchivedDrafts:(w.legacyLibraryStage.batch.archivedDraftIds??[]).length,
        originalArchivedCycles:w.legacyLibraryStage.batch.results.filter(r=>['completed_cycle_archived','inactive_cycle_archived'].includes(r.status)).length
    }:{}),
    bodyMeasurements:trainingProfileIndex(w.profileEvents).bodyMeasurements.length,
    bodyWeightMeasurements:trainingProfileIndex(w.profileEvents).weights.length,profileConfigured:trainingProfileIndex(w.profileEvents).profileEventId!==null,
    injuryAdjustments:(w.injuryAdjustmentJournal??[]).length,gyms:w.gymRegistry?.gyms.length??0,activeWorkout:!!w.activeWorkout});
// Reuse the existing owners' metadata contracts. Notes and athlete
// feedback are not progression receipts; corrupt metadata must not be
// certified as a healthy encrypted backup or silently discarded on restore.
function metadataFailure(w){
    if(readPinnedWorkoutNotes(w,[]).status!=='pinned_workout_notes_ready')return 'INVALID_BACKUP_TRAINING_NOTES';
    if(exerciseFeedbackIndex(w.exerciseFeedbackEvents).status!=='feedback_index_ready')return 'INVALID_BACKUP_EXERCISE_FEEDBACK';
    return null;
}
async function inspect(w){
    if(!validateWorkspace(w)||w.legacyPercentageShadow===true)return fail('INVALID_BACKUP_WORKSPACE');
    if(!await verifyCsvHistoryImports(w))return fail('INVALID_CSV_REFERENCE_HISTORY');
    if(!await verifyFinishedWorkoutRemovalJournal(w))return fail('INVALID_WORKOUT_REMOVAL_JOURNAL');
    if(w.operationJournal?.some(r=>r.decision?.candidateFingerprint!==undefined||r.decision?.reconsiders!==undefined)&&!verifyCoachingDecisionLineage(w))
        return fail('INVALID_COACHING_DECISION_LINEAGE');
    if(w.activeWorkout)return fail('ACTIVE_WORKOUT_BACKUP_REVIEW_REQUIRED');
    for(const name of ['finishedWorkouts','coachingReceipts','extensionReceipts','warmupReceipts','trainingNotes','history'])
        if(w[name]!==undefined&&!Array.isArray(w[name]))return fail('INVALID_BACKUP_COLLECTION',name);
    const metadata=metadataFailure(w);if(metadata)return fail(metadata);
    if(trainingProfileIndex(w.profileEvents).status!=='training_profile_index_ready')return fail('INVALID_TRAINING_PROFILE_HISTORY');
    if(!await verifyLegacyProfileArchive(w))return fail('INVALID_LEGACY_PROFILE_ARCHIVE');
    if(!await verifyLibraryStageArchive(w))return fail('INVALID_LEGACY_LIBRARY_STAGE');
    if(!await verifyLibraryMaterialization(w))return fail('INVALID_LEGACY_LIBRARY_MATERIALIZATION');
    if(!await verifyInitialTransferAssemblyReceipt(w))return fail('INVALID_INITIAL_TRANSFER_ASSEMBLY_RECEIPT');
    if(!await verifyBrowserEngineAuthority(w))return fail('INVALID_ENGINE_AUTHORITY_RECEIPT');
    if(injuryJournalIndex(w.injuryEvents).status!=='injury_index_ready')return fail('INVALID_INJURY_HISTORY');
    if(!verifyInjuryAdjustmentHistory(w))return fail('INVALID_INJURY_ADJUSTMENT_HISTORY');
    if(!validGymWorkspace(w))return fail('INVALID_GYM_REGISTRY_HISTORY');
    if(!await verifyLegacyInjuryImports(w))return fail('INVALID_LEGACY_INJURY_IMPORT_HISTORY');
    if(!await verifyLegacyGymArchive(w))return fail('INVALID_LEGACY_GYM_ARCHIVE');
    const finished=w.finishedWorkouts??[],ids=new Set();
    for(const snapshot of finished){
        if(!snapshot||typeof snapshot.workoutId!=='string'||ids.has(snapshot.workoutId))
            return fail('DUPLICATE_OR_INVALID_FINISHED_WORKOUT');
        ids.add(snapshot.workoutId);
        const reviewed=reviewFinishedReceiptRepair(w,snapshot.workoutId);
        if(reviewed.status!=='receipt_repair_not_needed')
            return fail('BACKUP_HISTORY_REVIEW_REQUIRED',{workoutId:snapshot.workoutId,reviewed});
    }
    if(readFreestyleRoutines(w).status!=='freestyle_routines_ready')return fail('INVALID_FREESTYLE_ROUTINE_REGISTRY');
    // Receipt-only legacy history stays visible as unmatched evidence,
    // not falsely certified as an original replay.
    return {status:'backup_integrity_ready',summary:summary(w),
        unmatchedReceipts:(w.coachingReceipts??[]).filter(r=>!ids.has(r?.workoutId)).length};
}
export async function createEncryptedWorkspaceBackup(workspace,password){
    if(!passwordOk(password))return fail('BACKUP_PASSPHRASE_REQUIRED');
    try{
        const w=structuredClone(workspace),checked=await inspect(w);
        if(checked.status!=='backup_integrity_ready')return checked;
        const plaintext=encoder.encode(JSON.stringify({workspace:w,fingerprint:await fingerprint(w)}));
        if(plaintext.length>MAX)return fail('BACKUP_SIZE_LIMIT');
        const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
        const header={format:VERSION,iterations:ITERATIONS,salt:hex(salt),iv:hex(iv)};
        const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:encoder.encode(JSON.stringify(header)),tagLength:128},
            await key(password,salt),plaintext);
        return {status:'encrypted_backup_ready',backup:JSON.stringify({...header,ciphertext:b64(new Uint8Array(ciphertext))}),
            summary:checked.summary,unmatchedReceipts:checked.unmatchedReceipts};
    }catch{return fail('BACKUP_EXPORT_UNRESOLVED');}
}
async function decrypt(backup,password){
    if(!passwordOk(password)||typeof backup!=='string'||backup.length>Math.ceil((MAX+16)/3)*4+512)
        return fail('INVALID_BACKUP_INPUT');
    try{
        const {format,iterations,salt,iv,ciphertext,...extra}=JSON.parse(backup);
        if(format!==VERSION||iterations!==ITERATIONS||Object.keys(extra).length)return fail('UNSUPPORTED_BACKUP_FORMAT');
        const s=unhex(salt,16),v=unhex(iv,12),c=from64(ciphertext);
        if(!s||!v||!c||c.length<16)return fail('INVALID_BACKUP_ENVELOPE');
        const header={format,iterations,salt,iv};
        const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:v,additionalData:encoder.encode(JSON.stringify(header)),tagLength:128},
            await key(password,s),c);
        const payload=JSON.parse(decoder.decode(bytes)),w=payload.workspace;
        if(await fingerprint(w)!==payload.fingerprint)return fail('BACKUP_FINGERPRINT_CONFLICT');
        const checked=await inspect(w);
        if(checked.status!=='backup_integrity_ready')return checked;
        return {...checked,workspace:w,fingerprint:payload.fingerprint};
    }catch{return fail('BACKUP_DECRYPTION_OR_INTEGRITY_FAILED');}
}
// Verify a selected encrypted file independently of the destination. Return
// only aggregate coverage; never expose decrypted records or authorize restore.
export async function verifyEncryptedWorkspaceBackup(backup,password){
    const checked=await decrypt(backup,password);
    if(checked.status!=='backup_integrity_ready')return {status:'backup_unresolved',reason:checked.reason};
    return {status:'encrypted_backup_verified',summary:checked.summary,unmatchedReceipts:checked.unmatchedReceipts};
}
// Aggregate exact record differences, not just net counts. A replacement
// with the same number of records may still discard current training data.
// Fingerprints use canonical serialization; duplicate reference rows retain
// multiplicity. No private IDs, raw records or hashes leave this review.
async function replacementCoverage(before,after){
    const index=async records=>{
        const counts=new Map();
        for(const record of records){
            const hash=await fingerprint(record);
            counts.set(hash,(counts.get(hash)??0)+1);
        }
        return counts;
    };
    const rows=[];
    for(const [key,a,b] of [
        ['plans',before.plans,after.plans],
        ...(before.sekuFit||after.sekuFit?[['sekuFit',before.sekuFit?[before.sekuFit]:[],after.sekuFit?[after.sekuFit]:[]]]:[]),
        ['finishedWorkouts',before.finishedWorkouts??[],after.finishedWorkouts??[]],
        ['coachingReceipts',before.coachingReceipts??[],after.coachingReceipts??[]],
        ['history',before.history??[],after.history??[]],
        ...(before.finishedWorkoutRemovalJournal||after.finishedWorkoutRemovalJournal?[['finishedWorkoutRemovalJournal',before.finishedWorkoutRemovalJournal??[],after.finishedWorkoutRemovalJournal??[]]]:[]),
        ...(before.operationJournal?.some(r=>r.decision)||after.operationJournal?.some(r=>r.decision)?[['operationJournal',before.operationJournal??[],after.operationJournal??[]]]:[]),
        ...(before.csvHistoryImports||after.csvHistoryImports?[['csvHistoryImports',before.csvHistoryImports??[],after.csvHistoryImports??[]]]:[]),
        ['trainingNotes',before.trainingNotes??[],after.trainingNotes??[]],
        ['exerciseFeedbackEvents',before.exerciseFeedbackEvents??[],after.exerciseFeedbackEvents??[]],
        ['freestyleRoutineEvents',before.freestyleRoutineEvents??[],after.freestyleRoutineEvents??[]],
        ['profileEvents',before.profileEvents??[],after.profileEvents??[]],
        ['injuryEvents',before.injuryEvents??[],after.injuryEvents??[]]
    ]){
        if(!Array.isArray(a)||!Array.isArray(b))return null;
        const [left,right]=await Promise.all([index(a),index(b)]);
        let retained=0;
        for(const [hash,n] of left)retained+=Math.min(n,right.get(hash)??0);
        rows.push({key,current:a.length,replacement:b.length,identical:retained,currentNotIdentical:a.length-retained,replacementNotIdentical:b.length-retained});
    }
    return rows;
}
// A device that started with this app (not one that carried an original
// archive over) can take in any other device's backup. What it holds itself is
// replaced, so the review counts it and the restore needs a safety copy of it.
const adoptsBackups=w=>w?.engineAuthority?.kind==='fresh'&&w.initialTransferAssembly===undefined;
export async function reviewWorkspaceRestore(current,backup,password){
    if(!validateWorkspace(current)||current.activeWorkout)return fail('INACTIVE_VALID_WORKSPACE_REQUIRED');
    if(!await verifyCsvHistoryImports(current))return fail('INVALID_CURRENT_CSV_REFERENCE_HISTORY');
    if(!await verifyFinishedWorkoutRemovalJournal(current))return fail('INVALID_CURRENT_WORKOUT_REMOVAL_JOURNAL');
    if(current.operationJournal?.some(r=>r.decision?.candidateFingerprint!==undefined||r.decision?.reconsiders!==undefined)&&!verifyCoachingDecisionLineage(current))
        return fail('INVALID_CURRENT_COACHING_DECISION_LINEAGE');
    if(!await verifyBrowserEngineAuthority(current))return fail('INVALID_CURRENT_ENGINE_AUTHORITY');
    const metadata=metadataFailure(current);if(metadata)return fail(metadata.replace('INVALID_BACKUP_','INVALID_CURRENT_'));
    if(trainingProfileIndex(current.profileEvents).status!=='training_profile_index_ready')return fail('INVALID_CURRENT_TRAINING_PROFILE_HISTORY');
    if(!await verifyLegacyProfileArchive(current))return fail('INVALID_CURRENT_LEGACY_PROFILE_ARCHIVE');
    if(!await verifyLibraryStageArchive(current))return fail('INVALID_CURRENT_LEGACY_LIBRARY_STAGE');
    if(!await verifyInitialTransferAssemblyReceipt(current))return fail('INVALID_CURRENT_INITIAL_TRANSFER_ASSEMBLY_RECEIPT');
    if(injuryJournalIndex(current.injuryEvents).status!=='injury_index_ready')return fail('INVALID_CURRENT_INJURY_HISTORY');
    if(!verifyInjuryAdjustmentHistory(current))return fail('INVALID_CURRENT_INJURY_ADJUSTMENT_HISTORY');
    if(!validGymWorkspace(current))return fail('INVALID_CURRENT_GYM_REGISTRY_HISTORY');
    if(!await verifyLegacyInjuryImports(current))return fail('INVALID_CURRENT_LEGACY_INJURY_IMPORT_HISTORY');
    if(!await verifyLegacyGymArchive(current))return fail('INVALID_CURRENT_LEGACY_GYM_ARCHIVE');
    if(readFreestyleRoutines(current).status!=='freestyle_routines_ready')return fail('INVALID_CURRENT_FREESTYLE_ROUTINE_REGISTRY');
    const imported=await decrypt(backup,password);
    if(imported.status!=='backup_integrity_ready')return imported;
    // The original archive/receipt travels as read-only evidence; the
    // destination's existing fresh fence stays unchanged. Setting something up
    // first (a unit, a gym, a program) never locks someone out of their backup.
    const incoming=imported.workspace;
    const sameDevice=JSON.stringify(current.engineAuthority)===JSON.stringify(incoming.engineAuthority);
    const adoptFresh=adoptsBackups(current)&&incoming.engineAuthority!==undefined&&!sameDevice;
    // This device's own earlier copy, from before it took in another device's
    // backup or since: the safety copy of that restore has to go back too.
    const ownCopy=adoptsBackups(current)&&sameDevice;
    const legacyAuthority=incoming.engineAuthority?.kind==='fresh'?
        incoming.freshBackupAdoption?.legacyAuthority:
        incoming.engineAuthority;
    // An inactive transfer's exact assembly may not be restored at an
    // artificial later revision or used to replace a different workspace.
    if(!adoptFresh&&!ownCopy&&(current.initialTransferAssembly!==undefined&&JSON.stringify(current.initialTransferAssembly)!==JSON.stringify(incoming.initialTransferAssembly)||
        incoming.initialTransferAssembly!==undefined&&current.initialTransferAssembly===undefined))
        return fail('RESTORE_INITIAL_TRANSFER_ASSEMBLY_MISMATCH');
    if(current.initialTransferAssembly!==undefined&&current.engineAuthority===undefined)
        return fail('INACTIVE_INITIAL_TRANSFER_RESTORE_REQUIRES_DISPOSITION');
    if(current.engineAuthority!==undefined){
        if(!adoptFresh&&!ownCopy&&(JSON.stringify(current.engineAuthority)!==JSON.stringify(incoming.engineAuthority)||
            JSON.stringify(current.legacyLibraryMaterialization)!==JSON.stringify(incoming.legacyLibraryMaterialization)||
            JSON.stringify(current.legacyLibraryStage)!==JSON.stringify(incoming.legacyLibraryStage)||
            JSON.stringify(current.freshBackupAdoption)!==JSON.stringify(incoming.freshBackupAdoption)))
            return fail('RESTORE_ENGINE_AUTHORITY_MISMATCH');
    }else if(incoming.engineAuthority!==undefined)return fail('RESTORE_ENGINE_AUTHORITY_ADOPTION_REQUIRED');
    const coverage=await replacementCoverage(current,incoming);
    if(!coverage)return fail('INVALID_RESTORE_COVERAGE_COLLECTION');
    const proposal={policyVersion:'workspace-restore-v1',currentRevision:current.revision,
        currentFingerprint:await fingerprint(current),sourceFingerprint:imported.fingerprint,
        encryptedFileFingerprint:await fingerprint(backup),before:summary(current),after:imported.summary,
        unmatchedReceipts:imported.unmatchedReceipts,replacementCoverage:coverage,discardsCurrentUndo:true,mayAutoApply:false,
        ...(adoptFresh?{freshDeviceAdoption:{sourceAuthority:structuredClone(incoming.engineAuthority),
            destinationAuthority:structuredClone(current.engineAuthority),
            ...(legacyAuthority?{legacyAuthority:structuredClone(legacyAuthority)}:{})}}:{})};
    return {status:'workspace_restore_review',proposal,approvalFingerprint:await fingerprint(proposal)};
}
export async function restoreWorkspaceBackup(store,{backup,password,review,approval,safetyBackup,safetyPassword}={}){
    if(typeof store?.read!=='function'||typeof store?.compareAndSwapRestore!=='function')
        return fail('RESTORE_STORE_REQUIRED');
    try{
        const current=await store.read(),fresh=await reviewWorkspaceRestore(current,backup,password);
        if(fresh.status!=='workspace_restore_review')return fresh;
        if(approval?.accepted!==true||approval.fingerprint!==fresh.approvalFingerprint||
            review?.approvalFingerprint!==fresh.approvalFingerprint||
            await fingerprint(review.proposal)!==fresh.approvalFingerprint)
            return fail('EXACT_RESTORE_APPROVAL_REQUIRED',fresh);
        // Require a decryptable encrypted safety copy of the exact current
        // data. UI must separately offer/save the file; bytes alone cannot
        // prove that an external download completed.
        const safety=await decrypt(safetyBackup,safetyPassword);
        if(safety.status!=='backup_integrity_ready'||safety.fingerprint!==fresh.proposal.currentFingerprint)
            return fail('CURRENT_SAFETY_BACKUP_REQUIRED');
        const imported=await decrypt(backup,password);
        if(imported.status!=='backup_integrity_ready'||imported.fingerprint!==fresh.proposal.sourceFingerprint)
            return fail('BACKUP_CHANGED_DURING_RESTORE');
        const next=structuredClone(imported.workspace);
        if(fresh.proposal.freshDeviceAdoption){
            // Exact source and destination receipts are bound to review;
            // retain the local origin owner, not the foreign device marker.
            const adoption=fresh.proposal.freshDeviceAdoption;
            if(!adoptsBackups(current)||
                JSON.stringify(adoption.sourceAuthority)!==JSON.stringify(next.engineAuthority)||
                JSON.stringify(adoption.destinationAuthority)!==JSON.stringify(current.engineAuthority))
                return fail('FRESH_DEVICE_ADOPTION_STALE');
            next.engineAuthority=structuredClone(current.engineAuthority);
            const evidence={schemaVersion:1,sourceAuthority:adoption.sourceAuthority,
                ...(adoption.legacyAuthority?{legacyAuthority:adoption.legacyAuthority}:{}),
                sourceFingerprint:imported.fingerprint,approvalFingerprint:fresh.approvalFingerprint};
            next.freshBackupAdoption={...evidence,integrityFingerprint:await fingerprint(evidence)};
        }
        next.revision=Math.max(current.revision,next.revision)+1;
        if(!Number.isSafeInteger(next.revision)||next.revision>=Number.MAX_SAFE_INTEGER)return fail('RESTORE_REVISION_EXHAUSTED');
        delete next.operationUndo;
        delete next.finishedWorkoutRemovalUndo;
        if(!await verifyBrowserEngineAuthority(next))return fail('INVALID_ADOPTED_ENGINE_AUTHORITY');
        // Preserve imported journals/actuals and never manufacture PRs.
        const ok=await store.compareAndSwapRestore({revision:current.revision,fingerprint:fresh.proposal.currentFingerprint},next);
        return ok===true?{status:'workspace_restored',summary:summary(next),notifyNewPR:false}:fail('CONCURRENT_WORKSPACE_CHANGE');
    }catch{return fail('RESTORE_PERSISTENCE_RESULT_UNKNOWN');}
}
