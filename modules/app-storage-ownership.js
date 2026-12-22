// One live app document may own this origin's training and workout-recovery keys.
// The browser releases the exclusive lock when that document closes, navigates or
// crashes. A second document never hydrates stale state while waiting for retry.
// No training data, merge policy, timers or storage writes live in this module.
export const ENGINE_AUTHORITY_FENCE_KEY='wpb:engine-authority-v1';
export const ENGINE_WORKSPACE_DB='pursuit-iron-rewrite-workspace-v1';

// Read-only startup probe. Abort the upgrade for an absent database:
// normal incumbent startup must not initialize a replacement workspace.
// The boot router holds the same exclusive origin lease throughout.
export async function inspectExistingEngineWorkspace(indexedDB){
    if(typeof indexedDB?.open!=='function')throw Object.assign(Error('ENGINE_WORKSPACE_PROBE_UNAVAILABLE'),{code:'ENGINE_WORKSPACE_PROBE_UNAVAILABLE'});
    return new Promise((resolve,reject)=>{
        let absent=false,settled=false;
        const fail=error=>{if(!settled){settled=true;reject(error);}};
        const done=value=>{if(!settled){settled=true;resolve(value);}};
        const request=indexedDB.open(ENGINE_WORKSPACE_DB);
        request.onupgradeneeded=()=>{
            absent=true;
            request.transaction.abort();
        };
        request.onerror=()=>{if(absent)done(null);else fail(request.error??Error('ENGINE_WORKSPACE_PROBE_FAILED'));};
        request.onblocked=()=>fail(Error('ENGINE_WORKSPACE_PROBE_BLOCKED'));
        request.onsuccess=()=>{
            const db=request.result;
            if(settled){db.close();return;}
            try{
                if(!db.objectStoreNames.contains('workspace'))throw Error('ENGINE_WORKSPACE_STORE_MISSING');
                const tx=db.transaction('workspace','readonly'),read=tx.objectStore('workspace').get('current');
                let snapshot=null;
                read.onsuccess=()=>{
                    try{
                        if(read.result===undefined)return;
                        const envelope=JSON.parse(read.result);
                        if(envelope?.schemaVersion!==1||!envelope.workspace||
                            !Number.isSafeInteger(envelope.workspace.revision)||!Array.isArray(envelope.workspace.plans)||
                            typeof envelope.fingerprint!=='string')throw Error('ENGINE_WORKSPACE_ENVELOPE_INVALID');
                        snapshot=envelope.workspace;
                    }catch(error){fail(error);}
                };
                tx.onabort=()=>{db.close();fail(tx.error??Error('ENGINE_WORKSPACE_PROBE_ABORTED'));};
                tx.oncomplete=()=>{db.close();done(snapshot);};
            }catch(error){db.close();fail(error);}
        };
    });
}

// Lightweight decision for the incumbent entry point, without importing
// the replacement engine's calculation graph on every normal startup.
// Only the verified replacement bootstrap may authorize rewrite training.
export async function reviewIncumbentStartup({storage,indexedDB,ownership}={}){
    try{
        if(typeof ownership?.require!=='function'||typeof ownership?.writable!=='function')
            throw Error('ENGINE_AUTHORITY_LEASE_REQUIRED');
        ownership.require();
        if(!ownership.writable())throw Error('ENGINE_AUTHORITY_LEASE_REQUIRED');
        if(!incumbentAuthorityAvailable(storage))return {status:'engine_recovery_required',reason:'ENGINE_AUTHORITY_FENCE_PRESENT'};
        const workspace=await inspectExistingEngineWorkspace(indexedDB);
        if(!ownership.writable()||!incumbentAuthorityAvailable(storage))
            return {status:'engine_recovery_required',reason:'ENGINE_AUTHORITY_CHANGED_DURING_STARTUP'};
        if(workspace?.engineAuthority!==undefined)
            return {status:'engine_recovery_required',reason:'ENGINE_AUTHORITY_FENCE_MISSING'};
        // A saved initial assembly is still inactive, but hydrating the
        // incumbent would immediately autosave over its approved source
        // epoch. Route to explicit recovery/disposition instead.
        if(workspace?.initialTransferAssembly!==undefined)
            return {status:'initial_transfer_pending'};
        return {status:'incumbent_startup_ready'};
    }catch(error){return {status:'engine_recovery_required',reason:String(error?.message??error)};}
}

// Presence is sufficient to fence the incumbent, even if the marker is
// damaged or a handoff was interrupted. Never clear it to recover a
// missing rewrite database. No production code sets this key yet.
export function incumbentAuthorityAvailable(storage){
    try{return storage===undefined||storage.getItem(ENGINE_AUTHORITY_FENCE_KEY)===null;}
    catch{return false;}
}
export function createAppStorageOwnership(locks = globalThis.navigator?.locks,{authorityAvailable=()=>true}={}) {
    let required = false, owned = false, pending = null, release = null, lifetime = null, releasing = null, attempt = null;
    const unavailable = () => Object.assign(new Error('This browser could not protect your device storage. Use a current browser and try again.'), { code: 'APP_STORAGE_UNAVAILABLE' });
    const permitted=()=>{try{return authorityAvailable()===true;}catch{return false;}};
    const fenced=()=>Object.assign(new Error('Training storage has a replacement-engine ownership checkpoint. Reopen using the compatible training workspace; the original data will not be overwritten.'),{code:'APP_ENGINE_AUTHORITY_FENCED'});
    return {
        require() { required = true; },
        writable() { return permitted()&&(!required || owned); },
        acquire() {
            required = true;
            if (!permitted())return Promise.reject(fenced());
            if (releasing) return releasing.then(() => this.acquire());
            if (pending) return pending;
            if (owned) return Promise.resolve();
            if (!locks?.request) return Promise.reject(unavailable());
            const current={cancelled:false};attempt=current;
            const result = new Promise((resolve, reject) => {
                try {
                    lifetime = Promise.resolve(locks.request('pursuit-iron:wpb-storage', { mode: 'exclusive', ifAvailable: true }, lock => {
                        // release() may run before the asynchronous lock
                        // callback. Never acquire a lease after cancellation
                        // or await a hold that nobody can release.
                        if(current.cancelled){
                            reject(Object.assign(Error('Storage acquisition was cancelled.'),{code:'APP_STORAGE_ACQUIRE_CANCELLED'}));
                            return;
                        }
                        if (!lock) {
                            reject(Object.assign(new Error('Pursuit Iron is already open in another tab or app window. Use that window, or close it and try again here.'), { code: 'APP_STORAGE_BUSY' }));
                            return;
                        }
                        if(!permitted()){reject(fenced());return;}
                        owned = true;
                        const held = new Promise(done => { release = done; });
                        resolve();
                        return held.finally(() => { owned = false; release = null; });
                    })).catch(() => { owned = false; reject(unavailable()); });
                } catch { reject(unavailable()); }
            });
            pending = result.finally(() => { pending = null; if(attempt===current)attempt=null; });
            return pending;
        },
        release() {
            // Disable writes synchronously, but allow the caller to await
            // actual Web Lock release before opening a different owner.
            if(releasing)return releasing;
            if(attempt)attempt.cancelled=true;
            owned = false;
            release?.();
            if(!lifetime)return Promise.resolve();
            const finished=lifetime;
            releasing=finished.finally(()=>{
                if(lifetime===finished)lifetime=null;
                releasing=null;
            });
            return releasing;
        }
    };
}

// One owner per document. Production loads this module from the startup bundle,
// and a second copy (a source import, a diagnostic, a future split) must see the
// same lock state rather than a fresh, unlocked owner.
export const appStorageOwnership = globalThis.__pursuitAppStorageOwnership ??= createAppStorageOwnership(undefined,{
    authorityAvailable:()=>incumbentAuthorityAvailable(globalThis.localStorage)
});
// A cached document must hydrate again after returning; its in-memory training
// may predate work done while it was away. Ordinary in-app navigation is unchanged.
globalThis.addEventListener?.('pageshow', event => { if (event.persisted) globalThis.location.reload(); });
