// App updates and engine/program migration are separate authorities.
// This prepares an exact, encrypted, durable safety record. It never
// restores old training data or activates a service worker. A later
// exclusive runtime handoff must consume the prepared record.
import {fingerprint} from '../rewrite-engine/plan-operations.mjs';
import {createEncryptedWorkspaceBackup,verifyEncryptedWorkspaceBackup,reviewWorkspaceRestore} from '../rewrite-engine/workspace-backup.mjs';
const refuse=reason=>({status:'update_unresolved',reason,mayActivate:false});
const hex=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const channelOk=c=>['stable','experimental'].includes(c);
const positive=n=>Number.isSafeInteger(n)&&n>0;
const decode64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const encode64=b=>btoa(String.fromCharCode(...new Uint8Array(b)));
async function automaticSecret(){
    // Per-update random passphrase for the canonical encrypted backup.
    // Non-extractable wrapping key and ciphertext are stored atomically
    // in the device's isolated journal, not in preferences/localStorage.
    const password=encode64(crypto.getRandomValues(new Uint8Array(32)));
    const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
    const iv=crypto.getRandomValues(new Uint8Array(12));
    const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(password));
    return {password,key,wrapped:{iv:encode64(iv),ciphertext:encode64(cipher)}};
}
async function recoverySecret(record,journal,password){
    if(!record.deviceRecovery)return password;
    const key=await journal.readDeviceKey();
    if(!key||key.extractable!==false||key.algorithm?.name!=='AES-GCM')throw Error('DEVICE_RECOVERY_KEY_MISSING');
    const {iv,ciphertext}=record.deviceRecovery;
    return new TextDecoder('utf-8',{fatal:true}).decode(await crypto.subtle.decrypt(
        {name:'AES-GCM',iv:decode64(iv)},key,decode64(ciphertext)));
}
const stableOrigin=s=>{try{return new URL(s).origin===s;}catch{return false;}};
async function authenticateRelease(envelope,pinnedKey,{origin,channel,current}={},incumbent=false){
    try{
        if(!stableOrigin(origin)||!channelOk(channel)||!current||!positive(current.sequence)||
            typeof current.releaseId!=='string'||!positive(current.workspaceSchema)||
            !envelope||typeof envelope.payload!=='string'||envelope.payload.length>4*1024*1024||
            typeof envelope.signature!=='string'||envelope.signature.length!==88)
            return refuse('EXACT_UPDATE_CONTEXT_REQUIRED');
        const key=await crypto.subtle.importKey('spki',pinnedKey,{name:'Ed25519'},false,['verify']);
        if(!await crypto.subtle.verify('Ed25519',key,decode64(envelope.signature),new TextEncoder().encode(envelope.payload)))
            return refuse('RELEASE_SIGNATURE_INVALID');
        const m=JSON.parse(envelope.payload);
        if(m.schema!==1||m.kind!=='isolated-rehearsal'||m.publishAllowed!==false||m.origin!==origin||
            m.channel!==channel||!positive(m.sequence)||!positive(m.workspaceSchema)||
            !/^[a-f0-9]{40}$/.test(m.sourceCommit??'')||
            m.releaseId!==m.channel+'-'+m.sequence+'-'+m.sourceCommit||
            !m.files||Object.keys(m.files).length<3||!m.files['index.html']||!m.files['sw.js']||
            Object.entries(m.files).some(([path,x])=>!/^[a-zA-Z0-9_.-]+(?:\/[a-zA-Z0-9_.-]+)*$/.test(path)||
                path.split('/').some(p=>p==='.'||p==='..'||p.startsWith('.'))||!hex(x?.sha256)||!Number.isSafeInteger(x.bytes)||x.bytes<0))
            return refuse('RELEASE_SCOPE_MISMATCH');
        if(incumbent){
            if(m.sequence!==current.sequence||m.releaseId!==current.releaseId||
                await fingerprint(envelope.payload)!==current.manifestFingerprint)
                return refuse('INCUMBENT_IDENTITY_MISMATCH');
        }else if(m.sequence<=current.sequence||m.releaseId===current.releaseId)return refuse('UPDATE_NOT_NEWER');
        if(m.workspaceSchema!==current.workspaceSchema||!Array.isArray(m.readableWorkspaceSchemas)||
            !m.readableWorkspaceSchemas.includes(current.workspaceSchema))
            return refuse('UPDATE_REQUIRES_SEPARATE_SCHEMA_MIGRATION');
        return {status:'candidate_authenticated',manifest:m,manifestFingerprint:await fingerprint(envelope.payload)};
    }catch{return refuse('RELEASE_AUTHENTICATION_FAILED');}
}
export const authenticateCandidate=(envelope,pinnedKey,context)=>authenticateRelease(envelope,pinnedKey,context,false);
// The current identity and manifest fingerprint must be supplied by trusted
// startup authority, never derived from a downloaded replacement envelope.
export const authenticateIncumbent=(envelope,pinnedKey,context)=>authenticateRelease(envelope,pinnedKey,context,true);
export async function reviewAppUpdate({store,envelope,pinnedKey,context}={}){
    try{
        const target=await authenticateCandidate(envelope,pinnedKey,context);
        if(target.status!=='candidate_authenticated')return target;
        const w=await store.read();
        if(w.activeWorkout)return refuse('FINISH_WORKOUT_BEFORE_UPDATE');
        const proposal={policy:'app-update-safety-v1',origin:context.origin,channel:context.channel,
            fromRelease:context.current.releaseId,fromSequence:context.current.sequence,
            toRelease:target.manifest.releaseId,toSequence:target.manifest.sequence,
            workspaceSchema:context.current.workspaceSchema,manifestFingerprint:target.manifestFingerprint,
            workspaceRevision:w.revision,workspaceFingerprint:await fingerprint(w)};
        return {status:'app_update_review',proposal,approvalFingerprint:await fingerprint(proposal),mayActivate:false};
    }catch{return refuse('UPDATE_WORKSPACE_REVIEW_FAILED');}
}
export async function prepareAppUpdate({store,journal,envelope,pinnedKey,context,review,approval,password}={}){
    try{
        if(review?.status!=='app_update_review'||approval?.accepted!==true||
            approval.fingerprint!==review.approvalFingerprint||await fingerprint(review.proposal)!==review.approvalFingerprint)
            return refuse('EXACT_UPDATE_APPROVAL_REQUIRED');
        const fresh=await reviewAppUpdate({store,envelope,pinnedKey,context});
        if(fresh.status!=='app_update_review'||fresh.approvalFingerprint!==review.approvalFingerprint)
            return refuse(fresh.reason??'UPDATE_REVIEW_STALE');
        const w=await store.read(),p=fresh.proposal;
        if(w.activeWorkout||w.revision!==p.workspaceRevision||await fingerprint(w)!==p.workspaceFingerprint)
            return refuse('UPDATE_WORKSPACE_CHANGED');
        const device=password===undefined?await automaticSecret():null;
        if(device)password=device.password;
        const backup=await createEncryptedWorkspaceBackup(w,password);
        if(backup.status!=='encrypted_backup_ready')return refuse(backup.reason??'UPDATE_BACKUP_FAILED');
        const verified=await verifyEncryptedWorkspaceBackup(backup.backup,password);
        const exact=await reviewWorkspaceRestore(w,backup.backup,password);
        if(verified.status!=='encrypted_backup_verified'||exact.status!=='workspace_restore_review'||
            exact.proposal.sourceFingerprint!==p.workspaceFingerprint)return refuse('UPDATE_BACKUP_NOT_EXACT');
        const record={schema:1,state:'prepared',proposal:p,approvalFingerprint:fresh.approvalFingerprint,
            encryptedBackup:backup.backup,backupFingerprint:await fingerprint(backup.backup),
            ...(device?{deviceRecovery:device.wrapped}:{})};
        const current=await store.read();
        if(current.activeWorkout||await fingerprint(current)!==p.workspaceFingerprint)
            return refuse('UPDATE_WORKSPACE_CHANGED');
        if(!await journal.create(record,device?.key))return refuse('UPDATE_ALREADY_PREPARED');
        const durable=await journal.read();
        if(await fingerprint(durable)!==await fingerprint(record))return refuse('UPDATE_JOURNAL_WRITE_UNVERIFIED');
        // The authoritative store is still live until the runtime adapter
        // acquires a real write barrier. Recheck again at that boundary.
        const after=await store.read();
        if(after.activeWorkout||await fingerprint(after)!==p.workspaceFingerprint)
            return refuse('UPDATE_WORKSPACE_CHANGED_AFTER_PREPARE');
        return {status:'app_update_prepared',approvalFingerprint:fresh.approvalFingerprint,
            backupVerified:true,mayActivate:false};
    }catch{return refuse('UPDATE_PREPARATION_FAILED');}
}
// Read-only cold replay. A healthy mount without an exact source is not
// enough; a later adapter must freeze writes before boot probation.
export async function verifyPreparedUpdate({store,journal,envelope,pinnedKey,context,password}={}){
    try{
        const record=await journal.read(),p=record?.proposal;
        if(record?.schema!==1||record.state!=='prepared'||await fingerprint(p)!==record.approvalFingerprint||
            await fingerprint(record.encryptedBackup)!==record.backupFingerprint)
            return refuse('UPDATE_JOURNAL_INVALID');
        const fresh=await reviewAppUpdate({store,envelope,pinnedKey,context});
        if(fresh.status!=='app_update_review'||fresh.approvalFingerprint!==record.approvalFingerprint)
            return refuse(fresh.reason??'UPDATE_REVIEW_STALE');
        const secret=await recoverySecret(record,journal,password);
        const w=await store.read(),r=await reviewWorkspaceRestore(w,record.encryptedBackup,secret);
        if(r.status!=='workspace_restore_review'||r.proposal.sourceFingerprint!==p.workspaceFingerprint||
            await fingerprint(await store.read())!==p.workspaceFingerprint)return refuse('UPDATE_BACKUP_OR_SOURCE_CHANGED');
        return {status:'prepared_update_verified',backupVerified:true,mayActivate:false};
    }catch{return refuse('UPDATE_JOURNAL_REPLAY_FAILED');}
}
// Historical backup audit is deliberately separate from startup/restore.
// The current workspace may have progressed; verify the exact archived
// source and terminal release scope without exposing decrypted records.
export async function verifyArchivedUpdateBackup({store,journal,token,password}={}){
    try{
        if(!hex(token))return refuse('EXACT_ARCHIVE_TOKEN_REQUIRED');
        const archive=await journal.readArchive(token),record=archive?.record,p=record?.proposal,selection=archive?.selection;
        if(archive?.schema!==1||record?.schema!==1||record.state!=='locked'||record.reservation?.schema!==1||
            p?.policy!=='app-update-safety-v1'||!stableOrigin(p.origin)||!channelOk(p.channel)||
            !positive(p.fromSequence)||!positive(p.toSequence)||p.toSequence<=p.fromSequence||
            typeof p.fromRelease!=='string'||typeof p.toRelease!=='string'||p.fromRelease===p.toRelease||
            !positive(p.workspaceSchema)||!Number.isSafeInteger(p.workspaceRevision)||p.workspaceRevision<0||
            !hex(p.workspaceFingerprint)||!hex(p.manifestFingerprint)||
            record.reservation.token!==token||record.reservation.releaseId!==p?.toRelease||
            record.reservation.manifestFingerprint!==p?.manifestFingerprint||
            selection?.schema!==1||selection.token!==token||!['healthy','rolled_back'].includes(selection.state)||
            selection.active!==(selection.state==='healthy'?p.toRelease:p.fromRelease)||
            selection.previous!==(selection.state==='healthy'?p.fromRelease:p.toRelease)||
            (selection.state==='healthy'?selection.activeManifest:selection.previousManifest)!==p.manifestFingerprint||
            selection.workspaceSchema!==p.workspaceSchema||
            await fingerprint(p)!==record.approvalFingerprint||
            await fingerprint(record.encryptedBackup)!==record.backupFingerprint)
            return refuse('ARCHIVED_UPDATE_SCOPE_CONFLICT');
        const before=await store.read(),beforeHash=await fingerprint(before);
        if(before.activeWorkout)return refuse('INACTIVE_ARCHIVE_AUDIT_REQUIRED');
        // A historical audit is not authority to accept a workspace rewind.
        if(!Number.isSafeInteger(before.revision)||before.revision<p.workspaceRevision)
            return refuse('ARCHIVED_UPDATE_REVISION_CONFLICT');
        const secret=await recoverySecret(record,{readDeviceKey:()=>journal.readArchiveDeviceKey(token)},password);
        const reviewed=await reviewWorkspaceRestore(before,record.encryptedBackup,secret);
        if(reviewed.status!=='workspace_restore_review'||reviewed.proposal.sourceFingerprint!==p.workspaceFingerprint||
            reviewed.proposal.after.revision!==p.workspaceRevision)
            return refuse('ARCHIVED_UPDATE_BACKUP_CONFLICT');
        if(await fingerprint(await store.read())!==beforeHash||
            await fingerprint(await journal.readArchive(token))!==await fingerprint(archive))
            return refuse('ARCHIVED_UPDATE_AUDIT_STALE');
        return {status:'archived_update_backup_verified',sourceRevision:p.workspaceRevision,
            currentRevision:before.revision,sourceFingerprint:p.workspaceFingerprint,backupRetained:true,mayRestore:false,mayActivate:false};
    }catch{return refuse('ARCHIVED_UPDATE_AUDIT_FAILED');}
}
// A locked preparation may become stale after ordinary training resumes.
// Explicitly discard only that exact pending preparation, never a live or
// probationary update. A fresh review and backup are required for retry.
export async function reviewPreparedUpdateDiscard({journal}={}){
    try{
        const record=await journal.read();
        if(record?.schema!==1||record.state!=='prepared')return refuse('NO_DISCARDABLE_PREPARATION');
        const proposal={policy:'discard-prepared-update-v1',recordFingerprint:await fingerprint(record),
            toRelease:record.proposal?.toRelease??null};
        return {status:'prepared_update_discard_review',proposal,approvalFingerprint:await fingerprint(proposal),mayActivate:false};
    }catch{return refuse('DISCARD_REVIEW_FAILED');}
}
export async function discardPreparedUpdate({journal,review,approval}={}){
    try{
        if(review?.status!=='prepared_update_discard_review'||approval?.accepted!==true||
            approval.fingerprint!==review.approvalFingerprint||
            await fingerprint(review.proposal)!==review.approvalFingerprint)
            return refuse('EXACT_DISCARD_APPROVAL_REQUIRED');
        const record=await journal.read();
        if(record?.schema!==1||record.state!=='prepared'||
            await fingerprint(record)!==review.proposal.recordFingerprint||
            record.proposal?.toRelease!==review.proposal.toRelease)
            return refuse('DISCARD_REVIEW_STALE');
        // Compare inside the strict IDB transaction, not merely before it.
        if(!await journal.discardExact(record))return refuse('DISCARD_REVIEW_STALE');
        return {status:'prepared_update_discarded',mayActivate:false};
    }catch{return refuse('DISCARD_FAILED');}
}
// Separate strict-durability journal; never writes or clears training DB.
export async function openUpdateJournal(indexedDB){
    const db=await new Promise((resolve,reject)=>{
        const r=indexedDB.open('pursuit-iron-isolated-update-journal-v1',1);
        r.onupgradeneeded=()=>r.result.createObjectStore('updates');
        r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
        r.onblocked=()=>reject(Error('UPDATE_JOURNAL_BLOCKED'));
    });
    const tx=(write,record,key,entry='pending')=>new Promise((resolve,reject)=>{
        const t=write?db.transaction('updates','readwrite',{durability:'strict'}):db.transaction('updates','readonly');
        const s=t.objectStore('updates'),r=s.get(entry);let value;
        r.onsuccess=()=>{if(write){value=r.result===undefined;if(value){
            s.add(structuredClone(record),'pending');
            if(key)s.add(key,'device-key');
        }}else value=r.result??null;};
        t.oncomplete=()=>resolve(value);t.onabort=()=>reject(t.error??Error('UPDATE_JOURNAL_ABORTED'));
    });
    const discardExact=expected=>new Promise((resolve,reject)=>{
        const t=db.transaction('updates','readwrite',{durability:'strict'});
        const s=t.objectStore('updates'),r=s.get('pending');let removed=false;
        r.onsuccess=()=>{
            if(r.result?.schema!==1||r.result.state!=='prepared'||
                JSON.stringify(r.result)!==JSON.stringify(expected))return;
            s.delete('pending');s.delete('device-key');removed=true;
        };
        t.oncomplete=()=>resolve(removed);
        t.onabort=()=>reject(t.error??Error('UPDATE_DISCARD_ABORTED'));
    });
    // Only the reversible, non-activation reservation states are accepted.
    // Retain the exact encrypted backup and device key through interruption.
    const transitionReservation=(expected,next)=>new Promise((resolve,reject)=>{
        const t=db.transaction('updates','readwrite',{durability:'strict'}),s=t.objectStore('updates'),r=s.get('pending');let changed=false;
        r.onsuccess=()=>{
            if(JSON.stringify(r.result)!==JSON.stringify(expected))return;
            const allowed=(expected?.state==='prepared'&&next?.state==='reserved')||
                (expected?.state==='reserved'&&['prepared','locked','aborting'].includes(next?.state))||
                (expected?.state==='locked'&&['prepared','aborting'].includes(next?.state))||
                (expected?.state==='aborting'&&next?.state==='prepared');
            const base=x=>{const {state,reservation,...rest}=x;return rest;};
            if(!allowed||expected.schema!==1||next.schema!==1||
                JSON.stringify(base(expected))!==JSON.stringify(base(next)))return;
            const valid=x=>x.state==='prepared'?x.reservation===undefined:
                x.reservation?.schema===1&&hex(x.reservation.token)&&
                x.reservation.manifestFingerprint===x.proposal.manifestFingerprint&&
                x.reservation.releaseId===x.proposal.toRelease;
            if(!valid(expected)||!valid(next)||
                (['locked','aborting'].includes(next.state)&&JSON.stringify(expected.reservation)!==JSON.stringify(next.reservation)))return;
            s.put(structuredClone(next),'pending');changed=true;
        };
        t.oncomplete=()=>resolve(changed);t.onabort=()=>reject(t.error??Error('UPDATE_RESERVATION_ABORTED'));
    });
    // Archive the exact locked record and device key together. The caller
    // must first establish a terminal durable code selection and release
    // its barrier; a crash before this transaction leaves recovery possible.
    const archiveExact=(expected,selection)=>new Promise((resolve,reject)=>{
        const t=db.transaction('updates','readwrite',{durability:'strict'}),s=t.objectStore('updates'),r=s.get('pending');let archived=false;
        r.onsuccess=()=>{
            if(JSON.stringify(r.result)!==JSON.stringify(expected)||expected?.state!=='locked'||
                selection?.token!==expected.reservation?.token||!hex(selection.token)||
                !['healthy','rolled_back'].includes(selection.state)||
                selection.active!==(selection.state==='healthy'?expected.proposal.toRelease:expected.proposal.fromRelease))return;
            const key=s.get('device-key');
            key.onsuccess=()=>{
                if(expected.deviceRecovery&&!key.result){t.abort();return;}
                s.add({schema:1,record:expected,selection},'archive:'+selection.token);
                if(key.result)s.add(key.result,'archive-key:'+selection.token);
                s.delete('pending');s.delete('device-key');archived=true;
            };
        };
        t.oncomplete=()=>resolve(archived);t.onabort=()=>reject(t.error??Error('UPDATE_ARCHIVE_ABORTED'));
    });
    db.onversionchange=()=>db.close();
    return {read:()=>tx(false),readDeviceKey:()=>tx(false,undefined,undefined,'device-key'),
        create:(r,key)=>tx(true,r,key),discardExact,transitionReservation,archiveExact,readArchive:token=>tx(false,undefined,undefined,'archive:'+token),
        readArchiveDeviceKey:token=>tx(false,undefined,undefined,'archive-key:'+token),close:()=>db.close()};
}
