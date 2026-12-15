import {fingerprint} from './plan-operations.mjs';
import {restoreWorkout} from './session-runtime.mjs';
import {verifyLibraryMaterialization,reviewInitialTransferAssembly,verifyInitialTransferAssemblyReceipt,reviewSavedInitialTransfer} from './legacy-library-stage.mjs';
import {verifyBrowserEngineAuthority,verifyFreshAuthorityGenesis} from './browser-engine-authority.mjs';

import {ENGINE_WORKSPACE_DB,ENGINE_AUTHORITY_FENCE_KEY} from '../modules/app-storage-ownership.js';
export const REWRITE_WORKSPACE_DB=ENGINE_WORKSPACE_DB;
const STORE='workspace',KEY='current',UPDATE_BARRIER='app-update-write-barrier-v1',CODE_POINTER='app-update-code-pointer-rehearsal-v1';
const fail=code=>{throw Object.assign(new Error(code),{code});};
const valid=w=>w&&Number.isSafeInteger(w.revision)&&w.revision>=0&&
    Array.isArray(w.plans)&&w.plans.length<=1000&&
    w.legacyPercentageShadow!==true&&w.activeWorkout?.issuance?.legacyPercentageShadow!==true;
const hash=async w=>fingerprint(w);

// Single authoritative snapshot, not a second calculation path. Explicit
// initialization only. The app's origin ownership lock must already be held.
// Migration/activation and backup import are separate reviewed operations.
export async function openBrowserWorkspaceStore({indexedDB,ownership,authorityGuard}={}){
    if(typeof indexedDB?.open!=='function'||typeof ownership?.require!=='function'||
        typeof ownership?.writable!=='function')fail('WORKSPACE_STORAGE_CONTRACT_REQUIRED');
    ownership.require();
    const owned=()=>{
        if(!ownership.writable())fail('WORKSPACE_OWNERSHIP_REQUIRED');
        if(authorityGuard!==undefined&&authorityGuard()!==true)fail('WORKSPACE_ENGINE_AUTHORITY_CHANGED');
    };
    owned();
    const db=await new Promise((resolve,reject)=>{
        const request=indexedDB.open(REWRITE_WORKSPACE_DB,1);
        request.onupgradeneeded=()=>request.result.createObjectStore(STORE);
        request.onerror=()=>reject(request.error);
        request.onblocked=()=>reject(Object.assign(new Error('WORKSPACE_DATABASE_BLOCKED'),{code:'WORKSPACE_DATABASE_BLOCKED'}));
        request.onsuccess=()=>resolve(request.result);
    });
    let closed=false,cached=null;
    const close=()=>{closed=true;cached=null;db.close();};
    db.onversionchange=close;
    const current=()=>{owned();if(closed)fail('WORKSPACE_DATABASE_CLOSED');};
    function transaction(mode,callback,barrierOperation=false){
        current();
        return new Promise((resolve,reject)=>{
            const tx=mode==='readwrite'?db.transaction(STORE,mode,{durability:'strict'}):db.transaction(STORE,mode);
            let result,error;
            tx.oncomplete=()=>resolve(result);
            tx.onabort=()=>reject(error??tx.error??new Error('WORKSPACE_TRANSACTION_ABORTED'));
            const finish=v=>{result=v;};
            const stop=e=>{error=e;tx.abort();};
            const store=tx.objectStore(STORE);
            const readCurrent=barrier=>{
                const request=store.get(KEY);
                request.onsuccess=()=>{
                    try{current();callback(request.result??null,store,finish,barrier);}
                    catch(e){stop(e);}
                };
            };
            // All authoritative writes share this same IDB transaction scope.
            // A concurrent CAS either wins before the barrier's exact-source
            // check, or sees the durable barrier and cannot write.
            if(mode==='readwrite'||barrierOperation){
                const gate=store.get(UPDATE_BARRIER);
                gate.onsuccess=()=>{
                    try{
                        current();
                        if(gate.result!==undefined&&!barrierOperation)fail('WORKSPACE_APP_UPDATE_WRITE_LOCK');
                        readCurrent(gate.result);
                    }catch(e){stop(e);}
                };
            }else readCurrent(undefined);
        });
    }
    const readRaw=()=>transaction('readonly',(raw,store,finish)=>finish(raw));
    async function decode(raw){
        if(raw===null)return null;
        if(typeof raw!=='string')fail('WORKSPACE_ENVELOPE_INVALID');
        if(cached?.raw===raw)return cached;
        let envelope;
        try{envelope=JSON.parse(raw);}catch{fail('WORKSPACE_ENVELOPE_INVALID');}
        const w=envelope?.workspace;
        if(envelope?.schemaVersion!==1||!valid(w)||await hash(w)!==envelope.fingerprint)
            fail('WORKSPACE_INTEGRITY_CONFLICT');
        if(w.activeWorkout){
            const replay=restoreWorkout(w.activeWorkout);
            if(replay.status!=='session_ready'||replay.state.status!=='active'||
                JSON.stringify(replay.state)!==JSON.stringify(w.activeWorkout))
                fail('WORKSPACE_ACTIVE_REPLAY_CONFLICT');
        }
        current();
        cached={raw,workspace:w,fingerprint:envelope.fingerprint};
        return cached;
    }
    async function encode(w){
        if(!valid(w))fail('INVALID_WORKSPACE_REPLACEMENT');
        // Normalize JSON storage once; digest the same representation that
        // is later read. Canonical hashing rejects unsupported values first.
        const digest=await hash(w),workspace=JSON.parse(JSON.stringify(w));
        if(await hash(workspace)!==digest)fail('WORKSPACE_SERIALIZATION_CONFLICT');
        if(workspace.activeWorkout){
            const replay=restoreWorkout(workspace.activeWorkout);
            if(replay.status!=='session_ready'||replay.state.status!=='active'||
                JSON.stringify(replay.state)!==JSON.stringify(workspace.activeWorkout))
                fail('WORKSPACE_ACTIVE_REPLAY_CONFLICT');
        }
        const raw=JSON.stringify({schemaVersion:1,workspace,fingerprint:digest});
        return {raw,workspace,fingerprint:digest};
    }
    async function replace(expected,next,restoring=false){
        expected=structuredClone(expected);next=structuredClone(next);
        if(!Number.isSafeInteger(expected?.revision)||typeof expected?.fingerprint!=='string'||
            !Number.isSafeInteger(next?.revision)||(restoring?next.revision<=expected.revision:next.revision!==expected.revision+1))
            fail('INVALID_WORKSPACE_CAS');
        const prior=await decode(await readRaw());
        if(!prior||prior.workspace.revision!==expected.revision||prior.fingerprint!==expected.fingerprint)
            return false;
        if(restoring&&(prior.workspace.activeWorkout||next.activeWorkout))fail('ACTIVE_WORKOUT_RESTORE_LOCK');
        // Once a library is materialized, normal training and plan writes
        // must carry the exact original archive and migration receipt.
        // Only the separately reviewed restore operation may replace a
        // complete workspace. No per-set re-generation of archived plans.
        const adopting=restoring&&next.freshBackupAdoption!==undefined&&
            JSON.stringify(prior.workspace.engineAuthority)===JSON.stringify(next.engineAuthority)&&
            await verifyFreshAuthorityGenesis(prior.workspace)&&await verifyBrowserEngineAuthority(next);
        if(!adopting&&JSON.stringify(prior.workspace.freshBackupAdoption)!==JSON.stringify(next.freshBackupAdoption))
            fail('BACKUP_ADOPTION_RECEIPT_IMMUTABLE');
        const oldMigration=prior.workspace.legacyLibraryMaterialization;
        const newMigration=next.legacyLibraryMaterialization;
        if(!restoring&&oldMigration!==undefined){
            if(JSON.stringify(oldMigration)!==JSON.stringify(newMigration)||
                JSON.stringify(prior.workspace.legacyLibraryStage)!==JSON.stringify(next.legacyLibraryStage))
                fail('MATERIALIZED_LIBRARY_ARCHIVE_IMMUTABLE');
        }else if(newMigration!==undefined&&!await verifyLibraryMaterialization(next))
            fail('INVALID_LIBRARY_MATERIALIZATION_RECEIPT');
        // The exact reviewed initial assembly may only be installed by the
        // dedicated empty-store transaction below; retain its provenance.
        const oldAssembly=prior.workspace.initialTransferAssembly,newAssembly=next.initialTransferAssembly;
        if(oldAssembly!==undefined&&JSON.stringify(oldAssembly)!==JSON.stringify(newAssembly))
            fail('INITIAL_TRANSFER_ASSEMBLY_IMMUTABLE');
        if(newAssembly!==undefined&&oldAssembly===undefined&&!adopting)
            fail('INVALID_INITIAL_TRANSFER_ASSEMBLY_ASSIGNMENT');
        const oldAuthority=prior.workspace.engineAuthority,newAuthority=next.engineAuthority;
        if(oldAssembly!==undefined&&oldAuthority===undefined){
            // Inactive initial transfers are not a training workspace.
            // The sole permitted CAS is the exact authority assignment;
            // all other writes require discard and a fresh reviewed save.
            const {revision:nextRevision,engineAuthority:assigned,...nextBase}=next;
            const {revision:priorRevision,...priorBase}=prior.workspace;
            if(restoring||!assigned||!await verifyInitialTransferAssemblyReceipt(prior.workspace)||
                JSON.stringify(priorBase)!==JSON.stringify(nextBase))
                fail('INACTIVE_INITIAL_TRANSFER_WRITE_LOCK');
        }
        // Once assigned, even a restore cannot silently erase or replace
        // this device's owner. Cross-device adoption is a separate review.
        if(oldAuthority!==undefined){
            if(JSON.stringify(oldAuthority)!==JSON.stringify(newAuthority)||
                (!adopting&&(JSON.stringify(oldMigration)!==JSON.stringify(newMigration)||
                JSON.stringify(prior.workspace.legacyLibraryStage)!==JSON.stringify(next.legacyLibraryStage))))
                fail('ENGINE_AUTHORITY_RECEIPT_IMMUTABLE');
        }else if(newAuthority!==undefined){
            if(restoring||newAuthority.kind==='fresh'||!await verifyBrowserEngineAuthority(next))fail('INVALID_ENGINE_AUTHORITY_ASSIGNMENT');
        }
        const replacement=await encode(next);
        const committed=await transaction('readwrite',(actual,store,finish)=>{
            if(actual!==prior.raw){finish(false);return;}
            store.put(replacement.raw,KEY);finish(true);
        });
        // encode already independently verified normalized bytes and active
        // replay. Reuse that exact immutable snapshot only after IDB commits.
        // Every subsequent read still fetches durable raw bytes; any changed
        // bytes force full decode/hash/replay, including a competing writer.
        if(committed&&!closed)cached=replacement;
        return committed;
    }
    return {
        close,
        // Engine-owned primitive for a future reviewed update coordinator.
        // Caller must persist its random token in the verified update journal
        // BEFORE acquisition. Not wired to any UI or service worker yet.
        // Rehearsal-only code selection metadata. No runtime reads this key
        // as an executable authority yet. Every pointer transition is atomic
        // with the exact existing workspace barrier and never writes KEY.
        async readRehearsalCodePointer(){
            return transaction('readonly',(raw,store,finish)=>{
                const r=store.get(CODE_POINTER);
                r.onsuccess=()=>finish(r.result??null);
            });
        },
        async transitionRehearsalCodePointer({expected,token,prior,next}={}){
            expected=structuredClone(expected);prior=structuredClone(prior);next=structuredClone(next);
            const id=x=>typeof x==='string'&&/^(stable|experimental)-[1-9][0-9]*-[a-f0-9]{40}$/.test(x);
            const valid=x=>x?.schema===1&&id(x.active)&&id(x.previous)&&x.active!==x.previous&&
                /^[a-f0-9]{64}$/.test(x.activeManifest??'')&&/^[a-f0-9]{64}$/.test(x.previousManifest??'')&&
                x.workspaceSchema===1&&/^[a-f0-9]{64}$/.test(x.token??'')&&Number.isSafeInteger(x.bootDeadline)&&x.bootDeadline>0&&['probation','healthy','rolled_back'].includes(x.state);
            if(!/^[a-f0-9]{64}$/.test(token??'')||!valid(next)||next.token!==token||
                !Number.isSafeInteger(expected?.revision)||! /^[a-f0-9]{64}$/.test(expected?.fingerprint??''))
                fail('INVALID_REHEARSAL_CODE_POINTER');
            const samePair=prior&&next.active===prior.active&&next.previous===prior.previous&&
                next.activeManifest===prior.activeManifest&&next.previousManifest===prior.previousManifest;
            const reversed=prior&&next.active===prior.previous&&next.previous===prior.active&&
                next.activeManifest===prior.previousManifest&&next.previousManifest===prior.activeManifest;
            const newer=(a,b)=>{const sequence=x=>Number(x.split('-')[1]);return Number.isSafeInteger(sequence(a))&&
                Number.isSafeInteger(sequence(b))&&sequence(a)>sequence(b);};
            // A completed rotation permits a fresh reviewed reservation from
            // the exact selected code; never reuse the former lock token.
            const freshRotation=valid(prior)&&prior.state!=='probation'&&next.state==='probation'&&
                prior.token!==token&&next.previous===prior.active&&next.previousManifest===prior.activeManifest&&
                newer(next.active,prior.active);
            if(!(prior===null&&next.state==='probation'&&newer(next.active,next.previous)||
                freshRotation||valid(prior)&&prior.token===token&&prior.bootDeadline===next.bootDeadline&&prior.state==='probation'&&
                (next.state==='healthy'&&samePair||next.state==='rolled_back'&&reversed)))
                fail('INVALID_REHEARSAL_CODE_TRANSITION');
            const w=await decode(await readRaw());
            if(!w||w.workspace.activeWorkout||w.workspace.revision!==expected.revision||w.fingerprint!==expected.fingerprint)
                return false;
            return transaction('readwrite',(raw,store,finish,barrier)=>{
                if(raw!==w.raw||barrier?.schema!==1||barrier.token!==token||
                    barrier.revision!==expected.revision||barrier.fingerprint!==expected.fingerprint){finish(false);return;}
                const r=store.get(CODE_POINTER);
                r.onsuccess=()=>{
                    try{
                        current();
                        if(JSON.stringify(r.result??null)!==JSON.stringify(prior)){finish(false);return;}
                        store.put(next,CODE_POINTER);finish(true);
                    }catch(e){store.transaction.abort();}
                };
            },true);
        },
        async readAppUpdateBarrier(){
            return transaction('readonly',(raw,store,finish,barrier)=>finish(barrier===undefined?null:structuredClone(barrier)),true);
        },
        async acquireAppUpdateBarrier({expected,token}={}){
            expected=structuredClone(expected);
            if(!/^[a-f0-9]{64}$/.test(token??'')||!Number.isSafeInteger(expected?.revision)||
                !/^[a-f0-9]{64}$/.test(expected?.fingerprint??''))fail('INVALID_APP_UPDATE_BARRIER');
            const prior=await decode(await readRaw());
            if(!prior||prior.workspace.activeWorkout||!prior.workspace.engineAuthority||
                prior.workspace.revision!==expected.revision||prior.fingerprint!==expected.fingerprint)
                return false;
            const marker={schema:1,token,revision:expected.revision,fingerprint:expected.fingerprint};
            return transaction('readwrite',(actual,store,finish,barrier)=>{
                if(actual!==prior.raw||barrier!==undefined){finish(false);return;}
                store.add(marker,UPDATE_BARRIER);finish(true);
            },true);
        },
        async releaseAppUpdateBarrier({expected,token}={}){
            expected=structuredClone(expected);
            if(!/^[a-f0-9]{64}$/.test(token??'')||!Number.isSafeInteger(expected?.revision)||
                !/^[a-f0-9]{64}$/.test(expected?.fingerprint??''))fail('INVALID_APP_UPDATE_BARRIER');
            const prior=await decode(await readRaw());
            if(!prior||prior.workspace.activeWorkout||prior.workspace.revision!==expected.revision||
                prior.fingerprint!==expected.fingerprint)return false;
            return transaction('readwrite',(actual,store,finish,barrier)=>{
                if(actual!==prior.raw||barrier?.schema!==1||barrier.token!==token||
                    barrier.revision!==expected.revision||barrier.fingerprint!==expected.fingerprint){
                    finish(false);return;
                }
                const pointer=store.get(CODE_POINTER);
                pointer.onsuccess=()=>{
                    try{
                        current();
                        const selected=pointer.result;
                        if(selected?.state==='probation'){finish(false);return;}
                        // Ordinary pre-selection aborts have no matching
                        // code pointer. After selection, the same transaction
                        // must observe exact healthy evidence from that code.
                        if(selected?.token!==token){store.delete(UPDATE_BARRIER);finish(true);return;}
                        if(!['healthy','rolled_back'].includes(selected.state)){finish(false);return;}
                        const proof=store.get('app-update-boot-proof-v1:'+token+':'+selected.active);
                        proof.onsuccess=()=>{
                            try{
                                current();
                                const r=proof.result;
                                if(r?.schema!==1||r.state!=='healthy'||r.token!==token||r.releaseId!==selected.active||
                                    r.manifestFingerprint!==selected.activeManifest||r.revision!==expected.revision||
                                    r.fingerprint!==expected.fingerprint||typeof r.documentId!=='string'||!r.documentId||
                                    !Number.isSafeInteger(r.observedAt)||r.observedAt<=0||
                                    (selected.state==='healthy'?(r.pointerState!=='probation'||r.observedAt>selected.bootDeadline):
                                        r.pointerState!=='rolled_back')){finish(false);return;}
                                store.delete(UPDATE_BARRIER);finish(true);
                            }catch(e){store.transaction.abort();}
                        };
                    }catch(e){store.transaction.abort();}
                };
            },true);
        },
        // Presentation-only projections may verify the live origin lease
        // without cloning or replaying the entire saved library each tick.
        assertCurrent:current,
        async initializeEmpty({accepted}={}){
            if(accepted!==true)fail('EXPLICIT_WORKSPACE_INITIALIZATION_REQUIRED');
            const {raw}=await encode({revision:0,plans:[],history:[],activeWorkout:null});
            return transaction('readwrite',(prior,store,finish)=>{
                if(prior!==null){finish(false);return;}
                store.add(raw,KEY);finish(true);
            });
        },
        // Fresh installation is a distinct empty-store transaction. Never
        // replace a migration candidate, existing authority or user history.
        async initializeFreshAuthority({storage,workspace}={}){
            const sourceEmpty=()=>storage.getItem('wpb:v1')===null&&storage.getItem('wpb:live')===null&&
                storage.getItem(ENGINE_AUTHORITY_FENCE_KEY)===null;
            if(!sourceEmpty()||!await verifyFreshAuthorityGenesis(workspace))fail('FRESH_AUTHORITY_SOURCE_NOT_EMPTY');
            const {raw}=await encode(workspace);
            return transaction('readwrite',(prior,store,finish)=>{
                if(prior!==null||!sourceEmpty()){finish(false);return;}
                store.add(raw,KEY);finish(true);
            });
        },
        // Replay the entire approved assembly before one strict transaction.
        // No empty workspace, partial import, or existing snapshot replacement.
        async initializeReviewedTransfer({storage,request,review,approval}={}){
            const refuse=reason=>({status:'initial_transfer_persistence_unresolved',reason,mayActivate:false});
            try{
                current();
                if(review?.status!=='initial_transfer_assembly_review'||approval?.accepted!==true||
                    approval.fingerprint!==review.approvalFingerprint||
                    await fingerprint(review.proposal)!==review.approvalFingerprint)
                    return refuse('EXACT_INITIAL_TRANSFER_APPROVAL_REQUIRED');
                const fresh=await reviewInitialTransferAssembly(storage,{...structuredClone(request),ownership});
                if(fresh.status!=='initial_transfer_assembly_review'||fresh.approvalFingerprint!==review.approvalFingerprint)
                    return refuse(fresh.reason??'INITIAL_TRANSFER_ASSEMBLY_STALE');
                const next={...fresh.workspace,initialTransferAssembly:{proposal:fresh.proposal,approvalFingerprint:fresh.approvalFingerprint}};
                if(!await verifyInitialTransferAssemblyReceipt(next))return refuse('INVALID_INITIAL_TRANSFER_RECEIPT');
                const {raw}=await encode(next),archive=next.legacyLibraryStage.archive;
                const exactSource=()=>storage.getItem(ENGINE_AUTHORITY_FENCE_KEY)===null&&
                    storage.getItem('wpb:v1')===archive.store&&storage.getItem('wpb:live')===archive.live;
                if(!exactSource())return refuse('LEGACY_LIBRARY_INVENTORY_STALE');
                return await transaction('readwrite',(prior,store,finish)=>{
                    if(!exactSource()){finish(refuse('LEGACY_LIBRARY_INVENTORY_STALE'));return;}
                    if(prior!==null){
                        finish(prior===raw?{status:'initial_transfer_already_saved',workspace:structuredClone(next),mayActivate:false}:
                            refuse('EXISTING_WORKSPACE_REQUIRES_REVIEW'));return;
                    }
                    store.add(raw,KEY);finish({status:'initial_transfer_saved',workspace:structuredClone(next),mayActivate:false});
                });
            }catch(error){return refuse(error?.code??'INITIAL_TRANSFER_PERSISTENCE_RESULT_UNKNOWN');}
        },
        async reviewSavedTransfer(storage){
            try{
                const prior=await decode(await readRaw());
                if(!prior)return {status:'no_saved_initial_transfer',mayActivate:false};
                return await reviewSavedInitialTransfer(prior.workspace,storage,ownership);
            }catch(error){return {status:'saved_initial_transfer_unresolved',reason:error?.code??'INACTIVE_TRANSFER_REVIEW_FAILED',mayActivate:false};}
        },
        // Discard only the reviewed inactive migration. Never delete the
        // database, legacy source, a fenced workspace, or training history.
        async discardReviewedTransfer({storage,review,approval}={}){
            const refuse=reason=>({status:'initial_transfer_discard_unresolved',reason,mayActivate:false});
            try{
                current();
                if(review?.status!=='saved_initial_transfer_review'||approval?.accepted!==true||
                    approval.fingerprint!==review.reviewFingerprint||
                    await fingerprint(review.proposal)!==review.reviewFingerprint)
                    return refuse('EXACT_INITIAL_TRANSFER_DISCARD_APPROVAL_REQUIRED');
                const prior=await decode(await readRaw());
                if(!prior)return refuse('NO_SAVED_INITIAL_TRANSFER');
                const source={store:storage.getItem('wpb:v1'),live:storage.getItem('wpb:live')};
                const fresh=await reviewSavedInitialTransfer(prior.workspace,storage,ownership);
                if(fresh.status!=='saved_initial_transfer_review'||fresh.reviewFingerprint!==review.reviewFingerprint)
                    return refuse(fresh.reason??'INACTIVE_TRANSFER_REVIEW_STALE');
                const exactSource=()=>storage.getItem(ENGINE_AUTHORITY_FENCE_KEY)===null&&
                    storage.getItem('wpb:v1')===source.store&&storage.getItem('wpb:live')===source.live;
                if(await fingerprint(source)!==fresh.proposal.sourceFingerprint||!exactSource())
                    return refuse('INACTIVE_TRANSFER_REVIEW_STALE');
                return await transaction('readwrite',(actual,store,finish)=>{
                    if(actual!==prior.raw||!exactSource()){finish(refuse('INACTIVE_TRANSFER_REVIEW_STALE'));return;}
                    store.delete(KEY);finish({status:'initial_transfer_discarded',mayActivate:false});
                });
            }catch(error){return refuse(error?.code??'INITIAL_TRANSFER_DISCARD_RESULT_UNKNOWN');}
        },
        async read(){
            const decoded=await decode(await readRaw());
            current();
            if(!decoded)fail('WORKSPACE_NOT_INITIALIZED');
            return structuredClone(decoded.workspace);
        },
        compareAndSwap:(expected,next)=>replace(expected,next),
        // Restore is separately reviewed and can import a higher revision
        // from another device. Ordinary writes still require exactly +1.
        compareAndSwapRestore:(expected,next)=>replace(expected,next,true)
    };
}
