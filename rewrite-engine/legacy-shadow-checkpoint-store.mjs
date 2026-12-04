import {verifyLegacyAppSource} from './legacy-app-source.mjs';
import {recoverLegacyPercentageShadow,replayLegacyShadowSuffix} from './legacy-percentage-recovery.mjs';
import {fingerprint} from './plan-operations.mjs';

export const LEGACY_SHADOW_CHECKPOINT_KEY='wpb:rewrite-shadow-checkpoint:v1';
const LOCK='pursuit-iron:rewrite-shadow-checkpoint:v1';
const refuse=reason=>{throw Object.assign(new Error(reason),{code:reason});};
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

// Isolated pilot only. A checkpoint is an append-only command prefix,
// never a production workout or training receipt. Browser ownership
// must already be held. No legacy or staging key is modified.
// Cold reads always replay from source. Warm reads reuse only a private
// verified snapshot tied to exact persisted bytes; saves replay the
// new suffix and verify its final fingerprint. Not production storage.
export async function openLegacyShadowCheckpointStore({storage,locks,ownership,sourceReview,contract,candidate}={}){
    if(!storage||typeof storage.getItem!=='function'||typeof storage.setItem!=='function'||
        !locks||typeof locks.request!=='function'||typeof ownership?.require!=='function'||
        typeof ownership?.writable!=='function')refuse('SHADOW_CHECKPOINT_STORAGE_CONTRACT_REQUIRED');
    ownership.require();
    if(!ownership.writable())refuse('SHADOW_CHECKPOINT_OWNERSHIP_REQUIRED');
    const verified=await verifyLegacyAppSource(storage,sourceReview);
    if(verified.status!=='legacy_app_source_verified')refuse(verified.reason);
    const review=structuredClone(sourceReview),packet=review.packet;
    contract=structuredClone(contract);candidate=structuredClone(candidate);
    const sourceFingerprint=packet.rawFingerprint,candidateFingerprint=candidate?.approvalFingerprint;
    if(candidate?.status!=='legacy_candidate_review'||candidate.proposal?.activationBlocked!==true||
        candidate.proposal.plan?.legacyPercentageMigration?.activationBlocked!==true||
        await fingerprint(candidate.proposal)!==candidateFingerprint)
        refuse('SHADOW_CHECKPOINT_CANDIDATE_REQUIRED');
    function assertCurrent(){
        if(!ownership.writable())refuse('SHADOW_CHECKPOINT_OWNERSHIP_REQUIRED');
        if(storage.getItem('wpb:v1')!==packet.raw.store||storage.getItem('wpb:live')!==packet.raw.live)
            refuse('LEGACY_APP_SOURCE_STALE');
    }
    async function recover(checkpoint){
        if(checkpoint?.candidateFingerprint!==candidateFingerprint)refuse('SHADOW_CHECKPOINT_CANDIDATE_MISMATCH');
        const result=await recoverLegacyPercentageShadow(packet.capture,packet.source.input,contract,candidate,checkpoint);
        if(result.status!=='legacy_shadow_recovered')refuse(result.reason);
        return result.workspace;
    }
    let cached=null;
    async function load(){
        assertCurrent();
        const raw=storage.getItem(LEGACY_SHADOW_CHECKPOINT_KEY);
        if(raw===null){cached=null;return {raw,checkpoint:null,workspace:null,integrityFingerprint:null};}
        if(cached?.raw===raw)return cached;
        let envelope;
        try{envelope=JSON.parse(raw);}catch{refuse('SHADOW_CHECKPOINT_UNREADABLE');}
        const state=envelope?.state;
        if(!state||state.schemaVersion!==1||state.sourceFingerprint!==sourceFingerprint||
            state.candidateFingerprint!==candidateFingerprint||await fingerprint(state)!==envelope.integrityFingerprint)
            refuse('SHADOW_CHECKPOINT_INTEGRITY_CONFLICT');
        const workspace=await recover(state.checkpoint);
        assertCurrent();
        if(storage.getItem(LEGACY_SHADOW_CHECKPOINT_KEY)!==raw)refuse('SHADOW_CHECKPOINT_CHANGED_DURING_READ');
        cached={raw,checkpoint:state.checkpoint,workspace,integrityFingerprint:envelope.integrityFingerprint};
        return cached;
    }
    return {
        async read(){
            const {raw,...result}=await load();return structuredClone(result);
        },
        async save(expectedIntegrityFingerprint,checkpoint){
            // Snapshot caller-owned input before any asynchronous lock or hash.
            checkpoint=structuredClone(checkpoint);
            return locks.request(LOCK,{mode:'exclusive'},async lock=>{
                if(!lock)refuse('SHADOW_CHECKPOINT_LOCK_REQUIRED');
                const prior=await load();
                if(prior.integrityFingerprint!==expectedIntegrityFingerprint)return false;
                if(prior.checkpoint&&(!equal(prior.checkpoint.calendarOptions,checkpoint?.calendarOptions)||
                    !Array.isArray(checkpoint?.commands)||checkpoint.commands.length<=prior.checkpoint.commands.length||
                    !equal(prior.checkpoint.commands,checkpoint.commands.slice(0,prior.checkpoint.commands.length))))
                    refuse('SHADOW_CHECKPOINT_PREFIX_CHANGED');
                let workspace;
                if(prior.checkpoint){
                    if(checkpoint.schemaVersion!==1||checkpoint.candidateFingerprint!==candidateFingerprint||
                        checkpoint.commands.length>100000)refuse('INVALID_SHADOW_RECOVERY_CHECKPOINT');
                    const replay=await replayLegacyShadowSuffix(packet.capture,packet.source.input,contract,candidate,
                        structuredClone(prior.workspace),checkpoint.commands.slice(prior.checkpoint.commands.length));
                    if(replay.status!=='legacy_shadow_suffix_replayed')refuse(replay.reason);
                    workspace=replay.workspace;
                    if(await fingerprint(workspace)!==checkpoint.workspaceFingerprint)refuse('SHADOW_RECOVERY_WORKSPACE_MISMATCH');
                }else workspace=await recover(checkpoint);
                const state={schemaVersion:1,sourceFingerprint,candidateFingerprint,checkpoint};
                const integrityFingerprint=await fingerprint(state);
                const raw=JSON.stringify({state,integrityFingerprint});
                assertCurrent();
                if(storage.getItem(LEGACY_SHADOW_CHECKPOINT_KEY)!==prior.raw)return false;
                storage.setItem(LEGACY_SHADOW_CHECKPOINT_KEY,raw);
                if(storage.getItem(LEGACY_SHADOW_CHECKPOINT_KEY)!==raw)refuse('SHADOW_CHECKPOINT_READBACK_FAILED');
                cached={raw,checkpoint,workspace,integrityFingerprint};
                return true;
            });
        }
    };
}
