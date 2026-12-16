// Reversible handoff only. No code activation, worker replacement or
// workspace restore. Journal reservation is durable BEFORE the write barrier.
import {verifyPreparedUpdate} from './update-safety.mjs';
import {verifyStagedCandidate} from './detached-staging.mjs';
import {fingerprint} from '../rewrite-engine/plan-operations.mjs';
const refuse=reason=>({status:'handoff_unresolved',reason,mayActivate:false});
const token=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
const expected=r=>({revision:r.proposal.workspaceRevision,fingerprint:r.proposal.workspaceFingerprint});
const base=r=>{const {reservation,...rest}=r;return {...rest,state:'prepared'};};
const valid=r=>r?.schema===1&&['reserved','locked'].includes(r.state)&&r.reservation?.schema===1&&
    /^[a-f0-9]{64}$/.test(r.reservation.token)&&r.reservation.releaseId===r.proposal?.toRelease&&
    r.reservation.manifestFingerprint===r.proposal?.manifestFingerprint;
const matches=(barrier,r)=>barrier?.schema===1&&barrier.token===r.reservation.token&&
    barrier.revision===r.proposal.workspaceRevision&&barrier.fingerprint===r.proposal.workspaceFingerprint;
async function exclusive(locks,fn){
    if(typeof locks?.request!=='function')return refuse('UPDATE_COORDINATOR_LOCK_REQUIRED');
    try{return await locks.request('pursuit-iron:isolated-update-coordinator-v1',{mode:'exclusive',ifAvailable:true},
        lock=>lock?fn():refuse('UPDATE_COORDINATOR_BUSY'));}
    catch{return refuse('UPDATE_HANDOFF_INTERRUPTED');}
}
async function verify(args,record){
    const {journal}=args;
    // Verify exact persisted backup against current workspace, never restore it.
    const snapshot=base(record);
    const backup=await verifyPreparedUpdate({...args,journal:{
        read:async()=>snapshot,readDeviceKey:()=>journal.readDeviceKey()}});
    if(backup.status!=='prepared_update_verified')return refuse(backup.reason);
    const staged=await verifyStagedCandidate(args);
    if(staged.status!=='staged_candidate_verified')return refuse(staged.reason);
    if(staged.releaseId!==record.proposal.toRelease||staged.manifestFingerprint!==record.proposal.manifestFingerprint)
        return refuse('UPDATE_STAGE_BINDING_MISMATCH');
    return {status:'handoff_inputs_verified'};
}
export async function reserveUpdateHandoff(args={}){
    return exclusive(args.locks,async()=>{
        const {journal,store}=args,record=await journal.read();
        if(record?.state!=='prepared')return refuse('UPDATE_PREPARATION_REQUIRED');
        if(await store.readAppUpdateBarrier()!==null)return refuse('UPDATE_BARRIER_ALREADY_PRESENT');
        const verified=await verify(args,record);
        if(verified.status!=='handoff_inputs_verified')return verified;
        const reserved={...record,state:'reserved',reservation:{schema:1,token:token(),
            releaseId:record.proposal.toRelease,manifestFingerprint:record.proposal.manifestFingerprint}};
        if(!await journal.transitionReservation(record,reserved))return refuse('UPDATE_RESERVATION_STALE');
        return finishReservation(args,reserved);
    });
}
async function finishReservation(args,record){
    const {journal,store}=args;
    if(!valid(record)||await fingerprint(record.proposal)!==record.approvalFingerprint)
        return refuse('UPDATE_RESERVATION_INVALID');
    const before=await store.readAppUpdateBarrier();
    if(before!==null&&!matches(before,record))return refuse('UPDATE_BARRIER_OWNERSHIP_CONFLICT');
    const verified=await verify(args,record);
    if(verified.status!=='handoff_inputs_verified')return verified;
    if(before===null){
        if(record.state==='locked')return refuse('UPDATE_LOCK_MISSING_ABORT_REQUIRED');
        if(!await store.acquireAppUpdateBarrier({expected:expected(record),token:record.reservation.token}))
            return refuse('UPDATE_BARRIER_ACQUISITION_REFUSED');
    }
    if(!matches(await store.readAppUpdateBarrier(),record))return refuse('UPDATE_BARRIER_NOT_VERIFIED');
    // Recheck after the durable barrier so the locked source cannot change.
    const final=await verify(args,record);
    if(final.status!=='handoff_inputs_verified')return final;
    if(record.state==='reserved'&&!await journal.transitionReservation(record,{...record,state:'locked'}))
        return refuse('UPDATE_RESERVATION_STALE');
    return {status:'update_handoff_locked',releaseId:record.proposal.toRelease,mayActivate:false};
}
export async function resumeUpdateHandoff(args={}){
    return exclusive(args.locks,async()=>finishReservation(args,await args.journal.read()));
}
export async function abortUpdateHandoff(args={}){
    return exclusive(args.locks,async()=>{
        const {journal,store}=args;
        let record=await journal.read();
        if(!record||!valid({...record,state:'reserved'})||
            !['reserved','locked','aborting'].includes(record.state)||
            await fingerprint(record.proposal)!==record.approvalFingerprint)
            return refuse('UPDATE_RESERVATION_INVALID');
        const pointer=await store.readRehearsalCodePointer();
        if(pointer?.state==='probation'||(pointer?.token===record.reservation.token&&
            (pointer.state!=='rolled_back'||pointer.active!==record.proposal.fromRelease))||
            (pointer&&pointer.active!==record.proposal.fromRelease))
            return refuse('SELECTED_UPDATE_REQUIRES_RECOVERY');
        const barrier=await store.readAppUpdateBarrier();
        if(barrier!==null&&!matches(barrier,record))return refuse('UPDATE_BARRIER_OWNERSHIP_CONFLICT');
        // Legacy callers are explicit internal abort commands. Persist the
        // disposition before release just as the reviewed adapter does.
        // In particular reserved + barrier must never resume after release.
        // A selected rollback already has a locked reservation and the
        // database requires its healthy incumbent receipt before release.
        // Keep that existing terminal recovery contract intact.
        if(pointer?.token===record.reservation.token&&record.state!=='locked')
            return refuse('SELECTED_UPDATE_REQUIRES_RECOVERY');
        if(pointer?.token!==record.reservation.token&&record.state!=='aborting'){
            const intent={...record,state:'aborting'};
            if(!await journal.transitionReservation(record,intent))return refuse('UPDATE_RESERVATION_STALE');
            record=intent;
        }
        if(barrier!==null&&!await store.releaseAppUpdateBarrier({expected:expected(record),token:record.reservation.token}))
            return refuse('UPDATE_BARRIER_RELEASE_REFUSED');
        if(!await journal.transitionReservation(record,base(record)))return refuse('UPDATE_RESERVATION_STALE');
        return {status:'update_handoff_aborted',mayActivate:false};
    });
}

// A cancellation is an explicit reviewed disposition of a preselection
// reservation, not an alternative way to unlock a selected probation.
// Normalize only the aborting state so an interrupted cancellation can
// replay the exact consent; bind all other journal and pointer fields.
async function abortReview(args){
    const {journal,store}=args,record=await journal.read(),pointer=await store.readRehearsalCodePointer();
    if(!record||!['reserved','locked','aborting'].includes(record.state)||
        !valid({...record,state:'reserved'})||await fingerprint(record.proposal)!==record.approvalFingerprint)
        return refuse('NO_ABORTABLE_PRESELECTION');
    if(pointer?.state==='probation'||pointer?.token===record.reservation.token||
        (pointer&&pointer.active!==record.proposal.fromRelease))
        return refuse('SELECTED_UPDATE_REQUIRES_RECOVERY');
    const barrier=await store.readAppUpdateBarrier();
    if(barrier!==null&&!matches(barrier,record))return refuse('UPDATE_BARRIER_OWNERSHIP_CONFLICT');
    const proposal={policy:'reviewed-preselection-abort-v1',token:record.reservation.token,
        recordFingerprint:await fingerprint({...record,state:'aborting'}),pointerFingerprint:await fingerprint(pointer),
        fromRelease:record.proposal.fromRelease,toRelease:record.proposal.toRelease};
    return {status:'preselection_abort_review',proposal,approvalFingerprint:await fingerprint(proposal),mayActivate:false};
}
export async function reviewPreselectionAbort(args={}){
    try{return await abortReview(args);}catch{return refuse('ABORT_REVIEW_FAILED');}
}
export async function commitPreselectionAbort(args={}){
    return exclusive(args.locks,async()=>{
        const {journal,store,review,approval}=args;
        if(review?.status!=='preselection_abort_review'||approval?.accepted!==true||
            approval.fingerprint!==review.approvalFingerprint||
            await fingerprint(review.proposal)!==review.approvalFingerprint)
            return refuse('EXACT_ABORT_APPROVAL_REQUIRED');
        const fresh=await abortReview(args);
        if(fresh.status!=='preselection_abort_review'||fresh.approvalFingerprint!==review.approvalFingerprint)
            return refuse('ABORT_REVIEW_STALE');
        let record=await journal.read();
        if(await fingerprint({...record,state:'aborting'})!==review.proposal.recordFingerprint)
            return refuse('ABORT_REVIEW_STALE');
        if(record.state!=='aborting'){
            const intent={...record,state:'aborting'};
            if(!await journal.transitionReservation(record,intent))return refuse('UPDATE_RESERVATION_STALE');
            record=intent;
        }
        // A cold resume of activation refuses aborting. A lost response
        // after barrier release cannot reacquire the old reservation.
        const pointer=await store.readRehearsalCodePointer();
        if(await fingerprint(pointer)!==review.proposal.pointerFingerprint)return refuse('ABORT_REVIEW_STALE');
        const barrier=await store.readAppUpdateBarrier();
        if(barrier!==null){
            if(!matches(barrier,record))return refuse('UPDATE_BARRIER_OWNERSHIP_CONFLICT');
            if(!await store.releaseAppUpdateBarrier({expected:expected(record),token:record.reservation.token}))
                return refuse('UPDATE_BARRIER_RELEASE_REFUSED');
        }
        if(!await journal.transitionReservation(record,base(record)))return refuse('UPDATE_RESERVATION_STALE');
        // Keep the encrypted preparation for explicit separate discard.
        return {status:'preselection_aborted',backupRetained:true,mayActivate:false};
    });
}
