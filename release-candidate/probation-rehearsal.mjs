// Local-only probation resolution. No publication, service worker install,
// backup restore or training write. The signed routed bootstrap's receipt
// is scoped by the router to the browser document and exact workspace.
import {fingerprint} from '../rewrite-engine/plan-operations.mjs';
import {verifyPreparedUpdate} from './update-safety.mjs';
import {verifyRetainedIncumbent,verifyStagedCandidate} from './detached-staging.mjs';
const refuse=reason=>({status:'probation_unresolved',reason,mayActivate:false});
export async function readRoutedBootReceipt(indexedDB,token,releaseId){
    const db=await new Promise((resolve,reject)=>{
        const r=indexedDB.open('pursuit-iron-isolated-document-pins-v1');
        r.onupgradeneeded=()=>r.transaction.abort();
        r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
    });
    try{return await new Promise((resolve,reject)=>{
        const t=db.transaction('pins','readonly'),r=t.objectStore('pins').get('boot:'+token+':'+releaseId);
        t.oncomplete=()=>resolve(r.result??null);t.onabort=()=>reject(t.error??Error('BOOT_RECEIPT_READ_ABORTED'));
    });}finally{db.close();}
}
export async function settleRehearsalProbation(args={}){
    const {locks,store,journal,indexedDB,incumbent}=args;
    if(typeof locks?.request!=='function')return refuse('UPDATE_COORDINATOR_LOCK_REQUIRED');
    try{return await locks.request('pursuit-iron:isolated-update-coordinator-v1',{mode:'exclusive',ifAvailable:true},async lock=>{
        if(!lock)return refuse('UPDATE_COORDINATOR_BUSY');
        const record=await journal.read(),pointer=await store.readRehearsalCodePointer(),p=record?.proposal;
        if(record?.state!=='locked'||record.schema!==1||pointer?.state!=='probation'||
            record.reservation?.token!==pointer.token||p?.toRelease!==pointer.active||
            p?.fromRelease!==pointer.previous||p?.manifestFingerprint!==pointer.activeManifest||
            !Number.isSafeInteger(pointer.bootDeadline)||await fingerprint(p)!==record.approvalFingerprint)
            return refuse('EXACT_PROBATION_REQUIRED');
        const expected={revision:p.workspaceRevision,fingerprint:p.workspaceFingerprint};
        const barrier=await store.readAppUpdateBarrier();
        if(barrier?.schema!==1||barrier.token!==pointer.token||barrier.revision!==expected.revision||
            barrier.fingerprint!==expected.fingerprint)return refuse('PROBATION_BARRIER_INVALID');
        const {reservation,...rest}=record;
        const backup=await verifyPreparedUpdate({...args,journal:{read:async()=>({...rest,state:'prepared'}),
            readDeviceKey:()=>journal.readDeviceKey()}});
        if(backup.status!=='prepared_update_verified')return refuse(backup.reason);
        const retained=await verifyRetainedIncumbent({...incumbent,staging:args.staging});
        if(retained.status!=='staged_candidate_verified'||retained.releaseId!==pointer.previous||
            retained.manifestFingerprint!==pointer.previousManifest)return refuse('TRUSTED_ROLLBACK_CODE_REQUIRED');
        const receipt=await readRoutedBootReceipt(indexedDB,pointer.token,pointer.active);
        const exact=receipt?.schema===1&&typeof receipt.documentId==='string'&&receipt.documentId.length>0&&
            receipt.releaseId===pointer.active&&receipt.token===pointer.token&&receipt.manifestFingerprint===pointer.activeManifest&&
            receipt.pointerState==='probation'&&receipt.revision===expected.revision&&receipt.fingerprint===expected.fingerprint&&
            Number.isSafeInteger(receipt.observedAt)&&receipt.observedAt>0&&['healthy','failed'].includes(receipt.state);
        if(receipt!==null&&!exact)return refuse('BOOT_RECEIPT_SCOPE_CONFLICT');
        if(!receipt&&Date.now()<pointer.bootDeadline)return {status:'probation_pending',mayActivate:false};
        const healthy=exact&&receipt.state==='healthy'&&receipt.observedAt<=pointer.bootDeadline;
        if(healthy){
            const candidate=await verifyStagedCandidate(args);
            if(candidate.status!=='staged_candidate_verified'||candidate.manifestFingerprint!==pointer.activeManifest)
                return refuse('HEALTHY_CODE_REVALIDATION_REQUIRED');
        }
        const next=healthy?{...pointer,state:'healthy'}:{...pointer,state:'rolled_back',
            active:pointer.previous,previous:pointer.active,activeManifest:pointer.previousManifest,previousManifest:pointer.activeManifest};
        if(!await store.transitionRehearsalCodePointer({expected,token:pointer.token,prior:pointer,next}))
            return refuse('PROBATION_SELECTION_STALE');
        return {status:healthy?'probation_healthy':'probation_rolled_back',
            reason:healthy?null:receipt?.state==='failed'?'BOOT_FAILED':'BOOT_DEADLINE_EXPIRED',releaseId:next.active,mayActivate:false};
    });}catch{return refuse('PROBATION_RESOLUTION_FAILED');}
}

// Terminal code selection is durable before releasing writes. A crash in
// the gap between release and archive can be replayed without requiring
// the old workspace revision: never rewind subsequent training.
export async function finishRehearsalSelection({locks,store,journal,incumbent,staging,envelope,pinnedKey,context}={}){
    if(typeof locks?.request!=='function')return refuse('UPDATE_COORDINATOR_LOCK_REQUIRED');
    try{return await locks.request('pursuit-iron:isolated-update-coordinator-v1',{mode:'exclusive',ifAvailable:true},async lock=>{
        if(!lock)return refuse('UPDATE_COORDINATOR_BUSY');
        const selection=await store.readRehearsalCodePointer(),record=await journal.read();
        if(!['healthy','rolled_back'].includes(selection?.state))return refuse('TERMINAL_SELECTION_REQUIRED');
        if(!record){
            const archived=await journal.readArchive(selection.token);
            return archived&&JSON.stringify(archived.selection)===JSON.stringify(selection)?
                {status:'selection_finished',releaseId:selection.active,mayActivate:false}:refuse('TERMINAL_JOURNAL_REQUIRED');
        }
        const p=record.proposal;
        if(record.state!=='locked'||record.reservation?.token!==selection.token||
            await fingerprint(p)!==record.approvalFingerprint||
            selection.active!==(selection.state==='healthy'?p.toRelease:p.fromRelease)||
            selection.previous!==(selection.state==='healthy'?p.fromRelease:p.toRelease)||
            (selection.state==='healthy'?selection.activeManifest:selection.previousManifest)!==p.manifestFingerprint)
            return refuse('TERMINAL_SELECTION_SCOPE_CONFLICT');
        const selected=selection.state==='healthy'?
            await verifyStagedCandidate({staging,envelope,pinnedKey,context}):
            await verifyRetainedIncumbent({...incumbent,staging});
        if(selected.status!=='staged_candidate_verified'||selected.releaseId!==selection.active||
            selected.manifestFingerprint!==selection.activeManifest)return refuse('SELECTED_CODE_REVALIDATION_REQUIRED');
        const barrier=await store.readAppUpdateBarrier();
        const expected={revision:p.workspaceRevision,fingerprint:p.workspaceFingerprint};
        if(barrier!==null){
            if(barrier.token!==selection.token||barrier.revision!==expected.revision||barrier.fingerprint!==expected.fingerprint)
                return refuse('TERMINAL_BARRIER_CONFLICT');
            if(!await store.releaseAppUpdateBarrier({expected,token:selection.token}))
                return refuse('TERMINAL_BARRIER_RELEASE_REFUSED');
        }
        if(!await journal.archiveExact(record,selection))return refuse('TERMINAL_ARCHIVE_CONFLICT');
        return {status:'selection_finished',releaseId:selection.active,mayActivate:false};
    });}catch{return refuse('TERMINAL_SELECTION_INTERRUPTED');}
}

// Called by the isolated recovery owner on cold startup, before any
// ordinary training writer is admitted. A waiting probation remains
// read-only. A rolled-back selection needs its retained app booted before
// the caller elects to finish; do not silently authorize another writer.
export async function recoverRehearsalStartup(args={}){
    try{
        const {store,journal}=args;
        const pointer=await store.readRehearsalCodePointer(),barrier=await store.readAppUpdateBarrier();
        const record=await journal.read();
        if(!pointer)return barrier||['locked','reserved'].includes(record?.state)?
            refuse('UNRESOLVED_UPDATE_RESERVATION'):{status:'startup_no_selection',mayActivate:false};
        if(pointer.state==='probation'){
            const outcome=await settleRehearsalProbation(args);
            if(outcome.status==='probation_pending')return outcome;
            if(outcome.status==='probation_rolled_back')
                return {...outcome,status:'startup_rollback_boot_required'};
            if(outcome.status!=='probation_healthy')return outcome;
        }else if(pointer.state==='rolled_back'&&barrier!==null)
            return {status:'startup_rollback_boot_required',releaseId:pointer.active,mayActivate:false};
        else if(!['healthy','rolled_back'].includes(pointer.state))return refuse('STARTUP_SELECTION_INVALID');
        return finishRehearsalSelection(args);
    }catch{return refuse('STARTUP_RECOVERY_FAILED');}
}
