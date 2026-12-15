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
