import {fingerprint} from './plan-operations.mjs';
import {restoreWorkout} from './session-runtime.mjs';
import {verifyLibraryMaterialization} from './legacy-library-stage.mjs';
import {verifyBrowserEngineAuthority} from './browser-engine-authority.mjs';

import {ENGINE_WORKSPACE_DB} from '../modules/app-storage-ownership.js';
export const REWRITE_WORKSPACE_DB=ENGINE_WORKSPACE_DB;
const STORE='workspace',KEY='current';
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
    function transaction(mode,callback){
        current();
        return new Promise((resolve,reject)=>{
            const tx=mode==='readwrite'?db.transaction(STORE,mode,{durability:'strict'}):db.transaction(STORE,mode);
            let result,error;
            tx.oncomplete=()=>resolve(result);
            tx.onabort=()=>reject(error??tx.error??new Error('WORKSPACE_TRANSACTION_ABORTED'));
            const finish=v=>{result=v;};
            const stop=e=>{error=e;tx.abort();};
            const request=tx.objectStore(STORE).get(KEY);
            request.onsuccess=()=>{
                try{current();callback(request.result??null,tx.objectStore(STORE),finish);}
                catch(e){stop(e);}
            };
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
        return JSON.stringify({schemaVersion:1,workspace,fingerprint:digest});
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
        const oldMigration=prior.workspace.legacyLibraryMaterialization;
        const newMigration=next.legacyLibraryMaterialization;
        if(!restoring&&oldMigration!==undefined){
            if(JSON.stringify(oldMigration)!==JSON.stringify(newMigration)||
                JSON.stringify(prior.workspace.legacyLibraryStage)!==JSON.stringify(next.legacyLibraryStage))
                fail('MATERIALIZED_LIBRARY_ARCHIVE_IMMUTABLE');
        }else if(newMigration!==undefined&&!await verifyLibraryMaterialization(next))
            fail('INVALID_LIBRARY_MATERIALIZATION_RECEIPT');
        const oldAuthority=prior.workspace.engineAuthority,newAuthority=next.engineAuthority;
        // Once assigned, even a restore cannot silently erase or replace
        // this device's owner. Cross-device adoption is a separate review.
        if(oldAuthority!==undefined){
            if(JSON.stringify(oldAuthority)!==JSON.stringify(newAuthority)||
                JSON.stringify(oldMigration)!==JSON.stringify(newMigration)||
                JSON.stringify(prior.workspace.legacyLibraryStage)!==JSON.stringify(next.legacyLibraryStage))
                fail('ENGINE_AUTHORITY_RECEIPT_IMMUTABLE');
        }else if(newAuthority!==undefined){
            if(restoring||!await verifyBrowserEngineAuthority(next))fail('INVALID_ENGINE_AUTHORITY_ASSIGNMENT');
        }
        const replacement=await encode(next);
        return transaction('readwrite',(actual,store,finish)=>{
            if(actual!==prior.raw){finish(false);return;}
            store.put(replacement,KEY);finish(true);
        });
    }
    return {
        close,
        // Presentation-only projections may verify the live origin lease
        // without cloning or replaying the entire saved library each tick.
        assertCurrent:current,
        async initializeEmpty({accepted}={}){
            if(accepted!==true)fail('EXPLICIT_WORKSPACE_INITIALIZATION_REQUIRED');
            const raw=await encode({revision:0,plans:[],history:[],activeWorkout:null});
            return transaction('readwrite',(prior,store,finish)=>{
                if(prior!==null){finish(false);return;}
                store.add(raw,KEY);finish(true);
            });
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
