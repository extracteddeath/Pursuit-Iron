import {verifyLegacyAppSource} from './legacy-app-source.mjs';
import {fingerprint} from './plan-operations.mjs';

export const LEGACY_STAGE_KEY='wpb:rewrite-migration-stage:v1';
const LOCK='pursuit-iron:rewrite-migration-stage:v1';
const refuse=reason=>{throw Object.assign(new Error(reason),{code:reason});};
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const payload=w=>{const {revision,legacyMigrationStaging,legacyMigrationJournal,...rest}=w;return rest;};

// Experimental browser adapter, not imported by production. The real
// app must own its existing wpb-storage lock and flush queued saves.
// A single isolated key holds staging metadata only, not a duplicate
// of the entire legacy store. Original legacy keys are read-only.
export async function openLegacyBrowserStagingStore({storage,locks,ownership,sourceReview}={}){
    if(!storage||typeof storage.getItem!=='function'||typeof storage.setItem!=='function'||
        !locks||typeof locks.request!=='function'||!ownership||typeof ownership.require!=='function'||
        typeof ownership.writable!=='function')refuse('LEGACY_BROWSER_STORAGE_CONTRACT_REQUIRED');
    ownership.require();
    if(!ownership.writable())refuse('LEGACY_BROWSER_OWNERSHIP_REQUIRED');
    const verified=await verifyLegacyAppSource(storage,sourceReview);
    if(verified.status!=='legacy_app_source_verified')refuse(verified.reason);
    const review=structuredClone(sourceReview),packet=review.packet;
    const rawFingerprint=packet.rawFingerprint,sourceId=packet.sourceId;
    const source=structuredClone(packet.source);
    function assertCurrent(){
        if(!ownership.writable())refuse('LEGACY_BROWSER_OWNERSHIP_REQUIRED');
        if(storage.getItem('wpb:v1')!==packet.raw.store||storage.getItem('wpb:live')!==packet.raw.live)
            refuse('LEGACY_APP_SOURCE_STALE');
    }
    async function validateState(state){
        if(!state||state.schemaVersion!==1||state.sourceId!==sourceId||
            state.rawFingerprint!==rawFingerprint||!int(state.revision,0,Number.MAX_SAFE_INTEGER-1)||
            !Array.isArray(state.staging)||!Array.isArray(state.journal))
            refuse('LEGACY_BROWSER_STAGE_SOURCE_OR_SCHEMA_CONFLICT');
        for(const item of state.staging){
            if(!item||item.activationBlocked!==true||item.sourceId!==sourceId||
                item.candidate?.activationBlocked!==true||
                await fingerprint(item.candidate)!==item.candidateFingerprint)
                refuse('LEGACY_BROWSER_STAGE_INTEGRITY_CONFLICT');
            const {approvalFingerprint,stagedAtRevision,operationId,...proposal}=item;
            if(await fingerprint(proposal)!==approvalFingerprint||
                !int(stagedAtRevision,1,state.revision)||
                !state.journal.some(r=>r.id===operationId&&r.kind==='stage'&&r.approvalFingerprint===approvalFingerprint))
                refuse('LEGACY_BROWSER_STAGE_INTEGRITY_CONFLICT');
        }
        if(new Set(state.staging.map(x=>x.id)).size!==state.staging.length||
            new Set(state.journal.map(x=>x.id)).size!==state.journal.length||
            state.journal.some(r=>r.sourceId!==sourceId||!['stage','discard'].includes(r.kind)||
                !int(r.workspaceRevision,1,state.revision)))
            refuse('LEGACY_BROWSER_STAGE_INTEGRITY_CONFLICT');
    }
    async function load(){
        assertCurrent();
        const raw=storage.getItem(LEGACY_STAGE_KEY);
        let state={schemaVersion:1,sourceId,rawFingerprint,revision:0,staging:[],journal:[]};
        if(raw!==null){
            let envelope;
            try{envelope=JSON.parse(raw);}catch{refuse('LEGACY_BROWSER_STAGE_UNREADABLE');}
            if(!envelope?.state||await fingerprint(envelope.state)!==envelope.integrityFingerprint)
                refuse('LEGACY_BROWSER_STAGE_INTEGRITY_CONFLICT');
            state=envelope.state;
        }
        await validateState(state);
        assertCurrent();
        if(storage.getItem(LEGACY_STAGE_KEY)!==raw)refuse('LEGACY_BROWSER_STAGE_CHANGED_DURING_READ');
        const workspace={revision:state.revision,plans:[],activeWorkout:null,
            history:structuredClone(source.input.history),coachingReceipts:[],
            legacyMigrationSources:[structuredClone(source)],
            ...(state.revision?{legacyMigrationStaging:structuredClone(state.staging),
                legacyMigrationJournal:structuredClone(state.journal)}:{})};
        return {raw,state,workspace};
    }
    return {
        async read(){return (await load()).workspace;},
        async compareAndSwap(expected,next){
            return locks.request(LOCK,{mode:'exclusive'},async lock=>{
                if(!lock)refuse('LEGACY_BROWSER_STAGE_LOCK_REQUIRED');
                const current=await load();
                if(expected?.revision!==current.workspace.revision||
                    expected.fingerprint!==await fingerprint(current.workspace))return false;
                if(next?.revision!==current.workspace.revision+1||
                    await fingerprint(payload(next))!==await fingerprint(payload(current.workspace)))
                    refuse('LEGACY_BROWSER_STAGE_WRITE_SCOPE_VIOLATION');
                const state={schemaVersion:1,sourceId,rawFingerprint,revision:next.revision,
                    staging:structuredClone(next.legacyMigrationStaging??[]),
                    journal:structuredClone(next.legacyMigrationJournal??[])};
                await validateState(state);
                const text=JSON.stringify({state,integrityFingerprint:await fingerprint(state)});
                // Recheck all original bytes synchronously after async
                // fingerprints and before the single atomic localStorage write.
                assertCurrent();
                if(storage.getItem(LEGACY_STAGE_KEY)!==current.raw)return false;
                storage.setItem(LEGACY_STAGE_KEY,text);
                if(storage.getItem(LEGACY_STAGE_KEY)!==text)refuse('LEGACY_BROWSER_STAGE_READBACK_FAILED');
                return true;
            });
        }
    };
}
